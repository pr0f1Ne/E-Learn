import { useEffect, useState } from 'react';
import type {
  ApiError,
  CurriculumCourseNode,
  CurriculumCourseStatus,
  CurriculumTreeResponse,
} from '@learnflow/contracts';

type ViewMode = 'semester' | 'block';
type StatusFilter = 'ALL' | CurriculumCourseStatus;

function statusMeta(status: CurriculumCourseStatus): {
  label: string;
  badgeClass: string;
  cardClass: string;
} {
  switch (status) {
    case 'PASSED':
      return {
        label: '✓ Đã tích lũy',
        badgeClass: 'curr-badge passed',
        cardClass: 'curr-node-card passed',
      };
    case 'IN_PROGRESS':
      return {
        label: '📘 Đang học',
        badgeClass: 'curr-badge in-progress',
        cardClass: 'curr-node-card in-progress',
      };
    case 'AVAILABLE':
      return {
        label: '🔓 Sẵn sàng ĐK',
        badgeClass: 'curr-badge available',
        cardClass: 'curr-node-card available',
      };
    case 'LOCKED':
      return {
        label: '🔒 Thiếu tiên quyết',
        badgeClass: 'curr-badge locked',
        cardClass: 'curr-node-card locked',
      };
  }
}

export function CurriculumTree({
  onGoRegister,
  onOpenCourse,
}: {
  onGoRegister?: () => void;
  onOpenCourse?: (courseId: string) => void;
}) {
  const [data, setData] = useState<CurriculumTreeResponse | null>(null);
  const [viewMode, setViewMode] = useState<ViewMode>('semester');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    void (async () => {
      setLoading(true);
      setError('');
      try {
        const res = await fetch('/api/v1/curriculum/CN8', { credentials: 'include' });
        if (!res.ok) {
          const body = (await res.json()) as ApiError;
          throw new Error(body.message || 'Không thể tải khung chương trình đào tạo CN8.');
        }
        setData((await res.json()) as CurriculumTreeResponse);
      } catch (caught) {
        setError(caught instanceof Error ? caught.message : 'Lỗi kết nối máy chủ.');
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  if (loading) {
    return (
      <section className="portal-curriculum-page">
        <p role="status">Đang tải Cây Chương trình Đào tạo CN8 - Khoa học máy tính (UET)…</p>
      </section>
    );
  }

  if (error || !data) {
    return (
      <section className="portal-curriculum-page">
        <p className="form-error" role="alert">
          {error || 'Chưa có dữ liệu chương trình đào tạo.'}
        </p>
      </section>
    );
  }

  const filteredCourses =
    statusFilter === 'ALL' ? data.courses : data.courses.filter((c) => c.status === statusFilter);

  const semesters = [1, 2, 3, 4, 5, 6, 7, 8];

  function renderCourseCard(node: CurriculumCourseNode) {
    const meta = statusMeta(node.status);
    const missingSet = new Set(node.missingPrerequisites.map((m) => m.subjectCode));

    return (
      <div key={node.id} className={meta.cardClass}>
        <div className="curr-node-top">
          <code>{node.subjectCode}</code>
          <span className={meta.badgeClass}>
            {meta.label}
            {node.status === 'PASSED' && node.letterGrade ? ` · ${node.letterGrade}` : ''}
          </span>
        </div>

        <h4 className="curr-node-title">{node.title}</h4>

        <div className="curr-node-meta">
          <span>
            <strong>{node.credits}</strong> tín chỉ
          </span>
          <span>{node.isMandatory ? 'Bắt buộc' : 'Tự chọn CN8'}</span>
          <span>Kỳ {node.recommendedSemester}</span>
        </div>

        {node.prerequisiteCodes.length > 0 ? (
          <div className="curr-prereq-list">
            <span className="curr-prereq-label">Tiên quyết:</span>
            {node.prerequisiteCodes.map((code) => {
              const isMissing = missingSet.has(code);
              return (
                <span
                  key={code}
                  className={isMissing ? 'curr-prereq-chip missing' : 'curr-prereq-chip met'}
                  title={isMissing ? 'Chưa đạt môn tiên quyết này' : 'Đã hoàn thành môn tiên quyết'}
                >
                  {isMissing ? '✗' : '✓'} {code}
                </span>
              );
            })}
          </div>
        ) : (
          <div className="curr-prereq-list">
            <span className="curr-prereq-label">Tiên quyết: Không yêu cầu</span>
          </div>
        )}

        <div className="curr-node-actions">
          {node.status === 'IN_PROGRESS' && node.openCourseId && onOpenCourse ? (
            <button
              type="button"
              className="switch-button"
              style={{ margin: 0, padding: '5px 10px', fontSize: '12px' }}
              onClick={() => onOpenCourse(node.openCourseId!)}
            >
              Vào lớp LMS ({node.openCourseCode})
            </button>
          ) : node.status === 'AVAILABLE' && node.openCourseId && onGoRegister ? (
            <button
              type="button"
              className="primary-button"
              style={{ padding: '5px 10px', fontSize: '12px' }}
              onClick={onGoRegister}
            >
              📝 Mở đăng ký ({node.openCourseCode})
            </button>
          ) : node.status === 'LOCKED' ? (
            <small style={{ color: '#b91c1c', fontWeight: 500 }}>
              Cần đạt: {node.missingPrerequisites.map((m) => m.subjectCode).join(', ')}
            </small>
          ) : null}
        </div>
      </div>
    );
  }

  return (
    <section className="portal-curriculum-page">
      <div className="portal-dashboard-banner">
        <div>
          <p className="role-chip">
            CHƯƠNG TRÌNH ĐÀO TẠO KHUNG · {data.programCode} ({data.majorCode}) — UET ĐHQGHN
          </p>
          <h1>{data.programName}</h1>
          <p>{data.description}</p>
        </div>
        <div className="portal-credit-counter">
          <span>TIẾN ĐỘ TỐT NGHIỆP</span>
          <strong>
            {data.completedCredits} / {data.totalCreditsRequired} TC
          </strong>
          <small>
            Đạt {data.completionPercent}% · Đang học {data.inProgressCredits} TC
          </small>
        </div>
      </div>

      {/* THANH TIẾN ĐỘ TỔNG THỂ & 5 KHỐI KIẾN THỨC */}
      <div className="portal-table-card">
        <div className="curr-progress-header">
          <strong>Lộ trình hoàn thành Chương trình Đào tạo Chuẩn CN8</strong>
          <span>
            {data.completedCredits} / {data.totalCreditsRequired} tín chỉ ({data.completionPercent}%)
          </span>
        </div>
        <div className="curr-progress-track">
          <div
            className="curr-progress-fill"
            style={{ width: `${Math.max(4, data.completionPercent)}%` }}
          />
        </div>

        <div className="curr-blocks-grid">
          {data.blocks.map((block) => (
            <div key={block.block} className="curr-block-summary-card">
              <span className="curr-block-title">{block.label}</span>
              <div className="curr-block-credits">
                <strong>{block.completedCredits}</strong> / {block.totalCreditsInCurriculum} TC
                {block.inProgressCredits > 0 && (
                  <small> (+{block.inProgressCredits} đang học)</small>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* THANH ĐIỀU KHIỂN CHẾ ĐỘ XEM & BỘ LỌC */}
      <div className="curr-toolbar">
        <div className="curr-view-toggle">
          <button
            type="button"
            className={viewMode === 'semester' ? 'primary-button' : 'switch-button'}
            style={{ margin: 0, padding: '7px 14px', fontSize: '13px' }}
            onClick={() => setViewMode('semester')}
          >
            🌳 Cây lộ trình 8 Học kỳ
          </button>
          <button
            type="button"
            className={viewMode === 'block' ? 'primary-button' : 'switch-button'}
            style={{ margin: 0, padding: '7px 14px', fontSize: '13px' }}
            onClick={() => setViewMode('block')}
          >
            📚 Nhóm theo Khối kiến thức
          </button>
        </div>

        <div className="curr-filter-pills">
          {(
            [
              ['ALL', 'Tất cả'],
              ['PASSED', '✓ Đã tích lũy'],
              ['IN_PROGRESS', '📘 Đang học'],
              ['AVAILABLE', '🔓 Đủ tiên quyết'],
              ['LOCKED', '🔒 Chưa đủ tiên quyết'],
            ] as Array<[StatusFilter, string]>
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              className={statusFilter === key ? 'curr-pill active' : 'curr-pill'}
              onClick={() => setStatusFilter(key)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* HIỂN THỊ CÂY HỌC PHẦN */}
      {viewMode === 'semester' ? (
        <div className="curr-semester-tree">
          {semesters.map((sem) => {
            const semCourses = filteredCourses.filter((c) => c.recommendedSemester === sem);
            if (semCourses.length === 0) return null;
            const semCredits = semCourses.reduce((s, c) => s + c.credits, 0);
            return (
              <div key={sem} className="curr-semester-column">
                <div className="curr-semester-header">
                  <strong>Học kỳ {sem}</strong>
                  <span>{semCredits} TC</span>
                </div>
                <div className="curr-semester-nodes">{semCourses.map(renderCourseCard)}</div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="curr-block-sections">
          {data.blocks.map((block) => {
            const blockCourses = filteredCourses.filter((c) => c.knowledgeBlock === block.block);
            if (blockCourses.length === 0) return null;
            return (
              <div key={block.block} className="portal-table-card" style={{ marginTop: '14px' }}>
                <div className="portal-table-header">
                  <h3>{block.label}</h3>
                  <span>
                    Đã tích lũy: <strong>{block.completedCredits}</strong> /{' '}
                    {block.totalCreditsInCurriculum} TC
                  </span>
                </div>
                <div className="curr-block-nodes-grid">{blockCourses.map(renderCourseCard)}</div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
