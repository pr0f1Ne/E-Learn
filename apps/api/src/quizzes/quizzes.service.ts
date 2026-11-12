import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type {
  ConfigureQuizInput,
  QuizAttemptView,
  QuizResultView,
  StudentQuizView,
  AuthUser,
} from '@learnflow/contracts';
import { DatabaseService } from '../database/database.service.js';
import { PolicyService } from '../auth/policy.service.js';

@Injectable()
export class QuizzesService {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(PolicyService) private readonly policy: PolicyService,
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
    });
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
        submittedAt: now.toISOString(),
      };
    });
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
    },
    quiz: {
      id: string;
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
      answers: answersMap,
      questions: quiz.questions.map((q) => ({
        id: q.id,
        prompt: q.prompt,
        position: q.position,
        points: q.points,
        options: q.options.map((o) => ({
          id: o.id,
          content: o.content,
          position: o.position,
        })),
      })),
    };
  }
}
