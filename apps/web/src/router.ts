export type AuthMode = 'login' | 'register';

export type PortalSection =
  | 'dashboard'
  | 'announcements'
  | 'courses'
  | 'registration'
  | 'timetable'
  | 'my-learning'
  | 'transcript'
  | 'curriculum'
  | 'tuition'
  | 'profile';

export type CourseNavTab =
  | 'home'
  | 'announcements'
  | 'attendance'
  | 'assignments'
  | 'discussions'
  | 'grades'
  | 'people'
  | 'files'
  | 'syllabus'
  | 'outcomes'
  | 'quizzes'
  | 'modules'
  | 'collaborations'
  | 'notebook'
  | 'settings'
  | 'gift-moodle'
  | 'gift-qti';

const PORTAL_SECTIONS = new Set<PortalSection>([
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

const COURSE_TABS = new Set<CourseNavTab>([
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

const SECTION_TITLES: Record<PortalSection, string> = {
  dashboard: 'Tổng quan & Bảng điều khiển',
  announcements: 'Bảng tin Phòng Đào tạo',
  courses: 'Lớp học phần',
  registration: 'Đăng ký Học phần (Tín chỉ)',
  timetable: 'Thời khóa biểu Tuần',
  'my-learning': 'Lớp học phần của tôi (LMS)',
  transcript: 'Kết quả học tập (Bảng điểm CPA)',
  curriculum: 'Chương trình Đào tạo CN8',
  tuition: 'Học phí & Thanh toán VietQR',
  profile: 'Hồ sơ & Học kỳ',
};

const TAB_TITLES: Record<CourseNavTab, string> = {
  home: 'Trang chủ lớp',
  announcements: 'Thông báo lớp',
  attendance: 'Điểm danh Roll Call',
  assignments: 'Bài tập Assignment',
  discussions: 'Thảo luận lớp',
  grades: 'Sổ điểm lớp',
  people: 'Danh sách sinh viên',
  files: 'Tài liệu PDF & Files',
  syllabus: 'Đề cương môn học',
  outcomes: 'Chuẩn đầu ra',
  quizzes: 'Bài kiểm tra Quiz',
  modules: 'Chương & Bài giảng',
  collaborations: 'Nhóm thực hành',
  notebook: 'Class Notebook',
  settings: 'Cài đặt lớp học',
  'gift-moodle': 'Convert GIFT Moodle',
  'gift-qti': 'GIFT to QTI 2.1',
};

export interface ParsedRoute {
  section: PortalSection;
  courseId: string | null;
  tab: CourseNavTab | null;
  lessonId: string | null;
  authMode: AuthMode;
}

export function parsePathname(pathname: string): ParsedRoute {
  const cleaned = pathname.replace(/\/+$/, '') || '/';
  const parts = cleaned.split('/').filter(Boolean);

  if (parts.length === 0 || parts[0] === 'dashboard') {
    return { section: 'dashboard', courseId: null, tab: null, lessonId: null, authMode: 'login' };
  }

  if (parts[0] === 'login') {
    return { section: 'dashboard', courseId: null, tab: null, lessonId: null, authMode: 'login' };
  }

  if (parts[0] === 'register') {
    return {
      section: 'dashboard',
      courseId: null,
      tab: null,
      lessonId: null,
      authMode: 'register',
    };
  }

  // Chi tiết lớp học phần:
  // /courses/:courseId
  // /courses/:courseId/:tab
  // /courses/:courseId/lessons/:lessonId
  if (parts[0] === 'courses' && parts.length >= 2) {
    const courseId = decodeURIComponent(parts[1]!);
    if (parts[2] === 'lessons' && parts[3]) {
      return {
        section: 'courses',
        courseId,
        tab: null,
        lessonId: decodeURIComponent(parts[3]),
        authMode: 'login',
      };
    }
    const maybeTab = parts[2] as CourseNavTab | undefined;
    const validTab = maybeTab && COURSE_TABS.has(maybeTab) ? maybeTab : 'home';
    return {
      section: 'courses',
      courseId,
      tab: validTab,
      lessonId: null,
      authMode: 'login',
    };
  }

  // Hỗ trợ /curriculum và /curriculum/cn8
  if (parts[0] === 'curriculum') {
    return { section: 'curriculum', courseId: null, tab: null, lessonId: null, authMode: 'login' };
  }

  const candidate = parts[0] as PortalSection;
  if (PORTAL_SECTIONS.has(candidate)) {
    return { section: candidate, courseId: null, tab: null, lessonId: null, authMode: 'login' };
  }

  return { section: 'dashboard', courseId: null, tab: null, lessonId: null, authMode: 'login' };
}

export function buildPath(params: {
  authenticated: boolean;
  authMode: AuthMode;
  section: PortalSection;
  courseId: string | null;
  tab?: CourseNavTab | null;
  lessonId?: string | null;
}): string {
  if (!params.authenticated) {
    if (params.section === 'courses') return '/courses';
    return params.authMode === 'register' ? '/register' : '/login';
  }

  if (params.courseId) {
    const encodedCourse = encodeURIComponent(params.courseId);
    if (params.lessonId) {
      return `/courses/${encodedCourse}/lessons/${encodeURIComponent(params.lessonId)}`;
    }
    if (params.tab && params.tab !== 'home') {
      return `/courses/${encodedCourse}/${params.tab}`;
    }
    return `/courses/${encodedCourse}`;
  }

  if (params.section === 'curriculum') return '/curriculum/cn8';
  return `/${params.section}`;
}

export function buildDocumentTitle(params: {
  authenticated: boolean;
  authMode: AuthMode;
  section: PortalSection;
  courseId: string | null;
  tab?: CourseNavTab | null;
  lessonId?: string | null;
}): string {
  if (!params.authenticated) {
    if (params.section === 'courses') return 'Danh mục Lớp học phần — LearnFlow';
    return params.authMode === 'register' ? 'Đăng ký Sinh viên — LearnFlow' : 'Đăng nhập — LearnFlow';
  }

  if (params.courseId) {
    if (params.lessonId) return 'Bài học & Đánh giá — LearnFlow LMS';
    const tabLabel = params.tab ? TAB_TITLES[params.tab] : 'Không gian lớp học phần';
    return `${tabLabel} — LearnFlow LMS`;
  }

  return `${SECTION_TITLES[params.section]} — LearnFlow`;
}

export function syncBrowserUrl(path: string, mode: 'push' | 'replace' = 'push'): void {
  if (typeof window === 'undefined') return;
  if (window.location.pathname === path) return;
  if (mode === 'replace') {
    window.history.replaceState(null, '', path);
  } else {
    window.history.pushState(null, '', path);
  }
}
