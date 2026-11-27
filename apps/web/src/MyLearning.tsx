import { useEffect, useState } from 'react';
import type { EnrollmentSummary } from '@learnflow/contracts';

const CARD_ACCENTS = ['#003366', '#0369a1', '#0f766e', '#1d4ed8', '#334155'];

export function MyLearning({
  onOpen,
  onBack,
}: {
  onOpen: (courseId: string) => void;
  onBack: () => void;
}) {
  const [items, setItems] = useState<EnrollmentSummary[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    void fetch('/api/v1/courses/enrollments/mine', { credentials: 'include' })
      .then(async (response) => {
        if (!response.ok) throw new Error('Không thể tải danh sách các lớp học phần của bạn.');
        setItems((await response.json()) as EnrollmentSummary[]);
      })
      .catch((reason: unknown) =>
        setError(reason instanceof Error ? reason.message : 'Không thể kết nối.'),
      )
      .finally(() => setLoading(false));
  }, []);

  return (
    <section className="courses-page">
      <div className="portal-dashboard-banner" style={{ marginBottom: '20px' }}>
        <div>
          <p className="role-chip">UET COURSES · LỚP HỌC PHẦN CỦA BẢN THÂN</p>
          <h1>Các Học phần đang theo học</h1>
          <p>
            Chọn một lớp học phần để mở Không gian Học tập chuẩn UET Courses (Thông báo môn học,
            Tài liệu, Bài tập, Thảo luận, Phòng thi Quiz và Trợ lý AI Giáo trình).
          </p>
        </div>
        <button className="ghost-button" type="button" onClick={onBack}>
          ← Tổng quan Cổng đào tạo
        </button>
      </div>

      {loading && <p role="status">Đang tải danh sách lớp học phần của bạn…</p>}
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      {!loading && !error && !items.length && (
        <div className="course-empty">
          <h2>Chưa có lớp học phần nào</h2>
          <p>Hãy vào mục Đăng ký Học phần (Tín chỉ) để đăng ký lớp học phần trong kỳ.</p>
        </div>
      )}

      <div className="uet-mylearning-grid">
        {items.map((item, idx) => {
          const accent = CARD_ACCENTS[idx % CARD_ACCENTS.length]!;
          const scheduleText =
            item.dayOfWeek && item.startPeriod && item.endPeriod
              ? `Thứ ${item.dayOfWeek} · Tiết ${item.startPeriod}-${item.endPeriod}`
              : 'Học trực tuyến (LMS)';

          return (
            <article
              className="uet-course-card"
              key={item.id}
              onClick={() => onOpen(item.courseId)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onOpen(item.courseId);
                }
              }}
            >
              <div className="uet-course-card-banner" style={{ background: accent }}>
                <span className="uet-course-code-badge">{item.courseCode ?? 'INT3306_1'}</span>
                <span className="uet-course-credit-pill">{item.credits ?? 3} TC</span>
              </div>
              <div className="uet-course-card-body">
                <small className="uet-course-semester">
                  {item.semesterName ?? 'Học kỳ I năm học 2026 - 2027'}
                </small>
                <h3>{item.courseTitle}</h3>
                <div className="uet-course-meta">
                  <span>👨‍🏫 {item.instructorName ?? 'Giảng viên'}</span>
                  <span>
                    🕒 {scheduleText} · {item.room ?? 'LMS Online'}
                  </span>
                </div>
                <div className="uet-course-card-footer">
                  <span className="uet-open-link">Mở không gian học phần →</span>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
