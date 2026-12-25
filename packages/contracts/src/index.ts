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
    ownerId: z.string().uuid().optional().nullable(),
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

export interface HlsVariantInfo {
  label: string;
  resolution: string;
  bandwidthKbps: number;
  url: string;
}

export interface PlaybackResponse {
  kind: 'VIDEO' | 'PDF';
  url: string;
  expiresAt: string;
  durationSec: number | null;
  streamingMode?: 'HLS_ABR' | 'PROGRESSIVE_MP4';
  hlsMasterUrl?: string | null;
  variants?: HlsVariantInfo[];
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
  shuffleQuestions: z.boolean().default(true),
  shuffleOptions: z.boolean().default(true),
  requireFullscreen: z.boolean().default(true),
  maxViolations: z.number().int().min(1).max(10).default(3),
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
  shuffleQuestions?: boolean;
  shuffleOptions?: boolean;
  requireFullscreen?: boolean;
  maxViolations?: number;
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
  violationCount?: number;
  maxViolations?: number;
  requireFullscreen?: boolean;
  autoSubmittedByAntiCheat?: boolean;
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
  violationCount?: number;
  autoSubmittedByAntiCheat?: boolean;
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

// ========================
// TUITION & VIETQR PAYMENT SCHEMAS (U6)
// ========================

export type TuitionInvoiceStatus = 'UNPAID' | 'PARTIAL' | 'PAID';
export type PaymentTransactionStatus = 'PENDING' | 'COMPLETED' | 'FAILED' | 'EXPIRED';

export interface TuitionCourseLine {
  courseId: string;
  courseCode: string;
  courseTitle: string;
  credits: number;
  unitPrice: number;
  amount: number;
}

export interface TuitionPaymentView {
  id: string;
  transactionRef: string;
  amount: number;
  bankBin: string;
  bankName: string;
  accountNo: string;
  accountName: string;
  transferContent: string;
  qrImageUrl: string;
  status: PaymentTransactionStatus;
  paidAt: string | null;
  createdAt: string;
}

export interface TuitionInvoiceView {
  id: string;
  invoiceCode: string;
  semesterId: string;
  semesterCode: string;
  semesterName: string;
  totalCredits: number;
  creditUnitPrice: number;
  totalAmount: number;
  paidAmount: number;
  remainingAmount: number;
  status: TuitionInvoiceStatus;
  dueDate: string | null;
  paidAt: string | null;
  items: TuitionCourseLine[];
  payments: TuitionPaymentView[];
}

export interface StudentTuitionResponse {
  studentId: string;
  studentCode: string | null;
  fullName: string;
  cohort: string | null;
  totalDueAmount: number;
  totalPaidAmount: number;
  invoices: TuitionInvoiceView[];
}

export interface AdminTuitionInvoiceRow {
  invoiceId: string;
  invoiceCode: string;
  studentCode: string | null;
  studentName: string;
  studentEmail: string;
  semesterCode: string;
  totalCredits: number;
  totalAmount: number;
  paidAmount: number;
  remainingAmount: number;
  status: TuitionInvoiceStatus;
  paidAt: string | null;
}

export interface AdminTuitionSummaryResponse {
  totalInvoices: number;
  paidInvoicesCount: number;
  unpaidInvoicesCount: number;
  totalExpectedAmount: number;
  totalCollectedAmount: number;
  rows: AdminTuitionInvoiceRow[];
}

export const vietQrWebhookSchema = z
  .object({
    transactionRef: z.string().trim().min(4).max(64),
    amount: z.number().int().positive(),
    bankTransactionId: z.string().trim().max(120).optional(),
    paidAt: z.string().datetime().optional(),
  })
  .strict();

export type VietQrWebhookInput = z.infer<typeof vietQrWebhookSchema>;

// ========================
// CURRICULUM TREE (CN8 - UET) & PREREQUISITES SCHEMAS (U6)
// ========================

export type KnowledgeBlock =
  | 'GENERAL_EDUCATION'
  | 'FOUNDATION'
  | 'CORE_MAJOR'
  | 'ELECTIVE_MAJOR'
  | 'GRADUATION';

export type CurriculumCourseStatus = 'PASSED' | 'IN_PROGRESS' | 'AVAILABLE' | 'LOCKED';

export interface CurriculumCourseNode {
  id: string;
  subjectCode: string;
  title: string;
  credits: number;
  recommendedSemester: number;
  knowledgeBlock: KnowledgeBlock;
  isMandatory: boolean;
  prerequisiteCodes: string[];
  missingPrerequisites: Array<{ subjectCode: string; title: string }>;
  status: CurriculumCourseStatus;
  letterGrade: LetterGrade | null;
  gpa4: number | null;
  finalScore10: number | null;
  openCourseId: string | null;
  openCourseCode: string | null;
}

export interface CurriculumBlockSummary {
  block: KnowledgeBlock;
  label: string;
  totalCreditsInCurriculum: number;
  completedCredits: number;
  inProgressCredits: number;
}

export interface CurriculumTreeResponse {
  programCode: string;
  majorCode: string;
  programName: string;
  description: string;
  totalCreditsRequired: number;
  completedCredits: number;
  inProgressCredits: number;
  completionPercent: number;
  blocks: CurriculumBlockSummary[];
  courses: CurriculumCourseNode[];
}

// ========================
// EXAM PROCTORING & ANTI-CHEAT SCHEMAS (U7)
// ========================

export const proctorEventTypeSchema = z.enum([
  'TAB_HIDDEN',
  'WINDOW_BLUR',
  'FULLSCREEN_EXIT',
  'COPY_PASTE_BLOCKED',
  'DEVTOOLS_SHORTCUT',
]);

export type ProctorEventType = z.infer<typeof proctorEventTypeSchema>;

export const reportProctorEventSchema = z
  .object({
    eventType: proctorEventTypeSchema,
    details: z.string().trim().max(300).default(''),
  })
  .strict();

export type ReportProctorEventInput = z.infer<typeof reportProctorEventSchema>;

export interface ReportProctorEventResponse {
  violationCount: number;
  maxViolations: number;
  autoSubmitted: boolean;
  result?: QuizResultView;
}

export interface QuizStudentAttemptSummary {
  studentId: string;
  studentName: string;
  studentCode: string | null;
  studentEmail: string;
  attemptsUsed: number;
  maxAttempts: number;
  bestScore: number | null;
  passed: boolean;
  inProgress: boolean;
  totalViolations: number;
  lastSubmittedAt: string | null;
}

export interface QuizAttemptsOverviewResponse {
  quizId: string;
  lessonId: string;
  lessonTitle: string;
  maxAttempts: number;
  passScore: number;
  students: QuizStudentAttemptSummary[];
}

export interface ResetQuizAttemptsResponse {
  quizId: string;
  lessonId: string;
  studentId: string | null;
  deletedCount: number;
}

// ========================
// COURSE PEOPLE MANAGEMENT & ROLL CALL ATTENDANCE SCHEMAS (U9)
// ========================

export const addCourseStudentSchema = z
  .object({
    email: z.string().trim().toLowerCase().pipe(z.email().max(320)),
    fullName: z.string().trim().max(160).optional(),
  })
  .strict();

export type AddCourseStudentInput = z.infer<typeof addCourseStudentSchema>;

export const attendanceStatusSchema = z.enum(['PRESENT', 'LATE', 'EXCUSED', 'ABSENT']);
export type AttendanceStatus = z.infer<typeof attendanceStatusSchema>;

export const createAttendanceSessionSchema = z
  .object({
    title: z.string().trim().min(2).max(160),
    sessionDate: z.string().datetime().optional(),
  })
  .strict();

export type CreateAttendanceSessionInput = z.infer<typeof createAttendanceSessionSchema>;

export const saveAttendanceRecordsSchema = z
  .object({
    records: z
      .array(
        z
          .object({
            studentId: z.string().uuid(),
            status: attendanceStatusSchema,
            note: z.string().trim().max(240).default(''),
          })
          .strict(),
      )
      .min(1)
      .max(500),
  })
  .strict();

export type SaveAttendanceRecordsInput = z.infer<typeof saveAttendanceRecordsSchema>;

export interface AttendanceRecordView {
  studentId: string;
  studentName: string;
  studentCode: string | null;
  studentEmail: string;
  status: AttendanceStatus;
  note: string;
}

export interface AttendanceSessionView {
  id: string;
  courseId: string;
  title: string;
  sessionDate: string;
  presentCount: number;
  lateCount: number;
  excusedCount: number;
  absentCount: number;
  records: AttendanceRecordView[];
}

export interface StudentAttendanceSummary {
  studentId: string;
  studentName: string;
  studentCode: string | null;
  studentEmail: string;
  totalSessions: number;
  presentCount: number;
  lateCount: number;
  excusedCount: number;
  absentCount: number;
  attendanceScore10: number;
}

export interface CourseAttendanceResponse {
  courseId: string;
  canManage: boolean;
  sessions: AttendanceSessionView[];
  summaries: StudentAttendanceSummary[];
}








// ========================
// UET COURSES WORKSPACE SCHEMAS (U8)
// ========================

export interface CourseOutcomeItem {
  code: string;
  title: string;
  description: string;
  bloomLevel: string;
}

export interface CourseAnnouncementReplyView {
  id: string;
  authorId: string;
  authorName: string;
  authorRole: UserRole;
  content: string;
  createdAt: string;
}

export interface CourseAnnouncementView {
  id: string;
  courseId: string;
  authorId: string;
  authorName: string;
  authorRole: UserRole;
  title: string;
  content: string;
  createdAt: string;
  replies: CourseAnnouncementReplyView[];
}

export interface CourseDiscussionPostView {
  id: string;
  authorId: string;
  authorName: string;
  authorRole: UserRole;
  content: string;
  createdAt: string;
}

export interface CourseDiscussionView {
  id: string;
  courseId: string;
  authorId: string;
  authorName: string;
  authorRole: UserRole;
  title: string;
  content: string;
  pinned: boolean;
  createdAt: string;
  posts: CourseDiscussionPostView[];
}

export interface CourseModuleLinkView {
  id: string;
  moduleId: string;
  title: string;
  url: string;
  category: 'EXTERNAL_LINK' | 'COLLABORATION';
  position: number;
}

export interface CourseWorkspaceLessonItem {
  id: string;
  title: string;
  type: 'VIDEO' | 'PDF' | 'QUIZ' | 'ASSIGNMENT';
  required: boolean;
  position: number;
  hasMedia: boolean;
  mediaStatus: string | null;
}

export interface CourseWorkspaceModuleView {
  id: string;
  title: string;
  position: number;
  lessons: CourseWorkspaceLessonItem[];
  links: CourseModuleLinkView[];
}

export interface CourseWorkspaceResponse {
  course: CourseSummary;
  outcomes: CourseOutcomeItem[];
  recentAnnouncements: CourseAnnouncementView[];
  modules: CourseWorkspaceModuleView[];
}

export interface CoursePersonItem {
  id: string;
  fullName: string;
  email: string;
  studentCode: string | null;
  cohort: string | null;
  department: string | null;
  role: UserRole;
  enrolledAt: string | null;
}

export interface CourseFileItem {
  assetId: string;
  lessonId: string | null;
  lessonTitle: string | null;
  kind: 'VIDEO' | 'PDF';
  mimeType: string;
  sizeBytes: number;
  status: string;
  createdAt: string;
}

export interface StudentCourseNoteView {
  courseId: string;
  content: string;
  updatedAt: string | null;
}

export const createCourseAnnouncementSchema = z
  .object({
    title: z.string().trim().min(2).max(240),
    content: z.string().trim().min(2).max(10_000),
  })
  .strict();

export type CreateCourseAnnouncementInput = z.infer<typeof createCourseAnnouncementSchema>;

export const createTextReplySchema = z
  .object({
    content: z.string().trim().min(1).max(5_000),
  })
  .strict();

export type CreateTextReplyInput = z.infer<typeof createTextReplySchema>;

export const createDiscussionSchema = z
  .object({
    title: z.string().trim().min(2).max(240),
    content: z.string().trim().min(2).max(10_000),
    pinned: z.boolean().default(false),
  })
  .strict();

export type CreateDiscussionInput = z.infer<typeof createDiscussionSchema>;

export const createModuleLinkSchema = z
  .object({
    title: z.string().trim().min(2).max(240),
    url: z.string().trim().url().max(1000),
    category: z.enum(['EXTERNAL_LINK', 'COLLABORATION']).default('EXTERNAL_LINK'),
  })
  .strict();

export type CreateModuleLinkInput = z.infer<typeof createModuleLinkSchema>;

export const saveNotebookSchema = z
  .object({
    content: z.string().max(50_000),
  })
  .strict();

export type SaveNotebookInput = z.infer<typeof saveNotebookSchema>;

// ========================
// AI AGENT CHATBOT & FUNCTION CALLING SCHEMAS (U10)
// ========================

export const aiPortalSectionSchema = z.enum([
  'dashboard',
  'announcements',
  'courses',
  'registration',
  'timetable',
  'my-learning',
  'transcript',
  'curriculum',
  'tuition',
  'profile',
]);

export type AiPortalSection = z.infer<typeof aiPortalSectionSchema>;

export const aiCourseTabSchema = z.enum([
  'home',
  'announcements',
  'attendance',
  'assignments',
  'discussions',
  'grades',
  'people',
  'files',
  'syllabus',
  'outcomes',
  'quizzes',
  'modules',
  'collaborations',
  'notebook',
  'settings',
  'gift-moodle',
  'gift-qti',
]);

export type AiCourseTab = z.infer<typeof aiCourseTabSchema>;

export type AiUiAction =
  | { type: 'NAVIGATE_SECTION'; section: AiPortalSection; label: string }
  | { type: 'OPEN_COURSE'; courseId: string; tab?: AiCourseTab; label: string }
  | { type: 'OPEN_LESSON'; courseId: string; lessonId: string; label: string };

export const aiChatHistoryItemSchema = z
  .object({
    role: z.enum(['user', 'assistant']),
    content: z.string().trim().min(1).max(4000),
  })
  .strict();

export const aiChatRequestSchema = z
  .object({
    message: z.string().trim().min(1).max(2000),
    history: z.array(aiChatHistoryItemSchema).max(20).default([]),
    conversationId: z.string().uuid().optional().nullable(),
    currentCourseId: z.string().uuid().optional().nullable(),
  })
  .strict();

export type AiChatRequest = z.infer<typeof aiChatRequestSchema>;

export const aiConfirmActionSchema = z
  .object({
    confirmationId: z.string().uuid(),
    decision: z.enum(['CONFIRM', 'CANCEL']).default('CONFIRM'),
  })
  .strict();

export type AiConfirmActionInput = z.infer<typeof aiConfirmActionSchema>;

export interface AiToolExecutionView {
  toolName: string;
  args: Record<string, unknown>;
  status: 'SUCCESS' | 'NEEDS_CONFIRMATION' | 'ERROR';
  summary: string;
}

export interface AiCitationView {
  mediaAssetId: string;
  title: string;
  pageNumber?: number;
  excerpt: string;
}

export interface AiPendingConfirmationView {
  confirmationId?: string;
  expiresAt?: string;
  toolName: string;
  args: Record<string, unknown>;
  title: string;
  description: string;
}

export interface AiChatResponse {
  conversationId?: string;
  messageId?: string;
  reply: string;
  provider: 'GEMINI' | 'LOCAL_FALLBACK';
  model: string;
  toolCalls: AiToolExecutionView[];
  citations?: AiCitationView[];
  uiAction: AiUiAction | null;
  pendingConfirmation: AiPendingConfirmationView | null;
}

export interface AiConversationSummaryView {
  id: string;
  title: string;
  courseId: string | null;
  messageCount: number;
  updatedAt: string;
  createdAt: string;
}

export interface AiMessageView {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  provider: 'GEMINI' | 'LOCAL_FALLBACK' | null;
  model: string | null;
  toolCalls: AiToolExecutionView[];
  citations: AiCitationView[];
  uiAction: AiUiAction | null;
  createdAt: string;
}

export interface AiConversationDetailView {
  id: string;
  title: string;
  courseId: string | null;
  createdAt: string;
  updatedAt: string;
  messages: AiMessageView[];
  pendingConfirmation: AiPendingConfirmationView | null;
}

export type AiStreamEvent =
  | { type: 'meta'; conversationId: string; provider: 'GEMINI' | 'LOCAL_FALLBACK'; model: string }
  | { type: 'status'; message: string }
  | { type: 'tool'; toolCall: AiToolExecutionView }
  | { type: 'delta'; text: string }
  | { type: 'done'; response: AiChatResponse }
  | { type: 'error'; message: string };

export interface AiStatusResponse {
  provider: 'GEMINI' | 'LOCAL_FALLBACK';
  model: string;
  availableTools: string[];
}

export const aiGenerateGiftSchema = z
  .object({
    mediaAssetId: z.string().uuid().optional().nullable(),
    topic: z.string().trim().max(240).optional().default(''),
    questionCount: z.number().int().min(1).max(15).default(5),
  })
  .strict();

export type AiGenerateGiftInput = z.infer<typeof aiGenerateGiftSchema>;

export interface AiGenerateGiftResponse {
  giftText: string;
  questionCount: number;
  sourceTitle: string;
  provider: 'GEMINI' | 'LOCAL_FALLBACK';
}

export const aiGenerateQuizSchema = z
  .object({
    mediaAssetId: z.string().uuid().optional().nullable(),
    topic: z.string().trim().max(300).optional().default(''),
    questionCount: z.number().int().min(1).max(15).default(5),
    difficulty: z.enum(['EASY', 'MEDIUM', 'HARD']).default('MEDIUM'),
  })
  .strict();

export type AiGenerateQuizInput = z.infer<typeof aiGenerateQuizSchema>;

export interface AiGeneratedQuizOption {
  content: string;
  isCorrect: boolean;
}

export interface AiGeneratedQuizQuestion {
  prompt: string;
  points: number;
  options: AiGeneratedQuizOption[];
}

export interface AiGenerateQuizResponse {
  suggestedTitle: string;
  questions: AiGeneratedQuizQuestion[];
  sourceTitle: string;
  provider: 'GEMINI' | 'LOCAL_FALLBACK';
}

export interface InstructorQuizEditorView {
  quizId: string;
  lessonId: string;
  durationMinutes: number;
  maxAttempts: number;
  passScore: number;
  shuffleQuestions: boolean;
  shuffleOptions: boolean;
  requireFullscreen: boolean;
  maxViolations: number;
  questions: Array<{
    prompt: string;
    points: number;
    options: Array<{ content: string; isCorrect: boolean }>;
  }>;
}

export const aiSuggestGradeSchema = z
  .object({
    submissionId: z.string().uuid(),
    rubric: z.string().trim().max(2000).optional().default(''),
  })
  .strict();

export type AiSuggestGradeInput = z.infer<typeof aiSuggestGradeSchema>;

export interface AiGradeCriterionView {
  name: string;
  score: number;
  maxScore: number;
  comment: string;
}

export interface AiSuggestGradeResponse {
  suggestedScore: number;
  maxScore: number;
  feedback: string;
  criteria: AiGradeCriterionView[];
  provider: 'GEMINI' | 'LOCAL_FALLBACK';
}

export interface AiSummarizeDiscussionResponse {
  summary: string;
  keyQuestions: string[];
  postCount: number;
  provider: 'GEMINI' | 'LOCAL_FALLBACK';
}
