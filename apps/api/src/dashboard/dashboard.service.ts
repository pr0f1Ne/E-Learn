import { Inject, Injectable } from '@nestjs/common';
import type {
  AuthUser,
  InstructorDashboardResponse,
  StudentDashboardResponse,
} from '@learnflow/contracts';
import { DatabaseService } from '../database/database.service.js';

@Injectable()
export class DashboardService {
  constructor(@Inject(DatabaseService) private readonly database: DatabaseService) {}

  /**
   * Thống kê Dashboard học viên từ dữ liệu thật
   */
  async getStudentDashboard(user: AuthUser): Promise<StudentDashboardResponse> {
    const enrollments = await this.database.client.enrollment.findMany({
      where: { userId: user.id, status: 'ACTIVE' },
      include: {
        course: true,
        progress: true,
      },
      orderBy: { createdAt: 'desc' },
    });

    const enrolledCoursesCount = enrollments.length;

    // Tổng số bài học đã hoàn thành
    const completedLessonsCount = await this.database.client.lessonProgress.count({
      where: {
        enrollment: { userId: user.id },
        completedAt: { not: null },
      },
    });

    // Thống kê Quiz
    const quizzesTakenCount = await this.database.client.quizAttempt.count({
      where: { userId: user.id },
    });
    const quizzesPassedCount = await this.database.client.quizAttempt.count({
      where: { userId: user.id, passed: true },
    });

    // Thống kê Assignment
    const assignmentsSubmittedCount = await this.database.client.assignmentSubmission.count({
      where: { userId: user.id },
    });
    const assignmentsGradedCount = await this.database.client.assignmentSubmission.count({
      where: { userId: user.id, score: { not: null } },
    });

    // Danh sách khóa học gần đây kèm phần trăm hoàn thành
    const recentEnrollments = enrollments.slice(0, 5).map((e) => {
      const requiredIds = Array.isArray(e.requiredLessonIds)
        ? (e.requiredLessonIds as string[])
        : [];
      const totalRequired = requiredIds.length;
      const completedCount = e.progress.filter(
        (p) => p.completedAt !== null && requiredIds.includes(p.lessonId),
      ).length;
      const percent = totalRequired > 0 ? Math.round((completedCount / totalRequired) * 100) : 0;

      return {
        id: e.id,
        courseId: e.courseId,
        courseTitle: e.course.title,
        courseSlug: e.course.slug,
        percent,
      };
    });

    return {
      asOf: new Date().toISOString(),
      enrolledCoursesCount,
      completedLessonsCount,
      quizzesTakenCount,
      quizzesPassedCount,
      assignmentsSubmittedCount,
      assignmentsGradedCount,
      recentEnrollments,
    };
  }

  /**
   * Thống kê Dashboard giảng viên từ dữ liệu thật
   */
  async getInstructorDashboard(user: AuthUser): Promise<InstructorDashboardResponse> {
    const courses = await this.database.client.course.findMany({
      ...(user.role === 'ADMIN' ? {} : { where: { ownerId: user.id } }),
      include: {
        enrollments: { where: { status: 'ACTIVE' } },
      },
    });

    const coursesCount = courses.length;
    const publishedCoursesCount = courses.filter((c) => c.status === 'PUBLISHED').length;
    const totalStudentsEnrolled = courses.reduce((acc, c) => acc + c.enrollments.length, 0);

    const courseIds = courses.map((c) => c.id);

    // Lấy bài nộp bài tập thuộc các khóa của giảng viên
    const allSubmissions = await this.database.client.assignmentSubmission.findMany({
      where: {
        assignment: {
          lesson: {
            module: {
              courseId: { in: courseIds },
            },
          },
        },
      },
      include: {
        user: { select: { email: true } },
        assignment: {
          include: {
            lesson: {
              include: {
                module: {
                  include: { course: true },
                },
              },
            },
          },
        },
      },
      orderBy: { submittedAt: 'desc' },
    });

    const pendingSubmissions = allSubmissions.filter((s) => s.score === null);
    const gradedSubmissionsCount = allSubmissions.filter((s) => s.score !== null).length;

    const recentSubmissions = pendingSubmissions.slice(0, 5).map((s) => ({
      id: s.id,
      assignmentId: s.assignmentId,
      lessonTitle: s.assignment.lesson.title,
      courseTitle: s.assignment.lesson.module.course.title,
      studentEmail: s.user.email,
      revision: s.revision,
      submittedAt: s.submittedAt.toISOString(),
    }));

    return {
      asOf: new Date().toISOString(),
      coursesCount,
      publishedCoursesCount,
      totalStudentsEnrolled,
      pendingSubmissionsCount: pendingSubmissions.length,
      gradedSubmissionsCount,
      recentSubmissions,
    };
  }
}

