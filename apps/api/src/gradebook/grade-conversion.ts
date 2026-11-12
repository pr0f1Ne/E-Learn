import type { AcademicStanding, LetterGrade } from '@learnflow/contracts';

export function round1(val: number): number {
  return Math.round(val * 10) / 10;
}

export function round2(val: number): number {
  return Math.round(val * 100) / 100;
}

export function convertScore10ToGrade(score10: number): {
  finalScore10: number;
  letterGrade: LetterGrade;
  gpa4: number;
  passed: boolean;
} {
  const s = round1(Math.max(0, Math.min(10, score10)));

  if (s >= 9.0) {
    return { finalScore10: s, letterGrade: 'A+', gpa4: 4.0, passed: true };
  }
  if (s >= 8.5) {
    return { finalScore10: s, letterGrade: 'A', gpa4: 3.7, passed: true };
  }
  if (s >= 8.0) {
    return { finalScore10: s, letterGrade: 'B+', gpa4: 3.5, passed: true };
  }
  if (s >= 7.0) {
    return { finalScore10: s, letterGrade: 'B', gpa4: 3.0, passed: true };
  }
  if (s >= 6.5) {
    return { finalScore10: s, letterGrade: 'C+', gpa4: 2.5, passed: true };
  }
  if (s >= 5.5) {
    return { finalScore10: s, letterGrade: 'C', gpa4: 2.0, passed: true };
  }
  if (s >= 5.0) {
    return { finalScore10: s, letterGrade: 'D+', gpa4: 1.5, passed: true };
  }
  if (s >= 4.0) {
    return { finalScore10: s, letterGrade: 'D', gpa4: 1.0, passed: true };
  }
  return { finalScore10: s, letterGrade: 'F', gpa4: 0.0, passed: false };
}

export function computeWeightedCourseScore(
  attendanceScore10: number,
  assignmentScore10: number,
  quizScore10: number,
): {
  attendanceScore10: number;
  assignmentScore10: number;
  quizScore10: number;
  finalScore10: number;
  letterGrade: LetterGrade;
  gpa4: number;
  passed: boolean;
} {
  const att = round1(Math.max(0, Math.min(10, attendanceScore10)));
  const asg = round1(Math.max(0, Math.min(10, assignmentScore10)));
  const qz = round1(Math.max(0, Math.min(10, quizScore10)));

  const rawFinal = att * 0.1 + asg * 0.3 + qz * 0.6;
  const converted = convertScore10ToGrade(rawFinal);

  return {
    attendanceScore10: att,
    assignmentScore10: asg,
    quizScore10: qz,
    ...converted,
  };
}

export function classifyAcademicStanding(
  cpa4: number,
  totalRegisteredCredits: number,
): AcademicStanding {
  if (totalRegisteredCredits === 0) return 'Chưa xếp loại';
  if (cpa4 >= 3.6) return 'Xuất sắc';
  if (cpa4 >= 3.2) return 'Giỏi';
  if (cpa4 >= 2.5) return 'Khá';
  if (cpa4 >= 2.0) return 'Trung bình';
  return 'Yếu';
}

export function computeCumulativeStats(
  items: Array<{ credits: number; finalScore10: number; gpa4: number; passed: boolean }>,
): {
  totalRegisteredCredits: number;
  accumulatedCredits: number;
  cpa4: number;
  cpa10: number;
  academicStanding: AcademicStanding;
} {
  let totalRegisteredCredits = 0;
  let accumulatedCredits = 0;
  let weightedSum4 = 0;
  let weightedSum10 = 0;

  for (const item of items) {
    const c = Math.max(0, item.credits);
    totalRegisteredCredits += c;
    if (item.passed) {
      accumulatedCredits += c;
    }
    weightedSum4 += item.gpa4 * c;
    weightedSum10 += item.finalScore10 * c;
  }

  const cpa4 = totalRegisteredCredits > 0 ? round2(weightedSum4 / totalRegisteredCredits) : 0;
  const cpa10 = totalRegisteredCredits > 0 ? round2(weightedSum10 / totalRegisteredCredits) : 0;

  return {
    totalRegisteredCredits,
    accumulatedCredits,
    cpa4,
    cpa10,
    academicStanding: classifyAcademicStanding(cpa4, totalRegisteredCredits),
  };
}

