import crypto from 'node:crypto';
import type { PrismaClient } from '@learnflow/db';
import { extractText } from 'unpdf';

export interface PdfChunkRecord {
  pageNumber: number;
  chunkIndex: number;
  content: string;
}

export function chunkPdfPages(
  pages: string[],
  chunkSize = 800,
  overlap = 150,
): PdfChunkRecord[] {
  const results: PdfChunkRecord[] = [];
  const step = Math.max(100, chunkSize - overlap);

  pages.forEach((rawPage, idx) => {
    const cleaned = rawPage.replace(/\s+/g, ' ').trim();
    if (!cleaned) return;
    const pageNumber = idx + 1;

    if (cleaned.length <= chunkSize) {
      results.push({ pageNumber, chunkIndex: 0, content: cleaned });
      return;
    }

    let chunkIndex = 0;
    for (let start = 0; start < cleaned.length; start += step) {
      const slice = cleaned.slice(start, start + chunkSize).trim();
      if (slice.length >= 40) {
        results.push({ pageNumber, chunkIndex, content: slice });
        chunkIndex += 1;
      }
      if (start + chunkSize >= cleaned.length) break;
    }
  });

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
