const { HttpError } = require('../utils/httpError');
const { MAX_PDF_PAGES } = require('../config/limits');

// unpdf is ESM-only: load it lazily with a dynamic import so this file stays CommonJS
let unpdfPromise;
const loadUnpdf = () => (unpdfPromise ||= import('unpdf'));

const looksLikePdf = buffer => buffer.subarray(0, 1024).toString('latin1').includes('%PDF-');

async function extractPdfPages(buffer) {
  if (!looksLikePdf(buffer)) throw new HttpError(400, 'That file is not a valid PDF.');

  const { getDocumentProxy, extractText } = await loadUnpdf();

  let pdf;
  try {
    pdf = await getDocumentProxy(new Uint8Array(buffer)); // PDF.js wants a Uint8Array, not a Buffer
  } catch {
    throw new HttpError(422, 'Could not read this PDF. It may be encrypted or damaged.');
  }

  if (pdf.numPages > MAX_PDF_PAGES) {
    throw new HttpError(422, `This PDF has ${pdf.numPages} pages; the demo limit is ${MAX_PDF_PAGES}.`);
  }

  const { text } = await extractText(pdf, { mergePages: false });
  return text; // one string per page
}

module.exports = { extractPdfPages };