import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { RoleName } from '../src/shared/Types/roles.enum';
import { CloudinaryService } from '../src/modules/Uploads/cloudinary.service';
import { Role } from '../src/modules/Role/role.entity';
import {
  createTestApp,
  closeTestApp,
  seedRole,
  seedUser,
  seedUniversity,
  seedCareer,
  seedSubject,
} from './utils/e2e-setup';

describe('StudyMaterial (e2e)', () => {
  let app: INestApplication<App>;
  let adminToken: string;
  let studentToken: string;
  let subjectId: number;
  let studentRole: Role;

  beforeAll(async () => {
    app = await createTestApp();

    const adminRole = await seedRole(app, RoleName.ADMIN);
    studentRole = await seedRole(app, RoleName.STUDENT);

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

    const university = await seedUniversity(app, { name: 'Universidad de Prueba', acronym: 'UP' });
    const career = await seedCareer(app, { name: 'Carrera de Prueba', university });
    const subject = await seedSubject(app, { name: 'Materia de Prueba', career });
    subjectId = subject.id;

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

  it('an admin creates a material that is approved and official immediately', async () => {
    const response = await request(app.getHttpServer())
      .post('/study-materials')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        title: 'Apunte oficial',
        subjectId,
        type: 'TEORICO',
        resourceUrl: 'https://example.com/apunte.pdf',
      })
      .expect(201);

    expect(response.body.status).toBe('approved');
    expect(response.body.isOfficial).toBe(true);
  });

  it('a student creates a material that is pending and not official', async () => {
    const response = await request(app.getHttpServer())
      .post('/study-materials')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({
        title: 'Apunte de estudiante',
        subjectId,
        type: 'RESUMENES',
        resourceUrl: 'https://example.com/resumen.pdf',
      })
      .expect(201);

    expect(response.body.status).toBe('pending');
    expect(response.body.isOfficial).toBe(false);
  });

  it('a student does not see pending materials in the general listing', async () => {
    const response = await request(app.getHttpServer())
      .get(`/study-materials?subjectId=${subjectId}`)
      .set('Authorization', `Bearer ${studentToken}`)
      .expect(200);

    expect(response.body.every((m: any) => m.status === 'approved')).toBe(true);
  });

  it('an admin sees pending materials in the general listing', async () => {
    const response = await request(app.getHttpServer())
      .get(`/study-materials?subjectId=${subjectId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(response.body.some((m: any) => m.status === 'pending')).toBe(true);
  });

  it('GET /study-materials/pending is forbidden for a student', async () => {
    await request(app.getHttpServer())
      .get('/study-materials/pending')
      .set('Authorization', `Bearer ${studentToken}`)
      .expect(403);
  });

  it('an admin can approve a pending material', async () => {
    const created = await request(app.getHttpServer())
      .post('/study-materials')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({
        title: 'Apunte a aprobar',
        subjectId,
        type: 'PRACTICO',
        resourceUrl: 'https://example.com/practico.pdf',
      })
      .expect(201);

    const pending = await request(app.getHttpServer())
      .get('/study-materials/pending')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(pending.body.some((m: any) => m.id === created.body.id)).toBe(true);

    const approved = await request(app.getHttpServer())
      .patch(`/study-materials/${created.body.id}/approve`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(approved.body.status).toBe('approved');

    await request(app.getHttpServer())
      .patch(`/study-materials/${created.body.id}/approve`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(400);
  });

  it('an admin can reject a pending material with a reason', async () => {
    const created = await request(app.getHttpServer())
      .post('/study-materials')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({
        title: 'Apunte a rechazar',
        subjectId,
        type: 'PRACTICO',
        resourceUrl: 'https://example.com/rechazado.pdf',
      })
      .expect(201);

    const rejected = await request(app.getHttpServer())
      .patch(`/study-materials/${created.body.id}/reject`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ reason: 'Contenido duplicado' })
      .expect(200);

    expect(rejected.body.status).toBe('rejected');
    expect(rejected.body.rejectionReason).toBe('Contenido duplicado');
  });

  describe('file ownership and visibility', () => {
    let otherStudentToken: string;
    let studentId: number;

    const createAs = (token: string, body: Record<string, unknown>) =>
      request(app.getHttpServer())
        .post('/study-materials')
        .set('Authorization', `Bearer ${token}`)
        .send({ subjectId, type: 'RESUMENES', resourceUrl: 'https://example.com/r.pdf', ...body });

    beforeAll(async () => {
      await seedUser(app, {
        email: 'otra@guniver.test',
        password: 'OtraPass123',
        firstName: 'Otra',
        lastName: 'Alumna',
        role: studentRole,
      });
      otherStudentToken = (
        await request(app.getHttpServer())
          .post('/auth/login')
          .send({ email: 'otra@guniver.test', password: 'OtraPass123' })
          .expect(201)
      ).body.access_token;

      studentId = (
        await request(app.getHttpServer())
          .get('/auth/me')
          .set('Authorization', `Bearer ${studentToken}`)
          .expect(200)
      ).body.user.id;
    });

    it('a student cannot attach a Cloudinary file from outside the uploads folder', async () => {
      const response = await createAs(studentToken, {
        title: 'Archivo ajeno',
        cloudinaryPublicId: 'otra-carpeta/archivo',
        cloudinaryResourceType: 'raw',
      }).expect(400);

      expect(response.body.message).toContain('no corresponde a un upload');
    });

    it('nobody can reuse a Cloudinary file already attached to another material', async () => {
      await createAs(adminToken, {
        title: 'Oficial con archivo',
        cloudinaryPublicId: 'guniver/study-materials/oficial-1',
        cloudinaryResourceType: 'image',
      }).expect(201);

      const response = await createAs(studentToken, {
        title: 'Intento de apuntar al oficial',
        cloudinaryPublicId: 'guniver/study-materials/oficial-1',
        cloudinaryResourceType: 'image',
      }).expect(400);

      expect(response.body.message).toContain('ya está asociado');
    });

    it("GET /study-materials/:id hides another student's pending material", async () => {
      const created = await createAs(studentToken, { title: 'Pendiente propio' }).expect(201);

      await request(app.getHttpServer())
        .get(`/study-materials/${created.body.id}`)
        .set('Authorization', `Bearer ${otherStudentToken}`)
        .expect(404);

      const own = await request(app.getHttpServer())
        .get(`/study-materials/${created.body.id}`)
        .set('Authorization', `Bearer ${studentToken}`)
        .expect(200);
      expect(own.body.uploadedBy.email).toBeUndefined();

      const asAdmin = await request(app.getHttpServer())
        .get(`/study-materials/${created.body.id}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);
      expect(asAdmin.body.uploadedBy.email).toBe('student@guniver.test');
    });

    it('GET /study-materials never returns the uploader email, only the pending queue does', async () => {
      // un aporte ya aprobado, para que el listado del estudiante tenga uno con autor
      const created = await createAs(studentToken, { title: 'Aporte aprobado' }).expect(201);
      await request(app.getHttpServer())
        .patch(`/study-materials/${created.body.id}/approve`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      for (const token of [otherStudentToken, adminToken]) {
        const list = await request(app.getHttpServer())
          .get(`/study-materials?subjectId=${subjectId}`)
          .set('Authorization', `Bearer ${token}`)
          .expect(200);
        expect(list.body.some((m: any) => m.uploadedBy?.firstName === 'Student')).toBe(true);
        expect(list.body.every((m: any) => m.uploadedBy?.email === undefined)).toBe(true);
        expect(JSON.stringify(list.body)).not.toContain('@guniver.test');
      }

      // la cola de moderación (solo admin) sí lo muestra
      await createAs(studentToken, { title: 'Pendiente para la cola' }).expect(201);
      const pending = await request(app.getHttpServer())
        .get('/study-materials/pending')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);
      expect(pending.body.some((m: any) => m.uploadedBy?.email === 'student@guniver.test')).toBe(true);
    });

    it('?uploaderId= of another student only lists their approved materials', async () => {
      const others = await request(app.getHttpServer())
        .get(`/study-materials?uploaderId=${studentId}`)
        .set('Authorization', `Bearer ${otherStudentToken}`)
        .expect(200);
      expect(others.body.every((m: any) => m.status === 'approved')).toBe(true);

      const own = await request(app.getHttpServer())
        .get(`/study-materials?uploaderId=${studentId}`)
        .set('Authorization', `Bearer ${studentToken}`)
        .expect(200);
      expect(own.body.some((m: any) => m.status === 'pending')).toBe(true);
    });

    it('rejecting a material deletes its file from Cloudinary', async () => {
      const destroy = jest
        .spyOn(app.get(CloudinaryService), 'destroy')
        .mockResolvedValue(undefined);

      const created = await createAs(studentToken, {
        title: 'Se va a rechazar',
        cloudinaryPublicId: 'guniver/study-materials/rechazo-1',
        cloudinaryResourceType: 'raw',
      }).expect(201);
      await request(app.getHttpServer())
        .patch(`/study-materials/${created.body.id}/reject`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ reason: 'No corresponde a la materia' })
        .expect(200);

      expect(destroy).toHaveBeenCalledWith('guniver/study-materials/rechazo-1', 'raw');
      destroy.mockRestore();
    });
  });
});
