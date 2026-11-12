import { describe, it, expect } from 'vitest';
import { createAnnouncementSchema, announcementCategorySchema } from '@learnflow/contracts';

describe('Academic Announcements & Portal Rules (U1)', () => {
  it('xác thực hợp lệ thông báo học vụ và các phân mục đào tạo', () => {
    const valid = createAnnouncementSchema.parse({
      title: 'Thông báo lịch đăng ký học phần Học kỳ I',
      summary: 'Mở cổng đăng ký học phần từ 08:00.',
      content: 'Sinh viên đăng nhập cổng đào tạo để chọn lớp học phần.',
      category: 'DANG_KY_HOC',
      pinned: true,
    });

    expect(valid.category).toBe('DANG_KY_HOC');
    expect(valid.pinned).toBe(true);
  });

  it('từ chối phân mục thông báo không hợp lệ', () => {
    const result = announcementCategorySchema.safeParse('TIN_GIA');
    expect(result.success).toBe(false);
  });

  it('sắp xếp thông báo ưu tiên bài ghim (pinned) lên đầu sau đó theo thời gian mới nhất', () => {
    const list = [
      { id: '1', pinned: false, publishedAt: '2026-11-12T10:00:00Z' },
      { id: '2', pinned: true, publishedAt: '2026-11-10T08:00:00Z' },
      { id: '3', pinned: false, publishedAt: '2026-11-12T12:00:00Z' },
    ];

    const sorted = [...list].sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      return b.publishedAt.localeCompare(a.publishedAt);
    });

    expect(sorted.map((x) => x.id)).toEqual(['2', '3', '1']);
  });
});

