import { useEffect, useState } from 'react';
import type { AiSuggestGradeResponse, ApiError, AuthSessionResponse } from '@learnflow/contracts';

interface Submission {
  id: string;
  assignmentId: string;
  userId: string;
  userEmail: string;
  revision: number;
  mediaAssetId: string | null;
  comment: string;
  submittedAt: string;
  score: number | null;
  feedback: string | null;
  gradedAt: string | null;
  graderId: string | null;
}

export function AssignmentEditor({
  lessonId,
  lessonTitle,
  session,
  onClose,
}: {
  lessonId: string;
  lessonTitle: string;
  session: AuthSessionResponse;
  onClose: () => void;
}) {
  const [description, setDescription] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [maxScore, setMaxScore] = useState(100);
  const [passScore, setPassScore] = useState(50);
  const [submissions, setSubmissions] = useState<Submission[]>([]);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [gradingId, setGradingId] = useState<string | null>(null);
  const [scoreInput, setScoreInput] = useState<number>(80);
  const [feedbackInput, setFeedbackInput] = useState<string>('');
  const [aiGrading, setAiGrading] = useState(false);
  const [aiSuggestion, setAiSuggestion] = useState<AiSuggestGradeResponse | null>(null);

  async function handleAiSuggestGrade(submission: Submission) {
    if (aiGrading) return;
    setAiGrading(true);
    setError('');
    try {
      const res = await fetch(
        `/api/v1/ai/assignments/${encodeURIComponent(submission.assignmentId)}/suggest-grade`,
        {
          method: 'POST',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
            'X-CSRF-Token': session.csrfToken,
          },
          body: JSON.stringify({ submissionId: submission.id }),
        },
      );
      if (!res.ok) {
        const err = (await res.json()) as ApiError;
        throw new Error(err.message || 'Không thể lấy gợi ý chấm bài.');
      }
      const data = (await res.json()) as AiSuggestGradeResponse;
      setAiSuggestion(data);
      setScoreInput(data.suggestedScore);
      setFeedbackInput(data.feedback);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Lỗi AI gợi ý chấm bài.');
    } finally {
      setAiGrading(false);
    }
  }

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
      if (res.ok) {
        const data = await res.json();
        setDescription(data.description || '');
        if (data.dueDate) {
          const d = new Date(data.dueDate);
          setDueDate(d.toISOString().slice(0, 16));
        }
        setMaxScore(data.maxScore ?? 100);
        setPassScore(data.passScore ?? 50);
        setSubmissions(data.submissions || []);
      } else if (res.status === 404) {
        // Chưa cấu hình
        setDescription('Hãy hoàn thành bài tập theo yêu cầu bên dưới và nộp bài trước hạn chót.');
      } else {
        const err = await res.json();
        setError(err.message || 'Không thể tải thông tin bài tập.');
      }
    } catch {
      setError('Lỗi kết nối khi tải bài tập.');
    } finally {
      setLoading(false);
    }
  }

  async function handleSaveConfig(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError('');
    setSuccess('');

    try {
      const res = await fetch(`/api/v1/lessons/${lessonId}/assignment`, {
        method: 'PUT',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-CSRF-Token': session.csrfToken,
        },
        body: JSON.stringify({
          description,
          dueDate: dueDate ? new Date(dueDate).toISOString() : null,
          maxScore: Number(maxScore),
          passScore: Number(passScore),
        }),
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.message || 'Lưu cấu hình bài tập thất bại.');
      }

      setSuccess('Đã lưu cấu hình bài tập thành công!');
      await loadAssignment();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Lỗi khi lưu.');
    } finally {
      setSaving(false);
    }
  }

  async function handleGrade(submissionId: string) {
    setError('');
    setSuccess('');
    try {
      const res = await fetch(`/api/v1/assignment-submissions/${submissionId}/grade`, {
        method: 'PATCH',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-CSRF-Token': session.csrfToken,
        },
        body: JSON.stringify({
          score: Number(scoreInput),
          feedback: feedbackInput,
        }),
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.message || 'Chấm điểm thất bại.');
      }

      setSuccess('Chấm điểm và phản hồi bài tập thành công!');
      setGradingId(null);
      await loadAssignment();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Lỗi khi chấm điểm.');
    }
  }

  if (loading) {
    return <div className="course-form"><p>Đang tải cấu hình bài tập…</p></div>;
  }

  return (
    <div className="course-form" style={{ marginTop: '24px', border: '2px solid #005a87', borderRadius: '8px', padding: '16px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h2>Cấu hình & Chấm bài tập: {lessonTitle}</h2>
        <button type="button" className="ghost-button" onClick={onClose}>Đóng</button>
      </div>

      {error && <div className="alert-error" style={{ margin: '12px 0' }}>{error}</div>}
      {success && <div className="alert-success" style={{ margin: '12px 0' }}>{success}</div>}

      <form onSubmit={handleSaveConfig} style={{ marginTop: '16px' }}>
        <label>
          <strong>Đề bài & Hướng dẫn:</strong>
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={4}
            required
            placeholder="Nhập yêu cầu bài tập cho học viên..."
          />
        </label>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '12px', marginTop: '12px' }}>
          <label>
            Hạn nộp bài (Deadline):
            <input
              type="datetime-local"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
            />
          </label>
          <label>
            Điểm tối đa:
            <input
              type="number"
              min={1}
              max={100}
              value={maxScore}
              onChange={(e) => setMaxScore(Number(e.target.value))}
            />
          </label>
          <label>
            Điểm đạt (Pass):
            <input
              type="number"
              min={1}
              max={100}
              value={passScore}
              onChange={(e) => setPassScore(Number(e.target.value))}
            />
          </label>
        </div>

        <button className="primary-button" type="submit" disabled={saving} style={{ marginTop: '16px' }}>
          {saving ? 'Đang lưu…' : 'Lưu cấu hình đề bài'}
        </button>
      </form>

      <div style={{ marginTop: '24px', borderTop: '1px solid #ccc', paddingTop: '16px' }}>
        <h3>Danh sách bài nộp của học viên ({submissions.length})</h3>
        {submissions.length === 0 ? (
          <p className="course-notice">Chưa có học viên nào nộp bài tập này.</p>
        ) : (
          <table style={{ width: '100%', borderCollapse: 'collapse', marginTop: '12px' }}>
            <thead>
              <tr style={{ background: '#f5f5f5', textAlign: 'left', borderBottom: '2px solid #ddd' }}>
                <th style={{ padding: '8px' }}>Học viên</th>
                <th style={{ padding: '8px' }}>Lần nộp</th>
                <th style={{ padding: '8px' }}>Thời gian</th>
                <th style={{ padding: '8px' }}>Ghi chú</th>
                <th style={{ padding: '8px' }}>Điểm / Trạng thái</th>
                <th style={{ padding: '8px' }}>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {submissions.map((sub) => (
                <tr key={sub.id} style={{ borderBottom: '1px solid #eee' }}>
                  <td style={{ padding: '8px' }}>{sub.userEmail}</td>
                  <td style={{ padding: '8px' }}>v{sub.revision}</td>
                  <td style={{ padding: '8px' }}>{new Date(sub.submittedAt).toLocaleString('vi-VN')}</td>
                  <td style={{ padding: '8px' }}>{sub.comment || '—'}</td>
                  <td style={{ padding: '8px' }}>
                    {sub.score !== null ? (
                      <span style={{ color: sub.score >= passScore ? 'green' : 'red', fontWeight: 'bold' }}>
                        {sub.score}/{maxScore} ({sub.score >= passScore ? 'ĐẠT' : 'CHƯA ĐẠT'})
                      </span>
                    ) : (
                      <span style={{ color: '#d97706' }}>Chờ chấm</span>
                    )}
                  </td>
                  <td style={{ padding: '8px' }}>
                    <button
                      type="button"
                      className="primary-button"
                      style={{ fontSize: '12px', padding: '4px 8px' }}
                      onClick={() => {
                        setGradingId(sub.id);
                        setScoreInput(sub.score ?? 80);
                        setFeedbackInput(sub.feedback ?? 'Bài làm tốt, trình bày rõ ràng.');
                      }}
                    >
                      {sub.score !== null ? 'Chấm lại' : 'Chấm điểm'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {gradingId && (
          <div style={{ marginTop: '16px', background: '#f8fafc', padding: '16px', borderRadius: '6px', border: '1px solid #cbd5e1' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
              <h4 style={{ margin: 0 }}>Chấm bài cho học viên</h4>
              {(() => {
                const activeSub = submissions.find((s) => s.id === gradingId);
                if (!activeSub) return null;
                return (
                  <button
                    type="button"
                    className="ghost-button"
                    style={{ fontSize: '12px', padding: '5px 10px' }}
                    disabled={aiGrading}
                    onClick={() => void handleAiSuggestGrade(activeSub)}
                  >
                    {aiGrading ? 'Đang phân tích bài nộp…' : '✨ AI gợi ý chấm theo Rubric'}
                  </button>
                );
              })()}
            </div>
            {aiSuggestion && aiSuggestion.criteria.length > 0 && (
              <div style={{ marginTop: '8px', padding: '8px 10px', background: '#eff6ff', borderRadius: '6px', fontSize: '12px' }}>
                <strong>Gợi ý theo tiêu chí ({aiSuggestion.provider === 'GEMINI' ? 'Gemini AI' : 'Local Copilot'}):</strong>
                <ul style={{ margin: '4px 0 0', paddingLeft: '18px' }}>
                  {aiSuggestion.criteria.map((c, idx) => (
                    <li key={idx}>
                      <strong>{c.name}</strong>: {c.score}/{c.maxScore} — {c.comment}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <div style={{ display: 'grid', gridTemplateColumns: '120px 1fr', gap: '12px', marginTop: '8px' }}>
              <label>
                Điểm (/{maxScore}):
                <input
                  type="number"
                  min={0}
                  max={maxScore}
                  value={scoreInput}
                  onChange={(e) => setScoreInput(Number(e.target.value))}
                />
              </label>
              <label>
                Nhận xét & Góp ý:
                <input
                  type="text"
                  value={feedbackInput}
                  onChange={(e) => setFeedbackInput(e.target.value)}
                  placeholder="Nhập nhận xét cho học viên..."
                  required
                />
              </label>
            </div>
            <div style={{ display: 'flex', gap: '8px', marginTop: '12px' }}>
              <button
                type="button"
                className="primary-button"
                onClick={() => void handleGrade(gradingId)}
              >
                Xác nhận điểm & Gửi thông báo
              </button>
              <button
                type="button"
                className="ghost-button"
                onClick={() => setGradingId(null)}
              >
                Hủy
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

