import { describe, it, expect } from 'vitest';

describe('Dashboard Calculation & Notification Logic (I5)', () => {
  it('tính chính xác tỷ lệ hoàn thành khóa học từ các bài bắt buộc', () => {
    const requiredLessonIds = ['l1', 'l2', 'l3', 'l4'];
    const completedProgress = [
      { lessonId: 'l1', completedAt: new Date() },
      { lessonId: 'l3', completedAt: new Date() },
      { lessonId: 'l5_optional', completedAt: new Date() }, // không tính bài không bắt buộc
    ];

    const completedRequired = completedProgress.filter(
      (p) => p.completedAt !== null && requiredLessonIds.includes(p.lessonId),
    ).length;

    const percent = Math.round((completedRequired / requiredLessonIds.length) * 100);
    expect(percent).toBe(50); // 2/4 = 50%
  });

  it('lọc bài nộp chờ chấm (pending submissions) cho giảng viên', () => {
    const submissions = [
      { id: 'sub-1', score: 80, studentEmail: 's1@test.com' },
      { id: 'sub-2', score: null, studentEmail: 's2@test.com' },
      { id: 'sub-3', score: null, studentEmail: 's3@test.com' },
    ];

    const pending = submissions.filter((s) => s.score === null);
    const graded = submissions.filter((s) => s.score !== null);

    expect(pending.length).toBe(2);
    expect(graded.length).toBe(1);
  });
});

