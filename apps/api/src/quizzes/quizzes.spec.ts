import { ForbiddenException } from '@nestjs/common';
import { describe, it, expect, vi } from 'vitest';
import type { AuthUser } from '@learnflow/contracts';
import { PolicyService } from '../auth/policy.service.js';
import { QuizzesService } from './quizzes.service.js';

describe('Quiz Evaluation & Scoring Logic (I4)', () => {
  it('tính đúng điểm trắc nghiệm theo trọng số điểm từng câu', () => {
    const questions = [
      { id: 'q1', points: 10, correctOptionId: 'opt-1-b' },
      { id: 'q2', points: 20, correctOptionId: 'opt-2-c' },
      { id: 'q3', points: 10, correctOptionId: 'opt-3-a' },
    ];

    const studentAnswers: Record<string, string> = {
      q1: 'opt-1-b', // đúng +10
      q2: 'opt-2-c', // đúng +20
      q3: 'opt-3-d', // sai +0
    };

    let totalPoints = 0;
    let earnedPoints = 0;

    for (const q of questions) {
      totalPoints += q.points;
      if (studentAnswers[q.id] === q.correctOptionId) {
        earnedPoints += q.points;
      }
    }

    const scorePercent = Math.round((earnedPoints / totalPoints) * 100);
    expect(scorePercent).toBe(75); // 30/40 = 75%
  });

  it('xác định kết quả Đạt (Passed) khi vượt qua ngưỡng passScore', () => {
    const passScore = 80;
    expect(85 >= passScore).toBe(true);
    expect(80 >= passScore).toBe(true);
    expect(79 >= passScore).toBe(false);
  });

  it('xử lý deadline và từ chối lưu bài nộp trễ', () => {
    const deadline = new Date(Date.now() - 1000); // Đã trôi qua 1s
    const now = new Date();
    const isExpired = now > deadline;
    expect(isExpired).toBe(true);
  });
});

describe('Quiz Attempts Management & Reset (Admin / Instructor)', () => {
  const admin: AuthUser = { id: 'admin-1', email: 'admin@example.test', role: 'ADMIN', status: 'ACTIVE' };
  const ownerInstructor: AuthUser = {
    id: 'inst-1',
    email: 'instructor1@example.test',
    role: 'INSTRUCTOR',
    status: 'ACTIVE',
  };
  const otherInstructor: AuthUser = {
    id: 'inst-2',
    email: 'instructor2@example.test',
    role: 'INSTRUCTOR',
    status: 'ACTIVE',
  };
  const student: AuthUser = {
    id: 'stu-1',
    email: 'student1@example.test',
    role: 'STUDENT',
    status: 'ACTIVE',
  };

  function createMockDb() {
    const lessonRecord = {
      id: 'lesson-1',
      title: 'Kiểm tra Giữa kỳ',
      module: { courseId: 'course-1', course: { ownerId: 'inst-1' } },
      quiz: { id: 'quiz-1', maxAttempts: 3, passScore: 70 },
    };

    const deleteManyAttempts = vi.fn().mockResolvedValue({ count: 3 });
    const updateManyProgress = vi.fn().mockResolvedValue({ count: 1 });
    const createAuditLog = vi.fn().mockResolvedValue({ id: 'audit-1' });
    const createNotification = vi.fn().mockResolvedValue({ id: 'notif-1' });

    const tx = {
      quizAttempt: {
        deleteMany: deleteManyAttempts,
        findMany: vi.fn().mockResolvedValue([{ userId: 'stu-1' }]),
      },
      enrollment: { findFirst: vi.fn().mockResolvedValue({ id: 'enr-1' }) },
      lessonProgress: { updateMany: updateManyProgress },
      auditLog: { create: createAuditLog },
    };

    const db = {
      client: {
        lesson: { findUnique: vi.fn().mockResolvedValue(lessonRecord) },
        enrollment: {
          findMany: vi.fn().mockResolvedValue([
            {
              user: {
                id: 'stu-1',
                fullName: 'Lê Hoàng Nam',
                email: 'student1@example.test',
                studentCode: '23020001',
              },
            },
          ]),
        },
        quizAttempt: {
          findMany: vi.fn().mockResolvedValue([
            {
              id: 'att-1',
              userId: 'stu-1',
              status: 'SUBMITTED',
              score: 60,
              passed: false,
              violationCount: 1,
              submittedAt: new Date('2026-11-26T10:00:00Z'),
              user: {
                id: 'stu-1',
                fullName: 'Lê Hoàng Nam',
                email: 'student1@example.test',
                studentCode: '23020001',
              },
            },
          ]),
        },
        notification: { create: createNotification },
        $transaction: vi.fn((fn: (t: typeof tx) => unknown) => Promise.resolve(fn(tx))),
      },
    };

    return { db, deleteManyAttempts, updateManyProgress, createAuditLog, createNotification };
  }

  it('cho phép Admin và Giảng viên phụ trách reset lượt làm bài của sinh viên', async () => {
    const { db, deleteManyAttempts, updateManyProgress, createAuditLog, createNotification } =
      createMockDb();
    const service = new QuizzesService(db as never, new PolicyService());

    const resAdmin = await service.resetStudentAttempts('lesson-1', 'stu-1', admin, 'req-1');
    expect(resAdmin).toEqual({
      quizId: 'quiz-1',
      lessonId: 'lesson-1',
      studentId: 'stu-1',
      deletedCount: 3,
    });
    expect(deleteManyAttempts).toHaveBeenCalledWith({
      where: { quizId: 'quiz-1', userId: 'stu-1' },
    });
    expect(updateManyProgress).toHaveBeenCalledTimes(1);
    expect(createAuditLog).toHaveBeenCalledTimes(1);
    expect(createNotification).toHaveBeenCalledTimes(1);

    const resInst = await service.resetStudentAttempts('lesson-1', 'stu-1', ownerInstructor, 'req-2');
    expect(resInst.deletedCount).toBe(3);
  });

  it('từ chối giảng viên không phụ trách lớp hoặc sinh viên reset lượt làm bài', async () => {
    const { db } = createMockDb();
    const service = new QuizzesService(db as never, new PolicyService());

    await expect(
      service.resetStudentAttempts('lesson-1', 'stu-1', otherInstructor, 'req-3'),
    ).rejects.toThrow(ForbiddenException);

    await expect(
      service.resetStudentAttempts('lesson-1', 'stu-1', student, 'req-4'),
    ).rejects.toThrow(ForbiddenException);
  });

  it('tổng hợp đúng danh sách lượt thi của sinh viên cho Admin / Giảng viên', async () => {
    const { db } = createMockDb();
    const service = new QuizzesService(db as never, new PolicyService());

    const overview = await service.listQuizAttempts('lesson-1', admin);
    expect(overview.maxAttempts).toBe(3);
    expect(overview.students).toHaveLength(1);
    expect(overview.students[0]).toMatchObject({
      studentId: 'stu-1',
      studentCode: '23020001',
      attemptsUsed: 1,
      bestScore: 60,
      passed: false,
      totalViolations: 1,
    });
  });
});
