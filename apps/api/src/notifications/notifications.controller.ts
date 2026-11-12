import { Controller, Get, Headers, Inject, Param, Patch, Post, Req } from '@nestjs/common';
import type { Request } from 'express';
import type { NotificationListResponse } from '@learnflow/contracts';
import { AuthService, sessionToken } from '../auth/auth.service.js';
import { NotificationsService } from './notifications.service.js';

@Controller('notifications')
export class NotificationsController {
  constructor(
    @Inject(AuthService) private readonly authService: AuthService,
    @Inject(NotificationsService) private readonly notificationsService: NotificationsService,
  ) {}

  @Get()
  async getNotifications(@Req() request: Request): Promise<NotificationListResponse> {
    const session = await this.authService.authenticate(sessionToken(request.headers.cookie));
    return await this.notificationsService.listUserNotifications(session.user.id);
  }

  @Patch(':id/read')
  async markRead(
    @Param('id') id: string,
    @Req() request: Request,
    @Headers('x-csrf-token') csrfToken?: string,
  ) {
    const session = await this.authService.authenticate(sessionToken(request.headers.cookie));
    this.authService.assertCsrf(session.csrfHash, csrfToken);
    return await this.notificationsService.markAsRead(session.user.id, id);
  }

  @Post('mark-all-read')
  async markAllRead(
    @Req() request: Request,
    @Headers('x-csrf-token') csrfToken?: string,
  ) {
    const session = await this.authService.authenticate(sessionToken(request.headers.cookie));
    this.authService.assertCsrf(session.csrfHash, csrfToken);
    return await this.notificationsService.markAllAsRead(session.user.id);
  }
}

