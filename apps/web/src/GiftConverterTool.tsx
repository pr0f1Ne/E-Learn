import { useState } from 'react';
import type { AiGenerateGiftResponse, ApiError, AuthSessionResponse } from '@learnflow/contracts';

const SAMPLE_GIFT = `// Ngân hàng câu hỏi chuẩn Moodle GIFT - UET
::Cau_1_Bao_Mat:: Cờ Cookie nào giúp ngăn mã JavaScript đọc session token khi xảy ra XSS? {
  =HttpOnly
  ~PublicOnly
  ~AllowScript
  ~NoCache
}

::Cau_2_CSDL:: Khóa bi quan trong PostgreSQL dùng để chống Race Condition là cú pháp nào? {
  =SELECT ... FOR UPDATE
  ~SELECT ... NO LOCK
  ~INSERT IGNORE
  ~DROP INDEX
}`;

interface ParsedOption {
  content: string;
  isCorrect: boolean;
}

interface ParsedQuestion {
  title: string;
  prompt: string;
  options: ParsedOption[];
}

function parseGiftClient(input: string): ParsedQuestion[] {
  const cleaned = input
    .replace(/\r\n/g, '\n')
    .split('\n')
    .filter((line) => !line.trim().startsWith('//'))
    .join('\n');

  const blocks = cleaned
    .split(/\n{2,}/)
    .map((b) => b.trim())
    .filter((b) => b.includes('{') && b.includes('}'));

  const result: ParsedQuestion[] = [];
  for (const block of blocks) {
    const open = block.indexOf('{');
    const close = block.lastIndexOf('}');
    if (open <= 0 || close <= open) continue;
    let header = block.slice(0, open).trim();
    const rawAns = block.slice(open + 1, close).trim();
    let title = `Câu ${result.length + 1}`;
    const m = /^::([^:]+)::\s*([\s\S]*)$/.exec(header);
    if (m) {
      title = (m[1] ?? title).trim();
      header = (m[2] ?? '').trim();
    }
    const matches = rawAns.match(/[=~][^=~]+/g) ?? [];
    const options: ParsedOption[] = [];
    for (const rawOpt of matches) {
      const text = rawOpt.slice(1).split('#')[0]?.trim() ?? '';
      if (!text) continue;
      options.push({ content: text, isCorrect: rawOpt[0] === '=' });
    }
    if (header && options.length >= 2 && options.some((o) => o.isCorrect)) {
      result.push({ title, prompt: header, options });
    }
  }
  return result;
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildQtiXmlClient(questions: ParsedQuestion[]): string {
  const items = questions
    .map((q, idx) => {
      const correctIds = q.options
        .map((o, oIdx) => (o.isCorrect ? `opt_${idx + 1}_${oIdx + 1}` : null))
        .filter((id): id is string => id !== null);
      const isMultiple = correctIds.length > 1;
      const cardinality = isMultiple ? 'multiple' : 'single';
      const maxChoices = isMultiple ? '0' : '1';
      const correctValuesXml = correctIds.map((id) => `        <value>${id}</value>`).join('\n');
      const choices = q.options
        .map(
          (o, oIdx) =>
            `      <simpleChoice identifier="opt_${idx + 1}_${oIdx + 1}">${escapeXml(o.content)}</simpleChoice>`,
        )
        .join('\n');
      return [
        `  <assessmentItem identifier="q_${idx + 1}" title="${escapeXml(q.title)}">`,
        `    <responseDeclaration identifier="RESPONSE" cardinality="${cardinality}" baseType="identifier">`,
        `      <correctResponse>`,
        correctValuesXml,
        `      </correctResponse>`,
        `    </responseDeclaration>`,
        `    <itemBody>`,
        `      <p>${escapeXml(q.prompt)}</p>`,
        `      <choiceInteraction responseIdentifier="RESPONSE" shuffle="true" maxChoices="${maxChoices}">`,
        choices,
        `      </choiceInteraction>`,
        `    </itemBody>`,
        `  </assessmentItem>`,
      ].join('\n');
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>\n<questestinterop standard="QTI-2.1">\n${items}\n</questestinterop>`;
}

export function GiftConverterTool({
  mode,
  courseId,
  session,
}: {
  mode: 'moodle' | 'qti';
  courseId?: string;
  session?: AuthSessionResponse;
}) {
  const [giftText, setGiftText] = useState(SAMPLE_GIFT);
  const [copied, setCopied] = useState(false);
  const [aiTopic, setAiTopic] = useState('');
  const [aiCount, setAiCount] = useState(5);
  const [aiBusy, setAiBusy] = useState(false);
  const [aiNote, setAiNote] = useState('');

  const canUseCopilot =
    Boolean(courseId && session && (session.user.role === 'INSTRUCTOR' || session.user.role === 'ADMIN'));

  async function handleGenerateGift() {
    if (!courseId || !session || aiBusy) return;
    setAiBusy(true);
    setAiNote('');
    try {
      const res = await fetch(`/api/v1/ai/courses/${encodeURIComponent(courseId)}/generate-gift`, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-CSRF-Token': session.csrfToken,
        },
        body: JSON.stringify({
          topic: aiTopic.trim(),
          questionCount: aiCount,
        }),
      });
      if (!res.ok) {
        const err = (await res.json()) as ApiError;
        throw new Error(err.message || 'Không thể sinh câu hỏi GIFT.');
      }
      const data = (await res.json()) as AiGenerateGiftResponse;
      setGiftText(data.giftText);
      setAiNote(
        `Đã sinh ${data.questionCount} câu hỏi từ "${data.sourceTitle}" (${data.provider === 'GEMINI' ? 'Gemini AI' : 'Local Copilot'}).`,
      );
    } catch (caught) {
      setAiNote(caught instanceof Error ? caught.message : 'Lỗi gọi Instructor Copilot.');
    } finally {
      setAiBusy(false);
    }
  }

  const parsed = parseGiftClient(giftText);
  const output =
    mode === 'qti'
      ? buildQtiXmlClient(parsed)
      : JSON.stringify(
          {
            questionsCount: parsed.length,
            questions: parsed.map((q, idx) => ({
              position: idx + 1,
              points: 10,
              prompt: q.prompt,
              options: q.options.map((o, oIdx) => ({
                position: oIdx + 1,
                content: o.content,
                isCorrect: o.isCorrect,
              })),
            })),
          },
          null,
          2,
        );

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(output);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore
    }
  }

  return (
    <div className="uet-section-panel">
      <div className="uet-section-header">
        <h2>{mode === 'qti' ? 'GIFT to QTI Converter (IMS QTI 2.1)' : 'Convert GIFT Moodle → LearnFlow Quiz JSON'}</h2>
        <span className="role-chip">Đã phân tích: {parsed.length} câu hỏi hợp lệ</span>
      </div>
      <p style={{ color: '#475569', fontSize: '14px', marginTop: 0 }}>
        Dán nội dung ngân hàng câu hỏi định dạng <strong>Moodle GIFT</strong> bên trái để chuyển đổi tức thì sang{' '}
        {mode === 'qti' ? 'chuẩn IMS QTI 2.1 XML (nhập vào Canvas / UET Courses)' : 'định dạng JSON dùng cho QuizEditor'}.
      </p>

      {canUseCopilot && (
        <div
          style={{
            background: '#eff6ff',
            border: '1px solid #bfdbfe',
            borderRadius: '8px',
            padding: '10px 12px',
            marginBottom: '12px',
            display: 'flex',
            flexWrap: 'wrap',
            gap: '8px',
            alignItems: 'center',
          }}
        >
          <strong style={{ fontSize: '13px', color: '#1e3a8a' }}>✨ AI Copilot sinh Quiz GIFT:</strong>
          <input
            value={aiTopic}
            onChange={(e) => setAiTopic(e.target.value)}
            placeholder="Chủ đề (tùy chọn, VD: REST API, Bảo mật…)"
            style={{ flex: '1 1 200px', padding: '6px 10px', fontSize: '13px' }}
          />
          <input
            type="number"
            min={1}
            max={15}
            value={aiCount}
            onChange={(e) => setAiCount(Math.max(1, Math.min(15, Number(e.target.value) || 5)))}
            style={{ width: '64px', padding: '6px 8px', fontSize: '13px' }}
            aria-label="Số lượng câu hỏi"
          />
          <button
            type="button"
            className="primary-button"
            style={{ padding: '6px 12px', fontSize: '13px' }}
            disabled={aiBusy}
            onClick={() => void handleGenerateGift()}
          >
            {aiBusy ? 'Đang sinh câu hỏi…' : '✨ Sinh từ giáo trình PDF'}
          </button>
          {aiNote && (
            <small style={{ width: '100%', color: '#1e40af', fontSize: '12px' }}>{aiNote}</small>
          )}
        </div>
      )}

      <div className="uet-converter-grid">
        <div>
          <label style={{ fontWeight: 600, fontSize: '13px', display: 'block', marginBottom: '6px' }}>
            Đầu vào Moodle GIFT (.txt)
          </label>
          <textarea
            rows={14}
            value={giftText}
            onChange={(e) => setGiftText(e.target.value)}
            style={{ width: '100%', fontFamily: 'monospace', fontSize: '12px', padding: '10px' }}
          />
        </div>
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
            <label style={{ fontWeight: 600, fontSize: '13px' }}>
              {mode === 'qti' ? 'Đầu ra IMS QTI 2.1 XML' : 'Đầu ra LearnFlow Quiz JSON'}
            </label>
            <button
              type="button"
              className="uet-collapse-btn"
              onClick={() => void handleCopy()}
            >
              {copied ? '✓ Đã sao chép' : '📋 Sao chép kết quả'}
            </button>
          </div>
          <textarea
            rows={14}
            readOnly
            value={output}
            style={{
              width: '100%',
              fontFamily: 'monospace',
              fontSize: '12px',
              padding: '10px',
              background: '#f8fafc',
            }}
          />
        </div>
      </div>
    </div>
  );
}
