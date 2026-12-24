import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from './generated/client/client.js';

export function createPrismaClient(databaseUrl: string): PrismaClient {
  const requiresSsl =
    databaseUrl.includes('rds.amazonaws.com') ||
    databaseUrl.includes('sslmode=require') ||
    databaseUrl.includes('neon.tech') ||
    databaseUrl.includes('supabase.co') ||
    databaseUrl.includes('supabase.com');

  if (!requiresSsl) {
    return new PrismaClient({ adapter: new PrismaPg({ connectionString: databaseUrl }) });
  }

  // pg-connection-string v2.8+ coi sslmode=require như verify-full và ghi đè ssl.rejectUnauthorized
  const normalizedUrl = new URL(databaseUrl);
  normalizedUrl.searchParams.delete('sslmode');
  const isSessionPooler = databaseUrl.includes('pooler.supabase.com');
  const poolMax = Number(process.env.DB_POOL_MAX ?? (isSessionPooler ? 6 : 10));
  return new PrismaClient({
    adapter: new PrismaPg({
      connectionString: normalizedUrl.toString(),
      ssl: { rejectUnauthorized: false },
      max: Number.isFinite(poolMax) && poolMax > 0 ? poolMax : 6,
      connectionTimeoutMillis: 15_000,
      idleTimeoutMillis: 30_000,
    }),
  });
}

export * from './generated/client/client.js';
