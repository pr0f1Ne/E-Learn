import { useCallback, useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import type {
  ApiError,
  AttendanceRecordView,
  AttendanceStatus,
  AuthSessionResponse,
  CourseAttendanceResponse,
} from '@learnflow/contracts';

const STATUS_OPTIONS: Array<{ value: AttendanceStatus; label: string; color: string }> = [
  { value: 'PRESENT', label: '✓ Có mặt', color: '#16a34a' },
  { value: 'LATE', label: '⏰ Đi muộn', color: '#d97706' },
  { value: 'EXCUSED', label: '📝 Có phép', color: '#0284c7' },
  { value: 'ABSENT', label: '✗ Vắng', color: '#dc2626' },
];

export function RollCallAttendance({
  courseId,
  session,
}: {
  courseId: string;
  session: AuthSessionResponse;
}) {
  const [data, setData] = useState<CourseAttendanceResponse | null>(null);
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(null);
  const [draftRecords, setDraftRecords] = useState<AttendanceRecordView[]>([]);
  const [newTitle, setNewTitle] = useState('');
  const [newDate, setNewDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadAttendance = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch(`/api/v1/courses/${courseId}/attendance`, {
        credentials: 'include',
      });
      if (!res.ok) {
        const body = (await res.json()) as ApiError;
        throw new Error(body.message || 'Không thể tải dữ liệu điểm danh.');
      }
      const body = (await res.json()) as CourseAttendanceResponse;
      setData(body);
      const firstSess = body.sessions[0] ?? null;
      if (firstSess) {
        setSelectedSessionId((prev) => {
          const matched = body.sessions.find((s) => s.id === prev) ?? firstSess;
          setDraftRecords(matched.records);
          return matched.id;
        });
      } else {
        setSelectedSessionId(null);
        setDraftRecords([]);
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Lỗi kết nối máy chủ.');
    } finally {
      setLoading(false);
    }
  }, [courseId]);

  useEffect(() => {
    void loadAttendance();
  }, [loadAttendance]);

  function handleSelectSession(sessionId: string) {
    setSelectedSessionId(sessionId);
    const found = data?.sessions.find((s) => s.id === sessionId);
    if (found) {
      setDraftRecords(found.records);
    }
  }

  async function handleCreateSession(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const isoDate = newDate ? new Date(`${newDate}T08:00:00Z`).toISOString() : undefined;
      const res = await fetch(`/api/v1/courses/${courseId}/attendance/sessions`, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-CSRF-Token': session.csrfToken,
        },
        body: JSON.stringify({
          title: newTitle.trim(),
          ...(isoDate ? { sessionDate: isoDate } : {}),
        }),
      });
      if (!res.ok) {
        const body = (await res.json()) as ApiError;
        throw new Error(body.message);
      }
      const updated = (await res.json()) as CourseAttendanceResponse;
      setData(updated);
      setNewTitle('');
      if (updated.sessions[0]) {
        setSelectedSessionId(updated.sessions[0].id);
        setDraftRecords(updated.sessions[0].records);
      }
      setNotice('✓ Đã khởi tạo buổi điểm danh mới (mặc định tích sẵn Có mặt cho cả lớp).');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Không thể tạo buổi điểm danh.');
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveRecords() {
    if (!selectedSessionId || draftRecords.length === 0) return;
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const res = await fetch(
        `/api/v1/courses/${courseId}/attendance/sessions/${selectedSessionId}`,
        {
          method: 'PUT',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
            'X-CSRF-Token': session.csrfToken,
          },
          body: JSON.stringify({
            records: draftRecords.map((r) => ({
              studentId: r.studentId,
              status: r.status,
              note: r.note,
            })),
          }),
        },
      );
      if (!res.ok) {
        const body = (await res.json()) as ApiError;
        throw new Error(body.message);
      }
      const updated = (await res.json()) as CourseAttendanceResponse;
      setData(updated);
      setNotice('✓ Đã lưu bảng điểm danh và đồng bộ điểm Chuyên cần vào Sổ điểm lớp!');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Lưu điểm danh thất bại.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteSession(sessionId: string) {
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const res = await fetch(`/api/v1/courses/${courseId}/attendance/sessions/${sessionId}`, {
        method: 'DELETE',
        credentials: 'include',
        headers: { 'X-CSRF-Token': session.csrfToken },
      });
      if (!res.ok) throw new Error('Không thể xóa buổi điểm danh.');
      setNotice('Đã xóa buổi điểm danh.');
      await loadAttendance();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Lỗi xóa buổi điểm danh.');
    } finally {
      setSaving(false);
    }
  }

  function markAllPresent() {
    setDraftRecords((prev) => prev.map((r) => ({ ...r, status: 'PRESENT' })));
  }

  if (loading) {
    return <p role="status">Đang tải dữ liệu điểm danh lớp học phần…</p>;
  }

  if (!data) {
    return <p className="form-error">{error || 'Không có dữ liệu điểm danh.'}</p>;
  }

  if (!data.canManage) {
    const mySummary = data.summaries[0];
    return (
      <div className="uet-section-panel">
        <h2 className="uet-home-heading">Roll Call Attendance (Chuyên cần Cá nhân)</h2>
        {mySummary && (
          <div className="portal-kpi-grid">
            <div className="portal-kpi-card">
              <span className="portal-kpi-label">ĐIỂM CHUYÊN CẦN (10%)</span>
              <strong className="portal-kpi-value">{mySummary.attendanceScore10.toFixed(1)} / 10</strong>
              <small>Tổng số buổi: {mySummary.totalSessions}</small>
            </div>
            <div className="portal-kpi-card">
              <span className="portal-kpi-label">CÓ MẶT / MUỘN / CÓ PHÉP</span>
              <strong className="portal-kpi-value" style={{ color: '#16a34a' }}>
                {mySummary.presentCount} / {mySummary.lateCount} / {mySummary.excusedCount}
              </strong>
              <small>Vắng không phép: {mySummary.absentCount} buổi</small>
            </div>
          </div>
        )}

        {data.sessions.length === 0 ? (
          <p className="portal-empty-box">Giảng viên chưa tạo buổi điểm danh nào cho lớp học phần này.</p>
        ) : (
          <table className="portal-data-table">
            <thead>
              <tr>
                <th>Buổi học</th>
                <th>Ngày điểm danh</th>
                <th>Trạng thái</th>
                <th>Ghi chú của giảng viên</th>
              </tr>
            </thead>
            <tbody>
              {data.sessions.map((sess) => {
                const rec = sess.records[0];
                const meta = STATUS_OPTIONS.find((o) => o.value === rec?.status) ?? STATUS_OPTIONS[0]!;
                return (
                  <tr key={sess.id}>
                    <td><strong>{sess.title}</strong></td>
                    <td>{new Date(sess.sessionDate).toLocaleDateString('vi-VN')}</td>
                    <td>
                      <strong style={{ color: meta.color }}>{meta.label}</strong>
                    </td>
                    <td>{rec?.note || '—'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    );
  }

  return (
    <div className="uet-section-panel">
      <h2 className="uet-home-heading">Roll Call Attendance (Điểm danh Lớp học phần)</h2>

      {error && <p className="form-error" role="alert">{error}</p>}
      {notice && <p className="portal-notice-success" role="status">{notice}</p>}

      <form onSubmit={(e) => void handleCreateSession(e)} className="uet-inline-form">
        <strong>➕ Tạo buổi điểm danh mới</strong>
        <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr auto', gap: '10px', alignItems: 'end' }}>
          <div>
            <label style={{ fontSize: '12px', fontWeight: 600 }}>Tên buổi học</label>
            <input
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder={`Buổi ${data.sessions.length + 1} - Lý thuyết / Thực hành`}
              required
            />
          </div>
          <div>
            <label style={{ fontSize: '12px', fontWeight: 600 }}>Ngày học</label>
            <input
              type="date"
              value={newDate}
              onChange={(e) => setNewDate(e.target.value)}
              required
            />
          </div>
          <button type="submit" className="primary-button" disabled={saving}>
            + Mở buổi điểm danh
          </button>
        </div>
      </form>

      {data.sessions.length > 0 && (
        <div className="portal-table-card">
          <div className="portal-table-header" style={{ flexWrap: 'wrap', gap: '10px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              <strong>Chọn buổi:</strong>
              <select
                value={selectedSessionId ?? ''}
                onChange={(e) => handleSelectSession(e.target.value)}
                style={{ padding: '6px 10px', borderRadius: '6px', border: '1px solid #cbd5e1' }}
              >
                {data.sessions.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.title} ({new Date(s.sessionDate).toLocaleDateString('vi-VN')})
                  </option>
                ))}
              </select>
            </div>

            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <button type="button" className="uet-collapse-btn" onClick={markAllPresent}>
                ✓ Đánh dấu tất cả Có mặt
              </button>
              {selectedSessionId && (
                <button
                  type="button"
                  className="uet-collapse-btn"
                  style={{ color: '#dc2626' }}
                  disabled={saving}
                  onClick={() => void handleDeleteSession(selectedSessionId)}
                >
                  🗑 Xóa buổi này
                </button>
              )}
              <button
                type="button"
                className="primary-button"
                style={{ padding: '6px 14px', fontSize: '13px' }}
                disabled={saving || draftRecords.length === 0}
                onClick={() => void handleSaveRecords()}
              >
                {saving ? 'Đang lưu…' : '💾 Lưu bảng điểm danh'}
              </button>
            </div>
          </div>

          {draftRecords.length === 0 ? (
            <p className="portal-empty-box">
              Lớp chưa có sinh viên nào đăng ký. Bạn có thể thêm sinh viên bằng Gmail tại mục <strong>People</strong>.
            </p>
          ) : (
            <table className="portal-data-table">
              <thead>
                <tr>
                  <th>MSSV</th>
                  <th>Họ và tên</th>
                  <th>Trạng thái điểm danh</th>
                  <th>Ghi chú</th>
                </tr>
              </thead>
              <tbody>
                {draftRecords.map((rec, idx) => (
                  <tr key={rec.studentId}>
                    <td><code>{rec.studentCode ?? '—'}</code></td>
                    <td>
                      <strong>{rec.studentName}</strong>
                      <div style={{ fontSize: '12px', color: '#64748b' }}>{rec.studentEmail}</div>
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                        {STATUS_OPTIONS.map((opt) => {
                          const active = rec.status === opt.value;
                          return (
                            <button
                              key={opt.value}
                              type="button"
                              onClick={() =>
                                setDraftRecords((prev) =>
                                  prev.map((item, i) =>
                                    i === idx ? { ...item, status: opt.value } : item,
                                  ),
                                )
                              }
                              style={{
                                padding: '4px 9px',
                                borderRadius: '999px',
                                fontSize: '12px',
                                fontWeight: 700,
                                cursor: 'pointer',
                                border: active ? `2px solid ${opt.color}` : '1px solid #cbd5e1',
                                background: active ? '#f8fafc' : '#ffffff',
                                color: active ? opt.color : '#64748b',
                              }}
                            >
                              {opt.label}
                            </button>
                          );
                        })}
                      </div>
                    </td>
                    <td>
                      <input
                        value={rec.note}
                        onChange={(e) =>
                          setDraftRecords((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, note: e.target.value } : item,
                            ),
                          )
                        }
                        placeholder="Ghi chú (nếu có)…"
                        style={{ padding: '5px 8px', fontSize: '12px', width: '100%' }}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {data.summaries.length > 0 && (
        <div className="portal-table-card" style={{ marginTop: '14px' }}>
          <div className="portal-table-header">
            <h3>Tổng hợp Chuyên cần Sinh viên ({data.sessions.length} buổi)</h3>
          </div>
          <table className="portal-data-table">
            <thead>
              <tr>
                <th>MSSV</th>
                <th>Sinh viên</th>
                <th>Có mặt</th>
                <th>Đi muộn</th>
                <th>Có phép</th>
                <th>Vắng</th>
                <th>Điểm Chuyên cần (Hệ 10)</th>
              </tr>
            </thead>
            <tbody>
              {data.summaries.map((sum) => (
                <tr key={sum.studentId}>
                  <td><code>{sum.studentCode ?? '—'}</code></td>
                  <td><strong>{sum.studentName}</strong></td>
                  <td style={{ color: '#16a34a', fontWeight: 700 }}>{sum.presentCount}</td>
                  <td style={{ color: '#d97706' }}>{sum.lateCount}</td>
                  <td style={{ color: '#0284c7' }}>{sum.excusedCount}</td>
                  <td style={{ color: sum.absentCount > 0 ? '#dc2626' : '#64748b', fontWeight: 700 }}>
                    {sum.absentCount}
                  </td>
                  <td><strong>{sum.attendanceScore10.toFixed(1)}</strong></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
