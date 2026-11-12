import { useCallback, useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import type {
  AcademicAnnouncementView,
  AnnouncementCategory,
  AnnouncementListResponse,
  ApiError,
  AuthSessionResponse,
} from '@learnflow/contracts';

const CATEGORY_LABELS: Record<AnnouncementCategory, { label: string; color: string; bg: string }> = {
  DANG_KY_HOC: { label: 'Đăng ký học', color: '#0369a1', bg: '#e0f2fe' },
  LICH_THI: { label: 'Lịch thi', color: '#b91c1c', bg: '#fee2e2' },
  HOC_VU: { label: 'Học vụ', color: '#15803d', bg: '#dcfce7' },
  THONG_BAO_CHUNG: { label: 'Thông báo chung', color: '#334155', bg: '#f1f5f9' },
};

export function AcademicAnnouncements({
  session,
  compact = false,
}: {
  session: AuthSessionResponse | null;
  compact?: boolean;
}) {
  const [items, setItems] = useState<AcademicAnnouncementView[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<AnnouncementCategory | 'ALL'>('ALL');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Form tạo thông báo dành cho Admin (Phòng Đào tạo)
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [title, setTitle] = useState('');
  const [summary, setSummary] = useState('');
  const [content, setContent] = useState('');
  const [category, setCategory] = useState<AnnouncementCategory>('HOC_VU');
  const [pinned, setPinned] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState('');

  const isAdmin = session?.user.role === 'ADMIN';

  const loadAnnouncements = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const query = selectedCategory === 'ALL' ? '' : `?category=${selectedCategory}`;
      const res = await fetch(`/api/v1/announcements${query}`);
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as ApiError | null;
        throw new Error(body?.message ?? 'Chưa thể tải bảng tin học vụ từ máy chủ.');
      }
      const data = (await res.json()) as AnnouncementListResponse;
      setItems(data.items ?? []);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Không thể kết nối máy chủ để tải thông báo đào tạo.',
      );
    } finally {
      setLoading(false);
    }
  }, [selectedCategory]);

  useEffect(() => {
    void loadAnnouncements();
  }, [loadAnnouncements]);

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    if (!session) return;
    setSubmitting(true);
    setError('');
    setNotice('');
    try {
      const res = await fetch('/api/v1/announcements', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-CSRF-Token': session.csrfToken,
        },
        body: JSON.stringify({
          title,
          summary,
          content,
          category,
          pinned,
        }),
      });
      if (!res.ok) {
        const body = (await res.json()) as ApiError;
        throw new Error(body.message || 'Đăng thông báo thất bại.');
      }
      setTitle('');
      setSummary('');
      setContent('');
      setPinned(false);
      setShowCreateForm(false);
      setNotice('Đã đăng thông báo học vụ lên Cổng thông tin Đào tạo.');
      await loadAnnouncements();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Lỗi khi đăng thông báo.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete(id: string) {
    if (!session) return;
    setError('');
    setNotice('');
    try {
      const res = await fetch(`/api/v1/announcements/${id}`, {
        method: 'DELETE',
        credentials: 'include',
        headers: { 'X-CSRF-Token': session.csrfToken },
      });
      if (!res.ok) {
        const body = (await res.json()) as ApiError;
        throw new Error(body.message || 'Xóa thông báo thất bại.');
      }
      setNotice('Đã xóa thông báo học vụ.');
      await loadAnnouncements();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Lỗi khi xóa thông báo.');
    }
  }

  return (
    <div className="portal-announcements">
      <div className="portal-panel-header">
        <div>
          <span className="portal-section-badge">PHÒNG ĐÀO TẠO · BẢNG TIN HỌC VỤ</span>
          <h2 className="portal-panel-title">
            {compact ? 'Thông báo Đào tạo & Học vụ mới nhất' : 'Quản lý & Tra cứu Thông báo Học vụ'}
          </h2>
        </div>
        {isAdmin && (
          <button
            type="button"
            className="primary-button"
            onClick={() => setShowCreateForm(!showCreateForm)}
          >
            {showCreateForm ? 'Đóng biểu mẫu' : '+ Đăng thông báo mới'}
          </button>
        )}
      </div>

      <div className="portal-category-tabs" role="tablist" aria-label="Phân mục thông báo">
        {(
          [
            { key: 'ALL', label: 'Tất cả' },
            { key: 'DANG_KY_HOC', label: 'Đăng ký học' },
            { key: 'LICH_THI', label: 'Lịch thi' },
            { key: 'HOC_VU', label: 'Học vụ' },
            { key: 'THONG_BAO_CHUNG', label: 'Thông báo chung' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.key}
            type="button"
            role="tab"
            aria-selected={selectedCategory === tab.key}
            className={
              selectedCategory === tab.key ? 'portal-tab-button active' : 'portal-tab-button'
            }
            onClick={() => setSelectedCategory(tab.key)}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {notice && <p className="alert-success">{notice}</p>}
      {error && <p className="alert-error">{error}</p>}

      {isAdmin && showCreateForm && (
        <form className="portal-admin-form" onSubmit={(e) => void handleCreate(e)}>
          <h3>Đăng thông báo học vụ mới (Phòng Đào tạo)</h3>
          <label>
            Tiêu đề thông báo
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="VD: Thông báo kế hoạch đăng ký học phần Học kỳ I..."
            />
          </label>
          <div className="portal-form-row">
            <label>
              Phân mục
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as AnnouncementCategory)}
              >
                <option value="HOC_VU">Học vụ</option>
                <option value="DANG_KY_HOC">Đăng ký học phần</option>
                <option value="LICH_THI">Lịch thi & Đánh giá</option>
                <option value="THONG_BAO_CHUNG">Thông báo chung</option>
              </select>
            </label>
            <label className="portal-checkbox-label">
              <input
                type="checkbox"
                checked={pinned}
                onChange={(e) => setPinned(e.target.checked)}
              />
              Ghim thông báo quan trọng lên đầu bảng tin
            </label>
          </div>
          <label>
            Tóm tắt ngắn
            <input
              type="text"
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              placeholder="Mô tả ngắn hiển thị ngoài danh sách..."
            />
          </label>
          <label>
            Nội dung chi tiết
            <textarea
              rows={4}
              required
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Nội dung chi tiết của thông báo..."
            />
          </label>
          <button type="submit" className="primary-button" disabled={submitting}>
            {submitting ? 'Đang xuất bản…' : 'Xuất bản thông báo'}
          </button>
        </form>
      )}

      {loading ? (
        <div className="portal-empty-box">Đang tải thông báo từ Phòng Đào tạo…</div>
      ) : items.length === 0 ? (
        <div className="portal-empty-box">
          Hiện chưa có thông báo nào trong chuyên mục này.
        </div>
      ) : (
        <ul className="portal-announcement-list">
          {items.map((item) => {
            const cat = CATEGORY_LABELS[item.category];
            const isExpanded = expandedId === item.id;
            return (
              <li
                key={item.id}
                className={
                  item.pinned ? 'portal-announcement-item pinned' : 'portal-announcement-item'
                }
              >
                <div className="portal-announcement-meta">
                  <span
                    className="portal-cat-tag"
                    style={{ color: cat.color, backgroundColor: cat.bg }}
                  >
                    {cat.label}
                  </span>
                  {item.pinned && <span className="portal-pin-tag">★ Quan trọng</span>}
                  <time className="portal-date-tag">
                    {new Date(item.publishedAt).toLocaleDateString('vi-VN')}
                  </time>
                </div>

                <button
                  type="button"
                  className="portal-announcement-title-btn"
                  onClick={() => setExpandedId(isExpanded ? null : item.id)}
                >
                  {item.title}
                </button>

                {item.summary && <p className="portal-announcement-summary">{item.summary}</p>}

                {isExpanded && (
                  <div className="portal-announcement-body">
                    <p style={{ whiteSpace: 'pre-wrap' }}>{item.content}</p>
                  </div>
                )}

                <div className="portal-announcement-footer">
                  <button
                    type="button"
                    className="portal-link-btn"
                    onClick={() => setExpandedId(isExpanded ? null : item.id)}
                  >
                    {isExpanded ? 'Thu gọn ▲' : 'Xem chi tiết ▼'}
                  </button>
                  {isAdmin && (
                    <button
                      type="button"
                      className="portal-delete-btn"
                      onClick={() => void handleDelete(item.id)}
                    >
                      Xóa thông báo
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

