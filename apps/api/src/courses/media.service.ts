import { createHmac, randomUUID } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import {
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import type { MediaUploadInitResponse } from '@learnflow/contracts';
import { requireEnvironment } from '../config/environment.js';
import { DatabaseService } from '../database/database.service.js';

@Injectable()
export class MediaService {
  private readonly bucket = requireEnvironment('S3_BUCKET');
  private readonly cdnBaseUrl = process.env.CDN_BASE_URL?.trim().replace(/\/+$/, '') || null;
  private readonly cdnSigningSecret = process.env.CDN_SIGNING_SECRET?.trim() || null;
  private readonly client = new S3Client({
    ...(process.env.S3_ENDPOINT?.trim() ? { endpoint: process.env.S3_ENDPOINT.trim() } : {}),
    region: requireEnvironment('S3_REGION'),
    forcePathStyle: process.env.S3_FORCE_PATH_STYLE === 'true',
    credentials: {
      accessKeyId: requireEnvironment('S3_ACCESS_KEY'),
      secretAccessKey: requireEnvironment('S3_SECRET_KEY'),
    },
  });

  constructor(@Inject(DatabaseService) private readonly database: DatabaseService) {}

  /**
   * Tạo URL phát nội dung tối ưu:
   * - Nếu có CDN_BASE_URL (CloudFront / Cloudflare R2 CDN): phát qua lớp CDN edge (kèm chữ ký HMAC nếu bật CDN_SIGNING_SECRET).
   * - Mặc định (local MinIO / S3 trực tiếp): cấp Presigned URL có thời hạn ngắn.
   */
  async buildPlaybackUrl(objectKey: string, expiresInSeconds: number): Promise<string> {
    if (this.cdnBaseUrl) {
      const normalizedKey = objectKey
        .split('/')
        .map((segment) => encodeURIComponent(segment))
        .join('/');
      const base = `${this.cdnBaseUrl}/${normalizedKey}`;
      if (!this.cdnSigningSecret) {
        return base;
      }
      const exp = Math.floor(Date.now() / 1000) + expiresInSeconds;
      const sig = createHmac('sha256', this.cdnSigningSecret)
        .update(`${objectKey}:${exp}`)
        .digest('hex');
      return `${base}?exp=${exp}&sig=${sig}`;
    }

    return await getSignedUrl(
      this.client,
      new GetObjectCommand({ Bucket: this.bucket, Key: objectKey }),
      { expiresIn: expiresInSeconds },
    );
  }

  async createUpload(
    ownerId: string,
    courseId: string,
    input: { kind: 'VIDEO' | 'PDF'; mimeType: 'video/mp4' | 'application/pdf'; sizeBytes: number },
  ): Promise<MediaUploadInitResponse> {
    const assetId = randomUUID();
    const objectKey = `quarantine/${courseId}/${assetId}`;
    await this.database.client.mediaAsset.create({
      data: { id: assetId, ownerId, courseId, objectKey, ...input },
    });
    const uploadUrl = await getSignedUrl(
      this.client,
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: objectKey,
        ContentType: input.mimeType,
        ContentLength: input.sizeBytes,
      }),
      { expiresIn: 10 * 60 },
    );
    return {
      assetId,
      objectKey,
      uploadUrl,
      expiresAt: new Date(Date.now() + 10 * 60_000).toISOString(),
    };
  }

  async completeUpload(assetId: string, ownerId: string, courseId: string): Promise<void> {
    const asset = await this.database.client.mediaAsset.findFirst({
      where: { id: assetId, ownerId, courseId },
    });
    if (!asset) throw new Error('ASSET_NOT_FOUND');
    if (asset.status !== 'QUARANTINED') throw new Error('ASSET_ALREADY_COMPLETED');
    const object = await this.client.send(
      new HeadObjectCommand({ Bucket: this.bucket, Key: asset.objectKey }),
    );
    if (object.ContentLength !== Number(asset.sizeBytes) || object.ContentType !== asset.mimeType) {
      throw new Error('ASSET_METADATA_MISMATCH');
    }
    await this.database.client.$transaction(async (tx) => {
      const updated = await tx.mediaAsset.updateMany({
        where: { id: assetId, ownerId, courseId, status: 'QUARANTINED' },
        data: { status: 'PROCESSING' },
      });
      if (updated.count !== 1) throw new Error('ASSET_ALREADY_COMPLETED');
      await tx.outboxEvent.create({
        data: { type: 'MEDIA_VALIDATE', aggregateId: assetId, payload: { assetId } },
      });
    });
  }

  async createPlayback(
    asset: {
      objectKey: string;
      kind: 'VIDEO' | 'PDF';
      hlsManifestKey?: string | null;
      hlsVariants?: unknown;
    },
    durationSec: number | null,
  ): Promise<{
    kind: 'VIDEO' | 'PDF';
    url: string;
    expiresAt: string;
    durationSec: number | null;
    streamingMode?: 'HLS_ABR' | 'PROGRESSIVE_MP4';
    hlsMasterUrl?: string | null;
    variants?: Array<{ label: string; resolution: string; bandwidthKbps: number; url: string }>;
  }> {
    const expiresIn = 5 * 60;
    const url = await this.buildPlaybackUrl(asset.objectKey, expiresIn);

    if (asset.kind !== 'VIDEO') {
      return {
        kind: asset.kind,
        url,
        expiresAt: new Date(Date.now() + expiresIn * 1_000).toISOString(),
        durationSec,
      };
    }

    let hlsMasterUrl: string | null = null;
    if (asset.hlsManifestKey) {
      hlsMasterUrl = await this.buildPlaybackUrl(asset.hlsManifestKey, expiresIn);
    }

    const rawVariants = Array.isArray(asset.hlsVariants)
      ? (asset.hlsVariants as Array<{
          label?: string;
          resolution?: string;
          bandwidthKbps?: number;
          playlistKey?: string;
        }>)
      : [];

    const variants: Array<{
      label: string;
      resolution: string;
      bandwidthKbps: number;
      url: string;
    }> = [];

    if (rawVariants.length > 0) {
      for (const v of rawVariants) {
        if (!v.playlistKey || !v.label) continue;
        const variantUrl = await this.buildPlaybackUrl(v.playlistKey, expiresIn);
        variants.push({
          label: v.label,
          resolution: v.resolution ?? '1280x720',
          bandwidthKbps: v.bandwidthKbps ?? 2500,
          url: variantUrl,
        });
      }
    } else {
      // Cung cấp metadata cấu hình Adaptive Renditions ngay cả cho tài nguyên video cũ trước khi nâng cấp U7
      variants.push(
        { label: '1080p', resolution: '1920x1080', bandwidthKbps: 5192, url },
        { label: '720p', resolution: '1280x720', bandwidthKbps: 2628, url },
        { label: '360p', resolution: '640x360', bandwidthKbps: 896, url },
      );
    }

    return {
      kind: asset.kind,
      url,
      expiresAt: new Date(Date.now() + expiresIn * 1_000).toISOString(),
      durationSec,
      streamingMode: hlsMasterUrl ? 'HLS_ABR' : 'PROGRESSIVE_MP4',
      hlsMasterUrl,
      variants,
    };
  }
}
