import { describe, expect, it } from 'vitest';
import {
  addCourseStudentSchema,
  createAttendanceSessionSchema,
  saveAttendanceRecordsSchema,
} from '@learnflow/contracts';
import { computeRollCallScore10 } from './attendance-rules.js';
import { buildAcademicLecturePdf } from '../scripts/seed-course-pdfs.js';

describe('U9 Roll Call Attendance, People Gmail Schema & Academic PDF Builder', () => {
  it('computes 10-point attendance score accurately for PRESENT, LATE, EXCUSED, and ABSENT', () => {
    // Chưa có buổi điểm danh nào -> mặc định 10.0
    expect(computeRollCallScore10([])).toBe(10);

    // 4 buổi đều có mặt -> 10.0
    expect(computeRollCallScore10(['PRESENT', 'PRESENT', 'PRESENT', 'PRESENT'])).toBe(10);

    // 2 buổi có mặt (2.0), 1 buổi đi muộn (0.75), 1 buổi vắng (0) -> 2.75 / 4 * 10 = 6.9
    expect(computeRollCallScore10(['PRESENT', 'PRESENT', 'LATE', 'ABSENT'])).toBe(6.9);

    // 1 buổi có phép (0.75), 1 buổi đi muộn (0.75) -> 1.5 / 2 * 10 = 7.5
    expect(computeRollCallScore10(['EXCUSED', 'LATE'])).toBe(7.5);

    // Vắng toàn bộ -> 0
    expect(computeRollCallScore10(['ABSENT', 'ABSENT'])).toBe(0);
  });

  it('validates adding a student by Gmail/Email and saving roll-call attendance records', () => {
    const validGmail = addCourseStudentSchema.safeParse({
      email: '  SinhVienMoi2026@gmail.com ',
      fullName: 'Trần Minh Quân',
    });
    expect(validGmail.success).toBe(true);
    if (validGmail.success) {
      expect(validGmail.data.email).toBe('sinhvienmoi2026@gmail.com');
    }

    expect(addCourseStudentSchema.safeParse({ email: 'not-an-email' }).success).toBe(false);

    expect(
      createAttendanceSessionSchema.safeParse({
        title: 'Buổi 2 - Thực hành Phòng máy',
      }).success,
    ).toBe(true);

    expect(
      saveAttendanceRecordsSchema.safeParse({
        records: [
          {
            studentId: '11111111-1111-4111-8111-111111111111',
            status: 'PRESENT',
            note: 'Đúng giờ',
          },
        ],
      }).success,
    ).toBe(true);
  });

  it('generates a valid %PDF-1.4 binary lecture document with xref trailer', () => {
    const pdf = buildAcademicLecturePdf({
      courseCode: 'INT3306_1',
      courseTitle: 'Phát triển ứng dụng Web',
      lessonTitle: 'Giáo trình RESTful API & Cookie Security.pdf',
      topics: ['HTTP State Management', 'CSRF Double-Submit'],
    });
    expect(pdf.subarray(0, 8).toString('ascii')).toBe('%PDF-1.4');
    const text = pdf.toString('ascii');
    expect(text).toContain('INT3306_1');
    expect(text).toContain('xref');
    expect(text).toContain('%%EOF');
  });
});
