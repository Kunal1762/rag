const mongoose = require('mongoose');

const documentSchema = new mongoose.Schema({
  ownerId: { type: String, required: true, index: true },
  title: { type: String, required: true },
  text: { type: String, required: true },
  chunkSettings: {
    strategy: { type: String, default: 'recursive' },
    chunkSize: Number,
    chunkOverlap: Number,
  },
  chunkCount: { type: Number, default: 0 },
  source: {
    filename: String,
    mimeType: String,
    sizeBytes: Number,
    pages: Number,
  },
  expiresAt: { type: Date, default: null }, // null = never expires (sample documents)
}, { timestamps: true });

documentSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 }); // MongoDB deletes the document after this date
module.exports = mongoose.model('Document', documentSchema);