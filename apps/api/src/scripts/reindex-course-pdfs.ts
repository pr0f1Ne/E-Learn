import crypto from 'node:crypto';
import { GetObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { createPrismaClient } from '@learnflow/db';
import { extractText } from 'unpdf';
import { loadRootEnvironment } from '../config/environment.js';

interface SelectedPdfPage {
  pageNumber: number;
  text: string;
}

function isBoilerplatePdfPage(
  cleanedText: string,
  pageIndex: number,
  totalPages: number,
): boolean {
  if (totalPages < 12) return false;
  if (cleanedText.length < 180) return true;

  const lower = cleanedText.toLowerCase();
  const ratio = pageIndex / Math.max(1, totalPages);

  // Trang mục lục / danh mục hình & bảng
  const dotLeaders = cleanedText.match(/(?:\.\s*){4,}/g)?.length ?? 0;
  if (dotLeaders >= 3) return true;
  if (
    /^(?:table of contents|contents|list of figures|list of tables|mục lục|muc luc)\b/i.test(
      lower.slice(0, 120),
    )
  ) {
    return true;
  }

  // Thủ tục đầu sách (18% trang đầu): trang bìa, bản quyền, lời cảm ơn, CV tác giả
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
    if (pageIndex < 5 && cleanedText.length < 450) {
      return true;
    }
  }

  // Tài liệu tham khảo / chỉ mục cuối sách (20% trang cuối)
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

function selectRepresentativePdfPages(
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

  const chosenIndices = new Set<number>();
  const step = (pool.length - 1) / (maxSelectedPages - 1);
  for (let k = 0; k < maxSelectedPages; k++) {
    chosenIndices.add(Math.round(k * step));
  }

  // Ưu tiên giữ các trang mở đầu Chương (Chapter 1..N / Chương 1..N)
  const chapterStarts: number[] = [];
  for (let i = 0; i < pool.length; i++) {
    if (/\b(?:chapter\s+\d+|chương\s+\d+)\b/i.test(pool[i]!.text.slice(0, 160))) {
      chapterStarts.push(i);
    }
  }
  for (const chIdx of chapterStarts.slice(0, 8)) {
    if (!chosenIndices.has(chIdx)) {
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

async function main() {
  loadRootEnvironment();
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) throw new Error('DATABASE_URL is required');

  const publishedOnly =
    process.argv.includes('--published-only') || process.env.REINDEX_PUBLISHED_ONLY === 'true';

  const prisma = createPrismaClient(databaseUrl);
  const endpoint = process.env.S3_ENDPOINT?.trim();
  const s3 = new S3Client({
    ...(endpoint ? { endpoint } : {}),
    region: process.env.S3_REGION || 'us-east-1',
    forcePathStyle: process.env.S3_FORCE_PATH_STYLE === 'true',
    credentials: {
      accessKeyId: process.env.S3_ACCESS_KEY || 'learnflow-local',
      secretAccessKey: process.env.S3_SECRET_KEY || 'local-dev-secret',
    },
  });
  const bucket = process.env.S3_BUCKET || 'learnflow-private';
  const apiKey = process.env.GEMINI_API_KEY?.trim();

  const assets = await prisma.mediaAsset.findMany({
    where: {
      kind: 'PDF',
      status: 'READY',
      ...(publishedOnly ? { course: { status: 'PUBLISHED' } } : {}),
    },
    include: {
      course: { select: { courseCode: true, title: true } },
      versions: {
        orderBy: { version: 'desc' },
        include: { lesson: { select: { title: true } } },
        take: 1,
      },
    },
    orderBy: [{ course: { courseCode: 'asc' } }, { createdAt: 'asc' }],
  });

  console.log(
    `Tìm thấy ${assets.length} tài liệu PDF READY${publishedOnly ? ' (5 lớp PUBLISHED chính)' : ''} để lập chỉ mục RAG thông minh (lọc bìa/mục lục + lấy mẫu theo chương)...`,
  );
  let totalChunks = 0;
  let totalEmbedded = 0;
  let embeddingQuotaExhausted = false;

  for (const asset of assets) {
    try {
      const obj = await s3.send(new GetObjectCommand({ Bucket: bucket, Key: asset.objectKey }));
      if (!obj.Body) continue;
      const bytes = await obj.Body.transformToByteArray();
      const extracted = await extractText(bytes, { mergePages: false });
      const pages = Array.isArray(extracted.text) ? extracted.text : [String(extracted.text ?? '')];

      const title =
        asset.versions[0]?.lesson?.title || asset.objectKey.split('/').pop() || 'Giáo trình PDF';

      const selectedPages = selectRepresentativePdfPages(pages, 24);
      await prisma.aiDocumentChunk.deleteMany({ where: { mediaAssetId: asset.id } });

      const pendingToEmbed: Array<{ id: string; content: string }> = [];
      let assetChunks = 0;
      let assetEmbedded = 0;
      const maxChunksPerAsset = 42;
      const maxChunksPerPage = 2;

      for (const page of selectedPages) {
        if (assetChunks >= maxChunksPerAsset) break;
        const cleaned = page.text;
        let chunkIdx = 0;

        for (
          let start = 0;
          start < cleaned.length &&
          chunkIdx < maxChunksPerPage &&
          assetChunks < maxChunksPerAsset;
          start += 650
        ) {
          const content = cleaned.slice(start, start + 800).trim();
          if (content.length < 40) break;
          const id = crypto.randomUUID();
          await prisma.aiDocumentChunk.create({
            data: {
              id,
              courseId: asset.courseId,
              mediaAssetId: asset.id,
              title: title.slice(0, 240),
              pageNumber: page.pageNumber,
              chunkIndex: chunkIdx,
              content,
            },
          });
          pendingToEmbed.push({ id, content });
          totalChunks += 1;
          assetChunks += 1;
          chunkIdx += 1;

          if (start + 800 >= cleaned.length) break;
        }
      }

      // Gọi batchEmbedContents (20 chunk/request) để tối ưu quota Gemini Embedding
      if (apiKey && !embeddingQuotaExhausted && pendingToEmbed.length > 0) {
        const model = process.env.GEMINI_EMBEDDING_MODEL?.trim() || 'gemini-embedding-001';
        for (let b = 0; b < pendingToEmbed.length && !embeddingQuotaExhausted; b += 20) {
          const batch = pendingToEmbed.slice(b, b + 20);
          try {
            const res = await fetch(
              `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:batchEmbedContents?key=${encodeURIComponent(apiKey)}`,
              {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                signal: AbortSignal.timeout(15_000),
                body: JSON.stringify({
                  requests: batch.map((item) => ({
                    model: `models/${model}`,
                    content: { parts: [{ text: item.content }] },
                    outputDimensionality: 768,
                  })),
                }),
              },
            );
            if (res.status === 429) {
              embeddingQuotaExhausted = true;
              console.warn('⚠ Gemini Embedding tạm chạm giới hạn 429 — giữ nguyên toàn bộ text chunks để Hybrid Lexical tìm kiếm.');
              break;
            }
            if (res.ok) {
              const body = (await res.json()) as {
                embeddings?: Array<{ values?: number[] }>;
              };
              const vectors = body.embeddings ?? [];
              for (let vi = 0; vi < batch.length; vi++) {
                const values = vectors[vi]?.values;
                if (values && values.length > 0) {
                  await prisma.$executeRawUnsafe(
                    `UPDATE "ai_document_chunks" SET "embedding" = $1::vector WHERE "id" = $2::uuid`,
                    `[${values.join(',')}]`,
                    batch[vi]!.id,
                  );
                  totalEmbedded += 1;
                  assetEmbedded += 1;
                }
              }
            }
          } catch {
            // Bỏ qua lỗi mạng tạm thời, giữ nguyên text chunks
          }
        }
      }

      const pageSpan =
        selectedPages.length > 0
          ? `tr.${selectedPages[0]!.pageNumber}–${selectedPages[selectedPages.length - 1]!.pageNumber}/${pages.length}`
          : '0 trang';
      console.log(
        `✓ [${asset.course.courseCode}] ${title} -> ${assetChunks} chunks (${assetEmbedded} embedded, phạm vi ${pageSpan})`,
      );
    } catch (err) {
      console.warn(
        `⚠ Không thể đọc PDF ${asset.objectKey}:`,
        err instanceof Error ? err.message : err,
      );
    }
  }

  console.log(
    `Hoàn tất lập chỉ mục RAG thông minh: ${totalChunks} chunks (${totalEmbedded} vectors 768d).`,
  );
  await prisma.$disconnect();
}

void main();
