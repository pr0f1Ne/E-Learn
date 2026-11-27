import { describe, expect, it } from 'vitest';
import {
  buildVietQrUrl,
  computeInvoiceStatus,
  computeTuitionBreakdown,
  DEFAULT_CREDIT_UNIT_PRICE,
  sanitizeTransferText,
} from './tuition-calculator.js';

describe('Tuition Calculator & VietQR URL Builder (U6)', () => {
  it('tính chính xác tổng tín chỉ và tổng học phí theo đơn giá tín chỉ', () => {
    const result = computeTuitionBreakdown(
      [
        { courseId: 'c1', courseCode: 'INT3306_1', courseTitle: 'Phát triển Web', credits: 3 },
        { courseId: 'c2', courseCode: 'INT2211_1', courseTitle: 'Cơ sở dữ liệu', credits: 4 },
      ],
      550_000,
    );

    expect(result.totalCredits).toBe(7);
    expect(result.totalAmount).toBe(3_850_000);
    expect(result.items[0]?.amount).toBe(1_650_000);
    expect(result.items[1]?.amount).toBe(2_200_000);
  });

  it('xác định đúng trạng thái hóa đơn UNPAID, PARTIAL và PAID', () => {
    expect(computeInvoiceStatus(3_850_000, 0)).toEqual({
      status: 'UNPAID',
      remainingAmount: 3_850_000,
    });
    expect(computeInvoiceStatus(3_850_000, 1_500_000)).toEqual({
      status: 'PARTIAL',
      remainingAmount: 2_350_000,
    });
    expect(computeInvoiceStatus(3_850_000, 3_850_000)).toEqual({
      status: 'PAID',
      remainingAmount: 0,
    });
    expect(computeInvoiceStatus(0, 0)).toEqual({
      status: 'PAID',
      remainingAmount: 0,
    });
  });

  it('chuẩn hóa nội dung chuyển khoản không dấu và tạo link VietQR QuickLink chuẩn', () => {
    expect(sanitizeTransferText('Học phí ĐHQGHN - Lê Hoàng Nam!')).toBe(
      'Hoc phi DHQGHN - Le Hoang Nam',
    );

    const url = buildVietQrUrl({
      amount: DEFAULT_CREDIT_UNIT_PRICE * 3,
      transferContent: 'HP 2026_1 23020001 UET123',
    });

    expect(url).toContain('https://img.vietqr.io/image/970418-21510001234567-compact2.png?');
    expect(url).toContain('amount=1650000');
    expect(url).toContain('addInfo=HP+2026_1+23020001+UET123');
  });
});
