const Monitor = require('../models/Monitor');
const Check = require('../models/Check');
const Incident = require('../models/Incident');
const AppError = require('../utils/AppError');
const { summarize, EMPTY, HOUR } = require('../services/statsService');

const RECENT_CHECKS_LIMIT = 500;
const DASHBOARD_CHECKS = 30; // how many results the dashboard shows as small bars per monitor

// Every query is scoped to the logged in user, so one user can never read or change another user's monitor.
async function findOwned(id, userId) {
  const monitor = await Monitor.findOne({ _id: id, user: userId });
  if (!monitor) throw new AppError(404, 'Monitor not found');
  return monitor;
}

const list = async (req, res) => {
  const monitors = await Monitor.find({ user: req.userId }).sort({ createdAt: -1 }).lean();
  const stats = await summarize(monitors.map((m) => m._id), 24 * HOUR);

  // Last few results per monitor, oldest first, for the dashboard bars. One small query per monitor keeps it simple.
  const recent = await Promise.all(
    monitors.map((m) =>
      Check.find({ monitor: m._id }).sort({ createdAt: -1 }).limit(DASHBOARD_CHECKS).select('ok createdAt').lean()
    )
  );

  const data = monitors.map((m, i) => ({
    ...m,
    stats24h: stats[String(m._id)] || EMPTY,
    recentChecks: recent[i].reverse(),
  }));
  res.json({ success: true, data });
};

const create = async (req, res) => {
  const monitor = await Monitor.create({ ...req.body, user: req.userId, nextCheckAt: new Date() });
  res.status(201).json({ success: true, data: monitor });
};

const getOne = async (req, res) => {
  const monitor = await findOwned(req.params.id, req.userId);
  const [day, week, recent] = await Promise.all([
    summarize([monitor._id], 24 * HOUR),
    summarize([monitor._id], 7 * 24 * HOUR),
    Check.find({ monitor: monitor._id })
      .sort({ createdAt: -1 })
      .limit(RECENT_CHECKS_LIMIT)
      .select('ok statusCode latencyMs error createdAt')
      .lean(),
  ]);
  const id = String(monitor._id);
  res.json({
    success: true,
    data: {
      monitor,
      stats24h: day[id] || EMPTY,
      stats7d: week[id] || EMPTY,
      recentChecks: recent.reverse(),
    },
  });
};

const update = async (req, res) => {
  const monitor = await findOwned(req.params.id, req.userId);
  const urlChanged = req.body.url && req.body.url !== monitor.url;
  const resumed = req.body.active === true && !monitor.active;

  Object.assign(monitor, req.body);
  if (urlChanged) {
    // A new URL is a new target, so old up/down state no longer applies.
    monitor.status = 'pending';
    monitor.consecutiveFailures = 0;

    // Close any open outage for the old URL. Otherwise it stays "Ongoing" forever,
    // because a pending monitor that succeeds does not count as a recovery.
    const open = await Incident.findOne({ monitor: monitor._id, endedAt: null });
    if (open) {
      open.endedAt = new Date();
      open.durationMs = open.endedAt - open.startedAt;
      await open.save();
    }
  }
  if (urlChanged || resumed) monitor.nextCheckAt = new Date();

  await monitor.save();
  res.json({ success: true, data: monitor });
};

const remove = async (req, res) => {
  const monitor = await findOwned(req.params.id, req.userId);
  await Promise.all([
    monitor.deleteOne(),
    Check.deleteMany({ monitor: monitor._id }),
    Incident.deleteMany({ monitor: monitor._id }),
  ]);
  res.json({ success: true, data: { id: monitor.id } });
};

const incidents = async (req, res) => {
  const monitor = await findOwned(req.params.id, req.userId);
  const data = await Incident.find({ monitor: monitor._id }).sort({ startedAt: -1 }).limit(50).lean();
  res.json({ success: true, data });
};

module.exports = { list, create, getOne, update, remove, incidents };
