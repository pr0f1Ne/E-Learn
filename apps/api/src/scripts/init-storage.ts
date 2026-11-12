import {
  CreateBucketCommand,
  GetBucketPolicyCommand,
  HeadBucketCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { loadRootEnvironment, requireEnvironment } from '../config/environment.js';

async function main(): Promise<void> {
  loadRootEnvironment();

  const bucket = requireEnvironment('S3_BUCKET');
  const client = new S3Client({
    endpoint: requireEnvironment('S3_ENDPOINT'),
    region: requireEnvironment('S3_REGION'),
    forcePathStyle: process.env.S3_FORCE_PATH_STYLE === 'true',
    credentials: {
      accessKeyId: requireEnvironment('S3_ACCESS_KEY'),
      secretAccessKey: requireEnvironment('S3_SECRET_KEY'),
    },
  });

  try {
    try {
      await client.send(new HeadBucketCommand({ Bucket: bucket }));
      console.info(`Bucket ${bucket} đã tồn tại.`);
    } catch {
      await client.send(new CreateBucketCommand({ Bucket: bucket }));
      console.info(`Đã tạo bucket ${bucket}.`);
    }

    try {
      await client.send(new GetBucketPolicyCommand({ Bucket: bucket }));
      throw new Error(`Bucket ${bucket} đang có bucket policy; từ chối coi là private.`);
    } catch (error) {
      const details = error as { name?: string; Code?: string };
      const code = details.name ?? details.Code;
      if (code !== 'NoSuchBucketPolicy') throw error;
      console.info(`Bucket ${bucket} không có public bucket policy (private).`);
    }
    console.info('CORS upload được cấu hình ở service MinIO bằng MINIO_API_CORS_ALLOW_ORIGIN.');
  } finally {
    client.destroy();
  }
}

void main();
