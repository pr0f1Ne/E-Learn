import {
  CreateBucketCommand,
  GetBucketPolicyCommand,
  HeadBucketCommand,
  PutBucketCorsCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { loadRootEnvironment, requireEnvironment } from '../config/environment.js';

async function main(): Promise<void> {
  loadRootEnvironment();

  const bucket = requireEnvironment('S3_BUCKET');
  const endpoint = process.env.S3_ENDPOINT?.trim();
  const webOrigin = process.env.WEB_ORIGIN?.trim() || 'http://localhost:5173';
  const client = new S3Client({
    ...(endpoint ? { endpoint } : {}),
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

    if (!endpoint) {
      // Trên Amazon S3 thật: cấu hình CORS cho phép trình duyệt upload Presigned PUT trực tiếp
      try {
        await client.send(
          new PutBucketCorsCommand({
            Bucket: bucket,
            CORSConfiguration: {
              CORSRules: [
                {
                  AllowedHeaders: ['*'],
                  AllowedMethods: ['GET', 'PUT', 'HEAD'],
                  AllowedOrigins: [webOrigin, 'http://localhost:5173'],
                  ExposeHeaders: ['ETag'],
                  MaxAgeSeconds: 3600,
                },
              ],
            },
          }),
        );
        console.info(`Đã cấu hình CORS cho AWS S3 bucket ${bucket} (origin: ${webOrigin}).`);
      } catch (corsErr) {
        console.warn(
          `Lưu ý: Không thể tự đặt S3 CORS (${corsErr instanceof Error ? corsErr.message : 'unknown'}). Hãy cấu hình CORS thủ công trên AWS S3 Console.`,
        );
      }
    } else if (endpoint.includes('supabase.co') || endpoint.includes('supabase.com')) {
      console.info(
        `Đã xác nhận Supabase Storage S3 bucket ${bucket} (private mặc định, hỗ trợ Presigned URL & CDN).`,
      );
    } else {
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
    }
  } finally {
    client.destroy();
  }
}

void main();
