import {
  Body,
  Controller,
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
  saveQuizAnswerSchema,
  type QuizAttemptView,
  type QuizResultView,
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
}
