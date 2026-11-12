import { describe, expect, it } from 'vitest';
import { serviceStatusSchema } from './index.js';

describe('serviceStatusSchema', () => {
  it('accepts a valid health response', () => {
    expect(
      serviceStatusSchema.safeParse({
        status: 'ok',
        service: 'api',
        timestamp: new Date().toISOString(),
      }).success,
    ).toBe(true);
  });
});
