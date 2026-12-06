require('dotenv').config();
const mongoose = require('mongoose');
const connectDB = require('../config/db');
const Chunk = require('../models/chunk.model');
const Document = require('../models/document.model');
const { ingestDocument } = require('../services/document.service');
const { SAMPLE_OWNER } = require('../config/limits');
const samples = require('./sample-docs');

(async () => {
  await connectDB();
  await Chunk.deleteMany({ ownerId: SAMPLE_OWNER });     // chunks first, as everywhere
  await Document.deleteMany({ ownerId: SAMPLE_OWNER });

  for (const { title, text } of samples) {
    const { chunksCreated } = await ingestDocument(SAMPLE_OWNER, title, text); // no quota: seeding is not metered
    console.log(`Seeded "${title}" (${chunksCreated} chunks)`);
  }
  await mongoose.disconnect();
})().catch(err => {
  console.error(err);
  process.exit(1);
});