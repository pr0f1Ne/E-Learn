import { describe, expect, it } from 'vitest';
import {
  describeProctorViolation,
  seededShuffle,
  shouldAutoSubmitOnViolation,
} from './anti-cheat.js';

describe('Advanced Exam Anti-Cheat & Deterministic Shuffling (U7)', () => {
  it('trộn tất định theo seed (cùng attemptId ra cùng thứ tự, khác attemptId ra khác thứ tự)', () => {
    const items = ['Q1', 'Q2', 'Q3', 'Q4', 'Q5', 'Q6'];
    const run1 = seededShuffle(items, 'attempt-alpha');
    const run2 = seededShuffle(items, 'attempt-alpha');
    const otherStudent = seededShuffle(items, 'attempt-beta');

    expect(run1).toEqual(run2);
    expect([...run1].sort()).toEqual([...items].sort());
    expect(run1).not.toEqual(otherStudent);
  });

  it('kiểm tra chính xác biên tự động thu bài khi chạm ngưỡng vi phạm tối đa', () => {
    expect(shouldAutoSubmitOnViolation(1, 3)).toBe(false);
    expect(shouldAutoSubmitOnViolation(2, 3)).toBe(false);
    expect(shouldAutoSubmitOnViolation(3, 3)).toBe(true);
    expect(shouldAutoSubmitOnViolation(4, 3)).toBe(true);
  });

  it('trả về mô tả tiếng Việt rõ ràng cho từng mã vi phạm quy chế phòng thi', () => {
    expect(describeProctorViolation('TAB_HIDDEN')).toContain('tab');
    expect(describeProctorViolation('FULLSCREEN_EXIT')).toContain('toàn màn hình');
    expect(describeProctorViolation('COPY_PASTE_BLOCKED')).toContain('Copy/Paste');
  });
});
