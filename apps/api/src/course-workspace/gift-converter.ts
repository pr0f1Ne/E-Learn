export interface ParsedGiftOption {
  content: string;
  isCorrect: boolean;
  position: number;
}

export interface ParsedGiftQuestion {
  title: string;
  prompt: string;
  points: number;
  position: number;
  options: ParsedGiftOption[];
}

/**
 * Chuyển đổi ngân hàng câu hỏi định dạng Moodle GIFT sang cấu trúc câu hỏi Quiz LearnFlow
 * Ví dụ GIFT:
 * ::Q1:: Giao thức nào dùng cho bảo mật web? { =HTTPS ~FTP ~Telnet }
 */
export function parseGiftToQuestions(giftText: string): ParsedGiftQuestion[] {
  const cleaned = giftText
    .replace(/\r\n/g, '\n')
    .split('\n')
    .filter((line) => !line.trim().startsWith('//'))
    .join('\n');

  const blocks = cleaned
    .split(/\n{2,}/)
    .map((b) => b.trim())
    .filter((b) => b.length > 0 && b.includes('{') && b.includes('}'));

  const questions: ParsedGiftQuestion[] = [];

  for (const block of blocks) {
    const openIdx = block.indexOf('{');
    const closeIdx = block.lastIndexOf('}');
    if (openIdx <= 0 || closeIdx <= openIdx) continue;

    let header = block.slice(0, openIdx).trim();
    const answersRaw = block.slice(openIdx + 1, closeIdx).trim();

    let title = `Câu hỏi ${questions.length + 1}`;
    const titleMatch = /^::([^:]+)::\s*([\s\S]*)$/.exec(header);
    if (titleMatch) {
      title = (titleMatch[1] ?? title).trim();
      header = (titleMatch[2] ?? '').trim();
    }

    if (!header) continue;

    const optionMatches = answersRaw.match(/[=~][^=~]+/g) ?? [];
    const options: ParsedGiftOption[] = [];
    for (const rawOpt of optionMatches) {
      const marker = rawOpt[0];
      const text = rawOpt.slice(1).split('#')[0]?.trim() ?? '';
      if (!text) continue;
      options.push({
        content: text,
        isCorrect: marker === '=',
        position: options.length + 1,
      });
    }

    if (options.length >= 2 && options.some((o) => o.isCorrect)) {
      questions.push({
        title,
        prompt: header,
        points: 10,
        position: questions.length + 1,
        options,
      });
    }
  }

  return questions;
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/**
 * Chuyển đổi định dạng Moodle GIFT sang chuẩn IMS QTI 2.1 XML (tương thích Canvas LMS / UET Courses)
 */
export function convertGiftToQtiXml(
  giftText: string,
  assessmentTitle = 'UET_Quiz_Export',
): { questionsCount: number; qtiXml: string } {
  const questions = parseGiftToQuestions(giftText);
  const itemsXml = questions
    .map((q, idx) => {
      const correctIds = q.options
        .map((o, oIdx) => (o.isCorrect ? `opt_${idx + 1}_${oIdx + 1}` : null))
        .filter((id): id is string => id !== null);
      const isMultiple = correctIds.length > 1;
      const cardinality = isMultiple ? 'multiple' : 'single';
      const maxChoices = isMultiple ? '0' : '1';
      const correctValuesXml = correctIds.map((id) => `        <value>${id}</value>`).join('\n');
      const choicesXml = q.options
        .map(
          (o, oIdx) =>
            `      <simpleChoice identifier="opt_${idx + 1}_${oIdx + 1}">${escapeXml(o.content)}</simpleChoice>`,
        )
        .join('\n');

      return [
        `  <assessmentItem identifier="q_${idx + 1}" title="${escapeXml(q.title)}" adaptive="false" timeDependent="false">`,
        `    <responseDeclaration identifier="RESPONSE" cardinality="${cardinality}" baseType="identifier">`,
        `      <correctResponse>`,
        correctValuesXml,
        `      </correctResponse>`,
        `    </responseDeclaration>`,
        `    <itemBody>`,
        `      <p>${escapeXml(q.prompt)}</p>`,
        `      <choiceInteraction responseIdentifier="RESPONSE" shuffle="true" maxChoices="${maxChoices}">`,
        choicesXml,
        `      </choiceInteraction>`,
        `    </itemBody>`,
        `  </assessmentItem>`,
      ].join('\n');
    })
    .join('\n');

  const qtiXml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    `<questestinterop title="${escapeXml(assessmentTitle)}" standard="QTI-2.1">`,
    itemsXml,
    '</questestinterop>',
  ].join('\n');

  return { questionsCount: questions.length, qtiXml };
}
