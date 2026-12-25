import { describe, expect, it } from 'vitest';
import {
  chunkPdfPages,
  isBoilerplatePdfPage,
  selectRepresentativePdfPages,
} from './pdf-rag-indexer.js';

describe('PDF RAG Indexer — chunkPdfPages & smart chapter sampling', () => {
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

  it('bỏ qua bìa, mục lục, CV, references và lấy mẫu trải đều xuyên suốt tài liệu dài 180 trang', () => {
    const pages: string[] = [];
    for (let p = 1; p <= 180; p++) {
      if (p === 1) {
        pages.push('Architectural Styles Dissertation - Roy Fielding');
      } else if (p === 6) {
        pages.push(
          'Table of Contents Chapter 1 .... 1 Chapter 2 .... 20 Chapter 5 REST .... 76 Chapter 6 .... 120',
        );
      } else if (p === 11) {
        pages.push(
          'CURRICULUM VITAE Roy Thomas Fielding Education University of California Irvine ' +
            'experience '.repeat(30),
        );
      } else if (p >= 160) {
        pages.push(
          'References [1] Berners-Lee (1996) [2] Fielding (2000) [3] RFC 2616 (1999) ' +
            '[4] HTTP (1997) [5] URI (1998) [6] HTML (1995) [7] MIME (1996) [8] TCP (1981) ' +
            '[9] DNS (1987) [10] TLS (1999) [11] REST (2000) [12] Web (1994) ' +
            'reference entry '.repeat(15),
        );
      } else if (p === 76) {
        pages.push(
          'CHAPTER 5 Representational State Transfer (REST) defines architectural constraints including Client-Server, Statelessness, Cacheability, Uniform Interface and Layered System. ' +
            'REST architecture constraints detail '.repeat(20),
        );
      } else {
        pages.push(
          `Content page ${p} discussing web architecture, network-based software styles, stateless protocol design and distributed hypermedia performance. `.repeat(
            4,
          ),
        );
      }
    }

    expect(isBoilerplatePdfPage(pages[5]!, 5, 180)).toBe(true);
    expect(isBoilerplatePdfPage(pages[10]!, 10, 180)).toBe(true);
    expect(isBoilerplatePdfPage(pages[75]!, 75, 180)).toBe(false);

    const selected = selectRepresentativePdfPages(pages, 24);
    expect(selected.length).toBe(24);
    const pageNums = selected.map((s) => s.pageNumber);
    // Không chứa trang bìa (1), mục lục (6), CV (11), hay references cuối sách (>=160)
    expect(pageNums).not.toContain(1);
    expect(pageNums).not.toContain(6);
    expect(pageNums).not.toContain(11);
    expect(pageNums.every((n) => n < 160)).toBe(true);
    // Phủ đều từ đầu phần nội dung cho tới giữa (bao gồm Chapter 5 trang 76) và cuối chương nội dung
    expect(pageNums).toContain(76);
    expect(Math.max(...pageNums)).toBeGreaterThan(140);
  });
});
