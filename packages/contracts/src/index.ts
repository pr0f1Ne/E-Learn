import { z } from 'zod';

export const serviceStatusSchema = z.object({
  status: z.enum(['ok', 'degraded']),
  service: z.string(),
  timestamp: z.iso.datetime(),
  dependencies: z.record(z.string(), z.enum(['up', 'down', 'not_checked'])).optional(),
});

export type ServiceStatus = z.infer<typeof serviceStatusSchema>;

export interface ApiError {
  code: string;
  message: string;
  fieldErrors?: Record<string, string[]>;
  requestId: string;
}

export const userRoleSchema = z.enum(['STUDENT', 'INSTRUCTOR', 'ADMIN']);
export const userStatusSchema = z.enum(['ACTIVE', 'LOCKED']);

export const registerRequestSchema = z
  .object({
    email: z.email().max(320),
    password: z.string().min(12).max(128),
  })
  .strict();

export const loginRequestSchema = z
  .object({
    email: z.email().max(320),
    password: z.string().min(1).max(128),
  })
  .strict();

export const adminUpdateUserSchema = z
  .object({
    role: userRoleSchema.optional(),
    status: userStatusSchema.optional(),
  })
  .strict()
  .refine((value) => value.role !== undefined || value.status !== undefined, {
    message: 'Cần cung cấp role hoặc status.',
  });

export type UserRole = z.infer<typeof userRoleSchema>;
export type UserStatus = z.infer<typeof userStatusSchema>;

export interface AuthUser {
  id: string;
  email: string;
  role: UserRole;
  status: UserStatus;
}

export interface AuthSessionResponse {
  user: AuthUser;
  csrfToken: string;
}

export const createCourseSchema = z
  .object({
    title: z.string().trim().min(1).max(240),
    slug: z
      .string()
      .trim()
      .min(1)
      .max(160)
      .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
    description: z.string().trim().max(4000).default(''),
    courseCode: z.string().trim().min(2).max(40).default('INT3306_1'),
    credits: z.number().int().min(1).max(10).default(3),
    maxStudents: z.number().int().min(1).max(500).default(60),
    dayOfWeek: z.number().int().min(2).max(7).optional().nullable(),
    startPeriod: z.number().int().min(1).max(12).optional().nullable(),
    endPeriod: z.number().int().min(1).max(12).optional().nullable(),
    room: z.string().trim().max(60).optional().nullable(),
    semesterId: z.string().uuid().optional().nullable(),
  })
  .strict()
  .superRefine((value, context) => {
    if (
      value.startPeriod !== undefined &&
      value.startPeriod !== null &&
      value.endPeriod !== undefined &&
      value.endPeriod !== null &&
      value.endPeriod < value.startPeriod
    ) {
      context.addIssue({
        code: 'custom',
        message: 'Tiết kết thúc phải lớn hơn hoặc bằng tiết bắt đầu.',
      });
    }
  });

export type CreateCourseInput = z.infer<typeof createCourseSchema>;

export interface CourseSummary {
  id: string;
  slug: string;
  title: string;
  description: string;
  status: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED' | 'SUSPENDED';
  courseCode?: string;
  credits?: number;
  maxStudents?: number;
  enrolledCount?: number;
  dayOfWeek?: number | null;
  startPeriod?: number | null;
  endPeriod?: number | null;
  room?: string | null;
  semesterId?: string | null;
  semesterCode?: string | null;
  semesterName?: string | null;
  instructorName?: string;
}

export const changeCourseStatusSchema = z
  .object({ status: z.enum(['PUBLISHED', 'ARCHIVED', 'SUSPENDED']) })
  .strict();

export const addModuleSchema = z.object({ title: z.string().trim().min(1).max(240) }).strict();
export const addLessonSchema = z
  .object({
    title: z.string().trim().min(1).max(240),
    type: z.enum(['VIDEO', 'PDF', 'QUIZ', 'ASSIGNMENT']),
    required: z.boolean(),
  })
  .strict();

export const initiateMediaUploadSchema = z
  .object({
    kind: z.enum(['VIDEO', 'PDF']),
    mimeType: z.enum(['video/mp4', 'application/pdf']),
    sizeBytes: z.number().int().positive(),
  })
  .strict()
  .superRefine((value, context) => {
    const maximum = value.kind === 'VIDEO' ? 500 * 1024 * 1024 : 50 * 1024 * 1024;
    if (value.mimeType !== (value.kind === 'VIDEO' ? 'video/mp4' : 'application/pdf')) {
      context.addIssue({ code: 'custom', message: 'Loại tệp không khớp học liệu.' });
    }
    if (value.sizeBytes > maximum) {
      context.addIssue({
        code: 'too_big',
        maximum,
        origin: 'number',
        inclusive: true,
        message: 'Tệp vượt quá dung lượng cho phép.',
      });
    }
  });

export const attachLessonMediaSchema = z
  .object({ assetId: z.uuid(), durationSec: z.number().int().positive().max(86_400).optional() })
  .strict();

export interface MediaUploadInitResponse {
  assetId: string;
  uploadUrl: string;
  objectKey: string;
  expiresAt: string;
}

export interface MediaAssetStatus {
  id: string;
  kind: 'VIDEO' | 'PDF';
  status: 'QUARANTINED' | 'PROCESSING' | 'READY' | 'FAILED';
  sizeBytes: number;
  mimeType: string;
}

export interface EnrollmentSummary {
  id: string;
  courseId: string;
  courseTitle: string;
  courseSlug: string;
  createdAt: string;
  courseCode?: string;
  credits?: number;
  dayOfWeek?: number | null;
  startPeriod?: number | null;
  endPeriod?: number | null;
  room?: string | null;
  semesterId?: string | null;
  semesterCode?: string | null;
  semesterName?: string | null;
  instructorName?: string;
}

export const progressEventSchema = z
  .object({
    eventId: z.uuid(),
    seq: z.number().int().positive(),
    kind: z.enum(['VIDEO_HEARTBEAT', 'PDF_COMPLETE']),
    startSec: z.number().finite().min(0).max(86_400).optional(),
    endSec: z.number().finite().positive().max(86_400).optional(),
    resumeSec: z.number().finite().min(0).max(86_400).optional(),
  })
  .strict()
  .superRefine((value, context) => {
    if (value.kind === 'VIDEO_HEARTBEAT') {
      if (
        value.startSec === undefined ||
        value.endSec === undefined ||
        value.resumeSec === undefined ||
        value.endSec <= value.startSec
      ) {
        context.addIssue({
          code: 'custom',
          message: 'Heartbeat video cần khoảng xem và vị trí tiếp tục.',
        });
      }
    }
  });

export interface PlaybackResponse {
  kind: 'VIDEO' | 'PDF';
  url: string;
  expiresAt: string;
  durationSec: number | null;
}

export interface CourseProgressResponse {
  courseId: string;
  completedRequired: number;
  totalRequired: number;
  percent: number;
  lessons: Array<{ lessonId: string; completed: boolean; resumePosition: number }>;
}

// ========================
// QUIZ & ASSESSMENT SCHEMAS (I4)
// ========================

export const quizOptionInputSchema = z.object({
  content: z.string().trim().min(1).max(500),
  isCorrect: z.boolean(),
  position: z.number().int().min(1),
}).strict();

export const quizQuestionInputSchema = z.object({
  prompt: z.string().trim().min(1).max(1000),
  position: z.number().int().min(1),
  points: z.number().int().min(1).max(100).default(10),
  options: z.array(quizOptionInputSchema).min(2).max(10),
}).strict();

export const configureQuizSchema = z.object({
  durationMinutes: z.number().int().min(1).max(180).default(15),
  maxAttempts: z.number().int().min(1).max(10).default(3),
  passScore: z.number().int().min(1).max(100).default(80),
  questions: z.array(quizQuestionInputSchema).min(1).max(50),
}).strict();

export type ConfigureQuizInput = z.infer<typeof configureQuizSchema>;

// Projection an toàn cho Student (KHÔNG chứa isCorrect)
export interface StudentQuizOption {
  id: string;
  content: string;
  position: number;
}

export interface StudentQuizQuestion {
  id: string;
  prompt: string;
  position: number;
  points: number;
  options: StudentQuizOption[];
}

export interface StudentQuizView {
  id: string;
  lessonId: string;
  durationMinutes: number;
  maxAttempts: number;
  passScore: number;
  questionsCount: number;
  attemptsUsed: number;
  canAttempt: boolean;
  questions?: StudentQuizQuestion[]; // có khi attempt đang diễn ra
}

export interface QuizAttemptView {
  id: string;
  quizId: string;
  attemptNo: number;
  status: 'IN_PROGRESS' | 'SUBMITTED' | 'EXPIRED';
  startedAt: string;
  deadlineAt: string;
  submittedAt: string | null;
  score: number | null;
  passed: boolean;
  answers: Record<string, string>; // questionId -> optionId
  questions: StudentQuizQuestion[];
}

export const saveQuizAnswerSchema = z.object({
  optionId: z.uuid(),
}).strict();

export type SaveQuizAnswerInput = z.infer<typeof saveQuizAnswerSchema>;

export interface QuizResultView {
  attemptId: string;
  quizId: string;
  attemptNo: number;
  status: 'SUBMITTED' | 'EXPIRED';
  score: number;
  passScore: number;
  passed: boolean;
  submittedAt: string;
}

// ========================
// ASSIGNMENT SCHEMAS (I5)
// ========================

export const configureAssignmentSchema = z.object({
  description: z.string().trim().min(1).max(5000),
  dueDate: z.string().datetime().optional().nullable(),
  maxScore: z.number().int().min(1).max(100).default(100),
  passScore: z.number().int().min(1).max(100).default(50),
}).strict();

export type ConfigureAssignmentInput = z.infer<typeof configureAssignmentSchema>;

export const submitAssignmentSchema = z.object({
  mediaAssetId: z.string().uuid().optional().nullable(),
  comment: z.string().trim().max(2000).default(''),
}).strict();

export type SubmitAssignmentInput = z.infer<typeof submitAssignmentSchema>;

export const gradeSubmissionSchema = z.object({
  score: z.number().int().min(0).max(100),
  feedback: z.string().trim().min(1).max(2000),
}).strict();

export type GradeSubmissionInput = z.infer<typeof gradeSubmissionSchema>;

export interface AssignmentDetailView {
  id: string;
  lessonId: string;
  description: string;
  dueDate: string | null;
  maxScore: number;
  passScore: number;
  hasSubmission?: boolean;
}

export interface SubmissionView {
  id: string;
  assignmentId: string;
  userId: string;
  userEmail?: string;
  revision: number;
  mediaAssetId: string | null;
  comment: string;
  submittedAt: string;
  score: number | null;
  feedback: string | null;
  gradedAt: string | null;
  graderId: string | null;
}

// ========================
// DASHBOARD SCHEMAS (I5)
// ========================

export interface StudentDashboardResponse {
  asOf: string;
  enrolledCoursesCount: number;
  completedLessonsCount: number;
  quizzesTakenCount: number;
  quizzesPassedCount: number;
  assignmentsSubmittedCount: number;
  assignmentsGradedCount: number;
  recentEnrollments: Array<{
    id: string;
    courseId: string;
    courseTitle: string;
    courseSlug: string;
    percent: number;
  }>;
}

export interface InstructorDashboardResponse {
  asOf: string;
  coursesCount: number;
  publishedCoursesCount: number;
  totalStudentsEnrolled: number;
  pendingSubmissionsCount: number;
  gradedSubmissionsCount: number;
  recentSubmissions: Array<{
    id: string;
    assignmentId: string;
    lessonTitle: string;
    courseTitle: string;
    studentEmail: string;
    revision: number;
    submittedAt: string;
  }>;
}

// ========================
// NOTIFICATION SCHEMAS (I5)
// ========================

export interface NotificationItem {
  id: string;
  userId: string;
  title: string;
  content: string;
  type: string;
  link: string | null;
  read: boolean;
  createdAt: string;
}

export interface NotificationListResponse {
  items: NotificationItem[];
  unreadCount: number;
}

// ========================
// ACADEMIC ANNOUNCEMENT SCHEMAS (U1)
// ========================

export const announcementCategorySchema = z.enum([
  'HOC_VU',
  'LICH_THI',
  'DANG_KY_HOC',
  'THONG_BAO_CHUNG',
]);

export type AnnouncementCategory = z.infer<typeof announcementCategorySchema>;

export const createAnnouncementSchema = z
  .object({
    title: z.string().trim().min(1).max(240),
    summary: z.string().trim().max(500).default(''),
    content: z.string().trim().min(1).max(10000),
    category: announcementCategorySchema.default('THONG_BAO_CHUNG'),
    pinned: z.boolean().default(false),
  })
  .strict();

export type CreateAnnouncementInput = z.infer<typeof createAnnouncementSchema>;

export interface AcademicAnnouncementView {
  id: string;
  title: string;
  summary: string;
  content: string;
  category: AnnouncementCategory;
  pinned: boolean;
  publishedAt: string;
}

export interface AnnouncementListResponse {
  items: AcademicAnnouncementView[];
}

// ========================
// ACADEMIC PROFILE & SEMESTER SCHEMAS (U2)
// ========================

export interface AcademicProfileView {
  id: string;
  email: string;
  role: UserRole;
  status: UserStatus;
  studentCode: string | null;
  fullName: string;
  cohort: string | null;
  department: string | null;
  createdAt: string;
}

export const updateProfileSchema = z
  .object({
    fullName: z.string().trim().max(160).optional(),
    cohort: z.string().trim().max(80).optional().nullable(),
    department: z.string().trim().max(160).optional().nullable(),
    studentCode: z.string().trim().max(32).optional().nullable(),
  })
  .strict();

export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;

export interface SemesterView {
  id: string;
  code: string;
  name: string;
  isCurrent: boolean;
  registrationOpen: boolean;
  startDate: string | null;
  endDate: string | null;
  coursesCount?: number;
}

export const createSemesterSchema = z
  .object({
    code: z
      .string()
      .trim()
      .min(3)
      .max(32)
      .regex(/^[A-Za-z0-9_-]+$/),
    name: z.string().trim().min(3).max(160),
    isCurrent: z.boolean().default(false),
    registrationOpen: z.boolean().default(true),
    startDate: z.string().datetime().optional().nullable(),
    endDate: z.string().datetime().optional().nullable(),
  })
  .strict();

export type CreateSemesterInput = z.infer<typeof createSemesterSchema>;

export const updateSemesterSchema = z
  .object({
    name: z.string().trim().min(3).max(160).optional(),
    isCurrent: z.boolean().optional(),
    registrationOpen: z.boolean().optional(),
    startDate: z.string().datetime().optional().nullable(),
    endDate: z.string().datetime().optional().nullable(),
  })
  .strict();

export type UpdateSemesterInput = z.infer<typeof updateSemesterSchema>;

// ========================
// ACADEMIC GRADEBOOK & TRANSCRIPT SCHEMAS (U4)
// ========================

export type LetterGrade = 'A+' | 'A' | 'B+' | 'B' | 'C+' | 'C' | 'D+' | 'D' | 'F';

export type AcademicStanding =
  | 'Xuất sắc'
  | 'Giỏi'
  | 'Khá'
  | 'Trung bình'
  | 'Yếu'
  | 'Chưa xếp loại';

export interface CourseGradeItem {
  courseId: string;
  courseCode: string;
  courseTitle: string;
  credits: number;
  semesterCode: string | null;
  semesterName: string | null;
  attendanceScore10: number; // Hệ 10 (trọng số 10%)
  assignmentScore10: number; // Hệ 10 (trọng số 30%)
  quizScore10: number; // Hệ 10 (trọng số 60%)
  finalScore10: number; // Hệ 10 làm tròn 1 chữ số thập phân
  letterGrade: LetterGrade;
  gpa4: number;
  passed: boolean;
}

export interface StudentTranscriptResponse {
  studentId: string;
  studentEmail: string;
  studentCode: string | null;
  fullName: string;
  cohort: string | null;
  department: string | null;
  totalRegisteredCredits: number;
  accumulatedCredits: number;
  cpa4: number;
  cpa10: number;
  academicStanding: AcademicStanding;
  courses: CourseGradeItem[];
}

export interface InstructorCourseGradebookRow {
  enrollmentId: string;
  studentId: string;
  studentCode: string | null;
  fullName: string;
  email: string;
  cohort: string | null;
  attendancePercent: number;
  attendanceScore10: number;
  assignmentScore10: number;
  quizScore10: number;
  finalScore10: number;
  letterGrade: LetterGrade;
  gpa4: number;
  passed: boolean;
}

export interface InstructorCourseGradebookResponse {
  courseId: string;
  courseCode: string;
  courseTitle: string;
  credits: number;
  semesterName: string | null;
  studentsCount: number;
  passedCount: number;
  rows: InstructorCourseGradebookRow[];
}





