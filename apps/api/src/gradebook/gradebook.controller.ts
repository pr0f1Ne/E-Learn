import { Controller, Get, Inject, NotFoundException, Param, Req } from '@nestjs/common';
import type {
  InstructorCourseGradebookResponse,
  StudentTranscriptResponse,
} from '@learnflow/contracts';
import type { Request } from 'express';
import { AuthService, sessionToken } from '../auth/auth.service.js';
import { GradebookService } from './gradebook.service.js';

@Controller()
export class GradebookController {
  constructor(
    @Inject(AuthService) private readonly auth: AuthService,
    @Inject(GradebookService) private readonly gradebook: GradebookService,
  ) {}

  @Get('gradebook/my-transcript')
  async getMyTranscript(@Req() request: Request): Promise<StudentTranscriptResponse> {
    const { user } = await this.auth.authenticate(sessionToken(request.headers.cookie));
    return this.gradebook.getStudentTranscript(user);
  }

  @Get('courses/:courseId/gradebook')
  async getCourseGradebook(
    @Param('courseId') courseId: string,
    @Req() request: Request,
  ): Promise<InstructorCourseGradebookResponse> {
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(courseId)) {
      throw new NotFoundException('Không tìm thấy lớp học phần.');
    }
    const { user } = await this.auth.authenticate(sessionToken(request.headers.cookie));
    return this.gradebook.getCourseGradebook(user, courseId);
  }
}

