import { useEffect, useState } from 'react';
import type { StudentTranscriptResponse } from '@learnflow/contracts';

export function StudentTranscript({
  onOpenCourse,
}: {
  onOpenCourse: (courseId: string) => void;
}) {
  const [transcript, setTranscript] = useState<StudentTranscriptResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    void (async () => {
      setLoading(true);
      setError('');
      try {
        const res = await fetch('/api/v1/gradebook/my-transcript', { credentials: 'include' });
        if (!res.ok) throw new Error('Không thể tải bảng điểm tích lũy.');
        setTranscript((await res.json()) as StudentTranscriptResponse);
      } catch (caught) {
        setError(caught instanceof Error ? caught.message : 'Không thể kết nối máy chủ.');
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  return (
    <section className="portal-transcript-page">
      <div className="portal-dashboard-banner">
        <div>
          <p className="role-chip">KẾT QUẢ HỌC TẬP · ACADEMIC TRANSCRIPT</p>
          <h1>Bảng điểm Học phần & Tích lũy Tín chỉ (GPA / CPA)</h1>
          <p>
            Điểm học phần được tổng hợp tự động theo trọng số chuẩn đào tạo đại học:{' '}
            <strong>Chuyên cần (10%)</strong> + <strong>Bài tập lớn Assignment (30%)</strong> +{' '}
            <strong>Kiểm tra Quiz (60%)</strong> và quy đổi sang thang điểm chữ A/B/C/D/F, Hệ 4.
          </p>
        </div>
      </div>

      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}

      {loading ? (
        <p role="status" style={{ marginTop: '20px' }}>
          Đang tổng hợp kết quả học tập và tính toán CPA…
        </p>
      ) : transcript ? (
        <>
          {/* THẺ THỐNG KÊ CPA & TÍN CHỈ TÍCH LŨY */}
          <div className="dashboard-grid portal-stat-grid">
            <article>
              <span>ĐIỂM TB TÍCH LŨY (HỆ 4)</span>
              <h2>CPA toàn khóa</h2>
              <p className="portal-stat-number">{transcript.cpa4.toFixed(2)} / 4.00</p>
              <small>Hệ 10 tương đương: {transcript.cpa10.toFixed(2)}</small>
            </article>
            <article>
              <span>TÍN CHỈ ĐẠT CHUẨN</span>
              <h2>Tín chỉ tích lũy</h2>
              <p className="portal-stat-number">
                {transcript.accumulatedCredits} / {transcript.totalRegisteredCredits} TC
              </p>
              <small>Các học phần đạt từ điểm D (4.0) trở lên</small>
            </article>
            <article>
              <span>XẾP LOẠI HỌC LỰC</span>
              <h2>Phân loại hiện tại</h2>
              <p className="portal-stat-number" style={{ color: '#0284c7' }}>
                {transcript.academicStanding}
              </p>
              <small>Căn cứ theo thang điểm hệ 4</small>
            </article>
            <article>
              <span>ĐỊNH DANH SINH VIÊN</span>
              <h2>{transcript.fullName || 'Sinh viên'}</h2>
              <p className="portal-stat-number" style={{ fontSize: '20px' }}>
                MSSV: {transcript.studentCode || 'Chưa cấp'}
              </p>
              <small>{transcript.cohort || transcript.department || transcript.studentEmail}</small>
            </article>
          </div>

          {/* BẢNG ĐIỂM CHI TIẾT TỪNG MÔN */}
          <div className="portal-table-card">
            <div className="portal-table-header">
              <h3>Bảng điểm chi tiết các Lớp học phần ({transcript.courses.length} môn)</h3>
            </div>

            {transcript.courses.length === 0 ? (
              <p className="portal-empty-box">
                Bạn chưa có học phần nào trong bảng điểm. Hãy đăng ký học phần để bắt đầu tích lũy.
              </p>
            ) : (
              <table className="portal-data-table">
                <thead>
                  <tr>
                    <th>STT</th>
                    <th>Mã LHP</th>
                    <th>Tên học phần</th>
                    <th>Số TC</th>
                    <th>Chuyên cần (10%)</th>
                    <th>Bài tập (30%)</th>
                    <th>Thi Quiz (60%)</th>
                    <th>Điểm Hệ 10</th>
                    <th>Điểm Chữ</th>
                    <th>Điểm Hệ 4</th>
                    <th>Kết quả</th>
                  </tr>
                </thead>
                <tbody>
                  {transcript.courses.map((item, idx) => (
                    <tr key={item.courseId}>
                      <td>{idx + 1}</td>
                      <td>
                        <code>{item.courseCode}</code>
                      </td>
                      <td>
                        <button
                          type="button"
                          className="portal-announcement-title-btn"
                          onClick={() => onOpenCourse(item.courseId)}
                        >
                          {item.courseTitle}
                        </button>
                      </td>
                      <td>
                        <strong>{item.credits}</strong>
                      </td>
                      <td>{item.attendanceScore10.toFixed(1)}</td>
                      <td>{item.assignmentScore10.toFixed(1)}</td>
                      <td>{item.quizScore10.toFixed(1)}</td>
                      <td>
                        <strong>{item.finalScore10.toFixed(1)}</strong>
                      </td>
                      <td>
                        <span className={`portal-grade-badge grade-${item.letterGrade.charAt(0)}`}>
                          {item.letterGrade}
                        </span>
                      </td>
                      <td>
                        <strong>{item.gpa4.toFixed(1)}</strong>
                      </td>
                      <td>
                        {item.passed ? (
                          <span className="portal-status-active">Đạt (Tích lũy)</span>
                        ) : (
                          <span className="portal-status-conflict">Học lại (F)</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </>
      ) : null}
    </section>
  );
}

