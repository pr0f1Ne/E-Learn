import { useCallback, useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import type {
  ApiError,
  AuthSessionResponse,
  CourseSummary,
  MediaAssetStatus,
  MediaUploadInitResponse,
} from '@learnflow/contracts';
import { QuizEditor } from './QuizEditor';
import { AssignmentEditor } from './AssignmentEditor';
import { CourseGradebook } from './CourseGradebook';

type Lesson = {
  id: string;
  title: string;
  type: string;
  required: boolean;
  activeVersion: { id: string; mediaAsset: { id: string; status: string } | null } | null;
};
type CourseDetailData = CourseSummary & {
  modules: Array<{ id: string; title: string; lessons: Lesson[] }>;
};

export function CourseDetail({
  courseId,
  session,
  onBack,
  embedded = false,
}: {
  courseId: string;
  session: AuthSessionResponse | null;
  onBack: () => void;
  embedded?: boolean;
}) {
  const [course, setCourse] = useState<CourseDetailData | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [moduleTitle, setModuleTitle] = useState('');
  const [lessonTitle, setLessonTitle] = useState('');
  const [moduleId, setModuleId] = useState('');
  const [lessonType, setLessonType] = useState('VIDEO');
  const [mediaLessonId, setMediaLessonId] = useState('');
  const [uploadStatus, setUploadStatus] = useState('');
  const [durationSec, setDurationSec] = useState('');
  const [enrollmentNotice, setEnrollmentNotice] = useState('');
  const [editingQuizLesson, setEditingQuizLesson] = useState<{ id: string; title: string } | null>(
    null,
  );
  const [editingAssignmentLesson, setEditingAssignmentLesson] = useState<{
    id: string;
    title: string;
  } | null>(null);
  const [showGradebook, setShowGradebook] = useState(false);
  const canEdit =
    (session?.user.role === 'INSTRUCTOR' || session?.user.role === 'ADMIN') &&
    (course?.status === 'DRAFT' || course?.status === 'PUBLISHED');
  const canViewGradebook =
    session?.user.role === 'INSTRUCTOR' || session?.user.role === 'ADMIN';

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch(`/api/v1/courses/${courseId}`, { credentials: 'include' });
      if (!response.ok) throw new Error('Không thể tải khóa học hoặc bạn không có quyền xem.');
      setCourse((await response.json()) as CourseDetailData);
      setError('');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Không thể kết nối.');
    } finally {
      setLoading(false);
    }
  }, [courseId]);
  useEffect(() => {
    void load();
  }, [load]);

  async function add(event: FormEvent<HTMLFormElement>, kind: 'module' | 'lesson') {
    event.preventDefault();
    if (!session) return;
    setSaving(true);
    setError('');
    try {
      const path = kind === 'module' ? 'modules' : `modules/${moduleId}/lessons`;
      const payload =
        kind === 'module'
          ? { title: moduleTitle }
          : { title: lessonTitle, type: lessonType, required: true };
      const response = await fetch(`/api/v1/courses/${courseId}/${path}`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': session.csrfToken },
        body: JSON.stringify(payload),
      });
      if (!response.ok) {
        const body = (await response.json()) as ApiError;
        throw new Error(body.message);
      }
      if (kind === 'module') setModuleTitle('');
      else setLessonTitle('');
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Không thể lưu.');
    } finally {
      setSaving(false);
    }
  }

  async function upload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!session) return;
    const input = event.currentTarget.elements.namedItem('media-file');
    if (!(input instanceof HTMLInputElement) || !input.files?.[0]) {
      setError('Hãy chọn tệp MP4 hoặc PDF.');
      return;
    }
    const file = input.files[0];
    const kind =
      file.type === 'application/pdf' ? 'PDF' : file.type === 'video/mp4' ? 'VIDEO' : null;
    if (!kind) {
      setError('Chỉ nhận PDF hoặc MP4.');
      return;
    }
    setSaving(true);
    setError('');
    setUploadStatus('Đang tạo vùng tải lên an toàn…');
    try {
      const init = await fetch(`/api/v1/courses/${courseId}/media/uploads`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': session.csrfToken },
        body: JSON.stringify({ kind, mimeType: file.type, sizeBytes: file.size }),
      });
      if (!init.ok) throw new Error(((await init.json()) as ApiError).message);
      const ticket = (await init.json()) as MediaUploadInitResponse;
      setUploadStatus('Đang tải tệp vào vùng cách ly…');
      const put = await fetch(ticket.uploadUrl, {
        method: 'PUT',
        headers: { 'Content-Type': file.type },
        body: file,
      });
      if (!put.ok) throw new Error('Tải tệp thất bại. Hãy thử lại trước khi URL hết hạn.');
      const complete = await fetch(`/api/v1/courses/${courseId}/media/${ticket.assetId}/complete`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'X-CSRF-Token': session.csrfToken },
      });
      if (!complete.ok) throw new Error(((await complete.json()) as ApiError).message);
      setUploadStatus('Đang quét và xác thực học liệu…');
      let status: MediaAssetStatus['status'] = 'PROCESSING';
      for (let attempts = 0; attempts < 60 && status === 'PROCESSING'; attempts += 1) {
        await new Promise((resolve) => window.setTimeout(resolve, 2_000));
        const checked = await fetch(`/api/v1/courses/${courseId}/media/${ticket.assetId}`, {
          credentials: 'include',
        });
        if (!checked.ok) throw new Error('Không thể kiểm tra trạng thái học liệu.');
        status = ((await checked.json()) as MediaAssetStatus).status;
      }
      if (status !== 'READY') throw new Error('Học liệu chưa đạt xác thực hoặc quá thời gian chờ.');
      const attached = await fetch(
        `/api/v1/courses/${courseId}/lessons/${mediaLessonId}/versions`,
        {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': session.csrfToken },
          body: JSON.stringify({
            assetId: ticket.assetId,
            durationSec: kind === 'VIDEO' ? Number(durationSec) : undefined,
          }),
        },
      );
      if (!attached.ok) throw new Error(((await attached.json()) as ApiError).message);
      setUploadStatus('Học liệu đã xác thực READY và được gắn vào bài học.');
      event.currentTarget.reset();
      await load();
    } catch (caught) {
      setUploadStatus('');
      setError(caught instanceof Error ? caught.message : 'Không thể tải học liệu.');
    } finally {
      setSaving(false);
    }
  }

  async function publish() {
    if (!session) return;
    setSaving(true);
    setError('');
    try {
      const response = await fetch(`/api/v1/courses/${courseId}/publish`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'X-CSRF-Token': session.csrfToken },
      });
      if (!response.ok) throw new Error(((await response.json()) as ApiError).message);
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Không thể xuất bản.');
    } finally {
      setSaving(false);
    }
  }

  async function enroll() {
    if (!session) return;
    setSaving(true);
    setError('');
    try {
      const response = await fetch(`/api/v1/courses/${courseId}/enroll`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'X-CSRF-Token': session.csrfToken },
      });
      if (!response.ok) throw new Error(((await response.json()) as ApiError).message);
      const body = (await response.json()) as { created: boolean };
      setEnrollmentNotice(
        body.created ? 'Đăng ký khóa học thành công.' : 'Bạn đã đăng ký khóa học này.',
      );
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Không thể đăng ký khóa học.');
    } finally {
      setSaving(false);
    }
  }

  async function changeStatus(status: 'PUBLISHED' | 'ARCHIVED' | 'SUSPENDED') {
    if (!session) return;
    setSaving(true);
    setError('');
    try {
      const response = await fetch(`/api/v1/courses/${courseId}/status`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': session.csrfToken },
        body: JSON.stringify({ status }),
      });
      if (!response.ok) throw new Error(((await response.json()) as ApiError).message);
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Không thể đổi trạng thái lớp học phần.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className={embedded ? 'courses-page-embedded' : 'courses-page'}>
      {!embedded && (
        <button className="switch-button" type="button" onClick={onBack}>
          ← Danh sách khóa học
        </button>
      )}
      {loading && <p role="status">Đang tải khóa học…</p>}
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      {course && (
        <>
          <div className="courses-heading">
            <div>
              <p className="eyebrow">
                {course.courseCode || 'INT3306_1'} ·{' '}
                {course.status === 'DRAFT' ? 'BẢN NHÁP' : 'LỚP HỌC PHẦN'}
              </p>
              <h1>{course.title}</h1>
              <p>{course.description || 'Chưa có mô tả.'}</p>
              <div className="portal-course-meta" style={{ marginTop: '10px' }}>
                <span>
                  <strong>Mã LHP:</strong> <code>{course.courseCode || 'INT3306_1'}</code>
                </span>
                <span>
                  <strong>Số tín chỉ:</strong> {course.credits ?? 3} TC
                </span>
                <span>
                  <strong>Giảng viên:</strong> {course.instructorName || 'Giảng viên'}
                </span>
                <span>
                  <strong>Lịch học:</strong>{' '}
                  {course.dayOfWeek && course.startPeriod && course.endPeriod
                    ? `Thứ ${course.dayOfWeek} (Tiết ${course.startPeriod}-${course.endPeriod})`
                    : 'Học trực tuyến'}
                </span>
                <span>
                  <strong>Giảng đường:</strong> {course.room || 'LMS Online'}
                </span>
                <span>
                  <strong>Sĩ số:</strong> {course.enrolledCount ?? 0}/{course.maxStudents ?? 60}
                </span>
              </div>
            </div>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              {canViewGradebook && !embedded && (
                <button
                  type="button"
                  className="primary-button"
                  onClick={() => setShowGradebook((prev) => !prev)}
                >
                  {showGradebook ? 'Ẩn Sổ điểm lớp' : '📊 Xem Sổ điểm Lớp học phần'}
                </button>
              )}
            </div>
          </div>
          {showGradebook && canViewGradebook && !embedded && (
            <CourseGradebook courseId={course.id} onClose={() => setShowGradebook(false)} />
          )}
          <div className="course-form">
            <h2>Nội dung khóa học</h2>
            {course.modules.length === 0 ? (
              <p>Chưa có chương nào.</p>
            ) : (
              course.modules.map((module) => (
                <div key={module.id}>
                  <h3>{module.title}</h3>
                  {module.lessons.length ? (
                    <ul>
                      {module.lessons.map((lesson) => (
                        <li key={lesson.id}>
                          {lesson.title} · {lesson.type} {lesson.required ? '· Bắt buộc' : ''}
                          {lesson.activeVersion?.mediaAsset && (
                            <> · {lesson.activeVersion.mediaAsset.status}</>
                          )}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p>Chưa có bài học.</p>
                  )}
                </div>
              ))
            )}
          </div>
          {session?.user.role === 'STUDENT' && course.status === 'PUBLISHED' && (
            <div className="course-actions">
              <button
                className="primary-button"
                type="button"
                disabled={saving}
                onClick={() => void enroll()}
              >
                {saving ? 'Đang đăng ký…' : 'Đăng ký khóa học'}
              </button>
              {enrollmentNotice && <p role="status">{enrollmentNotice}</p>}
            </div>
          )}
          {canEdit && (
            <>
              <form className="course-form" onSubmit={(event) => void add(event, 'module')}>
                <h2>Thêm chương</h2>
                <label htmlFor="module-title">Tên chương</label>
                <input
                  id="module-title"
                  value={moduleTitle}
                  onChange={(event) => setModuleTitle(event.target.value)}
                  required
                  maxLength={240}
                />
                <button className="primary-button" disabled={saving}>
                  Thêm chương
                </button>
              </form>
              {course.modules.length > 0 && (
                <form className="course-form" onSubmit={(event) => void add(event, 'lesson')}>
                  <h2>Thêm bài học</h2>
                  <label htmlFor="module-select">Chương</label>
                  <select
                    id="module-select"
                    value={moduleId}
                    onChange={(event) => setModuleId(event.target.value)}
                    required
                  >
                    <option value="">Chọn chương</option>
                    {course.modules.map((module) => (
                      <option key={module.id} value={module.id}>
                        {module.title}
                      </option>
                    ))}
                  </select>
                  <label htmlFor="lesson-title">Tên bài học</label>
                  <input
                    id="lesson-title"
                    value={lessonTitle}
                    onChange={(event) => setLessonTitle(event.target.value)}
                    required
                    maxLength={240}
                  />
                  <label htmlFor="lesson-type">Loại bài học</label>
                  <select
                    id="lesson-type"
                    value={lessonType}
                    onChange={(event) => setLessonType(event.target.value)}
                  >
                    <option value="VIDEO">Video</option>
                    <option value="PDF">Tài liệu PDF</option>
                    <option value="QUIZ">Quiz</option>
                    <option value="ASSIGNMENT">Bài tập</option>
                  </select>
                  <button className="primary-button" disabled={saving}>
                    Thêm bài học
                  </button>
                </form>
              )}
              {editingQuizLesson && (
                <QuizEditor
                  lessonId={editingQuizLesson.id}
                  lessonTitle={editingQuizLesson.title}
                  courseId={course.id}
                  session={session}
                  onClose={() => setEditingQuizLesson(null)}
                />
              )}
              {course.modules.some((module) =>
                module.lessons.some((lesson) => lesson.type === 'QUIZ'),
              ) && (
                <div className="course-form">
                  <h2>Soạn nội dung bài kiểm tra (Quiz)</h2>
                  <p className="course-notice">
                    Thiết lập danh sách câu hỏi trắc nghiệm, thời gian làm bài và điểm đạt cho bài QUIZ.
                  </p>
                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                    {course.modules.flatMap((module) =>
                      module.lessons
                        .filter((lesson) => lesson.type === 'QUIZ')
                        .map((lesson) => (
                          <button
                            key={lesson.id}
                            type="button"
                            className="primary-button"
                            onClick={() =>
                              setEditingQuizLesson({ id: lesson.id, title: lesson.title })
                            }
                          >
                            Soạn Quiz: {lesson.title}
                          </button>
                        )),
                    )}
                  </div>
                </div>
              )}
              {editingAssignmentLesson && (
                <AssignmentEditor
                  lessonId={editingAssignmentLesson.id}
                  lessonTitle={editingAssignmentLesson.title}
                  session={session}
                  onClose={() => setEditingAssignmentLesson(null)}
                />
              )}
              {course.modules.some((module) =>
                module.lessons.some((lesson) => lesson.type === 'ASSIGNMENT'),
              ) && (
                <div className="course-form">
                  <h2>Cấu hình & Chấm bài tập (Assignment)</h2>
                  <p className="course-notice">
                    Thiết lập đề bài, hạn chót nộp bài, điểm đạt và chấm điểm các bài nộp của học viên.
                  </p>
                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                    {course.modules.flatMap((module) =>
                      module.lessons
                        .filter((lesson) => lesson.type === 'ASSIGNMENT')
                        .map((lesson) => (
                          <button
                            key={lesson.id}
                            type="button"
                            className="primary-button"
                            onClick={() =>
                              setEditingAssignmentLesson({ id: lesson.id, title: lesson.title })
                            }
                          >
                            Quản lý bài tập: {lesson.title}
                          </button>
                        )),
                    )}
                  </div>
                </div>
              )}
              {course.modules.some((module) =>
                module.lessons.some((lesson) => lesson.type === 'VIDEO' || lesson.type === 'PDF'),
              ) && (
                <form className="course-form" onSubmit={(event) => void upload(event)}>
                  <h2>Tải và xác thực học liệu</h2>
                  <p className="course-notice">
                    Tệp được đưa vào vùng cách ly. Chỉ tệp sạch, đúng loại và đúng dung lượng mới
                    được gắn vào bài học.
                  </p>
                  <label htmlFor="media-lesson">Bài học</label>
                  <select
                    id="media-lesson"
                    value={mediaLessonId}
                    onChange={(event) => setMediaLessonId(event.target.value)}
                    required
                  >
                    <option value="">Chọn bài VIDEO hoặc PDF</option>
                    {course.modules.flatMap((module) =>
                      module.lessons
                        .filter((lesson) => lesson.type === 'VIDEO' || lesson.type === 'PDF')
                        .map((lesson) => (
                          <option key={lesson.id} value={lesson.id}>
                            {module.title} · {lesson.title} ({lesson.type})
                          </option>
                        )),
                    )}
                  </select>
                  <label htmlFor="media-file">Tệp MP4 hoặc PDF</label>
                  <input
                    id="media-file"
                    name="media-file"
                    type="file"
                    accept="video/mp4,application/pdf"
                    required
                  />
                  <label htmlFor="media-duration">Thời lượng video (giây; chỉ áp dụng MP4)</label>
                  <input
                    id="media-duration"
                    type="number"
                    min="1"
                    value={durationSec}
                    onChange={(event) => setDurationSec(event.target.value)}
                  />
                  <button className="primary-button" disabled={saving || !mediaLessonId}>
                    {saving ? 'Đang xử lý…' : 'Tải và xác thực'}
                  </button>
                  {uploadStatus && <p role="status">{uploadStatus}</p>}
                </form>
              )}
              <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', marginTop: '12px' }}>
                {course.status === 'DRAFT' && (
                  <button
                    className="primary-button"
                    type="button"
                    disabled={saving}
                    onClick={() => void publish()}
                  >
                    Xuất bản khóa học
                  </button>
                )}
                {session?.user.role === 'ADMIN' && course.status !== 'PUBLISHED' && (
                  <button
                    className="switch-button"
                    style={{ margin: 0 }}
                    type="button"
                    disabled={saving}
                    onClick={() => void changeStatus('PUBLISHED')}
                  >
                    ✓ Kích hoạt / Xuất bản (Admin)
                  </button>
                )}
                {session?.user.role === 'ADMIN' && course.status !== 'SUSPENDED' && (
                  <button
                    className="switch-button"
                    style={{ margin: 0, color: '#dc2626' }}
                    type="button"
                    disabled={saving}
                    onClick={() => void changeStatus('SUSPENDED')}
                  >
                    ⏸ Tạm ngưng lớp (Admin)
                  </button>
                )}
                {(session?.user.role === 'ADMIN' || session?.user.role === 'INSTRUCTOR') &&
                  course.status === 'PUBLISHED' && (
                    <button
                      className="switch-button"
                      style={{ margin: 0 }}
                      type="button"
                      disabled={saving}
                      onClick={() => void changeStatus('ARCHIVED')}
                    >
                      📦 Lưu trữ lớp học phần
                    </button>
                  )}
              </div>
            </>
          )}
        </>
      )}
    </section>
  );
}
