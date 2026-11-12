import { describe, expect, it } from 'vitest';
import {
  hasScheduleOverlap,
  validateClassRegistration,
  type ScheduleSlot,
} from './registration-rules.js';

describe('University Course Registration Rules (U3)', () => {
  const existingClasses: ScheduleSlot[] = [
    {
      id: 'course-1',
      courseCode: 'INT3306_1',
      title: 'Phát triển ứng dụng Web',
      credits: 3,
      dayOfWeek: 2,
      startPeriod: 1,
      endPeriod: 3,
      semesterId: 'sem-2026-1',
    },
    {
      id: 'course-2',
      courseCode: 'INT2211_1',
      title: 'Hệ quản trị Cơ sở dữ liệu',
      credits: 4,
      dayOfWeek: 4,
      startPeriod: 4,
      endPeriod: 6,
      semesterId: 'sem-2026-1',
    },
  ];

  it('detects period interval overlap on the same day of week', () => {
    expect(
      hasScheduleOverlap(
        { dayOfWeek: 2, startPeriod: 1, endPeriod: 3 },
        { dayOfWeek: 2, startPeriod: 3, endPeriod: 5 },
      ),
    ).toBe(true);

    expect(
      hasScheduleOverlap(
        { dayOfWeek: 2, startPeriod: 1, endPeriod: 3 },
        { dayOfWeek: 2, startPeriod: 4, endPeriod: 6 },
      ),
    ).toBe(false);

    expect(
      hasScheduleOverlap(
        { dayOfWeek: 2, startPeriod: 1, endPeriod: 3 },
        { dayOfWeek: 3, startPeriod: 1, endPeriod: 3 },
      ),
    ).toBe(false);
  });

  it('rejects registration when semester registration portal is closed', () => {
    const error = validateClassRegistration(
      {
        id: 'course-3',
        courseCode: 'INT3307_2',
        title: 'An toàn và Bảo mật Thông tin',
        credits: 3,
        maxStudents: 45,
        enrolledCount: 10,
        dayOfWeek: 6,
        startPeriod: 7,
        endPeriod: 9,
        semesterId: 'sem-2026-1',
        registrationOpen: false,
      },
      existingClasses,
    );

    expect(error).toContain('đang đóng');
  });

  it('rejects registration when class capacity is full', () => {
    const error = validateClassRegistration(
      {
        id: 'course-3',
        courseCode: 'INT3307_2',
        title: 'An toàn và Bảo mật Thông tin',
        credits: 3,
        maxStudents: 45,
        enrolledCount: 45,
        dayOfWeek: 6,
        startPeriod: 7,
        endPeriod: 9,
        semesterId: 'sem-2026-1',
        registrationOpen: true,
      },
      existingClasses,
    );

    expect(error).toContain('đã đủ sĩ số');
  });

  it('rejects registration when timetable conflicts with an enrolled class in the same semester', () => {
    const error = validateClassRegistration(
      {
        id: 'course-conflict',
        courseCode: 'INT3401_1',
        title: 'Trí tuệ nhân tạo',
        credits: 3,
        maxStudents: 60,
        enrolledCount: 20,
        dayOfWeek: 2,
        startPeriod: 2,
        endPeriod: 4, // Overlaps with INT3306_1 (Thứ 2, Tiết 1-3)
        semesterId: 'sem-2026-1',
        registrationOpen: true,
      },
      existingClasses,
    );

    expect(error).toContain('Trùng thời khóa biểu với lớp học phần INT3306_1');
  });

  it('rejects registration when total credits exceed 24 credits in the semester', () => {
    const heavyLoad: ScheduleSlot[] = [
      ...existingClasses, // 3 + 4 = 7 TC
      {
        id: 'c3',
        courseCode: 'MAT101',
        title: 'Giải tích 1',
        credits: 8,
        dayOfWeek: 3,
        startPeriod: 1,
        endPeriod: 3,
        semesterId: 'sem-2026-1',
      },
      {
        id: 'c4',
        courseCode: 'PHY101',
        title: 'Vật lý đại cương',
        credits: 8,
        dayOfWeek: 5,
        startPeriod: 1,
        endPeriod: 3,
        semesterId: 'sem-2026-1',
      },
    ]; // Total = 23 TC

    const error = validateClassRegistration(
      {
        id: 'course-over-credit',
        courseCode: 'INT3307_2',
        title: 'An toàn và Bảo mật Thông tin',
        credits: 3, // 23 + 3 = 26 > 24 TC
        maxStudents: 45,
        enrolledCount: 10,
        dayOfWeek: 6,
        startPeriod: 7,
        endPeriod: 9,
        semesterId: 'sem-2026-1',
        registrationOpen: true,
      },
      heavyLoad,
    );

    expect(error).toContain('Vượt quá giới hạn tín chỉ tối đa trong học kỳ (26/24 tín chỉ)');
  });
});

