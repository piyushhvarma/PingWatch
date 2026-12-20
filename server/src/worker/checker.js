const Monitor = require('../models/Monitor');
const Check = require('../models/Check');
const Incident = require('../models/Incident');
const { ping } = require('../services/pinger');
const { nextState } = require('../services/statusMachine');
const { sendAlert, formatDuration } = require('../services/alertService');

const TICK_MS = Number(process.env.CHECK_TICK_MS) || 10000;
const BATCH_SIZE = 20;

// Atomically claims one due monitor by pushing its nextCheckAt forward in the same write.
// Two overlapping ticks (or two worker processes) can therefore never check the same monitor twice.
function claimDueMonitor() {
  return Monitor.findOneAndUpdate(
    { active: true, nextCheckAt: { $lte: new Date() } },
    [{ $set: { nextCheckAt: { $add: ['$$NOW', { $multiply: ['$intervalSec', 1000] }] } } }],
    { new: true, sort: { nextCheckAt: 1 } }
  );
}

async function checkMonitor(monitor) {
  const result = await ping(monitor);
  await Check.create({ monitor: monitor._id, ...result });

  const next = nextState(monitor, result.ok);
  // Only touch worker owned fields, so an edit the user saves during a check is not overwritten.
  await Monitor.updateOne(
    { _id: monitor._id },
    {
      $set: {
        status: next.status,
        consecutiveFailures: next.consecutiveFailures,
        lastCheckedAt: new Date(),
        lastLatencyMs: result.latencyMs,
      },
    }
  );

  if (next.event === 'down') {
    // The outage began at the first of the failures in a row, not at this one (the third).
    // Each failure is saved as a check, so the oldest of the last N checks is that first failure.
    const failures = await Check.find({ monitor: monitor._id })
      .sort({ createdAt: -1 })
      .limit(next.consecutiveFailures)
      .select('createdAt');
    const startedAt = failures.at(-1)?.createdAt ?? new Date();
    await Incident.create({ monitor: monitor._id, startedAt, cause: result.error });
    await sendAlert(monitor.webhookUrl, `🔴 ${monitor.name} is DOWN (${monitor.url}). Reason: ${result.error}`);
  } else if (next.event === 'up') {
    const open = await Incident.findOne({ monitor: monitor._id, endedAt: null }).sort({ startedAt: -1 });
    let downFor = '';
    if (open) {
      open.endedAt = new Date();
      open.durationMs = open.endedAt - open.startedAt;
      await open.save();
      downFor = ` after ${formatDuration(open.durationMs)}`;
    }
    await sendAlert(monitor.webhookUrl, `🟢 ${monitor.name} is back UP${downFor} (${monitor.url}).`);
  }
}

let running = false;

async function tick() {
  if (running) return; // previous tick still busy; claiming already prevents duplicates, this just avoids piling up
  running = true;
  try {
    let batch;
    do {
      batch = [];
      for (let i = 0; i < BATCH_SIZE; i++) {
        const m = await claimDueMonitor();
        if (!m) break;
        batch.push(m);
      }
      const results = await Promise.allSettled(batch.map(checkMonitor));
      results
        .filter((r) => r.status === 'rejected')
        .forEach((r) => console.error('[worker] check failed:', r.reason));
    } while (batch.length === BATCH_SIZE);
  } catch (err) {
    console.error('[worker] tick error:', err.message);
  } finally {
    running = false;
  }
}

function startWorker() {
  console.log(`[worker] started, ticking every ${TICK_MS / 1000}s`);
  tick();
  return setInterval(tick, TICK_MS);
}

module.exports = { startWorker, tick, checkMonitor };
