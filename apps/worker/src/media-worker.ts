import { GetObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { createPrismaClient } from '@learnflow/db';
import { ClamAvScanner } from './clamav-scanner.js';
import { packageHlsAdaptiveStream } from './hls-transcoder.js';
import { validateMedia } from './media-validation.js';
import { indexPdfMediaAsset } from './pdf-rag-indexer.js';

const limits = { VIDEO: 500 * 1024 * 1024, PDF: 50 * 1024 * 1024 } as const;

export function createMediaProcessor(config: {
  databaseUrl: string;
  bucket: string;
  endpoint?: string | undefined;
  region: string;
  forcePathStyle: boolean;
  accessKeyId: string;
  secretAccessKey: string;
  clamAvEnabled?: boolean;
  clamAvHost?: string | undefined;
  clamAvPort: number;
}) {
  const database = createPrismaClient(config.databaseUrl);
  const storage = new S3Client({
    ...(config.endpoint ? { endpoint: config.endpoint } : {}),
    region: config.region,
    forcePathStyle: config.forcePathStyle,
    credentials: { accessKeyId: config.accessKeyId, secretAccessKey: config.secretAccessKey },
  });
  const scanner =
    config.clamAvEnabled === false
      ? {
          async write(): Promise<void> {},
          async finish(): Promise<'clean'> {
            return 'clean';
          },
        }
      : new ClamAvScanner(config.clamAvHost || 'localhost', config.clamAvPort);

  async function validate(assetId: string, eventId: string): Promise<void> {
    const asset = await database.mediaAsset.findFirst({ where: { id: assetId, status: 'PROCESSING' } });
    if (!asset) return;
    try {
      const response = await storage.send(
        new GetObjectCommand({ Bucket: config.bucket, Key: asset.objectKey }),
      );
      if (!response.Body) throw new Error('Storage returned an empty body');
      const chunks: Buffer[] = [];
      async function* teeStream(iterable: AsyncIterable<Uint8Array>): AsyncGenerator<Uint8Array> {
        for await (const chunk of iterable) {
          chunks.push(Buffer.from(chunk));
          yield chunk;
        }
      }

      const result = await validateMedia(
        teeStream(response.Body as unknown as AsyncIterable<Uint8Array>),
        {
          kind: asset.kind,
          mimeType: asset.mimeType,
          sizeBytes: Number(asset.sizeBytes),
          maxBytes: limits[asset.kind],
        },
        scanner,
      );

      let hlsManifestKey: string | null = null;
      let hlsVariants: unknown[] = [];
      if (asset.kind === 'VIDEO') {
        const hls = await packageHlsAdaptiveStream({
          storage,
          bucket: config.bucket,
          courseId: asset.courseId,
          assetId: asset.id,
          sourceObjectKey: asset.objectKey,
          videoBuffer: Buffer.concat(chunks),
        });
        hlsManifestKey = hls.hlsManifestKey;
        hlsVariants = hls.hlsVariants;
      }

      await database.mediaAsset.updateMany({
        where: { id: asset.id, status: 'PROCESSING' },
        data: {
          status: 'READY',
          checksum: result.checksum,
          hlsManifestKey,
          hlsVariants: hlsVariants as never,
        },
      });

      if (asset.kind === 'PDF') {
        try {
          const fileName = asset.objectKey.split('/').pop() || 'Course Material.pdf';
          await indexPdfMediaAsset({
            database,
            courseId: asset.courseId,
            mediaAssetId: asset.id,
            title: fileName,
            pdfBuffer: Buffer.concat(chunks),
          });
        } catch {
          // Không làm fail trạng thái READY của PDF nếu bước index AI gặp lỗi tạm thời
        }
      }
    } catch (error) {
      await database.mediaAsset.updateMany({
        where: { id: asset.id, status: 'PROCESSING' },
        data: { status: 'FAILED' },
      });
      throw error;
    } finally {
      await database.outboxEvent.updateMany({
        where: { id: eventId, processedAt: null },
        data: { processedAt: new Date() },
      });
    }
  }

  async function dispatch(queue: {
    add: (
      name: string,
      data: unknown,
      options: { jobId: string; attempts: number; backoff: { type: 'fixed'; delay: number } },
    ) => Promise<unknown>;
  }) {
    const events = await database.outboxEvent.findMany({
      where: { type: 'MEDIA_VALIDATE', publishedAt: null },
      orderBy: { occurredAt: 'asc' },
      take: 20,
    });
    for (const event of events) {
      const payload = event.payload as { assetId?: string };
      if (!payload.assetId) {
        await database.outboxEvent.update({ where: { id: event.id }, data: { processedAt: new Date() } });
        continue;
      }
      await queue.add(
        'validate-media',
        { assetId: payload.assetId, eventId: event.id },
        { jobId: event.id, attempts: 5, backoff: { type: 'fixed', delay: 5_000 } },
      );
      await database.outboxEvent.updateMany({
        where: { id: event.id, publishedAt: null },
        data: { publishedAt: new Date() },
      });
    }
  }

  return {
    validate,
    dispatch,
    close: async () => {
      storage.destroy();
      await database.$disconnect();
    },
  };
}
