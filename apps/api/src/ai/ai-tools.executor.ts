import { ForbiddenException, Inject, Injectable, Optional } from '@nestjs/common';
import {
  aiCourseTabSchema,
  aiPortalSectionSchema,
  type AiCitationView,
  type AiCourseTab,
  type AiPendingConfirmationView,
  type AiPortalSection,
  type AiUiAction,
  type AuthUser,
} from '@learnflow/contracts';
import { CourseWorkspaceService } from '../course-workspace/course-workspace.service.js';
import { CurriculumService } from '../curriculum/curriculum.service.js';
import { DatabaseService } from '../database/database.service.js';
import { GradebookService } from '../gradebook/gradebook.service.js';
import { QuizzesService } from '../quizzes/quizzes.service.js';
import { TuitionService } from '../tuition/tuition.service.js';
import { AiInstructorCopilotService } from './ai-instructor-copilot.service.js';
import { AiRagService } from './ai-rag.service.js';
import { getToolsForRole } from './ai-tools.declarations.js';

export interface ToolExecutionResult {
  ok: boolean;
  summary: string;
  data: Record<string, unknown>;
  citations?: AiCitationView[];
  uiAction?: AiUiAction;
  pendingConfirmation?: AiPendingConfirmationView;
}

const SECTION_LABELS: Record<AiPortalSection, string> = {
  dashboard: 'Tổng quan & Bảng điều khiển',
  announcements: 'Bảng tin Phòng Đào tạo',
  courses: 'Quản lý / Danh mục Lớp học phần',
  registration: 'Đăng ký Học phần (Tín chỉ)',
  timetable: 'Thời khóa biểu Tuần',
  'my-learning': 'Lớp học phần của tôi (LMS)',
  transcript: 'Kết quả học tập (Bảng điểm)',
  curriculum: 'Chương trình Đào tạo (CN8)',
  tuition: 'Học phí & Thanh toán VietQR',
  profile: 'Hồ sơ Cá nhân',
};

const TAB_LABELS: Record<AiCourseTab, string> = {
  home: 'Home',
  announcements: 'Announcements',
  attendance: 'Attendance (Điểm danh)',
  assignments: 'Assignments',
  discussions: 'Discussions',
  grades: 'Grades',
  people: 'People (Danh sách lớp)',
  files: 'Files',
  syllabus: 'Syllabus',
  outcomes: 'Outcomes',
  quizzes: 'Quizzes',
  modules: 'Modules',
  collaborations: 'Collaborations',
  notebook: 'Class Notebook',
  settings: 'Course Settings',
  'gift-moodle': 'Convert GIFT Moodle',
  'gift-qti': 'GIFT to QTI Converter',
};

@Injectable()
export class AiToolsExecutor {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(CourseWorkspaceService) private readonly workspace: CourseWorkspaceService,
    @Inject(QuizzesService) private readonly quizzes: QuizzesService,
    @Inject(GradebookService) private readonly gradebook: GradebookService,
    @Inject(CurriculumService) private readonly curriculum: CurriculumService,
    @Inject(TuitionService) private readonly tuition: TuitionService,
    @Optional() @Inject(AiRagService) private readonly rag?: AiRagService,
    @Optional() @Inject(AiInstructorCopilotService) private readonly copilot?: AiInstructorCopilotService,
  ) {}

  async execute(
    toolName: string,
    rawArgs: Record<string, unknown>,
    user: AuthUser,
    options: { confirmed?: boolean; currentCourseId?: string | null } = {},
  ): Promise<ToolExecutionResult> {
    const allowedNames = new Set(getToolsForRole(user.role).map((t) => t.name));
    if (!allowedNames.has(toolName)) {
      throw new ForbiddenException(
        `Vai trò ${user.role} không có quyền thực thi hành động "${toolName}".`,
      );
    }

    try {
      switch (toolName) {
        case 'navigate_portal_section':
          return this.handleNavigateSection(rawArgs, user);
        case 'open_course_workspace':
          return await this.handleOpenCourseWorkspace(rawArgs, user, options.currentCourseId);
        case 'open_course_lesson':
          return await this.handleOpenCourseLesson(rawArgs, user, options.currentCourseId);
        case 'search_course_materials':
          return await this.handleSearchCourseMaterials(rawArgs, user, options.currentCourseId);
        case 'recommend_cn8_study_plan':
          return await this.handleRecommendCn8StudyPlan(rawArgs, user);
        case 'get_my_courses_and_schedule':
          return await this.handleGetMyCoursesAndSchedule(user);
        case 'get_my_transcript':
          return await this.handleGetMyTranscript(user);
        case 'check_cn8_prerequisites':
          return await this.handleCheckPrerequisites(rawArgs, user);
        case 'get_my_tuition_invoice':
          return await this.handleGetTuitionInvoice(user);
        case 'save_course_note':
          return await this.handleSaveCourseNote(rawArgs, user, options.currentCourseId);
        case 'list_managed_courses':
          return await this.handleListManagedCourses(rawArgs, user);
        case 'list_course_students':
          return await this.handleListCourseStudents(rawArgs, user, options.currentCourseId);
        case 'add_student_to_course_by_email':
          return await this.handleAddStudentByEmail(rawArgs, user, options.currentCourseId);
        case 'create_attendance_session':
          return await this.handleCreateAttendanceSession(rawArgs, user, options.currentCourseId);
        case 'post_course_announcement':
          return await this.handlePostCourseAnnouncement(rawArgs, user, options.currentCourseId);
        case 'create_course_quiz':
          return await this.handleCreateCourseQuiz(
            rawArgs,
            user,
            Boolean(options.confirmed),
            options.currentCourseId,
          );
        case 'reset_student_quiz_attempts':
          return await this.handleResetQuizAttempts(
            rawArgs,
            user,
            Boolean(options.confirmed),
            options.currentCourseId,
          );
        default:
          return {
            ok: false,
            summary: `Công cụ "${toolName}" không được hỗ trợ.`,
            data: { error: 'UNKNOWN_TOOL' },
          };
      }
    } catch (caught) {
      const msg = caught instanceof Error ? caught.message : 'Lỗi thực thi hành động.';
      return {
        ok: false,
        summary: msg,
        data: { error: msg },
      };
    }
  }

  private handleNavigateSection(
    args: Record<string, unknown>,
    user: AuthUser,
  ): ToolExecutionResult {
    const parsed = aiPortalSectionSchema.safeParse(args.section);
    if (!parsed.success) {
      return {
        ok: false,
        summary: 'Tên trang cần chuyển không hợp lệ.',
        data: { error: 'INVALID_SECTION' },
      };
    }
    const section = parsed.data;
    if (
      user.role !== 'STUDENT' &&
      (section === 'registration' ||
        section === 'my-learning' ||
        section === 'transcript' ||
        section === 'curriculum')
    ) {
      return {
        ok: false,
        summary: `Trang "${SECTION_LABELS[section]}" chỉ dành cho Sinh viên.`,
        data: { error: 'ROLE_MISMATCH' },
      };
    }
    if (user.role === 'INSTRUCTOR' && section === 'tuition') {
      return {
        ok: false,
        summary: 'Trang Học phí VietQR chỉ dành cho Sinh viên và Phòng Đào tạo.',
        data: { error: 'ROLE_MISMATCH' },
      };
    }

    const label = SECTION_LABELS[section];
    return {
      ok: true,
      summary: `Chuyển tới trang ${label}`,
      data: { section, label },
      uiAction: { type: 'NAVIGATE_SECTION', section, label },
    };
  }

  private async findAccessibleCourse(
    courseQuery: string,
    user: AuthUser,
    currentCourseId?: string | null,
  ) {
    const q = courseQuery.trim();
    const accessibleWhere =
      user.role === 'ADMIN'
        ? {}
        : user.role === 'INSTRUCTOR'
          ? { ownerId: user.id }
          : { enrollments: { some: { userId: user.id, status: 'ACTIVE' as const } } };

    if (!q && currentCourseId) {
      return this.database.client.course.findFirst({
        where: { id: currentCourseId, ...accessibleWhere },
        include: {
          modules: {
            orderBy: { position: 'asc' },
            include: { lessons: { orderBy: { position: 'asc' } } },
          },
        },
      });
    }

    const allCourses = await this.database.client.course.findMany({
      where: accessibleWhere,
      include: {
        modules: {
          orderBy: { position: 'asc' },
          include: { lessons: { orderBy: { position: 'asc' } } },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    if (allCourses.length === 0) return null;

    const norm = normalizeText(q);
    const exact = allCourses.find(
      (c) =>
        normalizeText(c.courseCode) === norm ||
        normalizeText(c.slug) === norm ||
        normalizeText(c.title) === norm,
    );
    if (exact) return exact;

    const partial = allCourses.find(
      (c) =>
        normalizeText(c.courseCode).includes(norm) ||
        normalizeText(c.title).includes(norm) ||
        normalizeText(c.slug).includes(norm),
    );
    if (partial) return partial;

    // Khớp theo từ khóa con (VD: "ứng dụng web" -> "web")
    const tokens = norm.split(/\s+/).filter((t) => t.length >= 2);
    if (tokens.length > 0) {
      let best: { course: (typeof allCourses)[number]; score: number } | null = null;
      for (const c of allCourses) {
        const hay = `${normalizeText(c.courseCode)} ${normalizeText(c.title)}`;
        const score = tokens.filter((t) => hay.includes(t)).length;
        if (score > 0 && (!best || score > best.score)) {
          best = { course: c, score };
        }
      }
      if (best) return best.course;
    }

    return null;
  }

  private async handleOpenCourseWorkspace(
    args: Record<string, unknown>,
    user: AuthUser,
    currentCourseId?: string | null,
  ): Promise<ToolExecutionResult> {
    const courseQuery = typeof args.courseQuery === 'string' ? args.courseQuery : '';
    const parsedTab = aiCourseTabSchema.safeParse(args.tab ?? 'home');
    const tab: AiCourseTab = parsedTab.success ? parsedTab.data : 'home';

    const course = await this.findAccessibleCourse(courseQuery, user, currentCourseId);
    if (!course) {
      return {
        ok: false,
        summary: `Không tìm thấy lớp học phần khớp "${courseQuery}" trong danh sách bạn có quyền truy cập.`,
        data: { error: 'COURSE_NOT_FOUND', courseQuery },
      };
    }

    if (tab === 'settings' && user.role === 'STUDENT') {
      return {
        ok: false,
        summary: 'Mục Course Settings chỉ dành cho Giảng viên và Phòng Đào tạo.',
        data: { error: 'FORBIDDEN_TAB' },
      };
    }

    const label = `${course.courseCode} › ${TAB_LABELS[tab]}`;
    return {
      ok: true,
      summary: `Mở lớp ${course.title} (${course.courseCode}) — mục ${TAB_LABELS[tab]}`,
      data: {
        courseId: course.id,
        courseCode: course.courseCode,
        courseTitle: course.title,
        tab,
      },
      uiAction: {
        type: 'OPEN_COURSE',
        courseId: course.id,
        tab,
        label,
      },
    };
  }

  private async handleOpenCourseLesson(
    args: Record<string, unknown>,
    user: AuthUser,
    currentCourseId?: string | null,
  ): Promise<ToolExecutionResult> {
    const courseQuery = typeof args.courseQuery === 'string' ? args.courseQuery : '';
    const lessonType =
      typeof args.lessonType === 'string' ? args.lessonType.toUpperCase() : 'QUIZ';
    const lessonQuery = typeof args.lessonQuery === 'string' ? args.lessonQuery.trim() : '';

    const course = await this.findAccessibleCourse(courseQuery, user, currentCourseId);
    if (!course) {
      return {
        ok: false,
        summary: `Không tìm thấy lớp học phần khớp "${courseQuery}" mà bạn có quyền truy cập.`,
        data: { error: 'COURSE_NOT_FOUND', courseQuery },
      };
    }

    const allLessons = course.modules.flatMap((m) => m.lessons);
    const matchingByType = allLessons.filter((l) => l.type === lessonType);
    if (matchingByType.length === 0) {
      return {
        ok: false,
        summary: `Lớp ${course.title} (${course.courseCode}) hiện chưa có bài học loại ${lessonType}.`,
        data: {
          error: 'LESSON_NOT_FOUND',
          courseCode: course.courseCode,
          availableTypes: [...new Set(allLessons.map((l) => l.type))],
        },
        uiAction: {
          type: 'OPEN_COURSE',
          courseId: course.id,
          tab: lessonType === 'QUIZ' ? 'quizzes' : 'home',
          label: `${course.courseCode} › ${course.title}`,
        },
      };
    }

    let chosen = matchingByType[0]!;
    if (lessonQuery) {
      const qNorm = normalizeText(lessonQuery);
      const found = matchingByType.find((l) => normalizeText(l.title).includes(qNorm));
      if (found) chosen = found;
    }

    return {
      ok: true,
      summary: `Mở ${lessonType}: "${chosen.title}" (${course.courseCode})`,
      data: {
        courseId: course.id,
        courseCode: course.courseCode,
        courseTitle: course.title,
        lessonId: chosen.id,
        lessonTitle: chosen.title,
        lessonType: chosen.type,
      },
      uiAction: {
        type: 'OPEN_LESSON',
        courseId: course.id,
        lessonId: chosen.id,
        label: `${course.courseCode} › ${chosen.title}`,
      },
    };
  }

  private async handleSearchCourseMaterials(
    args: Record<string, unknown>,
    user: AuthUser,
    currentCourseId?: string | null,
  ): Promise<ToolExecutionResult> {
    const courseQuery = typeof args.courseQuery === 'string' ? args.courseQuery : '';
    const question = typeof args.question === 'string' ? args.question.trim() : '';
    if (!question) {
      return { ok: false, summary: 'Cần cung cấp câu hỏi hoặc từ khóa cần tra cứu.', data: {} };
    }

    const course = await this.findAccessibleCourse(courseQuery, user, currentCourseId);
    if (!course) {
      return {
        ok: false,
        summary: `Không tìm thấy lớp học phần khớp "${courseQuery || 'hiện tại'}" để tra cứu học liệu.`,
        data: { error: 'COURSE_NOT_FOUND' },
      };
    }

    const ragService = this.rag ?? new AiRagService(this.database);
    const result = await ragService.searchCourseMaterials(course.id, question, 4);

    if (!result.inCourseScope) {
      return {
        ok: false,
        summary: `Không tìm thấy kiến thức liên quan trong giáo trình hoặc đề cương của lớp ${course.courseCode}. Trợ lý AI từ chối trả lời nội dung nằm ngoài phạm vi tài liệu môn học.`,
        data: {
          courseCode: course.courseCode,
          courseTitle: course.title,
          source: result.source,
          inCourseScope: false,
          ...(result.topSimilarity !== undefined ? { topSimilarity: result.topSimilarity } : {}),
        },
        citations: [],
      };
    }

    return {
      ok: true,
      summary:
        result.citations.length > 0
          ? `Tìm thấy ${result.citations.length} đoạn học liệu liên quan trong ${course.courseCode}`
          : `Đã tra cứu đề cương lớp ${course.courseCode}`,
      data: {
        courseCode: course.courseCode,
        courseTitle: course.title,
        source: result.source,
        inCourseScope: true,
        contextText: result.contextText,
      },
      citations: result.citations,
      uiAction: {
        type: 'OPEN_COURSE',
        courseId: course.id,
        tab: 'files',
        label: `${course.courseCode} › Files`,
      },
    };
  }

  private async handleRecommendCn8StudyPlan(
    args: Record<string, unknown>,
    user: AuthUser,
  ): Promise<ToolExecutionResult> {
    const rawTarget = typeof args.targetCredits === 'number' ? args.targetCredits : 15;
    const targetCredits = Math.min(24, Math.max(3, Math.round(rawTarget)));

    const tree = await this.curriculum.getCurriculumTree(user, 'CN8');
    const allActiveEnrollments = await this.database.client.enrollment.findMany({
      where: { userId: user.id, status: 'ACTIVE' },
      include: { course: { include: { semester: { select: { isCurrent: true } } } } },
    });

    // Chỉ tính giới hạn 24 tín chỉ & trùng lịch cho học kỳ hiện tại (không cộng dồn môn đã học ở kỳ cũ ARCHIVED)
    const currentTermEnrollments = allActiveEnrollments.filter(
      (e) => e.course.status === 'PUBLISHED' && (e.course.semester?.isCurrent ?? true),
    );

    const currentCredits = currentTermEnrollments.reduce((sum, e) => sum + e.course.credits, 0);
    const remainingCap = Math.max(0, 24 - currentCredits);
    const effectiveBudget = remainingCap >= 3 ? Math.min(targetCredits, remainingCap) : targetCredits;

    const occupiedSlots = currentTermEnrollments
      .filter((e) => e.course.dayOfWeek && e.course.startPeriod && e.course.endPeriod)
      .map((e) => ({
        dayOfWeek: e.course.dayOfWeek!,
        startPeriod: e.course.startPeriod!,
        endPeriod: e.course.endPeriod!,
      }));

    const candidateNodes = tree.courses.filter(
      (c) => c.status === 'AVAILABLE' || c.status === 'LOCKED',
    );
    const openCourseIds = candidateNodes
      .map((c) => c.openCourseId)
      .filter((id): id is string => Boolean(id));

    const openCourses =
      openCourseIds.length > 0
        ? await this.database.client.course.findMany({
            where: { id: { in: openCourseIds }, status: 'PUBLISHED' },
          })
        : [];
    const courseById = new Map(openCourses.map((c) => [c.id, c]));

    type StudyPlanItem = {
      subjectCode: string;
      title: string;
      credits: number;
      recommendedSemester: number;
      schedule: string;
      openCourseCode: string | null;
      eligible: boolean;
      status: 'AVAILABLE' | 'LOCKED';
      missingPrerequisites: string[];
      scheduleConflict: boolean;
    };

    const sortNodes = (list: typeof candidateNodes) =>
      [...list].sort((a, b) => {
        const aOpen = a.openCourseId ? 0 : 1;
        const bOpen = b.openCourseId ? 0 : 1;
        if (aOpen !== bOpen) return aOpen - bOpen;
        if (a.recommendedSemester !== b.recommendedSemester) {
          return a.recommendedSemester - b.recommendedSemester;
        }
        return a.isMandatory === b.isMandatory ? 0 : a.isMandatory ? -1 : 1;
      });

    const formatSchedule = (openCourse: (typeof openCourses)[number] | undefined) =>
      openCourse?.dayOfWeek && openCourse.startPeriod && openCourse.endPeriod
        ? `Thứ ${openCourse.dayOfWeek} (Tiết ${openCourse.startPeriod}-${openCourse.endPeriod})`
        : openCourse
          ? 'Đang mở lớp (Học trực tuyến)'
          : 'Dự kiến mở theo khung CTĐT CN8';

    // 1. Nhóm môn ĐỦ điều kiện đăng ký ngay (AVAILABLE)
    const availableNodes = sortNodes(candidateNodes.filter((c) => c.status === 'AVAILABLE'));
    const eligibleNow: StudyPlanItem[] = [];
    let plannedEligibleCredits = 0;

    for (const node of availableNodes) {
      if (plannedEligibleCredits + node.credits > effectiveBudget && eligibleNow.length >= 2) {
        continue;
      }
      const openCourse = node.openCourseId ? courseById.get(node.openCourseId) : undefined;
      let scheduleConflict = false;
      if (openCourse?.dayOfWeek && openCourse.startPeriod && openCourse.endPeriod) {
        scheduleConflict = occupiedSlots.some(
          (slot) =>
            slot.dayOfWeek === openCourse.dayOfWeek &&
            slot.startPeriod <= openCourse.endPeriod! &&
            openCourse.startPeriod! <= slot.endPeriod,
        );
        if (!scheduleConflict) {
          occupiedSlots.push({
            dayOfWeek: openCourse.dayOfWeek,
            startPeriod: openCourse.startPeriod,
            endPeriod: openCourse.endPeriod,
          });
        }
      }

      plannedEligibleCredits += node.credits;
      eligibleNow.push({
        subjectCode: node.subjectCode,
        title: node.title,
        credits: node.credits,
        recommendedSemester: node.recommendedSemester,
        schedule: formatSchedule(openCourse),
        openCourseCode: openCourse?.courseCode ?? null,
        eligible: true,
        status: 'AVAILABLE',
        missingPrerequisites: [],
        scheduleConflict,
      });
      if (eligibleNow.length >= 6) break;
    }

    // 2. Nhóm lộ trình tiếp theo — KỂ CẢ môn CHƯA đủ điều kiện tiên quyết (LOCKED) để sinh viên nắm lộ trình mở khóa
    const lockedNodes = sortNodes(candidateNodes.filter((c) => c.status === 'LOCKED'));
    const upcomingLocked: StudyPlanItem[] = lockedNodes.slice(0, 6).map((node) => {
      const openCourse = node.openCourseId ? courseById.get(node.openCourseId) : undefined;
      const missing =
        node.missingPrerequisites.length > 0
          ? node.missingPrerequisites.map((p) => `${p.subjectCode} (${p.title})`)
          : node.prerequisiteCodes;
      return {
        subjectCode: node.subjectCode,
        title: node.title,
        credits: node.credits,
        recommendedSemester: node.recommendedSemester,
        schedule: formatSchedule(openCourse),
        openCourseCode: openCourse?.courseCode ?? null,
        eligible: false,
        status: 'LOCKED',
        missingPrerequisites: missing,
        scheduleConflict: false,
      };
    });

    const recommended: StudyPlanItem[] = [...eligibleNow, ...upcomingLocked];
    const totalPlannedCredits = recommended.reduce((sum, item) => sum + item.credits, 0);

    return {
      ok: true,
      summary: `Lộ trình CN8 gợi ý ${recommended.length} học phần (${eligibleNow.length} môn đủ điều kiện học ngay, ${upcomingLocked.length} môn lộ trình tiếp theo cần hoàn thành tiên quyết)`,
      data: {
        currentCredits,
        remainingCreditCap: remainingCap,
        plannedCredits: plannedEligibleCredits,
        totalRoadmapCredits: totalPlannedCredits,
        eligibleNow,
        upcomingLocked,
        recommended,
      },
      uiAction: {
        type: 'NAVIGATE_SECTION',
        section: 'curriculum',
        label: SECTION_LABELS.curriculum,
      },
    };
  }

  private async handleGetMyCoursesAndSchedule(user: AuthUser): Promise<ToolExecutionResult> {
    const enrollments = await this.database.client.enrollment.findMany({
      where: { userId: user.id, status: 'ACTIVE' },
      include: { course: true },
      orderBy: { createdAt: 'desc' },
    });

    const items = enrollments.map((e) => ({
      courseCode: e.course.courseCode,
      title: e.course.title,
      credits: e.course.credits,
      schedule:
        e.course.dayOfWeek && e.course.startPeriod && e.course.endPeriod
          ? `Thứ ${e.course.dayOfWeek} (Tiết ${e.course.startPeriod}-${e.course.endPeriod})`
          : 'Học trực tuyến',
      room: e.course.room ?? 'LMS Online',
    }));

    return {
      ok: true,
      summary: `Đã tra cứu ${items.length} lớp học phần đang theo học`,
      data: { count: items.length, courses: items },
    };
  }

  private async handleGetMyTranscript(user: AuthUser): Promise<ToolExecutionResult> {
    const tr = await this.gradebook.getStudentTranscript(user);
    return {
      ok: true,
      summary: `Đã tra cứu bảng điểm (CPA hệ 4: ${tr.cpa4.toFixed(2)}, Xếp loại: ${tr.academicStanding})`,
      data: {
        fullName: tr.fullName,
        studentCode: tr.studentCode,
        cpa4: tr.cpa4,
        cpa10: tr.cpa10,
        accumulatedCredits: tr.accumulatedCredits,
        totalRegisteredCredits: tr.totalRegisteredCredits,
        academicStanding: tr.academicStanding,
        courses: tr.courses.map((c) => ({
          courseCode: c.courseCode,
          title: c.courseTitle,
          finalScore10: c.finalScore10,
          letterGrade: c.letterGrade,
          passed: c.passed,
        })),
      },
      uiAction: {
        type: 'NAVIGATE_SECTION',
        section: 'transcript',
        label: SECTION_LABELS.transcript,
      },
    };
  }

  private async handleCheckPrerequisites(
    args: Record<string, unknown>,
    user: AuthUser,
  ): Promise<ToolExecutionResult> {
    const subjectCode = typeof args.subjectCode === 'string' ? args.subjectCode.trim().toUpperCase() : '';
    if (!subjectCode) {
      return { ok: false, summary: 'Cần cung cấp mã môn học (VD: INT3405).', data: {} };
    }
    const violation = await this.curriculum.checkPrerequisitesForCourse(user.id, subjectCode);
    return {
      ok: true,
      summary: violation
        ? `Chưa đủ tiên quyết cho ${subjectCode}`
        : `Đủ điều kiện tiên quyết để đăng ký ${subjectCode}`,
      data: {
        subjectCode,
        eligible: !violation,
        reason: violation ?? 'Bạn đã hoàn thành đầy đủ các học phần tiên quyết theo khung CN8.',
      },
    };
  }

  private async handleGetTuitionInvoice(user: AuthUser): Promise<ToolExecutionResult> {
    const tuition = await this.tuition.getStudentTuition(user);
    const totalRemainingVnd = Math.max(0, tuition.totalDueAmount - tuition.totalPaidAmount);
    return {
      ok: true,
      summary: `Tra cứu học phí: tổng nợ ${totalRemainingVnd.toLocaleString('vi-VN')} VNĐ`,
      data: {
        totalDueVnd: tuition.totalDueAmount,
        totalPaidVnd: tuition.totalPaidAmount,
        totalRemainingVnd,
        invoices: tuition.invoices.map((inv) => ({
          semesterName: inv.semesterName,
          totalCredits: inv.totalCredits,
          totalAmount: inv.totalAmount,
          paidAmount: inv.paidAmount,
          remainingAmount: inv.remainingAmount,
          status: inv.status,
        })),
      },
      uiAction: {
        type: 'NAVIGATE_SECTION',
        section: 'tuition',
        label: SECTION_LABELS.tuition,
      },
    };
  }

  private async handleSaveCourseNote(
    args: Record<string, unknown>,
    user: AuthUser,
    currentCourseId?: string | null,
  ): Promise<ToolExecutionResult> {
    const courseQuery = typeof args.courseQuery === 'string' ? args.courseQuery : '';
    const noteText = typeof args.noteText === 'string' ? args.noteText.trim() : '';
    if (!noteText) {
      return { ok: false, summary: 'Nội dung ghi chú không được để trống.', data: {} };
    }
    const course = await this.findAccessibleCourse(courseQuery, user, currentCourseId);
    if (!course) {
      return {
        ok: false,
        summary: `Không tìm thấy môn học khớp "${courseQuery}".`,
        data: {},
      };
    }

    const existing = await this.workspace.getNotebook(course.id, user);
    const merged = existing.content ? `${existing.content}\n- ${noteText}` : `- ${noteText}`;
    await this.workspace.saveNotebook(course.id, user, { content: merged });

    return {
      ok: true,
      summary: `Đã lưu ghi chú vào Class Notebook môn ${course.courseCode}`,
      data: { courseCode: course.courseCode, savedText: noteText },
      uiAction: {
        type: 'OPEN_COURSE',
        courseId: course.id,
        tab: 'notebook',
        label: `${course.courseCode} › Class Notebook`,
      },
    };
  }

  private async handleListManagedCourses(
    args: Record<string, unknown>,
    user: AuthUser,
  ): Promise<ToolExecutionResult> {
    const q = typeof args.query === 'string' ? args.query.trim() : '';
    const courses = await this.database.client.course.findMany({
      where: {
        ...(user.role === 'ADMIN' ? {} : { ownerId: user.id }),
        ...(q
          ? {
              OR: [
                { title: { contains: q, mode: 'insensitive' } },
                { courseCode: { contains: q, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      include: { _count: { select: { enrollments: { where: { status: 'ACTIVE' } } } } },
      orderBy: { createdAt: 'desc' },
      take: 25,
    });

    return {
      ok: true,
      summary: `Tìm thấy ${courses.length} lớp học phần thuộc quyền quản lý`,
      data: {
        count: courses.length,
        courses: courses.map((c) => ({
          courseCode: c.courseCode,
          title: c.title,
          status: c.status,
          enrolledCount: c._count.enrollments,
          maxStudents: c.maxStudents,
        })),
      },
    };
  }

  private async handleListCourseStudents(
    args: Record<string, unknown>,
    user: AuthUser,
    currentCourseId?: string | null,
  ): Promise<ToolExecutionResult> {
    const courseQuery = typeof args.courseQuery === 'string' ? args.courseQuery : '';
    const course = await this.findAccessibleCourse(courseQuery, user, currentCourseId);
    if (!course) {
      return { ok: false, summary: `Không tìm thấy lớp học phần khớp "${courseQuery}".`, data: {} };
    }
    const people = await this.workspace.listPeople(course.id, user);
    const students = people.filter((p) => p.role === 'STUDENT');
    return {
      ok: true,
      summary: `Lớp ${course.courseCode} hiện có ${students.length} sinh viên`,
      data: {
        courseCode: course.courseCode,
        studentCount: students.length,
        students: students.map((s) => ({
          fullName: s.fullName,
          email: s.email,
          studentCode: s.studentCode,
        })),
      },
      uiAction: {
        type: 'OPEN_COURSE',
        courseId: course.id,
        tab: 'people',
        label: `${course.courseCode} › People`,
      },
    };
  }

  private async handleAddStudentByEmail(
    args: Record<string, unknown>,
    user: AuthUser,
    currentCourseId?: string | null,
  ): Promise<ToolExecutionResult> {
    const courseQuery = typeof args.courseQuery === 'string' ? args.courseQuery : '';
    const email = typeof args.email === 'string' ? args.email.trim().toLowerCase() : '';
    const fullName = typeof args.fullName === 'string' ? args.fullName.trim() : undefined;
    if (!email || !email.includes('@')) {
      return { ok: false, summary: 'Địa chỉ Email/Gmail không hợp lệ.', data: {} };
    }
    const course = await this.findAccessibleCourse(courseQuery, user, currentCourseId);
    if (!course) {
      return { ok: false, summary: `Không tìm thấy lớp học phần khớp "${courseQuery}".`, data: {} };
    }

    const added = await this.workspace.addStudentByEmail(
      course.id,
      user,
      { email, ...(fullName ? { fullName } : {}) },
      'ai-agent-add-student',
    );
    return {
      ok: true,
      summary: `Đã thêm sinh viên ${added.fullName} (${added.email}) vào lớp ${course.courseCode}`,
      data: { courseCode: course.courseCode, student: added },
      uiAction: {
        type: 'OPEN_COURSE',
        courseId: course.id,
        tab: 'people',
        label: `${course.courseCode} › People`,
      },
    };
  }

  private async handleCreateAttendanceSession(
    args: Record<string, unknown>,
    user: AuthUser,
    currentCourseId?: string | null,
  ): Promise<ToolExecutionResult> {
    const courseQuery = typeof args.courseQuery === 'string' ? args.courseQuery : '';
    const title =
      typeof args.title === 'string' && args.title.trim().length >= 2
        ? args.title.trim()
        : `Buổi điểm danh ${new Date().toLocaleDateString('vi-VN')}`;
    const course = await this.findAccessibleCourse(courseQuery, user, currentCourseId);
    if (!course) {
      return { ok: false, summary: `Không tìm thấy lớp học phần khớp "${courseQuery}".`, data: {} };
    }

    await this.workspace.createAttendanceSession(course.id, user, { title });
    return {
      ok: true,
      summary: `Đã tạo buổi điểm danh "${title}" cho lớp ${course.courseCode}`,
      data: { courseCode: course.courseCode, title },
      uiAction: {
        type: 'OPEN_COURSE',
        courseId: course.id,
        tab: 'attendance',
        label: `${course.courseCode} › Attendance`,
      },
    };
  }

  private async handlePostCourseAnnouncement(
    args: Record<string, unknown>,
    user: AuthUser,
    currentCourseId?: string | null,
  ): Promise<ToolExecutionResult> {
    const courseQuery = typeof args.courseQuery === 'string' ? args.courseQuery : '';
    const title = typeof args.title === 'string' ? args.title.trim() : '';
    const content = typeof args.content === 'string' ? args.content.trim() : '';
    if (!title || !content) {
      return { ok: false, summary: 'Cần có tiêu đề và nội dung thông báo.', data: {} };
    }
    const course = await this.findAccessibleCourse(courseQuery, user, currentCourseId);
    if (!course) {
      return { ok: false, summary: `Không tìm thấy lớp học phần khớp "${courseQuery}".`, data: {} };
    }

    await this.workspace.createAnnouncement(course.id, user, { title, content });
    return {
      ok: true,
      summary: `Đã đăng thông báo "${title}" vào lớp ${course.courseCode}`,
      data: { courseCode: course.courseCode, title },
      uiAction: {
        type: 'OPEN_COURSE',
        courseId: course.id,
        tab: 'announcements',
        label: `${course.courseCode} › Announcements`,
      },
    };
  }

  private async handleResetQuizAttempts(
    args: Record<string, unknown>,
    user: AuthUser,
    confirmed: boolean,
    currentCourseId?: string | null,
  ): Promise<ToolExecutionResult> {
    const courseQuery = typeof args.courseQuery === 'string' ? args.courseQuery : '';
    const studentIdentifier =
      typeof args.studentIdentifier === 'string' ? args.studentIdentifier.trim() : '';

    const course = await this.findAccessibleCourse(courseQuery, user, currentCourseId);
    if (!course) {
      return { ok: false, summary: `Không tìm thấy lớp học phần khớp "${courseQuery}".`, data: {} };
    }

    const quizLesson = course.modules.flatMap((m) => m.lessons).find((l) => l.type === 'QUIZ');
    if (!quizLesson) {
      return {
        ok: false,
        summary: `Lớp ${course.courseCode} chưa có bài Quiz nào.`,
        data: {},
      };
    }

    const resetWholeClass = !studentIdentifier || studentIdentifier.toUpperCase() === 'ALL';
    let targetStudent: { id: string; fullName: string; email: string; studentCode: string | null } | null =
      null;

    if (!resetWholeClass) {
      const overview = await this.quizzes.listQuizAttempts(quizLesson.id, user);
      const normId = normalizeText(studentIdentifier);
      const found = overview.students.find(
        (s) =>
          normalizeText(s.studentEmail) === normId ||
          normalizeText(s.studentCode ?? '') === normId ||
          normalizeText(s.studentName).includes(normId) ||
          normalizeText(s.studentEmail).includes(normId),
      );
      if (!found) {
        return {
          ok: false,
          summary: `Không tìm thấy sinh viên khớp "${studentIdentifier}" trong bài Quiz lớp ${course.courseCode}.`,
          data: {},
        };
      }
      targetStudent = {
        id: found.studentId,
        fullName: found.studentName,
        email: found.studentEmail,
        studentCode: found.studentCode,
      };
    }

    if (!confirmed) {
      const targetDesc = resetWholeClass
        ? `toàn bộ sinh viên lớp ${course.courseCode}`
        : `sinh viên ${targetStudent!.fullName} (${targetStudent!.studentCode ?? targetStudent!.email})`;
      return {
        ok: true,
        summary: `Chờ xác nhận reset lượt thi Quiz cho ${targetDesc}`,
        data: { needsConfirmation: true },
        pendingConfirmation: {
          toolName: 'reset_student_quiz_attempts',
          args: { courseQuery: course.courseCode, studentIdentifier: resetWholeClass ? 'ALL' : targetStudent!.email },
          title: `Xác nhận Reset lượt thi Quiz (${course.courseCode})`,
          description: `Bạn sắp xóa toàn bộ lượt làm bài cũ của ${targetDesc} trong bài "${quizLesson.title}" để cho phép thi lại từ đầu.`,
        },
      };
    }

    if (resetWholeClass) {
      const res = await this.quizzes.resetAllAttempts(quizLesson.id, user, 'ai-agent-reset-all');
      return {
        ok: true,
        summary: `Đã reset ${res.deletedCount} lượt làm bài của cả lớp ${course.courseCode}`,
        data: { deletedCount: res.deletedCount, courseCode: course.courseCode },
        uiAction: {
          type: 'OPEN_COURSE',
          courseId: course.id,
          tab: 'quizzes',
          label: `${course.courseCode} › Quizzes`,
        },
      };
    }

    const res = await this.quizzes.resetStudentAttempts(
      quizLesson.id,
      targetStudent!.id,
      user,
      'ai-agent-reset-student',
    );
    return {
      ok: true,
      summary: `Đã reset ${res.deletedCount} lượt làm bài của ${targetStudent!.fullName} (${course.courseCode})`,
      data: { deletedCount: res.deletedCount, student: targetStudent },
      uiAction: {
        type: 'OPEN_COURSE',
        courseId: course.id,
        tab: 'quizzes',
        label: `${course.courseCode} › Quizzes`,
      },
    };
  }

  private async handleCreateCourseQuiz(
    args: Record<string, unknown>,
    user: AuthUser,
    confirmed: boolean,
    currentCourseId?: string | null,
  ): Promise<ToolExecutionResult> {
    if (user.role === 'STUDENT') {
      throw new ForbiddenException('Chỉ Giảng viên phụ trách lớp hoặc Admin mới được tạo bài Quiz.');
    }

    const courseQuery = typeof args.courseQuery === 'string' ? args.courseQuery.trim() : '';
    const topic = typeof args.topic === 'string' ? args.topic.trim().slice(0, 280) : '';
    const customTitle = typeof args.title === 'string' ? args.title.trim().slice(0, 200) : '';
    const rawCount = Number(args.questionCount);
    const questionCount = Number.isFinite(rawCount)
      ? Math.max(1, Math.min(15, Math.round(rawCount)))
      : 5;
    const rawDuration = Number(args.durationMinutes);
    const durationMinutes = Number.isFinite(rawDuration)
      ? Math.max(5, Math.min(180, Math.round(rawDuration)))
      : 15;
    const rawDiff = typeof args.difficulty === 'string' ? args.difficulty.toUpperCase() : 'MEDIUM';
    const difficulty: 'EASY' | 'MEDIUM' | 'HARD' =
      rawDiff === 'EASY' || rawDiff === 'HARD' ? rawDiff : 'MEDIUM';

    const course = await this.findAccessibleCourse(courseQuery, user, currentCourseId);
    if (!course) {
      return {
        ok: false,
        summary: courseQuery
          ? `Không tìm thấy lớp học phần khớp "${courseQuery}" trong phạm vi bạn phụ trách.`
          : 'Bạn hãy nêu rõ mã hoặc tên lớp học phần muốn tạo Quiz (VD: INT3306, CSDL) hoặc mở lớp đó trước.',
        data: {},
      };
    }

    const difficultyLabel =
      difficulty === 'EASY' ? 'Cơ bản' : difficulty === 'HARD' ? 'Nâng cao' : 'Trung bình';

    if (!confirmed) {
      return {
        ok: true,
        summary: `Chờ xác nhận dùng AI tạo Quiz (${questionCount} câu, ${difficultyLabel}) cho lớp ${course.courseCode}`,
        data: { needsConfirmation: true, courseCode: course.courseCode },
        pendingConfirmation: {
          toolName: 'create_course_quiz',
          args: {
            courseQuery: course.courseCode,
            topic,
            questionCount,
            difficulty,
            durationMinutes,
            title: customTitle,
          },
          title: `Xác nhận AI tạo Quiz cho lớp ${course.courseCode}`,
          description: `AI sẽ đọc tài liệu lớp ${course.courseCode} (${course.title}), sinh ${questionCount} câu hỏi trắc nghiệm (mức ${difficultyLabel}, ${durationMinutes} phút)${topic ? ` về chủ đề "${topic}"` : ''} và lưu trực tiếp vào tab Quizzes để sinh viên làm bài ngay.`,
        },
      };
    }

    if (!this.copilot) {
      return {
        ok: false,
        summary: 'Dịch vụ sinh đề AI chưa sẵn sàng.',
        data: {},
      };
    }

    const generated = await this.copilot.generateQuizQuestions(course.id, user, {
      topic,
      questionCount,
      difficulty,
    });

    // Đảm bảo có ít nhất 1 chương trong lớp để gắn bài Quiz
    let targetModuleId = course.modules[0]?.id ?? '';
    if (!targetModuleId) {
      const createdMod = await this.database.client.courseModule.create({
        data: {
          courseId: course.id,
          title: 'Nội dung đánh giá & Bài tập',
          position: 1,
        },
        select: { id: true },
      });
      targetModuleId = createdMod.id;
    }

    const lastPos = await this.database.client.lesson.aggregate({
      where: { moduleId: targetModuleId },
      _max: { position: true },
    });
    const lessonTitle = customTitle || generated.suggestedTitle;
    const lesson = await this.database.client.lesson.create({
      data: {
        moduleId: targetModuleId,
        title: lessonTitle,
        type: 'QUIZ',
        required: false,
        position: (lastPos._max.position ?? 0) + 1,
      },
      select: { id: true, title: true },
    });

    await this.quizzes.configureQuiz(lesson.id, user, {
      durationMinutes,
      maxAttempts: 3,
      passScore: 70,
      shuffleQuestions: true,
      shuffleOptions: true,
      requireFullscreen: true,
      maxViolations: 3,
      questions: generated.questions.map((q, qIdx) => ({
        prompt: q.prompt,
        position: qIdx + 1,
        points: q.points,
        options: q.options.map((o, oIdx) => ({
          content: o.content,
          isCorrect: o.isCorrect,
          position: oIdx + 1,
        })),
      })),
    });

    const previewLines = generated.questions
      .slice(0, 5)
      .map((q, idx) => `${idx + 1}. ${q.prompt}`)
      .join('\n');
    const detailMessage = [
      `✅ ${generated.provider === 'GEMINI' ? 'Gemini AI' : 'AI cục bộ'} đã tạo và lưu bài Quiz "${lesson.title}" (${generated.questions.length} câu, ${durationMinutes} phút, mức ${difficultyLabel}) cho lớp ${course.courseCode} từ nguồn "${generated.sourceTitle}".`,
      'Sinh viên trong lớp đã có thể vào làm bài ngay. Bạn có thể bấm nút bên dưới để mở tab Quizzes và chỉnh sửa chi tiết nếu cần:',
      previewLines,
    ].join('\n\n');

    return {
      ok: true,
      summary: `Đã tạo Quiz "${lesson.title}" (${generated.questions.length} câu) cho lớp ${course.courseCode}`,
      data: {
        lessonId: lesson.id,
        title: lesson.title,
        questionCount: generated.questions.length,
        sourceTitle: generated.sourceTitle,
        provider: generated.provider,
        detailMessage,
      },
      uiAction: {
        type: 'OPEN_COURSE',
        courseId: course.id,
        tab: 'quizzes',
        label: `Mở ${course.courseCode} › Quizzes`,
      },
    };
  }
}

export function normalizeText(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim();
}
