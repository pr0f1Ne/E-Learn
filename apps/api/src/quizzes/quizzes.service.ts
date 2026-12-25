import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import type {
  ConfigureQuizInput,
  InstructorQuizEditorView,
  QuizAttemptsOverviewResponse,
  QuizAttemptView,
  QuizResultView,
  QuizStudentAttemptSummary,
  ReportProctorEventInput,
  ReportProctorEventResponse,
  ResetQuizAttemptsResponse,
  StudentQuizView,
  AuthUser,
} from '@learnflow/contracts';
import { DatabaseService } from '../database/database.service.js';
import { PolicyService } from '../auth/policy.service.js';
import { RealtimeService } from '../notifications/realtime.service.js';
import {
  describeProctorViolation,
  seededShuffle,
  shouldAutoSubmitOnViolation,
} from './anti-cheat.js';

@Injectable()
export class QuizzesService {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(PolicyService) private readonly policy: PolicyService,
    @Optional() @Inject(RealtimeService) private readonly realtime?: RealtimeService,
  ) {}

  /**
   * Giảng viên cấu hình câu hỏi & đáp án cho bài học QUIZ
   */
  async configureQuiz(
    lessonId: string,
    user: AuthUser,
    input: ConfigureQuizInput,
  ): Promise<{ quizId: string }> {
    const lesson = await this.database.client.lesson.findUnique({
      where: { id: lessonId },
      include: { module: { include: { course: true } } },
    });
    if (!lesson) throw new NotFoundException('Không tìm thấy bài học.');
    if (lesson.type !== 'QUIZ') {
      throw new BadRequestException('Bài học này không phải loại QUIZ.');
    }

    // Kiểm tra quyền sở hữu khóa học
    this.policy.assertCourseOwner(user, lesson.module.course.ownerId);

    // Kiểm tra tính hợp lệ: mỗi câu hỏi phải có ít nhất 1 đáp án đúng
    for (const q of input.questions) {
      const hasCorrect = q.options.some((o) => o.isCorrect);
      if (!hasCorrect) {
        throw new BadRequestException(`Câu hỏi "${q.prompt}" phải có ít nhất một đáp án đúng.`);
      }
    }

    return await this.database.client.$transaction(async (tx) => {
      // Tìm hoặc tạo quiz
      let quiz = await tx.quiz.findUnique({ where: { lessonId } });
      if (quiz) {
        quiz = await tx.quiz.update({
          where: { id: quiz.id },
          data: {
            durationMinutes: input.durationMinutes,
            maxAttempts: input.maxAttempts,
            passScore: input.passScore,
            shuffleQuestions: input.shuffleQuestions ?? true,
            shuffleOptions: input.shuffleOptions ?? true,
            requireFullscreen: input.requireFullscreen ?? true,
            maxViolations: input.maxViolations ?? 3,
          },
        });
        await tx.quizQuestion.deleteMany({ where: { quizId: quiz.id } });
      } else {
        quiz = await tx.quiz.create({
          data: {
            lessonId,
            durationMinutes: input.durationMinutes,
            maxAttempts: input.maxAttempts,
            passScore: input.passScore,
            shuffleQuestions: input.shuffleQuestions ?? true,
            shuffleOptions: input.shuffleOptions ?? true,
            requireFullscreen: input.requireFullscreen ?? true,
            maxViolations: input.maxViolations ?? 3,
          },
        });
      }

      for (const q of input.questions) {
        const question = await tx.quizQuestion.create({
          data: {
            quizId: quiz.id,
            prompt: q.prompt,
            position: q.position,
            points: q.points,
          },
        });

        for (const opt of q.options) {
          await tx.quizOption.create({
            data: {
              questionId: question.id,
              content: opt.content,
              isCorrect: opt.isCorrect,
              position: opt.position,
            },
          });
        }
      }

      return { quizId: quiz.id };
    });
  }

  /**
   * Giảng viên / Admin: Lấy toàn bộ cấu hình câu hỏi & đáp án đúng để chỉnh sửa trong QuizEditor
   */
  async getInstructorQuizEditorView(
    lessonId: string,
    user: AuthUser,
  ): Promise<InstructorQuizEditorView | null> {
    const lesson = await this.database.client.lesson.findUnique({
      where: { id: lessonId },
      include: {
        module: { include: { course: true } },
        quiz: {
          include: {
            questions: {
              orderBy: { position: 'asc' },
              include: { options: { orderBy: { position: 'asc' } } },
            },
          },
        },
      },
    });
    if (!lesson) throw new NotFoundException('Không tìm thấy bài học.');
    if (lesson.type !== 'QUIZ') {
      throw new BadRequestException('Bài học này không phải loại QUIZ.');
    }
    this.policy.assertCourseOwner(user, lesson.module.course.ownerId);

    if (!lesson.quiz) return null;
    return {
      quizId: lesson.quiz.id,
      lessonId: lesson.id,
      durationMinutes: lesson.quiz.durationMinutes,
      maxAttempts: lesson.quiz.maxAttempts,
      passScore: lesson.quiz.passScore,
      shuffleQuestions: lesson.quiz.shuffleQuestions ?? true,
      shuffleOptions: lesson.quiz.shuffleOptions ?? true,
      requireFullscreen: lesson.quiz.requireFullscreen ?? true,
      maxViolations: lesson.quiz.maxViolations ?? 3,
      questions: lesson.quiz.questions.map((q) => ({
        prompt: q.prompt,
        points: q.points,
        options: q.options.map((o) => ({
          content: o.content,
          isCorrect: o.isCorrect,
        })),
      })),
    };
  }

  /**
   * Lấy thông tin bài Quiz cho Học viên (Projection an toàn không có isCorrect)
   */
  async getStudentQuizView(lessonId: string, user: AuthUser): Promise<StudentQuizView> {
    const lesson = await this.database.client.lesson.findUnique({
      where: { id: lessonId },
      include: {
        module: { include: { course: true } },
        quiz: {
          include: {
            questions: {
              include: { options: true },
              orderBy: { position: 'asc' },
            },
          },
        },
      },
    });

    if (!lesson) throw new NotFoundException('Không tìm thấy bài học.');
    if (!lesson.quiz) {
      throw new NotFoundException('Bài học này chưa được cấu hình nội dung Quiz.');
    }

    // Đảm bảo học viên đã Active Enrollment nếu là STUDENT
    if (user.role === 'STUDENT') {
      const enrollment = await this.database.client.enrollment.findFirst({
        where: { userId: user.id, courseId: lesson.module.courseId, status: 'ACTIVE' },
      });
      if (!enrollment) {
        throw new ForbiddenException('Bạn cần đăng ký khóa học để tham gia bài thi này.');
      }
    }

    const attemptsCount = await this.database.client.quizAttempt.count({
      where: {
        quizId: lesson.quiz.id,
        userId: user.id,
      },
    });

    return {
      id: lesson.quiz.id,
      lessonId: lesson.id,
      durationMinutes: lesson.quiz.durationMinutes,
      maxAttempts: lesson.quiz.maxAttempts,
      passScore: lesson.quiz.passScore,
      questionsCount: lesson.quiz.questions.length,
      attemptsUsed: attemptsCount,
      canAttempt: attemptsCount < lesson.quiz.maxAttempts,
      shuffleQuestions: lesson.quiz.shuffleQuestions ?? true,
      shuffleOptions: lesson.quiz.shuffleOptions ?? true,
      requireFullscreen: lesson.quiz.requireFullscreen ?? true,
      maxViolations: lesson.quiz.maxViolations ?? 3,
    };
  }

  /**
   * Bắt đầu một lượt làm bài (Attempt) mới hoặc lấy lượt đang IN_PROGRESS
   */
  async startAttempt(lessonId: string, user: AuthUser): Promise<QuizAttemptView> {
    const lesson = await this.database.client.lesson.findUnique({
      where: { id: lessonId },
      include: {
        module: { include: { course: true } },
        quiz: {
          include: {
            questions: {
              include: {
                options: {
                  orderBy: { position: 'asc' },
                },
              },
              orderBy: { position: 'asc' },
            },
          },
        },
      },
    });

    if (!lesson || !lesson.quiz) {
      throw new NotFoundException('Không tìm thấy thông tin Quiz.');
    }

    if (user.role === 'STUDENT') {
      const enrollment = await this.database.client.enrollment.findFirst({
        where: { userId: user.id, courseId: lesson.module.courseId, status: 'ACTIVE' },
      });
      if (!enrollment) {
        throw new ForbiddenException('Bạn cần đăng ký khóa học để làm bài thi.');
      }
    }

    return await this.database.client.$transaction(async (tx) => {
      // 1. Kiểm tra xem có attempt nào đang IN_PROGRESS hay không
      const existingActive = await tx.quizAttempt.findFirst({
        where: {
          quizId: lesson.quiz!.id,
          userId: user.id,
          status: 'IN_PROGRESS',
        },
        include: {
          answers: true,
        },
      });

      if (existingActive) {
        const now = new Date();
        if (now > existingActive.deadlineAt) {
          await tx.quizAttempt.update({
            where: { id: existingActive.id },
            data: { status: 'EXPIRED' },
          });
        } else {
          const answersMap: Record<string, string> = {};
          for (const a of existingActive.answers) {
            answersMap[a.questionId] = a.optionId;
          }
          return this.mapAttemptView(existingActive, lesson.quiz!, answersMap);
        }
      }

      // 2. Kiểm tra số lần đã thử
      const previousAttemptsCount = await tx.quizAttempt.count({
        where: {
          quizId: lesson.quiz!.id,
          userId: user.id,
        },
      });

      if (previousAttemptsCount >= lesson.quiz!.maxAttempts) {
        throw new ForbiddenException(
          `Bạn đã dùng hết số lần làm bài tối đa (${lesson.quiz!.maxAttempts} lần).`,
        );
      }

      // 3. Tạo attempt mới
      const startedAt = new Date();
      const deadlineAt = new Date(startedAt.getTime() + lesson.quiz!.durationMinutes * 60 * 1000);

      const newAttempt = await tx.quizAttempt.create({
        data: {
          quizId: lesson.quiz!.id,
          userId: user.id,
          attemptNo: previousAttemptsCount + 1,
          status: 'IN_PROGRESS',
          startedAt,
          deadlineAt,
        },
        include: {
          answers: true,
        },
      });

      return this.mapAttemptView(newAttempt, lesson.quiz!, {});
    }, { maxWait: 15_000, timeout: 15_000 });
  }

  /**
   * Lưu đáp án tự động (Autosave) theo từng câu hỏi
   */
  async saveAnswer(
    attemptId: string,
    questionId: string,
    optionId: string,
    userId: string,
  ): Promise<{ savedAt: string }> {
    const attempt = await this.database.client.quizAttempt.findUnique({
      where: { id: attemptId },
    });
    if (!attempt) throw new NotFoundException('Không tìm thấy lượt làm bài.');
    if (attempt.userId !== userId) {
      throw new ForbiddenException('Bạn không sở hữu lượt làm bài này.');
    }
    if (attempt.status !== 'IN_PROGRESS') {
      throw new ConflictException('Lượt làm bài đã kết thúc hoặc đã nộp.');
    }

    const now = new Date();
    if (now > attempt.deadlineAt) {
      await this.database.client.quizAttempt.update({
        where: { id: attempt.id },
        data: { status: 'EXPIRED' },
      });
      throw new ConflictException('Đã quá thời gian quy định làm bài.');
    }

    // Đảm bảo option thuộc question này
    const option = await this.database.client.quizOption.findFirst({
      where: { id: optionId, questionId },
    });
    if (!option) {
      throw new BadRequestException('Lựa chọn không thuộc câu hỏi này.');
    }

    const saved = await this.database.client.quizAttemptAnswer.upsert({
      where: {
        attemptId_questionId: {
          attemptId,
          questionId,
        },
      },
      create: {
        attemptId,
        questionId,
        optionId,
        savedAt: now,
      },
      update: {
        optionId,
        savedAt: now,
      },
    });

    return { savedAt: saved.savedAt.toISOString() };
  }

  /**
   * Nộp bài & Chấm điểm hoàn toàn ở Server (Server-side Grading)
   */
  async submitQuiz(attemptId: string, userId: string): Promise<QuizResultView> {
    return await this.database.client.$transaction(async (tx) => {
      const attempt = await tx.quizAttempt.findUnique({
        where: { id: attemptId },
        include: {
          quiz: {
            include: {
              lesson: { include: { module: true } },
              questions: {
                include: { options: true },
              },
            },
          },
          answers: true,
        },
      });

      if (!attempt) throw new NotFoundException('Không tìm thấy lượt làm bài.');
      if (attempt.userId !== userId) {
        throw new ForbiddenException('Bạn không sở hữu lượt làm bài này.');
      }

      // Idempotency: nếu đã nộp trước đó, trả lại kết quả cũ
      if (attempt.status === 'SUBMITTED' || attempt.status === 'EXPIRED') {
        return {
          attemptId: attempt.id,
          quizId: attempt.quizId,
          attemptNo: attempt.attemptNo,
          status: attempt.status,
          score: attempt.score ?? 0,
          passScore: attempt.quiz.passScore,
          passed: attempt.passed,
          violationCount: attempt.violationCount ?? 0,
          autoSubmittedByAntiCheat: attempt.autoSubmittedByAntiCheat ?? false,
          submittedAt: (attempt.submittedAt ?? attempt.updatedAt).toISOString(),
        };
      }

      const now = new Date();
      const isLate = now > attempt.deadlineAt;
      const finalStatus = isLate ? 'EXPIRED' : 'SUBMITTED';

      // Tính điểm
      let totalEarned = 0;
      let totalPossible = 0;

      const answerMap = new Map(attempt.answers.map((a: { questionId: string; optionId: string }) => [a.questionId, a.optionId]));

      for (const q of attempt.quiz.questions) {
        totalPossible += q.points;
        const selectedOptionId = answerMap.get(q.id);
        if (selectedOptionId) {
          const selectedOption = q.options.find((o: { id: string; isCorrect: boolean }) => o.id === selectedOptionId);
          if (selectedOption && selectedOption.isCorrect) {
            totalEarned += q.points;
          }
        }
      }

      const finalScorePercent =
        totalPossible > 0 ? Math.round((totalEarned / totalPossible) * 100) : 0;
      const passed = finalScorePercent >= attempt.quiz.passScore;

      const updated = await tx.quizAttempt.update({
        where: { id: attempt.id },
        data: {
          status: finalStatus,
          score: finalScorePercent,
          passed,
          submittedAt: now,
        },
      });

      // Nếu bài thi ĐẠT và thuộc về Lesson bắt buộc -> Cập nhật tiến độ hoàn thành lesson
      if (passed) {
        const enrollment = await tx.enrollment.findUnique({
          where: {
            userId_courseId: {
              userId,
              courseId: attempt.quiz.lesson.module.courseId,
            },
          },
        });

        if (enrollment) {
          await tx.lessonProgress.upsert({
            where: {
              enrollmentId_lessonId: {
                enrollmentId: enrollment.id,
                lessonId: attempt.quiz.lessonId,
              },
            },
            create: {
              enrollmentId: enrollment.id,
              lessonId: attempt.quiz.lessonId,
              completedAt: now,
              resumePosition: 100,
            },
            update: {
              completedAt: now,
              resumePosition: 100,
            },
          });
        }
      }

      // Tạo sự kiện Outbox
      await tx.outboxEvent.create({
        data: {
          type: 'QUIZ_ATTEMPT_SUBMITTED',
          aggregateId: attempt.id,
          payload: {
            userId,
            quizId: attempt.quizId,
            score: finalScorePercent,
            passed,
            status: finalStatus,
          },
        },
      });

      return {
        attemptId: updated.id,
        quizId: updated.quizId,
        attemptNo: updated.attemptNo,
        status: finalStatus,
        score: finalScorePercent,
        passScore: attempt.quiz.passScore,
        passed,
        violationCount: attempt.violationCount ?? 0,
        autoSubmittedByAntiCheat: attempt.autoSubmittedByAntiCheat ?? false,
        submittedAt: now.toISOString(),
      };
    });
  }

  /**
   * Ghi nhận sự kiện giám sát phòng thi (Anti-Cheat Proctoring) & tự động thu bài khi chạm ngưỡng vi phạm
   */
  async reportProctorEvent(
    attemptId: string,
    userId: string,
    input: ReportProctorEventInput,
    requestId = 'proctor',
  ): Promise<ReportProctorEventResponse> {
    const attempt = await this.database.client.quizAttempt.findUnique({
      where: { id: attemptId },
      include: {
        quiz: {
          include: {
            lesson: { include: { module: { include: { course: true } } } },
          },
        },
        user: { select: { email: true, studentCode: true } },
      },
    });

    if (!attempt) throw new NotFoundException('Không tìm thấy lượt làm bài.');
    if (attempt.userId !== userId) {
      throw new ForbiddenException('Bạn không sở hữu lượt làm bài này.');
    }

    const maxViolations = attempt.quiz.maxViolations ?? 3;
    if (attempt.status !== 'IN_PROGRESS') {
      return {
        violationCount: attempt.violationCount ?? 0,
        maxViolations,
        autoSubmitted: attempt.autoSubmittedByAntiCheat ?? false,
      };
    }

    const description = input.details.trim() || describeProctorViolation(input.eventType);

    const updatedAttempt = await this.database.client.$transaction(async (tx) => {
      await tx.quizProctorEvent.create({
        data: {
          attemptId,
          userId,
          eventType: input.eventType,
          details: description,
        },
      });

      return tx.quizAttempt.update({
        where: { id: attemptId },
        data: { violationCount: { increment: 1 } },
      });
    });

    const newCount = updatedAttempt.violationCount;
    if (shouldAutoSubmitOnViolation(newCount, maxViolations)) {
      await this.database.client.quizAttempt.update({
        where: { id: attemptId },
        data: { autoSubmittedByAntiCheat: true },
      });

      const result = await this.submitQuiz(attemptId, userId);
      const course = attempt.quiz.lesson.module.course;

      await this.database.client.auditLog.create({
        data: {
          actorId: userId,
          action: 'QUIZ_AUTO_SUBMITTED_ANTICHEAT',
          resourceType: 'QuizAttempt',
          resourceId: attemptId,
          requestId,
          metadata: {
            violationCount: newCount,
            maxViolations,
            lastEventType: input.eventType,
            score: result.score,
          },
        },
      });

      const instructorNotif = await this.database.client.notification.create({
        data: {
          userId: course.ownerId,
          title: 'Cảnh báo Giám sát Phòng thi: Tự động thu bài',
          content: `Sinh viên ${attempt.user.studentCode ?? attempt.user.email} đã vi phạm quy chế phòng thi ${newCount}/${maxViolations} lần (${description}) tại bài "${attempt.quiz.lesson.title}". Hệ thống đã tự động thu bài.`,
          type: 'PROCTOR_ALERT',
          link: `/courses/${course.id}`,
        },
      });

      void this.realtime?.emitToUser(course.ownerId, 'PROCTOR_ALERT', {
        id: instructorNotif.id,
        title: instructorNotif.title,
        content: instructorNotif.content,
      });

      return {
        violationCount: newCount,
        maxViolations,
        autoSubmitted: true,
        result: { ...result, violationCount: newCount, autoSubmittedByAntiCheat: true },
      };
    }

    return {
      violationCount: newCount,
      maxViolations,
      autoSubmitted: false,
    };
  }

  /**
   * Giảng viên / Admin: Xem danh sách lượt làm bài của toàn bộ sinh viên trong lớp cho một bài Quiz
   */
  async listQuizAttempts(
    lessonId: string,
    user: AuthUser,
  ): Promise<QuizAttemptsOverviewResponse> {
    const lesson = await this.database.client.lesson.findUnique({
      where: { id: lessonId },
      include: {
        module: { include: { course: true } },
        quiz: true,
      },
    });
    if (!lesson) throw new NotFoundException('Không tìm thấy bài học.');
    if (!lesson.quiz) {
      throw new NotFoundException('Bài học này chưa được cấu hình nội dung Quiz.');
    }

    this.policy.assertCourseOwner(user, lesson.module.course.ownerId);

    const [enrollments, attempts] = await Promise.all([
      this.database.client.enrollment.findMany({
        where: { courseId: lesson.module.courseId, status: 'ACTIVE' },
        include: {
          user: {
            select: { id: true, fullName: true, email: true, studentCode: true },
          },
        },
        orderBy: { createdAt: 'asc' },
      }),
      this.database.client.quizAttempt.findMany({
        where: { quizId: lesson.quiz.id },
        include: {
          user: {
            select: { id: true, fullName: true, email: true, studentCode: true },
          },
        },
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    const studentMap = new Map<
      string,
      {
        id: string;
        fullName: string;
        email: string;
        studentCode: string | null;
      }
    >();

    for (const enr of enrollments) {
      studentMap.set(enr.user.id, enr.user);
    }
    for (const att of attempts) {
      if (!studentMap.has(att.user.id)) {
        studentMap.set(att.user.id, att.user);
      }
    }

    const students: QuizStudentAttemptSummary[] = [];
    for (const st of studentMap.values()) {
      const stAttempts = attempts.filter((a) => a.userId === st.id);
      const scores = stAttempts
        .map((a) => a.score)
        .filter((s): s is number => typeof s === 'number');
      const bestScore = scores.length > 0 ? Math.max(...scores) : null;
      const passed = stAttempts.some((a) => a.passed);
      const inProgress = stAttempts.some((a) => a.status === 'IN_PROGRESS');
      const totalViolations = stAttempts.reduce((sum, a) => sum + (a.violationCount ?? 0), 0);
      const submittedDates = stAttempts
        .map((a) => a.submittedAt)
        .filter((d): d is Date => d !== null)
        .sort((a, b) => b.getTime() - a.getTime());

      students.push({
        studentId: st.id,
        studentName: st.fullName.trim() || st.email.split('@')[0] || 'Sinh viên',
        studentCode: st.studentCode,
        studentEmail: st.email,
        attemptsUsed: stAttempts.length,
        maxAttempts: lesson.quiz.maxAttempts,
        bestScore,
        passed,
        inProgress,
        totalViolations,
        lastSubmittedAt: submittedDates[0]?.toISOString() ?? null,
      });
    }

    students.sort((a, b) => b.attemptsUsed - a.attemptsUsed || a.studentName.localeCompare(b.studentName));

    return {
      quizId: lesson.quiz.id,
      lessonId: lesson.id,
      lessonTitle: lesson.title,
      maxAttempts: lesson.quiz.maxAttempts,
      passScore: lesson.quiz.passScore,
      students,
    };
  }

  /**
   * Giảng viên / Admin: Reset toàn bộ lượt làm bài Quiz của một sinh viên cụ thể
   */
  async resetStudentAttempts(
    lessonId: string,
    studentId: string,
    user: AuthUser,
    requestId = 'quiz-reset',
  ): Promise<ResetQuizAttemptsResponse> {
    const lesson = await this.database.client.lesson.findUnique({
      where: { id: lessonId },
      include: {
        module: { include: { course: true } },
        quiz: true,
      },
    });
    if (!lesson) throw new NotFoundException('Không tìm thấy bài học.');
    if (!lesson.quiz) {
      throw new NotFoundException('Bài học này chưa được cấu hình nội dung Quiz.');
    }

    this.policy.assertCourseOwner(user, lesson.module.course.ownerId);

    const quizId = lesson.quiz.id;
    const courseId = lesson.module.courseId;

    const deletedCount = await this.database.client.$transaction(async (tx) => {
      const deleted = await tx.quizAttempt.deleteMany({
        where: { quizId, userId: studentId },
      });

      const enrollment = await tx.enrollment.findFirst({
        where: { userId: studentId, courseId },
        select: { id: true },
      });
      if (enrollment) {
        await tx.lessonProgress.updateMany({
          where: { enrollmentId: enrollment.id, lessonId },
          data: { completedAt: null },
        });
      }

      await tx.auditLog.create({
        data: {
          actorId: user.id,
          action: 'QUIZ_ATTEMPTS_RESET',
          resourceType: 'Quiz',
          resourceId: quizId,
          requestId,
          metadata: { lessonId, courseId, studentId, deletedCount: deleted.count },
        },
      });

      return deleted.count;
    });

    if (deletedCount > 0) {
      const notifTitle = `Đã mở lại lượt làm bài: ${lesson.title}`;
      const notifContent = `Giảng viên / Phòng Đào tạo đã reset ${deletedCount} lượt làm bài của bạn. Bạn có thể vào làm lại bài kiểm tra ngay bây giờ.`;
      await this.database.client.notification.create({
        data: {
          userId: studentId,
          title: notifTitle,
          content: notifContent,
          type: 'QUIZ_RESET',
          link: `/courses/${courseId}`,
        },
      });
      void this.realtime?.emitToUser(studentId, 'NOTIFICATION_NEW', {
        title: notifTitle,
        content: notifContent,
      });
    }

    return {
      quizId,
      lessonId,
      studentId,
      deletedCount,
    };
  }

  /**
   * Giảng viên / Admin: Reset lượt làm bài Quiz cho toàn bộ sinh viên trong lớp
   */
  async resetAllAttempts(
    lessonId: string,
    user: AuthUser,
    requestId = 'quiz-reset-all',
  ): Promise<ResetQuizAttemptsResponse> {
    const lesson = await this.database.client.lesson.findUnique({
      where: { id: lessonId },
      include: {
        module: { include: { course: true } },
        quiz: true,
      },
    });
    if (!lesson) throw new NotFoundException('Không tìm thấy bài học.');
    if (!lesson.quiz) {
      throw new NotFoundException('Bài học này chưa được cấu hình nội dung Quiz.');
    }

    this.policy.assertCourseOwner(user, lesson.module.course.ownerId);

    const quizId = lesson.quiz.id;
    const courseId = lesson.module.courseId;

    const { deletedCount, affectedUserIds } = await this.database.client.$transaction(async (tx) => {
      const existing = await tx.quizAttempt.findMany({
        where: { quizId },
        select: { userId: true },
        distinct: ['userId'],
      });
      const deleted = await tx.quizAttempt.deleteMany({
        where: { quizId },
      });

      await tx.lessonProgress.updateMany({
        where: { lessonId, enrollment: { courseId } },
        data: { completedAt: null },
      });

      await tx.auditLog.create({
        data: {
          actorId: user.id,
          action: 'QUIZ_ATTEMPTS_RESET_ALL',
          resourceType: 'Quiz',
          resourceId: quizId,
          requestId,
          metadata: {
            lessonId,
            courseId,
            deletedCount: deleted.count,
            affectedStudents: existing.length,
          },
        },
      });

      return {
        deletedCount: deleted.count,
        affectedUserIds: existing.map((e) => e.userId),
      };
    });

    for (const uid of affectedUserIds) {
      const notifTitle = `Đã mở lại lượt làm bài: ${lesson.title}`;
      const notifContent =
        'Giảng viên / Phòng Đào tạo đã reset lượt làm bài Quiz cho cả lớp. Bạn có thể vào làm lại bài kiểm tra.';
      await this.database.client.notification.create({
        data: {
          userId: uid,
          title: notifTitle,
          content: notifContent,
          type: 'QUIZ_RESET',
          link: `/courses/${courseId}`,
        },
      });
      void this.realtime?.emitToUser(uid, 'NOTIFICATION_NEW', {
        title: notifTitle,
        content: notifContent,
      });
    }

    return {
      quizId,
      lessonId,
      studentId: null,
      deletedCount,
    };
  }

  private mapAttemptView(
    attempt: {
      id: string;
      attemptNo: number;
      status: 'IN_PROGRESS' | 'SUBMITTED' | 'EXPIRED';
      startedAt: Date;
      deadlineAt: Date;
      submittedAt: Date | null;
      score: number | null;
      passed: boolean;
      violationCount?: number;
      autoSubmittedByAntiCheat?: boolean;
    },
    quiz: {
      id: string;
      shuffleQuestions?: boolean;
      shuffleOptions?: boolean;
      requireFullscreen?: boolean;
      maxViolations?: number;
      questions: Array<{
        id: string;
        prompt: string;
        position: number;
        points: number;
        options: Array<{
          id: string;
          content: string;
          position: number;
        }>;
      }>;
    },
    answersMap: Record<string, string>,
  ): QuizAttemptView {
    const orderedQuestions =
      quiz.shuffleQuestions !== false
        ? seededShuffle(quiz.questions, `q:${attempt.id}`)
        : quiz.questions;

    return {
      id: attempt.id,
      quizId: quiz.id,
      attemptNo: attempt.attemptNo,
      status: attempt.status,
      startedAt: attempt.startedAt.toISOString(),
      deadlineAt: attempt.deadlineAt.toISOString(),
      submittedAt: attempt.submittedAt?.toISOString() ?? null,
      score: attempt.score,
      passed: attempt.passed,
      violationCount: attempt.violationCount ?? 0,
      maxViolations: quiz.maxViolations ?? 3,
      requireFullscreen: quiz.requireFullscreen ?? true,
      autoSubmittedByAntiCheat: attempt.autoSubmittedByAntiCheat ?? false,
      answers: answersMap,
      questions: orderedQuestions.map((q, qIdx) => {
        const orderedOptions =
          quiz.shuffleOptions !== false
            ? seededShuffle(q.options, `opt:${attempt.id}:${q.id}`)
            : q.options;
        return {
          id: q.id,
          prompt: q.prompt,
          position: qIdx + 1,
          points: q.points,
          options: orderedOptions.map((o, oIdx) => ({
            id: o.id,
            content: o.content,
            position: oIdx + 1,
          })),
        };
      }),
    };
  }
}
