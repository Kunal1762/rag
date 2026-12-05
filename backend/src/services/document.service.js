const mongoose = require('mongoose');
const { chunkText } = require('./chunking.service');
const { embedText } = require('./embedding.service');
const Chunk = require('../models/chunk.model');
const Document = require('../models/document.model');
const { HttpError } = require('../utils/httpError');
const { unlimited } = require('./quota.service');
const { SAMPLE_OWNER, MAX_DOCS_PER_SESSION, SESSION_TTL_HOURS } = require('../config/limits');

async function ingestDocument(ownerId, title, text, { chunkSize = 1000, chunkOverlap = 100 ,quota = unlimited} = {}) {
  const isSample = ownerId === SAMPLE_OWNER;

  // fail fast, before spending any embedding calls
  if (!isSample) {
    const owned = await Document.countDocuments({ ownerId });
    if (owned >= MAX_DOCS_PER_SESSION) {
      throw new HttpError(403, `Demo limit reached: ${MAX_DOCS_PER_SESSION} documents per session. Delete one to add another.`);
    }
  }

  const pieces = await chunkText(text, chunkSize, chunkOverlap);
  if (pieces.length === 0) throw new HttpError(400, 'Document has no content to index');

  await quota.reserve(pieces.length);

  // embed everything BEFORE touching the database: if an API call fails, nothing was written
  const vectors = [];
  for (const piece of pieces) vectors.push(await embedText(piece));

  const expiresAt = isSample ? null : new Date(Date.now() + SESSION_TTL_HOURS * 60 * 60 * 1000);

  const doc = await Document.create({
    ownerId,
    title,
    text,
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

module.exports = { ingestDocument, listDocuments, deleteDocument };