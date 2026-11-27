import { Controller, Get, Headers, Inject, Param, Patch, Post, Req, Sse } from '@nestjs/common';
import type { Observable } from 'rxjs';
import type { Request } from 'express';
import type { NotificationListResponse } from '@learnflow/contracts';
import { AuthService, sessionToken } from '../auth/auth.service.js';
import { NotificationsService } from './notifications.service.js';
import { RealtimeService } from './realtime.service.js';

@Controller('notifications')
export class NotificationsController {
  constructor(
    @Inject(AuthService) private readonly authService: AuthService,
    @Inject(NotificationsService) private readonly notificationsService: NotificationsService,
    @Inject(RealtimeService) private readonly realtime: RealtimeService,
  ) {}

  @Get()
  async getNotifications(@Req() request: Request): Promise<NotificationListResponse> {
    const session = await this.authService.authenticate(sessionToken(request.headers.cookie));
    return await this.notificationsService.listUserNotifications(session.user.id);
  }

  @Sse('stream')
  async streamNotifications(@Req() request: Request): Promise<Observable<{ data: string | object }>> {
    const session = await this.authService.authenticate(sessionToken(request.headers.cookie));
    return this.realtime.subscribeForUser(session.user.id);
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
