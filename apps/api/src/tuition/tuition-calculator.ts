import type { TuitionCourseLine, TuitionInvoiceStatus } from '@learnflow/contracts';

export const DEFAULT_CREDIT_UNIT_PRICE = 550_000;
export const DEFAULT_BANK_BIN = '970418'; // BIDV
export const DEFAULT_BANK_NAME = 'BIDV - Ngân hàng TMCP Đầu tư và Phát triển Việt Nam';
export const DEFAULT_ACCOUNT_NO = '21510001234567';
export const DEFAULT_ACCOUNT_NAME = 'TRUONG DAI HOC CONG NGHE DHQGHN';

export function computeTuitionBreakdown(
  courses: Array<{
    courseId: string;
    courseCode: string;
    courseTitle: string;
    credits: number;
  }>,
  creditUnitPrice = DEFAULT_CREDIT_UNIT_PRICE,
): {
  totalCredits: number;
  totalAmount: number;
  items: TuitionCourseLine[];
} {
  const safePrice = Math.max(0, Math.round(creditUnitPrice));
  const items: TuitionCourseLine[] = courses.map((course) => {
    const credits = Math.max(0, Math.round(course.credits));
    return {
      courseId: course.courseId,
      courseCode: course.courseCode,
      courseTitle: course.courseTitle,
      credits,
      unitPrice: safePrice,
      amount: credits * safePrice,
    };
  });

  const totalCredits = items.reduce((sum, item) => sum + item.credits, 0);
  const totalAmount = items.reduce((sum, item) => sum + item.amount, 0);

  return { totalCredits, totalAmount, items };
}

export function computeInvoiceStatus(
  totalAmount: number,
  paidAmount: number,
): {
  status: TuitionInvoiceStatus;
  remainingAmount: number;
} {
  const safeTotal = Math.max(0, Math.round(totalAmount));
  const safePaid = Math.max(0, Math.round(paidAmount));
  const remainingAmount = Math.max(0, safeTotal - safePaid);

  if (safeTotal === 0) {
    return { status: 'PAID', remainingAmount: 0 };
  }
  if (safePaid >= safeTotal) {
    return { status: 'PAID', remainingAmount: 0 };
  }
  if (safePaid > 0) {
    return { status: 'PARTIAL', remainingAmount };
  }
  return { status: 'UNPAID', remainingAmount };
}

export function sanitizeTransferText(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .replace(/[^A-Za-z0-9 _-]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 120);
}

export function buildVietQrUrl(params: {
  bankBin?: string;
  accountNo?: string;
  accountName?: string;
  amount: number;
  transferContent: string;
}): string {
  const bankBin = params.bankBin ?? DEFAULT_BANK_BIN;
  const accountNo = params.accountNo ?? DEFAULT_ACCOUNT_NO;
  const accountName = sanitizeTransferText(params.accountName ?? DEFAULT_ACCOUNT_NAME);
  const amount = Math.max(0, Math.round(params.amount));
  const addInfo = sanitizeTransferText(params.transferContent);

  const query = new URLSearchParams({
    amount: String(amount),
    addInfo,
    accountName,
  });

  return `https://img.vietqr.io/image/${encodeURIComponent(bankBin)}-${encodeURIComponent(accountNo)}-compact2.png?${query.toString()}`;
}
