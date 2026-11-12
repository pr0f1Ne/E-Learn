import { useEffect, useRef, useState } from 'react';
import type {
  AuthSessionResponse,
  CourseProgressResponse,
  CourseSummary,
  PlaybackResponse,
} from '@learnflow/contracts';
import { QuizPlayer } from './QuizPlayer';
import { AssignmentPlayer } from './AssignmentPlayer';

type Lesson = {
  id: string;
  title: string;
  type: 'VIDEO' | 'PDF' | 'QUIZ' | 'ASSIGNMENT';
  required: boolean;
};
type Detail = CourseSummary & { modules: Array<{ id: string; title: string; lessons: Lesson[] }> };

export function LearningPlayer({
  courseId,
  session,
  onBack,
}: {
  courseId: string;
  session: AuthSessionResponse;
  onBack: () => void;
}) {
  const [course, setCourse] = useState<Detail | null>(null);
  const [selected, setSelected] = useState<Lesson | null>(null);
  const [playback, setPlayback] = useState<PlaybackResponse | null>(null);
  const [progress, setProgress] = useState<CourseProgressResponse | null>(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const seq = useRef(0);
  const lastSent = useRef(0);

  async function refreshProgress() {
    const response = await fetch(`/api/v1/courses/${courseId}/progress`, {
      credentials: 'include',
    });
    if (response.ok) setProgress((await response.json()) as CourseProgressResponse);
  }
  useEffect(() => {
    void (async () => {
      try {
        const response = await fetch(`/api/v1/courses/${courseId}`, { credentials: 'include' });
        if (!response.ok) throw new Error('Không thể tải khóa học.');
        const body = (await response.json()) as Detail;
        setCourse(body);
        setSelected(
          body.modules
            .flatMap((module) => module.lessons)
            .find((lesson) => lesson.type === 'VIDEO' || lesson.type === 'PDF') ?? null,
        );
        await refreshProgress();
      } catch (reason) {
        setError(reason instanceof Error ? reason.message : 'Không thể kết nối.');
      }
    })();
  }, [courseId]);
  useEffect(() => {
    if (!selected || (selected.type !== 'VIDEO' && selected.type !== 'PDF')) return;
    setPlayback(null);
    setMessage('Đang xin quyền truy cập học liệu…');
    void fetch(`/api/v1/lessons/${selected.id}/playback`, { credentials: 'include' })
      .then(async (response) => {
        if (!response.ok)
          throw new Error('Học liệu chưa sẵn sàng hoặc bạn không có quyền truy cập.');
        return response.json() as Promise<PlaybackResponse>;
      })
      .then((body) => {
        setPlayback(body);
        setMessage('');
        lastSent.current = 0;
      })
      .catch((reason: unknown) => {
        setPlayback(null);
        setError(reason instanceof Error ? reason.message : 'Không thể tải học liệu.');
      });
  }, [selected?.id]);

  async function record(
    kind: 'VIDEO_HEARTBEAT' | 'PDF_COMPLETE',
    startSec?: number,
    endSec?: number,
    resumeSec?: number,
  ) {
    if (!selected) return;
    const response = await fetch(`/api/v1/lessons/${selected.id}/progress-events`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': session.csrfToken },
      body: JSON.stringify({
        eventId: crypto.randomUUID(),
        seq: ++seq.current,
        kind,
        startSec,
        endSec,
        resumeSec,
      }),
    });
    if (!response.ok) throw new Error('Tiến độ chưa được lưu. Hãy thử lại.');
    await refreshProgress();
    setMessage(kind === 'PDF_COMPLETE' ? 'Đã ghi nhận bạn đã đọc tài liệu.' : 'Đã lưu tiến độ.');
  }

  return (
    <section className="learning-page">
      <button className="switch-button" type="button" onClick={onBack}>
        ← Khóa học của tôi
      </button>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      {course && (
        <div className="learning-layout">
          <aside>
            <p className="eyebrow">{progress ? `${progress.percent}% HOÀN THÀNH` : 'ĐANG TẢI'}</p>
            <h2>{course.title}</h2>
            {course.modules.map((module) => (
              <div key={module.id}>
                <h3>{module.title}</h3>
                {module.lessons.map((lesson) => (
                  <button
                    className={selected?.id === lesson.id ? 'lesson-link active' : 'lesson-link'}
                    type="button"
                    key={lesson.id}
                    onClick={() => setSelected(lesson)}
                  >
                    {lesson.title}
                  </button>
                ))}
              </div>
            ))}
          </aside>
          <main className="lesson-content">
            <p className="eyebrow">BÀI HỌC</p>
            <h1>{selected?.title ?? 'Chọn bài học'}</h1>
            {message && <p role="status">{message}</p>}
            {playback?.kind === 'VIDEO' && (
              <video
                controls
                src={playback.url}
                onTimeUpdate={(event) => {
                  const now = event.currentTarget.currentTime;
                  if (now - lastSent.current >= 15) {
                    const start = lastSent.current;
                    lastSent.current = now;
                    void record('VIDEO_HEARTBEAT', start, now, now).catch((reason: unknown) =>
                      setError(reason instanceof Error ? reason.message : 'Lưu tiến độ thất bại.'),
                    );
                  }
                }}
                onPause={(event) => {
                  const now = event.currentTarget.currentTime;
                  if (now > lastSent.current) {
                    const start = lastSent.current;
                    lastSent.current = now;
                    void record('VIDEO_HEARTBEAT', start, now, now).catch(() => {});
                  }
                }}
              />
            )}
            {playback?.kind === 'PDF' && (
              <>
                <iframe title={selected?.title} src={playback.url} />
                <button
                  className="primary-button"
                  type="button"
                  onClick={() =>
                    void record('PDF_COMPLETE').catch((reason: unknown) =>
                      setError(reason instanceof Error ? reason.message : 'Lưu tiến độ thất bại.'),
                    )
                  }
                >
                  Đã đọc tài liệu
                </button>
              </>
            )}
            {selected?.type === 'QUIZ' && (
              <QuizPlayer
                lessonId={selected.id}
                session={session}
                onComplete={() => void refreshProgress()}
                onBack={onBack}
              />
            )}
            {selected?.type === 'ASSIGNMENT' && (
              <AssignmentPlayer
                lessonId={selected.id}
                session={session}
                onComplete={() => void refreshProgress()}
                onBack={onBack}
              />
            )}
          </main>
        </div>
      )}
    </section>
  );
}
