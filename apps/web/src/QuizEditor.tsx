import { useState } from 'react';
import type { FormEvent } from 'react';
import type { AuthSessionResponse, ConfigureQuizInput } from '@learnflow/contracts';
import { QuizAttemptManager } from './QuizAttemptManager';

type QuestionDraft = {
  prompt: string;
  points: number;
  options: Array<{ content: string; isCorrect: boolean }>;
};

export function QuizEditor({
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
  const [durationMinutes, setDurationMinutes] = useState(15);
  const [maxAttempts, setMaxAttempts] = useState(3);
  const [passScore, setPassScore] = useState(80);
  const [shuffleQuestions, setShuffleQuestions] = useState(true);
  const [shuffleOptions, setShuffleOptions] = useState(true);
  const [requireFullscreen, setRequireFullscreen] = useState(true);
  const [maxViolations, setMaxViolations] = useState(3);
  const [questions, setQuestions] = useState<QuestionDraft[]>([
    {
      prompt: 'Câu hỏi 1: Lựa chọn nào sau đây là chính xác?',
      points: 10,
      options: [
        { content: 'Đáp án A (Đúng)', isCorrect: true },
        { content: 'Đáp án B (Sai)', isCorrect: false },
        { content: 'Đáp án C (Sai)', isCorrect: false },
        { content: 'Đáp án D (Sai)', isCorrect: false },
      ],
    },
  ]);
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  function addQuestion() {
    setQuestions([
      ...questions,
      {
        prompt: `Câu hỏi ${questions.length + 1}: `,
        points: 10,
        options: [
          { content: 'Đáp án A', isCorrect: true },
          { content: 'Đáp án B', isCorrect: false },
        ],
      },
    ]);
  }

  function addOption(qIdx: number) {
    const next = [...questions];
    const targetQ = next[qIdx];
    if (targetQ) {
      targetQ.options.push({ content: '', isCorrect: false });
      setQuestions(next);
    }
  }

  function setCorrectOption(qIdx: number, oIdx: number) {
    const next = [...questions];
    const targetQ = next[qIdx];
    if (targetQ) {
      targetQ.options = targetQ.options.map((opt, idx) => ({
        ...opt,
        isCorrect: idx === oIdx,
      }));
      setQuestions(next);
    }
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setErrorMsg('');
    setStatusMsg('');

    const payload: ConfigureQuizInput = {
      durationMinutes,
      maxAttempts,
      passScore,
      shuffleQuestions,
      shuffleOptions,
      requireFullscreen,
      maxViolations,
      questions: questions.map((q, qIdx) => ({
        prompt: q.prompt,
        position: qIdx + 1,
        points: q.points,
        options: q.options.map((o, oIdx) => ({
          content: o.content,
          isCorrect: o.isCorrect,
          position: oIdx + 1,
        })),
      })),
    };

    try {
      const res = await fetch(`/api/v1/lessons/${lessonId}/quiz`, {
        method: 'PUT',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-CSRF-Token': session.csrfToken,
        },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const body = await res.json();
        throw new Error(body.message || 'Lỗi lưu cấu hình Quiz');
      }

      setStatusMsg('✅ Đã lưu cấu hình bài Quiz thành công!');
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể lưu Quiz');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="course-form" style={{ marginTop: '20px', border: '2px solid #087f76' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h2>Soạn bài Quiz: {lessonTitle}</h2>
        <button type="button" className="switch-button" onClick={onClose}>
          Đóng
        </button>
      </div>

      <form onSubmit={handleSave}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '12px' }}>
          <div>
            <label>Thời lượng (phút)</label>
            <input
              type="number"
              min="1"
              max="180"
              value={durationMinutes}
              onChange={(e) => setDurationMinutes(Number(e.target.value))}
              required
            />
          </div>
          <div>
            <label>Số lần thử tối đa</label>
            <input
              type="number"
              min="1"
              max="10"
              value={maxAttempts}
              onChange={(e) => setMaxAttempts(Number(e.target.value))}
              required
            />
          </div>
          <div>
            <label>Điểm đạt (%)</label>
            <input
              type="number"
              min="1"
              max="100"
              value={passScore}
              onChange={(e) => setPassScore(Number(e.target.value))}
              required
            />
          </div>
        </div>

        <div
          style={{
            marginTop: '14px',
            padding: '12px 14px',
            background: '#eff6ff',
            border: '1px solid #bfdbfe',
            borderRadius: '10px',
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
            gap: '10px',
            alignItems: 'center',
          }}
        >
          <label style={{ display: 'flex', alignItems: 'center', gap: '6px', margin: 0 }}>
            <input
              type="checkbox"
              checked={shuffleQuestions}
              onChange={(e) => setShuffleQuestions(e.target.checked)}
            />
            Trộn thứ tự câu hỏi
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: '6px', margin: 0 }}>
            <input
              type="checkbox"
              checked={shuffleOptions}
              onChange={(e) => setShuffleOptions(e.target.checked)}
            />
            Trộn thứ tự đáp án
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: '6px', margin: 0 }}>
            <input
              type="checkbox"
              checked={requireFullscreen}
              onChange={(e) => setRequireFullscreen(e.target.checked)}
            />
            Bắt buộc Fullscreen
          </label>
          <div>
            <label style={{ fontSize: '12px' }}>Ngưỡng thu bài tự động (vi phạm)</label>
            <input
              type="number"
              min="1"
              max="10"
              value={maxViolations}
              onChange={(e) => setMaxViolations(Number(e.target.value))}
              required
            />
          </div>
        </div>

        <h3 style={{ marginTop: '24px' }}>Danh sách câu hỏi</h3>
        {questions.map((q, qIdx) => (
          <div
            key={qIdx}
            style={{
              background: '#f8faf9',
              padding: '16px',
              borderRadius: '12px',
              marginBottom: '16px',
              border: '1px solid #d6e0dc',
            }}
          >
            <label>Nội dung câu {qIdx + 1}</label>
            <input
              type="text"
              value={q.prompt}
              onChange={(e) => {
                const next = [...questions];
                const target = next[qIdx];
                if (target) {
                  target.prompt = e.target.value;
                  setQuestions(next);
                }
              }}
              required
            />

            <label style={{ marginTop: '8px' }}>Các lựa chọn (chọn nút radio cho đáp án đúng)</label>
            {q.options.map((opt, oIdx) => (
              <div
                key={oIdx}
                style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '6px' }}
              >
                <input
                  type="radio"
                  name={`correct-${qIdx}`}
                  checked={opt.isCorrect}
                  onChange={() => setCorrectOption(qIdx, oIdx)}
                  style={{ width: 'auto' }}
                  required
                />
                <input
                  type="text"
                  value={opt.content}
                  placeholder={`Lựa chọn ${oIdx + 1}`}
                  onChange={(e) => {
                    const next = [...questions];
                    const targetQ = next[qIdx];
                    if (targetQ && targetQ.options[oIdx]) {
                      targetQ.options[oIdx].content = e.target.value;
                      setQuestions(next);
                    }
                  }}
                  required
                />
              </div>
            ))}

            <button
              type="button"
              className="text-button"
              style={{ marginTop: '8px', fontSize: '13px' }}
              onClick={() => addOption(qIdx)}
            >
              + Thêm lựa chọn
            </button>
          </div>
        ))}

        <div style={{ display: 'flex', gap: '12px', marginTop: '16px' }}>
          <button type="button" className="switch-button" onClick={addQuestion}>
            + Thêm câu hỏi
          </button>
          <button type="submit" className="primary-button" disabled={saving}>
            {saving ? 'Đang lưu…' : 'Lưu cấu hình Quiz'}
          </button>
        </div>

        {statusMsg && <p style={{ color: '#087f76', marginTop: '12px' }}>{statusMsg}</p>}
        {errorMsg && <p className="form-error">{errorMsg}</p>}
      </form>

      <QuizAttemptManager lessonId={lessonId} lessonTitle={lessonTitle} session={session} />
    </div>
  );
}
