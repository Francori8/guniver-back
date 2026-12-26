import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { RoleName } from '../src/shared/Types/roles.enum';
import { MailService } from '../src/modules/Mail/mail.service';
import { hashToken } from '../src/modules/Auth/token.util';
import {
  createTestApp,
  closeTestApp,
  seedRole,
  seedUser,
  findUserByEmail,
} from './utils/e2e-setup';

// La base solo guarda el hash: el token en claro se toma del link del mail.
function captureResetToken(app: INestApplication) {
  const spy = jest
    .spyOn(app.get(MailService), 'sendPasswordResetEmail')
    .mockResolvedValue(undefined);
  return {
    token: () => new URL(spy.mock.calls.at(-1)![2]).searchParams.get('token')!,
    restore: () => spy.mockRestore(),
  };
}

describe('Auth (e2e)', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    app = await createTestApp();

    const adminRole = await seedRole(app, RoleName.ADMIN);
    await seedUser(app, {
      email: 'admin@guniver.test',
      password: 'AdminPass123',
      firstName: 'Admin',
      lastName: 'User',
      role: adminRole,
    });

    const studentRole = await seedRole(app, RoleName.STUDENT);
    await seedUser(app, {
      email: 'student@guniver.test',
      password: 'StudentPass123',
      firstName: 'Student',
      lastName: 'User',
      role: studentRole,
      isActive: false,
    });
  });

  afterAll(async () => {
    await closeTestApp(app);
  });

  it('POST /auth/login rejects wrong credentials', async () => {
    await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email: 'admin@guniver.test', password: 'wrong-password' })
      .expect(401);
  });

  it('POST /auth/login succeeds and returns an access token', async () => {
    const response = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email: 'admin@guniver.test', password: 'AdminPass123' })
      .expect(201);

    expect(response.body.access_token).toBeDefined();
    expect(response.body.user.email).toBe('admin@guniver.test');
  });

  it('GET /auth/me returns 401 without a token', async () => {
    await request(app.getHttpServer()).get('/auth/me').expect(401);
  });

  it('GET /auth/me returns the current user with a valid bearer token', async () => {
    const login = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email: 'admin@guniver.test', password: 'AdminPass123' })
      .expect(201);

    const token = login.body.access_token;

    const me = await request(app.getHttpServer())
      .get('/auth/me')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    expect(me.body.user.email).toBe('admin@guniver.test');
  });

  it('POST /auth/logout responds successfully', async () => {
    await request(app.getHttpServer()).post('/auth/logout').expect(201);
  });

  it('POST /auth/forgot-password always responds 200, even for an unknown email', async () => {
    await request(app.getHttpServer())
      .post('/auth/forgot-password')
      .send({ email: 'no-existe@guniver.test' })
      .expect(201);
  });

  it('POST /auth/forgot-password stores only the hash of the reset token', async () => {
    const mail = captureResetToken(app);
    await request(app.getHttpServer())
      .post('/auth/forgot-password')
      .send({ email: 'admin@guniver.test' })
      .expect(201);

    const token = mail.token();
    mail.restore();
    const user = await findUserByEmail(app, 'admin@guniver.test');
    expect(user?.passwordResetToken).toBe(hashToken(token));
    expect(user?.passwordResetToken).not.toBe(token);
    expect(user?.passwordResetTokenExpiresAt).toBeDefined();
  }, 10000);

  it('POST /auth/reset-password rejects an invalid token', async () => {
    await request(app.getHttpServer())
      .post('/auth/reset-password')
      .send({ token: 'not-a-real-token', password: 'NuevaPass123' })
      .expect(400);
  });

  it('POST /auth/reset-password sets a new password and logs the user in', async () => {
    const mail = captureResetToken(app);
    await request(app.getHttpServer())
      .post('/auth/forgot-password')
      .send({ email: 'admin@guniver.test' })
      .expect(201);

    const token = mail.token();
    mail.restore();

    const response = await request(app.getHttpServer())
      .post('/auth/reset-password')
      .send({ token, password: 'NuevaPass123' })
      .expect(201);

    expect(response.body.access_token).toBeDefined();
    expect(response.body.user.email).toBe('admin@guniver.test');

    await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email: 'admin@guniver.test', password: 'NuevaPass123' })
      .expect(201);

    await request(app.getHttpServer())
      .post('/auth/reset-password')
      .send({ token, password: 'OtraPass123' })
      .expect(400);
  });

  it('POST /auth/change-password requires authentication', async () => {
    await request(app.getHttpServer())
      .post('/auth/change-password')
      .send({ currentPassword: 'StudentPass123', newPassword: 'NuevaPass456' })
      .expect(401);
  });

  it('POST /auth/change-password rejects the wrong current password', async () => {
    const login = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email: 'admin@guniver.test', password: 'NuevaPass123' })
      .expect(201);

    await request(app.getHttpServer())
      .post('/auth/change-password')
      .set('Authorization', `Bearer ${login.body.access_token}`)
      .send({ currentPassword: 'wrong-password', newPassword: 'NuevaPass456' })
      .expect(400);
  });

  it('POST /auth/change-password updates the password when the current one is correct', async () => {
    const login = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email: 'admin@guniver.test', password: 'NuevaPass123' })
      .expect(201);

    await request(app.getHttpServer())
      .post('/auth/change-password')
      .set('Authorization', `Bearer ${login.body.access_token}`)
      .send({ currentPassword: 'NuevaPass123', newPassword: 'NuevaPass456' })
      .expect(201);

    await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email: 'admin@guniver.test', password: 'NuevaPass123' })
      .expect(401);

    await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email: 'admin@guniver.test', password: 'NuevaPass456' })
      .expect(201);
  });
});
