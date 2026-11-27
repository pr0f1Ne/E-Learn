import { useCallback, useEffect, useState } from 'react';
import type {
  AdminTuitionSummaryResponse,
  ApiError,
  AuthSessionResponse,
  StudentTuitionResponse,
  TuitionInvoiceView,
  TuitionPaymentView,
} from '@learnflow/contracts';

function formatVnd(amount: number): string {
  return `${Math.round(amount).toLocaleString('vi-VN')} đ`;
}

function invoiceStatusLabel(status: TuitionInvoiceView['status']): { text: string; cls: string } {
  if (status === 'PAID') return { text: '✓ Đã hoàn thành', cls: 'portal-status-active' };
  if (status === 'PARTIAL') return { text: '◐ Nộp một phần', cls: 'portal-status-pending' };
  return { text: '⚠ Chưa thanh toán', cls: 'portal-status-conflict' };
}

export function TuitionPortal({
  session,
  onGoRegister,
}: {
  session: AuthSessionResponse;
  onGoRegister?: () => void;
}) {
  const isAdmin = session.user.role === 'ADMIN';
  const [studentData, setStudentData] = useState<StudentTuitionResponse | null>(null);
  const [adminData, setAdminData] = useState<AdminTuitionSummaryResponse | null>(null);
  const [activeQr, setActiveQr] = useState<{
    invoice: TuitionInvoiceView;
    payment: TuitionPaymentView;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const endpoint = isAdmin ? '/api/v1/tuition/admin/summary' : '/api/v1/tuition/my-invoices';
      const res = await fetch(endpoint, { credentials: 'include' });
      if (!res.ok) {
        const body = (await res.json()) as ApiError;
        throw new Error(body.message || 'Không thể tải dữ liệu học phí.');
      }
      if (isAdmin) {
        setAdminData((await res.json()) as AdminTuitionSummaryResponse);
      } else {
        setStudentData((await res.json()) as StudentTuitionResponse);
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Lỗi kết nối máy chủ.');
    } finally {
      setLoading(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  async function handleGenerateVietQr(invoice: TuitionInvoiceView) {
    setBusyId(invoice.id);
    setError('');
    setNotice('');
    try {
      const res = await fetch(`/api/v1/tuition/invoices/${invoice.id}/vietqr`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'X-CSRF-Token': session.csrfToken },
      });
      if (!res.ok) {
        const body = (await res.json()) as ApiError;
        throw new Error(body.message);
      }
      const payment = (await res.json()) as TuitionPaymentView;
      setActiveQr({ invoice, payment });
      await loadData();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Không thể tạo mã VietQR.');
    } finally {
      setBusyId(null);
    }
  }

  async function handleSimulateConfirm(transactionRef: string) {
    setBusyId(transactionRef);
    setError('');
    setNotice('');
    try {
      const res = await fetch(`/api/v1/tuition/payments/${transactionRef}/simulate-confirm`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'X-CSRF-Token': session.csrfToken },
      });
      if (!res.ok) {
        const body = (await res.json()) as ApiError;
        throw new Error(body.message);
      }
      setNotice(
        `Đã đối soát Webhook VietQR thành công cho giao dịch ${transactionRef}. Trạng thái học phí đã cập nhật!`,
      );
      setActiveQr(null);
      await loadData();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Xác nhận thanh toán thất bại.');
    } finally {
      setBusyId(null);
    }
  }

  if (loading) {
    return (
      <section className="portal-tuition-page">
        <p role="status">Đang đồng bộ dữ liệu công nợ học phí theo tín chỉ…</p>
      </section>
    );
  }

  if (isAdmin && adminData) {
    return (
      <section className="portal-tuition-page">
        <div className="portal-dashboard-banner">
          <div>
            <p className="role-chip">PHÒNG KẾ HOẠCH - TÀI CHÍNH · TUITION MANAGEMENT</p>
            <h1>Quản lý Thu Học phí & Đối soát VietQR</h1>
            <p>
              Theo dõi tình hình thu học phí theo tín chỉ toàn trường và trạng thái gạch nợ tự động qua cổng VietQR.
            </p>
          </div>
        </div>

        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}

        <div className="portal-kpi-grid">
          <div className="portal-kpi-card">
            <span className="portal-kpi-label">TỔNG HÓA ĐƠN</span>
            <strong className="portal-kpi-value">{adminData.totalInvoices}</strong>
            <small>
              {adminData.paidInvoicesCount} đã nộp · {adminData.unpaidInvoicesCount} còn nợ
            </small>
          </div>
          <div className="portal-kpi-card">
            <span className="portal-kpi-label">TỔNG PHẢI THU</span>
            <strong className="portal-kpi-value">{formatVnd(adminData.totalExpectedAmount)}</strong>
            <small>Theo tổng tín chỉ đã đăng ký</small>
          </div>
          <div className="portal-kpi-card">
            <span className="portal-kpi-label">ĐÃ THU QUA VIETQR</span>
            <strong className="portal-kpi-value" style={{ color: '#059669' }}>
              {formatVnd(adminData.totalCollectedAmount)}
            </strong>
            <small>Đối soát tự động theo thời gian thực</small>
          </div>
        </div>

        <div className="portal-table-card">
          <div className="portal-table-header">
            <h3>Danh sách Công nợ Học phí Sinh viên</h3>
            <button
              type="button"
              className="switch-button"
              style={{ margin: 0, padding: '6px 12px', fontSize: '12px' }}
              onClick={() => void loadData()}
            >
              ↻ Làm mới
            </button>
          </div>
          {adminData.rows.length === 0 ? (
            <p className="portal-empty-box">Chưa phát sinh hóa đơn học phí nào trong hệ thống.</p>
          ) : (
            <table className="portal-data-table">
              <thead>
                <tr>
                  <th>Mã hóa đơn</th>
                  <th>MSSV</th>
                  <th>Sinh viên</th>
                  <th>Học kỳ</th>
                  <th>Tín chỉ</th>
                  <th>Phải nộp</th>
                  <th>Đã nộp</th>
                  <th>Còn thiếu</th>
                  <th>Trạng thái</th>
                </tr>
              </thead>
              <tbody>
                {adminData.rows.map((row) => {
                  const badge = invoiceStatusLabel(row.status);
                  return (
                    <tr key={row.invoiceId}>
                      <td>
                        <code>{row.invoiceCode}</code>
                      </td>
                      <td>
                        <strong>{row.studentCode ?? '—'}</strong>
                      </td>
                      <td>
                        <div>{row.studentName}</div>
                        <small style={{ color: '#64748b' }}>{row.studentEmail}</small>
                      </td>
                      <td>{row.semesterCode}</td>
                      <td>{row.totalCredits} TC</td>
                      <td>{formatVnd(row.totalAmount)}</td>
                      <td style={{ color: '#059669', fontWeight: 600 }}>
                        {formatVnd(row.paidAmount)}
                      </td>
                      <td style={{ color: row.remainingAmount > 0 ? '#dc2626' : '#0f172a', fontWeight: 600 }}>
                        {formatVnd(row.remainingAmount)}
                      </td>
                      <td>
                        <span className={badge.cls}>{badge.text}</span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </section>
    );
  }

  return (
    <section className="portal-tuition-page">
      <div className="portal-dashboard-banner">
        <div>
          <p className="role-chip">HỌC PHÍ TÍN CHỈ & THANH TOÁN VIETQR · TUITION PORTAL</p>
          <h1>Tra cứu Công nợ Học phí & Thanh toán VietQR</h1>
          <p>
            Học phí được tính tự động theo tổng số tín chỉ đăng ký trong học kỳ. Quét mã VietQR để ngân hàng tự động đối soát gạch nợ 24/7.
          </p>
        </div>
        {studentData && (
          <div className="portal-credit-counter">
            <span>CÔNG NỢ HIỆN TẠI</span>
            <strong>{formatVnd(studentData.totalDueAmount)}</strong>
            <small>MSSV: {studentData.studentCode ?? 'Chưa cấp'}</small>
          </div>
        )}
      </div>

      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      {notice && (
        <p className="portal-notice-success" role="status">
          {notice}
        </p>
      )}

      {studentData && (
        <div className="portal-kpi-grid">
          <div className="portal-kpi-card">
            <span className="portal-kpi-label">SỐ TIỀN CẦN THANH TOÁN</span>
            <strong
              className="portal-kpi-value"
              style={{ color: studentData.totalDueAmount > 0 ? '#dc2626' : '#059669' }}
            >
              {formatVnd(studentData.totalDueAmount)}
            </strong>
            <small>
              {studentData.totalDueAmount > 0
                ? 'Vui lòng hoàn thành trước hạn đóng học phí'
                : 'Không còn công nợ học phí'}
            </small>
          </div>
          <div className="portal-kpi-card">
            <span className="portal-kpi-label">TỔNG ĐÃ THANH TOÁN</span>
            <strong className="portal-kpi-value" style={{ color: '#059669' }}>
              {formatVnd(studentData.totalPaidAmount)}
            </strong>
            <small>Ghi nhận tự động qua cổng VietQR</small>
          </div>
          <div className="portal-kpi-card">
            <span className="portal-kpi-label">SINH VIÊN / LỚP KHÓA</span>
            <strong className="portal-kpi-value" style={{ fontSize: '18px' }}>
              {studentData.fullName}
            </strong>
            <small>{studentData.cohort ?? 'Chương trình CN8 - Khoa học máy tính'}</small>
          </div>
        </div>
      )}

      {/* KHỐI HIỂN THỊ MÃ VIETQR ĐANG THANH TOÁN */}
      {activeQr && (
        <div className="vietqr-panel">
          <div className="vietqr-panel-header">
            <div>
              <span className="role-chip">THANH TOÁN CHUYỂN KHOẢN NHANH 24/7 · VIETQR</span>
              <h3>Quét mã VietQR để thanh toán {activeQr.invoice.semesterName}</h3>
            </div>
            <button
              type="button"
              className="switch-button"
              style={{ margin: 0, padding: '6px 12px', fontSize: '12px' }}
              onClick={() => setActiveQr(null)}
            >
              Đóng
            </button>
          </div>

          <div className="vietqr-panel-body">
            <div className="vietqr-image-box">
              <img
                src={activeQr.payment.qrImageUrl}
                alt={`Mã VietQR thanh toán ${activeQr.payment.transactionRef}`}
              />
              <small>Hỗ trợ mọi ứng dụng Ngân hàng & Ví điện tử tại Việt Nam (NAPAS 247)</small>
            </div>

            <div className="vietqr-details">
              <div className="vietqr-detail-row">
                <span>Ngân hàng thụ hưởng</span>
                <strong>{activeQr.payment.bankName}</strong>
              </div>
              <div className="vietqr-detail-row">
                <span>Số tài khoản</span>
                <strong>
                  <code>{activeQr.payment.accountNo}</code>
                </strong>
              </div>
              <div className="vietqr-detail-row">
                <span>Chủ tài khoản</span>
                <strong>{activeQr.payment.accountName}</strong>
              </div>
              <div className="vietqr-detail-row">
                <span>Số tiền thanh toán</span>
                <strong style={{ color: '#003366', fontSize: '18px' }}>
                  {formatVnd(activeQr.payment.amount)}
                </strong>
              </div>
              <div className="vietqr-detail-row">
                <span>Nội dung chuyển khoản (Bắt buộc giữ nguyên)</span>
                <strong>
                  <code style={{ background: '#eff6ff', padding: '4px 8px', borderRadius: '6px' }}>
                    {activeQr.payment.transferContent}
                  </code>
                </strong>
              </div>
              <div className="vietqr-detail-row">
                <span>Mã tham chiếu đối soát</span>
                <code>{activeQr.payment.transactionRef}</code>
              </div>

              <div className="vietqr-demo-actions">
                <button
                  type="button"
                  className="primary-button"
                  disabled={busyId === activeQr.payment.transactionRef}
                  onClick={() => void handleSimulateConfirm(activeQr.payment.transactionRef)}
                >
                  {busyId === activeQr.payment.transactionRef
                    ? 'Đang đối soát Webhook…'
                    : '⚡ Mô phỏng Ngân hàng báo tiền về (Xác nhận tự động)'}
                </button>
                <small>
                  Trong môi trường kiểm thử/demo, bấm nút trên để kích hoạt luồng Webhook đối soát tự động (cập nhật trạng thái Đã đóng + gửi Thông báo).
                </small>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* DANH SÁCH HÓA ĐƠN THEO HỌC KỲ */}
      {studentData?.invoices.map((inv) => {
        const badge = invoiceStatusLabel(inv.status);
        return (
          <div key={inv.id} className="portal-table-card" style={{ marginTop: '18px' }}>
            <div className="portal-table-header" style={{ flexWrap: 'wrap', gap: '12px' }}>
              <div>
                <h3 style={{ margin: 0 }}>
                  {inv.semesterName} (<code>{inv.invoiceCode}</code>)
                </h3>
                <small style={{ color: '#475569' }}>
                  Đơn giá: <strong>{formatVnd(inv.creditUnitPrice)}/tín chỉ</strong> · Tổng:{' '}
                  <strong>{inv.totalCredits} TC</strong>
                  {inv.dueDate
                    ? ` · Hạn nộp: ${new Date(inv.dueDate).toLocaleDateString('vi-VN')}`
                    : ''}
                </small>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <span className={badge.cls}>{badge.text}</span>
                {inv.remainingAmount > 0 && (
                  <button
                    type="button"
                    className="primary-button"
                    style={{ padding: '8px 16px', fontSize: '13px' }}
                    disabled={busyId === inv.id}
                    onClick={() => void handleGenerateVietQr(inv)}
                  >
                    {busyId === inv.id
                      ? 'Đang tạo mã QR…'
                      : `💳 Thanh toán VietQR (${formatVnd(inv.remainingAmount)})`}
                  </button>
                )}
              </div>
            </div>

            {inv.items.length === 0 ? (
              <div className="portal-empty-box">
                <p>Bạn chưa đăng ký lớp học phần nào trong học kỳ này.</p>
                {onGoRegister && (
                  <button
                    type="button"
                    className="primary-button"
                    style={{ marginTop: '8px' }}
                    onClick={onGoRegister}
                  >
                    📝 Đến Cổng Đăng ký Học phần
                  </button>
                )}
              </div>
            ) : (
              <table className="portal-data-table">
                <thead>
                  <tr>
                    <th>Mã LHP</th>
                    <th>Tên học phần</th>
                    <th>Số tín chỉ</th>
                    <th>Đơn giá / TC</th>
                    <th>Thành tiền</th>
                  </tr>
                </thead>
                <tbody>
                  {inv.items.map((line) => (
                    <tr key={line.courseId}>
                      <td>
                        <code>{line.courseCode}</code>
                      </td>
                      <td>
                        <strong>{line.courseTitle}</strong>
                      </td>
                      <td>{line.credits} TC</td>
                      <td>{formatVnd(line.unitPrice)}</td>
                      <td>
                        <strong>{formatVnd(line.amount)}</strong>
                      </td>
                    </tr>
                  ))}
                  <tr style={{ background: '#f8fafc', fontWeight: 700 }}>
                    <td colSpan={2}>Tổng cộng học kỳ</td>
                    <td>{inv.totalCredits} TC</td>
                    <td>Đã nộp: {formatVnd(inv.paidAmount)}</td>
                    <td style={{ color: inv.remainingAmount > 0 ? '#dc2626' : '#059669' }}>
                      Còn thiếu: {formatVnd(inv.remainingAmount)}
                    </td>
                  </tr>
                </tbody>
              </table>
            )}

            {inv.payments.length > 0 && (
              <div style={{ marginTop: '14px', paddingTop: '12px', borderTop: '1px solid #e2e8f0' }}>
                <strong style={{ fontSize: '13px', color: '#334155' }}>
                  Lịch sử giao dịch VietQR ({inv.payments.length})
                </strong>
                <div className="vietqr-history-list">
                  {inv.payments.map((p) => (
                    <div key={p.id} className="vietqr-history-item">
                      <div>
                        <code>{p.transactionRef}</code> · <strong>{formatVnd(p.amount)}</strong>
                        <div style={{ fontSize: '12px', color: '#64748b' }}>
                          Nội dung CK: {p.transferContent}
                        </div>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <span
                          className={
                            p.status === 'COMPLETED'
                              ? 'portal-status-active'
                              : 'portal-status-pending'
                          }
                        >
                          {p.status === 'COMPLETED' ? '✓ Thành công' : '⏳ Chờ thanh toán'}
                        </span>
                        {p.status === 'PENDING' && (
                          <button
                            type="button"
                            className="switch-button"
                            style={{ margin: 0, padding: '4px 10px', fontSize: '12px' }}
                            onClick={() => setActiveQr({ invoice: inv, payment: p })}
                          >
                            Mở mã QR
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        );
      })}
    </section>
  );
}
