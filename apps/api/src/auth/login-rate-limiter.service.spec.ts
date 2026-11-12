import { HttpException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { LoginRateLimiter } from './login-rate-limiter.service.js';

describe('LoginRateLimiter', () => {
  it('blocks a key after five failures and clears it after success', () => {
    const limiter = new LoginRateLimiter();
    for (let attempt = 0; attempt < 5; attempt += 1) limiter.recordFailure('client:user');

    expect(() => limiter.assertAllowed('client:user')).toThrow(HttpException);
    limiter.clear('client:user');
    expect(() => limiter.assertAllowed('client:user')).not.toThrow();
  });
});
