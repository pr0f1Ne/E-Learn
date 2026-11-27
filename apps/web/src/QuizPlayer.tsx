import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  AuthSessionResponse,
  ProctorEventType,
  QuizAttemptView,
  QuizResultView,
  ReportProctorEventResponse,
  StudentQuizView,
} from '@learnflow/contracts';

export function QuizPlayer({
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
  const [view, setView] = useState<StudentQuizView | null>(null);
  const [attempt, setAttempt] = useState<QuizAttemptView | null>(null);
  const [result, setResult] = useState<QuizResultView | null>(null);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [currentIdx, setCurrentIdx] = useState(0);
  const [timeLeft, setTimeLeft] = useState<number | null>(null);
  const [violationCount, setViolationCount] = useState(0);
  const [proctorWarning, setProctorWarning] = useState('');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [autosaveStatus, setAutosaveStatus] = useState<'IDLE' | 'SAVING' | 'SAVED' | 'ERROR'>('IDLE');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const lastProctorAtRef = useRef(0);

  async function loadQuizView() {
    setLoading(true);
    setError('');
    try {
      const res = await fetch(`/api/v1/lessons/${lessonId}/quiz`, { credentials: 'include' });
      if (!res.ok) {
        const body = await res.json();
        throw new Error(body.message || 'Chưa thể tải bài Quiz');
      }
      const data = (await res.json()) as StudentQuizView;
      setView(data);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Lỗi tải bài Quiz');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadQuizView();
  }, [lessonId]);

  const enterFullscreenSafe = useCallback(async () => {
    try {
      if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
        await document.documentElement.requestFullscreen();
        setIsFullscreen(true);
      }
    } catch {
      // Một số môi trường headless/webview không hỗ trợ Fullscreen API
    }
  }, []);

  const reportViolation = useCallback(
    async (eventType: ProctorEventType, warningLabel: string) => {
      if (!attempt || attempt.status !== 'IN_PROGRESS') return;
      const now = Date.now();
      // Chống nhân đôi sự kiện khi trình duyệt bắn đồng thời visibilitychange + blur
      if (now - lastProctorAtRef.current < 2_000) return;
      lastProctorAtRef.current = now;

      setProctorWarning(warningLabel);
      try {
        const res = await fetch(`/api/v1/quiz-attempts/${attempt.id}/proctor-events`, {
          method: 'POST',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
            'X-CSRF-Token': session.csrfToken,
          },
          body: JSON.stringify({ eventType, details: warningLabel }),
        });
        if (!res.ok) return;
        const data = (await res.json()) as ReportProctorEventResponse;
        setViolationCount(data.violationCount);
        if (data.autoSubmitted && data.result) {
          if (document.fullscreenElement) {
            void document.exitFullscreen().catch(() => {});
          }
          setResult(data.result);
          setAttempt(null);
          if (data.result.passed) {
            onComplete();
          }
        }
      } catch {
        // Bỏ qua lỗi mạng tạm thời
      }
    },
    [attempt, onComplete, session.csrfToken],
  );

  // Giám sát Phòng thi Nâng cao (Tab Switch, Window Blur, Fullscreen Exit, Copy/Paste)
  useEffect(() => {
    if (!attempt || attempt.status !== 'IN_PROGRESS') return;

    function onVisibilityChange() {
      if (document.hidden) {
        void reportViolation(
          'TAB_HIDDEN',
          'Cảnh báo: Phát hiện chuyển sang tab trình duyệt khác trong giờ làm bài!',
        );
      }
    }

    function onWindowBlur() {
      void reportViolation(
        'WINDOW_BLUR',
        'Cảnh báo: Phát hiện rời tiêu điểm khỏi cửa sổ phòng thi!',
      );
    }

    function onFullscreenChange() {
      const active = Boolean(document.fullscreenElement);
      setIsFullscreen(active);
      if (!active && attempt?.requireFullscreen !== false) {
        void reportViolation(
          'FULLSCREEN_EXIT',
          'Cảnh báo: Bạn vừa thoát chế độ Toàn màn hình bắt buộc của phòng thi!',
        );
      }
    }

    function onCopyPaste(e: ClipboardEvent) {
      e.preventDefault();
      void reportViolation(
        'COPY_PASTE_BLOCKED',
        'Cảnh báo: Không được phép Sao chép / Dán (Copy/Paste) nội dung đề thi!',
      );
    }

    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('blur', onWindowBlur);
    document.addEventListener('fullscreenchange', onFullscreenChange);
    document.addEventListener('copy', onCopyPaste);
    document.addEventListener('cut', onCopyPaste);
    document.addEventListener('paste', onCopyPaste);

    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('blur', onWindowBlur);
      document.removeEventListener('fullscreenchange', onFullscreenChange);
      document.removeEventListener('copy', onCopyPaste);
      document.removeEventListener('cut', onCopyPaste);
      document.removeEventListener('paste', onCopyPaste);
    };
  }, [attempt, reportViolation]);

  // Countdown Timer
  useEffect(() => {
    if (!attempt || attempt.status !== 'IN_PROGRESS') return;

    const deadline = new Date(attempt.deadlineAt).getTime();
    const interval = setInterval(() => {
      const remaining = Math.max(0, Math.floor((deadline - Date.now()) / 1000));
      setTimeLeft(remaining);
      if (remaining <= 0) {
        clearInterval(interval);
        void handleSubmit();
      }
    }, 1000);

    return () => clearInterval(interval);
  }, [attempt?.id]);

  async function handleStart() {
    setLoading(true);
    setError('');
    setProctorWarning('');
    try {
      if (view?.requireFullscreen !== false) {
        await enterFullscreenSafe();
      }
      const res = await fetch(`/api/v1/lessons/${lessonId}/quiz/attempts`, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-CSRF-Token': session.csrfToken,
        },
      });

      if (!res.ok) {
        const body = await res.json();
        throw new Error(body.message || 'Không thể bắt đầu làm bài');
      }

      const attemptData = (await res.json()) as QuizAttemptView;
      const savedAnswers = attemptData.answers || {};
      const firstUnansweredIdx = attemptData.questions.findIndex((q) => !savedAnswers[q.id]);
      setAttempt(attemptData);
      setViolationCount(attemptData.violationCount ?? 0);
      setAnswers(savedAnswers);
      setCurrentIdx(
        firstUnansweredIdx !== -1
          ? firstUnansweredIdx
          : Math.max(0, attemptData.questions.length - 1),
      );
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Lỗi bắt đầu thi');
    } finally {
      setLoading(false);
    }
  }

  async function handleSelectOption(questionId: string, optionId: string) {
    if (!attempt || attempt.status !== 'IN_PROGRESS') return;

    setAnswers((prev) => ({ ...prev, [questionId]: optionId }));
    setAutosaveStatus('SAVING');

    try {
      const res = await fetch(`/api/v1/quiz-attempts/${attempt.id}/answers/${questionId}`, {
        method: 'PUT',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-CSRF-Token': session.csrfToken,
        },
        body: JSON.stringify({ optionId }),
      });

      if (!res.ok) throw new Error('Autosave thất bại');
      setAutosaveStatus('SAVED');
    } catch {
      setAutosaveStatus('ERROR');
    }
  }

  async function handleSubmit() {
    if (!attempt || submitting) return;
    setSubmitting(true);
    setError('');

    try {
      const res = await fetch(`/api/v1/quiz-attempts/${attempt.id}/submit`, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-CSRF-Token': session.csrfToken,
        },
      });

      if (!res.ok) {
        const body = await res.json();
        throw new Error(body.message || 'Lỗi nộp bài');
      }

      if (document.fullscreenElement) {
        void document.exitFullscreen().catch(() => {});
      }

      const resData = (await res.json()) as QuizResultView;
      setResult(resData);
      setAttempt(null);
      if (resData.passed) {
        onComplete();
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Không thể nộp bài');
    } finally {
      setSubmitting(false);
    }
  }

  function formatTime(seconds: number) {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  }

  if (loading) {
    return (
      <div className="course-empty">
        <p>Đang tải thông tin phòng thi giám sát…</p>
      </div>
    );
  }

  // Màn hình Kết quả sau khi nộp
  if (result) {
    return (
      <div className="lesson-content">
        <div style={{ textAlign: 'center', padding: '32px 16px' }}>
          {result.autoSubmittedByAntiCheat && (
            <div className="proctor-autosubmit-banner" role="alert">
              🚨 Bài thi đã bị <strong>Tự động thu bài</strong> do vượt ngưỡng vi phạm quy chế giám sát phòng thi ({result.violationCount} lần vi phạm).
            </div>
          )}
          <h1 style={{ color: result.passed ? '#087f76' : '#c84c4c' }}>
            {result.passed ? '🎉 Chúc mừng bạn đã Đạt!' : 'Chưa đạt điểm yêu cầu'}
          </h1>
          <p style={{ fontSize: '18px', margin: '16px 0' }}>
            Điểm số của bạn:{' '}
            <strong>
              {result.score}% / Yêu cầu {result.passScore}%
            </strong>
          </p>
          <p style={{ color: '#526b6a' }}>
            Trạng thái bài thi:{' '}
            {result.autoSubmittedByAntiCheat
              ? `Thu bài tự động (Vi phạm ${result.violationCount} lần)`
              : result.status === 'SUBMITTED'
                ? 'Đã nộp hợp lệ'
                : 'Đã quá thời gian'}
          </p>
          <button
            type="button"
            className="primary-button"
            style={{ marginTop: '20px' }}
            onClick={onBack}
          >
            ← Quay lại lớp học phần
          </button>
        </div>
      </div>
    );
  }

  // Màn hình Tổng quan Phòng thi trước khi bắt đầu
  if (!attempt && view) {
    return (
      <div className="lesson-content">
        <span className="role-chip">🛡️ PHÒNG THI TRỰC TUYẾN GIÁM SÁT CHỐNG GIAN LẬN</span>
        <h1 style={{ marginTop: '8px' }}>Bài kiểm tra trắc nghiệm</h1>
        <p style={{ color: '#526b6a', lineHeight: 1.6, margin: '10px 0 20px' }}>
          Đề thi gồm <strong>{view.questionsCount} câu hỏi</strong>. Hệ thống áp dụng chế độ chống gian lận nâng cao theo quy chế khảo thí đại học.
        </p>

        <div className="proctor-rules-box">
          <p>
            ⏱️ <strong>Thời gian làm bài:</strong> {view.durationMinutes} phút ·{' '}
            <strong>Điểm đạt:</strong> {view.passScore}% · <strong>Lượt thử:</strong>{' '}
            {view.attemptsUsed}/{view.maxAttempts}
          </p>
          <ul>
            <li>➡️ <strong>Làm bài một chiều:</strong> Sinh viên làm tuần tự từng câu, không được quay lại câu hỏi trước đó.</li>
            <li>🔀 <strong>Đảo đề thông minh:</strong> Thứ tự câu hỏi và các phương án trả lời được trộn ngẫu nhiên riêng biệt cho từng sinh viên.</li>
            <li>🖥️ <strong>Chế độ Toàn màn hình:</strong> Phòng thi tự động kích hoạt Fullscreen và vô hiệu hóa thao tác Copy/Paste đề thi.</li>
            <li>🚨 <strong>Giám sát chuyển Tab:</strong> Nếu chuyển tab, thu nhỏ cửa sổ hoặc thoát Fullscreen đủ <strong>{view.maxViolations ?? 3} lần</strong>, hệ thống sẽ <strong>tự động thu bài ngay lập tức</strong> và báo cáo Giảng viên.</li>
          </ul>
        </div>

        {error && <p className="form-error">{error}</p>}

        <div style={{ display: 'flex', gap: '12px', marginTop: '18px' }}>
          <button
            type="button"
            className="primary-button"
            disabled={!view.canAttempt}
            onClick={() => void handleStart()}
          >
            {view.canAttempt ? '🛡️ Vào Phòng thi Toàn màn hình' : 'Hết lượt làm bài'}
          </button>
        </div>
      </div>
    );
  }

  // Màn hình Đang làm bài (Quiz In Progress)
  if (attempt) {
    const currentQ = attempt.questions[currentIdx];
    const unansweredCount = attempt.questions.filter((q) => !answers[q.id]).length;
    const maxV = attempt.maxViolations ?? 3;

    return (
      <div
        className="lesson-content"
        onContextMenu={(e) => e.preventDefault()}
        style={{ userSelect: 'none' }}
      >
        {/* Thanh Khiên Giám sát Phòng thi (Anti-Cheat Proctor Shield) */}
        <div className={violationCount > 0 ? 'proctor-live-bar warning' : 'proctor-live-bar'}>
          <div>
            <strong>🛡️ Giám sát Phòng thi Đang Bật</strong> · Trộn đề theo mã phiên{' '}
            <code>{attempt.id.slice(0, 8)}</code>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            {!isFullscreen && attempt.requireFullscreen !== false && (
              <button
                type="button"
                className="switch-button"
                style={{ margin: 0, padding: '3px 9px', fontSize: '11px' }}
                onClick={() => void enterFullscreenSafe()}
              >
                ⛶ Bật lại Toàn màn hình
              </button>
            )}
            <span className="proctor-violation-pill">
              Vi phạm: {violationCount} / {maxV}
            </span>
          </div>
        </div>

        {proctorWarning && (
          <p className="form-error" role="alert" style={{ marginBottom: '14px' }}>
            ⚠️ {proctorWarning} (Vi phạm {violationCount}/{maxV} — chạm {maxV} lần sẽ tự động thu bài!)
          </p>
        )}

        {/* Header đếm ngược & Autosave indicator */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            borderBottom: '1px solid #d6e0dc',
            paddingBottom: '12px',
            marginBottom: '20px',
          }}
        >
          <div>
            <span className="role-chip">Lần thử {attempt.attemptNo}</span>
            <span
              style={{
                marginLeft: '12px',
                fontSize: '13px',
                color:
                  autosaveStatus === 'SAVED'
                    ? '#087f76'
                    : autosaveStatus === 'SAVING'
                      ? '#e5a22e'
                      : autosaveStatus === 'ERROR'
                        ? '#c84c4c'
                        : '#526b6a',
              }}
            >
              {autosaveStatus === 'SAVING' && 'Đang lưu…'}
              {autosaveStatus === 'SAVED' && '✓ Đã lưu'}
              {autosaveStatus === 'ERROR' && '⚠️ Lưu thất bại'}
            </span>
          </div>

          <div
            style={{
              fontWeight: 600,
              fontSize: '18px',
              color: timeLeft !== null && timeLeft < 60 ? '#c84c4c' : '#0b1f3a',
            }}
          >
            ⏱️ {timeLeft !== null ? formatTime(timeLeft) : '--:--'}
          </div>
        </div>

        {/* Nội dung câu hỏi hiện tại */}
        {currentQ && (
          <div>
            <p className="eyebrow">
              CÂU HỎI {currentIdx + 1} / {attempt.questions.length} ({currentQ.points} ĐIỂM)
            </p>
            <h2 style={{ margin: '12px 0 20px', fontSize: '20px' }}>{currentQ.prompt}</h2>

            <div style={{ display: 'grid', gap: '12px', marginBottom: '28px' }}>
              {currentQ.options.map((opt) => {
                const isSelected = answers[currentQ.id] === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => void handleSelectOption(currentQ.id, opt.id)}
                    style={{
                      textAlign: 'left',
                      padding: '16px',
                      borderRadius: '12px',
                      border: isSelected ? '2px solid #087f76' : '1px solid #b9cbc6',
                      background: isSelected ? '#e5f2ee' : 'white',
                      cursor: 'pointer',
                      font: 'inherit',
                      color: isSelected ? '#087f76' : '#102640',
                      fontWeight: isSelected ? 600 : 400,
                    }}
                  >
                    {opt.content}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Điều hướng một chiều: Câu tiếp -> ở câu cuối chuyển thành Nộp bài thi */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '12px',
          }}
        >
          <small style={{ color: '#526b6a' }}>
            {currentQ && answers[currentQ.id]
              ? '✓ Đã chọn đáp án câu này (Lưu ý: không thể quay lại sau khi bấm Câu tiếp)'
              : 'Hãy chọn đáp án trước khi chuyển sang câu tiếp theo'}
          </small>

          <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
            {currentIdx < attempt.questions.length - 1 ? (
              <button
                type="button"
                className="primary-button"
                onClick={() =>
                  setCurrentIdx((i) => Math.min(attempt.questions.length - 1, i + 1))
                }
              >
                Câu tiếp →
              </button>
            ) : (
              <>
                <small style={{ color: '#526b6a' }}>
                  {unansweredCount > 0
                    ? `Còn ${unansweredCount} câu chưa chọn`
                    : 'Đã hoàn thành tất cả câu hỏi'}
                </small>
                <button
                  type="button"
                  className="primary-button"
                  disabled={submitting}
                  onClick={() => void handleSubmit()}
                >
                  {submitting ? 'Đang chấm điểm…' : 'Nộp bài thi'}
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    );
  }

  return null;
}
