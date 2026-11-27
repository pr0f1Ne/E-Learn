import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  Headers,
  Inject,
  Param,
  Post,
  Req,
  UnprocessableEntityException,
} from '@nestjs/common';
import { vietQrWebhookSchema } from '@learnflow/contracts';
import type {
  AdminTuitionSummaryResponse,
  StudentTuitionResponse,
  TuitionPaymentView,
} from '@learnflow/contracts';
import type { Request } from 'express';
import { AuthService, sessionToken } from '../auth/auth.service.js';
import { TuitionService } from './tuition.service.js';

@Controller('tuition')
export class TuitionController {
  constructor(
    @Inject(AuthService) private readonly auth: AuthService,
    @Inject(TuitionService) private readonly tuition: TuitionService,
  ) {}

  @Get('my-invoices')
  async myInvoices(@Req() request: Request): Promise<StudentTuitionResponse> {
    const session = await this.auth.authenticate(sessionToken(request.headers.cookie));
    return this.tuition.getStudentTuition(session.user);
  }

  @Post('invoices/:invoiceId/vietqr')
  async createVietQr(
    @Param('invoiceId') invoiceId: string,
    @Req() request: Request,
    @Headers('x-csrf-token') csrf: string | undefined,
  ): Promise<TuitionPaymentView> {
    const session = await this.auth.authenticate(sessionToken(request.headers.cookie));
    this.auth.assertCsrf(session.csrfHash, csrf);
    return this.tuition.createVietQrPayment(session.user, invoiceId);
  }

  @Post('payments/:transactionRef/simulate-confirm')
  async simulateConfirm(
    @Param('transactionRef') transactionRef: string,
    @Req() request: Request,
    @Headers('x-csrf-token') csrf: string | undefined,
  ) {
    const session = await this.auth.authenticate(sessionToken(request.headers.cookie));
    this.auth.assertCsrf(session.csrfHash, csrf);
    const requestId = request.headers['x-request-id']?.toString() ?? 'vietqr-sim';
    return this.tuition.simulateConfirmForUser(session.user, transactionRef, requestId);
  }

  @Post('webhook/vietqr')
  async vietQrWebhook(
    @Headers('x-vietqr-secret') secret: string | undefined,
    @Body() body: unknown,
    @Req() request: Request,
  ) {
    const expectedSecret = process.env.VIETQR_WEBHOOK_SECRET ?? 'learnflow-vietqr-webhook-2026';
    if (!secret || secret !== expectedSecret) {
      throw new ForbiddenException('Chữ ký webhook VietQR không hợp lệ.');
    }
    const parsed = vietQrWebhookSchema.safeParse(body);
    if (!parsed.success) {
      throw new UnprocessableEntityException('Dữ liệu webhook VietQR không hợp lệ.');
    }
    const requestId = request.headers['x-request-id']?.toString() ?? 'vietqr-webhook';
    return this.tuition.confirmVietQrPayment(parsed.data, null, requestId);
  }

  @Get('admin/summary')
  async adminSummary(@Req() request: Request): Promise<AdminTuitionSummaryResponse> {
    const session = await this.auth.authenticate(sessionToken(request.headers.cookie));
    return this.tuition.getAdminSummary(session.user);
  }
}
