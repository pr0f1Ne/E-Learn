import { useCallback, useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import type {
  AiChatResponse,
  AiCitationView,
  AiConversationDetailView,
  AiConversationSummaryView,
  AiPendingConfirmationView,
  AiStatusResponse,
  AiStreamEvent,
  AiToolExecutionView,
  AiUiAction,
  ApiError,
  AuthSessionResponse,
} from '@learnflow/contracts';

interface ChatItem {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  toolCalls?: AiToolExecutionView[];
  citations?: AiCitationView[];
  uiAction?: AiUiAction | null;
  pendingConfirmation?: AiPendingConfirmationView | null;
  provider?: 'GEMINI' | 'LOCAL_FALLBACK' | null;
}

function buildWelcomeMessage(role: AuthSessionResponse['user']['role']): ChatItem {
  return {
    id: 'welcome',
    role: 'assistant',
    content:
      role === 'STUDENT'
        ? 'Xin chào! Tôi là Trợ lý Điều phối LearnFlow. Bạn có thể yêu cầu tôi mở trang làm Quiz, mở tài liệu PDF môn học, xem Thời khóa biểu, Bảng điểm CPA hoặc kiểm tra môn tiên quyết CN8.'
        : 'Xin chào! Tôi là Trợ lý Điều phối LearnFlow. Bạn có thể yêu cầu tôi dùng AI tạo bài Quiz trắc nghiệm mới cho môn học, mở điểm danh, xem danh sách lớp, thêm sinh viên bằng Gmail, đăng thông báo hoặc reset lượt thi Quiz.',
  };
}

export function AiAssistantWidget({
  session,
  currentCourseId,
  onUiAction,
}: {
  session: AuthSessionResponse;
  currentCourseId: string | null;
  onUiAction: (action: AiUiAction) => void;
}) {
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState<AiStatusResponse | null>(null);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [streamStatus, setStreamStatus] = useState<string | null>(null);
  const [showJsonTrace, setShowJsonTrace] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [conversations, setConversations] = useState<AiConversationSummaryView[]>([]);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatItem[]>(() => [
    buildWelcomeMessage(session.user.role),
  ]);

  const scrollRef = useRef<HTMLDivElement | null>(null);

  const loadConversations = useCallback(async () => {
    try {
      const res = await fetch('/api/v1/ai/conversations', { credentials: 'include' });
      if (res.ok) {
        const list = (await res.json()) as AiConversationSummaryView[];
        setConversations(list);
      }
    } catch {
      // Bỏ qua lỗi mạng tạm thời khi tải danh sách hội thoại
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    if (!status) {
      void fetch('/api/v1/ai/status', { credentials: 'include' })
        .then(async (res) => {
          if (res.ok) setStatus((await res.json()) as AiStatusResponse);
        })
        .catch(() => {});
    }
    void loadConversations();
  }, [open, status, loadConversations]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, open, streamStatus]);

  useEffect(() => {
    function onAskEvent(ev: Event) {
      const custom = ev as CustomEvent<{ prompt?: string }>;
      const prompt = custom.detail?.prompt?.trim();
      if (!prompt) return;
      setOpen(true);
      setInput(prompt);
    }
    window.addEventListener('learnflow:ai-ask', onAskEvent);
    return () => window.removeEventListener('learnflow:ai-ask', onAskEvent);
  }, []);

  const quickPrompts =
    session.user.role === 'STUDENT'
      ? [
          'Giải thích kiến thức trọng tâm môn Web trong giáo trình',
          'Gợi ý lộ trình đăng ký tín chỉ CN8 kỳ này',
          'Xem bảng điểm CPA',
          'Vào làm quiz môn Web',
        ]
      : [
          'Tạo bài Quiz 5 câu trắc nghiệm cho lớp INT3306',
          'Mở điểm danh lớp INT3306',
          'Xem danh sách sinh viên lớp INT3306',
          'Reset lượt thi quiz môn Web cho 23020001',
        ];

  function startNewConversation() {
    setConversationId(null);
    setShowHistory(false);
    setMessages([buildWelcomeMessage(session.user.role)]);
  }

  async function selectConversation(id: string) {
    if (sending) return;
    try {
      const res = await fetch(`/api/v1/ai/conversations/${encodeURIComponent(id)}`, {
        credentials: 'include',
      });
      if (!res.ok) return;
      const detail = (await res.json()) as AiConversationDetailView;
      setConversationId(detail.id);
      const loaded: ChatItem[] = detail.messages.map((m, idx) => ({
        id: m.id,
        role: m.role,
        content: m.content,
        provider: m.provider,
        toolCalls: m.toolCalls,
        citations: m.citations,
        uiAction: m.uiAction,
        pendingConfirmation:
          idx === detail.messages.length - 1 && m.role === 'assistant'
            ? detail.pendingConfirmation
            : null,
      }));
      setMessages(loaded.length > 0 ? loaded : [buildWelcomeMessage(session.user.role)]);
      setShowHistory(false);
    } catch {
      // Giữ nguyên trạng thái hiện tại nếu lỗi mạng
    }
  }

  async function deleteConversation(id: string) {
    try {
      const res = await fetch(`/api/v1/ai/conversations/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        credentials: 'include',
        headers: { 'X-CSRF-Token': session.csrfToken },
      });
      if (!res.ok) return;
      setConversations((prev) => prev.filter((c) => c.id !== id));
      if (conversationId === id) {
        startNewConversation();
      }
    } catch {
      // Bỏ qua lỗi mạng
    }
  }

  async function sendMessage(text: string) {
    const trimmed = text.trim();
    if (!trimmed || sending) return;

    const userMsg: ChatItem = { id: crypto.randomUUID(), role: 'user', content: trimmed };
    const assistantMsgId = crypto.randomUUID();
    const nextHistory = [...messages, userMsg]
      .filter((m) => m.id !== 'welcome')
      .slice(-10)
      .map((m) => ({ role: m.role, content: m.content }));

    setMessages((prev) => [
      ...prev,
      userMsg,
      { id: assistantMsgId, role: 'assistant', content: '', toolCalls: [] },
    ]);
    setInput('');
    setSending(true);
    setStreamStatus('Đang kết nối Trợ lý AI…');

    try {
      const res = await fetch('/api/v1/ai/chat/stream', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-CSRF-Token': session.csrfToken,
        },
        body: JSON.stringify({
          message: trimmed,
          history: nextHistory.slice(0, -1),
          conversationId,
          currentCourseId,
        }),
      });

      if (!res.ok || !res.body) {
        let errorMessage = 'Không thể kết nối Trợ lý AI.';
        try {
          const errBody = (await res.json()) as ApiError;
          if (errBody.message) errorMessage = errBody.message;
        } catch {
          // Non-JSON error body
        }
        throw new Error(errorMessage);
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const frames = buffer.split(/\r?\n\r?\n/);
        buffer = frames.pop() ?? '';

        for (const frame of frames) {
          const dataLine = frame
            .split(/\r?\n/)
            .find((line) => line.startsWith('data:'));
          if (!dataLine) continue;

          const event = JSON.parse(dataLine.slice(5).trim()) as AiStreamEvent;

          if (event.type === 'meta') {
            setConversationId(event.conversationId);
          } else if (event.type === 'status') {
            setStreamStatus(event.message);
          } else if (event.type === 'tool') {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantMsgId
                  ? { ...m, toolCalls: [...(m.toolCalls ?? []), event.toolCall] }
                  : m,
              ),
            );
          } else if (event.type === 'delta') {
            setStreamStatus(null);
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantMsgId ? { ...m, content: m.content + event.text } : m,
              ),
            );
          } else if (event.type === 'done') {
            const data = event.response;
            if (data.conversationId) setConversationId(data.conversationId);
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantMsgId
                  ? {
                      ...m,
                      id: data.messageId ?? m.id,
                      content: data.reply,
                      toolCalls: data.toolCalls,
                      citations: data.citations ?? [],
                      uiAction: data.uiAction,
                      pendingConfirmation: data.pendingConfirmation,
                      provider: data.provider,
                    }
                  : m,
              ),
            );
            if (data.uiAction) {
              onUiAction(data.uiAction);
            }
            void loadConversations();
          } else if (event.type === 'error') {
            throw new Error(event.message);
          }
        }
      }
    } catch (caught) {
      const errorText =
        caught instanceof Error ? caught.message : 'Đã xảy ra lỗi khi gọi Trợ lý AI.';
      setMessages((prev) =>
        prev.map((m) => (m.id === assistantMsgId ? { ...m, content: errorText } : m)),
      );
    } finally {
      setSending(false);
      setStreamStatus(null);
    }
  }

  async function resolveConfirmation(
    msgId: string,
    confirmation: AiPendingConfirmationView,
    decision: 'CONFIRM' | 'CANCEL',
  ) {
    if (sending) return;
    if (!confirmation.confirmationId) {
      setMessages((prev) =>
        prev.map((m) => (m.id === msgId ? { ...m, pendingConfirmation: null } : m)),
      );
      return;
    }

    setSending(true);
    try {
      const res = await fetch('/api/v1/ai/confirm', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-CSRF-Token': session.csrfToken,
        },
        body: JSON.stringify({
          confirmationId: confirmation.confirmationId,
          decision,
        }),
      });
      if (!res.ok) {
        const errBody = (await res.json()) as ApiError;
        throw new Error(errBody.message || 'Xử lý xác nhận thao tác thất bại.');
      }
      const data = (await res.json()) as AiChatResponse;
      setMessages((prev) => [
        ...prev.map((m) => (m.id === msgId ? { ...m, pendingConfirmation: null } : m)),
        {
          id: data.messageId ?? crypto.randomUUID(),
          role: 'assistant',
          content: data.reply,
          toolCalls: data.toolCalls,
          uiAction: data.uiAction,
          provider: data.provider,
        },
      ]);
      if (data.uiAction) {
        onUiAction(data.uiAction);
      }
      void loadConversations();
    } catch (caught) {
      setMessages((prev) => [
        ...prev,
        {
          id: crypto.randomUUID(),
          role: 'assistant',
          content: caught instanceof Error ? caught.message : 'Lỗi xác nhận hành động.',
        },
      ]);
    } finally {
      setSending(false);
    }
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    void sendMessage(input);
  }

  return (
    <div className="ai-widget-root">
      {open && (
        <aside className="ai-chat-panel" aria-label="Trợ lý AI Điều phối LearnFlow">
          <header className="ai-chat-header">
            <div>
              <strong>✨ Trợ lý AI LearnFlow</strong>
              <small>
                {status?.provider === 'GEMINI'
                  ? `Gemini Streaming (${status.model})`
                  : 'Chế độ Điều phối Nội bộ (Local Router)'}
              </small>
            </div>
            <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
              <button
                type="button"
                className="ai-header-btn"
                title="Tạo cuộc hội thoại mới"
                onClick={startNewConversation}
              >
                + Mới
              </button>
              <button
                type="button"
                className="ai-header-btn"
                title="Xem lịch sử hội thoại"
                onClick={() => setShowHistory((prev) => !prev)}
              >
                Lịch sử ({conversations.length})
              </button>
              <button
                type="button"
                className="ai-header-btn"
                title="Bật/tắt xem dữ liệu JSON Function Call"
                onClick={() => setShowJsonTrace((prev) => !prev)}
              >
                {showJsonTrace ? 'Ẩn JSON' : '{ }'}
              </button>
              <button
                type="button"
                className="ai-header-btn"
                aria-label="Đóng khung chat AI"
                onClick={() => setOpen(false)}
              >
                ✕
              </button>
            </div>
          </header>

          {showHistory && (
            <div className="ai-history-drawer">
              {conversations.length === 0 ? (
                <p className="ai-history-empty">Chưa có cuộc hội thoại nào được lưu.</p>
              ) : (
                conversations.map((conv) => (
                  <div
                    key={conv.id}
                    className={`ai-history-item ${conv.id === conversationId ? 'is-active' : ''}`}
                  >
                    <button
                      type="button"
                      className="ai-history-select"
                      onClick={() => void selectConversation(conv.id)}
                    >
                      <span className="ai-history-title">{conv.title}</span>
                      <small>{conv.messageCount} tin nhắn</small>
                    </button>
                    <button
                      type="button"
                      className="ai-history-delete"
                      aria-label={`Xóa hội thoại ${conv.title}`}
                      onClick={() => void deleteConversation(conv.id)}
                    >
                      🗑
                    </button>
                  </div>
                ))
              )}
            </div>
          )}

          <div className="ai-chat-messages" ref={scrollRef}>
            {messages.map((msg) => (
              <div key={msg.id} className={`ai-msg ai-msg-${msg.role}`}>
                <div className="ai-msg-bubble">
                  {msg.content ? (
                    msg.content.split('\n').map((line, idx) => (
                      <p key={idx} style={{ margin: idx === 0 ? 0 : '4px 0 0' }}>
                        {line}
                      </p>
                    ))
                  ) : (
                    <p style={{ margin: 0, color: '#64748b' }}>
                      {streamStatus ?? 'Đang xử lý…'}
                    </p>
                  )}

                  {msg.toolCalls && msg.toolCalls.length > 0 && (
                    <div className="ai-tool-badges">
                      {msg.toolCalls.map((tc, idx) => (
                        <div key={idx} className={`ai-tool-chip ai-tool-${tc.status.toLowerCase()}`}>
                          <span>
                            ⚡ <code>{tc.toolName}</code> — {tc.summary}
                          </span>
                          {showJsonTrace && (
                            <pre className="ai-json-trace">
                              {JSON.stringify(
                                { functionCall: { name: tc.toolName, args: tc.args } },
                                null,
                                2,
                              )}
                            </pre>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  {msg.citations && msg.citations.length > 0 && (
                    <div className="ai-tool-badges">
                      {msg.citations.map((cit, idx) => (
                        <button
                          key={`${cit.mediaAssetId}-${idx}`}
                          type="button"
                          className="ai-tool-chip"
                          style={{ textAlign: 'left', cursor: msg.uiAction ? 'pointer' : 'default' }}
                          onClick={() => {
                            if (msg.uiAction) onUiAction(msg.uiAction);
                          }}
                        >
                          <strong>
                            📄 {cit.title}
                            {cit.pageNumber ? ` — Trang ${cit.pageNumber}` : ''}
                          </strong>
                          <p style={{ margin: '3px 0 0', fontSize: '11px', color: '#334155' }}>
                            {cit.excerpt}
                          </p>
                        </button>
                      ))}
                    </div>
                  )}

                  {msg.uiAction && (
                    <button
                      type="button"
                      className="ai-action-reopen"
                      onClick={() => onUiAction(msg.uiAction!)}
                    >
                      ↗ Đã điều hướng: {msg.uiAction.label}
                    </button>
                  )}

                  {msg.pendingConfirmation && (
                    <div className="ai-confirm-card">
                      <strong>{msg.pendingConfirmation.title}</strong>
                      <p>{msg.pendingConfirmation.description}</p>
                      <div style={{ display: 'flex', gap: '8px', marginTop: '8px' }}>
                        <button
                          type="button"
                          className="primary-button"
                          style={{ padding: '6px 12px', fontSize: '12px' }}
                          disabled={sending}
                          onClick={() =>
                            void resolveConfirmation(msg.id, msg.pendingConfirmation!, 'CONFIRM')
                          }
                        >
                          ✓ Xác nhận thực hiện
                        </button>
                        <button
                          type="button"
                          className="uet-collapse-btn"
                          style={{ padding: '6px 12px', fontSize: '12px' }}
                          disabled={sending}
                          onClick={() =>
                            void resolveConfirmation(msg.id, msg.pendingConfirmation!, 'CANCEL')
                          }
                        >
                          Hủy
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            ))}
            {sending && streamStatus && (
              <div className="ai-stream-status" role="status">
                {streamStatus}
              </div>
            )}
          </div>

          <div className="ai-quick-prompts">
            {quickPrompts.map((prompt) => (
              <button
                key={prompt}
                type="button"
                className="ai-prompt-chip"
                disabled={sending}
                onClick={() => void sendMessage(prompt)}
              >
                {prompt}
              </button>
            ))}
          </div>

          <form className="ai-chat-form" onSubmit={handleSubmit}>
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="VD: Vào làm quiz môn Web, Mở thời khóa biểu…"
              disabled={sending}
              aria-label="Nhập yêu cầu cho Trợ lý AI"
            />
            <button type="submit" className="primary-button" disabled={sending || !input.trim()}>
              Gửi
            </button>
          </form>
        </aside>
      )}

      <button
        type="button"
        className="ai-fab-button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
      >
        {open ? '✕ Đóng Trợ lý AI' : '✨ Trợ lý AI'}
      </button>
    </div>
  );
}
