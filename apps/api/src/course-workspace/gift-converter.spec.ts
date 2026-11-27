import { describe, expect, it } from 'vitest';
import { convertGiftToQtiXml, parseGiftToQuestions } from './gift-converter.js';

describe('UET Moodle GIFT & QTI 2.1 Converter (U8)', () => {
  const sampleGift = `// Comment dòng chú thích
::Q1:: Cờ Cookie nào chống XSS đọc token? {
  =HttpOnly
  ~SecureOnly
  ~Public
}

::Q2:: Mã lỗi HTTP khi thiếu môn tiên quyết? {
  =409 Conflict
  ~200 OK
}`;

  it('phân tích chính xác định dạng Moodle GIFT sang danh sách câu hỏi Quiz', () => {
    const questions = parseGiftToQuestions(sampleGift);
    expect(questions.length).toBe(2);
    expect(questions[0]?.title).toBe('Q1');
    expect(questions[0]?.options.find((o) => o.isCorrect)?.content).toBe('HttpOnly');
    expect(questions[1]?.options.find((o) => o.isCorrect)?.content).toBe('409 Conflict');
  });

  it('chuyển đổi Moodle GIFT sang chuẩn XML IMS QTI 2.1 hợp lệ', () => {
    const { questionsCount, qtiXml } = convertGiftToQtiXml(sampleGift, 'INT3306_Midterm');
    expect(questionsCount).toBe(2);
    expect(qtiXml).toContain('<questestinterop title="INT3306_Midterm" standard="QTI-2.1">');
    expect(qtiXml).toContain('<assessmentItem identifier="q_1" title="Q1"');
    expect(qtiXml).toContain('cardinality="single"');
    expect(qtiXml).toContain('<simpleChoice identifier="opt_1_1">HttpOnly</simpleChoice>');
  });

  it('bảo toàn toàn bộ đáp án đúng khi câu hỏi có nhiều đáp án đúng (multiple choice)', () => {
    const multiGift = '::Q:: Pick two {=A =B ~C}';
    const parsed = parseGiftToQuestions(multiGift);
    expect(parsed).toHaveLength(1);
    expect(parsed[0]?.options.filter((o) => o.isCorrect).map((o) => o.content)).toEqual(['A', 'B']);

    const { questionsCount, qtiXml } = convertGiftToQtiXml(multiGift, 'MultiChoice_Test');
    expect(questionsCount).toBe(1);
    expect(qtiXml).toContain('cardinality="multiple"');
    expect(qtiXml).toContain('maxChoices="0"');
    expect(qtiXml).toContain('<value>opt_1_1</value>');
    expect(qtiXml).toContain('<value>opt_1_2</value>');
    expect(qtiXml).not.toContain('<value>opt_1_3</value>');
  });
});
