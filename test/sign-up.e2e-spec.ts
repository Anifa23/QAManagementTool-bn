import { execFileSync } from 'node:child_process';
import { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { PrismaService } from '../src/prisma/prisma.service';
import { emptyDatabase, person, startApp } from './helpers';

describe('Sign-up', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;

  beforeAll(async () => {
    ({ app, prisma } = await startApp());
  });
  beforeEach(() => emptyDatabase(prisma));
  afterAll(() => app.close());

  const eric = {
    name: 'Eric',
    email: 'eric@growrwanda.com',
    jobTitle: 'Accountant',
    department: 'ACCOUNTING',
    password: 'correct horse battery',
  };
  const post = (path: string, body: object) =>
    request(app.getHttpServer()).post(`/api/v1/auth/${path}`).send(body);
  const signUp = (changes: object = {}) =>
    post('sign-up', { ...eric, ...changes });
  const signIn = (email: string, password = eric.password) =>
    post('sign-in', { email, password });

  it('creates a member at peer level, who can sign in straight away', async () => {
    const res = await signUp({
      name: ' Eric ',
      email: ' Eric@GrowRwanda.com ',
    }).expect(201);
    expect(res.body).toEqual({
      id: expect.any(String),
      name: 'Eric',
      email: 'eric@growrwanda.com',
      jobTitle: 'Accountant',
      department: 'ACCOUNTING',
      reviewLevel: 'PEER',
      role: 'MEMBER',
      active: true,
    });
    await signIn(eric.email).expect(200);
    // NFR-SEC-6
    const { id } = res.body;
    expect(
      await prisma.auditLog.findMany({ orderBy: { createdAt: 'asc' } }),
    ).toMatchObject([
      { action: 'user.sign_up', userId: id, entityId: id },
      { action: 'auth.sign_in', userId: id, entityId: id },
    ]);
  });

  it("doesn't let anyone choose their own role or review level", async () => {
    for (const extra of [
      { role: 'ADMIN' },
      { reviewLevel: 'CEO' },
      { active: true },
    ]) {
      await signUp(extra).expect(400);
    }
    expect(await prisma.user.count()).toBe(0);
  });

  it('NFR-SEC-1: accepts emails on the company domain only', async () => {
    for (const email of ['eric@gmail.com', 'eric@growrwanda.com.evil.com']) {
      const res = await signUp({ email }).expect(400);
      expect(res.body.message).toMatch(/^Use an @growrwanda\.com email\./);
    }
    expect(await prisma.user.count()).toBe(0);
  });

  it('never opens an account that exists, even of someone who was removed', async () => {
    const gone = await prisma.user.create({
      data: person({ email: 'gone@growrwanda.com', active: false }),
    });
    const here = await prisma.user.create({
      data: person({ email: 'here@growrwanda.com' }),
    });
    for (const { email } of [gone, here]) {
      const res = await signUp({ email: email.toUpperCase() }).expect(409);
      expect(res.body.message).toMatch(/already an account with that email/);
      await signIn(email).expect(401);
    }
    expect(await prisma.user.findMany({ orderBy: { email: 'asc' } })).toEqual([
      gone,
      here,
    ]);
  });

  it('FR-STD-5: refuses a name that is taken, ignoring case', async () => {
    await prisma.user.create({ data: person({ name: 'Eric' }) });
    const res = await signUp({ name: 'ERIC' }).expect(409);
    expect(res.body.message).toMatch(/Add your last name/);
  });

  it('names each field that is wrong', async () => {
    const res = await signUp({
      name: ' ',
      email: 'eric',
      jobTitle: 'x'.repeat(121),
      department: 'SALES',
      password: 'too short',
    }).expect(400);
    const problems = Object.fromEntries(
      res.body.details.map((problem: { path: string; message: string }) => [
        problem.path,
        problem.message,
      ]),
    );
    expect(problems).toMatchObject({
      name: 'Enter a name.',
      email: 'Enter an email.',
      jobTitle: 'Use 120 characters or fewer.',
      department: expect.any(String),
      password: 'Use at least 10 characters.',
    });
  });

  it('creates one account when the same form arrives twice at once', async () => {
    const answers = await Promise.all([signUp(), signUp()]);
    expect(answers.map(({ status }) => status).sort()).toEqual([201, 409]);
    expect(await prisma.user.count()).toBe(1);
    expect(await prisma.password.count()).toBe(1);
  });

  it.each([
    ['email', { email: eric.email, name: 'Somebody else' }],
    ['name', { email: 'somebody.else@growrwanda.com', name: eric.name }],
  ])(
    'admin:add locks out a stranger who signed up with that %s first',
    async (_what, stranger) => {
      await signUp(stranger).expect(201);
      const addAdmin = () =>
        execFileSync('pnpm', ['admin:add', eric.email, eric.name], {
          encoding: 'utf8',
        });
      const issued = /^Password: (\S+)$/m.exec(addAdmin())?.[1];
      expect(issued).toBeDefined();

      await signIn(eric.email, eric.password).expect(401);
      const res = await signIn(eric.email, issued).expect(200);
      expect(res.body.user.role).toBe('ADMIN');

      // A second run leaves the admin and their password alone.
      expect(addAdmin()).toMatch(/already an admin/);
      await signIn(eric.email, issued).expect(200);
    },
    30_000,
  );

  it('stops a flood of sign-ups, without stopping sign-in', async () => {
    // An app of its own, so that the tests above aren't counted.
    const flooded = await startApp();
    try {
      const http = request(flooded.app.getHttpServer());
      for (let i = 0; i < 30; i++) {
        await http.post('/api/v1/auth/sign-up').send({}).expect(400);
      }
      const res = await http.post('/api/v1/auth/sign-up').send(eric);
      expect(res.status).toBe(429);
      expect(res.body.message).toMatch(/^Too many tries\. Wait 15 minutes/);
      await http
        .post('/api/v1/auth/sign-in')
        .send({ email: eric.email, password: eric.password })
        .expect(401);
    } finally {
      await flooded.app.close();
    }
  });
});
