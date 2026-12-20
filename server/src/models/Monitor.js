const mongoose = require('mongoose');

const monitorSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    name: { type: String, required: true, trim: true },
    url: { type: String, required: true, trim: true },
    intervalSec: { type: Number, required: true, default: 60 },
    timeoutMs: { type: Number, required: true, default: 10000 },
    expectedStatus: { type: Number, required: true, default: 200 },
    webhookUrl: { type: String, trim: true },
    active: { type: Boolean, default: true },

    // Fields below are owned by the checker worker.
    status: { type: String, enum: ['pending', 'up', 'down'], default: 'pending' },
    consecutiveFailures: { type: Number, default: 0 },
    lastCheckedAt: Date,
    lastLatencyMs: Number,
    nextCheckAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

// The worker's main query: active monitors that are due.
monitorSchema.index({ active: 1, nextCheckAt: 1 });

module.exports = mongoose.model('Monitor', monitorSchema);
