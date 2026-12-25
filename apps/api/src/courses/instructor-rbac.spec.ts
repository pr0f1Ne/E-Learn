import { ForbiddenException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { CoursesController } from './courses.controller.js';

describe('Instructor RBAC — Strict Course Ownership & No Course Creation', () => {
  const instructor1 = {
    id: 'inst-1',
    email: 'instructor1@example.test',
    role: 'INSTRUCTOR' as const,
    status: 'ACTIVE' as const,
  };
  const adminUser = {
    id: 'admin-1',
    email: 'admin@example.test',
    role: 'ADMIN' as const,
    status: 'ACTIVE' as const,
  };

  function makeAuth(user: typeof instructor1 | typeof adminUser) {
    return {
      authenticate: vi.fn().mockResolvedValue({ user, csrfHash: 'hash' }),
      assertCsrf: vi.fn(),
      requireRole: vi.fn().mockResolvedValue(user),
    };
  }

  it('chặn INSTRUCTOR tạo lớp học phần mới (403 Forbidden), chỉ cho phép ADMIN', async () => {
    const authInst = makeAuth(instructor1);
    const controllerInst = new CoursesController(authInst as never, {} as never, {} as never);

    await expect(
      controllerInst.create(
        { headers: { cookie: 'learnflow_session=tok' } } as never,
        'csrf',
        { title: 'Lớp mới', slug: 'lop-moi', description: 'Mô tả' },
      ),
    ).rejects.toThrow(ForbiddenException);

    const createCourseMock = vi.fn().mockResolvedValue({
      id: '22222222-2222-4222-8222-222222222222',
      slug: 'lop-admin',
      title: 'Lớp Admin Tạo',
      description: 'Mô tả',
      status: 'DRAFT',
      structureVersion: 1,
      courseCode: 'INT3306_9',
      credits: 3,
      maxStudents: 60,
      dayOfWeek: 2,
      startPeriod: 1,
      endPeriod: 3,
      room: '302-G2',
      semesterId: null,
      semester: null,
      owner: { fullName: 'Admin', email: 'admin@example.test' },
      _count: { enrollments: 0 },
    });
    const mockDb = {
      client: {
        semester: { findFirst: vi.fn().mockResolvedValue(null) },
        course: { create: createCourseMock },
      },
    };
    const controllerAdmin = new CoursesController(
      makeAuth(adminUser) as never,
      mockDb as never,
      {} as never,
    );

    const created = await controllerAdmin.create(
      { headers: { cookie: 'learnflow_session=tok' } } as never,
      'csrf',
      { title: 'Lớp Admin Tạo', slug: 'lop-admin', description: 'Mô tả', courseCode: 'INT3306_9' },
    );
    expect(created.title).toBe('Lớp Admin Tạo');
    expect(createCourseMock).toHaveBeenCalledTimes(1);
  });

  it('chặn INSTRUCTOR xem chi tiết lớp học phần PUBLISHED của giảng viên khác (403 Forbidden)', async () => {
    const mockDb = {
      client: {
        course: {
          findUnique: vi.fn().mockResolvedValue({
            id: '33333333-3333-4333-8333-333333333333',
            ownerId: 'inst-2',
            status: 'PUBLISHED',
            slug: 'other-course',
            title: 'Lớp của GV2',
            description: '',
            structureVersion: 1,
            courseCode: 'INT2211_1',
            credits: 3,
            maxStudents: 60,
            dayOfWeek: 3,
            startPeriod: 1,
            endPeriod: 3,
            room: '201-G2',
            semesterId: null,
            semester: null,
            owner: { fullName: 'GV2', email: 'instructor2@example.test' },
            _count: { enrollments: 5 },
            modules: [],
          }),
        },
      },
    };

    const controller = new CoursesController(
      makeAuth(instructor1) as never,
      mockDb as never,
      {} as never,
    );

    await expect(
      controller.detail('33333333-3333-4333-8333-333333333333', {
        headers: { cookie: 'learnflow_session=tok' },
      } as never),
    ).rejects.toThrow(ForbiddenException);
  });

  it('lọc GET /courses chỉ trả về lớp do INSTRUCTOR đang đăng nhập phụ trách', async () => {
    const findMany = vi.fn().mockResolvedValue([]);
    const mockDb = { client: { course: { findMany } } };
    const controller = new CoursesController(
      makeAuth(instructor1) as never,
      mockDb as never,
      {} as never,
    );

    await controller.catalog(undefined, undefined, {
      headers: { cookie: 'learnflow_session=tok' },
    } as never);

    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ status: 'PUBLISHED', ownerId: 'inst-1' }),
      }),
    );
  });
});
