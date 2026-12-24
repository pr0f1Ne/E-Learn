import { describe, expect, it, vi } from 'vitest';
import { CoursesController } from '../courses/courses.controller.js';
import { MediaService } from '../courses/media.service.js';

describe('Engineering Requirements — Redis Cache-Aside & CDN Media Delivery', () => {
  it('CoursesController.catalog trả X-Cache MISS lần đầu, HIT lần sau và không gọi lại DB', async () => {
    const store = new Map<string, unknown>();
    const mockRedis = {
      getJson: vi.fn(async (key: string) => store.get(key) ?? null),
      setJson: vi.fn(async (key: string, val: unknown) => {
        store.set(key, val);
      }),
      deleteKey: vi.fn(async (key: string) => {
        store.delete(key);
      }),
      deleteByPrefix: vi.fn(async (prefix: string) => {
        for (const k of store.keys()) {
          if (k.startsWith(prefix)) store.delete(k);
        }
      }),
    };

    const findMany = vi.fn().mockResolvedValue([
      {
        id: '11111111-1111-4111-8111-111111111111',
        slug: 'int3306-web',
        title: 'Phát triển ứng dụng Web',
        description: 'Mô tả',
        status: 'PUBLISHED',
        structureVersion: 1,
        courseCode: 'INT3306_1',
        credits: 3,
        maxStudents: 60,
        dayOfWeek: 2,
        startPeriod: 1,
        endPeriod: 3,
        room: '302-G2',
        semesterId: null,
        semester: null,
        owner: { fullName: 'PGS.TS. Nguyễn Minh Hoàng', email: 'instructor1@example.test' },
        _count: { enrollments: 25 },
      },
    ]);

    const mockDb = { client: { course: { findMany } } };
    const controller = new CoursesController(
      {} as never,
      mockDb as never,
      {} as never,
      undefined,
      mockRedis as never,
    );

    const headers1: Record<string, string> = {};
    const res1 = { setHeader: (k: string, v: string) => (headers1[k] = v) };
    const first = await controller.catalog(undefined, res1 as never);
    expect(first).toHaveLength(1);
    expect(headers1['X-Cache']).toBe('MISS');
    expect(findMany).toHaveBeenCalledTimes(1);

    const headers2: Record<string, string> = {};
    const res2 = { setHeader: (k: string, v: string) => (headers2[k] = v) };
    const second = await controller.catalog(undefined, res2 as never);
    expect(second).toHaveLength(1);
    expect(headers2['X-Cache']).toBe('HIT');
    expect(findMany).toHaveBeenCalledTimes(1);
  });

  it('MediaService.buildPlaybackUrl phát qua CDN_BASE_URL kèm chữ ký HMAC khi được cấu hình', async () => {
    const prevEnv = {
      S3_BUCKET: process.env.S3_BUCKET,
      S3_REGION: process.env.S3_REGION,
      S3_ACCESS_KEY: process.env.S3_ACCESS_KEY,
      S3_SECRET_KEY: process.env.S3_SECRET_KEY,
      S3_ENDPOINT: process.env.S3_ENDPOINT,
      CDN_BASE_URL: process.env.CDN_BASE_URL,
      CDN_SIGNING_SECRET: process.env.CDN_SIGNING_SECRET,
    };

    try {
      process.env.S3_BUCKET = 'learnflow-private';
      process.env.S3_REGION = 'ap-southeast-1';
      process.env.S3_ACCESS_KEY = 'test-key';
      process.env.S3_SECRET_KEY = 'test-secret';
      process.env.S3_ENDPOINT = 'http://localhost:19000';
      process.env.CDN_BASE_URL = 'https://cdn.learnflow.test/';
      process.env.CDN_SIGNING_SECRET = 'super-secret-cdn-hmac';

      const media = new MediaService({} as never);
      const url = await media.buildPlaybackUrl('ready/course-1/master.m3u8', 300);

      expect(url.startsWith('https://cdn.learnflow.test/ready/course-1/master.m3u8?exp=')).toBe(
        true,
      );
      expect(url).toContain('&sig=');
    } finally {
      for (const [k, v] of Object.entries(prevEnv)) {
        if (v === undefined) delete process.env[k];
        else process.env[k] = v;
      }
    }
  });
});
