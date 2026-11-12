import { describe, expect, it, vi } from 'vitest';
import { ForbiddenException } from '@nestjs/common';
import { createCourseSchema } from '@learnflow/contracts';
import { AcademicService } from './academic.service.js';
import type { DatabaseService } from '../database/database.service.js';

describe('AcademicService & U2 Contracts', () => {
  const studentUser = {
    id: '00000000-0000-0000-0000-000000000001',
    email: 'student1@example.test',
    role: 'STUDENT' as const,
    status: 'ACTIVE' as const,
  };

  const adminUser = {
    id: '00000000-0000-0000-0000-000000000099',
    email: 'admin@example.test',
    role: 'ADMIN' as const,
    status: 'ACTIVE' as const,
  };

  it('prevents non-ADMIN users from changing studentCode (MSSV)', async () => {
    const mockDb = {
      client: {
        user: {
          update: vi.fn(),
        },
      },
    } as unknown as DatabaseService;

    const service = new AcademicService(mockDb);

    await expect(
      service.updateMyProfile(studentUser, {
        fullName: 'Lê Hoàng Nam',
        studentCode: '23029999',
      }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('allows students to update their fullName, cohort, and department', async () => {
    const now = new Date('2026-11-13T00:00:00.000Z');
    const mockDb = {
      client: {
        user: {
          update: vi.fn().mockResolvedValue({
            id: studentUser.id,
            email: studentUser.email,
            role: 'STUDENT',
            status: 'ACTIVE',
            studentCode: '23020001',
            fullName: 'Lê Hoàng Nam',
            cohort: 'QH-2023-I/CQ-CNTT1',
            department: 'Khoa Công nghệ Thông tin',
            createdAt: now,
          }),
        },
      },
    } as unknown as DatabaseService;

    const service = new AcademicService(mockDb);
    const updated = await service.updateMyProfile(studentUser, {
      fullName: 'Lê Hoàng Nam',
      cohort: 'QH-2023-I/CQ-CNTT1',
      department: 'Khoa Công nghệ Thông tin',
    });

    expect(updated.studentCode).toBe('23020001');
    expect(updated.fullName).toBe('Lê Hoàng Nam');
    expect(updated.cohort).toBe('QH-2023-I/CQ-CNTT1');
  });

  it('allows ADMIN to create a new semester and unset previous current semester', async () => {
    const updateManyMock = vi.fn().mockResolvedValue({ count: 1 });
    const createSemMock = vi.fn().mockResolvedValue({
      id: '00000000-0000-0000-0000-000000000201',
      code: '2026_1',
      name: 'Học kỳ I - Năm học 2026-2027',
      isCurrent: true,
      registrationOpen: true,
      startDate: null,
      endDate: null,
    });
    const auditMock = vi.fn().mockResolvedValue({ id: 'audit-1' });

    const mockDb = {
      client: {
        $transaction: vi.fn(async (cb: (tx: unknown) => Promise<unknown>) =>
          cb({
            semester: {
              updateMany: updateManyMock,
              create: createSemMock,
            },
            auditLog: {
              create: auditMock,
            },
          }),
        ),
      },
    } as unknown as DatabaseService;

    const service = new AcademicService(mockDb);
    const result = await service.createSemester(adminUser, {
      code: '2026_1',
      name: 'Học kỳ I - Năm học 2026-2027',
      isCurrent: true,
      registrationOpen: true,
    });

    expect(result.code).toBe('2026_1');
    expect(result.isCurrent).toBe(true);
    expect(updateManyMock).toHaveBeenCalledTimes(1);
    expect(auditMock).toHaveBeenCalledTimes(1);
  });

  it('validates class section schedule periods and credits in createCourseSchema', () => {
    const valid = createCourseSchema.safeParse({
      title: 'Phát triển ứng dụng Web',
      slug: 'phat-trien-ung-dung-web',
      description: 'Học phần chuyên ngành CNTT',
      courseCode: 'INT3306_1',
      credits: 3,
      maxStudents: 60,
      dayOfWeek: 2,
      startPeriod: 1,
      endPeriod: 3,
      room: '302-G2',
    });
    expect(valid.success).toBe(true);

    const invalidPeriods = createCourseSchema.safeParse({
      title: 'Lớp lỗi tiết học',
      slug: 'lop-loi-tiet-hoc',
      courseCode: 'INT3306_2',
      credits: 3,
      dayOfWeek: 3,
      startPeriod: 6,
      endPeriod: 4, // endPeriod < startPeriod
    });
    expect(invalidPeriods.success).toBe(false);
  });
});

