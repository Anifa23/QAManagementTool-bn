import { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { savePassword } from '../src/auth/password';
import { PrismaService } from '../src/prisma/prisma.service';
import { emptyDatabase, person, startApp, tokenFor } from './helpers';

describe('Sign-in', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  const email = 'habib@growrwanda.com';

  beforeAll(async () => {
    ({ app, prisma } = await startApp());
  });
  beforeEach(async () => {
    await emptyDatabase(prisma);
    await prisma.user.create({ data: person({ name: 'Habib', email }) });
  });
  afterAll(() => app.close());

  const me = (token?: string) => {
    const req = request(app.getHttpServer()).get('/api/v1/me');
    return token ? req.set('Authorization', `Bearer ${token}`) : req;
  };

  it('returns the signed-in person, whatever the case of their email', async () => {
    const res = await me(tokenFor('Habib@GrowRwanda.com')).expect(200);
    expect(res.body).toMatchObject({ name: 'Habib', email, role: 'MEMBER' });
  });

  it('refuses a request without a token', async () => {
    const res = await me().expect(401);
    expect(res.body.message).toBe('Please sign in to continue.');
  });

  it.each([
    ['signed with another secret', { secret: 'someone-else' }],
    ['expired', { expiresIn: -10 }],
    ['from another issuer', { issuer: 'elsewhere' }],
    ['meant for another service', { audience: 'other-api' }],
    ['signed with another algorithm', { algorithm: 'HS512' as const }],
  ])('refuses a token that is %s', async (_name, overrides) => {
    await me(tokenFor(email, overrides)).expect(401);
  });

  it('NFR-SEC-1: refuses accounts outside the company domain', async () => {
    for (const outsider of [
      'habib@gmail.com',
      'habib@growrwanda.com.evil.com',
      'habib@notgrowrwanda.com',
    ]) {
      await prisma.user.create({ data: person({ email: outsider }) });
      await me(tokenFor(outsider)).expect(403);
    }
  });

  it("refuses a company account that isn't on the team", async () => {
    const res = await me(tokenFor('stranger@growrwanda.com')).expect(403);
    expect(res.body.message).toMatch(/not on the Second Look team/);
  });

  it('BR-TEAM-2: a removed person loses access on their next request', async () => {
    const token = tokenFor(email);
    await me(token).expect(200);
    await prisma.user.update({ where: { email }, data: { active: false } });
    await me(token).expect(403);
  });

  describe('with an email and password', () => {
    const password = 'correct horse battery';
    const post = (path: string, body: object, token?: string) => {
      const req = request(app.getHttpServer()).post(`/api/v1/auth/${path}`);
      if (token) req.set('Authorization', `Bearer ${token}`);
      return req.send(body);
    };
    const signIn = (who: string, secret: string) =>
      post('sign-in', { email: who, password: secret });

    // Each test has its own person, because tries are counted per account.
    async function member(mailbox: string) {
      const user = await prisma.user.create({
        data: person({ email: `${mailbox}@growrwanda.com` }),
      });
      await savePassword(prisma, user.id, password);
      return user;
    }

    it('signs in, and the session key it returns works in a token', async () => {
      const user = await member('kay');
      const res = await signIn('Kay@GrowRwanda.com', password).expect(200);
      expect(res.body.user).toMatchObject({ id: user.id, email: user.email });
      expect(JSON.stringify(res.body)).not.toMatch(/scrypt|hash/);
      const { sessionKey } = res.body;
      await me(tokenFor(user.email, { sessionKey })).expect(200);
      // NFR-SEC-6
      expect(await prisma.auditLog.findMany()).toMatchObject([
        { action: 'auth.sign_in', userId: user.id, entityId: user.id },
      ]);
    });

    it('gives the same answer whatever is wrong', async () => {
      await member('clement');
      const gone = await member('gone');
      await prisma.user.update({
        where: { id: gone.id },
        data: { active: false },
      });
      const answers = [
        await signIn('clement@growrwanda.com', 'wrong password'),
        await signIn('stranger@growrwanda.com', password),
        await signIn('gone@growrwanda.com', password),
        await signIn('habib@growrwanda.com', password), // has no usable password
      ];
      for (const { status, body } of answers) {
        expect(status).toBe(401);
        expect(body.message).toBe(
          "That email and password don't match. Check them and try again.",
        );
      }
      expect(await prisma.auditLog.count()).toBe(0);
    });

    it('stops guessing after 10 tries, for that account only', async () => {
      await member('target');
      await member('colleague');
      for (let i = 0; i < 10; i++) {
        await signIn('target@growrwanda.com', `guess ${i}`).expect(401);
      }
      const blocked = await signIn('TARGET@growrwanda.com', password);
      expect(blocked.status).toBe(429);
      expect(blocked.body.message).toBe(
        'Too many tries. Wait 15 minutes, then try again.',
      );
      await signIn('colleague@growrwanda.com', password).expect(200);
    });

    it('changing the password ends every open session', async () => {
      const { email: who } = await member('queen');
      const first = await signIn(who, password).expect(200);
      const token = tokenFor(who, { sessionKey: first.body.sessionKey });
      const change = (currentPassword: string, newPassword: string) =>
        post('password', { currentPassword, newPassword }, token);

      const wrong = await change('not my password', 'a new password');
      expect(wrong.status).toBe(400);
      expect(wrong.body.message).toBe("Your current password isn't right.");
      await change(password, 'short').expect(400);
      await change(password, password).expect(400);
      await me(token).expect(200);

      await change(password, 'a new password').expect(204);
      await me(token).expect(401);
      await signIn(who, password).expect(401);
      const again = await signIn(who, 'a new password').expect(200);
      const { sessionKey } = again.body;
      await me(tokenFor(who, { sessionKey })).expect(200);
    });

    it('a token without the session key is refused', async () => {
      await member('cedrick');
      await me(tokenFor('cedrick@growrwanda.com')).expect(401);
      await post('password', {
        currentPassword: password,
        newPassword: 'a new password',
      }).expect(401);
    });
  });
});
