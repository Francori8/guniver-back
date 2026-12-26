import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { RoleName } from '../src/shared/Types/roles.enum';
import { CloudinaryService } from '../src/modules/Uploads/cloudinary.service';
import { createTestApp, closeTestApp, seedRole, seedUser } from './utils/e2e-setup';

describe('Uploads (e2e)', () => {
  let app: INestApplication<App>;
  let adminToken: string;
  let studentToken: string;

  beforeAll(async () => {
    app = await createTestApp((builder) => {
      // Cloudinary requiere credenciales reales de red; se mockea acá y se
      // testea solo la lógica de validación (tamaño/extensión por rol) que
      // corre antes de llegar al servicio real.
      builder.overrideProvider(CloudinaryService).useValue({
        uploadBuffer: async (buffer: Buffer, filename: string) => ({
          url: `https://cloudinary.test/${filename}`,
          publicId: `test-${filename}`,
          resourceType: 'raw',
        }),
        destroy: async () => {},
      });
    });

    const adminRole = await seedRole(app, RoleName.ADMIN);
    const studentRole = await seedRole(app, RoleName.STUDENT);

    await seedUser(app, {
      email: 'admin@guniver.test',
      password: 'AdminPass123',
      firstName: 'Admin',
      lastName: 'User',
      role: adminRole,
    });
    await seedUser(app, {
      email: 'student@guniver.test',
      password: 'StudentPass123',
      firstName: 'Student',
      lastName: 'User',
      role: studentRole,
    });

    const adminLogin = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email: 'admin@guniver.test', password: 'AdminPass123' })
      .expect(201);
    adminToken = adminLogin.body.access_token;

    const studentLogin = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email: 'student@guniver.test', password: 'StudentPass123' })
      .expect(201);
    studentToken = studentLogin.body.access_token;
  });

  afterAll(async () => {
    await closeTestApp(app);
  });

  it('POST /uploads requires authentication', async () => {
    await request(app.getHttpServer())
      .post('/uploads')
      .attach('file', Buffer.from('hola'), 'apunte.pdf')
      .expect(401);
  });

  it('POST /uploads rejects when no file is sent', async () => {
    await request(app.getHttpServer())
      .post('/uploads')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(400);
  });

  it('an admin can upload a file with any allowed extension, up to 20MB', async () => {
    const response = await request(app.getHttpServer())
      .post('/uploads')
      .set('Authorization', `Bearer ${adminToken}`)
      .attach('file', Buffer.from('contenido de prueba'), 'ejecutable.exe')
      .expect(201);

    expect(response.body.url).toContain('ejecutable.exe');
  });

  it('a student can upload an allowed extension within the size limit', async () => {
    const response = await request(app.getHttpServer())
      .post('/uploads')
      .set('Authorization', `Bearer ${studentToken}`)
      .attach('file', Buffer.from('%PDF-1.7\ncontenido de prueba'), 'apunte.pdf')
      .expect(201);

    expect(response.body.url).toContain('apunte.pdf');
  });

  it('a student cannot upload a file whose content does not match its extension', async () => {
    // un ejecutable (cabecera MZ) renombrado a .pdf
    const response = await request(app.getHttpServer())
      .post('/uploads')
      .set('Authorization', `Bearer ${studentToken}`)
      .attach('file', Buffer.from('MZ\x90\x00contenido'), 'apunte.pdf')
      .expect(400);

    expect(response.body.message).toContain('no corresponde a un .pdf');
  });

  it('a student can upload a UTF-8 Markdown or text file', async () => {
    for (const filename of ['resumen.md', 'notas.txt']) {
      const response = await request(app.getHttpServer())
        .post('/uploads')
        .set('Authorization', `Bearer ${studentToken}`)
        .attach('file', Buffer.from('# Unidad 1\nAnálisis y diseño, año 2026\n', 'utf8'), filename)
        .expect(201);

      expect(response.body.url).toContain(filename);
    }
  });

  it('a student cannot upload a binary or non-UTF-8 file as .txt', async () => {
    const binary = Buffer.from([0x4d, 0x5a, 0x90, 0x00, 0x03, 0x00]);
    const latin1 = Buffer.from('Análisis y diseño', 'latin1');

    for (const content of [binary, latin1]) {
      const response = await request(app.getHttpServer())
        .post('/uploads')
        .set('Authorization', `Bearer ${studentToken}`)
        .attach('file', content, 'notas.txt')
        .expect(400);

      expect(response.body.message).toContain('texto en UTF-8');
    }
  });

  it('a student cannot upload a disallowed extension', async () => {
    const response = await request(app.getHttpServer())
      .post('/uploads')
      .set('Authorization', `Bearer ${studentToken}`)
      .attach('file', Buffer.from('contenido de prueba'), 'ejecutable.exe')
      .expect(400);

    expect(response.body.message).toContain('Extensión no permitida');
  });

  it('a student cannot upload a file over 10MB', async () => {
    const oversized = Buffer.alloc(11 * 1024 * 1024);

    const response = await request(app.getHttpServer())
      .post('/uploads')
      .set('Authorization', `Bearer ${studentToken}`)
      .attach('file', oversized, 'apunte-grande.pdf')
      .expect(400);

    expect(response.body.message).toContain('supera el límite');
  });
});
