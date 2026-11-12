import { Controller, Get, Inject, Req } from '@nestjs/common';
import type { Request } from 'express';
import type {
  InstructorDashboardResponse,
  StudentDashboardResponse,
} from '@learnflow/contracts';
import { AuthService, sessionToken } from '../auth/auth.service.js';
import { DashboardService } from './dashboard.service.js';

@Controller('dashboard')
export class DashboardController {
  constructor(
    @Inject(AuthService) private readonly authService: AuthService,
    @Inject(DashboardService) private readonly dashboardService: DashboardService,
  ) {}

  @Get('student')
  async getStudentDashboard(@Req() request: Request): Promise<StudentDashboardResponse> {
    const session = await this.authService.authenticate(sessionToken(request.headers.cookie));
    return await this.dashboardService.getStudentDashboard(session.user);
  }

  @Get('instructor')
  async getInstructorDashboard(@Req() request: Request): Promise<InstructorDashboardResponse> {
    const session = await this.authService.authenticate(sessionToken(request.headers.cookie));
    if (!['INSTRUCTOR', 'ADMIN'].includes(session.user.role)) {
      throw new Error('Chỉ giảng viên được truy cập dashboard giảng viên.');
    }
    return await this.dashboardService.getInstructorDashboard(session.user);
  }
}

