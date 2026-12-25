import { useCallback, useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import type {
  ApiError,
  AuthSessionResponse,
  CourseSummary,
  EnrollmentSummary,
  SemesterView,
} from '@learnflow/contracts';
import { CourseDetail } from './CourseDetail';
import { LearningPlayer } from './LearningPlayer';

export function formatClassSchedule(course: CourseSummary): string {
  if (!course.dayOfWeek || !course.startPeriod || !course.endPeriod) {
    return 'Học trực tuyến (Tự chọn)';
  }
  const dayLabel = course.dayOfWeek === 8 ? 'Chủ nhật' : `Thứ ${course.dayOfWeek}`;
  return `${dayLabel} (Tiết ${course.startPeriod} - ${course.endPeriod})`;
}

function buildAutoCourseSlug(courseCode: string, title: string): string {
  const base = `${courseCode} ${title}`
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 120);
  const suffix = Date.now().toString(36).slice(-5);
  return base ? `${base}-${suffix}` : `course-${suffix}`;
}

export function Courses({
  session,
  onBack,
  onOpenCourse,
}: {
  session: AuthSessionResponse | null;
  onBack: () => void;
  onOpenCourse?: (courseId: string) => void;
}) {
  const isAdmin = session?.user.role === 'ADMIN';
  const isStaff = session?.user.role === 'INSTRUCTOR' || isAdmin;
  const [courses, setCourses] = useState<CourseSummary[]>([]);
  const [enrolledIds, setEnrolledIds] = useState<Set<string>>(new Set());
  const [semesters, setSemesters] = useState<SemesterView[]>([]);
  const [query, setQuery] = useState('');
  const [term, setTerm] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [courseCode, setCourseCode] = useState('INT3306_1');
  const [credits, setCredits] = useState(3);
  const [maxStudents, setMaxStudents] = useState(60);
  const [dayOfWeek, setDayOfWeek] = useState('2');
  const [startPeriod, setStartPeriod] = useState('1');
  const [endPeriod, setEndPeriod] = useState('3');
  const [room, setRoom] = useState('302-G2');
  const [semesterId, setSemesterId] = useState('');
  const [instructors, setInstructors] = useState<
    Array<{ id: string; fullName: string; email: string; studentCode: string | null }>
  >([]);
  const [ownerId, setOwnerId] = useState('');
  const [saving, setSaving] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const url = isStaff
        ? '/api/v1/courses/mine'
        : `/api/v1/courses?q=${encodeURIComponent(term)}`;
      const [response, semRes, enrollRes, instRes] = await Promise.all([
        fetch(url, { credentials: 'include' }),
        fetch('/api/v1/semesters', { credentials: 'include' }),
        session?.user.role === 'STUDENT'
          ? fetch('/api/v1/courses/enrollments/mine', { credentials: 'include' })
          : Promise.resolve(null),
        isAdmin
          ? fetch('/api/v1/admin/users?role=INSTRUCTOR', { credentials: 'include' })
          : Promise.resolve(null),
      ]);
      if (!response.ok) throw new Error('Không thể tải danh sách khóa học.');
      setCourses((await response.json()) as CourseSummary[]);
      if (enrollRes && enrollRes.ok) {
        const myEnrollments = (await enrollRes.json()) as EnrollmentSummary[];
        setEnrolledIds(new Set(myEnrollments.map((item) => item.courseId)));
      }
      if (instRes && instRes.ok) {
        const instList = (await instRes.json()) as Array<{
          id: string;
          fullName: string;
          email: string;
          studentCode: string | null;
        }>;
        setInstructors(instList);
        if (instList[0] && !ownerId) {
          setOwnerId(instList[0].id);
        }
      }
      if (semRes.ok) {
        const semList = (await semRes.json()) as SemesterView[];
        setSemesters(semList);
        const current = semList.find((s) => s.isCurrent) ?? semList[0];
        if (current && !semesterId) {
          setSemesterId(current.id);
        }
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Không thể kết nối đến máy chủ.');
    } finally {
      setLoading(false);
    }
  }, [isAdmin, isStaff, ownerId, session?.user.role, term, semesterId]);

  useEffect(() => {
    void load();
  }, [load]);

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!session) return;
    setSaving(true);
    setError('');
    try {
      const response = await fetch('/api/v1/courses', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': session.csrfToken },
        body: JSON.stringify({
          title,
          slug: buildAutoCourseSlug(courseCode.trim() || 'INT3306_1', title),
          description,
          courseCode: courseCode.trim() || 'INT3306_1',
          credits: Number(credits) || 3,
          maxStudents: Number(maxStudents) || 60,
          dayOfWeek: dayOfWeek ? Number(dayOfWeek) : null,
          startPeriod: startPeriod ? Number(startPeriod) : null,
          endPeriod: endPeriod ? Number(endPeriod) : null,
          room: room.trim() || null,
          semesterId: semesterId || null,
          ...(ownerId ? { ownerId } : {}),
        }),
      });
      if (!response.ok) {
        const body = (await response.json()) as ApiError;
        throw new Error(body.message);
      }
      setTitle('');
      setDescription('');
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Không thể tạo khóa học.');
    } finally {
      setSaving(false);
    }
  }

  const statuses: Record<CourseSummary['status'], string> = {
    DRAFT: 'Bản nháp',
    PUBLISHED: 'Đã xuất bản',
    ARCHIVED: 'Đã lưu trữ',
    SUSPENDED: 'Đã tạm ngưng',
  };
  if (selected) {
    if (session && (isStaff || enrolledIds.has(selected))) {
      return (
        <LearningPlayer
          courseId={selected}
          session={session}
          onBack={() => {
            setSelected(null);
            void load();
          }}
        />
      );
    }
    return (
      <CourseDetail
        courseId={selected}
        session={session}
        onBack={() => {
          setSelected(null);
          void load();
        }}
      />
    );
  }
  return (
    <section className="courses-page">
      <div className="courses-heading">
        <div>
          <p className="eyebrow">
            LEARNFLOW ·{' '}
            {session?.user.role === 'ADMIN'
              ? 'PHÒNG ĐÀO TẠO (ADMIN)'
              : isStaff
                ? 'GIẢNG VIÊN'
                : 'DANH MỤC ĐÀO TẠO'}
          </p>
          <h1>
            {session?.user.role === 'ADMIN'
              ? 'Quản lý Toàn bộ Lớp học phần'
              : isStaff
                ? 'Quản lý Lớp học phần phụ trách'
                : 'Danh mục Lớp học phần mở trong kỳ'}
          </h1>
          <p>
            {isStaff
              ? 'Truy cập không gian UET Courses (Announcements, Attendance, Quizzes, Assignments, People, Files) và thiết lập học liệu cho lớp học phần.'
              : 'Tra cứu mã lớp học phần, số tín chỉ, giảng viên giảng dạy, thời khóa biểu và giảng đường.'}
          </p>
        </div>
        <button className="switch-button" type="button" onClick={onBack}>
          ← Quay lại
        </button>
      </div>
      {isAdmin ? (
        <form className="course-form" onSubmit={(event) => void create(event)}>
          <h2>Tạo bản nháp khóa học / Lớp học phần</h2>
          <div className="portal-form-row">
            <div>
              <label htmlFor="course-code">Mã lớp học phần (VD: INT3306_1)</label>
              <input
                id="course-code"
                value={courseCode}
                onChange={(event) => setCourseCode(event.target.value)}
                required
                maxLength={40}
              />
            </div>
            <div>
              <label htmlFor="course-title">Tên học phần</label>
              <input
                id="course-title"
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                required
                maxLength={240}
              />
            </div>
          </div>

          <div className="portal-form-row">
            <div>
              <label htmlFor="course-credits">Số tín chỉ (1 - 10 TC)</label>
              <input
                id="course-credits"
                type="number"
                min={1}
                max={10}
                value={credits}
                onChange={(event) => setCredits(Number(event.target.value))}
                required
              />
            </div>
            <div>
              <label htmlFor="course-max-students">Sĩ số tối đa</label>
              <input
                id="course-max-students"
                type="number"
                min={1}
                max={500}
                value={maxStudents}
                onChange={(event) => setMaxStudents(Number(event.target.value))}
                required
              />
            </div>
          </div>

          <div className="portal-form-row">
            <div>
              <label htmlFor="course-day">Thứ trong tuần</label>
              <select
                id="course-day"
                value={dayOfWeek}
                onChange={(event) => setDayOfWeek(event.target.value)}
              >
                <option value="2">Thứ 2</option>
                <option value="3">Thứ 3</option>
                <option value="4">Thứ 4</option>
                <option value="5">Thứ 5</option>
                <option value="6">Thứ 6</option>
                <option value="7">Thứ 7</option>
              </select>
            </div>
            <div>
              <label htmlFor="course-start-period">Tiết bắt đầu (1 - 12)</label>
              <input
                id="course-start-period"
                type="number"
                min={1}
                max={12}
                value={startPeriod}
                onChange={(event) => setStartPeriod(event.target.value)}
              />
            </div>
            <div>
              <label htmlFor="course-end-period">Tiết kết thúc (1 - 12)</label>
              <input
                id="course-end-period"
                type="number"
                min={1}
                max={12}
                value={endPeriod}
                onChange={(event) => setEndPeriod(event.target.value)}
              />
            </div>
            <div>
              <label htmlFor="course-room">Phòng học / Giảng đường</label>
              <input
                id="course-room"
                value={room}
                onChange={(event) => setRoom(event.target.value)}
                placeholder="302-G2"
                maxLength={60}
              />
            </div>
          </div>

          <div className="portal-form-row">
            {semesters.length > 0 && (
              <div>
                <label htmlFor="course-semester">Học kỳ áp dụng</label>
                <select
                  id="course-semester"
                  value={semesterId}
                  onChange={(event) => setSemesterId(event.target.value)}
                >
                  {semesters.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.code})
                    </option>
                  ))}
                </select>
              </div>
            )}
            {instructors.length > 0 && (
              <div>
                <label htmlFor="course-owner">Giảng viên phụ trách</label>
                <select
                  id="course-owner"
                  value={ownerId}
                  onChange={(event) => setOwnerId(event.target.value)}
                >
                  {instructors.map((inst) => (
                    <option key={inst.id} value={inst.id}>
                      {inst.fullName || inst.email} ({inst.studentCode || 'GV'})
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          <label htmlFor="course-description">Mô tả đề cương học phần</label>
          <textarea
            id="course-description"
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            maxLength={4000}
            rows={3}
          />
          <button className="primary-button" disabled={saving} type="submit">
            {saving ? 'Đang tạo…' : 'Tạo bản nháp'}
          </button>
          <small>Lớp học phần mới là bản nháp và chưa hiển thị công khai trên cổng đăng ký.</small>
        </form>
      ) : isStaff ? (
        <div className="portal-empty-box" style={{ marginBottom: '16px' }}>
          <strong>Phân quyền Giảng viên:</strong> Bạn chỉ có thể xem và quản lý các lớp học phần
          do Phòng Đào tạo phân công phụ trách. Bấm <strong>Xem chi tiết</strong> ở từng lớp bên
          dưới để tạo <strong>Quiz</strong>, <strong>Assignment</strong>, điểm danh và chấm điểm cho
          sinh viên.
        </div>
      ) : (
        <form
          className="course-search"
          onSubmit={(event) => {
            event.preventDefault();
            setTerm(query.trim());
          }}
        >
          <label htmlFor="course-search">Tra cứu lớp học phần (theo mã môn hoặc tên học phần)</label>
          <div>
            <input
              id="course-search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              maxLength={100}
              placeholder="Ví dụ: INT3306 hoặc Phát triển ứng dụng Web"
            />
            <button className="primary-button" type="submit">
              Tìm kiếm
            </button>
          </div>
        </form>
      )}
      {error && (
        <div className="form-error" role="alert">
          {error}{' '}
          <button className="text-button" type="button" onClick={() => void load()}>
            Thử lại
          </button>
        </div>
      )}
      {loading ? (
        <p role="status">Đang tải danh sách lớp học phần…</p>
      ) : !error && courses.length === 0 ? (
        <div className="course-empty">
          <h2>Chưa có lớp học phần</h2>
          <p>
            {isStaff
              ? 'Hãy tạo bản nháp đầu tiên của bạn.'
              : 'Chưa tìm thấy lớp học phần được xuất bản phù hợp.'}
          </p>
        </div>
      ) : (
        <>
          {/* BẢNG DANH SÁCH LỚP HỌC PHẦN CHUẨN ĐẠI HỌC */}
          <div className="portal-table-card" style={{ marginBottom: '20px' }}>
            <div className="portal-table-header">
              <h3>Bảng Kế hoạch Lớp học phần ({courses.length} lớp)</h3>
            </div>
            <table className="portal-data-table">
              <thead>
                <tr>
                  <th>Mã LHP</th>
                  <th>Tên học phần</th>
                  <th>Số TC</th>
                  <th>Giảng viên</th>
                  <th>Thời khóa biểu</th>
                  <th>Giảng đường</th>
                  <th>Sĩ số</th>
                  <th>Trạng thái</th>
                  <th>Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {courses.map((course) => (
                  <tr key={course.id}>
                    <td>
                      <code>{course.courseCode || 'INT3306_1'}</code>
                    </td>
                    <td>
                      <strong>{course.title}</strong>
                      <div>
                        <small style={{ color: '#64748b' }}>/{course.slug}</small>
                      </div>
                    </td>
                    <td>
                      <strong>{course.credits ?? 3}</strong> TC
                    </td>
                    <td>{course.instructorName || 'Giảng viên'}</td>
                    <td>{formatClassSchedule(course)}</td>
                    <td>{course.room || 'Trực tuyến'}</td>
                    <td>
                      <strong>
                        {course.enrolledCount ?? 0}/{course.maxStudents ?? 60}
                      </strong>
                    </td>
                    <td>
                      <span
                        className={
                          course.status === 'PUBLISHED'
                            ? 'portal-status-active'
                            : 'portal-status-pending'
                        }
                      >
                        {statuses[course.status]}
                      </span>
                    </td>
                    <td>
                      <button
                        className="switch-button"
                        type="button"
                        onClick={() => {
                          if (onOpenCourse && session && (isStaff || enrolledIds.has(course.id))) {
                            onOpenCourse(course.id);
                          } else {
                            setSelected(course.id);
                          }
                        }}
                      >
                        Xem chi tiết
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* LƯỚI THẺ TƯƠNG THÍCH CHO MOBILE & E2E */}
          <div className="course-grid">
            {courses.map((course) => (
              <article className="course-card" key={course.id}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
                  <span className="role-chip">{statuses[course.status]}</span>
                  <code>{course.courseCode || 'INT3306_1'}</code>
                </div>
                <h2>{course.title}</h2>
                <p>{course.description || 'Chưa có mô tả.'}</p>
                <div className="portal-course-meta">
                  <span>🎓 {course.credits ?? 3} tín chỉ</span>
                  <span>📅 {formatClassSchedule(course)}</span>
                  <span>🏛️ Phòng: {course.room || 'LMS Online'}</span>
                  <span>
                    👥 Sĩ số: {course.enrolledCount ?? 0}/{course.maxStudents ?? 60}
                  </span>
                </div>
                <small>/{course.slug}</small>
                <button
                  className="switch-button"
                  type="button"
                  onClick={() => {
                    if (onOpenCourse && session && (isStaff || enrolledIds.has(course.id))) {
                      onOpenCourse(course.id);
                    } else {
                      setSelected(course.id);
                    }
                  }}
                >
                  Xem chi tiết
                </button>
              </article>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
