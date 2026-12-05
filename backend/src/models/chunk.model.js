const mongoose = require('mongoose');

const chunkSchema = new mongoose.Schema({
  documentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Document', required: true },
  documentTitle: { type: String },
  chunkIndex: { type: Number, required: true },
  text: { type: String, required: true },
  vector: { type: [Number], required: true },
  ownerId: { type: String, required: true, index: true },
  pageStart: Number,
  pageEnd: Number,
  expiresAt: { type: Date, default: null },
}, { timestamps: true });

chunkSchema.index({ documentId: 1, chunkIndex: 1 }, { unique: true });
chunkSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

module.exports = mongoose.model('Chunk', chunkSchema);