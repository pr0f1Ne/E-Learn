import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import type {
  ConfigureAssignmentInput,
  GradeSubmissionInput,
  SubmitAssignmentInput,
  AuthUser,
} from '@learnflow/contracts';
import { DatabaseService } from '../database/database.service.js';
import { PolicyService } from '../auth/policy.service.js';
import { RealtimeService } from '../notifications/realtime.service.js';

@Injectable()
export class AssignmentsService {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(PolicyService) private readonly policy: PolicyService,
    @Optional() @Inject(RealtimeService) private readonly realtime?: RealtimeService,
  ) {}

  /**
   * Giảng viên cấu hình bài tập cho bài học ASSIGNMENT
   */
  async configureAssignment(
    lessonId: string,
    user: AuthUser,
    input: ConfigureAssignmentInput,
  ): Promise<{ assignmentId: string }> {
    const lesson = await this.database.client.lesson.findUnique({
      where: { id: lessonId },
      include: { module: { include: { course: true } } },
    });
    if (!lesson) throw new NotFoundException('Không tìm thấy bài học.');
    if (lesson.type !== 'ASSIGNMENT') {
      throw new BadRequestException('Bài học này không phải loại ASSIGNMENT.');
    }

    this.policy.assertCourseOwner(user, lesson.module.course.ownerId);

    const dueDate = input.dueDate ? new Date(input.dueDate) : null;
    const assignment = await this.database.client.assignment.upsert({
      where: { lessonId },
      update: {
        description: input.description,
        dueDate,
        maxScore: input.maxScore,
        passScore: input.passScore,
      },
      create: {
        lessonId,
        description: input.description,
        dueDate,
        maxScore: input.maxScore,
        passScore: input.passScore,
      },
    });

    return { assignmentId: assignment.id };
  }

  /**
   * Xem chi tiết bài tập & lượt nộp bài
   */
  async getAssignmentView(lessonId: string, user: AuthUser) {
    const lesson = await this.database.client.lesson.findUnique({
      where: { id: lessonId },
      include: {
        assignment: true,
        module: { include: { course: true } },
      },
    });
    if (!lesson) throw new NotFoundException('Không tìm thấy bài học.');
    if (lesson.type !== 'ASSIGNMENT') {
      throw new BadRequestException('Bài học này không phải loại ASSIGNMENT.');
    }
    if (!lesson.assignment) {
      throw new NotFoundException('Bài tập chưa được cấu hình.');
    }

    const course = lesson.module.course;
    const isOwner = user.role === 'ADMIN' || (user.role === 'INSTRUCTOR' && course.ownerId === user.id);

    if (isOwner) {
      const submissions = await this.database.client.assignmentSubmission.findMany({
        where: { assignmentId: lesson.assignment.id },
        include: { user: { select: { id: true, email: true } }, mediaAsset: true },
        orderBy: { submittedAt: 'desc' },
      });

      return {
        id: lesson.assignment.id,
        lessonId: lesson.id,
        description: lesson.assignment.description,
        dueDate: lesson.assignment.dueDate?.toISOString() ?? null,
        maxScore: lesson.assignment.maxScore,
        passScore: lesson.assignment.passScore,
        submissions: submissions.map((s) => ({
          id: s.id,
          assignmentId: s.assignmentId,
          userId: s.userId,
          userEmail: s.user.email,
          revision: s.revision,
          mediaAssetId: s.mediaAssetId,
          comment: s.comment,
          submittedAt: s.submittedAt.toISOString(),
          score: s.score,
          feedback: s.feedback,
          gradedAt: s.gradedAt?.toISOString() ?? null,
          graderId: s.graderId,
        })),
      };
    }

    // Học viên phải có active enrollment
    const enrollment = await this.database.client.enrollment.findUnique({
      where: { userId_courseId: { userId: user.id, courseId: course.id } },
    });
    if (!enrollment || enrollment.status !== 'ACTIVE') {
      throw new ForbiddenException('Bạn chưa đăng ký khóa học này.');
    }

    const mySubmissions = await this.database.client.assignmentSubmission.findMany({
      where: { assignmentId: lesson.assignment.id, userId: user.id },
      orderBy: { revision: 'desc' },
    });

    return {
      id: lesson.assignment.id,
      lessonId: lesson.id,
      description: lesson.assignment.description,
      dueDate: lesson.assignment.dueDate?.toISOString() ?? null,
      maxScore: lesson.assignment.maxScore,
      passScore: lesson.assignment.passScore,
      hasSubmission: mySubmissions.length > 0,
      submissions: mySubmissions.map((s) => ({
        id: s.id,
        assignmentId: s.assignmentId,
        userId: s.userId,
        revision: s.revision,
        mediaAssetId: s.mediaAssetId,
        comment: s.comment,
        submittedAt: s.submittedAt.toISOString(),
        score: s.score,
        feedback: s.feedback,
        gradedAt: s.gradedAt?.toISOString() ?? null,
        graderId: s.graderId,
      })),
    };
  }

  /**
   * Học viên nộp bài tập (hỗ trợ nhiều revision trước hạn)
   */
  async submitAssignment(
    lessonId: string,
    user: AuthUser,
    input: SubmitAssignmentInput,
  ) {
    const lesson = await this.database.client.lesson.findUnique({
      where: { id: lessonId },
      include: {
        assignment: true,
        module: { include: { course: true } },
      },
    });
    if (!lesson) throw new NotFoundException('Không tìm thấy bài học.');
    if (lesson.type !== 'ASSIGNMENT' || !lesson.assignment) {
      throw new BadRequestException('Bài học này chưa có cấu hình bài tập.');
    }

    const course = lesson.module.course;
    const enrollment = await this.database.client.enrollment.findUnique({
      where: { userId_courseId: { userId: user.id, courseId: course.id } },
    });
    if (!enrollment || enrollment.status !== 'ACTIVE') {
      throw new ForbiddenException('Bạn chưa đăng ký khóa học này.');
    }

    // Kiểm tra hạn nộp
    if (lesson.assignment.dueDate && new Date() > lesson.assignment.dueDate) {
      throw new BadRequestException('Đã quá thời hạn nộp bài tập.');
    }

    // Kiểm tra mediaAssetId nếu có
    if (input.mediaAssetId) {
      const asset = await this.database.client.mediaAsset.findUnique({
        where: { id: input.mediaAssetId },
      });
      if (!asset) {
        throw new NotFoundException('Không tìm thấy tệp đính kèm.');
      }
    }

    return await this.database.client.$transaction(async (tx) => {
      const lastSubmission = await tx.assignmentSubmission.findFirst({
        where: { assignmentId: lesson.assignment!.id, userId: user.id },
        orderBy: { revision: 'desc' },
      });

      const nextRevision = (lastSubmission?.revision ?? 0) + 1;

      const submission = await tx.assignmentSubmission.create({
        data: {
          assignmentId: lesson.assignment!.id,
          userId: user.id,
          revision: nextRevision,
          mediaAssetId: input.mediaAssetId ?? null,
          comment: input.comment,
        },
      });

      // Tạo OutboxEvent
      await tx.outboxEvent.create({
        data: {
          type: 'ASSIGNMENT_SUBMITTED',
          aggregateId: submission.id,
          payload: {
            assignmentId: lesson.assignment!.id,
            lessonId,
            userId: user.id,
            revision: nextRevision,
          },
        },
      });

      // Tạo thông báo in-app cho giảng viên
      const createdNotif = await tx.notification.create({
        data: {
          userId: course.ownerId,
          title: 'Học viên nộp bài tập mới',
          content: `Học viên ${user.email} đã nộp bài tập "${lesson.title}" (phiên bản ${nextRevision}).`,
          type: 'ASSIGNMENT_SUBMISSION',
          link: `/courses/${course.id}`,
        },
      });
      void this.realtime?.emitToUser(course.ownerId, 'NOTIFICATION_NEW', {
        id: createdNotif.id,
        title: createdNotif.title,
        content: createdNotif.content,
        type: createdNotif.type,
      });

      return {
        id: submission.id,
        assignmentId: submission.assignmentId,
        userId: submission.userId,
        revision: submission.revision,
        mediaAssetId: submission.mediaAssetId,
        comment: submission.comment,
        submittedAt: submission.submittedAt.toISOString(),
        score: submission.score,
        feedback: submission.feedback,
        gradedAt: submission.gradedAt?.toISOString() ?? null,
        graderId: submission.graderId,
      };
    });
  }

  /**
   * Giảng viên chấm điểm bài nộp & phản hồi
   */
  async gradeSubmission(
    submissionId: string,
    user: AuthUser,
    input: GradeSubmissionInput,
  ) {
    const submission = await this.database.client.assignmentSubmission.findUnique({
      where: { id: submissionId },
      include: {
        assignment: {
          include: {
            lesson: {
              include: {
                module: { include: { course: true } },
              },
            },
          },
        },
      },
    });

    if (!submission) throw new NotFoundException('Không tìm thấy bài nộp.');
    const course = submission.assignment.lesson.module.course;
    this.policy.assertCourseOwner(user, course.ownerId);

    if (input.score > submission.assignment.maxScore) {
      throw new BadRequestException(
        `Điểm chấm (${input.score}) không được vượt quá điểm tối đa (${submission.assignment.maxScore}).`,
      );
    }

    const passed = input.score >= submission.assignment.passScore;

    return await this.database.client.$transaction(async (tx) => {
      const updated = await tx.assignmentSubmission.update({
        where: { id: submissionId },
        data: {
          score: input.score,
          feedback: input.feedback,
          gradedAt: new Date(),
          graderId: user.id,
        },
      });

      // Cập nhật tiến độ học nếu đạt
      const enrollment = await tx.enrollment.findUnique({
        where: { userId_courseId: { userId: submission.userId, courseId: course.id } },
      });

      if (enrollment && passed) {
        await tx.lessonProgress.upsert({
          where: {
            enrollmentId_lessonId: {
              enrollmentId: enrollment.id,
              lessonId: submission.assignment.lessonId,
            },
          },
          update: {
            completedAt: new Date(),
          },
          create: {
            enrollmentId: enrollment.id,
            lessonId: submission.assignment.lessonId,
            completedAt: new Date(),
          },
        });
      }

      // OutboxEvent
      await tx.outboxEvent.create({
        data: {
          type: 'ASSIGNMENT_GRADED',
          aggregateId: submission.id,
          payload: {
            submissionId,
            assignmentId: submission.assignmentId,
            userId: submission.userId,
            score: input.score,
            passed,
          },
        },
      });

      // Thông báo in-app cho học viên
      const gradedNotif = await tx.notification.create({
        data: {
          userId: submission.userId,
          title: 'Bài tập của bạn đã được chấm điểm',
          content: `Bài tập "${submission.assignment.lesson.title}" đã được chấm: ${input.score}/${submission.assignment.maxScore} điểm. Đánh giá: ${passed ? 'ĐẠT' : 'CHƯA ĐẠT'}.`,
          type: 'ASSIGNMENT_GRADED',
          link: `/courses/${course.id}`,
        },
      });
      void this.realtime?.emitToUser(submission.userId, 'NOTIFICATION_NEW', {
        id: gradedNotif.id,
        title: gradedNotif.title,
        content: gradedNotif.content,
        type: gradedNotif.type,
      });

      return {
        id: updated.id,
        assignmentId: updated.assignmentId,
        userId: updated.userId,
        revision: updated.revision,
        mediaAssetId: updated.mediaAssetId,
        comment: updated.comment,
        score: updated.score,
        feedback: updated.feedback,
        gradedAt: updated.gradedAt?.toISOString() ?? null,
        graderId: updated.graderId,
        passed,
      };
    });
  }
}

