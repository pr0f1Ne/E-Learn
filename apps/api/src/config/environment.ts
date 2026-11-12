import { config } from 'dotenv';
import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

const requiredVariables = [
  'DATABASE_URL',
  'REDIS_URL',
  'S3_ENDPOINT',
  'S3_REGION',
  'S3_BUCKET',
  'S3_ACCESS_KEY',
  'S3_SECRET_KEY',
] as const;

export function loadRootEnvironment(): void {
  const result = config({ path: findWorkspaceFile('.env'), quiet: true });
  if (result.error && process.env.NODE_ENV !== 'test') {
    throw new Error('Không tìm thấy .env tại root. Hãy sao chép .env.example thành .env.');
  }
  const missing = requiredVariables.filter((name) => !process.env[name]);
  if (missing.length > 0 && process.env.NODE_ENV !== 'test') {
    throw new Error(`Thiếu biến môi trường bắt buộc: ${missing.join(', ')}`);
  }
}

function findWorkspaceFile(fileName: string): string {
  let currentDirectory = resolve(process.cwd());

  while (true) {
    if (existsSync(join(currentDirectory, 'pnpm-workspace.yaml'))) {
      return join(currentDirectory, fileName);
    }

    const parentDirectory = dirname(currentDirectory);
    if (parentDirectory === currentDirectory) {
      return join(process.cwd(), fileName);
    }
    currentDirectory = parentDirectory;
  }
}

export function requireEnvironment(name: (typeof requiredVariables)[number]): string {
  const value = process.env[name];
  if (!value) throw new Error(`Thiếu biến môi trường bắt buộc: ${name}`);
  return value;
}
