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
  Query,
  Req,
} from '@nestjs/common';
import type { Request } from 'express';
import {
  announcementCategorySchema,
  createAnnouncementSchema,
  type AcademicAnnouncementView,
  type AnnouncementListResponse,
} from '@learnflow/contracts';
import { AuthService, sessionToken } from '../auth/auth.service.js';
import { AnnouncementsService } from './announcements.service.js';

@Controller('announcements')
export class AnnouncementsController {
  constructor(
    @Inject(AuthService) private readonly authService: AuthService,
    @Inject(AnnouncementsService) private readonly announcementsService: AnnouncementsService,
  ) {}

  @Get()
  async listAnnouncements(@Query('category') category?: string): Promise<AnnouncementListResponse> {
    const parsedCategory = category ? announcementCategorySchema.parse(category) : undefined;
    return await this.announcementsService.listAnnouncements(parsedCategory);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  async createAnnouncement(
    @Body() body: unknown,
    @Req() request: Request,
    @Headers('x-csrf-token') csrfToken?: string,
  ): Promise<AcademicAnnouncementView> {
    const session = await this.authService.authenticate(sessionToken(request.headers.cookie));
    if (session.user.role !== 'ADMIN') {
      throw new ForbiddenException('Chỉ Quản trị viên (Phòng Đào tạo) được đăng thông báo học vụ.');
    }
    this.authService.assertCsrf(session.csrfHash, csrfToken);
    const parsed = createAnnouncementSchema.parse(body);
    return await this.announcementsService.createAnnouncement(session.user, parsed);
  }

  @Delete(':id')
  async deleteAnnouncement(
    @Param('id') id: string,
    @Req() request: Request,
    @Headers('x-csrf-token') csrfToken?: string,
  ): Promise<{ deleted: boolean }> {
    const session = await this.authService.authenticate(sessionToken(request.headers.cookie));
    if (session.user.role !== 'ADMIN') {
      throw new ForbiddenException('Chỉ Quản trị viên (Phòng Đào tạo) được xóa thông báo học vụ.');
    }
    this.authService.assertCsrf(session.csrfHash, csrfToken);
    return await this.announcementsService.deleteAnnouncement(session.user, id);
  }
}

