const mongoose = require('mongoose');
const Check = require('../models/Check');

const HOUR = 60 * 60 * 1000;

// One aggregation for many monitors: returns { [monitorId]: { total, up, uptime, avgLatencyMs } }.
async function summarize(monitorIds, sinceMs) {
  const ids = monitorIds.map((id) => new mongoose.Types.ObjectId(String(id)));
  const rows = await Check.aggregate([
    { $match: { monitor: { $in: ids }, createdAt: { $gte: new Date(Date.now() - sinceMs) } } },
    {
      $group: {
        _id: '$monitor',
        total: { $sum: 1 },
        up: { $sum: { $cond: ['$ok', 1, 0] } },
        avgLatencyMs: { $avg: { $cond: ['$ok', '$latencyMs', null] } },
      },
    },
  ]);

  const byId = {};
  for (const r of rows) {
    byId[String(r._id)] = {
      total: r.total,
      up: r.up,
      uptime: Math.round((r.up / r.total) * 10000) / 100,
      avgLatencyMs: r.avgLatencyMs == null ? null : Math.round(r.avgLatencyMs),
    };
  }
  return byId;
}

const EMPTY = { total: 0, up: 0, uptime: null, avgLatencyMs: null };

module.exports = { summarize, EMPTY, HOUR };
