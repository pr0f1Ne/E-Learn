import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  Patch,
  Post,
  Put,
  Req,
} from '@nestjs/common';
import type { Request } from 'express';
import {
  configureAssignmentSchema,
  gradeSubmissionSchema,
  submitAssignmentSchema,
} from '@learnflow/contracts';
import { AuthService, sessionToken } from '../auth/auth.service.js';
import { AssignmentsService } from './assignments.service.js';

@Controller()
export class AssignmentsController {
  constructor(
    @Inject(AuthService) private readonly authService: AuthService,
    @Inject(AssignmentsService) private readonly assignmentsService: AssignmentsService,
  ) {}

  /**
   * Giảng viên cấu hình bài tập cho Lesson ASSIGNMENT
   */
  @Put('lessons/:lessonId/assignment')
  async configureAssignment(
    @Param('lessonId') lessonId: string,
    @Body() body: unknown,
    @Req() request: Request,
    @Headers('x-csrf-token') csrfToken?: string,
  ) {
    const session = await this.authService.authenticate(sessionToken(request.headers.cookie));
    if (!['INSTRUCTOR', 'ADMIN'].includes(session.user.role)) {
      throw new Error('Chỉ giảng viên được cấu hình bài tập.');
    }
    this.authService.assertCsrf(session.csrfHash, csrfToken);
    const parsed = configureAssignmentSchema.parse(body);
    return await this.assignmentsService.configureAssignment(lessonId, session.user, parsed);
  }

  /**
   * Xem thông tin bài tập (giảng viên xem danh sách nộp, học viên xem bài nộp của mình)
   */
  @Get('lessons/:lessonId/assignment')
  async getAssignment(
    @Param('lessonId') lessonId: string,
    @Req() request: Request,
  ) {
    const session = await this.authService.authenticate(sessionToken(request.headers.cookie));
    return await this.assignmentsService.getAssignmentView(lessonId, session.user);
  }

  /**
   * Học viên nộp bài tập
   */
  @Post('lessons/:lessonId/assignment/submissions')
  @HttpCode(HttpStatus.CREATED)
  async submitAssignment(
    @Param('lessonId') lessonId: string,
    @Body() body: unknown,
    @Req() request: Request,
    @Headers('x-csrf-token') csrfToken?: string,
  ) {
    const session = await this.authService.authenticate(sessionToken(request.headers.cookie));
    this.authService.assertCsrf(session.csrfHash, csrfToken);
    const parsed = submitAssignmentSchema.parse(body);
    return await this.assignmentsService.submitAssignment(lessonId, session.user, parsed);
  }

  /**
   * Giảng viên chấm điểm bài nộp
   */
  @Patch('assignment-submissions/:submissionId/grade')
  async gradeSubmission(
    @Param('submissionId') submissionId: string,
    @Body() body: unknown,
    @Req() request: Request,
    @Headers('x-csrf-token') csrfToken?: string,
  ) {
    const session = await this.authService.authenticate(sessionToken(request.headers.cookie));
    if (!['INSTRUCTOR', 'ADMIN'].includes(session.user.role)) {
      throw new Error('Chỉ giảng viên được chấm bài tập.');
    }
    this.authService.assertCsrf(session.csrfHash, csrfToken);
    const parsed = gradeSubmissionSchema.parse(body);
    return await this.assignmentsService.gradeSubmission(submissionId, session.user, parsed);
  }
}

