import { useEffect, useState } from 'react';
import type { AuthSessionResponse } from '@learnflow/contracts';

interface StudentSubmission {
  id: string;
  assignmentId: string;
  userId: string;
  revision: number;
  mediaAssetId: string | null;
  comment: string;
  submittedAt: string;
  score: number | null;
  feedback: string | null;
  gradedAt: string | null;
}

interface AssignmentData {
  id: string;
  lessonId: string;
  description: string;
  dueDate: string | null;
  maxScore: number;
  passScore: number;
  hasSubmission: boolean;
  submissions: StudentSubmission[];
}

export function AssignmentPlayer({
  lessonId,
  session,
  onComplete,
  onBack,
}: {
  lessonId: string;
  session: AuthSessionResponse;
  onComplete: () => void;
  onBack: () => void;
}) {
  const [data, setData] = useState<AssignmentData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    void loadAssignment();
  }, [lessonId]);

  async function loadAssignment() {
    setLoading(true);
    setError('');
    try {
      const res = await fetch(`/api/v1/lessons/${lessonId}/assignment`, {
        credentials: 'include',
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.message || 'Không thể tải thông tin bài tập.');
      }
      const json = (await res.json()) as AssignmentData;
      setData(json);

      // Nếu đã có bài được chấm ĐẠT thì gọi onComplete
      const latestGraded = json.submissions.find((s) => s.score !== null);
      if (latestGraded && latestGraded.score !== null && latestGraded.score >= json.passScore) {
        onComplete();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Lỗi kết nối.');
    } finally {
      setLoading(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    setSuccess('');

    try {
      const res = await fetch(`/api/v1/lessons/${lessonId}/assignment/submissions`, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-CSRF-Token': session.csrfToken,
        },
        body: JSON.stringify({
          comment,
        }),
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.message || 'Nộp bài tập thất bại.');
      }

      setSuccess('Nộp bài tập thành công! Giảng viên sẽ sớm chấm điểm.');
      setComment('');
      await loadAssignment();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Lỗi khi nộp bài.');
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return <div className="course-form"><p>Đang tải bài tập…</p></div>;
  }

  if (!data) {
    return (
      <div className="course-form">
        <p className="alert-error">{error || 'Không tìm thấy dữ liệu bài tập.'}</p>
        <button type="button" className="ghost-button" onClick={onBack}>Quay lại</button>
      </div>
    );
  }

  const isExpired = data.dueDate ? new Date() > new Date(data.dueDate) : false;
  const latestSubmission = data.submissions[0]; // ordered desc by revision

  return (
    <div className="course-form" style={{ maxWidth: '800px', margin: '0 auto' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h2>Nộp bài tập</h2>
        <button type="button" className="ghost-button" onClick={onBack}>Quay lại bài học</button>
      </div>

      {error && <div className="alert-error" style={{ margin: '12px 0' }}>{error}</div>}
      {success && <div className="alert-success" style={{ margin: '12px 0' }}>{success}</div>}

      <div style={{ background: '#f8fafc', padding: '16px', borderRadius: '8px', border: '1px solid #e2e8f0', marginTop: '16px' }}>
        <h3>Yêu cầu đề bài:</h3>
        <p style={{ whiteSpace: 'pre-wrap', lineHeight: '1.6', marginTop: '8px' }}>
          {data.description}
        </p>

        <div style={{ display: 'flex', gap: '20px', marginTop: '16px', fontSize: '14px', color: '#475569' }}>
          <div><strong>Điểm tối đa:</strong> {data.maxScore}</div>
          <div><strong>Điểm đạt:</strong> {data.passScore}</div>
          <div>
            <strong>Hạn nộp:</strong>{' '}
            {data.dueDate ? new Date(data.dueDate).toLocaleString('vi-VN') : 'Không giới hạn'}
            {isExpired && <span style={{ color: 'red', marginLeft: '6px' }}>(ĐÃ HẾT HẠN)</span>}
          </div>
        </div>
      </div>

      {latestSubmission && latestSubmission.score !== null && (
        <div style={{
          marginTop: '20px',
          padding: '16px',
          borderRadius: '8px',
          background: latestSubmission.score >= data.passScore ? '#f0fdf4' : '#fef2f2',
          border: `1px solid ${latestSubmission.score >= data.passScore ? '#86efac' : '#fca5a5'}`
        }}>
          <h4 style={{ margin: 0, color: latestSubmission.score >= data.passScore ? '#166534' : '#991b1b' }}>
            Kết quả chấm bài (Lần nộp v{latestSubmission.revision}): {latestSubmission.score}/{data.maxScore} điểm —{' '}
            {latestSubmission.score >= data.passScore ? 'ĐẠT YÊU CẦU' : 'CHƯA ĐẠT'}
          </h4>
          {latestSubmission.feedback && (
            <p style={{ marginTop: '8px', color: '#334155' }}>
              <strong>Nhận xét của giảng viên:</strong> {latestSubmission.feedback}
            </p>
          )}
        </div>
      )}

      {!isExpired ? (
        <form onSubmit={handleSubmit} style={{ marginTop: '24px' }}>
          <h4>{data.hasSubmission ? 'Nộp lại bài tập (Gửi phiên bản mới)' : 'Nộp bài làm của bạn'}</h4>
          <label>
            Nội dung bài làm / Lời nhắn / Báo cáo:
            <textarea
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              rows={4}
              required
              placeholder="Nhập nội dung bài làm hoặc ghi chú nộp bài của bạn..."
            />
          </label>
          <button className="primary-button" type="submit" disabled={submitting} style={{ marginTop: '12px' }}>
            {submitting ? 'Đang gửi bài…' : (data.hasSubmission ? 'Gửi bài nộp mới' : 'Nộp bài tập')}
          </button>
        </form>
      ) : (
        <p className="course-notice" style={{ marginTop: '16px', color: '#dc2626' }}>
          Bài tập này đã quá hạn nộp. Hệ thống đã khóa chức năng nộp bài.
        </p>
      )}

      {data.submissions.length > 0 && (
        <div style={{ marginTop: '24px', borderTop: '1px solid #e2e8f0', paddingTop: '16px' }}>
          <h4>Lịch sử các lần nộp bài ({data.submissions.length})</h4>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '8px' }}>
            {data.submissions.map((sub) => (
              <div
                key={sub.id}
                style={{
                  padding: '10px 14px',
                  background: '#f1f5f9',
                  borderRadius: '6px',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                }}
              >
                <div>
                  <strong>Phiên bản v{sub.revision}</strong> — nộp lúc {new Date(sub.submittedAt).toLocaleString('vi-VN')}
                  <div style={{ fontSize: '13px', color: '#475569', marginTop: '4px' }}>
                    "{sub.comment}"
                  </div>
                </div>
                <div>
                  {sub.score !== null ? (
                    <span style={{ fontWeight: 'bold', color: sub.score >= data.passScore ? 'green' : 'red' }}>
                      {sub.score}/{data.maxScore} ({sub.score >= data.passScore ? 'ĐẠT' : 'CHƯA ĐẠT'})
                    </span>
                  ) : (
                    <span style={{ color: '#d97706', fontSize: '13px' }}>Đang chờ giảng viên chấm</span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

