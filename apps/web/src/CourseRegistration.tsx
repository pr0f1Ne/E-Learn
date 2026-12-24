import { useCallback, useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import type {
  ApiError,
  AuthSessionResponse,
  CourseSummary,
  CurriculumTreeResponse,
  EnrollmentSummary,
} from '@learnflow/contracts';
import { formatClassSchedule } from './Courses';

const MAX_CREDITS = 24;

function extractBaseCode(courseCode?: string): string {
  if (!courseCode) return '';
  const cleaned = courseCode.trim().toUpperCase();
  const idx = cleaned.indexOf('_');
  return idx > 0 ? cleaned.slice(0, idx) : cleaned;
}

function schedulesOverlap(
  a: { dayOfWeek?: number | null; startPeriod?: number | null; endPeriod?: number | null },
  b: { dayOfWeek?: number | null; startPeriod?: number | null; endPeriod?: number | null },
): boolean {
  if (!a.dayOfWeek || !a.startPeriod || !a.endPeriod) return false;
  if (!b.dayOfWeek || !b.startPeriod || !b.endPeriod) return false;
  if (a.dayOfWeek !== b.dayOfWeek) return false;
  return a.startPeriod <= b.endPeriod && b.startPeriod <= a.endPeriod;
}

export function CourseRegistration({
  session,
  onOpenCourse,
}: {
  session: AuthSessionResponse;
  onOpenCourse: (courseId: string) => void;
}) {
  const [catalog, setCatalog] = useState<CourseSummary[]>([]);
  const [enrolled, setEnrolled] = useState<EnrollmentSummary[]>([]);
  const [missingPrereqByBaseCode, setMissingPrereqByBaseCode] = useState<
    Record<string, Array<{ subjectCode: string; title: string }>>
  >({});
  const [query, setQuery] = useState('');
  const [term, setTerm] = useState('');
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [catRes, enrRes, currRes] = await Promise.all([
        fetch(`/api/v1/courses?q=${encodeURIComponent(term)}`, { credentials: 'include' }),
        fetch('/api/v1/courses/enrollments/mine', { credentials: 'include' }),
        fetch('/api/v1/curriculum/CN8', { credentials: 'include' }),
      ]);
      if (!catRes.ok) throw new Error('Không thể tải danh sách lớp học phần mở đăng ký.');
      setCatalog((await catRes.json()) as CourseSummary[]);
      if (enrRes.ok) {
        setEnrolled((await enrRes.json()) as EnrollmentSummary[]);
      }
      if (currRes.ok) {
        const tree = (await currRes.json()) as CurriculumTreeResponse;
        const map: Record<string, Array<{ subjectCode: string; title: string }>> = {};
        for (const node of tree.courses) {
          if (node.missingPrerequisites.length > 0) {
            map[node.subjectCode.toUpperCase()] = node.missingPrerequisites;
          }
        }
        setMissingPrereqByBaseCode(map);
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Không thể kết nối đến máy chủ.');
    } finally {
      setLoading(false);
    }
  }, [term]);

  const isStudent = session.user.role === 'STUDENT';

  useEffect(() => {
    if (!isStudent) return;
    void loadData();
  }, [isStudent, loadData]);

  if (!isStudent) {
    return (
      <section className="portal-registration-page">
        <div className="portal-dashboard-banner">
          <div>
            <p className="role-chip">PHÂN QUYỀN HỌC VỤ · ACCESS CONTROL</p>
            <h1>Đăng ký Học phần (Tín chỉ)</h1>
            <p>
              Chức năng đăng ký môn học chỉ dành cho <strong>Sinh viên</strong>. Tài khoản Quản trị
              viên và Giảng viên không được phép tự đăng ký học phần.
            </p>
          </div>
        </div>
      </section>
    );
  }

  async function handleEnroll(course: CourseSummary) {
    setBusyId(course.id);
    setError('');
    setNotice('');
    try {
      const res = await fetch(`/api/v1/courses/${course.id}/enroll`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'X-CSRF-Token': session.csrfToken },
      });
      if (!res.ok) {
        const body = (await res.json()) as ApiError;
        throw new Error(body.message);
      }
      setNotice(`Đã đăng ký thành công lớp học phần ${course.courseCode || course.title}.`);
      await loadData();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Đăng ký học phần thất bại.');
    } finally {
      setBusyId(null);
    }
  }

  async function handleUnenroll(item: EnrollmentSummary) {
    setBusyId(item.courseId);
    setError('');
    setNotice('');
    try {
      const res = await fetch(`/api/v1/courses/${item.courseId}/enroll`, {
        method: 'DELETE',
        credentials: 'include',
        headers: { 'X-CSRF-Token': session.csrfToken },
      });
      if (!res.ok) {
        const body = (await res.json()) as ApiError;
        throw new Error(body.message);
      }
      setNotice(`Đã hủy đăng ký lớp học phần ${item.courseCode || item.courseTitle}.`);
      await loadData();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Không thể hủy học phần.');
    } finally {
      setBusyId(null);
    }
  }

  const enrolledCourseIds = new Set(enrolled.map((e) => e.courseId));
  const totalCredits = enrolled.reduce((sum, e) => sum + (e.credits ?? 3), 0);

  return (
    <section className="portal-registration-page">
      <div className="portal-dashboard-banner">
        <div>
          <p className="role-chip">CỔNG ĐĂNG KÝ TÍN CHỈ · COURSE REGISTRATION</p>
          <h1>Đăng ký Học phần Học kỳ</h1>
          <p>
            Hệ thống tự động kiểm tra sĩ số lớp, kiểm soát giới hạn tín chỉ tối đa ({MAX_CREDITS}{' '}
            TC/học kỳ) và ngăn chặn trùng thời khóa biểu.
          </p>
        </div>
        <div className="portal-credit-counter">
          <span>TÍN CHỈ ĐÃ ĐĂNG KÝ</span>
          <strong>
            {totalCredits} / {MAX_CREDITS} TC
          </strong>
          <small>{enrolled.length} lớp học phần</small>
        </div>
      </div>

      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      {notice && (
        <p className="portal-notice-success" role="status">
          {notice}
        </p>
      )}

      {/* BẢNG TRÊN: DANH SÁCH LỚP HỌC PHẦN MỞ TRONG KỲ */}
      <div className="portal-table-card">
        <div className="portal-table-header" style={{ flexWrap: 'wrap', gap: '12px' }}>
          <h3>1. Danh sách Lớp học phần đang mở đăng ký</h3>
          <form
            style={{ display: 'flex', gap: '8px' }}
            onSubmit={(e: FormEvent) => {
              e.preventDefault();
              setTerm(query.trim());
            }}
          >
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Tìm theo mã môn (INT3306) hoặc tên môn…"
              style={{ minWidth: '260px', padding: '7px 12px' }}
            />
            <button className="primary-button" type="submit" style={{ padding: '7px 14px' }}>
              Lọc lớp
            </button>
          </form>
        </div>

        {loading ? (
          <p role="status">Đang tải danh sách lớp học phần…</p>
        ) : catalog.length === 0 ? (
          <p className="portal-empty-box">Chưa có lớp học phần nào mở phù hợp với từ khóa.</p>
        ) : (
          <table className="portal-data-table">
            <thead>
              <tr>
                <th>Mã LHP</th>
                <th>Tên học phần</th>
                <th>Số TC</th>
                <th>Giảng viên</th>
                <th>Lịch học</th>
                <th>Phòng</th>
                <th>Sĩ số</th>
                <th>Trạng thái kiểm tra</th>
                <th>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {catalog.map((course) => {
                const isEnrolled = enrolledCourseIds.has(course.id);
                const isFull = (course.enrolledCount ?? 0) >= (course.maxStudents ?? 60);
                const missingPrereqs = !isEnrolled
                  ? (missingPrereqByBaseCode[extractBaseCode(course.courseCode)] ?? [])
                  : [];
                const conflictItem = !isEnrolled
                  ? enrolled.find(
                      (e) =>
                        e.semesterId === course.semesterId && schedulesOverlap(course, e),
                    )
                  : undefined;

                return (
                  <tr key={course.id}>
                    <td>
                      <code>{course.courseCode || 'INT3306_1'}</code>
                    </td>
                    <td>
                      <strong>{course.title}</strong>
                    </td>
                    <td>
                      <strong>{course.credits ?? 3}</strong> TC
                    </td>
                    <td>{course.instructorName || 'Giảng viên'}</td>
                    <td>{formatClassSchedule(course)}</td>
                    <td>{course.room || 'LMS Online'}</td>
                    <td>
                      <strong>
                        {course.enrolledCount ?? 0}/{course.maxStudents ?? 60}
                      </strong>
                    </td>
                    <td>
                      {isEnrolled ? (
                        <span className="portal-status-active">✓ Đã đăng ký</span>
                      ) : missingPrereqs.length > 0 ? (
                        <span
                          className="portal-status-conflict"
                          title={missingPrereqs.map((m) => `${m.subjectCode}: ${m.title}`).join(', ')}
                        >
                          🔒 Thiếu tiên quyết ({missingPrereqs.map((m) => m.subjectCode).join(', ')})
                        </span>
                      ) : conflictItem ? (
                        <span className="portal-status-conflict">
                          ⚠ Trùng lịch ({conflictItem.courseCode})
                        </span>
                      ) : isFull ? (
                        <span className="portal-status-pending">Hết chỗ</span>
                      ) : (
                        <span style={{ color: '#0284c7', fontWeight: 600 }}>Còn chỗ trống</span>
                      )}
                    </td>
                    <td>
                      {isEnrolled ? (
                        <button
                          type="button"
                          className="switch-button"
                          style={{ margin: 0, padding: '6px 12px', fontSize: '12px' }}
                          onClick={() => onOpenCourse(course.id)}
                        >
                          Vào học LMS
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="primary-button"
                          style={{ padding: '6px 14px', fontSize: '12px' }}
                          disabled={
                            busyId === course.id ||
                            isFull ||
                            Boolean(conflictItem) ||
                            missingPrereqs.length > 0
                          }
                          onClick={() => void handleEnroll(course)}
                        >
                          {busyId === course.id ? 'Đang xử lý…' : 'Đăng ký'}
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {/* BẢNG DƯỚI: KẾT QUẢ ĐĂNG KÝ HỌC PHẦN TRONG KỲ */}
      <div className="portal-table-card">
        <div className="portal-table-header">
          <h3>
            2. Danh sách Học phần đã đăng ký ({enrolled.length} môn — Tổng cộng: {totalCredits} tín
            chỉ)
          </h3>
        </div>

        {enrolled.length === 0 ? (
          <p className="portal-empty-box">
            Bạn chưa đăng ký lớp học phần nào trong học kỳ này. Hãy chọn lớp ở bảng trên để đăng ký.
          </p>
        ) : (
          <table className="portal-data-table">
            <thead>
              <tr>
                <th>STT</th>
                <th>Mã LHP</th>
                <th>Tên học phần</th>
                <th>Số TC</th>
                <th>Giảng viên</th>
                <th>Lịch học</th>
                <th>Giảng đường</th>
                <th>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {enrolled.map((item, index) => (
                <tr key={item.id}>
                  <td>{index + 1}</td>
                  <td>
                    <code>{item.courseCode || 'INT3306_1'}</code>
                  </td>
                  <td>
                    <strong>{item.courseTitle}</strong>
                  </td>
                  <td>
                    <strong>{item.credits ?? 3}</strong> TC
                  </td>
                  <td>{item.instructorName || 'Giảng viên'}</td>
                  <td>
                    {item.dayOfWeek && item.startPeriod && item.endPeriod
                      ? `Thứ ${item.dayOfWeek} (Tiết ${item.startPeriod} - ${item.endPeriod})`
                      : 'Học trực tuyến'}
                  </td>
                  <td>{item.room || 'LMS Online'}</td>
                  <td style={{ display: 'flex', gap: '8px' }}>
                    <button
                      type="button"
                      className="primary-button"
                      style={{ padding: '6px 12px', fontSize: '12px' }}
                      onClick={() => onOpenCourse(item.courseId)}
                    >
                      Vào lớp LMS
                    </button>
                    <button
                      type="button"
                      className="portal-delete-btn"
                      disabled={busyId === item.courseId}
                      onClick={() => void handleUnenroll(item)}
                    >
                      {busyId === item.courseId ? 'Đang hủy…' : 'Hủy học phần'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </section>
  );
}

