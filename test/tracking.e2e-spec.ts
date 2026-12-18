import { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { User } from '../src/generated/prisma/client';
import { PrismaService } from '../src/prisma/prisma.service';
import { bearer, emptyDatabase, person, startApp } from './helpers';

describe('Features, tests and bugs', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let habib: User;
  let anifa: User;
  let projectId: string;

  beforeAll(async () => {
    ({ app, prisma } = await startApp());
  });
  beforeEach(async () => {
    await emptyDatabase(prisma);
    habib = await prisma.user.create({ data: person({ name: 'Habib' }) });
    anifa = await prisma.user.create({ data: person({ name: 'Anifa' }) });
    projectId = await newProject();
  });
  afterAll(() => app.close());

  async function newProject() {
    const { id } = await prisma.project.create({
      data: {
        name: 'Ordering',
        client: 'Client A',
        department: 'ENGINEERING',
        workType: 'CODE',
      },
    });
    return id;
  }

  const call = (
    user: User,
    method: 'get' | 'post' | 'patch' | 'delete',
    path: string,
    body?: object,
  ) =>
    request(app.getHttpServer())
      [method](`/api/v1${path}`)
      .set(...bearer(user.email))
      .send(body);

  async function add(
    kind: 'features' | 'tests' | 'bugs',
    body: object,
    user = habib,
  ) {
    const res = await call(
      user,
      'post',
      `/projects/${projectId}/${kind}`,
      body,
    );
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    return res.body;
  }
  const step = (user: User, bugId: string, action: string) =>
    call(user, 'post', `/bugs/${bugId}/${action}`);
  async function fix(bugId: string) {
    await step(habib, bugId, 'start').expect(200);
    await step(habib, bugId, 'fixed').expect(200);
  }

  it('§15 critical flow: feature, failing test, bug, fix, verified by someone else, done', async () => {
    const feature = await add('features', {
      title: 'Opening hours',
      acceptance: ['Closed at 21:00', '  ', 'Open at 08:00'],
    });
    expect(feature).toMatchObject({
      num: 1,
      acceptance: ['Closed at 21:00', 'Open at 08:00'],
    });
    const done = () =>
      call(habib, 'patch', `/features/${feature.id}`, { status: 'DONE' });
    expect((await done().expect(409)).body.message).toMatch(/no test cases/);

    const test = await add('tests', {
      title: 'Orders stop at closing time',
      kind: 'MANUAL',
      steps: 'Order at 21:00',
      expected: 'Refused',
      featureId: feature.id,
    });
    const failed = await call(habib, 'post', `/tests/${test.id}/results`, {
      result: 'FAIL',
    }).expect(200);
    expect(failed.body.bugDraft).toEqual({
      title: 'Fails: Orders stop at closing time',
      details: 'Steps:\nOrder at 21:00\n\nExpected: Refused\n\nActual: ',
      severity: 'HIGH',
      foundBy: 'INTERNAL_REVIEW',
      testId: test.id,
      featureId: feature.id,
    });

    const bug = await add('bugs', failed.body.bugDraft);
    expect((await done().expect(409)).body.message).toBe(
      "F-1 can't be done yet: T-1 hasn't passed and B-1 isn't verified.",
    );

    const started = await step(habib, bug.id, 'start').expect(200);
    expect(started.body.assignee.name).toBe('Habib');
    await step(habib, bug.id, 'fixed').expect(200);
    const own = await step(habib, bug.id, 'verify').expect(403);
    expect(own.body.message).toMatch(/someone else has to verify/);
    const verified = await step(anifa, bug.id, 'verify').expect(200);
    expect(verified.body).toMatchObject({
      status: 'VERIFIED',
      fixedBy: { name: 'Habib' },
      verifiedBy: { name: 'Anifa' },
      test: { result: 'PASS' },
    });
    await done().expect(200);

    const history = await call(habib, 'get', `/tests/${test.id}`).expect(200);
    expect(
      history.body.runs.map((run: { result: string; by: User }) => [
        run.result,
        run.by.name,
      ]),
    ).toEqual([
      ['PASS', 'Anifa'],
      ['FAIL', 'Habib'],
    ]);
    const log = await prisma.auditLog.findMany({
      orderBy: { createdAt: 'asc' },
    });
    expect(log.map((entry) => entry.action)).toEqual([
      'bug.start',
      'bug.fixed',
      'bug.verify',
    ]);
  });

  it('keeps where the requirements are, and which email or recording', async () => {
    const feature = await add('features', { title: 'Promo codes' });
    expect(feature).toMatchObject({
      requirementSources: [],
      source: 'INTERNAL',
    });
    const change = (body: object) =>
      call(habib, 'patch', `/features/${feature.id}`, body);
    const kickOff = { kind: 'RECORDING', subject: 'Kick-off with Client A' };
    const places = [
      {
        kind: 'ASANA',
        subject: null,
        reference: 'https://app.asana.com/0/1/2',
      },
      { ...kickOff, reference: 'https://drive.google.com/file/d/1' },
      { ...kickOff, reference: null },
    ];
    const changed = await change({ requirementSources: places }).expect(200);
    expect(changed.body).toMatchObject({
      requirementSources: places,
      source: 'CLIENT_CALL',
    });
    // Changing something else leaves them alone.
    await change({ title: 'Discount codes' }).expect(200);
    const detail = await call(habib, 'get', `/features/${feature.id}`);
    expect(detail.body.requirementSources).toEqual(places);

    const refused = await change({
      requirementSources: [{ kind: 'OTHER', reference: 'javascript:alert(1)' }],
    }).expect(400);
    expect(refused.body.details[0].message).toMatch(/starts with https/);
    await change({ requirementSources: [] }).expect(200);
    expect(await prisma.requirementSource.count()).toBe(0);
  });

  it('looks for an email in the mailbox of the person who adds it, unless they name another', async () => {
    const email = { kind: 'EMAIL', subject: 'Opening hours' };
    const feature = await add('features', {
      title: 'Opening hours',
      requirementSources: [
        email,
        { ...email, reference: 'info@growrwanda.com' },
      ],
    });
    expect(feature).toMatchObject({
      requirementSources: [
        { ...email, reference: habib.email },
        { ...email, reference: 'info@growrwanda.com' },
      ],
      source: 'CLIENT_EMAIL',
    });

    // Someone else adds an email of their own, and the first one stays in Habib's.
    const [first] = feature.requirementSources;
    const promo = { kind: 'EMAIL', subject: 'Promo codes' };
    const changed = await call(anifa, 'patch', `/features/${feature.id}`, {
      requirementSources: [first, { ...promo, reference: '' }],
    }).expect(200);
    expect(changed.body.requirementSources).toEqual([
      first,
      { ...promo, reference: anifa.email },
    ]);

    const refused = await call(
      habib,
      'post',
      `/projects/${projectId}/features`,
      { title: 'Promo codes', requirementSources: [{ kind: 'EMAIL' }] },
    ).expect(400);
    expect(refused.body.details).toEqual([
      {
        path: 'requirementSources.0.subject',
        message: 'Enter the subject of the email.',
      },
    ]);
  });

  it('FR-FEA-2: sums up tests and open bugs for the board', async () => {
    const feature = await add('features', { title: 'Promo codes' });
    for (const result of ['PASS', 'FAIL'] as const) {
      const test = await add('tests', {
        title: result,
        kind: 'AI',
        featureId: feature.id,
      });
      await call(habib, 'post', `/tests/${test.id}/results`, { result });
    }
    await add('bugs', { title: 'Wrong total', featureId: feature.id });
    const board = await call(habib, 'get', `/projects/${projectId}/features`);
    expect(board.body[0]).toMatchObject({
      tests: { total: 2, passed: 1, failed: 1 },
      openBugs: 1,
    });
    const detail = await call(habib, 'get', `/features/${feature.id}`);
    expect(detail.body.testCases).toHaveLength(2);
    expect(detail.body.bugs).toHaveLength(1);
  });

  it('numbers items per project, even when many are added at once', async () => {
    const added = await Promise.all(
      Array.from({ length: 8 }, (_, i) => add('features', { title: `F${i}` })),
    );
    expect(added.map((f) => f.num).sort()).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    projectId = await newProject();
    expect((await add('features', { title: 'Other project' })).num).toBe(1);
  });

  it('links stay inside the project', async () => {
    const elsewhere = await add('features', { title: 'Elsewhere' });
    projectId = await newProject();
    for (const [kind, body] of [
      ['tests', { title: 'T', kind: 'MANUAL' }],
      ['bugs', { title: 'B' }],
    ] as const) {
      await call(habib, 'post', `/projects/${projectId}/${kind}`, {
        ...body,
        featureId: elsewhere.id,
      }).expect(400);
    }
  });

  it('BR-TST-1: a scripted test only takes results from running it', async () => {
    const scripted = await add('tests', {
      title: 'Scripted',
      kind: 'AUTOMATED',
      code: 'expect(1).toBe(1)',
    });
    await call(habib, 'post', `/tests/${scripted.id}/results`, {
      result: 'PASS',
    }).expect(409);
    // FR-TST-3: without a script it runs in CI, and a person records the result.
    const inCi = await add('tests', { title: 'In CI', kind: 'AUTOMATED' });
    await call(habib, 'post', `/tests/${inCi.id}/results`, {
      result: 'PASS',
    }).expect(200);
    await call(habib, 'post', `/tests/${inCi.id}/results`, {
      result: 'NOT_RUN',
    }).expect(400);
  });

  it('FR-TST-8: history shows the last 10 runs, newest first', async () => {
    const test = await add('tests', { title: 'T', kind: 'MANUAL' });
    for (let i = 0; i < 11; i++) {
      await call(habib, 'post', `/tests/${test.id}/results`, {
        result: i === 10 ? 'BLOCKED' : 'PASS',
      }).expect(200);
    }
    const { body } = await call(habib, 'get', `/tests/${test.id}`);
    expect(body.runs).toHaveLength(10);
    expect(body.runs[0].result).toBe('BLOCKED');
    expect(await prisma.testRun.count()).toBe(11);
  });

  it('BR-BUG-2: an automated test must pass after the fix before verifying', async () => {
    const test = await add('tests', { title: 'In CI', kind: 'AUTOMATED' });
    const record = (result: string) =>
      call(habib, 'post', `/tests/${test.id}/results`, { result }).expect(200);
    const bug = await add('bugs', { title: 'B', testId: test.id });
    await record('PASS');
    await fix(bug.id);
    const stale = await step(anifa, bug.id, 'verify').expect(409);
    expect(stale.body.message).toMatch(/T-1 hasn't passed since the fix/);
    await record('FAIL');
    const failing = await step(anifa, bug.id, 'verify').expect(409);
    expect(failing.body.message).toBe(
      "T-1 still fails, so B-1 can't be verified yet.",
    );
    await record('PASS');
    await step(anifa, bug.id, 'verify').expect(200);
  });

  it('BR-BUG-4: a client-found bug needs a regression test, and keeps it', async () => {
    const clientBug = { title: 'Ordered after closing', foundBy: 'CLIENT' };
    const refused = await call(
      habib,
      'post',
      `/projects/${projectId}/bugs`,
      clientBug,
    ).expect(400);
    expect(refused.body.message).toMatch(/needs a check/);
    expect(await prisma.bug.count()).toBe(0);

    const bug = await add('bugs', {
      ...clientBug,
      regressionTest: { title: 'Closed at 21:00', kind: 'MANUAL' },
    });
    expect(bug.regressionTest).toMatchObject({ title: 'Closed at 21:00' });
    const test = await prisma.testCase.findFirstOrThrow();
    expect(test.origin).toBe('CLIENT_CORRECTION');

    await call(habib, 'patch', `/bugs/${bug.id}`, {
      regressionTestId: null,
    }).expect(400);
    const kept = await call(habib, 'delete', `/tests/${test.id}`).expect(409);
    expect(kept.body.message).toMatch(/T-1 is the check for B-1/);

    // An internal bug can't become a client one without a check either.
    const internal = await add('bugs', { title: 'Typo' });
    await call(habib, 'patch', `/bugs/${internal.id}`, {
      foundBy: 'CLIENT',
    }).expect(400);
    await call(habib, 'patch', `/bugs/${internal.id}`, {
      foundBy: 'CLIENT',
      regressionTestId: test.id,
    }).expect(200);
  });

  it('BR-BUG-5: adds the standard line to the work type of the project', async () => {
    await prisma.standard.create({
      data: { workType: 'CODE', lines: ['Has tests'] },
    });
    await add('bugs', {
      title: 'Ordered after closing',
      foundBy: 'CLIENT',
      regressionTest: { title: 'Closed at 21:00', kind: 'MANUAL' },
      standardLine: 'Opening hours are tested at the exact minute',
    });
    const { lines } = await prisma.standard.findUniqueOrThrow({
      where: { workType: 'CODE' },
    });
    expect(lines[0]).toBe('Has tests');
    expect(lines[1]).toMatch(
      /^\[Client correction \d{1,2} \w+\] Opening hours are tested at the exact minute$/,
    );
  });

  it('BR-BUG-6: reopening clears the fixer, who may then verify the next fix', async () => {
    const bug = await add('bugs', { title: 'B' });
    await fix(bug.id);
    const reopened = await step(anifa, bug.id, 'reopen').expect(200);
    expect(reopened.body).toMatchObject({
      status: 'OPEN',
      fixedBy: null,
      fixedAt: null,
    });
    await step(anifa, bug.id, 'start').expect(200);
    await step(anifa, bug.id, 'fixed').expect(200);
    await step(anifa, bug.id, 'verify').expect(403);
    await step(habib, bug.id, 'verify').expect(200);
  });

  it('a bug can only be verified once, even by two people at the same moment', async () => {
    const queen = await prisma.user.create({ data: person({ name: 'Queen' }) });
    const test = await add('tests', { title: 'T', kind: 'MANUAL' });
    const bug = await add('bugs', { title: 'B', testId: test.id });
    await fix(bug.id);
    const results = await Promise.all([
      step(anifa, bug.id, 'verify'),
      step(queen, bug.id, 'verify'),
    ]);
    expect(results.map((res) => res.status).sort()).toEqual([200, 409]);
    expect(await prisma.testRun.count()).toBe(1);
  });

  it('FR-BUG-2: filters by open (the default), client and all', async () => {
    const closed = await add('bugs', { title: 'Closed' });
    await fix(closed.id);
    await step(anifa, closed.id, 'verify').expect(200);
    await add('bugs', {
      title: 'From client',
      foundBy: 'CLIENT',
      regressionTest: { title: 'T', kind: 'AI' },
    });
    const titles = async (query: string) =>
      (
        await call(habib, 'get', `/projects/${projectId}/bugs${query}`)
      ).body.map((bug: { title: string }) => bug.title);
    expect(await titles('')).toEqual(['From client']);
    expect(await titles('?filter=client')).toEqual(['From client']);
    expect(await titles('?filter=all')).toEqual(['From client', 'Closed']);
  });

  it('someone who has left can stay on a bug, but cannot be put on one', async () => {
    const queen = await prisma.user.create({ data: person({ name: 'Queen' }) });
    const hers = await add('bugs', { title: 'Hers', assigneeId: queen.id });
    const other = await add('bugs', { title: 'Other' });
    await prisma.user.update({
      where: { id: queen.id },
      data: { active: false },
    });
    const body = { title: 'New title', assigneeId: queen.id };
    await call(habib, 'patch', `/bugs/${hers.id}`, body).expect(200);
    await call(habib, 'patch', `/bugs/${other.id}`, body).expect(400);
  });

  it('lists leave out the long text; one test has it all', async () => {
    const test = await add('tests', {
      title: 'Scripted',
      kind: 'AUTOMATED',
      code: 'expect(1).toBe(1)',
    });
    const list = await call(habib, 'get', `/projects/${projectId}/tests`);
    expect(list.body[0]).toMatchObject({ id: test.id, hasScript: true });
    expect(list.body[0]).not.toHaveProperty('code');
    const one = await call(habib, 'get', `/tests/${test.id}`).expect(200);
    expect(one.body).toMatchObject({ code: 'expect(1).toBe(1)', steps: null });
  });

  it('the status cannot be set directly, around the workflow', async () => {
    const bug = await add('bugs', { title: 'B' });
    await call(habib, 'patch', `/bugs/${bug.id}`, {
      status: 'VERIFIED',
    }).expect(400);
  });
});
