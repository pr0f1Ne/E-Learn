import { Inject, Injectable } from '@nestjs/common';
import type { AiCitationView } from '@learnflow/contracts';
import { DatabaseService } from '../database/database.service.js';
import { normalizeText } from './ai-tools.executor.js';

export interface RagSearchResult {
  citations: AiCitationView[];
  contextText: string;
  source: 'VECTOR' | 'LEXICAL' | 'SYLLABUS_FALLBACK' | 'OUT_OF_SCOPE';
  inCourseScope: boolean;
  topSimilarity?: number;
}

const DEFAULT_MIN_VECTOR_SIMILARITY = 0.52;

const SHORT_TECH_TOKENS = new Set(['ai', 'ml', 'db', 'ip', 'os', 'io', 'ui', 'ux', 'qa', 'js', 'ts']);

const VIETNAMESE_STOP_WORDS = new Set([
  'giai',
  'thich',
  'khai',
  'niem',
  'dinh',
  'nghia',
  'trong',
  'giao',
  'trinh',
  'tai',
  'lieu',
  'pdf',
  'slide',
  'mon',
  'hoc',
  'phan',
  'lop',
  'cua',
  'cho',
  'toi',
  'giup',
  'nhu',
  'the',
  'nao',
  'cac',
  'mot',
  'hay',
  'noi',
  'dung',
  'tom',
  'tat',
  'chi',
  'tiet',
  'tich',
  'huong',
  'dan',
  'cach',
  'kien',
  'thuc',
  'chuong',
  'bai',
  'giang',
  'ban',
  'xin',
  'hoi',
  'biet',
  'nhe',
  'voi',
  'nao',
  'web',
  'csdl',
]);

const OVERVIEW_SUMMARY_SIGNALS = [
  'tom tat',
  'trong tam',
  'noi dung chinh',
  'tong quan',
  'on tap',
  'kien thuc chinh',
  'giao trinh noi gi',
  'hoc nhung gi',
];

function isOverviewSummaryQuery(normalized: string): boolean {
  return OVERVIEW_SUMMARY_SIGNALS.some((sig) => normalized.includes(sig));
}

function extractTopicTokens(normalized: string): string[] {
  return normalized
    .split(/\s+/)
    .filter((tok) => {
      if (!tok) return false;
      if (/^[a-z]{3}\d{4}(_\d+)?$/i.test(tok)) return false;
      if (VIETNAMESE_STOP_WORDS.has(tok)) return false;
      return tok.length >= 3 || SHORT_TECH_TOKENS.has(tok);
    });
}

interface RawVectorRow {
  media_asset_id: string;
  title: string;
  page_number: number;
  content: string;
  similarity: number;
}

@Injectable()
export class AiRagService {
  constructor(@Inject(DatabaseService) private readonly database: DatabaseService) {}

  async searchCourseMaterials(
    courseId: string,
    query: string,
    limit = 4,
  ): Promise<RagSearchResult> {
    const cleanQuery = query.trim();
    if (!cleanQuery) {
      return { citations: [], contextText: '', source: 'OUT_OF_SCOPE', inCourseScope: false };
    }

    const normQuery = normalizeText(cleanQuery);
    const overviewMode = isOverviewSummaryQuery(normQuery);
    const topicTokens = extractTopicTokens(normQuery);
    const minSimilarity = Number(process.env.AI_RAG_MIN_SIMILARITY ?? DEFAULT_MIN_VECTOR_SIMILARITY);

    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (apiKey && this.hasRagClient() && !overviewMode) {
      try {
        const vector = await this.embedQuery(cleanQuery, apiKey);
        if (vector) {
          const vectorLiteral = `[${vector.join(',')}]`;
          const rows = await this.database.client.$queryRawUnsafe<RawVectorRow[]>(
            `SELECT "media_asset_id", "title", "page_number", "content",
                    1 - ("embedding" <=> $1::vector) AS similarity
             FROM "ai_document_chunks"
             WHERE "course_id" = $2::uuid AND "embedding" IS NOT NULL
             ORDER BY "embedding" <=> $1::vector
             LIMIT $3`,
            vectorLiteral,
            courseId,
            limit,
          );
          if (rows.length > 0) {
            const topSimilarity = Number(rows[0]!.similarity ?? 0);
            const qualified = overviewMode
              ? rows
              : rows.filter((r) => Number(r.similarity ?? 0) >= minSimilarity);

            if (qualified.length > 0) {
              const citations: AiCitationView[] = qualified.map((r) => ({
                mediaAssetId: r.media_asset_id,
                title: r.title,
                pageNumber: r.page_number,
                excerpt: r.content.slice(0, 260),
              }));
              const bodyText = qualified
                .map((r) => `[${r.title} - Trang ${r.page_number}]: ${r.content}`)
                .join('\n\n');
              return {
                citations,
                contextText: `<course_material>\n${bodyText}\n</course_material>`,
                source: 'VECTOR',
                inCourseScope: true,
                topSimilarity,
              };
            }
            // Nếu vector chưa đạt ngưỡng minSimilarity, tiếp tục rơi xuống bước LEXICAL để đối chiếu chính xác tiêu đề + nội dung trước khi kết luận OUT_OF_SCOPE
          }
        }
      } catch {
        // Tự động chuyển sang tìm kiếm từ khóa nếu pgvector chưa sẵn sàng
      }
    }

    if (this.hasRagClient()) {
      const chunks = await this.database.client.aiDocumentChunk.findMany({
        where: { courseId },
        take: 120,
        orderBy: [{ mediaAssetId: 'asc' }, { pageNumber: 'asc' }],
      });

      if (chunks.length > 0) {
        // Nếu người dùng yêu cầu tóm tắt / hỏi tổng quan (đặc biệt khi chỉ rõ tên 1 tệp PDF):
        // lấy mẫu trải đều xuyên suốt các trang nội dung chính của tài liệu thay vì dồn ở trang đầu
        if (overviewMode) {
          const quotedMatch = cleanQuery.match(/["“«]([^"”»]{6,200})["”»]/);
          const quotedNorm = quotedMatch?.[1] ? normalizeText(quotedMatch[1]) : '';
          let targetPool = chunks;

          if (quotedNorm) {
            const byQuoted = chunks.filter((c) => {
              const normTitle = normalizeText(c.title);
              return normTitle.includes(quotedNorm) || quotedNorm.includes(normTitle);
            });
            if (byQuoted.length > 0) {
              targetPool = byQuoted;
            }
          } else if (topicTokens.length > 0) {
            // Tìm tệp PDF có tiêu đề khớp nhiều nhất với câu hỏi
            const assetIds = [...new Set(chunks.map((c) => c.mediaAssetId))];
            let bestAssetId: string | null = null;
            let bestTitleScore = 0;
            for (const aid of assetIds) {
              const sample = chunks.find((c) => c.mediaAssetId === aid);
              if (!sample) continue;
              const normTitle = normalizeText(sample.title);
              const tHits = topicTokens.reduce(
                (acc, tok) => acc + (normTitle.includes(tok) ? 1 : 0),
                0,
              );
              if (tHits > bestTitleScore) {
                bestTitleScore = tHits;
                bestAssetId = aid;
              }
            }
            if (bestAssetId && bestTitleScore >= 2) {
              targetPool = chunks.filter((c) => c.mediaAssetId === bestAssetId);
            }
          }

          const desiredCount = Math.max(limit, 6);
          const pickedOverview: typeof targetPool = [];
          if (targetPool.length <= desiredCount) {
            pickedOverview.push(...targetPool);
          } else {
            const step = (targetPool.length - 1) / (desiredCount - 1);
            const seenIdx = new Set<number>();
            for (let k = 0; k < desiredCount; k++) {
              const idx = Math.round(k * step);
              if (!seenIdx.has(idx) && targetPool[idx]) {
                seenIdx.add(idx);
                pickedOverview.push(targetPool[idx]!);
              }
            }
          }

          const citations: AiCitationView[] = pickedOverview.map((c) => ({
            mediaAssetId: c.mediaAssetId,
            title: c.title,
            pageNumber: c.pageNumber,
            excerpt: c.content.slice(0, 260),
          }));
          const bodyText = pickedOverview
            .map((c) => `[${c.title} - Trang ${c.pageNumber}]: ${c.content}`)
            .join('\n\n');
          return {
            citations,
            contextText: `<course_material>\n${bodyText}\n</course_material>`,
            source: 'LEXICAL',
            inCourseScope: true,
          };
        }

        const scored = chunks
          .map((c) => {
            const normContent = normalizeText(c.content);
            const normTitle = normalizeText(c.title);
            const contentHits = topicTokens.reduce(
              (acc, tok) => acc + (normContent.includes(tok) ? 2 : 0),
              0,
            );
            const titleHits = topicTokens.reduce(
              (acc, tok) => acc + (normTitle.includes(tok) ? 1 : 0),
              0,
            );
            return { chunk: c, score: contentHits + (contentHits > 0 ? titleHits : 0) };
          })
          .filter((item) => item.score > 0)
          .sort((a, b) => b.score - a.score)
          .slice(0, limit);

        // RAG Abstention Gate: Nếu người dùng hỏi chủ đề cụ thể nhưng 0 đoạn tài liệu khớp -> từ chối
        if (scored.length === 0 && topicTokens.length > 0) {
          return {
            citations: [],
            contextText: '',
            source: 'OUT_OF_SCOPE',
            inCourseScope: false,
          };
        }

        const picked = scored.length > 0 ? scored.map((s) => s.chunk) : chunks.slice(0, limit);
        const citations: AiCitationView[] = picked.map((c) => ({
          mediaAssetId: c.mediaAssetId,
          title: c.title,
          pageNumber: c.pageNumber,
          excerpt: c.content.slice(0, 260),
        }));
        const bodyText = picked
          .map((c) => `[${c.title} - Trang ${c.pageNumber}]: ${c.content}`)
          .join('\n\n');
        return {
          citations,
          contextText: `<course_material>\n${bodyText}\n</course_material>`,
          source: 'LEXICAL',
          inCourseScope: true,
        };
      }
    }

    // Fallback: lấy syllabus + danh sách chương/bài học nếu PDF chưa được chạy lệnh pnpm ai:reindex
    const course = await this.database.client.course.findFirst({
      where: { id: courseId },
      include: {
        modules: {
          orderBy: { position: 'asc' },
          include: { lessons: { orderBy: { position: 'asc' } } },
        },
      },
    });
    if (!course) {
      return { citations: [], contextText: '', source: 'OUT_OF_SCOPE', inCourseScope: false };
    }

    const outline = course.modules
      .map(
        (m, idx) =>
          `Chương ${idx + 1}: ${m.title} (${m.lessons.map((l) => l.title).join(', ')})`,
      )
      .join('\n');
    const contextText = `Học phần: ${course.courseCode} — ${course.title}\nMô tả: ${course.description}\n${outline}`;
    const normSyllabus = normalizeText(contextText);
    const syllabusHits = topicTokens.reduce(
      (acc, tok) => acc + (normSyllabus.includes(tok) ? 1 : 0),
      0,
    );
    if (!overviewMode && topicTokens.length > 0 && syllabusHits === 0) {
      return {
        citations: [],
        contextText: '',
        source: 'OUT_OF_SCOPE',
        inCourseScope: false,
      };
    }

    return {
      citations: [],
      contextText: `<course_material>\n${contextText}\n</course_material>`,
      source: 'SYLLABUS_FALLBACK',
      inCourseScope: true,
    };
  }

  private hasRagClient(): boolean {
    const client = this.database?.client as unknown as Record<string, unknown> | undefined;
    return Boolean(client?.aiDocumentChunk);
  }

  private async embedQuery(text: string, apiKey: string): Promise<number[] | null> {
    const model = process.env.GEMINI_EMBEDDING_MODEL?.trim() || 'gemini-embedding-001';
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:embedContent?key=${encodeURIComponent(apiKey)}`;
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(10_000),
      body: JSON.stringify({
        content: { parts: [{ text }] },
        outputDimensionality: 768,
      }),
    });
    if (!response.ok) return null;
    const body = (await response.json()) as { embedding?: { values?: number[] } };
    const values = body.embedding?.values;
    return Array.isArray(values) && values.length > 0 ? values : null;
  }
}
