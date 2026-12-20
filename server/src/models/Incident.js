const mongoose = require('mongoose');

const incidentSchema = new mongoose.Schema({
  monitor: { type: mongoose.Schema.Types.ObjectId, ref: 'Monitor', required: true, index: true },
  startedAt: { type: Date, required: true },
  endedAt: Date,
  durationMs: Number,
  cause: String,
});

module.exports = mongoose.model('Incident', incidentSchema);
