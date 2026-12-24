import { useEffect, useState } from 'react';
import type {
  AuthSessionResponse,
  CourseSummary,
  EnrollmentSummary,
} from '@learnflow/contracts';

interface TimetableBlock {
  courseId: string;
  courseCode: string;
  title: string;
  credits: number;
  dayOfWeek: number;
  startPeriod: number;
  endPeriod: number;
  room: string;
  instructorName: string;
}

const DAYS = [
  { value: 2, label: 'Thứ 2' },
  { value: 3, label: 'Thứ 3' },
  { value: 4, label: 'Thứ 4' },
  { value: 5, label: 'Thứ 5' },
  { value: 6, label: 'Thứ 6' },
  { value: 7, label: 'Thứ 7' },
];

const PERIODS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];

export function Timetable({
  session,
  onOpenCourse,
  onGoRegister,
}: {
  session: AuthSessionResponse;
  onOpenCourse: (courseId: string) => void;
  onGoRegister?: () => void;
}) {
  const [blocks, setBlocks] = useState<TimetableBlock[]>([]);
  const [onlineClasses, setOnlineClasses] = useState<
    Array<{ courseId: string; courseCode: string; title: string; credits: number }>
  >([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const isInstructor = session.user.role === 'INSTRUCTOR';

  useEffect(() => {
    void (async () => {
      setLoading(true);
      setError('');
      try {
        if (isInstructor) {
          const res = await fetch('/api/v1/courses/mine', { credentials: 'include' });
          if (!res.ok) throw new Error('Không thể tải lịch giảng dạy.');
          const courses = (await res.json()) as CourseSummary[];
          const scheduled: TimetableBlock[] = [];
          const unscheduled: Array<{
            courseId: string;
            courseCode: string;
            title: string;
            credits: number;
          }> = [];
          for (const c of courses) {
            if (c.dayOfWeek && c.startPeriod && c.endPeriod) {
              scheduled.push({
                courseId: c.id,
                courseCode: c.courseCode || 'INT3306_1',
                title: c.title,
                credits: c.credits ?? 3,
                dayOfWeek: c.dayOfWeek,
                startPeriod: c.startPeriod,
                endPeriod: c.endPeriod,
                room: c.room || 'LMS Online',
                instructorName: c.instructorName || 'Giảng viên',
              });
            } else {
              unscheduled.push({
                courseId: c.id,
                courseCode: c.courseCode || 'INT3306_1',
                title: c.title,
                credits: c.credits ?? 3,
              });
            }
          }
          setBlocks(scheduled);
          setOnlineClasses(unscheduled);
        } else {
          const res = await fetch('/api/v1/courses/enrollments/mine', { credentials: 'include' });
          if (!res.ok) throw new Error('Không thể tải thời khóa biểu cá nhân.');
          const enrollments = (await res.json()) as EnrollmentSummary[];
          const scheduled: TimetableBlock[] = [];
          const unscheduled: Array<{
            courseId: string;
            courseCode: string;
            title: string;
            credits: number;
          }> = [];
          for (const e of enrollments) {
            if (e.dayOfWeek && e.startPeriod && e.endPeriod) {
              scheduled.push({
                courseId: e.courseId,
                courseCode: e.courseCode || 'INT3306_1',
                title: e.courseTitle,
                credits: e.credits ?? 3,
                dayOfWeek: e.dayOfWeek,
                startPeriod: e.startPeriod,
                endPeriod: e.endPeriod,
                room: e.room || 'LMS Online',
                instructorName: e.instructorName || 'Giảng viên',
              });
            } else {
              unscheduled.push({
                courseId: e.courseId,
                courseCode: e.courseCode || 'INT3306_1',
                title: e.courseTitle,
                credits: e.credits ?? 3,
              });
            }
          }
          setBlocks(scheduled);
          setOnlineClasses(unscheduled);
        }
      } catch (caught) {
        setError(caught instanceof Error ? caught.message : 'Không thể kết nối máy chủ.');
      } finally {
        setLoading(false);
      }
    })();
  }, [isInstructor]);

  function findBlockStartingAt(day: number, period: number): TimetableBlock | undefined {
    return blocks.find((b) => b.dayOfWeek === day && b.startPeriod === period);
  }

  function isCoveredByEarlierPeriod(day: number, period: number): boolean {
    return blocks.some(
      (b) => b.dayOfWeek === day && b.startPeriod < period && b.endPeriod >= period,
    );
  }

  return (
    <section className="portal-timetable-page">
      <div className="portal-dashboard-banner">
        <div>
          <p className="role-chip">THỜI KHÓA BIỂU TUẦN · WEEKLY TIMETABLE</p>
          <h1>{isInstructor ? 'Lịch Giảng dạy theo Tuần' : 'Thời khóa biểu Học kỳ'}</h1>
          <p>
            Lưới thời khóa biểu từ Thứ 2 đến Thứ 7 (Ca sáng: Tiết 1–6, Ca chiều: Tiết 7–12). Bấm
            trực tiếp vào ô môn học để mở không gian lớp học trực tuyến (LMS).
          </p>
        </div>
        {session.user.role === 'STUDENT' && onGoRegister && (
          <button type="button" className="primary-button" onClick={onGoRegister}>
            + Đăng ký / Điều chỉnh Học phần
          </button>
        )}
      </div>

      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}

      {loading ? (
        <p role="status" style={{ marginTop: '20px' }}>
          Đang dựng lưới thời khóa biểu…
        </p>
      ) : (
        <>
          <div className="portal-table-card" style={{ overflowX: 'auto' }}>
            <table className="portal-timetable-grid">
              <thead>
                <tr>
                  <th style={{ width: '90px' }}>Ca học</th>
                  <th style={{ width: '80px' }}>Tiết</th>
                  {DAYS.map((d) => (
                    <th key={d.value}>{d.label}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {PERIODS.map((period) => (
                  <tr key={period} className={period === 6 ? 'portal-period-divider' : undefined}>
                    {period === 1 && (
                      <td rowSpan={6} className="portal-session-cell morning">
                        <strong>CA SÁNG</strong>
                        <small>07:00 - 12:00</small>
                      </td>
                    )}
                    {period === 7 && (
                      <td rowSpan={6} className="portal-session-cell afternoon">
                        <strong>CA CHIỀU</strong>
                        <small>13:00 - 18:00</small>
                      </td>
                    )}
                    <td className="portal-period-label">Tiết {period}</td>
                    {DAYS.map((day) => {
                      if (isCoveredByEarlierPeriod(day.value, period)) {
                        return null;
                      }
                      const block = findBlockStartingAt(day.value, period);
                      if (block) {
                        const span = Math.max(1, block.endPeriod - block.startPeriod + 1);
                        return (
                          <td
                            key={day.value}
                            rowSpan={span}
                            className="portal-timetable-slot filled"
                          >
                            <button
                              type="button"
                              className="portal-timetable-block"
                              onClick={() => onOpenCourse(block.courseId)}
                            >
                              <span className="portal-tt-code">{block.courseCode}</span>
                              <strong className="portal-tt-title">{block.title}</strong>
                              <span className="portal-tt-meta">
                                🏛️ Phòng: <strong>{block.room}</strong> · {block.credits} TC
                              </span>
                              <span className="portal-tt-meta">
                                ⏰ Tiết {block.startPeriod} - {block.endPeriod}
                              </span>
                            </button>
                          </td>
                        );
                      }
                      return <td key={day.value} className="portal-timetable-slot empty" />;
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {onlineClasses.length > 0 && (
            <div className="portal-table-card">
              <h3>Các lớp học phần trực tuyến tự chọn giờ (Không cố định tiết)</h3>
              <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
                {onlineClasses.map((oc) => (
                  <button
                    key={oc.courseId}
                    type="button"
                    className="switch-button"
                    style={{ margin: 0 }}
                    onClick={() => onOpenCourse(oc.courseId)}
                  >
                    <code>{oc.courseCode}</code> · <strong>{oc.title}</strong> ({oc.credits} TC) →
                  </button>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </section>
  );
}

