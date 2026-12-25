import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { NestExpressApplication } from '@nestjs/platform-express';
import { MikroORM } from '@mikro-orm/core';
import cookieParser from 'cookie-parser';
import * as bcrypt from 'bcrypt';
import { AppModule } from '../../src/app.module';
import { configureApp } from '../../src/common/configure-app';
import { RoleName } from '../../src/shared/Types/roles.enum';
import { Role } from '../../src/modules/Role/role.entity';
import { User } from '../../src/modules/User/user.entity';
import { University } from '../../src/modules/University/university.entity';
import { Career } from '../../src/modules/Career/career.entity';
import { Subject } from '../../src/modules/Subject/subject.entity';
import { CareerSubject } from '../../src/modules/CareerSubject/career_subject.entity';
import { StudentProfile } from '../../src/modules/Profile/entity/student_profile.entity';

export async function createTestApp(
  configureModule?: (builder: ReturnType<typeof Test.createTestingModule>) => void,
): Promise<INestApplication> {
  const moduleBuilder = Test.createTestingModule({
    imports: [AppModule],
  });
  configureModule?.(moduleBuilder);
  const moduleFixture: TestingModule = await moduleBuilder.compile();

  const app = moduleFixture.createNestApplication<NestExpressApplication>();
  app.use(cookieParser());
  configureApp(app);
  await app.init();

  const orm = app.get(MikroORM);
  await orm.getSchemaGenerator().refreshDatabase();

  return app;
}

export async function closeTestApp(app: INestApplication): Promise<void> {
  const orm = app.get(MikroORM);
  await orm.close(true);
  await app.close();
}

function forkEm(app: INestApplication) {
  return app.get(MikroORM).em.fork();
}

export async function seedRole(
  app: INestApplication,
  name: RoleName,
): Promise<Role> {
  const em = forkEm(app);
  const role = em.create(Role, { name } as any);
  await em.persistAndFlush(role);
  return role;
}

export async function seedUser(
  app: INestApplication,
  params: {
    email: string;
    password: string;
    firstName: string;
    lastName: string;
    role: Role;
    isActive?: boolean;
  },
) {
  const em = forkEm(app);
  const hashedPassword = await bcrypt.hash(params.password, 10);
  const user = em.create(User, {
    email: params.email,
    password: hashedPassword,
    firstName: params.firstName,
    lastName: params.lastName,
    role: params.role,
    isActive: params.isActive ?? true,
  } as any);
  await em.persistAndFlush(user);
  return user;
}

export async function seedUniversity(
  app: INestApplication,
  params: { name: string; acronym: string },
): Promise<University> {
  const em = forkEm(app);
  const university = em.create(University, params as any);
  await em.persistAndFlush(university);
  return university;
}

export async function seedCareer(
  app: INestApplication,
  params: { name: string; university: University },
): Promise<Career> {
  const em = forkEm(app);
  const career = em.create(Career, params as any);
  await em.persistAndFlush(career);
  return career;
}

export async function seedSubject(
  app: INestApplication,
  params: { name: string; career: Career },
): Promise<Subject> {
  const em = forkEm(app);
  const subject = em.create(Subject, {
    name: params.name,
    credits: 0,
    hoursPerWeek: 0,
  } as any);
  const career = await em.findOneOrFail(Career, { id: params.career.id });
  const careerSubject = em.create(CareerSubject, {
    career,
    subject,
    credits: 0,
  } as any);
  await em.persistAndFlush([subject, careerSubject]);
  return subject;
}

export async function seedCareerSubject(
  app: INestApplication,
  params: { name: string; career: Career },
): Promise<CareerSubject> {
  const em = forkEm(app);
  const subject = em.create(Subject, {
    name: params.name,
    credits: 0,
    hoursPerWeek: 0,
  } as any);
  const career = await em.findOneOrFail(Career, { id: params.career.id });
  const careerSubject = em.create(CareerSubject, {
    career,
    subject,
    credits: 0,
  } as any);
  await em.persistAndFlush([subject, careerSubject]);
  return careerSubject;
}

export async function seedStudentProfile(
  app: INestApplication,
  params: { user: User; university: University; career: Career; enrollmentDate?: Date },
): Promise<StudentProfile> {
  const em = forkEm(app);
  const profile = em.create(StudentProfile, {
    user: params.user,
    university: params.university,
    career: params.career,
    enrollmentDate: params.enrollmentDate ?? new Date('2023-03-01'),
  } as any);
  await em.persistAndFlush(profile);
  return profile;
}

export async function findUserByEmail(
  app: INestApplication,
  email: string,
): Promise<User | null> {
  const em = forkEm(app);
  return em.findOne(User, { email });
}
