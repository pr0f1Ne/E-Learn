import { useCallback, useEffect, useRef, useState } from 'react';
import type { AuthSessionResponse, NotificationItem } from '@learnflow/contracts';

export function NotificationBell({ session }: { session: AuthSessionResponse }) {
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [sseLive, setSseLive] = useState(false);
  const [toastText, setToastText] = useState<string | null>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const fetchNotifications = useCallback(async () => {
    try {
      const res = await fetch('/api/v1/notifications', { credentials: 'include' });
      if (res.ok) {
        const data = await res.json();
        setItems(data.items || []);
        setUnreadCount(data.unreadCount || 0);
      }
    } catch {
      // Bỏ qua lỗi mạng tạm thời
    }
  }, []);

  useEffect(() => {
    void fetchNotifications();

    // Kết nối kênh Server-Sent Events (SSE + Redis Pub/Sub) để nhận thông báo đẩy tức thời
    let source: EventSource | null = null;
    if (typeof EventSource !== 'undefined') {
      source = new EventSource('/api/v1/notifications/stream', { withCredentials: true });
      source.onopen = () => setSseLive(true);
      source.onerror = () => setSseLive(false);
      source.onmessage = (event) => {
        try {
          const parsed = JSON.parse(event.data) as {
            type?: string;
            payload?: { title?: string; content?: string };
          };
          if (parsed.type && parsed.type !== 'HEARTBEAT') {
            void fetchNotifications();
            if (parsed.payload?.title) {
              setToastText(`🔔 ${parsed.payload.title}`);
              window.setTimeout(() => setToastText(null), 5_000);
            }
          }
        } catch {
          // Bỏ qua gói tin không phải JSON
        }
      };
    }

    // Giữ chu kỳ đồng bộ dự phòng thưa (60s) phòng khi proxy ngắt kết nối SSE
    const fallbackTimer = window.setInterval(() => {
      void fetchNotifications();
    }, 60_000);

    return () => {
      source?.close();
      window.clearInterval(fallbackTimer);
    };
  }, [fetchNotifications]);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  async function markAllAsRead() {
    setLoading(true);
    try {
      const res = await fetch('/api/v1/notifications/mark-all-read', {
        method: 'POST',
        credentials: 'include',
        headers: { 'X-CSRF-Token': session.csrfToken },
      });
      if (res.ok) {
        setUnreadCount(0);
        setItems((prev) => prev.map((item) => ({ ...item, read: true })));
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <div ref={dropdownRef} style={{ position: 'relative', display: 'inline-block' }}>
      <button
        type="button"
        className="text-button"
        onClick={() => setOpen(!open)}
        aria-label="Thông báo"
        style={{ position: 'relative', padding: '6px 12px', fontSize: '15px' }}
      >
        🔔
        {unreadCount > 0 && (
          <span
            style={{
              position: 'absolute',
              top: '2px',
              right: '4px',
              background: '#ef4444',
              color: '#fff',
              fontSize: '11px',
              fontWeight: 'bold',
              borderRadius: '9999px',
              padding: '1px 5px',
              lineHeight: '1',
            }}
          >
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {toastText && (
        <div
          role="status"
          style={{
            position: 'fixed',
            bottom: '20px',
            right: '20px',
            background: '#003366',
            color: '#ffffff',
            padding: '12px 16px',
            borderRadius: '10px',
            boxShadow: '0 10px 25px rgba(0, 0, 0, 0.2)',
            fontSize: '13px',
            fontWeight: 600,
            zIndex: 2000,
          }}
        >
          {toastText}
        </div>
      )}

      {open && (
        <div
          style={{
            position: 'absolute',
            right: 0,
            top: '100%',
            width: '340px',
            background: '#ffffff',
            border: '1px solid #cbd5e1',
            borderRadius: '8px',
            boxShadow: '0 10px 15px -3px rgba(0, 0, 0, 0.1)',
            zIndex: 1000,
            marginTop: '8px',
            maxHeight: '420px',
            display: 'flex',
            flexDirection: 'column',
          }}
        >
          <div
            style={{
              padding: '10px 14px',
              borderBottom: '1px solid #e2e8f0',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <strong style={{ fontSize: '14px', color: '#0f172a' }}>Thông báo</strong>
              <span
                style={{
                  fontSize: '10px',
                  fontWeight: 700,
                  padding: '2px 6px',
                  borderRadius: '999px',
                  background: sseLive ? '#dcfce7' : '#f1f5f9',
                  color: sseLive ? '#166534' : '#64748b',
                }}
              >
                {sseLive ? '● SSE Live' : 'Polling'}
              </span>
            </div>
            {unreadCount > 0 && (
              <button
                type="button"
                className="text-button"
                style={{ fontSize: '12px', padding: 0, color: '#0284c7' }}
                onClick={() => void markAllAsRead()}
                disabled={loading}
              >
                Đánh dấu đã đọc
              </button>
            )}
          </div>

          <div style={{ overflowY: 'auto', flex: 1 }}>
            {items.length === 0 ? (
              <div style={{ padding: '20px', textAlign: 'center', color: '#64748b', fontSize: '13px' }}>
                Không có thông báo mới.
              </div>
            ) : (
              items.map((item) => (
                <div
                  key={item.id}
                  style={{
                    padding: '10px 14px',
                    borderBottom: '1px solid #f1f5f9',
                    background: item.read ? '#ffffff' : '#f0f9ff',
                  }}
                >
                  <div
                    style={{
                      fontWeight: item.read ? 'normal' : '600',
                      fontSize: '13px',
                      color: '#0f172a',
                    }}
                  >
                    {item.title}
                  </div>
                  <div style={{ fontSize: '12px', color: '#475569', marginTop: '2px' }}>
                    {item.content}
                  </div>
                  <div style={{ fontSize: '11px', color: '#94a3b8', marginTop: '4px' }}>
                    {new Date(item.createdAt).toLocaleString('vi-VN')}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
