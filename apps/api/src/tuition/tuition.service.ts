import { randomBytes } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import type {
  AdminTuitionInvoiceRow,
  AdminTuitionSummaryResponse,
  AuthUser,
  StudentTuitionResponse,
  TuitionInvoiceView,
  TuitionPaymentView,
  VietQrWebhookInput,
} from '@learnflow/contracts';
import { DatabaseService } from '../database/database.service.js';
import { RealtimeService } from '../notifications/realtime.service.js';
import {
  buildVietQrUrl,
  computeInvoiceStatus,
  computeTuitionBreakdown,
  DEFAULT_ACCOUNT_NAME,
  DEFAULT_ACCOUNT_NO,
  DEFAULT_BANK_BIN,
  DEFAULT_BANK_NAME,
  DEFAULT_CREDIT_UNIT_PRICE,
  sanitizeTransferText,
} from './tuition-calculator.js';

@Injectable()
export class TuitionService {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Optional() @Inject(RealtimeService) private readonly realtime?: RealtimeService,
  ) {}

  async getStudentTuition(user: AuthUser): Promise<StudentTuitionResponse> {
    if (user.role !== 'STUDENT') {
      throw new ForbiddenException('Chỉ sinh viên mới có hóa đơn học phí cá nhân.');
    }

    const student = await this.database.client.user.findUnique({
      where: { id: user.id },
    });
    if (!student) {
      throw new NotFoundException('Không tìm thấy hồ sơ sinh viên.');
    }

    // Lấy toàn bộ lớp học phần đang ACTIVE của sinh viên có gắn Học kỳ
    const enrollments = await this.database.client.enrollment.findMany({
      where: { userId: user.id, status: 'ACTIVE', course: { semesterId: { not: null } } },
      include: {
        course: {
          include: { semester: true },
        },
      },
      orderBy: { createdAt: 'asc' },
    });

    // Nhóm lớp học phần theo học kỳ
    const bySemester = new Map<
      string,
      {
        semester: NonNullable<(typeof enrollments)[number]['course']['semester']>;
        courses: Array<{
          courseId: string;
          courseCode: string;
          courseTitle: string;
          credits: number;
        }>;
      }
    >();

    for (const enr of enrollments) {
      const sem = enr.course.semester;
      if (!sem) continue;
      const group = bySemester.get(sem.id) ?? { semester: sem, courses: [] };
      group.courses.push({
        courseId: enr.course.id,
        courseCode: enr.course.courseCode,
        courseTitle: enr.course.title,
        credits: enr.course.credits,
      });
      bySemester.set(sem.id, group);
    }

    // Đảm bảo học kỳ hiện hành luôn có hóa đơn (ngay cả khi 0 tín chỉ) để sinh viên dễ theo dõi
    const currentSemester = await this.database.client.semester.findFirst({
      where: { isCurrent: true },
    });
    if (currentSemester && !bySemester.has(currentSemester.id)) {
      bySemester.set(currentSemester.id, { semester: currentSemester, courses: [] });
    }

    const studentTag = sanitizeTransferText(student.studentCode ?? student.id.slice(0, 8));

    // Đồng bộ từng hóa đơn học kỳ vào DB
    for (const [semesterId, group] of bySemester.entries()) {
      const unitPrice = group.semester.creditUnitPrice || DEFAULT_CREDIT_UNIT_PRICE;
      const breakdown = computeTuitionBreakdown(group.courses, unitPrice);
      const existing = await this.database.client.tuitionInvoice.findUnique({
        where: { userId_semesterId: { userId: user.id, semesterId } },
      });

      const paidAmount = existing?.paidAmount ?? 0;
      const { status } = computeInvoiceStatus(breakdown.totalAmount, paidAmount);
      const invoiceCode = `HP${sanitizeTransferText(group.semester.code).replace(/_/g, '')}-${studentTag}`;

      if (!existing) {
        const dueDate = group.semester.startDate
          ? new Date(group.semester.startDate.getTime() + 45 * 24 * 60 * 60_000)
          : new Date(Date.now() + 30 * 24 * 60 * 60_000);
        await this.database.client.tuitionInvoice.create({
          data: {
            userId: user.id,
            semesterId,
            invoiceCode,
            totalCredits: breakdown.totalCredits,
            creditUnitPrice: unitPrice,
            totalAmount: breakdown.totalAmount,
            paidAmount: 0,
            status,
            dueDate,
          },
        });
      } else if (
        existing.totalCredits !== breakdown.totalCredits ||
        existing.totalAmount !== breakdown.totalAmount ||
        existing.status !== status
      ) {
        await this.database.client.tuitionInvoice.update({
          where: { id: existing.id },
          data: {
            totalCredits: breakdown.totalCredits,
            creditUnitPrice: unitPrice,
            totalAmount: breakdown.totalAmount,
            status,
            paidAt: status === 'PAID' && breakdown.totalAmount > 0 ? (existing.paidAt ?? new Date()) : existing.paidAt,
          },
        });
      }
    }

    // Tải lại danh sách hóa đơn đầy đủ kèm lịch sử giao dịch VietQR
    const dbInvoices = await this.database.client.tuitionInvoice.findMany({
      where: { userId: user.id },
      include: {
        semester: true,
        payments: {
          orderBy: { createdAt: 'desc' },
        },
      },
      orderBy: [{ semester: { isCurrent: 'desc' } }, { semester: { code: 'desc' } }],
    });

    const invoices: TuitionInvoiceView[] = dbInvoices.map((inv) => {
      const group = bySemester.get(inv.semesterId);
      const breakdown = computeTuitionBreakdown(
        group?.courses ?? [],
        inv.creditUnitPrice || DEFAULT_CREDIT_UNIT_PRICE,
      );
      const { status, remainingAmount } = computeInvoiceStatus(inv.totalAmount, inv.paidAmount);

      return {
        id: inv.id,
        invoiceCode: inv.invoiceCode,
        semesterId: inv.semesterId,
        semesterCode: inv.semester.code,
        semesterName: inv.semester.name,
        totalCredits: inv.totalCredits,
        creditUnitPrice: inv.creditUnitPrice,
        totalAmount: inv.totalAmount,
        paidAmount: inv.paidAmount,
        remainingAmount,
        status,
        dueDate: inv.dueDate ? inv.dueDate.toISOString() : null,
        paidAt: inv.paidAt ? inv.paidAt.toISOString() : null,
        items: breakdown.items,
        payments: inv.payments.map(toPaymentView),
      };
    });

    const totalDueAmount = invoices.reduce((sum, inv) => sum + inv.remainingAmount, 0);
    const totalPaidAmount = invoices.reduce((sum, inv) => sum + inv.paidAmount, 0);

    return {
      studentId: student.id,
      studentCode: student.studentCode,
      fullName: student.fullName || student.email,
      cohort: student.cohort,
      totalDueAmount,
      totalPaidAmount,
      invoices,
    };
  }

  async createVietQrPayment(user: AuthUser, invoiceId: string): Promise<TuitionPaymentView> {
    if (user.role !== 'STUDENT') {
      throw new ForbiddenException('Chỉ sinh viên mới được tạo mã VietQR thanh toán học phí.');
    }

    const invoice = await this.database.client.tuitionInvoice.findUnique({
      where: { id: invoiceId },
      include: {
        semester: true,
        user: true,
        payments: {
          where: { status: 'PENDING' },
          orderBy: { createdAt: 'desc' },
          take: 1,
        },
      },
    });

    if (!invoice || invoice.userId !== user.id) {
      throw new NotFoundException('Không tìm thấy hóa đơn học phí của bạn.');
    }

    const { remainingAmount } = computeInvoiceStatus(invoice.totalAmount, invoice.paidAmount);
    if (remainingAmount <= 0) {
      throw new ConflictException('Hóa đơn học phí này đã được thanh toán đủ hoặc không có công nợ.');
    }

    // Nếu đã có giao dịch PENDING khớp đúng số tiền còn thiếu thì tái sử dụng
    const existingPending = invoice.payments[0];
    if (existingPending && existingPending.amount === remainingAmount) {
      return toPaymentView(existingPending);
    }

    const studentCode = sanitizeTransferText(invoice.user.studentCode ?? user.id.slice(0, 8));
    const semTag = sanitizeTransferText(invoice.semester.code).replace(/_/g, '');
    const suffix = randomBytes(3).toString('hex').toUpperCase();
    const transactionRef = `UET${semTag}${studentCode}${suffix}`.slice(0, 32);
    const transferContent = sanitizeTransferText(
      `HP ${invoice.semester.code} ${studentCode} ${transactionRef}`,
    );

    const qrImageUrl = buildVietQrUrl({
      bankBin: DEFAULT_BANK_BIN,
      accountNo: DEFAULT_ACCOUNT_NO,
      accountName: DEFAULT_ACCOUNT_NAME,
      amount: remainingAmount,
      transferContent,
    });

    const payment = await this.database.client.tuitionPayment.create({
      data: {
        invoiceId: invoice.id,
        userId: user.id,
        transactionRef,
        amount: remainingAmount,
        bankBin: DEFAULT_BANK_BIN,
        bankName: DEFAULT_BANK_NAME,
        accountNo: DEFAULT_ACCOUNT_NO,
        accountName: DEFAULT_ACCOUNT_NAME,
        transferContent,
        qrImageUrl,
        status: 'PENDING',
      },
    });

    return toPaymentView(payment);
  }

  async confirmVietQrPayment(
    input: VietQrWebhookInput,
    actorId: string | null,
    requestId = 'vietqr-webhook',
  ): Promise<{
    payment: TuitionPaymentView;
    invoiceStatus: string;
    paidAmount: number;
    remainingAmount: number;
    alreadyCompleted: boolean;
  }> {
    return this.database.client.$transaction(async (tx) => {
      const payment = await tx.tuitionPayment.findUnique({
        where: { transactionRef: input.transactionRef },
        include: {
          invoice: {
            include: { semester: true },
          },
        },
      });

      if (!payment) {
        throw new NotFoundException(`Không tìm thấy giao dịch VietQR ${input.transactionRef}.`);
      }

      if (payment.status === 'COMPLETED') {
        const { status, remainingAmount } = computeInvoiceStatus(
          payment.invoice.totalAmount,
          payment.invoice.paidAmount,
        );
        return {
          payment: toPaymentView(payment),
          invoiceStatus: status,
          paidAmount: payment.invoice.paidAmount,
          remainingAmount,
          alreadyCompleted: true,
        };
      }

      if (input.amount <= 0) {
        throw new BadRequestException('Số tiền thanh toán không hợp lệ.');
      }

      const paidAt = input.paidAt ? new Date(input.paidAt) : new Date();

      const updatedPayment = await tx.tuitionPayment.update({
        where: { id: payment.id },
        data: {
          status: 'COMPLETED',
          paidAt,
          webhookPayload: {
            transactionRef: input.transactionRef,
            amount: input.amount,
            bankTransactionId: input.bankTransactionId ?? `VIETQR-${Date.now()}`,
            confirmedAt: paidAt.toISOString(),
          },
        },
      });

      const newPaidAmount = payment.invoice.paidAmount + input.amount;
      const { status, remainingAmount } = computeInvoiceStatus(
        payment.invoice.totalAmount,
        newPaidAmount,
      );

      await tx.tuitionInvoice.update({
        where: { id: payment.invoiceId },
        data: {
          paidAmount: newPaidAmount,
          status,
          paidAt: status === 'PAID' ? paidAt : payment.invoice.paidAt,
        },
      });

      await tx.auditLog.create({
        data: {
          actorId,
          action: 'TUITION_PAYMENT_CONFIRMED',
          resourceType: 'TuitionPayment',
          resourceId: payment.id,
          requestId,
          metadata: {
            transactionRef: payment.transactionRef,
            invoiceCode: payment.invoice.invoiceCode,
            amount: input.amount,
            newStatus: status,
          },
        },
      });

      const notif = await tx.notification.create({
        data: {
          userId: payment.userId,
          title: 'Xác nhận thanh toán học phí VietQR thành công',
          content: `Hệ thống đã đối soát thành công giao dịch ${payment.transactionRef} số tiền ${input.amount.toLocaleString('vi-VN')} VNĐ cho ${payment.invoice.semester.name}.`,
          type: 'TUITION_PAID',
          link: '/tuition',
        },
      });
      void this.realtime?.emitToUser(payment.userId, 'NOTIFICATION_NEW', {
        id: notif.id,
        title: notif.title,
        content: notif.content,
        type: notif.type,
      });

      return {
        payment: toPaymentView(updatedPayment),
        invoiceStatus: status,
        paidAmount: newPaidAmount,
        remainingAmount,
        alreadyCompleted: false,
      };
    });
  }

  async simulateConfirmForUser(
    user: AuthUser,
    transactionRef: string,
    requestId = 'vietqr-demo',
  ) {
    const payment = await this.database.client.tuitionPayment.findUnique({
      where: { transactionRef },
    });
    if (!payment) {
      throw new NotFoundException('Không tìm thấy giao dịch VietQR.');
    }
    if (user.role !== 'ADMIN' && payment.userId !== user.id) {
      throw new ForbiddenException('Bạn không có quyền xác nhận giao dịch này.');
    }
    return this.confirmVietQrPayment(
      {
        transactionRef: payment.transactionRef,
        amount: payment.amount,
        bankTransactionId: `SIM-BIDV-${Date.now()}`,
      },
      user.id,
      requestId,
    );
  }

  async getAdminSummary(user: AuthUser): Promise<AdminTuitionSummaryResponse> {
    if (user.role !== 'ADMIN') {
      throw new ForbiddenException('Chỉ Phòng Đào tạo / Kế hoạch Tài chính mới được xem tổng hợp học phí.');
    }

    const invoices = await this.database.client.tuitionInvoice.findMany({
      include: {
        user: { select: { studentCode: true, fullName: true, email: true } },
        semester: { select: { code: true } },
      },
      orderBy: [{ status: 'asc' }, { updatedAt: 'desc' }],
    });

    const rows: AdminTuitionInvoiceRow[] = invoices.map((inv) => {
      const { status, remainingAmount } = computeInvoiceStatus(inv.totalAmount, inv.paidAmount);
      return {
        invoiceId: inv.id,
        invoiceCode: inv.invoiceCode,
        studentCode: inv.user.studentCode,
        studentName: inv.user.fullName || inv.user.email,
        studentEmail: inv.user.email,
        semesterCode: inv.semester.code,
        totalCredits: inv.totalCredits,
        totalAmount: inv.totalAmount,
        paidAmount: inv.paidAmount,
        remainingAmount,
        status,
        paidAt: inv.paidAt ? inv.paidAt.toISOString() : null,
      };
    });

    const paidInvoicesCount = rows.filter((r) => r.status === 'PAID').length;
    const unpaidInvoicesCount = rows.length - paidInvoicesCount;
    const totalExpectedAmount = rows.reduce((sum, r) => sum + r.totalAmount, 0);
    const totalCollectedAmount = rows.reduce((sum, r) => sum + r.paidAmount, 0);

    return {
      totalInvoices: rows.length,
      paidInvoicesCount,
      unpaidInvoicesCount,
      totalExpectedAmount,
      totalCollectedAmount,
      rows,
    };
  }
}

function toPaymentView(p: {
  id: string;
  transactionRef: string;
  amount: number;
  bankBin: string;
  bankName: string;
  accountNo: string;
  accountName: string;
  transferContent: string;
  qrImageUrl: string;
  status: TuitionPaymentView['status'];
  paidAt: Date | null;
  createdAt: Date;
}): TuitionPaymentView {
  return {
    id: p.id,
    transactionRef: p.transactionRef,
    amount: p.amount,
    bankBin: p.bankBin,
    bankName: p.bankName,
    accountNo: p.accountNo,
    accountName: p.accountName,
    transferContent: p.transferContent,
    qrImageUrl: p.qrImageUrl,
    status: p.status,
    paidAt: p.paidAt ? p.paidAt.toISOString() : null,
    createdAt: p.createdAt.toISOString(),
  };
}
