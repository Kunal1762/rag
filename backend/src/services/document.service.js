const mongoose = require('mongoose');
const { chunkText } = require('./chunking.service');
const { embedText } = require('./embedding.service');
const { unlimited } = require('./quota.service');
const { extractPdfPages } = require('./extraction.service');
const { cleanPages, buildDocument, assertUsableText, mapChunksToPages } = require('../utils/pdfText');
const Chunk = require('../models/chunk.model');
const Document = require('../models/document.model');
const { HttpError } = require('../utils/httpError');
const { SAMPLE_OWNER, MAX_DOCS_PER_SESSION, SESSION_TTL_HOURS } = require('../config/limits');

async function assertCanAddDocument(ownerId) {
  if (ownerId === SAMPLE_OWNER) return;
  const owned = await Document.countDocuments({ ownerId });
  if (owned >= MAX_DOCS_PER_SESSION) {
    throw new HttpError(403, `Demo limit reached: ${MAX_DOCS_PER_SESSION} documents per session. Delete one to add another.`);
  }
}

async function ingestDocument(
  ownerId,
  title,
  text,
  { chunkSize = 1000, chunkOverlap = 100, quota = unlimited, pageStarts, source } = {}
) {
  const isSample = ownerId === SAMPLE_OWNER;

  await assertCanAddDocument(ownerId); // fail fast, before spending any embedding calls

  const pieces = await chunkText(text, chunkSize, chunkOverlap);
  if (pieces.length === 0) throw new HttpError(400, 'Document has no content to index');

  await quota.reserve(pieces.length); // one unit per chunk, charged before any API call

  const pages = pageStarts ? mapChunksToPages(text, pieces, pageStarts) : null;

  // embed everything BEFORE touching the database: if an API call fails, nothing was written
  const vectors = [];
  for (const piece of pieces) vectors.push(await embedText(piece));

  const expiresAt = isSample ? null : new Date(Date.now() + SESSION_TTL_HOURS * 60 * 60 * 1000);

  const doc = await Document.create({
    ownerId,
    title,
    text,
    source,
    expiresAt,
    chunkSettings: { strategy: 'recursive', chunkSize, chunkOverlap },
    chunkCount: pieces.length,
  });

  try {
    await Chunk.insertMany(
      pieces.map((piece, i) => ({
        ownerId,
        documentId: doc._id,
        documentTitle: title,
        chunkIndex: i,
        text: piece,
        vector: vectors[i],
        expiresAt,
        ...(pages && pages[i]), // pageStart and pageEnd, only for PDFs
      }))
    );
  } catch (err) {
    // clean up in the same order as delete: chunks first, then the document
    await Chunk.deleteMany({ documentId: doc._id });
    await Document.deleteOne({ _id: doc._id });
    throw err;
  }

  return { documentId: doc._id, chunksCreated: pieces.length };
}

async function ingestPdf(ownerId, file, titleInput, { quota } = {}) {
  await assertCanAddDocument(ownerId); // cheap check before the CPU-heavy parsing

  const pages = cleanPages(await extractPdfPages(file.buffer));
  const { text, pageStarts } = buildDocument(pages);
  assertUsableText(text, pages.length);

  const title = (titleInput || file.originalname.replace(/\.pdf$/i, '')).trim().slice(0, 200) || 'Untitled PDF';

  return ingestDocument(ownerId, title, text, {
    quota,
    pageStarts,
    source: { filename: file.originalname, mimeType: 'application/pdf', sizeBytes: file.size, pages: pages.length },
  });
}

async function listDocuments(ownerId) {
  const docs = await Document.find(
    { ownerId: { $in: [ownerId, SAMPLE_OWNER] } },
    { text: 0 }
  ).sort({ createdAt: -1 }).lean();

  // never expose owner ids; mark shared samples so the UI can hide the delete button
  return docs.map(({ ownerId: owner, ...doc }) => ({ ...doc, sample: owner === SAMPLE_OWNER }));
}

async function deleteDocument(ownerId, id) {
  if (!mongoose.isValidObjectId(id)) return null;
  const doc = await Document.findOne({ _id: id, ownerId }); // someone else's or a sample document looks "not found"
  if (!doc) return null;

  const { deletedCount } = await Chunk.deleteMany({ documentId: doc._id }); // chunks first
  await Document.deleteOne({ _id: doc._id });

  return { deleted: doc.title, chunksDeleted: deletedCount };
}

module.exports = { ingestDocument, ingestPdf, listDocuments, deleteDocument };