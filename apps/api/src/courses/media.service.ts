import { randomUUID } from 'node:crypto';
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
  private readonly client = new S3Client({
    endpoint: requireEnvironment('S3_ENDPOINT'),
    region: requireEnvironment('S3_REGION'),
    forcePathStyle: process.env.S3_FORCE_PATH_STYLE === 'true',
    credentials: {
      accessKeyId: requireEnvironment('S3_ACCESS_KEY'),
      secretAccessKey: requireEnvironment('S3_SECRET_KEY'),
    },
  });

  constructor(@Inject(DatabaseService) private readonly database: DatabaseService) {}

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
    asset: { objectKey: string; kind: 'VIDEO' | 'PDF' },
    durationSec: number | null,
  ): Promise<{
    kind: 'VIDEO' | 'PDF';
    url: string;
    expiresAt: string;
    durationSec: number | null;
  }> {
    const expiresIn = 5 * 60;
    const url = await getSignedUrl(
      this.client,
      new GetObjectCommand({ Bucket: this.bucket, Key: asset.objectKey }),
      { expiresIn },
    );
    return {
      kind: asset.kind,
      url,
      expiresAt: new Date(Date.now() + expiresIn * 1_000).toISOString(),
      durationSec,
    };
  }
}
