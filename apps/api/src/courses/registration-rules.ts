export const MAX_SEMESTER_CREDITS = 24;

export interface ScheduleSlot {
  id: string;
  courseCode: string;
  title: string;
  credits: number;
  dayOfWeek: number | null;
  startPeriod: number | null;
  endPeriod: number | null;
  semesterId: string | null;
}

export interface TargetClassRegistration {
  id: string;
  courseCode: string;
  title: string;
  credits: number;
  maxStudents: number;
  enrolledCount: number;
  dayOfWeek: number | null;
  startPeriod: number | null;
  endPeriod: number | null;
  semesterId: string | null;
  registrationOpen: boolean;
}

export function hasScheduleOverlap(
  a: { dayOfWeek: number | null; startPeriod: number | null; endPeriod: number | null },
  b: { dayOfWeek: number | null; startPeriod: number | null; endPeriod: number | null },
): boolean {
  if (
    a.dayOfWeek === null ||
    a.startPeriod === null ||
    a.endPeriod === null ||
    b.dayOfWeek === null ||
    b.startPeriod === null ||
    b.endPeriod === null
  ) {
    return false;
  }
  if (a.dayOfWeek !== b.dayOfWeek) {
    return false;
  }
  return a.startPeriod <= b.endPeriod && b.startPeriod <= a.endPeriod;
}

export function validateClassRegistration(
  target: TargetClassRegistration,
  existingClasses: ScheduleSlot[],
  maxSemesterCredits = MAX_SEMESTER_CREDITS,
): string | null {
  if (!target.registrationOpen) {
    return 'Cổng đăng ký học phần của học kỳ này hiện đang đóng.';
  }

  if (target.enrolledCount >= target.maxStudents) {
    return `Lớp học phần ${target.courseCode} đã đủ sĩ số (${target.enrolledCount}/${target.maxStudents}).`;
  }

  const sameSemesterClasses = existingClasses.filter(
    (item) => item.semesterId === target.semesterId && item.id !== target.id,
  );

  for (const existing of sameSemesterClasses) {
    if (hasScheduleOverlap(target, existing)) {
      return `Trùng thời khóa biểu với lớp học phần ${existing.courseCode} (${existing.title}) vào Thứ ${existing.dayOfWeek} (Tiết ${existing.startPeriod}-${existing.endPeriod}).`;
    }
  }

  const currentCredits = sameSemesterClasses.reduce((sum, item) => sum + item.credits, 0);
  if (currentCredits + target.credits > maxSemesterCredits) {
    return `Vượt quá giới hạn tín chỉ tối đa trong học kỳ (${currentCredits + target.credits}/${maxSemesterCredits} tín chỉ).`;
  }

  return null;
}

