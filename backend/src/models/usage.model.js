const mongoose = require('mongoose');

const usageSchema = new mongoose.Schema({
  key: { type: String, required: true, unique: true }, // e.g. "ip:1.2.3.4:2026-11-20" or "global:2026-11-20"
  count: { type: Number, default: 0 },
  expiresAt: { type: Date, required: true },
});

usageSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 }); // old counters clean themselves up

module.exports = mongoose.model('Usage', usageSchema);