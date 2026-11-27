import { describe, expect, it } from 'vitest';
import {
  evaluatePrerequisites,
  extractBaseSubjectCode,
  formatPrerequisiteViolation,
  type CurriculumSubjectSpec,
} from './prerequisite-rules.js';

describe('CN8 - UET Curriculum Prerequisite Rules (U6)', () => {
  const cn8Map = new Map<string, CurriculumSubjectSpec>([
    ['INT1008', { subjectCode: 'INT1008', title: 'Nhập môn lập trình', prerequisiteCodes: [] }],
    ['INT1050', { subjectCode: 'INT1050', title: 'Toán học rời rạc', prerequisiteCodes: ['MAT1093'] }],
    ['MAT1093', { subjectCode: 'MAT1093', title: 'Đại số', prerequisiteCodes: [] }],
    ['MAT1101', { subjectCode: 'MAT1101', title: 'Xác suất thống kê', prerequisiteCodes: [] }],
    [
      'INT2210',
      {
        subjectCode: 'INT2210',
        title: 'Cấu trúc dữ liệu và giải thuật',
        prerequisiteCodes: ['INT1008', 'INT1050'],
      },
    ],
    [
      'INT3401',
      {
        subjectCode: 'INT3401',
        title: 'Trí tuệ nhân tạo',
        prerequisiteCodes: ['INT2210', 'MAT1101'],
      },
    ],
    [
      'INT3405',
      {
        subjectCode: 'INT3405',
        title: 'Học máy (Machine Learning)',
        prerequisiteCodes: ['INT3401', 'MAT1101'],
      },
    ],
  ]);

  it('tách chính xác mã môn gốc từ mã lớp học phần', () => {
    expect(extractBaseSubjectCode('INT3306_1')).toBe('INT3306');
    expect(extractBaseSubjectCode('int3405_2')).toBe('INT3405');
    expect(extractBaseSubjectCode('INT2210')).toBe('INT2210');
  });

  it('cho phép đăng ký khi đã hoàn thành đủ các học phần tiên quyết', () => {
    const passed = new Set(['INT1008', 'INT1050', 'MAT1093', 'MAT1101', 'INT2210']);
    const missing = evaluatePrerequisites('INT3401_1', cn8Map, passed);
    expect(missing).toEqual([]);
    expect(formatPrerequisiteViolation('INT3401_1', missing)).toBeNull();
  });

  it('chặn đăng ký và liệt kê chính xác môn tiên quyết còn thiếu trong CTĐT CN8', () => {
    const passed = new Set(['INT1008', 'MAT1101', 'INT2210']);
    const missing = evaluatePrerequisites('INT3405_1', cn8Map, passed);
    expect(missing).toEqual([{ subjectCode: 'INT3401', title: 'Trí tuệ nhân tạo' }]);

    const message = formatPrerequisiteViolation('INT3405_1', missing);
    expect(message).toContain('INT3401 (Trí tuệ nhân tạo)');
    expect(message).toContain('INT3405_1');
  });

  it('trả về danh sách rỗng cho môn học ngoài khung CTĐT hoặc không có tiên quyết', () => {
    const passed = new Set<string>();
    expect(evaluatePrerequisites('INT1008_1', cn8Map, passed)).toEqual([]);
    expect(evaluatePrerequisites('GEN9999_1', cn8Map, passed)).toEqual([]);
  });
});
