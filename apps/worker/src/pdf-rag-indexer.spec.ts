import { describe, expect, it } from 'vitest';
import { chunkPdfPages } from './pdf-rag-indexer.js';

describe('PDF RAG Indexer — chunkPdfPages', () => {
  it('tách văn bản theo từng trang và chia chunk có overlap chính xác', () => {
    const longPage = 'RESTful API '.repeat(120);
    const chunks = chunkPdfPages(['Trang 1 ngắn gọn về HTTP.', '', longPage], 400, 80);

    expect(chunks.length).toBeGreaterThan(2);
    expect(chunks[0]).toEqual({
      pageNumber: 1,
      chunkIndex: 0,
      content: 'Trang 1 ngắn gọn về HTTP.',
    });
    expect(chunks.some((c) => c.pageNumber === 3 && c.chunkIndex === 0)).toBe(true);
    expect(chunks.some((c) => c.pageNumber === 3 && c.chunkIndex >= 1)).toBe(true);
  });
});
