import { HeadBucketCommand, S3Client } from '@aws-sdk/client-s3';
import { Injectable } from '@nestjs/common';
import { Client } from 'pg';
import { createClient } from 'redis';
import { requireEnvironment } from '../config/environment.js';

type DependencyState = 'up' | 'down';

@Injectable()
export class HealthService {
  async checkDependencies(): Promise<Record<string, DependencyState>> {
    const [postgres, redis, storage] = await Promise.all([
      this.checkPostgres(),
      this.checkRedis(),
      this.checkStorage(),
    ]);
    return { postgres, redis, storage };
  }

  private async checkPostgres(): Promise<DependencyState> {
    const databaseUrl = requireEnvironment('DATABASE_URL');
    const requiresSsl =
      databaseUrl.includes('rds.amazonaws.com') ||
      databaseUrl.includes('sslmode=require') ||
      databaseUrl.includes('neon.tech') ||
      databaseUrl.includes('supabase.co') ||
      databaseUrl.includes('supabase.com');
    let connectionString = databaseUrl;
    if (requiresSsl) {
      const parsed = new URL(databaseUrl);
      parsed.searchParams.delete('sslmode');
      connectionString = parsed.toString();
    }
    const client = new Client({
      connectionString,
      ...(requiresSsl ? { ssl: { rejectUnauthorized: false } } : {}),
      connectionTimeoutMillis: 4_000,
      query_timeout: 4_000,
    });
    try {
      await client.connect();
      await client.query('SELECT 1');
      return 'up';
    } catch {
      return 'down';
    } finally {
      await client.end().catch(() => undefined);
    }
  }

  private async checkRedis(): Promise<DependencyState> {
    const client = createClient({
      url: requireEnvironment('REDIS_URL'),
      socket: { connectTimeout: 1_500, reconnectStrategy: false },
    });
    client.on('error', () => undefined);
    try {
      await client.connect();
      return (await client.ping()) === 'PONG' ? 'up' : 'down';
    } catch {
      return 'down';
    } finally {
      if (client.isOpen) await client.quit().catch(() => undefined);
    }
  }

  private async checkStorage(): Promise<DependencyState> {
    const endpoint = process.env.S3_ENDPOINT?.trim();
    const client = new S3Client({
      ...(endpoint ? { endpoint } : {}),
      region: requireEnvironment('S3_REGION'),
      forcePathStyle: process.env.S3_FORCE_PATH_STYLE === 'true',
      credentials: {
        accessKeyId: requireEnvironment('S3_ACCESS_KEY'),
        secretAccessKey: requireEnvironment('S3_SECRET_KEY'),
      },
    });
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 4_000);
    try {
      await client.send(new HeadBucketCommand({ Bucket: requireEnvironment('S3_BUCKET') }), {
        abortSignal: controller.signal,
      });
      return 'up';
    } catch {
      return 'down';
    } finally {
      clearTimeout(timeout);
      client.destroy();
    }
  }
}
