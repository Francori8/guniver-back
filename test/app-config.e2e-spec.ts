import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { createTestApp, closeTestApp } from './utils/e2e-setup';

describe('App config (e2e)', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    app = await createTestApp();
  });

  afterAll(async () => {
    await closeTestApp(app);
  });

  it('sends the security headers set by helmet', async () => {
    const response = await request(app.getHttpServer())
      .get('/public/universities')
      .expect(200);

    expect(response.headers['x-content-type-options']).toBe('nosniff');
    expect(response.headers['x-frame-options']).toBe('SAMEORIGIN');
    expect(response.headers['x-powered-by']).toBeUndefined();
  });

  it('rejects JSON bodies above the general 2MB limit', async () => {
    await request(app.getHttpServer())
      .post('/access-requests')
      .set('Content-Type', 'application/json')
      .send(JSON.stringify({ firstName: 'x'.repeat(3 * 1024 * 1024) }))
      .expect(413);
  });
});
