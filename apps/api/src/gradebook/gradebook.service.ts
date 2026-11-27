import { ForbiddenException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import type {
  AttendanceStatus,
  AuthUser,
  CourseGradeItem,
  InstructorCourseGradebookResponse,
  InstructorCourseGradebookRow,
  StudentTranscriptResponse,
} from '@learnflow/contracts';
import { computeRollCallScore10 } from '../course-workspace/attendance-rules.js';
import { DatabaseService } from '../database/database.service.js';
import {
  computeCumulativeStats,
  computeWeightedCourseScore,
  round1,
} from './grade-conversion.js';

@Injectable()
export class GradebookService {
  constructor(@Inject(DatabaseService) private readonly database: DatabaseService) {}

  async getStudentTranscript(user: AuthUser): Promise<StudentTranscriptResponse> {
    if (user.role !== 'STUDENT') {
      throw new ForbiddenException('Chỉ sinh viên mới có bảng điểm cá nhân.');
    }

    const student = await this.database.client.user.findUnique({
      where: { id: user.id },
    });
    if (!student) {
      throw new NotFoundException('Không tìm thấy hồ sơ sinh viên.');
    }

    const enrollments = await this.database.client.enrollment.findMany({
      where: { userId: user.id, status: 'ACTIVE' },
      include: {
        course: {
          include: {
            semester: true,
            attendanceSessions: {
              include: {
                records: { where: { studentId: user.id } },
              },
            },
            modules: {
              include: {
                lessons: {
                  include: {
                    quiz: {
                      include: {
                        attempts: {
                          where: { userId: user.id, status: 'SUBMITTED' },
                        },
                      },
                    },
                    assignment: {
                      include: {
                        submissions: {
                          where: { userId: user.id },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
        },
        progress: true,
      },
      orderBy: { createdAt: 'desc' },
    });

    const courses: CourseGradeItem[] = enrollments.map((enrollment) => {
      const course = enrollment.course;
      const lessons = course.modules.flatMap((m) => m.lessons);
      const requiredIds = Array.isArray(enrollment.requiredLessonIds)
        ? (enrollment.requiredLessonIds as string[])
        : lessons.filter((l) => l.required).map((l) => l.id);

      const completedSet = new Set(
        enrollment.progress.filter((p) => p.completedAt !== null).map((p) => p.lessonId),
      );
      const completedRequired = requiredIds.filter((id) => completedSet.has(id)).length;
      const rollCallSessions = Array.isArray(course.attendanceSessions)
        ? course.attendanceSessions
        : [];
      const attendanceScore10 =
        rollCallSessions.length > 0
          ? computeRollCallScore10(
              rollCallSessions.map(
                (sess) => (sess.records[0]?.status ?? 'PRESENT') as AttendanceStatus,
              ),
            )
          : requiredIds.length > 0
            ? round1((completedRequired / requiredIds.length) * 10)
            : 10.0;

      // Assignment average (converted to 10-point scale)
      const assignments = lessons
        .map((l) => l.assignment)
        .filter((a): a is NonNullable<typeof a> => a !== null);

      let assignmentScore10 = attendanceScore10;
      if (assignments.length > 0) {
        const scores10 = assignments.map((asg) => {
          const gradedScores = asg.submissions
            .map((s) => s.score)
            .filter((sc): sc is number => sc !== null);
          if (gradedScores.length === 0) return 0;
          const bestRaw = Math.max(...gradedScores);
          const maxScore = asg.maxScore > 0 ? asg.maxScore : 100;
          return (bestRaw / maxScore) * 10;
        });
        assignmentScore10 = round1(
          scores10.reduce((sum, val) => sum + val, 0) / assignments.length,
        );
      }

      // Quiz average (converted to 10-point scale)
      const quizzes = lessons
        .map((l) => l.quiz)
        .filter((q): q is NonNullable<typeof q> => q !== null);

      let quizScore10 = attendanceScore10;
      if (quizzes.length > 0) {
        const qScores10 = quizzes.map((qz) => {
          const submittedScores = qz.attempts
            .map((att) => att.score)
            .filter((sc): sc is number => sc !== null);
          if (submittedScores.length === 0) return 0;
          const bestPct = Math.max(...submittedScores);
          return (bestPct / 100) * 10;
        });
        quizScore10 = round1(qScores10.reduce((sum, val) => sum + val, 0) / quizzes.length);
      }

      const calculated = computeWeightedCourseScore(
        attendanceScore10,
        assignmentScore10,
        quizScore10,
      );

      return {
        courseId: course.id,
        courseCode: course.courseCode,
        courseTitle: course.title,
        credits: course.credits,
        semesterCode: course.semester?.code ?? null,
        semesterName: course.semester?.name ?? null,
        ...calculated,
      };
    });

    const summary = computeCumulativeStats(courses);

    return {
      studentId: student.id,
      studentEmail: student.email,
      studentCode: student.studentCode,
      fullName: student.fullName,
      cohort: student.cohort,
      department: student.department,
      ...summary,
      courses,
    };
  }

  async getCourseGradebook(
    user: AuthUser,
    courseId: string,
  ): Promise<InstructorCourseGradebookResponse> {
    const course = await this.database.client.course.findUnique({
      where: { id: courseId },
      include: {
        semester: true,
        attendanceSessions: {
          include: { records: true },
        },
        modules: {
          include: {
            lessons: {
              include: {
                quiz: {
                  include: {
                    attempts: {
                      where: { status: 'SUBMITTED' },
                    },
                  },
                },
                assignment: {
                  include: {
                    submissions: true,
                  },
                },
              },
            },
          },
        },
        enrollments: {
          where: { status: 'ACTIVE' },
          include: {
            user: true,
            progress: true,
          },
          orderBy: { createdAt: 'asc' },
        },
      },
    });

    if (!course) {
      throw new NotFoundException('Không tìm thấy lớp học phần.');
    }

    if (user.role !== 'ADMIN' && (user.role !== 'INSTRUCTOR' || course.ownerId !== user.id)) {
      throw new ForbiddenException('Bạn không có quyền xem sổ điểm của lớp học phần này.');
    }

    const lessons = course.modules.flatMap((m) => m.lessons);
    const assignments = lessons
      .map((l) => l.assignment)
      .filter((a): a is NonNullable<typeof a> => a !== null);
    const quizzes = lessons
      .map((l) => l.quiz)
      .filter((q): q is NonNullable<typeof q> => q !== null);

    const rows: InstructorCourseGradebookRow[] = course.enrollments.map((enr) => {
      const requiredIds = Array.isArray(enr.requiredLessonIds)
        ? (enr.requiredLessonIds as string[])
        : lessons.filter((l) => l.required).map((l) => l.id);

      const completedSet = new Set(
        enr.progress.filter((p) => p.completedAt !== null).map((p) => p.lessonId),
      );
      const completedRequired = requiredIds.filter((id) => completedSet.has(id)).length;
      const rollCallSessions = Array.isArray(course.attendanceSessions)
        ? course.attendanceSessions
        : [];
      const attendanceScore10 =
        rollCallSessions.length > 0
          ? computeRollCallScore10(
              rollCallSessions.map((sess) => {
                const rec = sess.records.find((r) => r.studentId === enr.userId);
                return (rec?.status ?? 'PRESENT') as AttendanceStatus;
              }),
            )
          : round1(
              (requiredIds.length > 0
                ? Math.round((completedRequired / requiredIds.length) * 100)
                : 100) / 10,
            );
      const attendancePercent = Math.round(attendanceScore10 * 10);

      let assignmentScore10 = attendanceScore10;
      if (assignments.length > 0) {
        const s10 = assignments.map((asg) => {
          const userSubs = asg.submissions.filter(
            (sub) => sub.userId === enr.userId && sub.score !== null,
          );
          if (userSubs.length === 0) return 0;
          const best = Math.max(...userSubs.map((sub) => sub.score ?? 0));
          const maxScore = asg.maxScore > 0 ? asg.maxScore : 100;
          return (best / maxScore) * 10;
        });
        assignmentScore10 = round1(s10.reduce((a, b) => a + b, 0) / assignments.length);
      }

      let quizScore10 = attendanceScore10;
      if (quizzes.length > 0) {
        const q10 = quizzes.map((qz) => {
          const userAtts = qz.attempts.filter(
            (att) => att.userId === enr.userId && att.score !== null,
          );
          if (userAtts.length === 0) return 0;
          const best = Math.max(...userAtts.map((att) => att.score ?? 0));
          return (best / 100) * 10;
        });
        quizScore10 = round1(q10.reduce((a, b) => a + b, 0) / quizzes.length);
      }

      const calculated = computeWeightedCourseScore(
        attendanceScore10,
        assignmentScore10,
        quizScore10,
      );

      return {
        enrollmentId: enr.id,
        studentId: enr.user.id,
        studentCode: enr.user.studentCode,
        fullName: enr.user.fullName,
        email: enr.user.email,
        cohort: enr.user.cohort,
        attendancePercent,
        ...calculated,
      };
    });

    const passedCount = rows.filter((r) => r.passed).length;

    return {
      courseId: course.id,
      courseCode: course.courseCode,
      courseTitle: course.title,
      credits: course.credits,
      semesterName: course.semester?.name ?? null,
      studentsCount: rows.length,
      passedCount,
      rows,
    };
  }
}

