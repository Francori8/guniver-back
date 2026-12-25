import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { RoleName } from '../src/shared/Types/roles.enum';
import { Role } from '../src/modules/Role/role.entity';
import { University } from '../src/modules/University/university.entity';
import { Career } from '../src/modules/Career/career.entity';
import { MailService } from '../src/modules/Mail/mail.service';
import { hashToken } from '../src/modules/Auth/token.util';
import {
  createTestApp,
  closeTestApp,
  seedRole,
  seedUser,
  seedUniversity,
  seedCareer,
  findUserByEmail,
} from './utils/e2e-setup';

// Suite aparte de auth.e2e-spec: el login tiene un límite de 10 intentos por
// minuto y cada suite arranca con su propio contador.
describe('Auth sessions (e2e)', () => {
  let app: INestApplication<App>;
  let adminToken: string;
  let adminRole: Role;
  let studentRole: Role;
  let university: University;
  let career: Career;

  const login = (email: string, password: string) =>
    request(app.getHttpServer()).post('/auth/login').send({ email, password });
  const me = (token: string) =>
    request(app.getHttpServer()).get('/auth/me').set('Authorization', `Bearer ${token}`);

  beforeAll(async () => {
    app = await createTestApp();

    adminRole = await seedRole(app, RoleName.ADMIN);
    studentRole = await seedRole(app, RoleName.STUDENT);
    await seedUser(app, {
      email: 'admin@guniver.test',
      password: 'AdminPass123',
      firstName: 'Admin',
      lastName: 'User',
      role: adminRole,
    });
    await seedUser(app, {
      email: 'inactiva@guniver.test',
      password: 'InactivaPass123',
      firstName: 'Inactiva',
      lastName: 'User',
      role: studentRole,
      isActive: false,
    });
    university = await seedUniversity(app, { name: 'Universidad de Prueba', acronym: 'UP' });
    career = await seedCareer(app, { name: 'Tecnicatura de Prueba', university });

    adminToken = (await login('admin@guniver.test', 'AdminPass123').expect(201)).body
      .access_token;
  });

  afterAll(async () => {
    await closeTestApp(app);
  });

  it('login answers the same for an unknown email and for a wrong password', async () => {
    const unknown = await login('no-existe@guniver.test', 'Cualquiera123').expect(401);
    const wrong = await login('admin@guniver.test', 'Incorrecta123').expect(401);

    expect(unknown.body.message).toBe(wrong.body.message);
  });

  it('login rejects an inactive account even with the right password', async () => {
    const response = await login('inactiva@guniver.test', 'InactivaPass123').expect(401);

    expect(response.body.message).toContain('no está activa');
  });

  it('change-password invalidates the previous token and returns a new one', async () => {
    await seedUser(app, {
      email: 'cambia@guniver.test',
      password: 'Original123',
      firstName: 'Cambia',
      lastName: 'Clave',
      role: studentRole,
    });
    const oldToken = (await login('cambia@guniver.test', 'Original123').expect(201)).body
      .access_token;

    const response = await request(app.getHttpServer())
      .post('/auth/change-password')
      .set('Authorization', `Bearer ${oldToken}`)
      .send({ currentPassword: 'Original123', newPassword: 'Nueva123456' })
      .expect(201);

    expect(response.body.access_token).toBeDefined();
    await me(oldToken).expect(401);
    await me(response.body.access_token).expect(200);
  });

  it('reset-password closes every open session', async () => {
    await seedUser(app, {
      email: 'reset@guniver.test',
      password: 'Original123',
      firstName: 'Reset',
      lastName: 'User',
      role: studentRole,
    });
    const openSession = (await login('reset@guniver.test', 'Original123').expect(201)).body
      .access_token;

    const spy = jest
      .spyOn(app.get(MailService), 'sendPasswordResetEmail')
      .mockResolvedValue(undefined);
    await request(app.getHttpServer())
      .post('/auth/forgot-password')
      .send({ email: 'reset@guniver.test' })
      .expect(201);
    const token = new URL(spy.mock.calls.at(-1)![2]).searchParams.get('token')!;
    spy.mockRestore();

    await request(app.getHttpServer())
      .post('/auth/reset-password')
      .send({ token, password: 'Reseteada123' })
      .expect(201);

    await me(openSession).expect(401);
  });

  it('a role change applies to an existing token without logging in again', async () => {
    const promoted = await seedUser(app, {
      email: 'promovida@guniver.test',
      password: 'Promovida123',
      firstName: 'Promovida',
      lastName: 'User',
      role: studentRole,
    });
    const token = (await login('promovida@guniver.test', 'Promovida123').expect(201)).body
      .access_token;

    await request(app.getHttpServer())
      .get('/users')
      .set('Authorization', `Bearer ${token}`)
      .expect(403);

    await request(app.getHttpServer())
      .put(`/users/${promoted.id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ roleId: adminRole.id })
      .expect(200);

    await request(app.getHttpServer())
      .get('/users')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
  });

  it('an approved access request sends a one-time activation link stored as a hash', async () => {
    const spy = jest
      .spyOn(app.get(MailService), 'sendActivationInvite')
      .mockResolvedValue(undefined);

    const created = await request(app.getHttpServer())
      .post('/access-requests')
      .send({ firstName: 'Nueva', lastName: 'Alumna', email: 'nueva@guniver.test' })
      .expect(201);
    await request(app.getHttpServer())
      .patch(`/access-requests/${created.body.id}/approve`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ universityId: university.id, careerId: career.id, enrollmentDate: '2026-03-01' })
      .expect(200);

    const token = new URL(spy.mock.calls.at(-1)![2]).searchParams.get('token')!;
    spy.mockRestore();
    const user = await findUserByEmail(app, 'nueva@guniver.test');
    expect(user?.inviteToken).toBe(hashToken(token));

    await request(app.getHttpServer())
      .post('/auth/activate-account')
      .send({ token, password: 'Activada123' })
      .expect(201);
    await login('nueva@guniver.test', 'Activada123').expect(201);
    await request(app.getHttpServer())
      .post('/auth/activate-account')
      .send({ token, password: 'OtraVez123' })
      .expect(400);
  });
});
