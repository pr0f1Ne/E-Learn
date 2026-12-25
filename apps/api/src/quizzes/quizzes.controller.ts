import {
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  Post,
  Put,
  Req,
} from '@nestjs/common';
import type { Request } from 'express';
import {
  configureQuizSchema,
  reportProctorEventSchema,
  saveQuizAnswerSchema,
  type InstructorQuizEditorView,
  type QuizAttemptsOverviewResponse,
  type QuizAttemptView,
  type QuizResultView,
  type ReportProctorEventResponse,
  type ResetQuizAttemptsResponse,
  type StudentQuizView,
} from '@learnflow/contracts';
import { AuthService, sessionToken } from '../auth/auth.service.js';
import { QuizzesService } from './quizzes.service.js';

@Controller()
export class QuizzesController {
  constructor(
    @Inject(AuthService) private readonly authService: AuthService,
    @Inject(QuizzesService) private readonly quizzesService: QuizzesService,
  ) {}

  /**
   * Giảng viên: Cấu hình câu hỏi & đáp án cho Quiz
   */
  @Put('lessons/:lessonId/quiz')
  async configureQuiz(
    @Param('lessonId') lessonId: string,
    @Body() body: unknown,
    @Req() request: Request,
    @Headers('x-csrf-token') csrfToken?: string,
  ): Promise<{ quizId: string }> {
    const session = await this.authService.authenticate(sessionToken(request.headers.cookie));
    if (!['INSTRUCTOR', 'ADMIN'].includes(session.user.role)) {
      throw new Error('Chỉ giảng viên được cấu hình Quiz.');
    }
    this.authService.assertCsrf(session.csrfHash, csrfToken);
    const parsed = configureQuizSchema.parse(body);
    return await this.quizzesService.configureQuiz(lessonId, session.user, parsed);
  }

  /**
   * Giảng viên / Admin: Tải chi tiết câu hỏi & đáp án để chỉnh sửa trong QuizEditor
   */
  @Get('lessons/:lessonId/quiz/editor')
  async getInstructorQuizEditor(
    @Param('lessonId') lessonId: string,
    @Req() request: Request,
  ): Promise<InstructorQuizEditorView | null> {
    const session = await this.authService.authenticate(sessionToken(request.headers.cookie));
    if (!['INSTRUCTOR', 'ADMIN'].includes(session.user.role)) {
      throw new ForbiddenException('Chỉ giảng viên phụ trách hoặc quản trị viên được xem đề gốc Quiz.');
    }
    return await this.quizzesService.getInstructorQuizEditorView(lessonId, session.user);
  }

  /**
   * Học viên: Xem thông tin tổng quan bài Quiz trước khi làm
   */
  @Get('lessons/:lessonId/quiz')
  async getStudentQuiz(
    @Param('lessonId') lessonId: string,
    @Req() request: Request,
  ): Promise<StudentQuizView> {
    const session = await this.authService.authenticate(sessionToken(request.headers.cookie));
    return await this.quizzesService.getStudentQuizView(lessonId, session.user);
  }

  /**
   * Giảng viên / Admin: Xem danh sách lượt làm bài của sinh viên trong lớp
   */
  @Get('lessons/:lessonId/quiz/attempts')
  async listQuizAttempts(
    @Param('lessonId') lessonId: string,
    @Req() request: Request,
  ): Promise<QuizAttemptsOverviewResponse> {
    const session = await this.authService.authenticate(sessionToken(request.headers.cookie));
    if (!['INSTRUCTOR', 'ADMIN'].includes(session.user.role)) {
      throw new ForbiddenException('Chỉ giảng viên hoặc quản trị viên được xem lượt làm bài.');
    }
    return await this.quizzesService.listQuizAttempts(lessonId, session.user);
  }

  /**
   * Giảng viên / Admin: Reset lượt làm bài của một sinh viên cụ thể
   */
  @Delete('lessons/:lessonId/quiz/attempts/students/:studentId')
  async resetStudentAttempts(
    @Param('lessonId') lessonId: string,
    @Param('studentId') studentId: string,
    @Req() request: Request,
    @Headers('x-csrf-token') csrfToken?: string,
  ): Promise<ResetQuizAttemptsResponse> {
    const session = await this.authService.authenticate(sessionToken(request.headers.cookie));
    if (!['INSTRUCTOR', 'ADMIN'].includes(session.user.role)) {
      throw new ForbiddenException('Chỉ giảng viên hoặc quản trị viên được reset lượt làm bài.');
    }
    this.authService.assertCsrf(session.csrfHash, csrfToken);
    const requestId = request.headers['x-request-id']?.toString() ?? 'quiz-reset';
    return await this.quizzesService.resetStudentAttempts(
      lessonId,
      studentId,
      session.user,
      requestId,
    );
  }

  /**
   * Giảng viên / Admin: Reset lượt làm bài của toàn bộ sinh viên trong lớp
   */
  @Delete('lessons/:lessonId/quiz/attempts')
  async resetAllAttempts(
    @Param('lessonId') lessonId: string,
    @Req() request: Request,
    @Headers('x-csrf-token') csrfToken?: string,
  ): Promise<ResetQuizAttemptsResponse> {
    const session = await this.authService.authenticate(sessionToken(request.headers.cookie));
    if (!['INSTRUCTOR', 'ADMIN'].includes(session.user.role)) {
      throw new ForbiddenException('Chỉ giảng viên hoặc quản trị viên được reset lượt làm bài.');
    }
    this.authService.assertCsrf(session.csrfHash, csrfToken);
    const requestId = request.headers['x-request-id']?.toString() ?? 'quiz-reset-all';
    return await this.quizzesService.resetAllAttempts(lessonId, session.user, requestId);
  }

  /**
   * Học viên: Bắt đầu lượt làm bài mới hoặc tiếp tục lượt đang dở
   */
  @Post('lessons/:lessonId/quiz/attempts')
  @HttpCode(HttpStatus.CREATED)
  async startAttempt(
    @Param('lessonId') lessonId: string,
    @Req() request: Request,
    @Headers('x-csrf-token') csrfToken?: string,
  ): Promise<QuizAttemptView> {
    const session = await this.authService.authenticate(sessionToken(request.headers.cookie));
    this.authService.assertCsrf(session.csrfHash, csrfToken);
    return await this.quizzesService.startAttempt(lessonId, session.user);
  }

  /**
   * Học viên: Autosave câu trả lời
   */
  @Put('quiz-attempts/:attemptId/answers/:questionId')
  async saveAnswer(
    @Param('attemptId') attemptId: string,
    @Param('questionId') questionId: string,
    @Body() body: unknown,
    @Req() request: Request,
    @Headers('x-csrf-token') csrfToken?: string,
  ): Promise<{ savedAt: string }> {
    const session = await this.authService.authenticate(sessionToken(request.headers.cookie));
    this.authService.assertCsrf(session.csrfHash, csrfToken);
    const parsed = saveQuizAnswerSchema.parse(body);
    return await this.quizzesService.saveAnswer(
      attemptId,
      questionId,
      parsed.optionId,
      session.user.id,
    );
  }

  /**
   * Học viên: Nộp bài thi
   */
  @Post('quiz-attempts/:attemptId/submit')
  @HttpCode(HttpStatus.OK)
  async submitQuiz(
    @Param('attemptId') attemptId: string,
    @Req() request: Request,
    @Headers('x-csrf-token') csrfToken?: string,
  ): Promise<QuizResultView> {
    const session = await this.authService.authenticate(sessionToken(request.headers.cookie));
    this.authService.assertCsrf(session.csrfHash, csrfToken);
    return await this.quizzesService.submitQuiz(attemptId, session.user.id);
  }

  /**
   * Giám sát phòng thi: Ghi nhận hành vi vi phạm quy chế & tự động thu bài khi chạm ngưỡng
   */
  @Post('quiz-attempts/:attemptId/proctor-events')
  @HttpCode(HttpStatus.OK)
  async reportProctorEvent(
    @Param('attemptId') attemptId: string,
    @Body() body: unknown,
    @Req() request: Request,
    @Headers('x-csrf-token') csrfToken?: string,
  ): Promise<ReportProctorEventResponse> {
    const session = await this.authService.authenticate(sessionToken(request.headers.cookie));
    this.authService.assertCsrf(session.csrfHash, csrfToken);
    const parsed = reportProctorEventSchema.parse(body);
    const requestId = request.headers['x-request-id']?.toString() ?? 'proctor';
    return await this.quizzesService.reportProctorEvent(
      attemptId,
      session.user.id,
      parsed,
      requestId,
    );
  }
}
