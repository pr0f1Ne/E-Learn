import { ForbiddenException, Inject, Injectable, NotFoundException, Optional } from '@nestjs/common';
import type {
  AcademicAnnouncementView,
  AnnouncementCategory,
  AnnouncementListResponse,
  AuthUser,
  CreateAnnouncementInput,
} from '@learnflow/contracts';
import { DatabaseService } from '../database/database.service.js';
import { RealtimeService } from '../notifications/realtime.service.js';

@Injectable()
export class AnnouncementsService {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Optional() @Inject(RealtimeService) private readonly realtime?: RealtimeService,
  ) {}

  async listAnnouncements(category?: AnnouncementCategory): Promise<AnnouncementListResponse> {
    const items = await this.database.client.academicAnnouncement.findMany({
      ...(category ? { where: { category } } : {}),
      orderBy: [{ pinned: 'desc' }, { publishedAt: 'desc' }],
      take: 30,
    });

    return {
      items: items.map((item) => ({
        id: item.id,
        title: item.title,
        summary: item.summary,
        content: item.content,
        category: item.category,
        pinned: item.pinned,
        publishedAt: item.publishedAt.toISOString(),
      })),
    };
  }

  async createAnnouncement(
    user: AuthUser,
    input: CreateAnnouncementInput,
    requestId = 'portal',
  ): Promise<AcademicAnnouncementView> {
    if (user.role !== 'ADMIN') {
      throw new ForbiddenException('Chỉ Quản trị viên (Phòng Đào tạo) được đăng thông báo học vụ.');
    }

    const created = await this.database.client.$transaction(async (tx) => {
      const announcement = await tx.academicAnnouncement.create({
        data: {
          title: input.title,
          summary: input.summary,
          content: input.content,
          category: input.category,
          pinned: input.pinned,
          authorId: user.id,
        },
      });

      await tx.auditLog.create({
        data: {
          actorId: user.id,
          action: 'ANNOUNCEMENT_CREATED',
          resourceType: 'AcademicAnnouncement',
          resourceId: announcement.id,
          requestId,
          metadata: { title: announcement.title, category: announcement.category },
        },
      });

      return announcement;
    });

    const view: AcademicAnnouncementView = {
      id: created.id,
      title: created.title,
      summary: created.summary,
      content: created.content,
      category: created.category,
      pinned: created.pinned,
      publishedAt: created.publishedAt.toISOString(),
    };
    if (view.pinned) {
      void this.realtime?.broadcast('ANNOUNCEMENT_PINNED', view);
    }
    return view;
  }

  async deleteAnnouncement(
    user: AuthUser,
    id: string,
    requestId = 'portal',
  ): Promise<{ deleted: boolean }> {
    if (user.role !== 'ADMIN') {
      throw new ForbiddenException('Chỉ Quản trị viên (Phòng Đào tạo) được xóa thông báo học vụ.');
    }

    const existing = await this.database.client.academicAnnouncement.findUnique({
      where: { id },
    });
    if (!existing) {
      throw new NotFoundException('Không tìm thấy thông báo học vụ.');
    }

    await this.database.client.$transaction(async (tx) => {
      await tx.academicAnnouncement.delete({ where: { id } });
      await tx.auditLog.create({
        data: {
          actorId: user.id,
          action: 'ANNOUNCEMENT_DELETED',
          resourceType: 'AcademicAnnouncement',
          resourceId: id,
          requestId,
          metadata: { title: existing.title },
        },
      });
    });

    return { deleted: true };
  }
}
