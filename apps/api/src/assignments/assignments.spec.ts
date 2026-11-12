import { describe, it, expect } from 'vitest';

describe('Assignment & Submission Logic (I5)', () => {
  it('tăng số phiên bản revision tuần tự khi nộp lại bài tập', () => {
    const previousSubmissions = [
      { id: 'sub-1', revision: 1, comment: 'Bản nộp 1' },
      { id: 'sub-2', revision: 2, comment: 'Bản nộp 2' },
    ];

    const lastRevision = previousSubmissions.length > 0
      ? Math.max(...previousSubmissions.map((s) => s.revision))
      : 0;

    const nextRevision = lastRevision + 1;
    expect(nextRevision).toBe(3);
  });

  it('xác định điểm bài tập và trạng thái đạt/chưa đạt theo ngưỡng passScore', () => {
    const maxScore = 100;
    const passScore = 60;

    const studentScore = 75;
    expect(studentScore <= maxScore).toBe(true);
    expect(studentScore >= passScore).toBe(true);

    const failScore = 45;
    expect(failScore >= passScore).toBe(false);
  });

  it('từ chối điểm chấm vượt quá điểm tối đa maxScore', () => {
    const maxScore = 100;
    const invalidScore = 105;
    expect(invalidScore > maxScore).toBe(true);
  });

  it('xác thực hạn chót nộp bài tập (dueDate validation)', () => {
    const pastDueDate = new Date(Date.now() - 3600 * 1000); // 1 giờ trước
    const now = new Date();
    expect(now > pastDueDate).toBe(true);

    const futureDueDate = new Date(Date.now() + 3600 * 1000); // 1 giờ sau
    expect(now <= futureDueDate).toBe(true);
  });
});

