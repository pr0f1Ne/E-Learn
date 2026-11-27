import { useCallback, useEffect, useState } from 'react';
import type {
  ApiError,
  AuthSessionResponse,
  QuizAttemptsOverviewResponse,
  ResetQuizAttemptsResponse,
} from '@learnflow/contracts';

export function QuizAttemptManager({
  lessonId,
  lessonTitle,
  session,
  onClose,
}: {
  lessonId: string;
  lessonTitle: string;
  session: AuthSessionResponse;
  onClose?: () => void;
}) {
  const [data, setData] = useState<QuizAttemptsOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch(`/api/v1/lessons/${lessonId}/quiz/attempts`, {
        credentials: 'include',
      });
      if (!res.ok) {
        const body = (await res.json()) as ApiError;
        throw new Error(body.message || 'Không thể tải danh sách lượt làm bài.');
      }
      setData((await res.json()) as QuizAttemptsOverviewResponse);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Lỗi kết nối máy chủ.');
    } finally {
      setLoading(false);
    }
  }, [lessonId]);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleResetStudent(studentId: string, studentLabel: string) {
    setBusyId(studentId);
    setError('');
    setNotice('');
    try {
      const res = await fetch(`/api/v1/lessons/${lessonId}/quiz/attempts/students/${studentId}`, {
        method: 'DELETE',
        credentials: 'include',
        headers: { 'X-CSRF-Token': session.csrfToken },
      });
      if (!res.ok) {
        const body = (await res.json()) as ApiError;
        throw new Error(body.message || 'Không thể reset lượt làm bài.');
      }
      const result = (await res.json()) as ResetQuizAttemptsResponse;
      setNotice(
        `✓ Đã reset ${result.deletedCount} lượt làm bài của sinh viên ${studentLabel}. Sinh viên có thể vào thi lại ngay.`,
      );
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Lỗi reset lượt làm bài.');
    } finally {
      setBusyId(null);
    }
  }

  async function handleResetAll() {
    setBusyId('ALL');
    setError('');
    setNotice('');
    try {
      const res = await fetch(`/api/v1/lessons/${lessonId}/quiz/attempts`, {
        method: 'DELETE',
        credentials: 'include',
        headers: { 'X-CSRF-Token': session.csrfToken },
      });
      if (!res.ok) {
        const body = (await res.json()) as ApiError;
        throw new Error(body.message || 'Không thể reset lượt làm bài cho cả lớp.');
      }
      const result = (await res.json()) as ResetQuizAttemptsResponse;
      setNotice(`✓ Đã reset toàn bộ ${result.deletedCount} lượt làm bài của lớp học phần.`);
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Lỗi reset toàn bộ lớp.');
    } finally {
      setBusyId(null);
    }
  }

  const totalAttemptsInClass = (data?.students ?? []).reduce((s, st) => s + st.attemptsUsed, 0);

  return (
    <div className="portal-table-card" style={{ marginTop: '16px', borderLeft: '4px solid #0284c7' }}>
      <div className="portal-table-header" style={{ flexWrap: 'wrap', gap: '10px' }}>
        <div>
          <h3 style={{ margin: 0 }}>🔄 Quản lý &amp; Reset lượt làm bài: {lessonTitle}</h3>
          {data && (
            <small style={{ color: '#64748b' }}>
              Giới hạn: {data.maxAttempts} lượt · Điểm đạt: {data.passScore}% · Tổng số lượt đã dùng:{' '}
              {totalAttemptsInClass}
            </small>
          )}
        </div>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          {totalAttemptsInClass > 0 && (
            <button
              type="button"
              className="uet-collapse-btn"
              style={{ color: '#dc2626', fontSize: '12px' }}
              disabled={busyId !== null}
              onClick={() => void handleResetAll()}
            >
              {busyId === 'ALL' ? 'Đang reset…' : '🔄 Reset lượt cả lớp'}
            </button>
          )}
          {onClose && (
            <button type="button" className="uet-collapse-btn" onClick={onClose}>
              Đóng
            </button>
          )}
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

      {loading ? (
        <p role="status">Đang tải danh sách lượt thi của sinh viên…</p>
      ) : !data || data.students.length === 0 ? (
        <p className="portal-empty-box">Chưa có sinh viên nào trong danh sách lớp học phần.</p>
      ) : (
        <table className="portal-data-table">
          <thead>
            <tr>
              <th>MSSV</th>
              <th>Sinh viên</th>
              <th>Số lượt đã dùng</th>
              <th>Điểm cao nhất</th>
              <th>Vi phạm giám sát</th>
              <th>Trạng thái</th>
              <th>Thao tác</th>
            </tr>
          </thead>
          <tbody>
            {data.students.map((st) => (
              <tr key={st.studentId}>
                <td>
                  <code>{st.studentCode ?? '—'}</code>
                </td>
                <td>
                  <strong>{st.studentName}</strong>
                  <div style={{ fontSize: '12px', color: '#64748b' }}>{st.studentEmail}</div>
                </td>
                <td>
                  <strong
                    style={{
                      color: st.attemptsUsed >= st.maxAttempts ? '#dc2626' : '#0f172a',
                    }}
                  >
                    {st.attemptsUsed}/{st.maxAttempts}
                  </strong>
                </td>
                <td>{st.bestScore !== null ? `${st.bestScore}%` : '—'}</td>
                <td style={{ color: st.totalViolations > 0 ? '#d97706' : '#64748b' }}>
                  {st.totalViolations}
                </td>
                <td>
                  {st.inProgress ? (
                    <span className="portal-status-pending">Đang làm bài</span>
                  ) : st.passed ? (
                    <span className="portal-status-active">Đã đạt</span>
                  ) : st.attemptsUsed >= st.maxAttempts ? (
                    <span className="portal-status-pending" style={{ color: '#dc2626' }}>
                      Hết lượt
                    </span>
                  ) : st.attemptsUsed > 0 ? (
                    <span className="role-chip">Chưa đạt</span>
                  ) : (
                    <span style={{ color: '#94a3b8', fontSize: '12px' }}>Chưa thi</span>
                  )}
                </td>
                <td>
                  <button
                    type="button"
                    className="uet-collapse-btn"
                    style={{
                      fontSize: '12px',
                      padding: '5px 10px',
                      color: st.attemptsUsed > 0 ? '#0284c7' : '#94a3b8',
                    }}
                    disabled={busyId !== null || st.attemptsUsed === 0}
                    onClick={() =>
                      void handleResetStudent(st.studentId, `${st.studentName} (${st.studentEmail})`)
                    }
                  >
                    {busyId === st.studentId ? 'Đang reset…' : '🔄 Reset lượt'}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
