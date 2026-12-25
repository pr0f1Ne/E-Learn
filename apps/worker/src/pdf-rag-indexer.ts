import crypto from 'node:crypto';
import type { PrismaClient } from '@learnflow/db';
import { extractText } from 'unpdf';

export interface PdfChunkRecord {
  pageNumber: number;
  chunkIndex: number;
  content: string;
}

export interface SelectedPdfPage {
  pageNumber: number;
  text: string;
}

/**
 * Phát hiện các trang thủ tục (trang bìa, mục lục, danh mục hình/bảng, lời cảm ơn,
 * CV tác giả, bản quyền hoặc danh mục tài liệu tham khảo cuối sách) để tránh làm nhiễu RAG.
 */
export function isBoilerplatePdfPage(
  cleanedText: string,
  pageIndex: number,
  totalPages: number,
): boolean {
  if (totalPages < 12) return false;
  if (cleanedText.length < 180) return true;

  const lower = cleanedText.toLowerCase();
  const ratio = pageIndex / Math.max(1, totalPages);

  // Mục lục / Danh mục hình ảnh & bảng biểu (dấu chấm dẫn trang lặp lại nhiều lần)
  const dotLeaders = cleanedText.match(/(?:\.\s*){4,}/g)?.length ?? 0;
  if (dotLeaders >= 3) return true;
  if (
    /^(?:table of contents|contents|list of figures|list of tables|mục lục|muc luc)\b/i.test(
      lower.slice(0, 120),
    )
  ) {
    return true;
  }

  // Thủ tục đầu sách (18% trang đầu): bìa luận án, bản quyền, lời cảm ơn, CV tác giả
  if (ratio <= 0.18) {
    const frontMatterPatterns = [
      'curriculum vitae',
      'submitted in partial satisfaction',
      'dissertation committee',
      'doctor of philosophy',
      'degree of doctor',
      'abstract of the dissertation',
      'acknowledgments',
      'acknowledgements',
      'dedication',
      'all rights reserved',
      'permission to copy',
      'isbn ',
      'library of congress',
      'notice of copyright',
    ];
    if (frontMatterPatterns.some((p) => lower.includes(p))) {
      return true;
    }
    if (
      /\b(?:table of contents|list of figures|list of tables)\b/i.test(lower.slice(0, 260))
    ) {
      return true;
    }
    // Trang đầu quá thưa nội dung (thường là trang tiêu đề/tác giả/mục lục ngắn)
    if (pageIndex < 5 && cleanedText.length < 450) {
      return true;
    }
  }

  // Tài liệu tham khảo / Chỉ mục cuối sách (20% trang cuối)
  if (ratio >= 0.8) {
    const startsWithBackMatter = /^(?:references|bibliography|works cited|index|glossary)\b/i.test(
      lower.slice(0, 80),
    );
    const citationMatches = cleanedText.match(/\[\d{1,3}\]|\(\d{4}\)/g)?.length ?? 0;
    if (startsWithBackMatter || citationMatches >= 12) {
      return true;
    }
  }

  return false;
}

/**
 * Lọc bỏ bìa/mục lục/CV và lấy mẫu phân tầng trải đều xuyên suốt các chương nội dung chính
 * khi tài liệu có nhiều trang (VD: luận án/giáo trình 100-200 trang).
 */
export function selectRepresentativePdfPages(
  pages: string[],
  maxSelectedPages = 28,
): SelectedPdfPage[] {
  const totalPages = pages.length;
  const cleanedAll: SelectedPdfPage[] = [];
  const filteredContent: SelectedPdfPage[] = [];

  for (let i = 0; i < totalPages; i++) {
    const cleaned = String(pages[i] ?? '')
      // eslint-disable-next-line no-control-regex
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (!cleaned) continue;
    const item = { pageNumber: i + 1, text: cleaned };
    cleanedAll.push(item);
    if (!isBoilerplatePdfPage(cleaned, i, totalPages)) {
      filteredContent.push(item);
    }
  }

  const pool = filteredContent.length > 0 ? filteredContent : cleanedAll;
  if (pool.length <= maxSelectedPages) {
    return pool;
  }

  // Chọn các trang trải đều từ đầu đến cuối phần nội dung chính + ưu tiên trang mở đầu chương
  const chosenIndices = new Set<number>();
  const step = (pool.length - 1) / (maxSelectedPages - 1);
  for (let k = 0; k < maxSelectedPages; k++) {
    chosenIndices.add(Math.round(k * step));
  }

  // Nếu có trang mở đầu chương (Chapter 1..N) chưa lọt vào mẫu, thay thế lân cận gần nhất
  const chapterStarts: number[] = [];
  for (let i = 0; i < pool.length; i++) {
    if (/\b(?:chapter\s+\d+|chương\s+\d+)\b/i.test(pool[i]!.text.slice(0, 160))) {
      chapterStarts.push(i);
    }
  }
  for (const chIdx of chapterStarts.slice(0, 8)) {
    if (!chosenIndices.has(chIdx)) {
      // Tìm phần tử gần nhất trong chosenIndices (không phải đầu/cuối) để hoán đổi nhằm giữ nguyên giới hạn trang
      let nearest = -1;
      let bestDist = Infinity;
      for (const existing of chosenIndices) {
        if (existing === 0 || existing === pool.length - 1) continue;
        const dist = Math.abs(existing - chIdx);
        if (dist < bestDist) {
          bestDist = dist;
          nearest = existing;
        }
      }
      if (nearest !== -1 && bestDist <= Math.max(4, Math.ceil(step))) {
        chosenIndices.delete(nearest);
        chosenIndices.add(chIdx);
      }
    }
  }

  return [...chosenIndices]
    .sort((a, b) => a - b)
    .map((idx) => pool[idx]!);
}

export function chunkPdfPages(
  pages: string[],
  chunkSize = 800,
  overlap = 150,
  options?: { maxPages?: number; maxChunks?: number; maxChunksPerPage?: number },
): PdfChunkRecord[] {
  const results: PdfChunkRecord[] = [];
  const step = Math.max(100, chunkSize - overlap);
  const selectedPages =
    options?.maxPages !== undefined
      ? selectRepresentativePdfPages(pages, options.maxPages)
      : pages.length >= 12
        ? selectRepresentativePdfPages(pages, 28)
        : pages
            .map((raw, idx) => ({
              pageNumber: idx + 1,
              text: String(raw ?? '')
                .replace(/\s+/g, ' ')
                .trim(),
            }))
            .filter((p) => p.text.length > 0);

  const maxChunks = options?.maxChunks ?? (pages.length >= 12 ? 45 : Number.POSITIVE_INFINITY);
  const maxChunksPerPage = options?.maxChunksPerPage ?? (pages.length >= 12 ? 2 : Number.POSITIVE_INFINITY);

  for (const page of selectedPages) {
    if (results.length >= maxChunks) break;
    const cleaned = page.text;
    const pageNumber = page.pageNumber;

    if (cleaned.length <= chunkSize) {
      results.push({ pageNumber, chunkIndex: 0, content: cleaned });
      continue;
    }

    let chunkIndex = 0;
    for (
      let start = 0;
      start < cleaned.length && chunkIndex < maxChunksPerPage && results.length < maxChunks;
      start += step
    ) {
      const slice = cleaned.slice(start, start + chunkSize).trim();
      if (slice.length >= 40) {
        results.push({ pageNumber, chunkIndex, content: slice });
        chunkIndex += 1;
      }
      if (start + chunkSize >= cleaned.length) break;
    }
  }

  return results;
}

export async function extractPdfPages(pdfBuffer: Buffer): Promise<string[]> {
  const extracted = await extractText(new Uint8Array(pdfBuffer), { mergePages: false });
  return extracted.text.map((p) => String(p ?? ''));
}

export async function embedTextGemini(
  text: string,
  apiKey: string,
  model = process.env.GEMINI_EMBEDDING_MODEL?.trim() || 'gemini-embedding-001',
): Promise<number[] | null> {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:embedContent?key=${encodeURIComponent(apiKey)}`;
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(12_000),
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

export async function indexPdfMediaAsset(params: {
  database: PrismaClient;
  courseId: string;
  mediaAssetId: string;
  title: string;
  pdfBuffer: Buffer;
  geminiApiKey?: string;
}): Promise<{ chunkCount: number; embeddedCount: number }> {
  const pages = await extractPdfPages(params.pdfBuffer);
  const chunks = chunkPdfPages(pages);
  if (chunks.length === 0) {
    return { chunkCount: 0, embeddedCount: 0 };
  }

  await params.database.aiDocumentChunk.deleteMany({
    where: { mediaAssetId: params.mediaAssetId },
  });

  const apiKey = params.geminiApiKey?.trim() || process.env.GEMINI_API_KEY?.trim();
  let embeddedCount = 0;

  for (const chunk of chunks) {
    const id = crypto.randomUUID();
    await params.database.aiDocumentChunk.create({
      data: {
        id,
        courseId: params.courseId,
        mediaAssetId: params.mediaAssetId,
        title: params.title.slice(0, 240),
        pageNumber: chunk.pageNumber,
        chunkIndex: chunk.chunkIndex,
        content: chunk.content,
      },
    });

    if (apiKey) {
      try {
        const vector = await embedTextGemini(chunk.content, apiKey);
        if (vector) {
          const vectorLiteral = `[${vector.join(',')}]`;
          await params.database.$executeRawUnsafe(
            `UPDATE "ai_document_chunks" SET "embedding" = $1::vector WHERE "id" = $2::uuid`,
            vectorLiteral,
            id,
          );
          embeddedCount += 1;
        }
      } catch {
        // Bỏ qua lỗi embedding/pgvector để không chặn lưu text chunk cho tìm kiếm từ khóa
      }
    }
  }

  return { chunkCount: chunks.length, embeddedCount };
}
