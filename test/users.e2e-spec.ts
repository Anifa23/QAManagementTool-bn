import { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { User } from '../src/generated/prisma/client';
import { PrismaService } from '../src/prisma/prisma.service';
import { bearer, emptyDatabase, person, startApp } from './helpers';

describe('Team', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let admin: User;
  let member: User;
  let other: User;

  beforeAll(async () => {
    ({ app, prisma } = await startApp());
  });
  beforeEach(async () => {
    await emptyDatabase(prisma);
    admin = await prisma.user.create({
      data: person({ name: 'Anifa', role: 'ADMIN' }),
    });
    member = await prisma.user.create({ data: person({ name: 'Habib' }) });
    other = await prisma.user.create({ data: person({ name: 'Kay' }) });
  });
  afterAll(() => app.close());

  const as = (user: User) => {
    const http = request(app.getHttpServer());
    const auth = bearer(user.email);
    return {
      get: (path: string) => http.get(`/api/v1${path}`).set(...auth),
      post: (path: string, body: object) =>
        http
          .post(`/api/v1${path}`)
          .set(...auth)
          .send(body),
      patch: (path: string, body: object) =>
        http
          .patch(`/api/v1${path}`)
          .set(...auth)
          .send(body),
      delete: (path: string) => http.delete(`/api/v1${path}`).set(...auth),
    };
  };
  const newcomer = {
    name: 'Clement',
    email: 'clement@growrwanda.com',
    jobTitle: 'Senior product designer',
    department: 'DESIGN',
    reviewLevel: 'LEAD',
  };

  it('§3.4: members can see the team but not change it', async () => {
    const list = await as(member).get('/users').expect(200);
    expect(list.body.map((user: User) => user.name)).toEqual([
      'Anifa',
      'Habib',
      'Kay',
    ]);
    await as(member).post('/users', newcomer).expect(403);
    await as(member)
      .patch(`/users/${member.id}`, { role: 'ADMIN' })
      .expect(403);
    await as(member).delete(`/users/${other.id}`).expect(403);
  });

  it('FR-STD-5: an admin adds a person, and the change is logged', async () => {
    const res = await as(admin).post('/users', newcomer).expect(201);
    expect(res.body).toMatchObject({ ...newcomer, role: 'MEMBER' });
    expect(await prisma.auditLog.findMany()).toMatchObject([
      { action: 'user.create', userId: admin.id, entityId: res.body.id },
    ]);
  });

  it('FR-STD-5: names and emails are unique, ignoring case', async () => {
    await as(admin)
      .post('/users', { ...newcomer, name: 'habib' })
      .expect(409);
    await as(admin)
      .post('/users', { ...newcomer, email: member.email.toUpperCase() })
      .expect(409);
    await as(admin).patch(`/users/${other.id}`, { name: 'HABIB' }).expect(409);
  });

  it('refuses an email that could never sign in', async () => {
    const res = await as(admin)
      .post('/users', { ...newcomer, email: 'clement@gmail.com' })
      .expect(400);
    expect(res.body.message).toMatch(/@growrwanda\.com/);
  });

  it('names each field that is wrong', async () => {
    const res = await as(admin)
      .post('/users', { ...newcomer, name: ' ', department: 'SALES' })
      .expect(400);
    expect(
      res.body.details.map((problem: { path: string }) => problem.path),
    ).toEqual(expect.arrayContaining(['name', 'department']));
  });

  it('FR-STD-4: an admin changes a review level, and the log says from what', async () => {
    const res = await as(admin)
      .patch(`/users/${member.id}`, { reviewLevel: 'LEAD' })
      .expect(200);
    expect(res.body.reviewLevel).toBe('LEAD');
    expect(await prisma.auditLog.findFirst()).toMatchObject({
      action: 'user.update',
      data: { reviewLevel: { from: 'PEER', to: 'LEAD' } },
    });
  });

  it('BR-TEAM-2: removing keeps the person, and adding them again restores them', async () => {
    await as(admin).delete(`/users/${other.id}`).expect(204);
    const kept = await prisma.user.findUniqueOrThrow({
      where: { id: other.id },
    });
    expect(kept.active).toBe(false);
    const list = await as(admin).get('/users').expect(200);
    expect(list.body).toHaveLength(2);

    const restored = await as(admin)
      .post('/users', { ...newcomer, name: 'Kay', email: other.email })
      .expect(201);
    expect(restored.body.id).toBe(other.id);
  });

  it('BR-TEAM-1: the team never drops below two, even with two removals at once', async () => {
    await prisma.user.update({
      where: { id: member.id },
      data: { role: 'ADMIN' },
    });
    const results = await Promise.all([
      as(admin).delete(`/users/${other.id}`),
      as(member).delete(`/users/${admin.id}`),
    ]);
    expect(results.map((res) => res.status).sort()).not.toEqual([204, 204]);
    expect(
      await prisma.user.count({ where: { active: true } }),
    ).toBeGreaterThanOrEqual(2);
  });

  it('keeps at least one admin', async () => {
    await as(admin).delete(`/users/${admin.id}`).expect(409);
    const res = await as(admin)
      .patch(`/users/${admin.id}`, { role: 'MEMBER' })
      .expect(409);
    expect(res.body.message).toMatch(/only admin/);
  });

  it("BR-TEAM-2: won't remove someone with an open review until reviews can be reassigned", async () => {
    await prisma.project.create({
      data: {
        name: 'P',
        client: 'Client A',
        department: 'DESIGN',
        workType: 'DESIGN',
        reviews: {
          create: {
            num: 1,
            title: 'Poster',
            workType: 'DESIGN',
            authorId: member.id,
            clientFacing: false,
            risk: 'ROUTINE',
            content: 'x',
            stages: {
              create: {
                order: 0,
                level: 'PEER',
                status: 'WAITING',
                reviewerId: other.id,
              },
            },
          },
        },
      },
    });
    const res = await as(admin).delete(`/users/${other.id}`).expect(409);
    expect(res.body.message).toMatch(/1 open review\./);
  });

  it('answers 404 for a person who does not exist', async () => {
    await as(admin).delete('/users/not-a-uuid').expect(404);
    await as(admin)
      .patch('/users/7d1c4c1e-6a0e-4b8e-9d0c-0c6a0f1f2a3b', { name: 'X' })
      .expect(404);
  });
});
