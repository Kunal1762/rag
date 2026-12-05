const { HttpError } = require('./httpError');
const { MAX_EXTRACTED_CHARS } = require('../config/limits');

const PAGE_NUMBER = /^(page\s*)?\d{1,4}(\s*(of|\/)\s*\d{1,4})?$|^[-–—]\s*\d{1,4}\s*[-–—]$/i;
const normaliseKey = line =>
  line.toLowerCase().replace(/\bpage\s+\d+\b/g, 'page #');

// indexes of the first two and last two non-empty lines of a page: where headers, footers and page numbers live
function edgeIndexes(lines) {
  const filled = lines.map((l, i) => (l ? i : -1)).filter(i => i !== -1);
  return new Set([...filled.slice(0, 2), ...filled.slice(-2)]);
}

function stripEdges(lines, shouldRemove) {
  const edges = edgeIndexes(lines);
  return lines.filter((line, i) => !(edges.has(i) && shouldRemove(line)));
}

function joinSoftWraps(lines) {
  const out = [];
  for (const line of lines) {
    const prev = out[out.length - 1];
    if (prev !== undefined && prev !== '' && line !== '') {
      if (/[a-z]-$/.test(prev) && /^[a-z]/.test(line)) {
        out[out.length - 1] = prev.slice(0, -1) + line; // "exam-" + "ple" -> "example"
        continue;
      }
      if (!/[.!?:;]$/.test(prev) && /^[a-z]/.test(line)) {
        out[out.length - 1] = `${prev} ${line}`; // a sentence wrapped onto the next line
        continue;
      }
    }
    out.push(line);
  }
  return out.join('\n');
}

function cleanPages(rawPages) {
  let pages = rawPages.map(p =>
    p.replace(/\r\n?/g, '\n').split('\n').map(l => l.replace(/[ \t\u00a0]+/g, ' ').trim())
  );

  // page numbers, only ever at the edges of a page, so numbers inside the text survive
  pages = pages.map(lines => stripEdges(lines, line => PAGE_NUMBER.test(line)));

  // headers and footers that repeat on most pages (needs 3+ pages to be sure)
  if (pages.length >= 3) {
    const counts = new Map();
    for (const lines of pages) {
      const keys = new Set([...edgeIndexes(lines)].map(i => normaliseKey(lines[i])));
      for (const key of keys) counts.set(key, (counts.get(key) || 0) + 1);
    }
    const threshold = Math.max(3, Math.ceil(pages.length * 0.6));
    const repeated = new Set([...counts].filter(([, n]) => n >= threshold).map(([key]) => key));
    pages = pages.map(lines => stripEdges(lines, line => repeated.has(normaliseKey(line))));
  }

  return pages.map(lines => joinSoftWraps(lines).replace(/\n{3,}/g, '\n\n').trim());
}

// one text for the whole document, plus where each page starts in it
function buildDocument(pages) {
  const pageStarts = [];
  let text = '';
  pages.forEach((page, i) => {
    if (i > 0) text += '\n\n';
    pageStarts.push(text.length);
    text += page;
  });
  return { text, pageStarts };
}

const pageAt = (pageStarts, offset) => {
  let page = 1;
  pageStarts.forEach((start, i) => { if (start <= offset) page = i + 1; });
  return page;
};

// chunks come back in order and overlap, so each search starts just after the previous chunk's start
function mapChunksToPages(text, chunks, pageStarts) {
  let cursor = 0;
  let lastPage = 1;
  return chunks.map(chunk => {
    let start = text.indexOf(chunk, cursor);
    if (start === -1) start = text.indexOf(chunk);
    if (start === -1) return { pageStart: lastPage, pageEnd: lastPage }; // the splitter altered this chunk; keep the previous page
    cursor = start + 1;
    const pageStart = pageAt(pageStarts, start);
    const pageEnd = pageAt(pageStarts, start + chunk.length - 1);
    lastPage = pageEnd;
    return { pageStart, pageEnd };
  });
}

function assertUsableText(text, pageCount) {
  const chars = text.replace(/\s/g, '').length;
  if (chars < 50 || chars / pageCount < 25) {
    throw new HttpError(422, 'No readable text found in this PDF. Scanned PDFs (images of text) are not supported.');
  }
  if (text.length > MAX_EXTRACTED_CHARS) {
    throw new HttpError(
      422,
      `This PDF has about ${text.length.toLocaleString('en-US')} characters of text; the demo limit is ${MAX_EXTRACTED_CHARS.toLocaleString('en-US')}.`
    );
  }
}

module.exports = { cleanPages, buildDocument, mapChunksToPages, assertUsableText };