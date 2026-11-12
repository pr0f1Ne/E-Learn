import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { NotificationListResponse } from '@learnflow/contracts';
import { DatabaseService } from '../database/database.service.js';

@Injectable()
export class NotificationsService {
  constructor(@Inject(DatabaseService) private readonly database: DatabaseService) {}

  async listUserNotifications(userId: string): Promise<NotificationListResponse> {
    const items = await this.database.client.notification.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: 30,
    });

    const unreadCount = await this.database.client.notification.count({
      where: { userId, read: false },
    });

    return {
      items: items.map((n) => ({
        id: n.id,
        userId: n.userId,
        title: n.title,
        content: n.content,
        type: n.type,
        link: n.link,
        read: n.read,
        createdAt: n.createdAt.toISOString(),
      })),
      unreadCount,
    };
  }

  async markAsRead(userId: string, notificationId: string): Promise<{ success: boolean }> {
    const notification = await this.database.client.notification.findUnique({
      where: { id: notificationId },
    });
    if (!notification || notification.userId !== userId) {
      throw new NotFoundException('Không tìm thấy thông báo.');
    }

    await this.database.client.notification.update({
      where: { id: notificationId },
      data: { read: true },
    });

    return { success: true };
  }

  async markAllAsRead(userId: string): Promise<{ success: boolean; count: number }> {
    const result = await this.database.client.notification.updateMany({
      where: { userId, read: false },
      data: { read: true },
    });

    return { success: true, count: result.count };
  }
}

