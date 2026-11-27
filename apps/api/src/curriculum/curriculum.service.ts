import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import type {
  AuthUser,
  CurriculumBlockSummary,
  CurriculumCourseNode,
  CurriculumCourseStatus,
  CurriculumTreeResponse,
  KnowledgeBlock,
  LetterGrade,
} from '@learnflow/contracts';
import { DatabaseService } from '../database/database.service.js';
import { computeWeightedCourseScore, round1 } from '../gradebook/grade-conversion.js';
import {
  evaluatePrerequisites,
  extractBaseSubjectCode,
  formatPrerequisiteViolation,
  type CurriculumSubjectSpec,
} from './prerequisite-rules.js';

const BLOCK_LABELS: Record<KnowledgeBlock, string> = {
  GENERAL_EDUCATION: 'Khối kiến thức Giáo dục đại cương',
  FOUNDATION: 'Khối kiến thức Cơ sở ngành & Toán - Tin nền tảng',
  CORE_MAJOR: 'Khối kiến thức Ngành & Cốt lõi Khoa học máy tính',
  ELECTIVE_MAJOR: 'Khối kiến thức Chuyên ngành & Tự chọn định hướng CN8',
  GRADUATION: 'Thực tập doanh nghiệp & Khóa luận tốt nghiệp',
};

const BLOCK_ORDER: KnowledgeBlock[] = [
  'GENERAL_EDUCATION',
  'FOUNDATION',
  'CORE_MAJOR',
  'ELECTIVE_MAJOR',
  'GRADUATION',
];

interface StudentSubjectOutcome {
  subjectCode: string;
  passed: boolean;
  inProgress: boolean;
  finalScore10: number;
  letterGrade: LetterGrade;
  gpa4: number;
}

@Injectable()
export class CurriculumService {
  constructor(@Inject(DatabaseService) private readonly database: DatabaseService) {}

  async getStudentSubjectOutcomes(userId: string): Promise<Map<string, StudentSubjectOutcome>> {
    const enrollments = await this.database.client.enrollment.findMany({
      where: { userId, status: 'ACTIVE' },
      include: {
        course: {
          include: {
            semester: true,
            modules: {
              include: {
                lessons: {
                  include: {
                    quiz: {
                      include: {
                        attempts: { where: { userId, status: 'SUBMITTED' } },
                      },
                    },
                    assignment: {
                      include: {
                        submissions: { where: { userId } },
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
    });

    const outcomeMap = new Map<string, StudentSubjectOutcome>();

    for (const enr of enrollments) {
      const course = enr.course;
      const subjectCode = extractBaseSubjectCode(course.courseCode);
      const lessons = course.modules.flatMap((m) => m.lessons);
      const requiredIds = Array.isArray(enr.requiredLessonIds)
        ? (enr.requiredLessonIds as string[])
        : lessons.filter((l) => l.required).map((l) => l.id);

      const completedSet = new Set(
        enr.progress.filter((p) => p.completedAt !== null).map((p) => p.lessonId),
      );
      const completedRequired = requiredIds.filter((id) => completedSet.has(id)).length;
      const attendanceScore10 =
        requiredIds.length > 0 ? round1((completedRequired / requiredIds.length) * 10) : 10.0;

      const assignments = lessons
        .map((l) => l.assignment)
        .filter((a): a is NonNullable<typeof a> => a !== null);
      let assignmentScore10 = attendanceScore10;
      if (assignments.length > 0) {
        const s10 = assignments.map((asg) => {
          const scores = asg.submissions
            .map((s) => s.score)
            .filter((sc): sc is number => sc !== null);
          if (scores.length === 0) return 0;
          const best = Math.max(...scores);
          const maxScore = asg.maxScore > 0 ? asg.maxScore : 100;
          return (best / maxScore) * 10;
        });
        assignmentScore10 = round1(s10.reduce((a, b) => a + b, 0) / assignments.length);
      }

      const quizzes = lessons
        .map((l) => l.quiz)
        .filter((q): q is NonNullable<typeof q> => q !== null);
      let quizScore10 = attendanceScore10;
      if (quizzes.length > 0) {
        const q10 = quizzes.map((qz) => {
          const scores = qz.attempts
            .map((att) => att.score)
            .filter((sc): sc is number => sc !== null);
          if (scores.length === 0) return 0;
          return (Math.max(...scores) / 100) * 10;
        });
        quizScore10 = round1(q10.reduce((a, b) => a + b, 0) / quizzes.length);
      }

      const calculated = computeWeightedCourseScore(
        attendanceScore10,
        assignmentScore10,
        quizScore10,
      );

      // Các lớp ở học kỳ cũ (không phải isCurrent) hoặc đã ARCHIVED và đạt điểm >= D được tính là PASSED (tích lũy).
      // Các lớp thuộc học kỳ hiện hành (isCurrent === true) ở trạng thái PUBLISHED: nếu có bài học và đạt thì tính IN_PROGRESS (hoặc PASSED nếu đã hoàn tất).
      const isCurrentActiveCourse =
        course.status === 'PUBLISHED' && (course.semester?.isCurrent ?? true);
      const isPassed =
        (!isCurrentActiveCourse && calculated.passed) ||
        (isCurrentActiveCourse && requiredIds.length > 0 && completedRequired === requiredIds.length && calculated.passed);

      const prev = outcomeMap.get(subjectCode);
      if (!prev || isPassed || (!prev.passed && calculated.finalScore10 > prev.finalScore10)) {
        outcomeMap.set(subjectCode, {
          subjectCode,
          passed: prev?.passed || isPassed,
          inProgress: isCurrentActiveCourse && !isPassed,
          finalScore10: calculated.finalScore10,
          letterGrade: calculated.letterGrade,
          gpa4: calculated.gpa4,
        });
      }
    }

    return outcomeMap;
  }

  async checkPrerequisitesForCourse(
    userId: string,
    targetCourseCode: string,
    programCode = 'CN8',
  ): Promise<string | null> {
    const program = await this.database.client.curriculumProgram.findUnique({
      where: { code: programCode },
      include: { courses: true },
    });
    if (!program) return null;

    const curriculumMap = new Map<string, CurriculumSubjectSpec>();
    for (const item of program.courses) {
      const prereqs = Array.isArray(item.prerequisiteCodes)
        ? (item.prerequisiteCodes as string[])
        : [];
      curriculumMap.set(item.subjectCode.toUpperCase(), {
        subjectCode: item.subjectCode.toUpperCase(),
        title: item.title,
        prerequisiteCodes: prereqs,
      });
    }

    const outcomes = await this.getStudentSubjectOutcomes(userId);
    const passedSet = new Set<string>();
    for (const [code, outcome] of outcomes.entries()) {
      if (outcome.passed) {
        passedSet.add(code);
      }
    }

    const missing = evaluatePrerequisites(targetCourseCode, curriculumMap, passedSet);
    return formatPrerequisiteViolation(targetCourseCode, missing);
  }

  async getCurriculumTree(
    user: AuthUser | null,
    programCode = 'CN8',
  ): Promise<CurriculumTreeResponse> {
    const program = await this.database.client.curriculumProgram.findUnique({
      where: { code: programCode },
      include: {
        courses: {
          orderBy: [{ recommendedSemester: 'asc' }, { subjectCode: 'asc' }],
        },
      },
    });

    if (!program) {
      throw new NotFoundException(`Không tìm thấy khung chương trình đào tạo ${programCode}.`);
    }

    const curriculumMap = new Map<string, CurriculumSubjectSpec>();
    for (const item of program.courses) {
      const prereqs = Array.isArray(item.prerequisiteCodes)
        ? (item.prerequisiteCodes as string[])
        : [];
      curriculumMap.set(item.subjectCode.toUpperCase(), {
        subjectCode: item.subjectCode.toUpperCase(),
        title: item.title,
        prerequisiteCodes: prereqs,
      });
    }

    const outcomes =
      user && user.role === 'STUDENT'
        ? await this.getStudentSubjectOutcomes(user.id)
        : new Map<string, StudentSubjectOutcome>();

    const passedSet = new Set<string>();
    for (const [code, outcome] of outcomes.entries()) {
      if (outcome.passed) passedSet.add(code);
    }

    // Tìm các lớp học phần đang mở PUBLISHED để liên kết trực tiếp từ cây CTĐT
    const openCourses = await this.database.client.course.findMany({
      where: { status: 'PUBLISHED' },
      select: { id: true, courseCode: true },
    });
    const openCourseByBaseCode = new Map<string, { id: string; courseCode: string }>();
    for (const c of openCourses) {
      const base = extractBaseSubjectCode(c.courseCode);
      if (!openCourseByBaseCode.has(base)) {
        openCourseByBaseCode.set(base, { id: c.id, courseCode: c.courseCode });
      }
    }

    const nodes: CurriculumCourseNode[] = program.courses.map((item) => {
      const code = item.subjectCode.toUpperCase();
      const prereqs = Array.isArray(item.prerequisiteCodes)
        ? (item.prerequisiteCodes as string[])
        : [];
      const outcome = outcomes.get(code);
      const missing = evaluatePrerequisites(code, curriculumMap, passedSet);
      const openCourse = openCourseByBaseCode.get(code);

      let status: CurriculumCourseStatus = 'AVAILABLE';
      if (outcome?.passed) {
        status = 'PASSED';
      } else if (outcome?.inProgress) {
        status = 'IN_PROGRESS';
      } else if (missing.length > 0) {
        status = 'LOCKED';
      }

      return {
        id: item.id,
        subjectCode: code,
        title: item.title,
        credits: item.credits,
        recommendedSemester: item.recommendedSemester,
        knowledgeBlock: item.knowledgeBlock,
        isMandatory: item.isMandatory,
        prerequisiteCodes: prereqs,
        missingPrerequisites: missing,
        status,
        letterGrade: outcome ? outcome.letterGrade : null,
        gpa4: outcome ? outcome.gpa4 : null,
        finalScore10: outcome ? outcome.finalScore10 : null,
        openCourseId: openCourse?.id ?? null,
        openCourseCode: openCourse?.courseCode ?? null,
      };
    });

    const blocks: CurriculumBlockSummary[] = BLOCK_ORDER.map((block) => {
      const blockNodes = nodes.filter((n) => n.knowledgeBlock === block);
      return {
        block,
        label: BLOCK_LABELS[block],
        totalCreditsInCurriculum: blockNodes.reduce((s, n) => s + n.credits, 0),
        completedCredits: blockNodes
          .filter((n) => n.status === 'PASSED')
          .reduce((s, n) => s + n.credits, 0),
        inProgressCredits: blockNodes
          .filter((n) => n.status === 'IN_PROGRESS')
          .reduce((s, n) => s + n.credits, 0),
      };
    });

    const completedCredits = nodes
      .filter((n) => n.status === 'PASSED')
      .reduce((s, n) => s + n.credits, 0);
    const inProgressCredits = nodes
      .filter((n) => n.status === 'IN_PROGRESS')
      .reduce((s, n) => s + n.credits, 0);
    const completionPercent =
      program.totalCreditsRequired > 0
        ? Math.min(100, Math.round((completedCredits / program.totalCreditsRequired) * 100))
        : 0;

    return {
      programCode: program.code,
      majorCode: program.majorCode,
      programName: program.name,
      description: program.description,
      totalCreditsRequired: program.totalCreditsRequired,
      completedCredits,
      inProgressCredits,
      completionPercent,
      blocks,
      courses: nodes,
    };
  }
}
