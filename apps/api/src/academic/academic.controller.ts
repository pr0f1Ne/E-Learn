import {
  Body,
  Controller,
  Get,
  Headers,
  Inject,
  Param,
  Patch,
  Post,
  Req,
  UnprocessableEntityException,
} from '@nestjs/common';
import {
  createSemesterSchema,
  updateProfileSchema,
  updateSemesterSchema,
} from '@learnflow/contracts';
import type { AcademicProfileView, SemesterView } from '@learnflow/contracts';
import type { Request } from 'express';
import { AuthService, sessionToken } from '../auth/auth.service.js';
import { AcademicService } from './academic.service.js';

@Controller()
export class AcademicController {
  constructor(
    @Inject(AuthService) private readonly auth: AuthService,
    @Inject(AcademicService) private readonly academic: AcademicService,
  ) {}

  @Get('profile')
  async getProfile(@Req() request: Request): Promise<AcademicProfileView> {
    const { user } = await this.auth.authenticate(sessionToken(request.headers.cookie));
    return this.academic.getMyProfile(user);
  }

  @Patch('profile')
  async updateProfile(
    @Req() request: Request,
    @Headers('x-csrf-token') csrf: string | undefined,
    @Body() body: unknown,
  ): Promise<AcademicProfileView> {
    const session = await this.auth.authenticate(sessionToken(request.headers.cookie));
    this.auth.assertCsrf(session.csrfHash, csrf);
    const parsed = updateProfileSchema.safeParse(body);
    if (!parsed.success) {
      throw new UnprocessableEntityException('Thông tin hồ sơ không hợp lệ.');
    }
    return this.academic.updateMyProfile(session.user, parsed.data);
  }

  @Get('semesters')
  async listSemesters(): Promise<SemesterView[]> {
    return this.academic.listSemesters();
  }

  @Post('semesters')
  async createSemester(
    @Req() request: Request,
    @Headers('x-csrf-token') csrf: string | undefined,
    @Body() body: unknown,
  ): Promise<SemesterView> {
    const session = await this.auth.authenticate(sessionToken(request.headers.cookie));
    this.auth.assertCsrf(session.csrfHash, csrf);
    const parsed = createSemesterSchema.safeParse(body);
    if (!parsed.success) {
      throw new UnprocessableEntityException('Thông tin học kỳ không hợp lệ.');
    }
    return this.academic.createSemester(
      session.user,
      parsed.data,
      request.headers['x-request-id']?.toString() ?? 'portal',
    );
  }

  @Patch('semesters/:id')
  async updateSemester(
    @Param('id') id: string,
    @Req() request: Request,
    @Headers('x-csrf-token') csrf: string | undefined,
    @Body() body: unknown,
  ): Promise<SemesterView> {
    const session = await this.auth.authenticate(sessionToken(request.headers.cookie));
    this.auth.assertCsrf(session.csrfHash, csrf);
    const parsed = updateSemesterSchema.safeParse(body);
    if (!parsed.success) {
      throw new UnprocessableEntityException('Thông tin cập nhật học kỳ không hợp lệ.');
    }
    return this.academic.updateSemester(
      session.user,
      id,
      parsed.data,
      request.headers['x-request-id']?.toString() ?? 'portal',
    );
  }
}

