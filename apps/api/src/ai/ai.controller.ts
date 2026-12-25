import {
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Headers,
  HttpCode,
  HttpException,
  HttpStatus,
  Inject,
  Optional,
  Param,
  Post,
  Req,
  Res,
  UnprocessableEntityException,
} from '@nestjs/common';
import {
  aiChatRequestSchema,
  aiConfirmActionSchema,
  aiGenerateGiftSchema,
  aiGenerateQuizSchema,
  aiSuggestGradeSchema,
  type AiChatResponse,
  type AiConversationDetailView,
  type AiConversationSummaryView,
  type AiGenerateGiftResponse,
  type AiGenerateQuizResponse,
  type AiStatusResponse,
  type AiSuggestGradeResponse,
  type AiSummarizeDiscussionResponse,
} from '@learnflow/contracts';
import type { Request, Response } from 'express';
import { AuthService, sessionToken } from '../auth/auth.service.js';
import { RedisService } from '../common/redis.service.js';
import { AiAgentService } from './ai-agent.service.js';
import { AiInstructorCopilotService } from './ai-instructor-copilot.service.js';
import { AiTelemetryService, type AiMetricsSnapshot } from './ai-telemetry.service.js';

@Controller('ai')
export class AiController {
  constructor(
    @Inject(AuthService) private readonly auth: AuthService,
    @Inject(AiAgentService) private readonly agent: AiAgentService,
    @Inject(AiInstructorCopilotService) private readonly copilot: AiInstructorCopilotService,
    @Optional() @Inject(RedisService) private readonly redis?: RedisService,
    @Optional() @Inject(AiTelemetryService) private readonly telemetry?: AiTelemetryService,
  ) {}

  @Get('status')
  async status(@Req() request: Request): Promise<AiStatusResponse> {
    const session = await this.auth.authenticate(sessionToken(request.headers.cookie));
    return this.agent.getStatus(session.user);
  }

  @Get('metrics')
  async metrics(@Req() request: Request): Promise<AiMetricsSnapshot> {
    const session = await this.auth.authenticate(sessionToken(request.headers.cookie));
    if (session.user.role !== 'ADMIN' && session.user.role !== 'INSTRUCTOR') {
      throw new ForbiddenException('Chỉ quản trị viên hoặc giảng viên được xem chỉ số vận hành AI.');
    }
    return (
      this.telemetry?.getSnapshot() ?? {
        totalRequests: 0,
        avgLatencyMs: 0,
        p95LatencyMs: 0,
        totalInputTokens: 0,
        totalOutputTokens: 0,
        totalEstimatedCostUsd: 0,
        fallbackCount: 0,
        fallbackRatePercent: 0,
        guardrailRefusalCount: 0,
        errorCount: 0,
        byModel: {},
        recentRequests: [],
      }
    );
  }

  @Get('conversations')
  async listConversations(@Req() request: Request): Promise<AiConversationSummaryView[]> {
    const session = await this.auth.authenticate(sessionToken(request.headers.cookie));
    return this.agent.listConversations(session.user);
  }

  @Get('conversations/:id')
  async getConversation(
    @Req() request: Request,
    @Param('id') id: string,
  ): Promise<AiConversationDetailView> {
    const session = await this.auth.authenticate(sessionToken(request.headers.cookie));
    return this.agent.getConversation(session.user, id);
  }

  @Delete('conversations/:id')
  async deleteConversation(
    @Req() request: Request,
    @Headers('x-csrf-token') csrf: string | undefined,
    @Param('id') id: string,
  ): Promise<{ deleted: true }> {
    const session = await this.auth.authenticate(sessionToken(request.headers.cookie));
    this.auth.assertCsrf(session.csrfHash, csrf);
    return this.agent.deleteConversation(session.user, id);
  }

  @Post('chat')
  @HttpCode(HttpStatus.OK)
  async chat(
    @Req() request: Request,
    @Headers('x-csrf-token') csrf: string | undefined,
    @Body() body: unknown,
  ): Promise<AiChatResponse> {
    const session = await this.auth.authenticate(sessionToken(request.headers.cookie));
    this.auth.assertCsrf(session.csrfHash, csrf);
    await this.enforceRateLimit(session.user.id);

    const parsed = aiChatRequestSchema.safeParse(body);
    if (!parsed.success) {
      throw new UnprocessableEntityException('Nội dung tin nhắn AI không hợp lệ.');
    }

    return await this.agent.chat(session.user, parsed.data);
  }

  @Post('chat/stream')
  async chatStream(
    @Req() request: Request,
    @Res() response: Response,
    @Headers('x-csrf-token') csrf: string | undefined,
    @Body() body: unknown,
  ): Promise<void> {
    const session = await this.auth.authenticate(sessionToken(request.headers.cookie));
    this.auth.assertCsrf(session.csrfHash, csrf);
    await this.enforceRateLimit(session.user.id);

    const parsed = aiChatRequestSchema.safeParse(body);
    if (!parsed.success) {
      throw new UnprocessableEntityException('Nội dung tin nhắn AI không hợp lệ.');
    }

    response.status(HttpStatus.OK);
    response.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    response.setHeader('Cache-Control', 'no-cache, no-transform');
    response.setHeader('Connection', 'keep-alive');
    response.setHeader('X-Accel-Buffering', 'no');
    response.flushHeaders();

    try {
      await this.agent.chatStream(session.user, parsed.data, (event) => {
        if (!response.writableEnded) {
          response.write(`event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`);
        }
      });
    } catch {
      // Error event đã được emit trong chatStream
    } finally {
      if (!response.writableEnded) {
        response.end();
      }
    }
  }

  @Post('confirm')
  @HttpCode(HttpStatus.OK)
  async confirm(
    @Req() request: Request,
    @Headers('x-csrf-token') csrf: string | undefined,
    @Body() body: unknown,
  ): Promise<AiChatResponse> {
    const session = await this.auth.authenticate(sessionToken(request.headers.cookie));
    this.auth.assertCsrf(session.csrfHash, csrf);

    const parsed = aiConfirmActionSchema.safeParse(body);
    if (!parsed.success) {
      throw new UnprocessableEntityException('Yêu cầu xác nhận hành động không hợp lệ.');
    }

    return await this.agent.confirmAction(session.user, parsed.data);
  }

  @Post('courses/:courseId/generate-gift')
  @HttpCode(HttpStatus.OK)
  async generateGift(
    @Req() request: Request,
    @Headers('x-csrf-token') csrf: string | undefined,
    @Param('courseId') courseId: string,
    @Body() body: unknown,
  ): Promise<AiGenerateGiftResponse> {
    const session = await this.auth.authenticate(sessionToken(request.headers.cookie));
    this.auth.assertCsrf(session.csrfHash, csrf);
    await this.enforceRateLimit(session.user.id);

    const parsed = aiGenerateGiftSchema.safeParse(body ?? {});
    if (!parsed.success) {
      throw new UnprocessableEntityException('Tham số sinh câu hỏi GIFT không hợp lệ.');
    }

    return await this.copilot.generateGiftQuiz(courseId, session.user, parsed.data);
  }

  @Post('courses/:courseId/generate-quiz')
  @HttpCode(HttpStatus.OK)
  async generateQuiz(
    @Req() request: Request,
    @Headers('x-csrf-token') csrf: string | undefined,
    @Param('courseId') courseId: string,
    @Body() body: unknown,
  ): Promise<AiGenerateQuizResponse> {
    const session = await this.auth.authenticate(sessionToken(request.headers.cookie));
    this.auth.assertCsrf(session.csrfHash, csrf);
    await this.enforceRateLimit(session.user.id);

    const parsed = aiGenerateQuizSchema.safeParse(body ?? {});
    if (!parsed.success) {
      throw new UnprocessableEntityException('Tham số nhờ AI tạo Quiz không hợp lệ.');
    }

    return await this.copilot.generateQuizQuestions(courseId, session.user, parsed.data);
  }

  @Post('assignments/:assignmentId/suggest-grade')
  @HttpCode(HttpStatus.OK)
  async suggestGrade(
    @Req() request: Request,
    @Headers('x-csrf-token') csrf: string | undefined,
    @Param('assignmentId') assignmentId: string,
    @Body() body: unknown,
  ): Promise<AiSuggestGradeResponse> {
    const session = await this.auth.authenticate(sessionToken(request.headers.cookie));
    this.auth.assertCsrf(session.csrfHash, csrf);
    await this.enforceRateLimit(session.user.id);

    const parsed = aiSuggestGradeSchema.safeParse(body);
    if (!parsed.success) {
      throw new UnprocessableEntityException('Tham số gợi ý chấm điểm không hợp lệ.');
    }

    return await this.copilot.suggestAssignmentGrade(assignmentId, session.user, parsed.data);
  }

  @Post('courses/:courseId/discussions/:discussionId/summarize')
  @HttpCode(HttpStatus.OK)
  async summarizeDiscussion(
    @Req() request: Request,
    @Headers('x-csrf-token') csrf: string | undefined,
    @Param('courseId') courseId: string,
    @Param('discussionId') discussionId: string,
  ): Promise<AiSummarizeDiscussionResponse> {
    const session = await this.auth.authenticate(sessionToken(request.headers.cookie));
    this.auth.assertCsrf(session.csrfHash, csrf);
    await this.enforceRateLimit(session.user.id);

    return await this.copilot.summarizeDiscussion(courseId, discussionId, session.user);
  }

  private async enforceRateLimit(userId: string): Promise<void> {
    if (!this.redis) return;
    const hits = await this.redis.incrementWindow(`ai:chat:${userId}`, 300_000);
    if (hits !== null && hits > 30) {
      throw new HttpException(
        'Bạn gửi tin nhắn AI quá nhanh. Vui lòng thử lại sau ít phút.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
  }
}
