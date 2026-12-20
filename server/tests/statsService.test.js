// Unit tests for statsService.summarize: aggregation over Check documents.
const test = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const Check = require('../src/models/Check');
const { summarize, HOUR } = require('../src/services/statsService');

let mongo;

const MONITOR_IDS = [
  new mongoose.Types.ObjectId('600000000000000000000001'),
  new mongoose.Types.ObjectId('600000000000000000000002')
];

function oid(id) {
  return id.toString();
}

test.before(async () => {
  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
});

test.after(async () => {
  await mongoose.disconnect();
  await mongo.stop();
});

async function addCheck(monitorId, ok, latencyMs) {
  return Check.create({
    monitor: monitorId,
    ok,
    statusCode: ok ? 200 : 500,
    latencyMs: ok ? latencyMs : undefined,
    error: ok ? undefined : 'fail',
  });
}

test('summarize returns an empty object when there are no checks for the given monitors', async () => {
  const result = await summarize(MONITOR_IDS, 24 * HOUR);
  assert.deepEqual(result, {});
});

test('summarize aggregates total, up count, uptime and average latency', async () => {
  // Monitor 1: 2 successes, 1 failure -> 66.67% uptime, avg latency 125ms
  await addCheck(MONITOR_IDS[0], true, 100);
  await addCheck(MONITOR_IDS[0], true, 150);
  await addCheck(MONITOR_IDS[0], false, undefined);
  // Monitor 2: 3 successes -> 100% uptime, avg latency (80 + 120 + 90) / 3 = 96.67ms
  await addCheck(MONITOR_IDS[1], true, 80);
  await addCheck(MONITOR_IDS[1], true, 120);
  await addCheck(MONITOR_IDS[1], true, 90);

  const result = await summarize(MONITOR_IDS, 24 * HOUR);
  assert.deepEqual(Object.keys(result).sort(), [oid(MONITOR_IDS[0]), oid(MONITOR_IDS[1])].sort());

  assert.strictEqual(result[oid(MONITOR_IDS[0])].total, 3);
  assert.strictEqual(result[oid(MONITOR_IDS[0])].up, 2);
  assert.strictEqual(result[oid(MONITOR_IDS[0])].uptime, 66.67);
  assert.strictEqual(result[oid(MONITOR_IDS[0])].avgLatencyMs, 125);

  assert.strictEqual(result[oid(MONITOR_IDS[1])].total, 3);
  assert.strictEqual(result[oid(MONITOR_IDS[1])].up, 3);
  assert.strictEqual(result[oid(MONITOR_IDS[1])].uptime, 100);
  assert.strictEqual(result[oid(MONITOR_IDS[1])].avgLatencyMs, 97);
});

test('summarize handles a monitor with only failed checks (0% uptime, null avg latency)', async () => {
  const m = new mongoose.Types.ObjectId();
  await addCheck(m, false, undefined);
  await addCheck(m, false, undefined);
  await addCheck(m, false, undefined);

  const result = await summarize([m], 24 * HOUR);
  assert.deepEqual(result[oid(m)], { total: 3, up: 0, uptime: 0, avgLatencyMs: null });
});

test('summarize handles a monitor with only successful checks (100% uptime)', async () => {
  const m = new mongoose.Types.ObjectId();
  await addCheck(m, true, 50);
  await addCheck(m, true, 60);

  const result = await summarize([m], 24 * HOUR);
  assert.deepEqual(result[oid(m)], { total: 2, up: 2, uptime: 100, avgLatencyMs: 55 });
});

test('summarize rounds uptime to two decimals', async () => {
  // 1 success out of 3 checks = 33.333...% -> 33.33
  const m = new mongoose.Types.ObjectId();
  await addCheck(m, true, 10);
  await addCheck(m, false, undefined);
  await addCheck(m, false, undefined);

  const result = await summarize([m], 24 * HOUR);
  assert.strictEqual(result[oid(m)].uptime, 33.33);
});

test('summarize only counts checks inside the time window', async () => {
  const m = new mongoose.Types.ObjectId();
  await addCheck(m, true, 10);
  // Move the check 2 hours into the past.
  await Check.updateOne({ monitor: m }, { $set: { createdAt: new Date(Date.now() - 2 * HOUR) } });

  // A 1 hour window does not include it, so the monitor has no entry at all.
  assert.equal((await summarize([m], HOUR))[oid(m)], undefined);
  // A 3 hour window does.
  assert.equal((await summarize([m], 3 * HOUR))[oid(m)].total, 1);
});

test('summarize returns empty for sinceMs 0 and for negative sinceMs', async () => {
  assert.deepEqual(await summarize(MONITOR_IDS, 0), {});
  assert.deepEqual(await summarize(MONITOR_IDS, -1000), {});
});

test('summarize returns empty for an empty monitor id list', async () => {
  assert.deepEqual(await summarize([], 24 * HOUR), {});
});
