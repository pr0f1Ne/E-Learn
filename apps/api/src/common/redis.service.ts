import { Global, Injectable, Module, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { createClient, type RedisClientType } from 'redis';

@Injectable()
export class RedisService implements OnModuleInit, OnModuleDestroy {
  private client: RedisClientType | null = null;
  private subscriber: RedisClientType | null = null;
  private ready = false;

  async onModuleInit(): Promise<void> {
    const url = process.env.REDIS_URL;
    if (!url || process.env.NODE_ENV === 'test') {
      return;
    }

    try {
      const mainClient = createClient({
        url,
        socket: { reconnectStrategy: (retries) => Math.min(retries * 200, 3_000) },
      });
      mainClient.on('error', () => {
        this.ready = false;
      });
      mainClient.on('ready', () => {
        this.ready = true;
      });
      await mainClient.connect();
      this.client = mainClient as RedisClientType;
      this.ready = true;
    } catch {
      this.ready = false;
    }
  }

  isReady(): boolean {
    return this.ready && this.client !== null;
  }

  /**
   * Bộ đếm phân tán nguyên tử trên Redis (Distributed Sliding/Fixed Window Counter)
   */
  async incrementWindow(key: string, windowMs: number): Promise<number | null> {
    if (!this.client || !this.ready) return null;
    try {
      const count = await this.client.incr(key);
      if (count === 1) {
        await this.client.pExpire(key, windowMs);
      }
      return count;
    } catch {
      return null;
    }
  }

  async getWindowCount(key: string): Promise<number | null> {
    if (!this.client || !this.ready) return null;
    try {
      const raw = await this.client.get(key);
      return raw ? Number(raw) : 0;
    } catch {
      return null;
    }
  }

  async deleteKey(key: string): Promise<void> {
    if (!this.client || !this.ready) return;
    try {
      await this.client.del(key);
    } catch {
      // Fallback an toàn
    }
  }

  /**
   * Cache-Aside (Read-Through JSON Cache) cho các API đọc nhiều (catalog, course detail, curriculum)
   */
  async getJson<T>(key: string): Promise<T | null> {
    if (!this.client || !this.ready) return null;
    try {
      const raw = await this.client.get(key);
      if (!raw) return null;
      return JSON.parse(raw) as T;
    } catch {
      return null;
    }
  }

  async setJson(key: string, value: unknown, ttlSeconds: number): Promise<void> {
    if (!this.client || !this.ready) return;
    try {
      await this.client.set(key, JSON.stringify(value), { EX: ttlSeconds });
    } catch {
      // Bỏ qua lỗi cache để không ảnh hưởng luồng chính
    }
  }

  async deleteByPrefix(prefix: string): Promise<void> {
    if (!this.client || !this.ready) return;
    try {
      let cursor = '0';
      do {
        const res = await this.client.scan(cursor, { MATCH: `${prefix}*`, COUNT: 100 });
        cursor = res.cursor;
        if (res.keys.length > 0) {
          await this.client.del(res.keys);
        }
      } while (cursor !== '0');
    } catch {
      // Fallback an toàn
    }
  }

  async publish(channel: string, payload: string): Promise<boolean> {
    if (!this.client || !this.ready) return false;
    try {
      await this.client.publish(channel, payload);
      return true;
    } catch {
      return false;
    }
  }

  async subscribe(channel: string, listener: (message: string) => void): Promise<void> {
    const url = process.env.REDIS_URL;
    if (!url || process.env.NODE_ENV === 'test') return;
    try {
      if (!this.subscriber) {
        const sub = createClient({
          url,
          socket: { reconnectStrategy: (retries) => Math.min(retries * 200, 3_000) },
        });
        sub.on('error', () => {});
        await sub.connect();
        this.subscriber = sub as RedisClientType;
      }
      await this.subscriber.subscribe(channel, listener);
    } catch {
      // Fallback in-process Subject nếu Redis chưa sẵn sàng
    }
  }

  async onModuleDestroy(): Promise<void> {
    if (this.subscriber) {
      await this.subscriber.quit().catch(() => {});
      this.subscriber = null;
    }
    if (this.client) {
      await this.client.quit().catch(() => {});
      this.client = null;
    }
    this.ready = false;
  }
}

@Global()
@Module({
  providers: [RedisService],
  exports: [RedisService],
})
export class RedisModule {}
