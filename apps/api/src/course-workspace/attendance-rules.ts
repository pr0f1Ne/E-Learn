import type { AttendanceStatus } from '@learnflow/contracts';

const STATUS_WEIGHT: Record<AttendanceStatus, number> = {
  PRESENT: 1.0,
  LATE: 0.75,
  EXCUSED: 0.75,
  ABSENT: 0.0,
};

/**
 * Quy đổi danh sách trạng thái điểm danh các buổi học sang điểm Chuyên cần hệ 10 (làm tròn 1 chữ số)
 */
export function computeRollCallScore10(statuses: readonly AttendanceStatus[]): number {
  if (statuses.length === 0) return 10.0;
  const totalWeight = statuses.reduce((sum, st) => sum + (STATUS_WEIGHT[st] ?? 0), 0);
  return Math.round((totalWeight / statuses.length) * 100) / 10;
}
