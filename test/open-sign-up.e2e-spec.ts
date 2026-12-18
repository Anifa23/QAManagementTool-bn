import request from 'supertest';
import { expect, it } from 'vitest';

it('ALLOWED_EMAIL_DOMAIN=* lets someone with any email join, sign in and work', async () => {
  // Settings are read when the app is first imported, so this one comes before that.
  process.env.ALLOWED_EMAIL_DOMAIN = '*';
  const { emptyDatabase, startApp, tokenFor } = await import('./helpers');
  const { app, prisma } = await startApp();
  try {
    await emptyDatabase(prisma);
    const http = request(app.getHttpServer());
    const account = {
      email: 'eric@gmail.com',
      password: 'correct horse battery',
    };
    const details = {
      name: 'Eric',
      jobTitle: 'Accountant',
      department: 'ACCOUNTING',
    };
    await http
      .post('/api/v1/auth/sign-up')
      .send({ ...account, ...details })
      .expect(201);

    const signedIn = await http
      .post('/api/v1/auth/sign-in')
      .send(account)
      .expect(200);
    const { sessionKey } = signedIn.body;
    const token = tokenFor(account.email, { sessionKey });
    const projects = await http
      .get('/api/v1/projects')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    expect(projects.body).toEqual([]);
  } finally {
    await app.close();
  }
});
