import {
  Body,
  ConflictException,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Headers,
  Inject,
  NotFoundException,
  Optional,
  Param,
  Post,
  Query,
  Req,
  Res,
  UnprocessableEntityException,
} from '@nestjs/common';
import {
  addLessonSchema,
  addModuleSchema,
  attachLessonMediaSchema,
  createCourseSchema,
  changeCourseStatusSchema,
  initiateMediaUploadSchema,
} from '@learnflow/contracts';
import type {
  CourseSummary,
  EnrollmentSummary,
  MediaAssetStatus,
  MediaUploadInitResponse,
} from '@learnflow/contracts';
import { Prisma } from '@learnflow/db';
import type { Request, Response } from 'express';
import { AuthService, sessionToken } from '../auth/auth.service.js';
import { RedisService } from '../common/redis.service.js';
import { CurriculumService } from '../curriculum/curriculum.service.js';
import { DatabaseService } from '../database/database.service.js';
import { validatePublish } from './publish-validation.js';
import { validateClassRegistration } from './registration-rules.js';
import { MediaService } from './media.service.js';

@Controller('courses')
export class CoursesController {
  constructor(
    @Inject(AuthService) private readonly auth: AuthService,
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(MediaService) private readonly media: MediaService,
    @Optional() @Inject(CurriculumService) private readonly curriculum?: CurriculumService,
    @Optional() @Inject(RedisService) private readonly redis?: RedisService,
  ) {}

  private async invalidateCourseCache(courseId?: string): Promise<void> {
    if (!this.redis) return;
    await this.redis.deleteByPrefix('cache:courses:catalog:');
    if (courseId) {
      await this.redis.deleteKey(`cache:courses:detail:${courseId}`);
    } else {
      await this.redis.deleteByPrefix('cache:courses:detail:');
    }
  }

  @Get()
  async catalog(
    @Query('q') q?: string,
    @Res({ passthrough: true }) response?: Response,
    @Req() request?: Request,
  ): Promise<CourseSummary[]> {
    if (q !== undefined && (typeof q !== 'string' || q.length > 100))
      throw new UnprocessableEntityException('Từ khóa không hợp lệ.');

    // Giảng viên chỉ được xem các lớp học phần do chính mình phụ trách
    let instructorFilterId: string | null = null;
    if (request?.headers?.cookie) {
      try {
        const sess = await this.auth.authenticate(sessionToken(request.headers.cookie));
        if (sess.user.role === 'INSTRUCTOR') {
          instructorFilterId = sess.user.id;
        }
      } catch {
        // Guest hoặc token hết hạn -> xem danh mục công khai bình thường
      }
    }

    const normalizedQuery = q?.trim().toLowerCase() ?? '';
    const cacheKey = instructorFilterId
      ? `cache:courses:catalog:inst:${instructorFilterId}:${normalizedQuery || '_all_'}`
      : `cache:courses:catalog:${normalizedQuery || '_all_'}`;
    const cached = await this.redis?.getJson<CourseSummary[]>(cacheKey);
    if (cached) {
      response?.setHeader('X-Cache', 'HIT');
      response?.setHeader('Cache-Control', 'private, no-cache');
      return cached;
    }

    const courses = await this.database.client.course.findMany({
      where: {
        status: 'PUBLISHED',
        ...(instructorFilterId ? { ownerId: instructorFilterId } : {}),
        ...(q?.trim()
          ? {
              OR: [
                { title: { contains: q.trim(), mode: 'insensitive' } },
                { courseCode: { contains: q.trim(), mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      include: {
        owner: { select: { fullName: true, email: true } },
        semester: { select: { code: true, name: true } },
        _count: { select: { enrollments: { where: { status: 'ACTIVE' } } } },
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
      take: 50,
    });
    const summaries = courses.map(toSummary);
    await this.redis?.setJson(cacheKey, summaries, 60);
    response?.setHeader('X-Cache', 'MISS');
    response?.setHeader('Cache-Control', 'private, no-cache');
    return summaries;
  }

  @Get('mine')
  async mine(@Req() request: Request): Promise<CourseSummary[]> {
    const user = await this.auth.requireRole(sessionToken(request.headers.cookie), [
      'INSTRUCTOR',
      'ADMIN',
    ]);
    const courses = await this.database.client.course.findMany({
      ...(user.role === 'ADMIN' ? {} : { where: { ownerId: user.id } }),
      include: {
        owner: { select: { fullName: true, email: true } },
        semester: { select: { code: true, name: true } },
        _count: { select: { enrollments: { where: { status: 'ACTIVE' } } } },
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
      take: 100,
    });
    return courses.map(toSummary);
  }

  @Get('enrollments/mine')
  async myEnrollments(@Req() request: Request): Promise<EnrollmentSummary[]> {
    const user = await this.auth.requireRole(sessionToken(request.headers.cookie), ['STUDENT']);
    const enrollments = await this.database.client.enrollment.findMany({
      where: { userId: user.id, status: 'ACTIVE' },
      include: {
        course: {
          include: {
            owner: { select: { fullName: true, email: true } },
            semester: { select: { code: true, name: true } },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    return enrollments.map((enrollment) => {
      const c = enrollment.course;
      const instructorName = c.owner
        ? c.owner.fullName.trim() || c.owner.email.split('@')[0] || 'Giảng viên'
        : 'Giảng viên';
      return {
        id: enrollment.id,
        courseId: enrollment.courseId,
        courseTitle: c.title,
        courseSlug: c.slug,
        createdAt: enrollment.createdAt.toISOString(),
        courseCode: c.courseCode,
        credits: c.credits,
        dayOfWeek: c.dayOfWeek,
        startPeriod: c.startPeriod,
        endPeriod: c.endPeriod,
        room: c.room,
        semesterId: c.semesterId,
        semesterCode: c.semester?.code ?? null,
        semesterName: c.semester?.name ?? null,
        instructorName,
      };
    });
  }

  @Post()
  async create(
    @Req() request: Request,
    @Headers('x-csrf-token') csrf: string | undefined,
    @Body() body: unknown,
  ): Promise<CourseSummary> {
    const session = await this.auth.authenticate(sessionToken(request.headers.cookie));
    if (session.user.role !== 'ADMIN')
      throw new ForbiddenException('Chỉ Phòng Đào tạo (Admin) mới được tạo lớp học phần mới.');
    this.auth.assertCsrf(session.csrfHash, csrf);
    const parsed = createCourseSchema.safeParse(body);
    if (!parsed.success) throw new UnprocessableEntityException('Thông tin khóa học không hợp lệ.');
    try {
      let semesterId = parsed.data.semesterId ?? null;
      if (!semesterId) {
        const currentSem = await this.database.client.semester.findFirst({
          where: { isCurrent: true },
          select: { id: true },
        });
        semesterId = currentSem?.id ?? null;
      }
      let ownerId = session.user.id;
      if (parsed.data.ownerId) {
        const assignee = await this.database.client.user.findUnique({
          where: { id: parsed.data.ownerId },
          select: { id: true, role: true, status: true },
        });
        if (!assignee || assignee.status !== 'ACTIVE' || !['INSTRUCTOR', 'ADMIN'].includes(assignee.role)) {
          throw new UnprocessableEntityException('Giảng viên phụ trách được phân công không hợp lệ.');
        }
        ownerId = assignee.id;
      }
      const course = await this.database.client.course.create({
        data: {
          title: parsed.data.title,
          slug: parsed.data.slug,
          description: parsed.data.description,
          courseCode: parsed.data.courseCode,
          credits: parsed.data.credits,
          maxStudents: parsed.data.maxStudents,
          dayOfWeek: parsed.data.dayOfWeek ?? null,
          startPeriod: parsed.data.startPeriod ?? null,
          endPeriod: parsed.data.endPeriod ?? null,
          room: parsed.data.room ?? null,
          semesterId,
          ownerId,
        },
        include: {
          owner: { select: { fullName: true, email: true } },
          semester: { select: { code: true, name: true } },
          _count: { select: { enrollments: { where: { status: 'ACTIVE' } } } },
        },
      });
      await this.invalidateCourseCache(course.id);
      return toSummary(course);
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002')
        throw new ConflictException('Đường dẫn khóa học đã được sử dụng.');
      throw error;
    }
  }

  @Post(':courseId/enroll')
  async enroll(
    @Param('courseId') courseId: string,
    @Req() request: Request,
    @Headers('x-csrf-token') csrf: string | undefined,
  ): Promise<{ enrollmentId: string; created: boolean }> {
    const session = await this.auth.authenticate(sessionToken(request.headers.cookie));
    this.auth.assertCsrf(session.csrfHash, csrf);
    if (session.user.role !== 'STUDENT')
      throw new ForbiddenException('Chỉ học viên được đăng ký học.');
    if (!isUuid(courseId)) throw new NotFoundException('Không tìm thấy khóa học.');
    try {
      return await this.database.client.$transaction(async (tx) => {
        const locked = await tx.$queryRaw<
          Array<{
            id: string;
            title: string;
            status: string;
            structure_version: number;
            course_code: string;
            credits: number;
            max_students: number;
            day_of_week: number | null;
            start_period: number | null;
            end_period: number | null;
            semester_id: string | null;
          }>
        >`SELECT id, title, status, structure_version, course_code, credits, max_students, day_of_week, start_period, end_period, semester_id FROM courses WHERE id = ${courseId}::uuid FOR UPDATE`;
        const course = locked[0];
        if (!course || course.status !== 'PUBLISHED')
          throw new NotFoundException('Không tìm thấy khóa học.');

        const existing = await tx.enrollment.findUnique({
          where: { userId_courseId: { userId: session.user.id, courseId } },
          select: { id: true, status: true },
        });
        if (existing && existing.status === 'ACTIVE') {
          return { enrollmentId: existing.id, created: false };
        }

        // Kiểm tra cổng đăng ký của Học kỳ (nếu lớp gắn với học kỳ)
        let registrationOpen = true;
        if (course.semester_id) {
          const sem = await tx.semester.findUnique({
            where: { id: course.semester_id },
            select: { registrationOpen: true },
          });
          if (sem && !sem.registrationOpen) {
            registrationOpen = false;
          }
        }

        const enrolledCount = await tx.enrollment.count({
          where: { courseId, status: 'ACTIVE' },
        });

        const activeEnrollments = await tx.enrollment.findMany({
          where: { userId: session.user.id, status: 'ACTIVE' },
          include: {
            course: {
              select: {
                id: true,
                courseCode: true,
                title: true,
                credits: true,
                dayOfWeek: true,
                startPeriod: true,
                endPeriod: true,
                semesterId: true,
              },
            },
          },
        });

        const violation = validateClassRegistration(
          {
            id: course.id,
            courseCode: course.course_code,
            title: course.title,
            credits: course.credits,
            maxStudents: course.max_students,
            enrolledCount,
            dayOfWeek: course.day_of_week,
            startPeriod: course.start_period,
            endPeriod: course.end_period,
            semesterId: course.semester_id,
            registrationOpen,
          },
          activeEnrollments.map((item) => ({
            id: item.course.id,
            courseCode: item.course.courseCode,
            title: item.course.title,
            credits: item.course.credits,
            dayOfWeek: item.course.dayOfWeek,
            startPeriod: item.course.startPeriod,
            endPeriod: item.course.endPeriod,
            semesterId: item.course.semesterId,
          })),
        );

        if (violation) {
          throw new ConflictException(violation);
        }

        // Quy tắc 5 (CN8 - UET): Kiểm tra học phần tiên quyết trong khung chương trình đào tạo
        if (this.curriculum) {
          const prereqViolation = await this.curriculum.checkPrerequisitesForCourse(
            session.user.id,
            course.course_code,
          );
          if (prereqViolation) {
            throw new ConflictException(prereqViolation);
          }
        }

        const lessons = await tx.lesson.findMany({
          where: { module: { courseId }, required: true },
          select: { id: true },
        });

        if (existing && existing.status === 'REVOKED') {
          const revived = await tx.enrollment.update({
            where: { id: existing.id },
            data: {
              status: 'ACTIVE',
              structureVersion: course.structure_version,
              requiredLessonIds: lessons.map((lesson) => lesson.id),
            },
            select: { id: true },
          });
          return { enrollmentId: revived.id, created: true };
        }

        const enrollment = await tx.enrollment.create({
          data: {
            userId: session.user.id,
            courseId,
            structureVersion: course.structure_version,
            requiredLessonIds: lessons.map((lesson) => lesson.id),
          },
          select: { id: true },
        });
        return { enrollmentId: enrollment.id, created: true };
      }).then(async (result) => {
        if (result.created) {
          await this.invalidateCourseCache(courseId);
          await this.redis?.deleteByPrefix('cache:curriculum:');
        }
        return result;
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        const enrollment = await this.database.client.enrollment.findUniqueOrThrow({
          where: { userId_courseId: { userId: session.user.id, courseId } },
          select: { id: true },
        });
        return { enrollmentId: enrollment.id, created: false };
      }
      throw error;
    }
  }

  @Delete(':courseId/enroll')
  async unenroll(
    @Param('courseId') courseId: string,
    @Req() request: Request,
    @Headers('x-csrf-token') csrf: string | undefined,
  ): Promise<{ unenrolled: boolean }> {
    const session = await this.auth.authenticate(sessionToken(request.headers.cookie));
    this.auth.assertCsrf(session.csrfHash, csrf);
    if (session.user.role !== 'STUDENT')
      throw new ForbiddenException('Chỉ học viên được hủy đăng ký học phần.');
    if (!isUuid(courseId)) throw new NotFoundException('Không tìm thấy lớp học phần.');

    const enrollment = await this.database.client.enrollment.findUnique({
      where: { userId_courseId: { userId: session.user.id, courseId } },
      include: { course: { include: { semester: true } } },
    });
    if (!enrollment || enrollment.status !== 'ACTIVE') {
      throw new NotFoundException('Bạn chưa đăng ký lớp học phần này.');
    }

    if (enrollment.course.semester && !enrollment.course.semester.registrationOpen) {
      throw new ConflictException(
        'Cổng đăng ký của học kỳ đã đóng, không thể hủy học phần.',
      );
    }

    await this.database.client.enrollment.delete({
      where: { id: enrollment.id },
    });
    await this.invalidateCourseCache(courseId);
    await this.redis?.deleteByPrefix('cache:curriculum:');

    return { unenrolled: true };
  }

  @Get(':courseId')
  async detail(
    @Param('courseId') courseId: string,
    @Req() request: Request,
    @Res({ passthrough: true }) response?: Response,
  ): Promise<CourseDetailResponse> {
    if (!isUuid(courseId)) throw new NotFoundException('Không tìm thấy khóa học.');

    let viewer: { id: string; role: string } | null = null;
    if (request?.headers?.cookie) {
      try {
        const sess = await this.auth.authenticate(sessionToken(request.headers.cookie));
        viewer = sess.user;
      } catch {
        // Guest
      }
    }

    const cacheKey = `cache:courses:detail:${courseId}`;
    if (viewer?.role !== 'INSTRUCTOR') {
      const cached = await this.redis?.getJson<CourseDetailResponse>(cacheKey);
      if (cached) {
        response?.setHeader('X-Cache', 'HIT');
        return cached;
      }
    }

    const course = await this.database.client.course.findUnique({
      where: { id: courseId },
      include: {
        owner: { select: { fullName: true, email: true } },
        semester: { select: { code: true, name: true } },
        _count: { select: { enrollments: { where: { status: 'ACTIVE' } } } },
        modules: {
          orderBy: { position: 'asc' },
          include: {
            lessons: {
              orderBy: { position: 'asc' },
              select: {
                id: true,
                title: true,
                type: true,
                required: true,
                position: true,
                activeVersion: {
                  select: { id: true, mediaAsset: { select: { id: true, status: true } } },
                },
              },
            },
          },
        },
      },
    });
    if (!course) throw new NotFoundException('Không tìm thấy khóa học.');
    if (viewer?.role === 'INSTRUCTOR' && course.ownerId !== viewer.id) {
      throw new ForbiddenException('Giảng viên chỉ được xem và quản lý lớp học phần do mình phụ trách.');
    }
    if (course.status !== 'PUBLISHED') {
      const user = viewer ? { user: viewer } : await this.auth.authenticate(sessionToken(request.headers.cookie));
      const allowed =
        user.user.role === 'ADMIN' ||
        (user.user.role === 'INSTRUCTOR' && user.user.id === course.ownerId);
      if (!allowed) throw new NotFoundException('Không tìm thấy khóa học.');
    }
    const payload = {
      ...toSummary(course),
      modules: course.modules.map(({ id, title, position, lessons }) => ({
        id,
        title,
        position,
        lessons,
      })),
    };
    if (course.status === 'PUBLISHED') {
      await this.redis?.setJson(cacheKey, payload, 60);
    }
    response?.setHeader('X-Cache', 'MISS');
    return payload;
  }

  @Post(':courseId/media/uploads')
  async initiateMediaUpload(
    @Param('courseId') courseId: string,
    @Req() request: Request,
    @Headers('x-csrf-token') csrf: string | undefined,
    @Body() body: unknown,
  ): Promise<MediaUploadInitResponse> {
    const session = await this.auth.authenticate(sessionToken(request.headers.cookie));
    this.auth.assertCsrf(session.csrfHash, csrf);
    if (!isUuid(courseId)) throw new NotFoundException('Không tìm thấy khóa học.');
    if (session.user.role !== 'INSTRUCTOR' && session.user.role !== 'ADMIN')
      throw new ForbiddenException('Chỉ quản trị viên hoặc giảng viên được tải học liệu.');
    const parsed = initiateMediaUploadSchema.safeParse(body);
    if (!parsed.success) throw new UnprocessableEntityException('Thông tin tệp không hợp lệ.');
    const course = await this.database.client.course.findFirst({
      where: {
        id: courseId,
        ...(session.user.role === 'ADMIN' ? {} : { ownerId: session.user.id }),
      },
      select: { id: true, ownerId: true },
    });
    if (!course) throw new NotFoundException('Không tìm thấy khóa học của bạn.');
    return this.media.createUpload(course.ownerId, courseId, parsed.data);
  }

  @Post(':courseId/media/:assetId/complete')
  async completeMediaUpload(
    @Param('courseId') courseId: string,
    @Param('assetId') assetId: string,
    @Req() request: Request,
    @Headers('x-csrf-token') csrf: string | undefined,
  ): Promise<{ status: 'PROCESSING' }> {
    const session = await this.auth.authenticate(sessionToken(request.headers.cookie));
    this.auth.assertCsrf(session.csrfHash, csrf);
    if (!isUuid(courseId) || !isUuid(assetId))
      throw new NotFoundException('Không tìm thấy học liệu.');
    if (session.user.role !== 'INSTRUCTOR' && session.user.role !== 'ADMIN')
      throw new ForbiddenException('Bạn không có quyền tải học liệu.');
    try {
      const targetCourse = await this.database.client.course.findUnique({
        where: { id: courseId },
        select: { ownerId: true },
      });
      const effectiveOwnerId =
        session.user.role === 'ADMIN' && targetCourse ? targetCourse.ownerId : session.user.id;
      await this.media.completeUpload(assetId, effectiveOwnerId, courseId);
    } catch (error) {
      if (error instanceof Error && error.message === 'ASSET_NOT_FOUND')
        throw new NotFoundException('Không tìm thấy học liệu.');
      if (error instanceof Error && error.message === 'ASSET_ALREADY_COMPLETED')
        throw new ConflictException('Học liệu đã được xác nhận tải lên.');
      if (error instanceof Error && error.message === 'ASSET_METADATA_MISMATCH')
        throw new UnprocessableEntityException('Kích thước hoặc loại tệp tải lên không khớp.');
      throw error;
    }
    return { status: 'PROCESSING' };
  }

  @Get(':courseId/media/:assetId')
  async mediaStatus(
    @Param('courseId') courseId: string,
    @Param('assetId') assetId: string,
    @Req() request: Request,
  ): Promise<MediaAssetStatus> {
    const session = await this.auth.requireRole(sessionToken(request.headers.cookie), [
      'INSTRUCTOR',
      'ADMIN',
    ]);
    const asset = await this.database.client.mediaAsset.findFirst({
      where: {
        id: assetId,
        courseId,
        ...(session.role === 'ADMIN' ? {} : { ownerId: session.id }),
      },
      select: { id: true, kind: true, status: true, sizeBytes: true, mimeType: true },
    });
    if (!asset) throw new NotFoundException('Không tìm thấy học liệu.');
    return { ...asset, sizeBytes: Number(asset.sizeBytes) };
  }

  @Post(':courseId/lessons/:lessonId/versions')
  async attachMediaToLesson(
    @Param('courseId') courseId: string,
    @Param('lessonId') lessonId: string,
    @Req() request: Request,
    @Headers('x-csrf-token') csrf: string | undefined,
    @Body() body: unknown,
  ) {
    const session = await this.auth.authenticate(sessionToken(request.headers.cookie));
    this.auth.assertCsrf(session.csrfHash, csrf);
    const parsed = attachLessonMediaSchema.safeParse(body);
    if (!parsed.success || !isUuid(courseId) || !isUuid(lessonId))
      throw new UnprocessableEntityException('Thông tin phiên bản học liệu không hợp lệ.');
    return this.database.client.$transaction(async (tx) => {
      const locked = await tx.$queryRaw<
        Array<{ owner_id: string; status: string }>
      >`SELECT owner_id, status FROM courses WHERE id = ${courseId}::uuid FOR UPDATE`;
      const course = locked[0];
      if (!course) throw new NotFoundException('Không tìm thấy khóa học.');
      if (session.user.role !== 'ADMIN' && (session.user.role !== 'INSTRUCTOR' || course.owner_id !== session.user.id))
        throw new ForbiddenException('Bạn không sở hữu khóa học này.');
      if (course.status !== 'DRAFT' && course.status !== 'PUBLISHED')
        throw new ConflictException('Chỉ có thể sửa khóa học đang hoạt động hoặc nháp.');
      const lesson = await tx.lesson.findFirst({
        where: { id: lessonId, module: { courseId } },
        select: { id: true, type: true },
      });
      if (!lesson) throw new NotFoundException('Không tìm thấy bài học.');
      if (lesson.type !== 'VIDEO' && lesson.type !== 'PDF')
        throw new UnprocessableEntityException('Loại bài học này không dùng học liệu tệp.');
      if (lesson.type === 'VIDEO' && !parsed.data.durationSec)
        throw new UnprocessableEntityException('Video cần thời lượng tính bằng giây.');
      const asset = await tx.mediaAsset.findFirst({
        where: {
          id: parsed.data.assetId,
          courseId,
          ...(session.user.role === 'ADMIN' ? {} : { ownerId: session.user.id }),
          status: 'READY',
        },
        select: { id: true, kind: true },
      });
      if (!asset || asset.kind !== lesson.type)
        throw new UnprocessableEntityException('Học liệu chưa READY hoặc không khớp loại bài.');
      const last = await tx.lessonVersion.aggregate({
        where: { lessonId },
        _max: { version: true },
      });
      const version = await tx.lessonVersion.create({
        data: {
          lessonId,
          version: (last._max.version ?? 0) + 1,
          mediaAssetId: asset.id,
          durationSec: lesson.type === 'VIDEO' ? (parsed.data.durationSec ?? null) : null,
        },
        select: { id: true, version: true, mediaAssetId: true },
      });
      await tx.lesson.update({ where: { id: lessonId }, data: { activeVersionId: version.id } });
      return version;
    }).then(async (version) => {
      await this.invalidateCourseCache(courseId);
      return version;
    });
  }

  @Post(':courseId/modules')
  async addModule(
    @Param('courseId') courseId: string,
    @Req() request: Request,
    @Headers('x-csrf-token') csrf: string | undefined,
    @Body() body: unknown,
  ) {
    const session = await this.auth.authenticate(sessionToken(request.headers.cookie));
    this.auth.assertCsrf(session.csrfHash, csrf);
    const parsed = addModuleSchema.safeParse(body);
    if (!parsed.success) throw new UnprocessableEntityException('Tên chương không hợp lệ.');
    if (!isUuid(courseId)) throw new NotFoundException('Không tìm thấy khóa học.');
    return this.database.client.$transaction(async (tx) => {
      const locked = await tx.$queryRaw<
        Array<{ owner_id: string; status: string }>
      >`SELECT owner_id, status FROM courses WHERE id = ${courseId}::uuid FOR UPDATE`;
      const course = locked[0];
      if (!course) throw new NotFoundException('Không tìm thấy khóa học.');
      if (session.user.role !== 'ADMIN' && (session.user.role !== 'INSTRUCTOR' || session.user.id !== course.owner_id))
        throw new ForbiddenException('Bạn không sở hữu khóa học này.');
      if (course.status !== 'DRAFT' && course.status !== 'PUBLISHED')
        throw new ConflictException('Chỉ có thể sửa nội dung khóa học đang hoạt động hoặc nháp.');
      const last = await tx.courseModule.aggregate({
        where: { courseId },
        _max: { position: true },
      });
      return tx.courseModule.create({
        data: { courseId, title: parsed.data.title, position: (last._max.position ?? 0) + 1 },
        select: { id: true, title: true, position: true },
      });
    }).then(async (created) => {
      await this.invalidateCourseCache(courseId);
      return created;
    });
  }

  @Post(':courseId/publish')
  async publish(
    @Param('courseId') courseId: string,
    @Req() request: Request,
    @Headers('x-csrf-token') csrf: string | undefined,
  ): Promise<CourseSummary> {
    const session = await this.auth.authenticate(sessionToken(request.headers.cookie));
    this.auth.assertCsrf(session.csrfHash, csrf);
    if (!isUuid(courseId)) throw new NotFoundException('Không tìm thấy khóa học.');
    return this.database.client.$transaction(async (tx) => {
      const locked = await tx.$queryRaw<
        Array<{ id: string }>
      >`SELECT id FROM courses WHERE id = ${courseId}::uuid FOR UPDATE`;
      if (!locked.length) throw new NotFoundException('Không tìm thấy khóa học.');
      const course = await tx.course.findUniqueOrThrow({
        where: { id: courseId },
        include: {
          modules: {
            include: { lessons: { include: { activeVersion: { include: { mediaAsset: true } } } } },
          },
        },
      });
      if (session.user.role !== 'ADMIN' && (session.user.role !== 'INSTRUCTOR' || course.ownerId !== session.user.id))
        throw new ForbiddenException('Bạn không sở hữu khóa học này.');
      if (course.status !== 'DRAFT')
        throw new ConflictException('Chỉ có thể xuất bản khóa học nháp.');
      const problems = validatePublish(
        course,
        course.modules.flatMap((module) => module.lessons),
      );
      if (problems.length) throw new UnprocessableEntityException(problems.join(' '));
      return toSummary(
        await tx.course.update({ where: { id: courseId }, data: { status: 'PUBLISHED' } }),
      );
    }).then(async (summary) => {
      await this.invalidateCourseCache(courseId);
      return summary;
    });
  }

  @Post(':courseId/status')
  async changeStatus(
    @Param('courseId') courseId: string,
    @Req() request: Request,
    @Headers('x-csrf-token') csrf: string | undefined,
    @Body() body: unknown,
  ): Promise<CourseSummary> {
    const session = await this.auth.authenticate(sessionToken(request.headers.cookie));
    this.auth.assertCsrf(session.csrfHash, csrf);
    const parsed = changeCourseStatusSchema.safeParse(body);
    if (!isUuid(courseId) || !parsed.success)
      throw new UnprocessableEntityException('Trạng thái khóa học không hợp lệ.');
    const course = await this.database.client.course.findUnique({ where: { id: courseId } });
    if (!course) throw new NotFoundException('Không tìm thấy khóa học.');
    const permitted =
      session.user.role === 'ADMIN' ||
      (session.user.role === 'INSTRUCTOR' &&
        session.user.id === course.ownerId &&
        parsed.data.status === 'ARCHIVED');
    if (!permitted) throw new ForbiddenException('Bạn không có quyền thay đổi trạng thái này.');
    const updated = await this.database.client.$transaction(async (tx) => {
      const value = await tx.course.update({
        where: { id: courseId },
        data: { status: parsed.data.status },
      });
      await tx.auditLog.create({
        data: {
          actorId: session.user.id,
          action: `COURSE_STATUS_${parsed.data.status}`,
          resourceType: 'Course',
          resourceId: courseId,
          requestId: request.headers['x-request-id']?.toString() ?? 'unknown',
          metadata: { previousStatus: course.status },
        },
      });
      return value;
    });
    await this.invalidateCourseCache(courseId);
    return toSummary(updated);
  }

  @Post(':courseId/modules/:moduleId/lessons')
  async addLesson(
    @Param('courseId') courseId: string,
    @Param('moduleId') moduleId: string,
    @Req() request: Request,
    @Headers('x-csrf-token') csrf: string | undefined,
    @Body() body: unknown,
  ) {
    const session = await this.auth.authenticate(sessionToken(request.headers.cookie));
    this.auth.assertCsrf(session.csrfHash, csrf);
    const parsed = addLessonSchema.safeParse(body);
    if (!parsed.success) throw new UnprocessableEntityException('Thông tin bài học không hợp lệ.');
    if (!isUuid(courseId) || !isUuid(moduleId))
      throw new NotFoundException('Không tìm thấy chương.');
    return this.database.client.$transaction(async (tx) => {
      const locked = await tx.$queryRaw<
        Array<{ owner_id: string; status: string }>
      >`SELECT owner_id, status FROM courses WHERE id = ${courseId}::uuid FOR UPDATE`;
      const course = locked[0];
      if (!course) throw new NotFoundException('Không tìm thấy khóa học.');
      if (session.user.role !== 'ADMIN' && (session.user.role !== 'INSTRUCTOR' || session.user.id !== course.owner_id))
        throw new ForbiddenException('Bạn không sở hữu khóa học này.');
      if (course.status !== 'DRAFT' && course.status !== 'PUBLISHED')
        throw new ConflictException('Chỉ có thể sửa nội dung khóa học đang hoạt động hoặc nháp.');
      const module = await tx.courseModule.findFirst({
        where: { id: moduleId, courseId },
        select: { id: true },
      });
      if (!module) throw new NotFoundException('Không tìm thấy chương.');
      const last = await tx.lesson.aggregate({ where: { moduleId }, _max: { position: true } });
      return tx.lesson.create({
        data: { moduleId, ...parsed.data, position: (last._max.position ?? 0) + 1 },
        select: { id: true, title: true, type: true, required: true, position: true },
      });
    }).then(async (created) => {
      await this.invalidateCourseCache(courseId);
      return created;
    });
  }
}

interface CourseDetailResponse extends CourseSummary {
  modules: Array<{
    id: string;
    title: string;
    position: number;
    lessons: Array<{
      id: string;
      title: string;
      type: string;
      required: boolean;
      position: number;
      activeVersion: {
        id: string;
        mediaAsset: { id: string; status: string } | null;
      } | null;
    }>;
  }>;
}

function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}

function toSummary(course: {
  id: string;
  slug: string;
  title: string;
  description: string;
  status: CourseSummary['status'];
  courseCode?: string;
  credits?: number;
  maxStudents?: number;
  dayOfWeek?: number | null;
  startPeriod?: number | null;
  endPeriod?: number | null;
  room?: string | null;
  semesterId?: string | null;
  owner?: { fullName: string; email: string } | null;
  semester?: { code: string; name: string } | null;
  _count?: { enrollments: number };
}): CourseSummary {
  const instructorName = course.owner
    ? course.owner.fullName.trim() || course.owner.email.split('@')[0] || 'Giảng viên'
    : 'Giảng viên';
  return {
    id: course.id,
    slug: course.slug,
    title: course.title,
    description: course.description,
    status: course.status,
    courseCode: course.courseCode ?? 'INT3306_1',
    credits: course.credits ?? 3,
    maxStudents: course.maxStudents ?? 60,
    enrolledCount: course._count?.enrollments ?? 0,
    dayOfWeek: course.dayOfWeek ?? null,
    startPeriod: course.startPeriod ?? null,
    endPeriod: course.endPeriod ?? null,
    room: course.room ?? null,
    semesterId: course.semesterId ?? null,
    semesterCode: course.semester?.code ?? null,
    semesterName: course.semester?.name ?? null,
    instructorName,
  };
}
