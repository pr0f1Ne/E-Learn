import { useEffect, useState } from 'react';
import type { EnrollmentSummary } from '@learnflow/contracts';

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
        if (!response.ok) throw new Error('Không thể tải danh sách việc học.');
        setItems((await response.json()) as EnrollmentSummary[]);
      })
      .catch((reason: unknown) =>
        setError(reason instanceof Error ? reason.message : 'Không thể kết nối.'),
      )
      .finally(() => setLoading(false));
  }, []);

  return (
    <section className="courses-page">
      <div className="courses-heading">
        <div>
          <p className="eyebrow">VIỆC HỌC</p>
          <h1>Khóa học của tôi</h1>
          <p>Tiếp tục từ nơi bạn đã dừng lại.</p>
        </div>
        <button className="switch-button" type="button" onClick={onBack}>
          ← Quay lại
        </button>
      </div>
      {loading && <p role="status">Đang tải việc học…</p>}
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      {!loading && !error && !items.length && (
        <div className="course-empty">
          <h2>Chưa có khóa học nào</h2>
          <p>Hãy khám phá và đăng ký một khóa học để bắt đầu.</p>
        </div>
      )}
      <div className="course-grid">
        {items.map((item) => (
          <article className="course-card" key={item.id}>
            <span className="role-chip">ĐANG HỌC</span>
            <h2>{item.courseTitle}</h2>
            <p>Khóa học đã được lưu vào hành trình của bạn.</p>
            <button className="primary-button" type="button" onClick={() => onOpen(item.courseId)}>
              Tiếp tục học →
            </button>
          </article>
        ))}
      </div>
    </section>
  );
}
