import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { createTestApp, closeTestApp } from './utils/e2e-setup';

describe('Auth throttling (e2e)', () => {
  let app: INestApplication<App>;

  // configureApp confía en un proxy (trust proxy): la IP del cliente sale del
  // X-Forwarded-For, como cuando el request pasa por el proxy de Railway.
  const attempt = (clientIp: string) =>
    request(app.getHttpServer())
      .post('/auth/login')
      .set('X-Forwarded-For', clientIp)
      .send({ email: 'nadie@guniver.test', password: 'Incorrecta123' });

  beforeAll(async () => {
    app = await createTestApp();
  });

  afterAll(async () => {
    await closeTestApp(app);
  });

  it('blocks the 11th login attempt within a minute from the same client', async () => {
    for (let i = 0; i < 10; i++) {
      await attempt('203.0.113.10').expect(401);
    }
    await attempt('203.0.113.10').expect(429);
  });

  it('counts each client behind the proxy separately', async () => {
    await attempt('203.0.113.11').expect(401);
  });
});
