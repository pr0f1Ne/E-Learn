import { describe, expect, it } from 'vitest';
import {
  classifyAcademicStanding,
  computeCumulativeStats,
  computeWeightedCourseScore,
  convertScore10ToGrade,
} from './grade-conversion.js';

describe('Academic Grade Conversion & GPA/CPA Engine (U4)', () => {
  it('converts 10-point scores accurately to University Letter Grades and 4.0 scale', () => {
    expect(convertScore10ToGrade(9.3)).toEqual({
      finalScore10: 9.3,
      letterGrade: 'A+',
      gpa4: 4.0,
      passed: true,
    });
    expect(convertScore10ToGrade(8.6)).toEqual({
      finalScore10: 8.6,
      letterGrade: 'A',
      gpa4: 3.7,
      passed: true,
    });
    expect(convertScore10ToGrade(8.2)).toEqual({
      finalScore10: 8.2,
      letterGrade: 'B+',
      gpa4: 3.5,
      passed: true,
    });
    expect(convertScore10ToGrade(7.4)).toEqual({
      finalScore10: 7.4,
      letterGrade: 'B',
      gpa4: 3.0,
      passed: true,
    });
    expect(convertScore10ToGrade(6.7)).toEqual({
      finalScore10: 6.7,
      letterGrade: 'C+',
      gpa4: 2.5,
      passed: true,
    });
    expect(convertScore10ToGrade(5.8)).toEqual({
      finalScore10: 5.8,
      letterGrade: 'C',
      gpa4: 2.0,
      passed: true,
    });
    expect(convertScore10ToGrade(5.1)).toEqual({
      finalScore10: 5.1,
      letterGrade: 'D+',
      gpa4: 1.5,
      passed: true,
    });
    expect(convertScore10ToGrade(4.2)).toEqual({
      finalScore10: 4.2,
      letterGrade: 'D',
      gpa4: 1.0,
      passed: true,
    });
    expect(convertScore10ToGrade(3.5)).toEqual({
      finalScore10: 3.5,
      letterGrade: 'F',
      gpa4: 0.0,
      passed: false,
    });
  });

  it('computes weighted course score (10% attendance + 30% assignment + 60% quiz)', () => {
    // 10 * 0.1 (1.0) + 8.0 * 0.3 (2.4) + 9.0 * 0.6 (5.4) = 8.8 -> A (3.7)
    const result = computeWeightedCourseScore(10, 8.0, 9.0);
    expect(result.finalScore10).toBe(8.8);
    expect(result.letterGrade).toBe('A');
    expect(result.gpa4).toBe(3.7);
    expect(result.passed).toBe(true);
  });

  it('computes credit-weighted CPA (4.0 & 10.0) and accumulated credits', () => {
    const stats = computeCumulativeStats([
      { credits: 3, finalScore10: 9.0, gpa4: 4.0, passed: true }, // 3 TC * 4.0 = 12.0
      { credits: 4, finalScore10: 7.5, gpa4: 3.0, passed: true }, // 4 TC * 3.0 = 12.0
      { credits: 3, finalScore10: 3.0, gpa4: 0.0, passed: false }, // 3 TC * 0.0 = 0.0 (Not accumulated)
    ]);

    expect(stats.totalRegisteredCredits).toBe(10);
    expect(stats.accumulatedCredits).toBe(7); // Only passed courses (3 + 4)
    expect(stats.cpa4).toBe(2.4); // 24 / 10 = 2.40
    expect(stats.cpa10).toBe(6.6); // (27 + 30 + 9) / 10 = 6.60
    expect(stats.academicStanding).toBe('Trung bình');
  });

  it('classifies academic standing properly', () => {
    expect(classifyAcademicStanding(3.75, 15)).toBe('Xuất sắc');
    expect(classifyAcademicStanding(3.35, 15)).toBe('Giỏi');
    expect(classifyAcademicStanding(2.8, 15)).toBe('Khá');
    expect(classifyAcademicStanding(2.1, 15)).toBe('Trung bình');
    expect(classifyAcademicStanding(1.5, 15)).toBe('Yếu');
    expect(classifyAcademicStanding(0, 0)).toBe('Chưa xếp loại');
  });
});

