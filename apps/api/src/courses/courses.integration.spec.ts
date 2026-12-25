import { ForbiddenException } from '@nestjs/common';
import type { Request } from 'express';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AuthService } from '../auth/auth.service.js';
import { loadRootEnvironment } from '../config/environment.js';
import { DatabaseService } from '../database/database.service.js';
import { CoursesController } from './courses.controller.js';
import { MediaService } from './media.service.js';

const runId = crypto.randomUUID();
const request = (token: string) =>
  ({ headers: { cookie: `learnflow_session=${token}` } }) as Request;

describe('I2 course draft and catalog integration', () => {
  let db: DatabaseService;
  let auth: AuthService;
  let controller: CoursesController;
  let admin: Awaited<ReturnType<AuthService['register']>>;
  let instructor: Awaited<ReturnType<AuthService['register']>>;
  let student: Awaited<ReturnType<AuthService['register']>>;
  let other: Awaited<ReturnType<AuthService['register']>>;
  const slug = `test-${runId}`;
  const concurrentSlug = `concurrent-${runId}`;

  beforeAll(async () => {
    loadRootEnvironment();
    db = new DatabaseService();
    auth = new AuthService(db);
    controller = new CoursesController(auth, db, new MediaService(db));
    admin = await auth.register(`admin-${runId}@example.test`, 'Integration-Password-2026');
    instructor = await auth.register(
      `instructor-${runId}@example.test`,
      'Integration-Password-2026',
    );
    student = await auth.register(`student-${runId}@example.test`, 'Integration-Password-2026');
    other = await auth.register(`other-${runId}@example.test`, 'Integration-Password-2026');
    await db.client.user.update({
      where: { id: admin.body.user.id },
      data: { role: 'ADMIN' },
    });
    await db.client.user.updateMany({
      where: { id: { in: [instructor.body.user.id, other.body.user.id] } },
      data: { role: 'INSTRUCTOR' },
    });
  });

  afterAll(async () => {
    if (!db) return;
    const ids = [
      admin?.body.user.id,
      instructor?.body.user.id,
      student?.body.user.id,
      other?.body.user.id,
    ].filter((id): id is string => Boolean(id));
    const courses = await db.client.course.findMany({
      where: { slug: { in: [slug, concurrentSlug] } },
      select: { id: true },
    });
    await db.client.enrollment.deleteMany({
      where: { courseId: { in: courses.map((course) => course.id) } },
    });
    await db.client.course.deleteMany({
      where: { id: { in: courses.map((course) => course.id) } },
    });
    await db.client.session.deleteMany({ where: { userId: { in: ids } } });
    await db.client.user.deleteMany({ where: { id: { in: ids } } });
    await db.onModuleDestroy();
  });

  it('restricts creation to Admin, scopes Instructor to own courses, and keeps drafts private', async () => {
    const payload = {
      title: 'Integration course',
      slug,
      description: 'Test',
      ownerId: instructor.body.user.id,
    };
    await expect(
      controller.create(request(student.token), student.body.csrfToken, payload),
    ).rejects.toBeInstanceOf(ForbiddenException);
    await expect(
      controller.create(request(instructor.token), instructor.body.csrfToken, payload),
    ).rejects.toBeInstanceOf(ForbiddenException);
    await expect(
      controller.create(request(admin.token), undefined, payload),
    ).rejects.toBeInstanceOf(ForbiddenException);
    const created = await controller.create(request(admin.token), admin.body.csrfToken, payload);
    expect(created.status).toBe('DRAFT');
    expect(
      (await controller.catalog('Integration course')).some((course) => course.id === created.id),
    ).toBe(false);
    expect(
      (await controller.mine(request(instructor.token))).some((course) => course.id === created.id),
    ).toBe(true);
    expect(
      (await controller.mine(request(other.token))).some((course) => course.id === created.id),
    ).toBe(false);
    await expect(
      controller.addModule(created.id, request(other.token), other.body.csrfToken, {
        title: 'Forbidden',
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);
    const modules = await Promise.all(
      [1, 2].map((n) =>
        controller.addModule(created.id, request(instructor.token), instructor.body.csrfToken, {
          title: `Chương ${n}`,
        }),
      ),
    );
    expect(new Set(modules.map((module) => module.position)).size).toBe(2);
    await controller.addLesson(
      created.id,
      modules[0]!.id,
      request(instructor.token),
      instructor.body.csrfToken,
      { title: 'Bài học', type: 'PDF', required: true },
    );
    const detail = await controller.detail(created.id, request(instructor.token));
    expect(detail.modules.flatMap((module) => module.lessons)).toHaveLength(1);
    await db.client.course.update({ where: { id: created.id }, data: { status: 'PUBLISHED' } });
    expect(
      (await controller.catalog('Integration course')).some((course) => course.id === created.id),
    ).toBe(true);
    expect(
      (await controller.catalog('Integration course', undefined, request(other.token))).some(
        (course) => course.id === created.id,
      ),
    ).toBe(false);
    await expect(
      controller.detail(created.id, request(other.token)),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('T02–T03 creates one enrollment under concurrency and blocks cross-owner modifications', async () => {
    const course = await controller.create(request(admin.token), admin.body.csrfToken, {
      title: 'Concurrent enrollment course',
      slug: concurrentSlug,
      description: 'Published test course',
      ownerId: instructor.body.user.id,
    });
    const module = await controller.addModule(
      course.id,
      request(instructor.token),
      instructor.body.csrfToken,
      { title: 'Module one' },
    );
    await controller.addLesson(
      course.id,
      module.id,
      request(instructor.token),
      instructor.body.csrfToken,
      {
        title: 'Required PDF',
        type: 'PDF',
        required: true,
      },
    );
    await db.client.course.update({ where: { id: course.id }, data: { status: 'PUBLISHED' } });
    const responses = await Promise.all(
      Array.from({ length: 20 }, () =>
        controller.enroll(course.id, request(student.token), student.body.csrfToken),
      ),
    );
    expect(new Set(responses.map((response) => response.enrollmentId)).size).toBe(1);
    expect(
      await db.client.enrollment.count({
        where: { userId: student.body.user.id, courseId: course.id },
      }),
    ).toBe(1);
    const addedAssessment = await controller.addLesson(
      course.id,
      module.id,
      request(instructor.token),
      instructor.body.csrfToken,
      { title: 'Quiz bổ sung giữa kỳ', type: 'QUIZ', required: false },
    );
    expect(addedAssessment.type).toBe('QUIZ');
    await expect(
      controller.addModule(course.id, request(other.token), other.body.csrfToken, {
        title: 'Cross-owner',
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });
});
