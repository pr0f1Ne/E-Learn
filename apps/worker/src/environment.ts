import { config } from 'dotenv';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

export function loadRootEnvironment(): void {
  const envPath = resolve(import.meta.dirname, '../../../.env');
  if (existsSync(envPath)) {
    config({ path: envPath, quiet: true });
  }
  const clamAvEnabled = process.env.CLAMAV_ENABLED !== 'false';
  const required = [
    'REDIS_URL',
    'DATABASE_URL',
    'S3_REGION',
    'S3_BUCKET',
    'S3_ACCESS_KEY',
    'S3_SECRET_KEY',
    ...(clamAvEnabled ? ['CLAMAV_HOST'] : []),
  ];
  const missing = required.filter((name) => !process.env[name]);
  if (missing.length) throw new Error(`Thiếu biến môi trường bắt buộc: ${missing.join(', ')}`);
}
