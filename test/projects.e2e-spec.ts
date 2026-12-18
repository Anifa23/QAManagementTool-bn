import { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { User } from '../src/generated/prisma/client';
import { PrismaService } from '../src/prisma/prisma.service';
import { bearer, emptyDatabase, person, startApp } from './helpers';

describe('Projects', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let member: User;

  beforeAll(async () => {
    ({ app, prisma } = await startApp());
  });
  beforeEach(async () => {
    await emptyDatabase(prisma);
    member = await prisma.user.create({ data: person() });
  });
  afterAll(() => app.close());

  const call = (
    method: 'get' | 'post' | 'patch',
    path: string,
    body?: object,
  ) =>
    request(app.getHttpServer())
      [method](`/api/v1${path}`)
      .set(...bearer(member.email))
      .send(body);

  const input = {
    name: 'Mobile app UI kit',
    client: 'Client A',
    department: 'DESIGN',
  };

  it('FR-PRJ-1, FR-PRJ-2: creates a project with the default work type of its department', async () => {
    const res = await call('post', '/projects', input).expect(201);
    expect(res.body).toMatchObject({
      ...input,
      workType: 'DESIGN',
      inbox: null,
    });

    const chosen = await call('post', '/projects', {
      ...input,
      department: 'ACCOUNTING',
      workType: 'DOCUMENTS',
      inbox: ' client-b@example.com ',
    }).expect(201);
    expect(chosen.body).toMatchObject({
      workType: 'DOCUMENTS',
      inbox: 'client-b@example.com',
    });
  });

  it('saves the first features with the project, numbered as typed', async () => {
    const meet = 'https://drive.google.com/file/d/1/view';
    const { body } = await call('post', '/projects', {
      ...input,
      inbox: 'client-a@example.com',
      features: [
        { title: 'Opening hours' },
        {
          title: 'Promo codes',
          requirementSources: [
            { kind: 'EMAIL', subject: 'Codes for December' },
            { kind: 'RECORDING', subject: 'Kick-off', reference: meet },
          ],
        },
      ],
    }).expect(201);
    const { body: features } = await call(
      'get',
      `/projects/${body.id}/features`,
    ).expect(200);
    expect(features).toMatchObject([
      {
        num: 1,
        title: 'Opening hours',
        status: 'REQUESTED',
        requirementSources: [],
      },
      {
        num: 2,
        title: 'Promo codes',
        requirementSources: [
          {
            kind: 'EMAIL',
            subject: 'Codes for December',
            // Nobody named a mailbox, so it is the one of whoever added it.
            reference: member.email,
          },
          { kind: 'RECORDING', subject: 'Kick-off', reference: meet },
        ],
      },
    ]);
  });

  it('saves nothing when one of the features is wrong', async () => {
    const refused = await call('post', '/projects', {
      ...input,
      features: [
        { title: 'Opening hours' },
        { title: 'Promo codes', requirementSources: [{ kind: 'ASANA' }] },
      ],
    }).expect(400);
    expect(refused.body.details[0].message).toMatch(/link from Asana/);
    expect(await prisma.project.count()).toBe(0);
    expect(await prisma.feature.count()).toBe(0);
  });

  it('FR-PRJ-1: edits only what was sent, and a blank inbox clears it', async () => {
    const { body } = await call('post', '/projects', {
      ...input,
      inbox: 'ui-kit',
    });
    const renamed = await call('patch', `/projects/${body.id}`, {
      name: 'UI kit',
    }).expect(200);
    expect(renamed.body).toMatchObject({
      name: 'UI kit',
      client: 'Client A',
      inbox: 'ui-kit',
    });
    const cleared = await call('patch', `/projects/${body.id}`, {
      inbox: '',
    }).expect(200);
    expect(cleared.body.inbox).toBeNull();
  });

  it('FR-NAV-1: lists by department, and Leadership owns no projects', async () => {
    await call('post', '/projects', input).expect(201);
    await call('post', '/projects', {
      ...input,
      name: 'Ordering',
      department: 'ENGINEERING',
    }).expect(201);
    expect((await call('get', '/projects')).body).toHaveLength(2);
    const design = await call('get', '/projects?department=DESIGN').expect(200);
    expect(design.body.map((p: { name: string }) => p.name)).toEqual([
      input.name,
    ]);
    await call('post', '/projects', {
      ...input,
      department: 'LEADERSHIP',
    }).expect(400);
  });

  it('FR-NAV-3: counts failing tests, open bugs and waiting reviews for the badges', async () => {
    const { body } = await call('post', '/projects', input);
    const projectId: string = body.id;
    await prisma.feature.create({ data: { projectId, num: 1, title: 'F' } });
    await prisma.testCase.createMany({
      data: (['FAIL', 'FAIL', 'PASS', 'NOT_RUN'] as const).map((result, i) => ({
        projectId,
        num: i + 1,
        title: 'T',
        kind: 'MANUAL' as const,
        result,
      })),
    });
    await prisma.bug.createMany({
      data: (['OPEN', 'FIXED', 'VERIFIED'] as const).map((status, i) => ({
        projectId,
        num: i + 1,
        title: 'B',
        status,
        reporterId: member.id,
      })),
    });
    const res = await call('get', `/projects/${projectId}`).expect(200);
    expect(res.body.counts).toEqual({
      sources: 0,
      features: 1,
      failingTests: 2,
      openBugs: 2,
      waitingReviews: 0,
    });
  });

  it('FR-FEA-7: deleting a feature keeps its tests and bugs, unlinked', async () => {
    const { body } = await call('post', '/projects', input);
    const projectId: string = body.id;
    const feature = await prisma.feature.create({
      data: { projectId, num: 1, title: 'F' },
    });
    const links = { projectId, num: 1, featureId: feature.id };
    await prisma.testCase.create({
      data: { ...links, title: 'T', kind: 'MANUAL' },
    });
    await prisma.bug.create({
      data: { ...links, title: 'B', reporterId: member.id },
    });
    await prisma.feature.delete({ where: { id: feature.id } });
    expect((await prisma.testCase.findFirstOrThrow()).featureId).toBeNull();
    expect((await prisma.bug.findFirstOrThrow()).featureId).toBeNull();
  });

  it('answers 404 for an unknown or malformed project id', async () => {
    await call('get', '/projects/demo').expect(404);
    await call('get', '/projects/7d1c4c1e-6a0e-4b8e-9d0c-0c6a0f1f2a3b').expect(
      404,
    );
  });
});
