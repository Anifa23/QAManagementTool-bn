import { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startApp } from './helpers';

describe('API shell', () => {
  let app: NestExpressApplication;

  beforeAll(async () => {
    ({ app } = await startApp());
  });
  afterAll(() => app.close());

  it('NFR-OPS-2: /health is right on the very first call, without signing in', async () => {
    const res = await request(app.getHttpServer()).get('/health').expect(200);
    expect(res.body).toEqual({
      status: 'ok',
      checks: { database: 'up', redis: 'up' },
    });
  });

  it('answers an unknown route with the standard error shape', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/nothing-here')
      .expect(404);
    expect(res.body).toMatchObject({
      statusCode: 404,
      error: 'Not Found',
      path: '/api/v1/nothing-here',
    });
    expect(typeof res.body.message).toBe('string');
  });

  it('says a request is too large, instead of blaming the server', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/projects')
      .send({ name: 'a'.repeat(1_100_000) })
      .expect(413);
    expect(res.body.message).toMatch(/too large to send/);
  });
});
