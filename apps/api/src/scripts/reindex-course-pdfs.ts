import crypto from 'node:crypto';
import { GetObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { createPrismaClient } from '@learnflow/db';
import { extractText } from 'unpdf';
import { loadRootEnvironment } from '../config/environment.js';

async function main() {
  loadRootEnvironment();
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) throw new Error('DATABASE_URL is required');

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
    where: { kind: 'PDF', status: 'READY' },
    include: {
      versions: {
        orderBy: { version: 'desc' },
        include: { lesson: { select: { title: true } } },
        take: 1,
      },
    },
  });

  console.log(`Tìm thấy ${assets.length} tài liệu PDF READY để lập chỉ mục RAG...`);
  let totalChunks = 0;

  for (const asset of assets) {
    try {
      const obj = await s3.send(new GetObjectCommand({ Bucket: bucket, Key: asset.objectKey }));
      if (!obj.Body) continue;
      const bytes = await obj.Body.transformToByteArray();
      const extracted = await extractText(bytes, { mergePages: false });
      const pages = Array.isArray(extracted.text) ? extracted.text : [String(extracted.text ?? '')];

      const title =
        asset.versions[0]?.lesson?.title || asset.objectKey.split('/').pop() || 'Giáo trình PDF';

      await prisma.aiDocumentChunk.deleteMany({ where: { mediaAssetId: asset.id } });

      const maxPages = Math.min(pages.length, 15);
      let assetChunks = 0;
      const maxChunksPerAsset = 28;

      for (let i = 0; i < maxPages && assetChunks < maxChunksPerAsset; i++) {
        const cleaned = String(pages[i] ?? '')
          .replace(/\s+/g, ' ')
          .trim();
        if (!cleaned) continue;

        let chunkIdx = 0;
        for (
          let start = 0;
          start < cleaned.length && assetChunks < maxChunksPerAsset;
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
              pageNumber: i + 1,
              chunkIndex: chunkIdx,
              content,
            },
          });
          totalChunks += 1;
          assetChunks += 1;
          chunkIdx += 1;

          if (apiKey) {
            try {
              const model = process.env.GEMINI_EMBEDDING_MODEL?.trim() || 'gemini-embedding-001';
              const res = await fetch(
                `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:embedContent?key=${encodeURIComponent(apiKey)}`,
                {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    content: { parts: [{ text: content }] },
                    outputDimensionality: 768,
                  }),
                },
              );
              if (res.ok) {
                const body = (await res.json()) as { embedding?: { values?: number[] } };
                if (body.embedding?.values?.length) {
                  await prisma.$executeRawUnsafe(
                    `UPDATE "ai_document_chunks" SET "embedding" = $1::vector WHERE "id" = $2::uuid`,
                    `[${body.embedding.values.join(',')}]`,
                    id,
                  );
                }
              }
            } catch {
              // Bỏ qua lỗi embedding nếu pgvector/API key chưa sẵn sàng
            }
          }

          if (start + 800 >= cleaned.length) break;
        }
      }
      console.log(`✓ Indexed PDF: ${title}`);
    } catch (err) {
      console.warn(`⚠ Không thể đọc PDF ${asset.objectKey}:`, err instanceof Error ? err.message : err);
    }
  }

  console.log(`Hoàn tất lập chỉ mục RAG: ${totalChunks} chunks.`);
  await prisma.$disconnect();
}

void main();
