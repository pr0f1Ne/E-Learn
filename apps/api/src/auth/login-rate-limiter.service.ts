import { HttpException, HttpStatus, Injectable } from '@nestjs/common';

interface AttemptWindow {
  count: number;
  resetAt: number;
}

@Injectable()
export class LoginRateLimiter {
  private readonly windows = new Map<string, AttemptWindow>();

  assertAllowed(key: string): void {
    const now = Date.now();
    const window = this.windows.get(key);
    if (!window || window.resetAt <= now) return;
    if (window.count >= 5) {
      throw new HttpException('Quá nhiều lần đăng nhập thất bại.', HttpStatus.TOO_MANY_REQUESTS);
    }
  }

  recordFailure(key: string): void {
    const now = Date.now();
    const window = this.windows.get(key);
    if (!window || window.resetAt <= now) {
      this.windows.set(key, { count: 1, resetAt: now + 15 * 60_000 });
      return;
    }
    window.count += 1;
  }

  clear(key: string): void {
    this.windows.delete(key);
  }
}
