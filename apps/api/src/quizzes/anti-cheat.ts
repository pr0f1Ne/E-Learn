import { createHash } from 'node:crypto';
import type { ProctorEventType } from '@learnflow/contracts';

/**
 * Bộ sinh số giả ngẫu nhiên tất định (Deterministic PRNG) dựa trên SHA-256 seed
 * Đảm bảo mỗi sinh viên/attempt có một thứ tự câu hỏi & đáp án khác nhau,
 * nhưng giữ nguyên 100% thứ tự khi F5 / tải lại trang giữa giờ thi.
 */
export function seededShuffle<T>(items: readonly T[], seed: string): T[] {
  const result = [...items];
  if (result.length <= 1) return result;

  for (let i = result.length - 1; i > 0; i--) {
    const digest = createHash('sha256').update(`${seed}:${i}`).digest();
    const randUint32 = digest.readUInt32BE(0);
    const j = randUint32 % (i + 1);
    const temp = result[i]!;
    result[i] = result[j]!;
    result[j] = temp;
  }

  return result;
}

export function describeProctorViolation(eventType: ProctorEventType): string {
  switch (eventType) {
    case 'TAB_HIDDEN':
      return 'Chuyển sang tab trình duyệt khác hoặc thu nhỏ cửa sổ trong giờ thi';
    case 'WINDOW_BLUR':
      return 'Rời tiêu điểm khỏi màn hình phòng thi (Alt+Tab / mở ứng dụng khác)';
    case 'FULLSCREEN_EXIT':
      return 'Thoát chế độ toàn màn hình bắt buộc của phòng thi';
    case 'COPY_PASTE_BLOCKED':
      return 'Thực hiện thao tác Sao chép / Dán (Copy/Paste) nội dung đề thi';
    case 'DEVTOOLS_SHORTCUT':
      return 'Sử dụng phím tắt công cụ phát triển (DevTools / Inspect)';
  }
}

export function shouldAutoSubmitOnViolation(
  violationCount: number,
  maxViolations: number,
): boolean {
  return violationCount >= Math.max(1, maxViolations);
}
