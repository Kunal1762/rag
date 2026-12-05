const { cleanPages, buildDocument, mapChunksToPages, assertUsableText } = require('../../src/utils/pdfText');

describe('cleanPages', () => {
  test('removes page numbers at the edges of a page but keeps numbers inside the text', () => {
    const [page] = cleanPages(['Intro line one\nIntro line two\n42\nBody line four\nBody line five\n7']);
    expect(page).toContain('42');
    expect(page.endsWith('7')).toBe(false);
  });

  test('removes a header and footer that repeat on most pages, even when the page number changes', () => {
    const pages = [1, 2, 3, 4].map(n =>
      ['Acme Annual Report', `Alpha unique ${n}`, `Beta unique ${n}`, `Gamma unique ${n}`, `Delta unique ${n}`, `Confidential - Page ${n}`].join('\n')
    );
    const cleaned = cleanPages(pages);
    cleaned.forEach((page, i) => {
      expect(page).not.toContain('Acme Annual Report');
      expect(page).not.toContain('Confidential');
      expect(page).toContain(`Alpha unique ${i + 1}`);
    });
  });

  test('leaves repeated headers alone when there are fewer than 3 pages', () => {
    const pages = ['Acme Report\nBody one here\nBody two here\nBody three here', 'Acme Report\nOther one here\nOther two here\nOther three here'];
    cleanPages(pages).forEach(page => expect(page).toContain('Acme Report'));
  });

  test('fixes hyphenation and joins soft-wrapped lines, but keeps real sentence breaks', () => {
    const [page] = cleanPages(['This is an exam-\nple of text.\nThe quick brown fox\njumps over the lazy dog.\nNew sentence starts here.']);
    expect(page).toBe('This is an example of text.\nThe quick brown fox jumps over the lazy dog.\nNew sentence starts here.');
  });
});

describe('page mapping', () => {
  const pages = ['Page one text. '.repeat(3).trim(), 'Page two text. '.repeat(3).trim()];
  const { text, pageStarts } = buildDocument(pages);

  test('records where each page starts', () => {
    expect(pageStarts).toEqual([0, pages[0].length + 2]);
  });

  test('maps chunks to the pages they start and end on', () => {
    const chunks = [
      text.slice(0, 20),
      text.slice(pageStarts[1] - 10, pageStarts[1] + 10), // straddles the page break
      text.slice(pageStarts[1] + 2, pageStarts[1] + 20),
    ];
    expect(mapChunksToPages(text, chunks, pageStarts)).toEqual([
      { pageStart: 1, pageEnd: 1 },
      { pageStart: 1, pageEnd: 2 },
      { pageStart: 2, pageEnd: 2 },
    ]);
  });

  test('falls back to the previous page for a chunk it cannot find', () => {
    const result = mapChunksToPages(text, [text.slice(pageStarts[1] + 2, pageStarts[1] + 20), 'not in the text'], pageStarts);
    expect(result[1]).toEqual({ pageStart: 2, pageEnd: 2 });
  });
});

describe('assertUsableText', () => {
  const status = fn => { try { fn(); } catch (e) { return e.status; } return null; };

  test('rejects scanned PDFs (no text)', () => {
    expect(status(() => assertUsableText('   \n ', 3))).toBe(422);
    expect(() => assertUsableText('', 3)).toThrow(/Scanned/);
  });

  test('rejects text over the demo limit', () => {
    expect(() => assertUsableText('a '.repeat(30001), 10)).toThrow(/limit/);
  });

  test('accepts normal text', () => {
    expect(() => assertUsableText('word '.repeat(100), 1)).not.toThrow();
  });
});
