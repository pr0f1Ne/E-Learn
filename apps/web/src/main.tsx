import { StrictMode, useCallback, useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { createRoot } from 'react-dom/client';
import type {
  AiUiAction,
  ApiError,
  AuthSessionResponse,
  AuthUser,
  InstructorDashboardResponse,
  ServiceStatus,
  StudentDashboardResponse,
} from '@learnflow/contracts';
import './styles.css';
import { Courses } from './Courses';
import { MyLearning } from './MyLearning';
import { LearningPlayer } from './LearningPlayer';
import { NotificationBell } from './NotificationBell';
import { AcademicAnnouncements } from './AcademicAnnouncements';
import { AcademicProfile } from './AcademicProfile';
import { CourseRegistration } from './CourseRegistration';
import { Timetable } from './Timetable';
import { StudentTranscript } from './StudentTranscript';
import { TuitionPortal } from './TuitionPortal';
import { CurriculumTree } from './CurriculumTree';
import { AiAssistantWidget } from './AiAssistantWidget';
import {
  buildDocumentTitle,
  buildPath,
  parsePathname,
  syncBrowserUrl,
  type AuthMode,
  type CourseNavTab,
  type PortalSection,
} from './router';

const STUDENT_ONLY_SECTIONS = new Set<PortalSection>([
  'registration',
  'my-learning',
  'transcript',
  'curriculum',
]);

function App() {
  const initialRoute = parsePathname(
    typeof window !== 'undefined' ? window.location.pathname : '/',
  );
  const [apiState, setApiState] = useState<'loading' | 'online' | 'offline'>('loading');
  const [session, setSession] = useState<AuthSessionResponse | null>(null);
  const [authMode, setAuthMode] = useState<AuthMode>(initialRoute.authMode);
  const [checkingSession, setCheckingSession] = useState(true);
  const [activeSection, setActiveSection] = useState<PortalSection>(initialRoute.section);
  const [selectedSemester, setSelectedSemester] = useState('2026_1');
  const [learningCourseId, setLearningCourseId] = useState<string | null>(initialRoute.courseId);
  const [courseDeepLink, setCourseDeepLink] = useState<{
    tab?: CourseNavTab | null;
    lessonId?: string | null;
    key: number;
  }>({
    tab: initialRoute.tab,
    lessonId: initialRoute.lessonId,
    key: 0,
  });
  const [courseUrlState, setCourseUrlState] = useState<{
    tab: CourseNavTab | null;
    lessonId: string | null;
  }>({
    tab: initialRoute.tab,
    lessonId: initialRoute.lessonId,
  });

  const openCourse = useCallback((courseId: string, tab: CourseNavTab = 'home') => {
    setLearningCourseId(courseId);
    setCourseUrlState({ tab, lessonId: null });
    setCourseDeepLink((prev) => ({ tab, lessonId: null, key: prev.key + 1 }));
  }, []);

  const handleCourseRouteChange = useCallback(
    (next: { tab: CourseNavTab; lessonId: string | null }) => {
      setCourseUrlState((prev) =>
        prev.tab === next.tab && prev.lessonId === next.lessonId ? prev : next,
      );
    },
    [],
  );

  // Đồng bộ URL trình duyệt (HTML5 History API) & tiêu đề tab cho mọi màn hình / tab lớp / bài học
  useEffect(() => {
    if (checkingSession) return;
    if (session && session.user.role !== 'STUDENT' && STUDENT_ONLY_SECTIONS.has(activeSection)) {
      setActiveSection('dashboard');
      return;
    }
    const routeParams = {
      authenticated: Boolean(session),
      authMode,
      section: activeSection,
      courseId: session ? learningCourseId : null,
      tab: learningCourseId ? courseUrlState.tab : null,
      lessonId: learningCourseId ? courseUrlState.lessonId : null,
    };
    const nextPath = buildPath(routeParams);
    syncBrowserUrl(nextPath, 'push');
    document.title = buildDocumentTitle(routeParams);
  }, [
    checkingSession,
    session,
    authMode,
    activeSection,
    learningCourseId,
    courseUrlState.tab,
    courseUrlState.lessonId,
  ]);

  // Hỗ trợ nút Back / Forward của trình duyệt
  useEffect(() => {
    function onPopState() {
      const parsed = parsePathname(window.location.pathname);
      setAuthMode(parsed.authMode);
      setActiveSection(parsed.section);
      setLearningCourseId(parsed.courseId);
      setCourseUrlState({ tab: parsed.tab, lessonId: parsed.lessonId });
      setCourseDeepLink((prev) => ({
        tab: parsed.tab,
        lessonId: parsed.lessonId,
        key: prev.key + 1,
      }));
    }
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  function handleAiUiAction(action: AiUiAction) {
    if (action.type === 'NAVIGATE_SECTION') {
      if (
        session?.user.role !== 'STUDENT' &&
        (action.section === 'registration' ||
          action.section === 'my-learning' ||
          action.section === 'transcript' ||
          action.section === 'curriculum')
      ) {
        return;
      }
      setLearningCourseId(null);
      setActiveSection(action.section);
    } else if (action.type === 'OPEN_COURSE') {
      const targetTab = (action.tab ?? 'home') as CourseNavTab;
      setLearningCourseId(action.courseId);
      setCourseUrlState({ tab: targetTab, lessonId: null });
      setCourseDeepLink((prev) => ({
        tab: targetTab,
        lessonId: null,
        key: prev.key + 1,
      }));
    } else if (action.type === 'OPEN_LESSON') {
      setLearningCourseId(action.courseId);
      setCourseUrlState({ tab: null, lessonId: action.lessonId });
      setCourseDeepLink((prev) => ({
        tab: null,
        lessonId: action.lessonId,
        key: prev.key + 1,
      }));
    }
  }

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    void fetch('/api/v1/health/live', { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error('API unavailable');
        const body = (await response.json()) as ServiceStatus;
        if (active) setApiState(body.status === 'ok' ? 'online' : 'offline');
      })
      .catch((error: unknown) => {
        if (active && !(error instanceof DOMException && error.name === 'AbortError')) {
          setApiState('offline');
        }
      });

    void fetch('/api/v1/auth/me', { credentials: 'include', signal: controller.signal })
      .then(async (response) => {
        if (response.ok && active) setSession((await response.json()) as AuthSessionResponse);
      })
      .catch((error: unknown) => {
        if (!(error instanceof DOMException && error.name === 'AbortError')) throw error;
      })
      .finally(() => {
        if (active) setCheckingSession(false);
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, []);

  async function logout(): Promise<void> {
    if (!session) return;
    const response = await fetch('/api/v1/auth/logout', {
      method: 'POST',
      credentials: 'include',
      headers: { 'X-CSRF-Token': session.csrfToken },
    });
    if (response.ok) {
      setSession(null);
      setActiveSection('dashboard');
      setLearningCourseId(null);
    }
  }

  const roleBadgeLabel =
    session?.user.role === 'ADMIN'
      ? 'Phòng Đào tạo (Admin)'
      : session?.user.role === 'INSTRUCTOR'
        ? 'Giảng viên'
        : 'Sinh viên';

  return (
    <main className={session ? 'app authenticated portal-app' : 'app portal-guest-app'}>
      {/* TOP HEADER CHUẨN CỔNG ĐÀO TẠO ĐẠI HỌC */}
      <nav className="portal-topbar" aria-label="Điều hướng chính">
        <div className="portal-brand-group">
          <button
            className="brand portal-brand"
            type="button"
            onClick={() => {
              setActiveSection('dashboard');
              setLearningCourseId(null);
            }}
          >
            <span className="portal-crest" aria-hidden="true">
              UET
            </span>
            <div className="portal-brand-text">
              <strong>LEARNFLOW UNIVERSITY PORTAL</strong>
              <small>Cổng thông tin Đào tạo & Học tập số</small>
            </div>
          </button>

          {session && (
            <div className="portal-semester-selector">
              <label htmlFor="semester-select">Học kỳ:</label>
              <select
                id="semester-select"
                value={selectedSemester}
                onChange={(e) => setSelectedSemester(e.target.value)}
              >
                <option value="2026_1">Học kỳ I (2026 - 2027)</option>
                <option value="2025_2">Học kỳ II (2025 - 2026)</option>
              </select>
            </div>
          )}
        </div>

        <div className="nav-actions">
          <button
            className="text-button portal-top-link"
            type="button"
            onClick={() => {
              setLearningCourseId(null);
              setActiveSection('courses');
            }}
          >
            {session?.user.role === 'INSTRUCTOR' || session?.user.role === 'ADMIN'
              ? 'Quản lý Lớp học phần'
              : 'Khám phá khóa học'}
          </button>
          {session?.user.role === 'STUDENT' && (
            <button
              className="text-button portal-top-link"
              type="button"
              onClick={() => {
                setLearningCourseId(null);
                setActiveSection('my-learning');
              }}
            >
              Việc học
            </button>
          )}
          <div className={`status ${apiState}`} role="status">
            <i aria-hidden="true" />
            {apiState === 'loading'
              ? 'Đang kiểm tra hệ thống'
              : apiState === 'online'
                ? 'Cổng đào tạo trực tuyến'
                : 'Máy chủ chưa kết nối'}
          </div>
          {!checkingSession && !session && (
            <>
              <button
                className="text-button portal-top-link"
                type="button"
                onClick={() => {
                  setActiveSection('dashboard');
                  setAuthMode('login');
                }}
              >
                Đăng nhập
              </button>
              <button
                className="nav-primary"
                type="button"
                onClick={() => {
                  setActiveSection('dashboard');
                  setAuthMode('register');
                }}
              >
                Tạo tài khoản
              </button>
            </>
          )}
          {session && (
            <>
              <NotificationBell session={session} />
              <div className="portal-user-pill">
                <span className="portal-user-role">{roleBadgeLabel}</span>
                <span className="portal-user-email">{session.user.email}</span>
              </div>
              <button className="text-button portal-logout-btn" type="button" onClick={() => void logout()}>
                Đăng xuất
              </button>
            </>
          )}
        </div>
      </nav>

      {/* NẾU ĐÃ ĐĂNG NHẬP: BỐ CỤC LEFT SIDEBAR + WORKSPACE */}
      {session ? (
        <div className="portal-shell">
          <aside className="portal-sidebar" aria-label="Danh mục chức năng cổng đào tạo">
            <div className="portal-sidebar-group">
              <p className="portal-sidebar-heading">CHỨC NĂNG ĐÀO TẠO</p>
              <button
                type="button"
                className={
                  activeSection === 'dashboard' && !learningCourseId
                    ? 'portal-nav-item active'
                    : 'portal-nav-item'
                }
                onClick={() => {
                  setLearningCourseId(null);
                  setActiveSection('dashboard');
                }}
              >
                <span>🏛️</span> Tổng quan & Bảng điều khiển
              </button>

              <button
                type="button"
                className={
                  activeSection === 'announcements' && !learningCourseId
                    ? 'portal-nav-item active'
                    : 'portal-nav-item'
                }
                onClick={() => {
                  setLearningCourseId(null);
                  setActiveSection('announcements');
                }}
              >
                <span>📢</span> Bảng tin Phòng Đào tạo
              </button>

              <button
                type="button"
                className={
                  activeSection === 'courses' && !learningCourseId
                    ? 'portal-nav-item active'
                    : 'portal-nav-item'
                }
                onClick={() => {
                  setLearningCourseId(null);
                  setActiveSection('courses');
                }}
              >
                <span>📚</span>{' '}
                {session.user.role === 'INSTRUCTOR' || session.user.role === 'ADMIN'
                  ? 'Quản lý Lớp học phần'
                  : 'Danh mục Lớp học phần'}
              </button>

              {session.user.role === 'STUDENT' && (
                <button
                  type="button"
                  className={
                    activeSection === 'registration' && !learningCourseId
                      ? 'portal-nav-item active'
                      : 'portal-nav-item'
                  }
                  onClick={() => {
                    setLearningCourseId(null);
                    setActiveSection('registration');
                  }}
                >
                  <span>📝</span> Đăng ký Học phần (Tín chỉ)
                </button>
              )}

              {(session.user.role === 'STUDENT' || session.user.role === 'INSTRUCTOR') && (
                <button
                  type="button"
                  className={
                    activeSection === 'timetable' && !learningCourseId
                      ? 'portal-nav-item active'
                      : 'portal-nav-item'
                  }
                  onClick={() => {
                    setLearningCourseId(null);
                    setActiveSection('timetable');
                  }}
                >
                  <span>📅</span>{' '}
                  {session.user.role === 'INSTRUCTOR' ? 'Lịch Giảng dạy Tuần' : 'Thời khóa biểu Tuần'}
                </button>
              )}

              {session.user.role === 'STUDENT' && (
                <>
                  <button
                    type="button"
                    className={
                      activeSection === 'my-learning' || learningCourseId
                        ? 'portal-nav-item active'
                        : 'portal-nav-item'
                    }
                    onClick={() => {
                      setLearningCourseId(null);
                      setActiveSection('my-learning');
                    }}
                  >
                    <span>🎓</span> Lớp học phần của tôi (LMS)
                  </button>

                  <button
                    type="button"
                    className={
                      activeSection === 'transcript' && !learningCourseId
                        ? 'portal-nav-item active'
                        : 'portal-nav-item'
                    }
                    onClick={() => {
                      setLearningCourseId(null);
                      setActiveSection('transcript');
                    }}
                  >
                    <span>📊</span> Kết quả học tập (Bảng điểm)
                  </button>

                  <button
                    type="button"
                    className={
                      activeSection === 'curriculum' && !learningCourseId
                        ? 'portal-nav-item active'
                        : 'portal-nav-item'
                    }
                    onClick={() => {
                      setLearningCourseId(null);
                      setActiveSection('curriculum');
                    }}
                  >
                    <span>🌳</span> Chương trình Đào tạo (CN8)
                  </button>
                </>
              )}

              {(session.user.role === 'STUDENT' || session.user.role === 'ADMIN') && (
                <button
                  type="button"
                  className={
                    activeSection === 'tuition' && !learningCourseId
                      ? 'portal-nav-item active'
                      : 'portal-nav-item'
                  }
                  onClick={() => {
                    setLearningCourseId(null);
                    setActiveSection('tuition');
                  }}
                >
                  <span>💳</span>{' '}
                  {session.user.role === 'ADMIN'
                    ? 'Quản lý Học phí & VietQR'
                    : 'Học phí & Thanh toán VietQR'}
                </button>
              )}

              <button
                type="button"
                className={
                  activeSection === 'profile' && !learningCourseId
                    ? 'portal-nav-item active'
                    : 'portal-nav-item'
                }
                onClick={() => {
                  setLearningCourseId(null);
                  setActiveSection('profile');
                }}
              >
                <span>🪪</span>{' '}
                {session.user.role === 'ADMIN'
                  ? 'Hồ sơ & Quản lý Học kỳ'
                  : session.user.role === 'INSTRUCTOR'
                    ? 'Hồ sơ Giảng viên'
                    : 'Hồ sơ Sinh viên (MSSV)'}
              </button>
            </div>

            <div className="portal-sidebar-info">
              <p className="portal-sidebar-heading">THÔNG TIN HỌC VỤ</p>
              <div className="portal-academic-card">
                <strong>Năm học 2026 - 2027</strong>
                <span>Học kỳ I · Đang diễn ra</span>
                <hr />
                <small>Hệ thống đồng bộ quản lý đào tạo & đánh giá trực tuyến (Video, PDF, Quiz, Assignment).</small>
              </div>
            </div>
          </aside>

          <section className="portal-workspace">
            {learningCourseId ? (
              <LearningPlayer
                courseId={learningCourseId}
                session={session}
                initialTab={courseDeepLink.tab ?? null}
                initialLessonId={courseDeepLink.lessonId ?? null}
                deepLinkKey={courseDeepLink.key}
                onRouteChange={handleCourseRouteChange}
                onBack={() => {
                  setLearningCourseId(null);
                  setCourseUrlState({ tab: null, lessonId: null });
                  setCourseDeepLink((prev) => ({ tab: null, lessonId: null, key: prev.key + 1 }));
                }}
              />
            ) : activeSection === 'my-learning' && session.user.role === 'STUDENT' ? (
              <MyLearning
                onOpen={openCourse}
                onBack={() => setActiveSection('dashboard')}
              />
            ) : activeSection === 'courses' ? (
              <Courses
                session={session}
                onBack={() => setActiveSection('dashboard')}
                onOpenCourse={openCourse}
              />
            ) : activeSection === 'registration' && session.user.role === 'STUDENT' ? (
              <CourseRegistration session={session} onOpenCourse={openCourse} />
            ) : activeSection === 'timetable' ? (
              <Timetable
                session={session}
                onOpenCourse={openCourse}
                {...(session.user.role === 'STUDENT'
                  ? { onGoRegister: () => setActiveSection('registration') }
                  : {})}
              />
            ) : activeSection === 'announcements' ? (
              <AcademicAnnouncements session={session} />
            ) : activeSection === 'transcript' && session.user.role === 'STUDENT' ? (
              <StudentTranscript onOpenCourse={openCourse} />
            ) : activeSection === 'curriculum' && session.user.role === 'STUDENT' ? (
              <CurriculumTree
                onGoRegister={() => setActiveSection('registration')}
                onOpenCourse={openCourse}
              />
            ) : activeSection === 'tuition' ? (
              <TuitionPortal
                session={session}
                {...(session.user.role === 'STUDENT'
                  ? { onGoRegister: () => setActiveSection('registration') }
                  : {})}
              />
            ) : activeSection === 'profile' ? (
              <AcademicProfile session={session} />
            ) : (
              <RoleDashboard
                user={session.user}
                session={session}
                onNavigate={setActiveSection}
                onOpenCourse={openCourse}
              />
            )}
          </section>
        </div>
      ) : activeSection === 'courses' ? (
        <div className="portal-guest-container">
          <Courses session={null} onBack={() => setActiveSection('dashboard')} />
        </div>
      ) : (
        /* MÀN HÌNH CỔNG THÔNG TIN TRƯỚC KHI ĐĂNG NHẬP: 2 CỘT (BẢNG TIN ĐÀO TẠO + ĐĂNG NHẬP) */
        <div className="portal-guest-grid">
          <div className="portal-guest-main">
            <div className="portal-welcome-banner">
              <div>
                <p className="portal-banner-eyebrow">HỆ THỐNG QUẢN LÝ ĐÀO TẠO & HỌC TẬP TRỰC TUYẾN</p>
                <h1>Cổng thông tin Đào tạo Đại học LearnFlow</h1>
                <p>
                  Tra cứu kế hoạch học tập, đăng ký lớp học phần, truy cập học liệu số (Video/PDF),
                  làm bài kiểm tra trắc nghiệm (Quiz) và nộp bài tập lớn (Assignment) trên một nền tảng thống nhất.
                </p>
              </div>
              <div className="portal-banner-stats">
                <div>
                  <strong>Học kỳ I</strong>
                  <span>Năm học 2026 - 2027</span>
                </div>
                <div>
                  <strong>Trực tuyến</strong>
                  <span>Đào tạo & Khảo thí</span>
                </div>
              </div>
            </div>

            <AcademicAnnouncements session={null} compact={true} />
          </div>

          <aside className="portal-guest-AuthColumn">
            <AuthPanel mode={authMode} onModeChange={setAuthMode} onAuthenticated={setSession} />
          </aside>
        </div>
      )}
      {session && (
        <AiAssistantWidget
          session={session}
          currentCourseId={learningCourseId}
          onUiAction={handleAiUiAction}
        />
      )}
    </main>
  );
}

function AuthPanel({
  mode,
  onModeChange,
  onAuthenticated,
}: {
  mode: AuthMode;
  onModeChange: (mode: AuthMode) => void;
  onAuthenticated: (session: AuthSessionResponse) => void;
}) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      const response = await fetch(`/api/v1/auth/${mode}`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      if (!response.ok) {
        const body = (await response.json()) as ApiError;
        throw new Error(body.message);
      }
      onAuthenticated((await response.json()) as AuthSessionResponse);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Không thể kết nối đến máy chủ.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form className="auth-card portal-auth-card" onSubmit={(event) => void submit(event)}>
      <div className="portal-auth-header">
        <p className="auth-label">
          {mode === 'login' ? 'XÁC THỰC CỔNG ĐÀO TẠO' : 'ĐĂNG KÝ TÀI KHOẢN SINH VIÊN'}
        </p>
        <h2 id="auth-title">
          {mode === 'login' ? 'Đăng nhập Hệ thống' : 'Tạo tài khoản Sinh viên'}
        </h2>
        <p className="auth-intro">
          {mode === 'login'
            ? 'Sử dụng email học vụ được cấp để truy cập lớp học phần và bảng điểm.'
            : 'Tài khoản đăng ký mới mặc định mang vai trò Sinh viên.'}
        </p>
      </div>

      <label htmlFor="email">Email học vụ / Tài khoản</label>
      <input
        id="email"
        type="email"
        value={email}
        onChange={(event) => setEmail(event.target.value)}
        placeholder="student1@example.test"
        autoComplete="email"
        required
      />
      <label htmlFor="password">Mật khẩu</label>
      <div className="password-field">
        <input
          id="password"
          type={showPassword ? 'text' : 'password'}
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
          minLength={mode === 'register' ? 12 : 1}
          required
        />
        <button
          type="button"
          onClick={() => setShowPassword(!showPassword)}
          aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
        >
          {showPassword ? 'Ẩn' : 'Hiện'}
        </button>
      </div>
      {mode === 'register' && (
        <small className="password-hint">Mật khẩu có ít nhất 12 ký tự.</small>
      )}
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <button className="primary-button" type="submit" disabled={submitting}>
        {submitting ? 'Đang xử lý…' : mode === 'login' ? 'Đăng nhập Cổng đào tạo' : 'Tạo tài khoản Học viên'}
      </button>
      <button
        className="switch-button"
        type="button"
        onClick={() => onModeChange(mode === 'login' ? 'register' : 'login')}
      >
        {mode === 'login' ? 'Chưa có tài khoản? Đăng ký Sinh viên' : 'Đã có tài khoản? Đăng nhập'}
      </button>

      <div className="portal-login-guide">
        <strong>Hướng dẫn truy cập:</strong>
        <ul>
          <li>Sinh viên: <code>student1@example.test</code></li>
          <li>Giảng viên: <code>instructor1@example.test</code></li>
          <li>Phòng Đào tạo: <code>admin@example.test</code></li>
        </ul>
      </div>
    </form>
  );
}

function RoleDashboard({
  user,
  session,
  onNavigate,
  onOpenCourse,
}: {
  user: AuthUser;
  session: AuthSessionResponse;
  onNavigate: (section: PortalSection) => void;
  onOpenCourse: (courseId: string) => void;
}) {
  const [studentStats, setStudentStats] = useState<StudentDashboardResponse | null>(null);
  const [instructorStats, setInstructorStats] = useState<InstructorDashboardResponse | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    void (async () => {
      setLoading(true);
      try {
        if (user.role === 'STUDENT') {
          const res = await fetch('/api/v1/dashboard/student', { credentials: 'include' });
          if (res.ok) setStudentStats(await res.json());
        } else {
          const res = await fetch('/api/v1/dashboard/instructor', { credentials: 'include' });
          if (res.ok) setInstructorStats(await res.json());
        }
      } catch {
        // Fallback
      } finally {
        setLoading(false);
      }
    })();
  }, [user.role]);

  const content = {
    STUDENT: {
      label: 'CỔNG SINH VIÊN · STUDENT PORTAL',
      title: 'Tổng quan Học tập & Tiến độ Tín chỉ',
      description: 'Theo dõi các lớp học phần đã đăng ký, tiến độ học liệu, kết quả thi Quiz và bài tập lớn.',
    },
    INSTRUCTOR: {
      label: 'CỔNG GIẢNG VIÊN · FACULTY PORTAL',
      title: 'Quản lý Giảng dạy & Đánh giá Học phần',
      description: 'Quản lý đề cương lớp học phần, học liệu Video/PDF, ngân hàng câu hỏi Quiz và chấm điểm Assignment.',
    },
    ADMIN: {
      label: 'PHÒNG ĐÀO TẠO · ACADEMIC ADMINISTRATION',
      title: 'Trung tâm Quản trị Học vụ & Hệ thống',
      description: 'Quản lý thông báo đào tạo, kiểm duyệt lớp học phần, phân quyền giảng viên và giám sát vận hành.',
    },
  }[user.role];

  return (
    <section className="dashboard portal-dashboard">
      <div className="portal-dashboard-banner">
        <div>
          <p className="role-chip">{content.label}</p>
          <h1>{content.title}</h1>
          <p>{content.description}</p>
        </div>
        <div className="portal-QuickActions">
          {user.role === 'STUDENT' ? (
            <>
              <button
                type="button"
                className="primary-button"
                onClick={() => onNavigate('registration')}
              >
                📝 Đăng ký Học phần (Tín chỉ)
              </button>
              <button
                type="button"
                className="ghost-button"
                onClick={() => onNavigate('timetable')}
              >
                📅 Xem Thời khóa biểu
              </button>
              <button
                type="button"
                className="ghost-button"
                onClick={() => onNavigate('transcript')}
              >
                📊 Xem Bảng điểm CPA
              </button>
              <button
                type="button"
                className="ghost-button"
                onClick={() => onNavigate('curriculum')}
              >
                🌳 Cây CTĐT CN8
              </button>
              <button
                type="button"
                className="ghost-button"
                onClick={() => onNavigate('tuition')}
              >
                💳 Học phí VietQR
              </button>
            </>
          ) : user.role === 'INSTRUCTOR' ? (
            <>
              <button
                type="button"
                className="primary-button"
                onClick={() => onNavigate('courses')}
              >
                + Quản lý Lớp học phần & Sổ điểm
              </button>
              <button
                type="button"
                className="ghost-button"
                onClick={() => onNavigate('timetable')}
              >
                📅 Lịch Giảng dạy Tuần
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                className="primary-button"
                onClick={() => onNavigate('courses')}
              >
                📚 Quản lý Tất cả Lớp học phần
              </button>
              <button
                type="button"
                className="ghost-button"
                onClick={() => onNavigate('announcements')}
              >
                📢 Đăng Thông báo Học vụ
              </button>
              <button
                type="button"
                className="ghost-button"
                onClick={() => onNavigate('profile')}
              >
                🗓️ Quản lý Học kỳ & Cổng đăng ký
              </button>
            </>
          )}
        </div>
      </div>

      {loading ? (
        <p style={{ marginTop: '20px' }}>Đang nạp dữ liệu thống kê học vụ…</p>
      ) : user.role === 'STUDENT' && studentStats ? (
        <>
          <div className="dashboard-grid portal-stat-grid">
            <article>
              <span>LỚP HỌC PHẦN</span>
              <h2>Đã đăng ký</h2>
              <p className="portal-stat-number">{studentStats.enrolledCoursesCount}</p>
              <small>Lớp học phần trong kỳ</small>
            </article>
            <article>
              <span>CHUYÊN CẦN</span>
              <h2>Bài học hoàn tất</h2>
              <p className="portal-stat-number">{studentStats.completedLessonsCount}</p>
              <small>Video & tài liệu PDF đã học</small>
            </article>
            <article>
              <span>KHẢO THÍ (QUIZ)</span>
              <h2>Bài kiểm tra đạt</h2>
              <p className="portal-stat-number">
                {studentStats.quizzesPassedCount}/{studentStats.quizzesTakenCount}
              </p>
              <small>Lượt làm bài đạt chuẩn</small>
            </article>
            <article>
              <span>BÀI TẬP LỚN</span>
              <h2>Đã nộp & chấm</h2>
              <p className="portal-stat-number">
                {studentStats.assignmentsGradedCount}/{studentStats.assignmentsSubmittedCount}
              </p>
              <small>Bài tập đã có điểm</small>
            </article>
          </div>

          {studentStats.recentEnrollments?.length > 0 && (
            <div className="portal-table-card">
              <div className="portal-table-header">
                <h3>Tiến độ các Lớp học phần đang theo học</h3>
                <button
                  type="button"
                  className="portal-link-btn"
                  onClick={() => onNavigate('my-learning')}
                >
                  Xem toàn bộ lớp học →
                </button>
              </div>
              <table className="portal-data-table">
                <thead>
                  <tr>
                    <th>Mã định danh</th>
                    <th>Tên lớp học phần</th>
                    <th>Tiến độ học liệu</th>
                    <th>Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  {studentStats.recentEnrollments.map((c) => (
                    <tr key={c.id}>
                      <td>
                        <code>{c.courseSlug.toUpperCase()}</code>
                      </td>
                      <td>
                        <strong>{c.courseTitle}</strong>
                      </td>
                      <td>
                        <div className="portal-progress-cell">
                          <div className="portal-progress-bar">
                            <div style={{ width: `${c.percent}%` }} />
                          </div>
                          <span>{c.percent}%</span>
                        </div>
                      </td>
                      <td>
                        <button
                          type="button"
                          className="primary-button"
                          style={{ padding: '6px 12px', fontSize: '12px' }}
                          onClick={() => onOpenCourse(c.courseId)}
                        >
                          Vào học
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      ) : instructorStats ? (
        <>
          <div className="dashboard-grid portal-stat-grid">
            <article>
              <span>HỌC PHẦN PHỤ TRÁCH</span>
              <h2>Lớp học phần</h2>
              <p className="portal-stat-number">
                {instructorStats.publishedCoursesCount}/{instructorStats.coursesCount}
              </p>
              <small>Đã xuất bản / Tổng số lớp</small>
            </article>
            <article>
              <span>SĨ SỐ SINH VIÊN</span>
              <h2>Tổng lượt đăng ký</h2>
              <p className="portal-stat-number">{instructorStats.totalStudentsEnrolled}</p>
              <small>Sinh viên đang theo học</small>
            </article>
            <article>
              <span>CHỜ CHẤM ĐIỂM</span>
              <h2>Bài tập mới nộp</h2>
              <p className="portal-stat-number" style={{ color: '#dc2626' }}>
                {instructorStats.pendingSubmissionsCount}
              </p>
              <small>Cần giảng viên chấm & nhận xét</small>
            </article>
            <article>
              <span>ĐÃ HOÀN TẤT CHẤM</span>
              <h2>Bài tập đã trả điểm</h2>
              <p className="portal-stat-number" style={{ color: '#16a34a' }}>
                {instructorStats.gradedSubmissionsCount}
              </p>
              <small>Đã công bố kết quả</small>
            </article>
          </div>

          {instructorStats.recentSubmissions?.length > 0 && (
            <div className="portal-table-card">
              <h3>Danh sách bài nộp mới của Sinh viên cần chấm điểm</h3>
              <table className="portal-data-table">
                <thead>
                  <tr>
                    <th>Sinh viên</th>
                    <th>Lớp học phần</th>
                    <th>Bài tập</th>
                    <th>Phiên bản</th>
                    <th>Thời gian nộp</th>
                    <th>Trạng thái</th>
                  </tr>
                </thead>
                <tbody>
                  {instructorStats.recentSubmissions.map((s) => (
                    <tr key={s.id}>
                      <td>
                        <strong>{s.studentEmail}</strong>
                      </td>
                      <td>{s.courseTitle}</td>
                      <td>{s.lessonTitle}</td>
                      <td>v{s.revision}</td>
                      <td>{new Date(s.submittedAt).toLocaleString('vi-VN')}</td>
                      <td>
                        <span className="portal-status-pending">Chờ chấm điểm</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      ) : null}

      <div style={{ marginTop: '28px' }}>
        <AcademicAnnouncements session={session} compact={true} />
      </div>
    </section>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
