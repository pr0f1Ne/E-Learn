import { createHash } from 'node:crypto';

// Scanner must inspect the same streamed bytes and fail closed if unavailable.
export interface MediaScanner {
  write(chunk: Uint8Array): Promise<void>;
  finish(): Promise<'clean' | 'infected' | 'unavailable'>;
}

export async function validateMedia(
  source: AsyncIterable<Uint8Array>,
  expected: {
    kind: 'PDF' | 'VIDEO';
    mimeType: string;
    sizeBytes: number;
    maxBytes: number;
  },
  scanner: MediaScanner,
): Promise<{ checksum: string }> {
  const expectedMime = expected.kind === 'PDF' ? 'application/pdf' : 'video/mp4';
  if (
    expected.mimeType !== expectedMime ||
    !Number.isSafeInteger(expected.sizeBytes) ||
    expected.sizeBytes <= 0 ||
    expected.sizeBytes > expected.maxBytes
  )
    throw new Error('Invalid media metadata');
  const hash = createHash('sha256');
  let size = 0;
  let header = Buffer.alloc(0);
  for await (const chunk of source) {
    size += chunk.byteLength;
    if (size > expected.sizeBytes || size > expected.maxBytes)
      throw new Error('Media size exceeds limit');
    if (header.length < 12)
      header = Buffer.concat([header, Buffer.from(chunk).subarray(0, 12 - header.length)]);
    hash.update(chunk);
    await scanner.write(chunk);
  }
  if (size !== expected.sizeBytes) throw new Error('Media size mismatch');
  const validMagic =
    expected.kind === 'PDF'
      ? header.subarray(0, 5).equals(Buffer.from('%PDF-'))
      : header.length >= 12 && header.subarray(4, 8).equals(Buffer.from('ftyp'));
  if (!validMagic) throw new Error('Media signature mismatch');
  const checksum = hash.digest('hex');
  if ((await scanner.finish()) !== 'clean') throw new Error('Media scan not clean');
  return { checksum };
}
