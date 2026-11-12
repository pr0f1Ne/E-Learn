import { useEffect, useState } from 'react';
import type { InstructorCourseGradebookResponse } from '@learnflow/contracts';

export function CourseGradebook({
  courseId,
  onClose,
}: {
  courseId: string;
  onClose: () => void;
}) {
  const [gradebook, setGradebook] = useState<InstructorCourseGradebookResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    void (async () => {
      setLoading(true);
      setError('');
      try {
        const res = await fetch(`/api/v1/courses/${courseId}/gradebook`, {
          credentials: 'include',
        });
        if (!res.ok) throw new Error('Không thể tải sổ điểm của lớp học phần.');
        setGradebook((await res.json()) as InstructorCourseGradebookResponse);
      } catch (caught) {
        setError(caught instanceof Error ? caught.message : 'Không thể kết nối máy chủ.');
      } finally {
        setLoading(false);
      }
    })();
  }, [courseId]);

  return (
    <div className="portal-table-card" style={{ marginTop: '20px', border: '2px solid #003366' }}>
      <div className="portal-table-header">
        <div>
          <span className="portal-section-badge">SỔ ĐIỂM TỔNG HỢP LỚP HỌC PHẦN</span>
          <h3 style={{ marginTop: '4px' }}>
            {gradebook
              ? `${gradebook.courseCode} — ${gradebook.courseTitle} (${gradebook.credits} TC)`
              : 'Đang tải sổ điểm…'}
          </h3>
        </div>
        <button type="button" className="switch-button" style={{ margin: 0 }} onClick={onClose}>
          Đóng sổ điểm ✕
        </button>
      </div>

      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}

      {loading ? (
        <p role="status">Đang tính toán điểm thành phần của sinh viên trong lớp…</p>
      ) : gradebook ? (
        <>
          <p style={{ fontSize: '13px', color: '#475569', marginBottom: '12px' }}>
            Tổng số sinh viên đăng ký: <strong>{gradebook.studentsCount}</strong> · Số sinh viên đủ
            điều kiện đạt học phần (&gt;= 4.0): <strong>{gradebook.passedCount}</strong>
          </p>

          {gradebook.rows.length === 0 ? (
            <p className="portal-empty-box">Chưa có sinh viên nào đăng ký lớp học phần này.</p>
          ) : (
            <table className="portal-data-table">
              <thead>
                <tr>
                  <th>STT</th>
                  <th>MSSV</th>
                  <th>Họ và tên sinh viên</th>
                  <th>Lớp khóa học</th>
                  <th>Chuyên cần (10%)</th>
                  <th>Assignment (30%)</th>
                  <th>Quiz (60%)</th>
                  <th>Tổng kết (Hệ 10)</th>
                  <th>Điểm chữ</th>
                  <th>Hệ 4</th>
                  <th>Trạng thái</th>
                </tr>
              </thead>
              <tbody>
                {gradebook.rows.map((row, idx) => (
                  <tr key={row.enrollmentId}>
                    <td>{idx + 1}</td>
                    <td>
                      <code>{row.studentCode || 'Chưa cấp'}</code>
                    </td>
                    <td>
                      <strong>{row.fullName || row.email}</strong>
                      <div>
                        <small style={{ color: '#64748b' }}>{row.email}</small>
                      </div>
                    </td>
                    <td>{row.cohort || '—'}</td>
                    <td>
                      {row.attendanceScore10.toFixed(1)} <small>({row.attendancePercent}%)</small>
                    </td>
                    <td>{row.assignmentScore10.toFixed(1)}</td>
                    <td>{row.quizScore10.toFixed(1)}</td>
                    <td>
                      <strong>{row.finalScore10.toFixed(1)}</strong>
                    </td>
                    <td>
                      <span className={`portal-grade-badge grade-${row.letterGrade.charAt(0)}`}>
                        {row.letterGrade}
                      </span>
                    </td>
                    <td>{row.gpa4.toFixed(1)}</td>
                    <td>
                      {row.passed ? (
                        <span className="portal-status-active">Đạt</span>
                      ) : (
                        <span className="portal-status-conflict">Không đạt</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </>
      ) : null}
    </div>
  );
}

