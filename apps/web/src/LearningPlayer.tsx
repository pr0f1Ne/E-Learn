import { useCallback, useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import type {
  AiGenerateQuizResponse,
  AiSummarizeDiscussionResponse,
  ApiError,
  AuthSessionResponse,
  CourseAnnouncementView,
  CourseDiscussionView,
  CourseFileItem,
  CourseGradeItem,
  CoursePersonItem,
  CourseProgressResponse,
  CourseWorkspaceLessonItem,
  CourseWorkspaceResponse,
  PlaybackResponse,
  StudentTranscriptResponse,
} from '@learnflow/contracts';
import { QuizPlayer } from './QuizPlayer';
import { QuizEditor } from './QuizEditor';
import { AssignmentPlayer } from './AssignmentPlayer';
import { AssignmentEditor } from './AssignmentEditor';
import { CourseGradebook } from './CourseGradebook';
import { RollCallAttendance } from './RollCallAttendance';
import { CourseDetail } from './CourseDetail';
import { QuizAttemptManager } from './QuizAttemptManager';
import type { CourseNavTab } from './router';

function formatCanvasDate(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function LearningPlayer({
  courseId,
  session,
  onBack,
  initialTab = null,
  initialLessonId = null,
  deepLinkKey = 0,
  onRouteChange,
}: {
  courseId: string;
  session: AuthSessionResponse;
  onBack: () => void;
  initialTab?: CourseNavTab | null;
  initialLessonId?: string | null;
  deepLinkKey?: number;
  onRouteChange?: (next: { tab: CourseNavTab; lessonId: string | null }) => void;
}) {
  const [workspace, setWorkspace] = useState<CourseWorkspaceResponse | null>(null);
  const [activeTab, setActiveTab] = useState<CourseNavTab>(initialTab ?? 'home');
  const [selectedLesson, setSelectedLesson] = useState<CourseWorkspaceLessonItem | null>(null);
  const [collapsedModules, setCollapsedModules] = useState<Record<string, boolean>>({});
  const [progress, setProgress] = useState<CourseProgressResponse | null>(null);
  const [playback, setPlayback] = useState<PlaybackResponse | null>(null);
  const [selectedQuality, setSelectedQuality] = useState<string>('AUTO');
  const [playbackRate, setPlaybackRate] = useState<number>(1);

  // Dữ liệu từng tab trong Left Panel UET Courses
  const [discussions, setDiscussions] = useState<CourseDiscussionView[]>([]);
  const [people, setPeople] = useState<CoursePersonItem[]>([]);
  const [files, setFiles] = useState<CourseFileItem[]>([]);
  const [studentGrade, setStudentGrade] = useState<CourseGradeItem | null>(null);
  const [notebookContent, setNotebookContent] = useState('');
  const [notebookSavedAt, setNotebookSavedAt] = useState<string | null>(null);
  const [newStudentEmail, setNewStudentEmail] = useState('');
  const [newStudentName, setNewStudentName] = useState('');
  const [peopleNotice, setPeopleNotice] = useState('');
  const [managingQuizLesson, setManagingQuizLesson] = useState<{
    id: string;
    title: string;
  } | null>(null);
  const [editingQuizLesson, setEditingQuizLesson] = useState<{
    id: string;
    title: string;
  } | null>(null);
  const [editingAssignmentLesson, setEditingAssignmentLesson] = useState<{
    id: string;
    title: string;
  } | null>(null);
  const [newQuizTitle, setNewQuizTitle] = useState('');
  const [newAssignmentTitle, setNewAssignmentTitle] = useState('');
  const [selectedTargetModuleId, setSelectedTargetModuleId] = useState('');
  const [creatingAssessment, setCreatingAssessment] = useState(false);
  const [assessmentNotice, setAssessmentNotice] = useState('');

  // Form AI tạo đề Quiz tự động 1-click cho Giảng viên
  const [aiQuizTopic, setAiQuizTopic] = useState('');
  const [aiQuizCount, setAiQuizCount] = useState(5);
  const [aiQuizDifficulty, setAiQuizDifficulty] = useState<'EASY' | 'MEDIUM' | 'HARD'>('MEDIUM');
  const [aiQuizDuration, setAiQuizDuration] = useState(15);
  const [aiCreatingQuiz, setAiCreatingQuiz] = useState(false);

  // Form tương tác (Reply thông báo, Đăng thông báo, Thảo luận)
  const [openReplyAnnId, setOpenReplyAnnId] = useState<string | null>(null);
  const [replyText, setReplyText] = useState('');
  const [newAnnTitle, setNewAnnTitle] = useState('');
  const [newAnnContent, setNewAnnContent] = useState('');
  const [newDiscTitle, setNewDiscTitle] = useState('');
  const [newDiscContent, setNewDiscContent] = useState('');
  const [openDiscId, setOpenDiscId] = useState<string | null>(null);
  const [discReplyText, setDiscReplyText] = useState('');
  const [discSummaries, setDiscSummaries] = useState<
    Record<string, AiSummarizeDiscussionResponse>
  >({});
  const [summarizingDiscId, setSummarizingDiscId] = useState<string | null>(null);

  async function handleSummarizeDiscussion(discussionId: string) {
    if (summarizingDiscId) return;
    setSummarizingDiscId(discussionId);
    try {
      const res = await fetch(
        `/api/v1/ai/courses/${encodeURIComponent(courseId)}/discussions/${encodeURIComponent(discussionId)}/summarize`,
        {
          method: 'POST',
          credentials: 'include',
          headers: { 'X-CSRF-Token': session.csrfToken },
        },
      );
      if (res.ok) {
        const data = (await res.json()) as AiSummarizeDiscussionResponse;
        setDiscSummaries((prev) => ({ ...prev, [discussionId]: data }));
      }
    } finally {
      setSummarizingDiscId(null);
    }
  }

  async function handleQuickCreateAssessment(
    event: FormEvent<HTMLFormElement>,
    kind: 'QUIZ' | 'ASSIGNMENT',
  ) {
    event.preventDefault();
    const rawTitle = kind === 'QUIZ' ? newQuizTitle.trim() : newAssignmentTitle.trim();
    if (!rawTitle || creatingAssessment) return;
    setCreatingAssessment(true);
    setAssessmentNotice('');
    try {
      let targetModuleId = selectedTargetModuleId || workspace?.modules[0]?.id || '';
      if (!targetModuleId) {
        const modRes = await fetch(`/api/v1/courses/${courseId}/modules`, {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': session.csrfToken },
          body: JSON.stringify({ title: 'Nội dung đánh giá & Bài tập' }),
        });
        if (!modRes.ok) {
          const err = (await modRes.json()) as ApiError;
          throw new Error(err.message || 'Không thể khởi tạo chương cho bài đánh giá.');
        }
        const createdMod = (await modRes.json()) as { id: string };
        targetModuleId = createdMod.id;
      }

      const lessonRes = await fetch(
        `/api/v1/courses/${courseId}/modules/${targetModuleId}/lessons`,
        {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': session.csrfToken },
          body: JSON.stringify({ title: rawTitle, type: kind, required: true }),
        },
      );
      if (!lessonRes.ok) {
        const err = (await lessonRes.json()) as ApiError;
        throw new Error(err.message || 'Không thể tạo bài đánh giá mới.');
      }
      const createdLesson = (await lessonRes.json()) as { id: string; title: string };
      if (kind === 'QUIZ') {
        setNewQuizTitle('');
        setEditingQuizLesson({ id: createdLesson.id, title: createdLesson.title });
        setAssessmentNotice(
          `Đã tạo bài Quiz "${createdLesson.title}". Hãy soạn câu hỏi bên dưới và lưu để sinh viên vào làm bài!`,
        );
      } else {
        setNewAssignmentTitle('');
        setEditingAssignmentLesson({ id: createdLesson.id, title: createdLesson.title });
        setAssessmentNotice(
          `Đã tạo bài tập "${createdLesson.title}". Hãy nhập đề bài và hạn nộp bên dưới để giao cho sinh viên!`,
        );
      }
      await loadWorkspace();
    } catch (caught) {
      setAssessmentNotice(caught instanceof Error ? caught.message : 'Có lỗi xảy ra khi tạo bài.');
    } finally {
      setCreatingAssessment(false);
    }
  }

  async function handleAiCreateQuiz(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (aiCreatingQuiz) return;
    setAiCreatingQuiz(true);
    setAssessmentNotice('✨ AI đang đọc giáo trình môn học và soạn đề trắc nghiệm…');
    try {
      // 1. Nhờ Gemini AI sinh bộ câu hỏi JSON có cấu trúc
      const aiRes = await fetch(`/api/v1/ai/courses/${encodeURIComponent(courseId)}/generate-quiz`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': session.csrfToken },
        body: JSON.stringify({
          topic: aiQuizTopic.trim(),
          questionCount: aiQuizCount,
          difficulty: aiQuizDifficulty,
        }),
      });
      if (!aiRes.ok) {
        const err = (await aiRes.json()) as ApiError;
        throw new Error(err.message || 'AI không thể sinh đề Quiz lúc này.');
      }
      const generated = (await aiRes.json()) as AiGenerateQuizResponse;

      // 2. Đảm bảo có chương để gắn bài Quiz
      let targetModuleId = selectedTargetModuleId || workspace?.modules[0]?.id || '';
      if (!targetModuleId) {
        const modRes = await fetch(`/api/v1/courses/${courseId}/modules`, {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': session.csrfToken },
          body: JSON.stringify({ title: 'Nội dung đánh giá & Bài tập' }),
        });
        if (!modRes.ok) {
          const err = (await modRes.json()) as ApiError;
          throw new Error(err.message || 'Không thể tạo chương mới cho bài Quiz.');
        }
        const createdMod = (await modRes.json()) as { id: string };
        targetModuleId = createdMod.id;
      }

      // 3. Tạo Lesson QUIZ mới trong lớp
      const lessonRes = await fetch(
        `/api/v1/courses/${courseId}/modules/${targetModuleId}/lessons`,
        {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': session.csrfToken },
          body: JSON.stringify({ title: generated.suggestedTitle, type: 'QUIZ', required: false }),
        },
      );
      if (!lessonRes.ok) {
        const err = (await lessonRes.json()) as ApiError;
        throw new Error(err.message || 'Không thể lưu bài Quiz vào lớp học phần.');
      }
      const createdLesson = (await lessonRes.json()) as { id: string; title: string };

      // 4. Lưu ngay toàn bộ câu hỏi AI sinh ra để sinh viên có thể vào thi lập tức
      const saveRes = await fetch(`/api/v1/lessons/${createdLesson.id}/quiz`, {
        method: 'PUT',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': session.csrfToken },
        body: JSON.stringify({
          durationMinutes: aiQuizDuration,
          maxAttempts: 3,
          passScore: 70,
          shuffleQuestions: true,
          shuffleOptions: true,
          requireFullscreen: true,
          maxViolations: 3,
          questions: generated.questions.map((q, qIdx) => ({
            prompt: q.prompt,
            position: qIdx + 1,
            points: q.points,
            options: q.options.map((o, oIdx) => ({
              content: o.content,
              isCorrect: o.isCorrect,
              position: oIdx + 1,
            })),
          })),
        }),
      });
      if (!saveRes.ok) {
        const err = (await saveRes.json()) as ApiError;
        throw new Error(err.message || 'Đã tạo bài Quiz nhưng chưa lưu được câu hỏi.');
      }

      setAiQuizTopic('');
      await loadWorkspace();
      setEditingQuizLesson({ id: createdLesson.id, title: createdLesson.title });
      setAssessmentNotice(
        `✅ ${generated.provider === 'GEMINI' ? 'Gemini AI' : 'AI cục bộ'} đã tạo xong đề "${createdLesson.title}" (${generated.questions.length} câu từ "${generated.sourceTitle}") và mở sẵn cho sinh viên vào làm! Bạn có thể xem lại hoặc chỉnh sửa ngay bên dưới.`,
      );
    } catch (caught) {
      setAssessmentNotice(caught instanceof Error ? caught.message : 'Có lỗi khi nhờ AI tạo Quiz.');
    } finally {
      setAiCreatingQuiz(false);
    }
  }

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const seq = useRef(0);
  const lastSent = useRef(0);

  const isStaff = session.user.role === 'INSTRUCTOR' || session.user.role === 'ADMIN';

  const refreshProgress = useCallback(async () => {
    if (session.user.role !== 'STUDENT') return;
    const response = await fetch(`/api/v1/courses/${courseId}/progress`, {
      credentials: 'include',
    });
    if (response.ok) setProgress((await response.json()) as CourseProgressResponse);
  }, [courseId, session.user.role]);

  const loadWorkspace = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch(`/api/v1/courses/${courseId}/workspace`, {
        credentials: 'include',
      });
      if (!res.ok) {
        const body = (await res.json()) as ApiError;
        throw new Error(body.message || 'Không thể tải không gian lớp học phần.');
      }
      setWorkspace((await res.json()) as CourseWorkspaceResponse);
      await refreshProgress();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Lỗi kết nối máy chủ.');
    } finally {
      setLoading(false);
    }
  }, [courseId, refreshProgress]);

  useEffect(() => {
    void loadWorkspace();
  }, [loadWorkspace]);

  // Hỗ trợ AI Assistant điều hướng thẳng vào đúng tab hoặc đúng bài Quiz / PDF / Assignment
  useEffect(() => {
    if (!workspace) return;
    if (initialLessonId) {
      const found = workspace.modules
        .flatMap((m) => m.lessons)
        .find((l) => l.id === initialLessonId);
      if (found) {
        setSelectedLesson(found);
        return;
      }
    }
    if (initialTab) {
      setSelectedLesson(null);
      setActiveTab(initialTab);
    }
  }, [workspace, initialTab, initialLessonId, deepLinkKey]);

  // Đồng bộ URL trình duyệt mỗi khi người dùng chuyển tab hoặc mở/đóng bài học cụ thể
  useEffect(() => {
    onRouteChange?.({ tab: activeTab, lessonId: selectedLesson?.id ?? null });
  }, [activeTab, selectedLesson?.id, onRouteChange]);

  // Nạp dữ liệu lười theo từng tab trong Left Panel
  useEffect(() => {
    if (!workspace) return;
    void (async () => {
      try {
        if (activeTab === 'discussions') {
          const r = await fetch(`/api/v1/courses/${courseId}/discussions`, { credentials: 'include' });
          if (r.ok) setDiscussions((await r.json()) as CourseDiscussionView[]);
        } else if (activeTab === 'people') {
          const r = await fetch(`/api/v1/courses/${courseId}/people`, { credentials: 'include' });
          if (r.ok) setPeople((await r.json()) as CoursePersonItem[]);
        } else if (activeTab === 'files') {
          const r = await fetch(`/api/v1/courses/${courseId}/files`, { credentials: 'include' });
          if (r.ok) setFiles((await r.json()) as CourseFileItem[]);
        } else if (activeTab === 'grades' && session.user.role === 'STUDENT') {
          const r = await fetch('/api/v1/gradebook/my-transcript', { credentials: 'include' });
          if (r.ok) {
            const tr = (await r.json()) as StudentTranscriptResponse;
            setStudentGrade(tr.courses.find((c) => c.courseId === courseId) ?? null);
          }
        } else if (activeTab === 'notebook') {
          const r = await fetch(`/api/v1/courses/${courseId}/notebook`, { credentials: 'include' });
          if (r.ok) {
            const note = (await r.json()) as { content: string; updatedAt: string | null };
            setNotebookContent(note.content);
            setNotebookSavedAt(note.updatedAt);
          }
        }
      } catch {
        // Bỏ qua lỗi tải phụ
      }
    })();
  }, [activeTab, courseId, session.user.role, workspace]);

  // Nạp Playback URL khi sinh viên bấm vào bài học VIDEO / PDF
  useEffect(() => {
    if (!selectedLesson || (selectedLesson.type !== 'VIDEO' && selectedLesson.type !== 'PDF')) {
      setPlayback(null);
      return;
    }
    setPlayback(null);
    setSelectedQuality('AUTO');
    setMessage('Đang xin quyền truy cập học liệu…');
    void fetch(`/api/v1/lessons/${selectedLesson.id}/playback`, { credentials: 'include' })
      .then(async (response) => {
        if (!response.ok) {
          throw new Error(
            'Học liệu tệp chưa có phiên bản READY hoặc bạn không có quyền truy cập lớp học phần này.',
          );
        }
        return response.json() as Promise<PlaybackResponse>;
      })
      .then((body) => {
        setPlayback(body);
        setMessage('');
        lastSent.current = 0;
      })
      .catch((reason: unknown) => {
        setPlayback(null);
        setMessage(reason instanceof Error ? reason.message : 'Không thể tải học liệu.');
      });
  }, [selectedLesson]);

  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.playbackRate = playbackRate;
    }
  }, [playbackRate, playback?.url]);

  async function recordProgress(
    kind: 'VIDEO_HEARTBEAT' | 'PDF_COMPLETE',
    startSec?: number,
    endSec?: number,
    resumeSec?: number,
  ) {
    if (!selectedLesson) return;
    const response = await fetch(`/api/v1/lessons/${selectedLesson.id}/progress-events`, {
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
    setMessage(kind === 'PDF_COMPLETE' ? '✓ Đã ghi nhận hoàn thành đọc tài liệu.' : '✓ Đã lưu tiến độ xem.');
  }

  async function handleReplyAnnouncement(announcementId: string, e: FormEvent) {
    e.preventDefault();
    if (!replyText.trim()) return;
    setBusy(true);
    try {
      const res = await fetch(
        `/api/v1/courses/${courseId}/course-announcements/${announcementId}/replies`,
        {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': session.csrfToken },
          body: JSON.stringify({ content: replyText.trim() }),
        },
      );
      if (res.ok) {
        setReplyText('');
        await loadWorkspace();
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateAnnouncement(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const res = await fetch(`/api/v1/courses/${courseId}/course-announcements`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': session.csrfToken },
        body: JSON.stringify({ title: newAnnTitle.trim(), content: newAnnContent.trim() }),
      });
      if (!res.ok) throw new Error(((await res.json()) as ApiError).message);
      setNewAnnTitle('');
      setNewAnnContent('');
      await loadWorkspace();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Không thể đăng thông báo.');
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateDiscussion(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await fetch(`/api/v1/courses/${courseId}/discussions`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': session.csrfToken },
        body: JSON.stringify({ title: newDiscTitle.trim(), content: newDiscContent.trim() }),
      });
      if (res.ok) {
        setNewDiscTitle('');
        setNewDiscContent('');
        const listRes = await fetch(`/api/v1/courses/${courseId}/discussions`, {
          credentials: 'include',
        });
        if (listRes.ok) setDiscussions((await listRes.json()) as CourseDiscussionView[]);
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleReplyDiscussion(discussionId: string, e: FormEvent) {
    e.preventDefault();
    if (!discReplyText.trim()) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/v1/courses/${courseId}/discussions/${discussionId}/posts`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': session.csrfToken },
        body: JSON.stringify({ content: discReplyText.trim() }),
      });
      if (res.ok) {
        setDiscReplyText('');
        const listRes = await fetch(`/api/v1/courses/${courseId}/discussions`, {
          credentials: 'include',
        });
        if (listRes.ok) setDiscussions((await listRes.json()) as CourseDiscussionView[]);
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveNotebook() {
    setBusy(true);
    try {
      const res = await fetch(`/api/v1/courses/${courseId}/notebook`, {
        method: 'PUT',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': session.csrfToken },
        body: JSON.stringify({ content: notebookContent }),
      });
      if (res.ok) {
        const saved = (await res.json()) as { updatedAt: string };
        setNotebookSavedAt(saved.updatedAt);
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleAddStudentByEmail(e: FormEvent) {
    e.preventDefault();
    if (!newStudentEmail.trim()) return;
    setBusy(true);
    setError('');
    setPeopleNotice('');
    try {
      const res = await fetch(`/api/v1/courses/${courseId}/people`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': session.csrfToken },
        body: JSON.stringify({
          email: newStudentEmail.trim(),
          ...(newStudentName.trim() ? { fullName: newStudentName.trim() } : {}),
        }),
      });
      if (!res.ok) {
        const body = (await res.json()) as ApiError;
        throw new Error(body.message || 'Không thể thêm sinh viên vào lớp.');
      }
      const added = (await res.json()) as CoursePersonItem;
      setNewStudentEmail('');
      setNewStudentName('');
      setPeopleNotice(`✓ Đã thêm sinh viên ${added.fullName} (${added.email}) vào lớp học phần.`);
      const listRes = await fetch(`/api/v1/courses/${courseId}/people`, { credentials: 'include' });
      if (listRes.ok) setPeople((await listRes.json()) as CoursePersonItem[]);
      await loadWorkspace();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Lỗi thêm sinh viên.');
    } finally {
      setBusy(false);
    }
  }

  async function handleRemoveStudent(studentId: string, studentLabel: string) {
    setBusy(true);
    setError('');
    setPeopleNotice('');
    try {
      const res = await fetch(`/api/v1/courses/${courseId}/people/${studentId}`, {
        method: 'DELETE',
        credentials: 'include',
        headers: { 'X-CSRF-Token': session.csrfToken },
      });
      if (!res.ok) {
        const body = (await res.json()) as ApiError;
        throw new Error(body.message || 'Không thể xóa sinh viên khỏi lớp.');
      }
      setPeopleNotice(`Đã xóa sinh viên ${studentLabel} khỏi danh sách lớp học phần.`);
      const listRes = await fetch(`/api/v1/courses/${courseId}/people`, { credentials: 'include' });
      if (listRes.ok) setPeople((await listRes.json()) as CoursePersonItem[]);
      await loadWorkspace();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Lỗi xóa sinh viên.');
    } finally {
      setBusy(false);
    }
  }

  const allModules = workspace?.modules ?? [];
  const allLessons = allModules.flatMap((m) => m.lessons);
  const allCollapsed =
    allModules.length > 0 && allModules.every((m) => Boolean(collapsedModules[m.id]));

  function toggleAllModules() {
    const nextState: Record<string, boolean> = {};
    for (const m of allModules) {
      nextState[m.id] = !allCollapsed;
    }
    setCollapsedModules(nextState);
  }

  function renderAnnouncementItem(ann: CourseAnnouncementView) {
    const isReplyOpen = openReplyAnnId === ann.id;
    return (
      <div key={ann.id} className="uet-announcement-row">
        <div className="uet-announcement-left">
          <span className="uet-unread-dot" aria-hidden="true" />
          <div className="uet-avatar-circle" aria-hidden="true">
            👤
          </div>
          <div className="uet-announcement-body">
            <button
              type="button"
              className="uet-announcement-title"
              onClick={() => setOpenReplyAnnId(isReplyOpen ? null : ann.id)}
            >
              {ann.title}
            </button>
            <p className="uet-announcement-excerpt">{ann.content}</p>
            <button
              type="button"
              className="uet-reply-link"
              onClick={() => setOpenReplyAnnId(isReplyOpen ? null : ann.id)}
            >
              ↩ Reply {ann.replies.length > 0 ? `(${ann.replies.length})` : ''}
            </button>

            {isReplyOpen && (
              <div className="uet-reply-box">
                {ann.replies.map((r) => (
                  <div key={r.id} className="uet-reply-item">
                    <strong>{r.authorName}</strong>{' '}
                    <small style={{ color: '#64748b' }}>{formatCanvasDate(r.createdAt)}</small>
                    <p>{r.content}</p>
                  </div>
                ))}
                <form
                  onSubmit={(e) => void handleReplyAnnouncement(ann.id, e)}
                  style={{ display: 'flex', gap: '8px', marginTop: '8px' }}
                >
                  <input
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    placeholder="Viết phản hồi cho thông báo này…"
                    required
                    style={{ flex: 1, padding: '6px 10px', fontSize: '13px' }}
                  />
                  <button type="submit" className="primary-button" disabled={busy} style={{ padding: '6px 12px', fontSize: '12px' }}>
                    Gửi
                  </button>
                </form>
              </div>
            )}
          </div>
        </div>
        <div className="uet-announcement-date">
          <strong>Posted on:</strong>
          <span>{formatCanvasDate(ann.createdAt)}</span>
        </div>
      </div>
    );
  }

  function renderModulesAccordion() {
    if (allModules.length === 0) {
      return <p className="portal-empty-box">Lớp học phần chưa có nội dung chương mục nào.</p>;
    }
    return (
      <div className="uet-modules-stack">
        {allModules.map((mod) => {
          const isCollapsed = Boolean(collapsedModules[mod.id]);
          return (
            <div key={mod.id} className="uet-module-box">
              <button
                type="button"
                className="uet-module-header"
                onClick={() =>
                  setCollapsedModules((prev) => ({ ...prev, [mod.id]: !prev[mod.id] }))
                }
              >
                <span className="uet-caret">{isCollapsed ? '▸' : '▾'}</span>
                <strong>{mod.title}</strong>
              </button>

              {!isCollapsed && (
                <div className="uet-module-items">
                  {mod.lessons.map((lesson) => {
                    const icon =
                      lesson.type === 'PDF'
                        ? '📎'
                        : lesson.type === 'VIDEO'
                          ? '🎬'
                          : lesson.type === 'QUIZ'
                            ? '🚀'
                            : '📝';
                    const isCompleted = progress?.lessons.some(
                      (p) => p.lessonId === lesson.id && p.completed,
                    );
                    return (
                      <div key={lesson.id} className="uet-module-row">
                        <span className="uet-item-icon" aria-hidden="true">
                          {icon}
                        </span>
                        <button
                          type="button"
                          className="uet-item-link"
                          onClick={() => setSelectedLesson(lesson)}
                        >
                          {lesson.title}
                        </button>
                        {isCompleted && <span className="uet-item-done">✓ Hoàn thành</span>}
                      </div>
                    );
                  })}

                  {mod.links.map((lk) => (
                    <div key={lk.id} className="uet-module-row">
                      <span className="uet-item-icon" aria-hidden="true">
                        🔗
                      </span>
                      <a
                        href={lk.url}
                        target="_blank"
                        rel="noreferrer"
                        className="uet-item-link external"
                      >
                        {lk.title} <span aria-hidden="true">⧉</span>
                      </a>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    );
  }

  if (loading) {
    return (
      <section className="uet-course-shell">
        <p role="status">Đang tải không gian lớp học phần UET Courses…</p>
      </section>
    );
  }

  if (error && !workspace) {
    return (
      <section className="uet-course-shell">
        <button className="switch-button" type="button" onClick={onBack}>
          ← Quay lại danh sách học phần
        </button>
        <p className="form-error" role="alert">
          {error}
        </p>
      </section>
    );
  }

  const course = workspace?.course;
  const navItems: Array<{ key: CourseNavTab; label: string }> = [
    { key: 'home', label: 'Home' },
    { key: 'announcements', label: 'Announcements' },
    { key: 'attendance', label: 'Attendance' },
    { key: 'assignments', label: 'Assignments' },
    { key: 'discussions', label: 'Discussions' },
    { key: 'grades', label: 'Grades' },
    { key: 'people', label: 'People' },
    { key: 'files', label: 'Files' },
    { key: 'syllabus', label: 'Syllabus' },
    { key: 'outcomes', label: 'Outcomes' },
    { key: 'quizzes', label: 'Quizzes' },
    { key: 'modules', label: 'Modules' },
    { key: 'collaborations', label: 'Collaborations' },
    { key: 'notebook', label: 'Class Notebook' },
    ...(isStaff ? [{ key: 'settings' as const, label: 'Course Settings' }] : []),
  ];

  const activeVideoSrc = (() => {
    if (!playback || playback.kind !== 'VIDEO') return '';
    if (selectedQuality === 'AUTO') {
      const canPlayHlsNatively =
        typeof document !== 'undefined' &&
        Boolean(document.createElement('video').canPlayType('application/vnd.apple.mpegurl'));
      if (canPlayHlsNatively && playback.hlsMasterUrl) return playback.hlsMasterUrl;
    }
    return playback.url;
  })();

  return (
    <section className="uet-course-shell">
      {/* Thanh breadcrumb gọn đầu trang lớp học phần */}
      <div className="uet-course-topbar">
        <div className="uet-breadcrumb">
          <button type="button" className="uet-breadcrumb-link" onClick={onBack}>
            {course?.courseCode ?? 'INT3306_1'}
          </button>
          <span>›</span>
          <strong>{course?.title}</strong>
          {selectedLesson && (
            <>
              <span>›</span>
              <span>{selectedLesson.title}</span>
            </>
          )}
        </div>
        {progress && (
          <span className="uet-progress-pill">Tiến độ: {progress.percent}%</span>
        )}
      </div>

      {/* BỐ CỤC 2 CỘT CHUẨN UET COURSES (CANVAS LMS) */}
      <div className="uet-course-layout">
        {/* LEFT PANEL CHUẨN ẢNH UET PORTAL */}
        <aside className="uet-course-nav" aria-label="Danh mục lớp học phần">
          <div className="uet-nav-semester">
            {course?.semesterName ?? 'Học kỳ I năm học 2026 - 2027'}
          </div>

          <nav className="uet-nav-list">
            {navItems.map((item) => (
              <button
                key={item.key}
                type="button"
                className={
                  activeTab === item.key && !selectedLesson
                    ? 'uet-nav-link active'
                    : 'uet-nav-link'
                }
                onClick={() => {
                  const leavingSettings = activeTab === 'settings' && item.key !== 'settings';
                  setSelectedLesson(null);
                  setActiveTab(item.key);
                  if (leavingSettings) {
                    void loadWorkspace();
                  }
                }}
              >
                {item.label}
              </button>
            ))}

            <a
              href="https://uet.vnu.edu.vn"
              target="_blank"
              rel="noreferrer"
              className="uet-nav-link"
            >
              Website UET
            </a>
            <button type="button" className="uet-nav-link" onClick={onBack}>
              Dev Courses
            </button>
          </nav>
        </aside>

        {/* VÙNG NỘI DUNG CHÍNH */}
        <main className="uet-course-main">
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}

          {/* NẾU ĐANG MỞ MỘT BÀI HỌC CỤ THỂ (VIDEO / PDF / QUIZ / ASSIGNMENT) */}
          {selectedLesson ? (
            <div className="uet-lesson-viewer">
              <div style={{ marginBottom: '14px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <button
                  type="button"
                  className="uet-collapse-btn"
                  onClick={() => setSelectedLesson(null)}
                >
                  ← Quay lại Nội dung môn học
                </button>
              </div>

              {selectedLesson.type === 'QUIZ' ? (
                <QuizPlayer
                  lessonId={selectedLesson.id}
                  session={session}
                  onComplete={() => void refreshProgress()}
                  onBack={() => setSelectedLesson(null)}
                />
              ) : selectedLesson.type === 'ASSIGNMENT' ? (
                <AssignmentPlayer
                  lessonId={selectedLesson.id}
                  session={session}
                  onComplete={() => void refreshProgress()}
                  onBack={() => setSelectedLesson(null)}
                />
              ) : (
                <div>
                  <h2 style={{ marginTop: 0 }}>{selectedLesson.title}</h2>
                  {message && <p role="status">{message}</p>}
                  {playback?.kind === 'VIDEO' && (
                    <div className="hls-player-wrapper">
                      <div className="hls-player-toolbar">
                        <span className="hls-badge">
                          📡{' '}
                          {playback.streamingMode === 'HLS_ABR'
                            ? 'HLS Adaptive Bitrate (m3u8)'
                            : 'Adaptive Stream Ready'}
                        </span>
                        <div className="hls-controls-group">
                          <label>
                            Chất lượng:{' '}
                            <select
                              value={selectedQuality}
                              onChange={(e) => setSelectedQuality(e.target.value)}
                            >
                              <option value="AUTO">Auto (ABR)</option>
                              {(playback.variants ?? []).map((v) => (
                                <option key={v.label} value={v.label}>
                                  {v.label} ({v.resolution})
                                </option>
                              ))}
                            </select>
                          </label>
                          <label>
                            Tốc độ:{' '}
                            <select
                              value={playbackRate}
                              onChange={(e) => setPlaybackRate(Number(e.target.value))}
                            >
                              <option value={0.75}>0.75x</option>
                              <option value={1}>1.0x</option>
                              <option value={1.25}>1.25x</option>
                              <option value={1.5}>1.5x</option>
                              <option value={2}>2.0x</option>
                            </select>
                          </label>
                        </div>
                      </div>
                      <video
                        ref={videoRef}
                        controls
                        src={activeVideoSrc}
                        style={{ width: '100%', borderRadius: '8px' }}
                        onTimeUpdate={(event) => {
                          if (session.user.role !== 'STUDENT') return;
                          const now = event.currentTarget.currentTime;
                          if (now - lastSent.current >= 15) {
                            const start = lastSent.current;
                            lastSent.current = now;
                            void recordProgress('VIDEO_HEARTBEAT', start, now, now).catch(() => {});
                          }
                        }}
                      />
                    </div>
                  )}
                  {playback?.kind === 'PDF' && (
                    <div>
                      <iframe
                        title={selectedLesson.title}
                        src={playback.url}
                        style={{ width: '100%', height: '560px', border: '1px solid #cbd5e1', borderRadius: '6px' }}
                      />
                      {session.user.role === 'STUDENT' && (
                        <button
                          className="primary-button"
                          type="button"
                          style={{ marginTop: '12px' }}
                          onClick={() => void recordProgress('PDF_COMPLETE').catch(() => {})}
                        >
                          ✓ Đánh dấu đã đọc tài liệu
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          ) : activeTab === 'home' ? (
            /* TRANG HOME CHUẨN ẢNH UET COURSES: RECENT ANNOUNCEMENTS + COLLAPSE ALL + ACCORDION MODULES */
            <div>
              <section className="uet-recent-announcements">
                <h1 className="uet-home-heading">Recent Announcements</h1>
                {workspace?.recentAnnouncements.length ? (
                  workspace.recentAnnouncements.slice(0, 2).map(renderAnnouncementItem)
                ) : (
                  <p style={{ color: '#64748b', fontSize: '14px', padding: '12px 0' }}>
                    Chưa có thông báo mới trong lớp học phần này.
                  </p>
                )}
              </section>

              <div className="uet-modules-toolbar">
                <button
                  type="button"
                  className="uet-collapse-btn"
                  onClick={toggleAllModules}
                >
                  {allCollapsed ? 'Expand All' : 'Collapse All'}
                </button>
              </div>

              {renderModulesAccordion()}
            </div>
          ) : activeTab === 'announcements' ? (
            <div className="uet-section-panel">
              <h2 className="uet-home-heading">Announcements</h2>
              {isStaff && (
                <form
                  onSubmit={(e) => void handleCreateAnnouncement(e)}
                  className="uet-inline-form"
                >
                  <strong>Đăng thông báo mới cho lớp học phần</strong>
                  <input
                    value={newAnnTitle}
                    onChange={(e) => setNewAnnTitle(e.target.value)}
                    placeholder="Tiêu đề thông báo (VD: Báo cáo Bài tập lớn số 2...)"
                    required
                  />
                  <textarea
                    rows={3}
                    value={newAnnContent}
                    onChange={(e) => setNewAnnContent(e.target.value)}
                    placeholder="Nội dung chi tiết gửi tới sinh viên trong lớp…"
                    required
                  />
                  <button type="submit" className="primary-button" disabled={busy}>
                    Đăng thông báo lớp
                  </button>
                </form>
              )}
              {workspace?.recentAnnouncements.length ? (
                workspace.recentAnnouncements.map(renderAnnouncementItem)
              ) : (
                <p className="portal-empty-box">Chưa có thông báo nào trong lớp học phần.</p>
              )}
            </div>
          ) : activeTab === 'attendance' ? (
            <RollCallAttendance courseId={courseId} session={session} />
          ) : activeTab === 'settings' && isStaff ? (
            <div className="uet-section-panel">
              <h2 className="uet-home-heading">Course Settings (Quản trị Đề cương & Học liệu)</h2>
              <CourseDetail
                courseId={courseId}
                session={session}
                embedded={true}
                onBack={() => {
                  void loadWorkspace();
                  setActiveTab('home');
                }}
              />
            </div>
          ) : activeTab === 'modules' ? (
            <div className="uet-section-panel">
              <div className="uet-section-header">
                <h2 className="uet-home-heading" style={{ border: 'none', margin: 0 }}>
                  Modules
                </h2>
                <button type="button" className="uet-collapse-btn" onClick={toggleAllModules}>
                  {allCollapsed ? 'Expand All' : 'Collapse All'}
                </button>
              </div>
              {renderModulesAccordion()}
            </div>
          ) : activeTab === 'assignments' ? (
            <div className="uet-section-panel">
              <h2 className="uet-home-heading">Assignments</h2>
              {isStaff && (
                <form
                  onSubmit={(e) => void handleQuickCreateAssessment(e, 'ASSIGNMENT')}
                  className="uet-inline-form"
                  style={{ marginBottom: '16px' }}
                >
                  <strong>+ Tạo bài tập Assignment mới cho sinh viên</strong>
                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                    {workspace && workspace.modules.length > 0 && (
                      <select
                        value={selectedTargetModuleId || workspace.modules[0]!.id}
                        onChange={(e) => setSelectedTargetModuleId(e.target.value)}
                        style={{ minWidth: '180px' }}
                      >
                        {workspace.modules.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.title}
                          </option>
                        ))}
                      </select>
                    )}
                    <input
                      value={newAssignmentTitle}
                      onChange={(e) => setNewAssignmentTitle(e.target.value)}
                      placeholder="VD: Bài tập lớn tuần 5 - Thiết kế REST API…"
                      style={{ flex: 1, minWidth: '220px' }}
                      required
                    />
                    <button
                      type="submit"
                      className="primary-button"
                      disabled={creatingAssessment}
                    >
                      {creatingAssessment ? 'Đang tạo…' : '+ Tạo Assignment'}
                    </button>
                  </div>
                  {assessmentNotice && <p role="status">{assessmentNotice}</p>}
                </form>
              )}
              {allLessons.filter((l) => l.type === 'ASSIGNMENT').length === 0 ? (
                <p className="portal-empty-box">Chưa có bài tập tự luận nào được giao trong lớp.</p>
              ) : (
                <div className="uet-module-box">
                  <div className="uet-module-items">
                    {allLessons
                      .filter((l) => l.type === 'ASSIGNMENT')
                      .map((l) => (
                        <div key={l.id} className="uet-module-row">
                          <span className="uet-item-icon">📝</span>
                          <button
                            type="button"
                            className="uet-item-link"
                            onClick={() => setSelectedLesson(l)}
                          >
                            {l.title}
                          </button>
                          {isStaff && (
                            <div style={{ marginLeft: 'auto', display: 'flex', gap: '8px' }}>
                              <button
                                type="button"
                                className="uet-collapse-btn"
                                style={{ fontSize: '12px', padding: '4px 10px' }}
                                onClick={() =>
                                  setEditingAssignmentLesson((prev) =>
                                    prev?.id === l.id ? null : { id: l.id, title: l.title },
                                  )
                                }
                              >
                                {editingAssignmentLesson?.id === l.id
                                  ? 'Ẩn cấu hình'
                                  : '⚙️ Cấu hình đề & Chấm bài'}
                              </button>
                            </div>
                          )}
                        </div>
                      ))}
                  </div>
                </div>
              )}
              {isStaff && editingAssignmentLesson && (
                <div style={{ marginTop: '16px' }}>
                  <AssignmentEditor
                    lessonId={editingAssignmentLesson.id}
                    lessonTitle={editingAssignmentLesson.title}
                    session={session}
                    onClose={() => setEditingAssignmentLesson(null)}
                  />
                </div>
              )}
            </div>
          ) : activeTab === 'quizzes' ? (
            <div className="uet-section-panel">
              <h2 className="uet-home-heading">Quizzes</h2>
              {isStaff && (
                <>
                  <form
                    onSubmit={(e) => void handleAiCreateQuiz(e)}
                    className="uet-inline-form"
                    style={{
                      marginBottom: '14px',
                      background: '#f0fdfa',
                      border: '1px solid #99f6e4',
                    }}
                  >
                    <strong style={{ color: '#0f766e' }}>
                      ✨ AI Tạo đề Quiz tự động từ tài liệu môn học (1 click — Sinh viên làm được ngay)
                    </strong>
                    <p style={{ margin: '2px 0 8px', fontSize: '13px', color: '#475569' }}>
                      AI đọc giáo trình/nội dung lớp học phần, tự tạo bài Quiz hoàn chỉnh gồm câu hỏi & đáp án đúng. Bạn có thể xem lại hoặc sửa từng câu ngay sau khi tạo.
                    </p>
                    <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
                      {workspace && workspace.modules.length > 0 && (
                        <select
                          value={selectedTargetModuleId || workspace.modules[0]!.id}
                          onChange={(e) => setSelectedTargetModuleId(e.target.value)}
                          style={{ minWidth: '170px' }}
                        >
                          {workspace.modules.map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.title}
                            </option>
                          ))}
                        </select>
                      )}
                      <input
                        value={aiQuizTopic}
                        onChange={(e) => setAiQuizTopic(e.target.value)}
                        placeholder="Chủ đề mong muốn (để trống = AI tự tổng hợp theo toàn bộ môn học)…"
                        style={{ flex: 1, minWidth: '240px' }}
                      />
                      <select
                        value={aiQuizCount}
                        onChange={(e) => setAiQuizCount(Number(e.target.value))}
                        aria-label="Số câu hỏi"
                      >
                        <option value={3}>3 câu hỏi</option>
                        <option value={5}>5 câu hỏi</option>
                        <option value={8}>8 câu hỏi</option>
                        <option value={10}>10 câu hỏi</option>
                      </select>
                      <select
                        value={aiQuizDifficulty}
                        onChange={(e) =>
                          setAiQuizDifficulty(e.target.value as 'EASY' | 'MEDIUM' | 'HARD')
                        }
                        aria-label="Độ khó"
                      >
                        <option value="EASY">Mức Cơ bản</option>
                        <option value="MEDIUM">Mức Trung bình</option>
                        <option value="HARD">Mức Nâng cao</option>
                      </select>
                      <select
                        value={aiQuizDuration}
                        onChange={(e) => setAiQuizDuration(Number(e.target.value))}
                        aria-label="Thời lượng thi"
                      >
                        <option value={10}>10 phút</option>
                        <option value={15}>15 phút</option>
                        <option value={30}>30 phút</option>
                        <option value={45}>45 phút</option>
                      </select>
                      <button
                        type="submit"
                        className="primary-button"
                        disabled={aiCreatingQuiz}
                      >
                        {aiCreatingQuiz ? '✨ AI đang tạo đề…' : '✨ AI Tạo Quiz ngay'}
                      </button>
                    </div>
                  </form>

                  <form
                    onSubmit={(e) => void handleQuickCreateAssessment(e, 'QUIZ')}
                    className="uet-inline-form"
                    style={{ marginBottom: '16px' }}
                  >
                    <strong>+ Hoặc tự tạo bài thi Quiz thủ công</strong>
                    <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                      {workspace && workspace.modules.length > 0 && (
                        <select
                          value={selectedTargetModuleId || workspace.modules[0]!.id}
                          onChange={(e) => setSelectedTargetModuleId(e.target.value)}
                          style={{ minWidth: '180px' }}
                        >
                          {workspace.modules.map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.title}
                            </option>
                          ))}
                        </select>
                      )}
                      <input
                        value={newQuizTitle}
                        onChange={(e) => setNewQuizTitle(e.target.value)}
                        placeholder="VD: Kiểm tra nhanh Chương 2 - Bảo mật Web…"
                        style={{ flex: 1, minWidth: '220px' }}
                        required
                      />
                      <button
                        type="submit"
                        className="switch-button"
                        disabled={creatingAssessment}
                      >
                        {creatingAssessment ? 'Đang tạo…' : '+ Tạo thủ công'}
                      </button>
                    </div>
                    {assessmentNotice && <p role="status">{assessmentNotice}</p>}
                  </form>
                </>
              )}
              {allLessons.filter((l) => l.type === 'QUIZ').length === 0 ? (
                <p className="portal-empty-box">Chưa có bài kiểm tra trắc nghiệm nào trong lớp.</p>
              ) : (
                <div className="uet-module-box">
                  <div className="uet-module-items">
                    {allLessons
                      .filter((l) => l.type === 'QUIZ')
                      .map((l) => (
                        <div key={l.id} className="uet-module-row">
                          <span className="uet-item-icon">🚀</span>
                          <button
                            type="button"
                            className="uet-item-link"
                            onClick={() => setSelectedLesson(l)}
                          >
                            {l.title}
                          </button>
                          <div style={{ marginLeft: 'auto', display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
                            {isStaff && (
                              <>
                                <button
                                  type="button"
                                  className="uet-collapse-btn"
                                  style={{ fontSize: '12px', padding: '4px 10px' }}
                                  onClick={() =>
                                    setEditingQuizLesson((prev) =>
                                      prev?.id === l.id ? null : { id: l.id, title: l.title },
                                    )
                                  }
                                >
                                  {editingQuizLesson?.id === l.id
                                    ? 'Ẩn soạn đề'
                                    : '✏️ Soạn câu hỏi Quiz'}
                                </button>
                                <button
                                  type="button"
                                  className="uet-collapse-btn"
                                  style={{ fontSize: '12px', padding: '4px 10px' }}
                                  onClick={() =>
                                    setManagingQuizLesson((prev) =>
                                      prev?.id === l.id ? null : { id: l.id, title: l.title },
                                    )
                                  }
                                >
                                  {managingQuizLesson?.id === l.id
                                    ? 'Ẩn quản lý lượt thi'
                                    : '🔄 Quản lý & Reset lượt thi'}
                                </button>
                              </>
                            )}
                            <span className="role-chip">Phòng thi 1 chiều · Giám sát</span>
                          </div>
                        </div>
                      ))}
                  </div>
                </div>
              )}
              {isStaff && editingQuizLesson && (
                <div style={{ marginTop: '16px' }}>
                  <QuizEditor
                    lessonId={editingQuizLesson.id}
                    lessonTitle={editingQuizLesson.title}
                    courseId={courseId}
                    session={session}
                    onClose={() => setEditingQuizLesson(null)}
                  />
                </div>
              )}
              {isStaff && managingQuizLesson && (
                <QuizAttemptManager
                  lessonId={managingQuizLesson.id}
                  lessonTitle={managingQuizLesson.title}
                  session={session}
                  onClose={() => setManagingQuizLesson(null)}
                />
              )}
            </div>
          ) : activeTab === 'discussions' ? (
            <div className="uet-section-panel">
              <h2 className="uet-home-heading">Discussions</h2>
              <form onSubmit={(e) => void handleCreateDiscussion(e)} className="uet-inline-form">
                <strong>Tạo chủ đề thảo luận học thuật mới</strong>
                <input
                  value={newDiscTitle}
                  onChange={(e) => setNewDiscTitle(e.target.value)}
                  placeholder="Tiêu đề thảo luận…"
                  required
                />
                <textarea
                  rows={2}
                  value={newDiscContent}
                  onChange={(e) => setNewDiscContent(e.target.value)}
                  placeholder="Đặt câu hỏi hoặc chia sẻ kiến thức cùng lớp…"
                  required
                />
                <button type="submit" className="primary-button" disabled={busy}>
                  Đăng chủ đề
                </button>
              </form>

              {discussions.length === 0 ? (
                <p className="portal-empty-box">Chưa có chủ đề thảo luận nào.</p>
              ) : (
                discussions.map((d) => (
                  <div key={d.id} className="uet-discussion-card">
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
                      <button
                        type="button"
                        className="uet-announcement-title"
                        onClick={() => setOpenDiscId(openDiscId === d.id ? null : d.id)}
                      >
                        {d.pinned ? '📌 ' : ''}
                        {d.title}
                      </button>
                      <small style={{ color: '#64748b' }}>
                        {d.authorName} · {formatCanvasDate(d.createdAt)}
                      </small>
                    </div>
                    <p style={{ margin: '6px 0', fontSize: '14px', color: '#334155' }}>{d.content}</p>
                    <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        className="uet-reply-link"
                        onClick={() => setOpenDiscId(openDiscId === d.id ? null : d.id)}
                      >
                        💬 Thảo luận ({d.posts.length})
                      </button>
                      <button
                        type="button"
                        className="uet-reply-link"
                        disabled={summarizingDiscId === d.id}
                        onClick={() => void handleSummarizeDiscussion(d.id)}
                      >
                        {summarizingDiscId === d.id ? '⏳ Đang tóm tắt…' : '✨ AI tóm tắt'}
                      </button>
                    </div>
                    {discSummaries[d.id] && (
                      <div
                        style={{
                          marginTop: '8px',
                          padding: '8px 10px',
                          background: '#eff6ff',
                          border: '1px solid #bfdbfe',
                          borderRadius: '8px',
                          fontSize: '13px',
                        }}
                      >
                        <strong style={{ color: '#1e3a8a' }}>✨ Tóm tắt AI:</strong>{' '}
                        <span>{discSummaries[d.id]!.summary}</span>
                        {discSummaries[d.id]!.keyQuestions.length > 0 && (
                          <ul style={{ margin: '6px 0 0', paddingLeft: '18px', fontSize: '12px' }}>
                            {discSummaries[d.id]!.keyQuestions.map((q, idx) => (
                              <li key={idx}>{q}</li>
                            ))}
                          </ul>
                        )}
                      </div>
                    )}
                    {openDiscId === d.id && (
                      <div className="uet-reply-box">
                        {d.posts.map((p) => (
                          <div key={p.id} className="uet-reply-item">
                            <strong>{p.authorName}</strong>{' '}
                            <small style={{ color: '#64748b' }}>{formatCanvasDate(p.createdAt)}</small>
                            <p>{p.content}</p>
                          </div>
                        ))}
                        <form
                          onSubmit={(e) => void handleReplyDiscussion(d.id, e)}
                          style={{ display: 'flex', gap: '8px', marginTop: '8px' }}
                        >
                          <input
                            value={discReplyText}
                            onChange={(e) => setDiscReplyText(e.target.value)}
                            placeholder="Viết bình luận trao đổi…"
                            required
                            style={{ flex: 1, padding: '6px 10px' }}
                          />
                          <button type="submit" className="primary-button" disabled={busy} style={{ padding: '6px 12px' }}>
                            Gửi
                          </button>
                        </form>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          ) : activeTab === 'grades' ? (
            <div className="uet-section-panel">
              <h2 className="uet-home-heading">Grades</h2>
              {isStaff ? (
                <CourseGradebook courseId={courseId} onClose={() => setActiveTab('home')} />
              ) : studentGrade ? (
                <table className="portal-data-table">
                  <thead>
                    <tr>
                      <th>Thành phần điểm</th>
                      <th>Trọng số</th>
                      <th>Điểm hệ 10</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td>Chuyên cần & Hoàn thành bài học</td>
                      <td>10%</td>
                      <td><strong>{studentGrade.attendanceScore10.toFixed(1)}</strong></td>
                    </tr>
                    <tr>
                      <td>Điểm Thường xuyên (Assignment)</td>
                      <td>30%</td>
                      <td><strong>{studentGrade.assignmentScore10.toFixed(1)}</strong></td>
                    </tr>
                    <tr>
                      <td>Điểm Kiểm tra / Thi (Quiz)</td>
                      <td>60%</td>
                      <td><strong>{studentGrade.quizScore10.toFixed(1)}</strong></td>
                    </tr>
                    <tr style={{ background: '#f8fafc', fontWeight: 700 }}>
                      <td>Tổng kết Học phần</td>
                      <td>100%</td>
                      <td>
                        {studentGrade.finalScore10.toFixed(1)} · Điểm chữ:{' '}
                        <strong>{studentGrade.letterGrade}</strong> (Hệ 4: {studentGrade.gpa4.toFixed(1)})
                      </td>
                    </tr>
                  </tbody>
                </table>
              ) : (
                <p className="portal-empty-box">Chưa có dữ liệu điểm cho lớp học phần này.</p>
              )}
            </div>
          ) : activeTab === 'people' ? (
            <div className="uet-section-panel">
              <h2 className="uet-home-heading">People ({people.length})</h2>
              {peopleNotice && (
                <p className="portal-notice-success" role="status">
                  {peopleNotice}
                </p>
              )}
              {isStaff && (
                <form
                  onSubmit={(e) => void handleAddStudentByEmail(e)}
                  className="uet-inline-form"
                >
                  <strong>➕ Thêm sinh viên vào lớp học phần bằng Email / Gmail</strong>
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: '1.3fr 1fr auto',
                      gap: '10px',
                      alignItems: 'end',
                    }}
                  >
                    <div>
                      <label style={{ fontSize: '12px', fontWeight: 600 }}>
                        Email hoặc Gmail sinh viên
                      </label>
                      <input
                        type="email"
                        value={newStudentEmail}
                        onChange={(e) => setNewStudentEmail(e.target.value)}
                        placeholder="sinhvien@gmail.com hoặc 23020009@vnu.edu.vn"
                        required
                      />
                    </div>
                    <div>
                      <label style={{ fontSize: '12px', fontWeight: 600 }}>
                        Họ và tên (nếu là Gmail mới)
                      </label>
                      <input
                        value={newStudentName}
                        onChange={(e) => setNewStudentName(e.target.value)}
                        placeholder="Nguyễn Văn An"
                      />
                    </div>
                    <button type="submit" className="primary-button" disabled={busy}>
                      + Thêm vào lớp
                    </button>
                  </div>
                </form>
              )}
              <table className="portal-data-table">
                <thead>
                  <tr>
                    <th>Họ và tên</th>
                    <th>Mã định danh (MSSV / Mã CB)</th>
                    <th>Khóa / Lớp</th>
                    <th>Vai trò</th>
                    {isStaff && <th>Thao tác</th>}
                  </tr>
                </thead>
                <tbody>
                  {people.map((person) => (
                    <tr key={person.id}>
                      <td>
                        <strong>{person.fullName}</strong>
                        <div style={{ fontSize: '12px', color: '#64748b' }}>{person.email}</div>
                      </td>
                      <td><code>{person.studentCode ?? '—'}</code></td>
                      <td>{person.cohort ?? person.department ?? '—'}</td>
                      <td>
                        <span
                          className={
                            person.role === 'INSTRUCTOR' || person.role === 'ADMIN'
                              ? 'portal-status-active'
                              : 'role-chip'
                          }
                        >
                          {person.role === 'ADMIN'
                            ? 'Phòng Đào tạo'
                            : person.role === 'INSTRUCTOR'
                              ? 'Giảng viên'
                              : 'Sinh viên'}
                        </span>
                      </td>
                      {isStaff && (
                        <td>
                          {person.role === 'STUDENT' ? (
                            <button
                              type="button"
                              className="uet-collapse-btn"
                              style={{ color: '#dc2626', fontSize: '12px', padding: '4px 10px' }}
                              disabled={busy}
                              onClick={() =>
                                void handleRemoveStudent(person.id, `${person.fullName} (${person.email})`)
                              }
                            >
                              🗑 Xóa khỏi lớp
                            </button>
                          ) : (
                            <span style={{ color: '#94a3b8', fontSize: '12px' }}>Cố định</span>
                          )}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : activeTab === 'files' ? (
            <div className="uet-section-panel">
              <h2 className="uet-home-heading">Files</h2>
              {files.length === 0 ? (
                <p className="portal-empty-box">
                  Chưa có tệp PDF / Video nào được tải lên MinIO S3 ở trạng thái READY. Các tài liệu tham khảo hiện nằm trong mục Home / Modules.
                </p>
              ) : (
                <table className="portal-data-table">
                  <thead>
                    <tr>
                      <th>Tài liệu / Bài học</th>
                      <th>Loại</th>
                      <th>Dung lượng</th>
                      <th>Ngày cập nhật</th>
                      <th>Thao tác</th>
                    </tr>
                  </thead>
                  <tbody>
                    {files.map((f) => (
                      <tr key={f.assetId}>
                        <td>📎 <strong>{f.lessonTitle ?? f.assetId}</strong></td>
                        <td>{f.kind}</td>
                        <td>{formatBytes(f.sizeBytes)}</td>
                        <td>{formatCanvasDate(f.createdAt)}</td>
                        <td style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                          {f.lessonId && (
                            <button
                              type="button"
                              className="uet-collapse-btn"
                              onClick={() => {
                                const found = allLessons.find((l) => l.id === f.lessonId);
                                if (found) setSelectedLesson(found);
                              }}
                            >
                              Mở xem
                            </button>
                          )}
                          {f.kind === 'PDF' && (
                            <button
                              type="button"
                              className="uet-collapse-btn"
                              onClick={() => {
                                window.dispatchEvent(
                                  new CustomEvent('learnflow:ai-ask', {
                                    detail: {
                                      prompt: `Tóm tắt và giải thích kiến thức trọng tâm trong tài liệu "${f.lessonTitle ?? f.assetId}" của môn ${course?.courseCode ?? ''}`,
                                    },
                                  }),
                                );
                              }}
                            >
                              ✨ Hỏi AI
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          ) : activeTab === 'syllabus' ? (
            <div className="uet-section-panel">
              <h2 className="uet-home-heading">Course Syllabus</h2>
              <div className="uet-syllabus-meta">
                <div><strong>Mã lớp học phần:</strong> <code>{course?.courseCode}</code></div>
                <div><strong>Số tín chỉ:</strong> {course?.credits ?? 3} tín chỉ</div>
                <div><strong>Giảng viên phụ trách:</strong> {course?.instructorName}</div>
                <div>
                  <strong>Lịch học & Giảng đường:</strong>{' '}
                  {course?.dayOfWeek && course.startPeriod && course.endPeriod
                    ? `Thứ ${course.dayOfWeek} (Tiết ${course.startPeriod}-${course.endPeriod}) · Phòng ${course.room ?? 'LMS'}`
                    : 'Học trực tuyến'}
                </div>
              </div>
              <p style={{ lineHeight: 1.65, color: '#1e293b' }}>{course?.description}</p>
              <h3>Tóm tắt Nội dung Chương trình</h3>
              <ul>
                {allModules.map((m) => (
                  <li key={m.id}>
                    <strong>{m.title}</strong> ({m.lessons.length} bài học, {m.links.length} tài liệu liên kết)
                  </li>
                ))}
              </ul>
            </div>
          ) : activeTab === 'outcomes' ? (
            <div className="uet-section-panel">
              <h2 className="uet-home-heading">Course Outcomes (Chuẩn đầu ra Học phần)</h2>
              {workspace?.outcomes.length ? (
                <div className="uet-outcomes-list">
                  {workspace.outcomes.map((o) => (
                    <div key={o.code} className="uet-outcome-card">
                      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <strong>{o.code}: {o.title}</strong>
                        <span className="role-chip">{o.bloomLevel}</span>
                      </div>
                      <p style={{ margin: '6px 0 0', fontSize: '14px', color: '#475569' }}>
                        {o.description}
                      </p>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="portal-empty-box">Chưa có chuẩn đầu ra CLO nào được khai báo cho học phần này.</p>
              )}
            </div>
          ) : activeTab === 'collaborations' ? (
            <div className="uet-section-panel">
              <h2 className="uet-home-heading">Collaborations (Nhóm Bài tập lớn & Tài nguyên chung)</h2>
              {allModules.flatMap((m) => m.links).length === 0 ? (
                <p className="portal-empty-box">Chưa có liên kết cộng tác nhóm nào trong học phần.</p>
              ) : (
                <div className="uet-module-box">
                  <div className="uet-module-items">
                    {allModules.flatMap((m) => m.links).map((lk) => (
                      <div key={lk.id} className="uet-module-row">
                        <span className="uet-item-icon">
                          {lk.category === 'COLLABORATION' ? '🤝' : '🔗'}
                        </span>
                        <a href={lk.url} target="_blank" rel="noreferrer" className="uet-item-link external">
                          {lk.title} ⧉
                        </a>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="uet-section-panel">
              <h2 className="uet-home-heading">Class Notebook (Sổ tay Ghi chú Cá nhân)</h2>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginTop: '12px' }}>
                <textarea
                  rows={12}
                  value={notebookContent}
                  onChange={(e) => setNotebookContent(e.target.value)}
                  placeholder="Ghi chú bài giảng, công thức quan trọng hoặc kế hoạch làm Bài tập lớn của bạn cho môn học này…"
                  style={{ width: '100%', padding: '12px', fontSize: '14px', lineHeight: 1.6 }}
                />
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <small style={{ color: '#64748b' }}>
                    {notebookSavedAt
                      ? `Đã đồng bộ lần cuối: ${formatCanvasDate(notebookSavedAt)}`
                      : 'Chưa có bản lưu nào.'}
                  </small>
                  <button
                    type="button"
                    className="primary-button"
                    disabled={busy}
                    onClick={() => void handleSaveNotebook()}
                  >
                    {busy ? 'Đang lưu…' : '💾 Lưu Sổ tay'}
                  </button>
                </div>
              </div>
            </div>
          )}
        </main>
      </div>
    </section>
  );
}
