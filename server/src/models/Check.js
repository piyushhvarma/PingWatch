const mongoose = require('mongoose');

const CHECK_RETENTION_SEC = 7 * 24 * 60 * 60;

const checkSchema = new mongoose.Schema({
  monitor: { type: mongoose.Schema.Types.ObjectId, ref: 'Monitor', required: true },
  ok: { type: Boolean, required: true },
  statusCode: Number,
  latencyMs: Number,
  error: String,
  // TTL index: MongoDB deletes checks older than 7 days so history never grows without limit.
  createdAt: { type: Date, default: Date.now, expires: CHECK_RETENTION_SEC },
});

checkSchema.index({ monitor: 1, createdAt: -1 });

module.exports = mongoose.model('Check', checkSchema);
