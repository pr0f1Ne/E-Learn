import { describe, expect, it } from 'vitest';
import { validateMedia } from './media-validation.js';

const content = Buffer.from('%PDF-1.7\nexample');
const expected = {
  kind: 'PDF' as const,
  mimeType: 'application/pdf',
  sizeBytes: content.length,
  maxBytes: 100,
};
async function* chunks() {
  yield content.subarray(0, 3);
  yield content.subarray(3);
}
const scanner = (result: 'clean' | 'infected' | 'unavailable') => ({
  write: async () => {},
  finish: async () => result,
});

describe('media validation', () => {
  it('accepts verified size, signature and a clean scan and returns SHA-256', async () => {
    await expect(validateMedia(chunks(), expected, scanner('clean'))).resolves.toEqual({
      checksum: '4c05a9d358d6ae170333b35b69ddf857bde90fe521d98136c23d8cda233fcedd',
    });
  });
  it('rejects absent scanning, infection and wrong type', async () => {
    await expect(validateMedia(chunks(), expected, scanner('unavailable'))).rejects.toThrow();
    await expect(validateMedia(chunks(), expected, scanner('infected'))).rejects.toThrow();
    await expect(
      validateMedia(
        chunks(),
        { ...expected, kind: 'VIDEO', mimeType: 'video/mp4' },
        scanner('clean'),
      ),
    ).rejects.toThrow();
    await expect(
      validateMedia(chunks(), { ...expected, sizeBytes: 2 }, scanner('clean')),
    ).rejects.toThrow();
  });
});
