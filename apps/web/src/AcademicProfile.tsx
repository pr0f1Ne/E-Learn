import { useCallback, useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import type {
  AcademicProfileView,
  ApiError,
  AuthSessionResponse,
  SemesterView,
} from '@learnflow/contracts';

export function AcademicProfile({ session }: { session: AuthSessionResponse }) {
  const [profile, setProfile] = useState<AcademicProfileView | null>(null);
  const [semesters, setSemesters] = useState<SemesterView[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Profile form fields
  const [fullName, setFullName] = useState('');
  const [cohort, setCohort] = useState('');
  const [department, setDepartment] = useState('');
  const [studentCode, setStudentCode] = useState('');

  // Semester form fields (Admin only)
  const [semCode, setSemCode] = useState('');
  const [semName, setSemName] = useState('');
  const [semCurrent, setSemCurrent] = useState(false);
  const [semRegOpen, setSemRegOpen] = useState(true);
  const [savingSem, setSavingSem] = useState(false);

  const isAdmin = session.user.role === 'ADMIN';

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [profileRes, semRes] = await Promise.all([
        fetch('/api/v1/profile', { credentials: 'include' }),
        fetch('/api/v1/semesters', { credentials: 'include' }),
      ]);
      if (!profileRes.ok) throw new Error('Không thể tải hồ sơ cá nhân.');
      const profileData = (await profileRes.json()) as AcademicProfileView;
      setProfile(profileData);
      setFullName(profileData.fullName || '');
      setCohort(profileData.cohort || '');
      setDepartment(profileData.department || '');
      setStudentCode(profileData.studentCode || '');

      if (semRes.ok) {
        setSemesters((await semRes.json()) as SemesterView[]);
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Không thể kết nối đến máy chủ.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  async function handleSaveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const payload: Record<string, unknown> = {
        fullName,
        cohort: cohort.trim() ? cohort.trim() : null,
        department: department.trim() ? department.trim() : null,
      };
      if (isAdmin) {
        payload.studentCode = studentCode.trim() ? studentCode.trim() : null;
      }

      const res = await fetch('/api/v1/profile', {
        method: 'PATCH',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-CSRF-Token': session.csrfToken,
        },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const body = (await res.json()) as ApiError;
        throw new Error(body.message);
      }
      const updated = (await res.json()) as AcademicProfileView;
      setProfile(updated);
      setNotice('Đã cập nhật hồ sơ cá nhân thành công.');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Không thể lưu hồ sơ.');
    } finally {
      setSaving(false);
    }
  }

  async function handleCreateSemester(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!isAdmin) return;
    setSavingSem(true);
    setError('');
    setNotice('');
    try {
      const res = await fetch('/api/v1/semesters', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-CSRF-Token': session.csrfToken,
        },
        body: JSON.stringify({
          code: semCode.trim(),
          name: semName.trim(),
          isCurrent: semCurrent,
          registrationOpen: semRegOpen,
        }),
      });
      if (!res.ok) {
        const body = (await res.json()) as ApiError;
        throw new Error(body.message);
      }
      setSemCode('');
      setSemName('');
      setSemCurrent(false);
      setSemRegOpen(true);
      setNotice('Đã khởi tạo học kỳ mới thành công.');
      await loadData();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Không thể tạo học kỳ.');
    } finally {
      setSavingSem(false);
    }
  }

  async function toggleSemesterFlag(
    sem: SemesterView,
    field: 'isCurrent' | 'registrationOpen',
  ) {
    if (!isAdmin) return;
    setError('');
    try {
      const res = await fetch(`/api/v1/semesters/${sem.id}`, {
        method: 'PATCH',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-CSRF-Token': session.csrfToken,
        },
        body: JSON.stringify({ [field]: !sem[field] }),
      });
      if (!res.ok) {
        const body = (await res.json()) as ApiError;
        throw new Error(body.message);
      }
      await loadData();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Không thể cập nhật học kỳ.');
    }
  }

  const roleTitle =
    session.user.role === 'ADMIN'
      ? 'CÁN BỘ PHÒNG ĐÀO TẠO'
      : session.user.role === 'INSTRUCTOR'
        ? 'THẺ CÁN BỘ GIẢNG VIÊN'
        : 'THẺ SINH VIÊN ĐIỆN TỬ';

  const codeLabel =
    session.user.role === 'STUDENT' ? 'Mã số sinh viên (MSSV)' : 'Mã cán bộ / Giảng viên';

  return (
    <section className="portal-profile-page">
      <div className="portal-dashboard-banner">
        <div>
          <p className="role-chip">HỒ SƠ ĐỊNH DANH · ACADEMIC PROFILE</p>
          <h1>Hồ sơ Học vụ & Quản lý Học kỳ</h1>
          <p>
            Tra cứu thẻ định danh điện tử (MSSV / Mã giảng viên, Khoa/Viện, Khóa đào tạo) và cập nhật
            thông tin cá nhân trên Cổng thông tin Đào tạo.
          </p>
        </div>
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

      {loading ? (
        <p role="status">Đang tải hồ sơ học vụ…</p>
      ) : (
        <div className="portal-profile-grid">
          {/* THẺ SINH VIÊN / GIẢNG VIÊN ĐIỆN TỬ */}
          {profile && (
            <div className="portal-id-card">
              <div className="portal-id-card-header">
                <span className="portal-crest">UET</span>
                <div>
                  <strong>ĐẠI HỌC QUỐC GIA · LEARNFLOW UNIVERSITY</strong>
                  <small>{roleTitle}</small>
                </div>
              </div>
              <div className="portal-id-card-body">
                <div className="portal-id-avatar" aria-hidden="true">
                  {(profile.fullName || profile.email).charAt(0).toUpperCase()}
                </div>
                <div className="portal-id-details">
                  <h2>{profile.fullName || 'Chưa cập nhật họ tên'}</h2>
                  <p className="portal-id-code">
                    <span>{codeLabel}:</span>{' '}
                    <strong>{profile.studentCode || 'Chưa cấp mã'}</strong>
                  </p>
                  <p>
                    <span>Email học vụ:</span> {profile.email}
                  </p>
                  <p>
                    <span>Khoa / Đơn vị:</span>{' '}
                    {profile.department || 'Khoa Công nghệ Thông tin'}
                  </p>
                  {profile.role === 'STUDENT' && (
                    <p>
                      <span>Khóa / Lớp quản lý:</span>{' '}
                      {profile.cohort || 'QH-2026-I/CQ-CNTT'}
                    </p>
                  )}
                  <p>
                    <span>Trạng thái:</span>{' '}
                    <span className="portal-status-active">Đang hoạt động ({profile.status})</span>
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* FORM CẬP NHẬT HỒ SƠ */}
          <form className="course-form portal-profile-form" onSubmit={(e) => void handleSaveProfile(e)}>
            <h2>Cập nhật thông tin cá nhân</h2>
            <label htmlFor="profile-fullname">Họ và tên đầy đủ</label>
            <input
              id="profile-fullname"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Ví dụ: Nguyễn Văn An"
              maxLength={160}
              required
            />

            <label htmlFor="profile-department">Khoa / Viện / Bộ môn</label>
            <input
              id="profile-department"
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
              placeholder="Ví dụ: Khoa Công nghệ Thông tin"
              maxLength={160}
            />

            <label htmlFor="profile-cohort">
              {session.user.role === 'STUDENT'
                ? 'Khóa / Lớp hành chính'
                : 'Chức danh / Học vị'}
            </label>
            <input
              id="profile-cohort"
              value={cohort}
              onChange={(e) => setCohort(e.target.value)}
              placeholder={
                session.user.role === 'STUDENT'
                  ? 'Ví dụ: QH-2023-I/CQ-CNTT'
                  : 'Ví dụ: Tiến sĩ - Giảng viên chính'
              }
              maxLength={80}
            />

            <label htmlFor="profile-code">{codeLabel}</label>
            <input
              id="profile-code"
              value={studentCode}
              onChange={(e) => setStudentCode(e.target.value)}
              disabled={!isAdmin}
              placeholder="Do Phòng Đào tạo cấp (VD: 23020001)"
              maxLength={32}
            />
            {!isAdmin && (
              <small>Mã định danh do Phòng Đào tạo cấp và quản lý cố định.</small>
            )}

            <button className="primary-button" type="submit" disabled={saving}>
              {saving ? 'Đang lưu…' : 'Lưu hồ sơ cá nhân'}
            </button>
          </form>
        </div>
      )}

      {/* BẢNG HỌC KỲ & QUẢN TRỊ HỌC KỲ CHO ADMIN */}
      <div className="portal-table-card" style={{ marginTop: '24px' }}>
        <div className="portal-table-header">
          <h3>Danh mục Học kỳ Năm học & Trạng thái Đăng ký Học phần</h3>
        </div>
        {semesters.length === 0 ? (
          <p style={{ padding: '16px' }}>Chưa có dữ liệu học kỳ trong hệ thống.</p>
        ) : (
          <table className="portal-data-table">
            <thead>
              <tr>
                <th>Mã học kỳ</th>
                <th>Tên học kỳ</th>
                <th>Số lớp học phần</th>
                <th>Học kỳ hiện tại</th>
                <th>Cổng đăng ký tín chỉ</th>
                {isAdmin && <th>Thao tác Quản trị</th>}
              </tr>
            </thead>
            <tbody>
              {semesters.map((sem) => (
                <tr key={sem.id}>
                  <td>
                    <code>{sem.code}</code>
                  </td>
                  <td>
                    <strong>{sem.name}</strong>
                  </td>
                  <td>{sem.coursesCount ?? 0} lớp</td>
                  <td>
                    {sem.isCurrent ? (
                      <span className="portal-status-active">Học kỳ hiện tại</span>
                    ) : (
                      <span>Học kỳ lưu trữ</span>
                    )}
                  </td>
                  <td>
                    {sem.registrationOpen ? (
                      <span className="portal-status-active">Đang mở đăng ký</span>
                    ) : (
                      <span className="portal-status-pending">Đã đóng đăng ký</span>
                    )}
                  </td>
                  {isAdmin && (
                    <td style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                      {!sem.isCurrent && (
                        <button
                          type="button"
                          className="switch-button"
                          onClick={() => void toggleSemesterFlag(sem, 'isCurrent')}
                        >
                          Đặt làm kỳ hiện tại
                        </button>
                      )}
                      <button
                        type="button"
                        className="switch-button"
                        onClick={() => void toggleSemesterFlag(sem, 'registrationOpen')}
                      >
                        {sem.registrationOpen ? 'Đóng đăng ký' : 'Mở đăng ký'}
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {isAdmin && (
          <form
            className="course-form"
            style={{ margin: '16px', background: '#f8fafc' }}
            onSubmit={(e) => void handleCreateSemester(e)}
          >
            <h3>+ Khởi tạo Học kỳ mới (Phòng Đào tạo)</h3>
            <div className="portal-form-row">
              <div>
                <label htmlFor="sem-code">Mã học kỳ (VD: 2026_1)</label>
                <input
                  id="sem-code"
                  value={semCode}
                  onChange={(e) => setSemCode(e.target.value)}
                  placeholder="2026_1"
                  required
                />
              </div>
              <div>
                <label htmlFor="sem-name">Tên học kỳ</label>
                <input
                  id="sem-name"
                  value={semName}
                  onChange={(e) => setSemName(e.target.value)}
                  placeholder="Học kỳ I - Năm học 2026-2027"
                  required
                />
              </div>
            </div>
            <div style={{ display: 'flex', gap: '20px', alignItems: 'center' }}>
              <label style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                <input
                  type="checkbox"
                  checked={semCurrent}
                  onChange={(e) => setSemCurrent(e.target.checked)}
                />
                Đặt làm Học kỳ hiện tại
              </label>
              <label style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                <input
                  type="checkbox"
                  checked={semRegOpen}
                  onChange={(e) => setSemRegOpen(e.target.checked)}
                />
                Mở cổng đăng ký học phần
              </label>
            </div>
            <button className="primary-button" type="submit" disabled={savingSem}>
              {savingSem ? 'Đang tạo…' : 'Tạo Học kỳ'}
            </button>
          </form>
        )}
      </div>
    </section>
  );
}

