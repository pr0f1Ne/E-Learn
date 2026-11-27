import {
  ConflictException,
  Controller,
  ForbiddenException,
  Get,
  Headers,
  Inject,
  NotFoundException,
  Param,
  Post,
  Body,
  Req,
  UnprocessableEntityException,
} from '@nestjs/common';
import { Prisma } from '@learnflow/db';
import { progressEventSchema } from '@learnflow/contracts';
import type { CourseProgressResponse, PlaybackResponse } from '@learnflow/contracts';
import type { Request } from 'express';
import { AuthService, sessionToken } from '../auth/auth.service.js';
import { DatabaseService } from '../database/database.service.js';
import { MediaService } from '../courses/media.service.js';
import { isVideoComplete, mergeRanges, parseRanges } from './progress.js';

@Controller()
export class LearningController {
  constructor(
    @Inject(AuthService) private readonly auth: AuthService,
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(MediaService) private readonly media: MediaService,
  ) {}

  @Get('lessons/:lessonId/playback')
  async playback(
    @Param('lessonId') lessonId: string,
    @Req() request: Request,
  ): Promise<PlaybackResponse> {
    const { user } = await this.auth.authenticate(sessionToken(request.headers.cookie));
    const lesson = await this.database.client.lesson.findFirst({
      where: { id: lessonId },
      include: {
        module: { include: { course: true } },
        activeVersion: { include: { mediaAsset: true } },
      },
    });
    if (!lesson || (lesson.type !== 'VIDEO' && lesson.type !== 'PDF'))
      throw new NotFoundException('Không tìm thấy học liệu.');

    const isCourseManager =
      user.role === 'ADMIN' ||
      (user.role === 'INSTRUCTOR' && lesson.module.course.ownerId === user.id);

    if (!isCourseManager) {
      if (lesson.module.course.status === 'SUSPENDED')
        throw new ForbiddenException('Khóa học đang bị tạm ngưng.');
      if (!['PUBLISHED', 'ARCHIVED'].includes(lesson.module.course.status))
        throw new NotFoundException('Không tìm thấy học liệu.');
      const enrolled = await this.database.client.enrollment.findFirst({
        where: { userId: user.id, courseId: lesson.module.courseId, status: 'ACTIVE' },
        select: { id: true },
      });
      if (!enrolled) {
        throw new NotFoundException('Học liệu chưa sẵn sàng hoặc bạn không có quyền truy cập.');
      }
    }

    const asset = lesson.activeVersion?.mediaAsset;
    if (!asset || asset.status !== 'READY' || asset.courseId !== lesson.module.courseId) {
      throw new NotFoundException('Học liệu chưa sẵn sàng hoặc bạn không có quyền truy cập.');
    }
    return this.media.createPlayback(asset, lesson.activeVersion?.durationSec ?? null);
  }

  @Get('courses/:courseId/progress')
  async courseProgress(
    @Param('courseId') courseId: string,
    @Req() request: Request,
  ): Promise<CourseProgressResponse> {
    const user = await this.auth.requireRole(sessionToken(request.headers.cookie), ['STUDENT']);
    const enrollment = await this.database.client.enrollment.findFirst({
      where: { userId: user.id, courseId, status: 'ACTIVE' },
      include: {
        progress: { select: { lessonId: true, completedAt: true, resumePosition: true } },
      },
    });
    if (!enrollment) throw new NotFoundException('Không tìm thấy khóa học đã đăng ký.');
    const required = Array.isArray(enrollment.requiredLessonIds)
      ? enrollment.requiredLessonIds.filter((id): id is string => typeof id === 'string')
      : [];
    const states = new Map(enrollment.progress.map((progress) => [progress.lessonId, progress]));
    const completedRequired = required.filter(
      (lessonId) => states.get(lessonId)?.completedAt,
    ).length;
    return {
      courseId,
      completedRequired,
      totalRequired: required.length,
      percent: required.length ? Math.round((completedRequired / required.length) * 1_000) / 10 : 0,
      lessons: enrollment.progress.map((progress) => ({
        lessonId: progress.lessonId,
        completed: Boolean(progress.completedAt),
        resumePosition: progress.resumePosition,
      })),
    };
  }

  @Post('lessons/:lessonId/progress-events')
  async recordProgress(
    @Param('lessonId') lessonId: string,
    @Req() request: Request,
    @Headers('x-csrf-token') csrf: string | undefined,
    @Body() body: unknown,
  ) {
    const session = await this.auth.authenticate(sessionToken(request.headers.cookie));
    this.auth.assertCsrf(session.csrfHash, csrf);
    if (session.user.role !== 'STUDENT')
      throw new ForbiddenException('Chỉ học viên được cập nhật tiến độ.');
    const event = progressEventSchema.safeParse(body);
    if (!event.success) throw new UnprocessableEntityException('Sự kiện tiến độ không hợp lệ.');
    try {
      return await this.database.client.$transaction(async (tx) => {
        const lesson = await tx.lesson.findFirst({
          where: { id: lessonId },
          include: { module: { include: { course: true } }, activeVersion: true },
        });
        if (!lesson || (lesson.type !== 'VIDEO' && lesson.type !== 'PDF'))
          throw new NotFoundException('Không tìm thấy bài học.');
        if (lesson.module.course.status === 'SUSPENDED')
          throw new ForbiddenException('Khóa học đang bị tạm ngưng.');
        const enrollment = await tx.enrollment.findFirst({
          where: { userId: session.user.id, courseId: lesson.module.courseId, status: 'ACTIVE' },
        });
        if (!enrollment) throw new ForbiddenException('Bạn chưa đăng ký khóa học này.');
        await tx.progressEvent.create({
          data: {
            eventId: event.data.eventId,
            enrollmentId: enrollment.id,
            lessonId,
            seq: event.data.seq,
            payload: event.data,
          },
        });
        await tx.lessonProgress.upsert({
          where: { enrollmentId_lessonId: { enrollmentId: enrollment.id, lessonId } },
          create: { enrollmentId: enrollment.id, lessonId },
          update: {},
        });
        await tx.$queryRaw`SELECT id FROM lesson_progress WHERE enrollment_id = ${enrollment.id}::uuid AND lesson_id = ${lessonId}::uuid FOR UPDATE`;
        const current = await tx.lessonProgress.findUniqueOrThrow({
          where: { enrollmentId_lessonId: { enrollmentId: enrollment.id, lessonId } },
        });
        if (event.data.seq <= current.lastSeq) return current;
        const now = new Date();
        if (event.data.kind === 'PDF_COMPLETE') {
          if (lesson.type !== 'PDF')
            throw new UnprocessableEntityException('Bài học này không phải PDF.');
          return tx.lessonProgress.update({
            where: { id: current.id },
            data: { lastSeq: event.data.seq, completedAt: current.completedAt ?? now },
          });
        }
        if (lesson.type !== 'VIDEO' || !lesson.activeVersion?.durationSec)
          throw new UnprocessableEntityException('Video chưa có thời lượng hợp lệ.');
        const start = event.data.startSec!;
        const end = event.data.endSec!;
        const resume = event.data.resumeSec!;
        if (
          end > lesson.activeVersion.durationSec ||
          resume > lesson.activeVersion.durationSec ||
          end - start > 30
        ) {
          throw new UnprocessableEntityException('Khoảng heartbeat video không hợp lệ.');
        }
        const elapsed = current.lastMediaAt
          ? (now.getTime() - current.lastMediaAt.getTime()) / 1_000
          : 30;
        if (end - start > Math.max(5, elapsed * 2 + 2))
          throw new ConflictException('Heartbeat đến quá nhanh để xác nhận tiến độ.');
        const ranges = mergeRanges([...parseRanges(current.watchedRanges), { start, end }]);
        return tx.lessonProgress.update({
          where: { id: current.id },
          data: {
            watchedRanges: ranges,
            resumePosition: Math.floor(resume),
            lastSeq: event.data.seq,
            lastMediaAt: now,
            completedAt:
              current.completedAt ??
              (isVideoComplete(ranges, lesson.activeVersion.durationSec) ? now : null),
          },
        });
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        return this.database.client.lessonProgress.findFirstOrThrow({
          where: { lessonId, enrollment: { userId: session.user.id } },
        });
      }
      throw error;
    }
  }
}
