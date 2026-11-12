import { describe, expect, it } from 'vitest';
import { hashPassword, verifyPassword } from './password.js';

describe('password hashing', () => {
  it('verifies the right password without storing it in plaintext', async () => {
    const encoded = await hashPassword('a-secure-password');

    expect(encoded).not.toContain('a-secure-password');
    await expect(verifyPassword('a-secure-password', encoded)).resolves.toBe(true);
    await expect(verifyPassword('wrong-password', encoded)).resolves.toBe(false);
  });
});
