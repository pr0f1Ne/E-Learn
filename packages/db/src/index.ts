import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from './generated/client/client.js';

export function createPrismaClient(databaseUrl: string): PrismaClient {
  const requiresSsl =
    databaseUrl.includes('rds.amazonaws.com') ||
    databaseUrl.includes('sslmode=require') ||
    databaseUrl.includes('neon.tech') ||
    databaseUrl.includes('supabase.co') ||
    databaseUrl.includes('supabase.com');

  return new PrismaClient({
    adapter: new PrismaPg({
      connectionString: databaseUrl,
      ...(requiresSsl ? { ssl: { rejectUnauthorized: false } } : {}),
    }),
  });
}

export * from './generated/client/client.js';
