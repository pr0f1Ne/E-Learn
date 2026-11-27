import { HttpException, HttpStatus, Inject, Injectable, Optional } from '@nestjs/common';
import { RedisService } from '../common/redis.service.js';

interface AttemptWindow {
  count: number;
  resetAt: number;
}

const MAX_FAILED_ATTEMPTS = 5;
const WINDOW_DURATION_MS = 15 * 60_000;
const REDIS_PREFIX = 'learnflow:rl:login:';

@Injectable()
export class LoginRateLimiter {
  private readonly windows = new Map<string, AttemptWindow>();

  constructor(@Optional() @Inject(RedisService) private readonly redis?: RedisService) {}

  assertAllowed(key: string): void {
    const now = Date.now();
    const window = this.windows.get(key);
    if (!window || window.resetAt <= now) return;
    if (window.count >= MAX_FAILED_ATTEMPTS) {
      throw new HttpException('Quá nhiều lần đăng nhập thất bại.', HttpStatus.TOO_MANY_REQUESTS);
    }
  }

  async assertAllowedDistributed(key: string): Promise<void> {
    if (this.redis?.isReady()) {
      const count = await this.redis.getWindowCount(`${REDIS_PREFIX}${key}`);
      if (count !== null) {
        if (count >= MAX_FAILED_ATTEMPTS) {
          throw new HttpException(
            'Quá nhiều lần đăng nhập thất bại.',
            HttpStatus.TOO_MANY_REQUESTS,
          );
        }
        return;
      }
    }
    this.assertAllowed(key);
  }

  recordFailure(key: string): void {
    const now = Date.now();
    const window = this.windows.get(key);
    if (!window || window.resetAt <= now) {
      this.windows.set(key, { count: 1, resetAt: now + WINDOW_DURATION_MS });
      return;
    }
    window.count += 1;
  }

  async recordFailureDistributed(key: string): Promise<void> {
    this.recordFailure(key);
    if (this.redis?.isReady()) {
      await this.redis.incrementWindow(`${REDIS_PREFIX}${key}`, WINDOW_DURATION_MS);
    }
  }

  clear(key: string): void {
    this.windows.delete(key);
  }

  async clearDistributed(key: string): Promise<void> {
    this.clear(key);
    if (this.redis?.isReady()) {
      await this.redis.deleteKey(`${REDIS_PREFIX}${key}`);
    }
  }
}
