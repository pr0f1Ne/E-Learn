import { config } from 'dotenv';
import { resolve } from 'node:path';

export function loadRootEnvironment(): void {
  const result = config({ path: resolve(import.meta.dirname, '../../../.env'), quiet: true });
  if (result.error) {
    throw new Error('Không tìm thấy .env tại root. Hãy sao chép .env.example thành .env.');
  }
  const required = [
    'REDIS_URL',
    'DATABASE_URL',
    'S3_ENDPOINT',
    'S3_REGION',
    'S3_BUCKET',
    'S3_ACCESS_KEY',
    'S3_SECRET_KEY',
    'CLAMAV_HOST',
  ];
  const missing = required.filter((name) => !process.env[name]);
  if (missing.length) throw new Error(`Thiếu biến môi trường bắt buộc: ${missing.join(', ')}`);
}
