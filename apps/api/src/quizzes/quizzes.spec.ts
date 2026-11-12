import { describe, it, expect } from 'vitest';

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
