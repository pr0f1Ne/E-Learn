import { useEffect, useState } from 'react';
import type {
  AuthSessionResponse,
  QuizAttemptView,
  QuizResultView,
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
  const [autosaveStatus, setAutosaveStatus] = useState<'IDLE' | 'SAVING' | 'SAVED' | 'ERROR'>('IDLE');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  // 1. Tải thông tin Quiz ban đầu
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

  // 2. Countdown Timer
  useEffect(() => {
    if (!attempt || attempt.status !== 'IN_PROGRESS') return;

    const deadline = new Date(attempt.deadlineAt).getTime();
    const interval = setInterval(() => {
      const remaining = Math.max(0, Math.floor((deadline - Date.now()) / 1000));
      setTimeLeft(remaining);
      if (remaining <= 0) {
        clearInterval(interval);
        void handleAutoSubmitOnExpire();
      }
    }, 1000);

    return () => clearInterval(interval);
  }, [attempt?.id]);

  // 3. Bắt đầu lượt thi mới
  async function handleStart() {
    setLoading(true);
    setError('');
    try {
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
      setAttempt(attemptData);
      setAnswers(attemptData.answers || {});
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Lỗi bắt đầu thi');
    } finally {
      setLoading(false);
    }
  }

  // 4. Chọn đáp án & Autosave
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

  // 5. Nộp bài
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

  async function handleAutoSubmitOnExpire() {
    if (!attempt) return;
    await handleSubmit();
  }

  function formatTime(seconds: number) {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  }

  if (loading) {
    return (
      <div className="course-empty">
        <p>Đang tải thông tin bài kiểm tra…</p>
      </div>
    );
  }

  // Màn hình Kết quả sau khi nộp
  if (result) {
    return (
      <div className="lesson-content">
        <div style={{ textAlign: 'center', padding: '32px 16px' }}>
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
            Trạng thái bài thi: {result.status === 'SUBMITTED' ? 'Đã nộp thành công' : 'Đã quá thời gian'}
          </p>
          <button
            type="button"
            className="primary-button"
            style={{ marginTop: '20px' }}
            onClick={onBack}
          >
            ← Quay lại bài học
          </button>
        </div>
      </div>
    );
  }

  // Màn hình Tổng quan Quiz trước khi bắt đầu
  if (!attempt && view) {
    return (
      <div className="lesson-content">
        <h1>Bài kiểm tra trắc nghiệm</h1>
        <p style={{ color: '#526b6a', lineHeight: 1.6, margin: '12px 0 24px' }}>
          Bài kiểm tra gồm {view.questionsCount} câu hỏi, giúp đánh giá mức độ hiểu bài của bạn.
        </p>

        <div
          style={{
            background: '#f8faf9',
            padding: '20px',
            borderRadius: '16px',
            border: '1px solid #d6e0dc',
            maxWidth: '460px',
            marginBottom: '24px',
          }}
        >
          <p>
            ⏱️ <strong>Thời gian làm bài:</strong> {view.durationMinutes} phút
          </p>
          <p>
            🎯 <strong>Điểm đạt yêu cầu:</strong> {view.passScore}%
          </p>
          <p>
            🔄 <strong>Lượt đã thử:</strong> {view.attemptsUsed} / {view.maxAttempts}
          </p>
        </div>

        {error && <p className="form-error">{error}</p>}

        <div style={{ display: 'flex', gap: '12px' }}>
          <button
            type="button"
            className="primary-button"
            disabled={!view.canAttempt}
            onClick={handleStart}
          >
            {view.canAttempt ? 'Bắt đầu làm bài' : 'Hết lượt làm bài'}
          </button>
        </div>
      </div>
    );
  }

  // Màn hình Đang làm bài (Quiz In Progress)
  if (attempt) {
    const currentQ = attempt.questions[currentIdx];
    const unansweredCount = attempt.questions.filter((q) => !answers[q.id]).length;

    return (
      <div className="lesson-content">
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
                    onClick={() => handleSelectOption(currentQ.id, opt.id)}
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

        {/* Điều hướng câu trước/sau & Nộp bài */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '12px',
          }}
        >
          <div style={{ display: 'flex', gap: '8px' }}>
            <button
              type="button"
              className="switch-button"
              disabled={currentIdx === 0}
              onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
            >
              ← Câu trước
            </button>
            <button
              type="button"
              className="switch-button"
              disabled={currentIdx === attempt.questions.length - 1}
              onClick={() => setCurrentIdx((i) => Math.min(attempt.questions.length - 1, i + 1))}
            >
              Câu tiếp →
            </button>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
            <small style={{ color: '#526b6a' }}>
              {unansweredCount > 0 ? `Còn ${unansweredCount} câu chưa chọn` : 'Đã làm hết các câu'}
            </small>
            <button
              type="button"
              className="primary-button"
              disabled={submitting}
              onClick={handleSubmit}
            >
              {submitting ? 'Đang chấm điểm…' : 'Nộp bài thi'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return null;
}
