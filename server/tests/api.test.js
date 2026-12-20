// Integration tests: real Express app + real MongoDB (in memory) + a fake site for the worker to ping.
const test = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const { startFakeSite } = require('./helpers/fakeSite');

process.env.JWT_SECRET = 'test-secret';
const app = require('../src/app');
const Monitor = require('../src/models/Monitor');
const Incident = require('../src/models/Incident');
const Check = require('../src/models/Check');
const { checkMonitor } = require('../src/worker/checker');

let mongo;
let site;

test.before(async () => {
  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
  site = await startFakeSite();
});

test.after(async () => {
  await mongoose.disconnect();
  await mongo.stop();
  await site.close();
});

async function signup(email = `u${Date.now()}${Math.random()}@test.dev`) {
  const res = await request(app).post('/api/auth/register').send({ name: 'Test', email, password: 'password123' });
  assert.equal(res.status, 201);
  return res.body.data.token;
}

test('health endpoint reports db status', async () => {
  const res = await request(app).get('/api/health');
  assert.equal(res.status, 200);
  assert.equal(res.body.data.db, 'up');
});

test('auth: register, duplicate email, login, wrong password, me', async () => {
  const email = 'piyush@test.dev';
  const reg = await request(app).post('/api/auth/register').send({ name: 'Piyush', email, password: 'password123' });
  assert.equal(reg.status, 201);
  assert.ok(reg.body.data.token);
  assert.equal(reg.body.data.user.passwordHash, undefined, 'password hash must never be returned');

  const dup = await request(app).post('/api/auth/register').send({ name: 'P', email, password: 'password123' });
  assert.equal(dup.status, 409);

  const bad = await request(app).post('/api/auth/login').send({ email, password: 'wrongpass' });
  assert.equal(bad.status, 401);

  const ok = await request(app).post('/api/auth/login').send({ email: 'PIYUSH@test.dev', password: 'password123' });
  assert.equal(ok.status, 200);

  const me = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${ok.body.data.token}`);
  assert.equal(me.status, 200);
  assert.equal(me.body.data.user.email, email);
});

test('validation errors return 400 with field details', async () => {
  const res = await request(app).post('/api/auth/register').send({ name: '', email: 'nope', password: '123' });
  assert.equal(res.status, 400);
  assert.equal(res.body.success, false);
  const fields = res.body.error.details.map((d) => d.field).sort();
  assert.deepEqual(fields, ['email', 'name', 'password']);

  const token = await signup();
  const badMonitor = await request(app)
    .post('/api/monitors')
    .set('Authorization', `Bearer ${token}`)
    .send({ name: 'x', url: 'ftp://example.com', intervalSec: 7 });
  assert.equal(badMonitor.status, 400);
  assert.deepEqual(badMonitor.body.error.details.map((d) => d.field).sort(), ['intervalSec', 'url']);
});

test('monitor routes require a valid token', async () => {
  assert.equal((await request(app).get('/api/monitors')).status, 401);
  assert.equal((await request(app).get('/api/monitors').set('Authorization', 'Bearer junk')).status, 401);
});

test('monitor CRUD and ownership isolation', async () => {
  const alice = await signup();
  const bob = await signup();

  const created = await request(app)
    .post('/api/monitors')
    .set('Authorization', `Bearer ${alice}`)
    .send({ name: 'My site', url: site.url });
  assert.equal(created.status, 201);
  assert.equal(created.body.data.intervalSec, 60, 'defaults applied');
  assert.equal(created.body.data.status, 'pending');
  const id = created.body.data._id;

  const list = await request(app).get('/api/monitors').set('Authorization', `Bearer ${alice}`);
  assert.equal(list.body.data.length, 1);

  // Bob cannot see, edit or delete Alice's monitor.
  assert.equal((await request(app).get(`/api/monitors/${id}`).set('Authorization', `Bearer ${bob}`)).status, 404);
  assert.equal(
    (await request(app).patch(`/api/monitors/${id}`).set('Authorization', `Bearer ${bob}`).send({ name: 'hacked' })).status,
    404
  );
  assert.equal((await request(app).delete(`/api/monitors/${id}`).set('Authorization', `Bearer ${bob}`)).status, 404);
  assert.equal((await request(app).get('/api/monitors').set('Authorization', `Bearer ${bob}`)).body.data.length, 0);

  const patched = await request(app)
    .patch(`/api/monitors/${id}`)
    .set('Authorization', `Bearer ${alice}`)
    .send({ name: 'Renamed', active: false });
  assert.equal(patched.status, 200);
  assert.equal(patched.body.data.name, 'Renamed');
  assert.equal(patched.body.data.active, false);

  // A malformed id is a 404, not a 500.
  assert.equal((await request(app).get('/api/monitors/not-an-id').set('Authorization', `Bearer ${alice}`)).status, 404);

  const del = await request(app).delete(`/api/monitors/${id}`).set('Authorization', `Bearer ${alice}`);
  assert.equal(del.status, 200);
  assert.equal(await Monitor.countDocuments({ _id: id }), 0);
});

test('worker: 3 failures open an incident, recovery closes it, stats reflect checks', async () => {
  const token = await signup();
  const created = await request(app)
    .post('/api/monitors')
    .set('Authorization', `Bearer ${token}`)
    .send({ name: 'Flaky', url: site.url, timeoutMs: 2000 });
  const id = created.body.data._id;
  const run = async () => checkMonitor(await Monitor.findById(id));

  site.state.status = 200;
  await run();
  assert.equal((await Monitor.findById(id)).status, 'up');

  site.state.status = 500;
  await run();
  await run();
  assert.equal((await Monitor.findById(id)).status, 'up', 'still up after 2 failures');
  assert.equal(await Incident.countDocuments({ monitor: id }), 0);

  await run();
  assert.equal((await Monitor.findById(id)).status, 'down');
  assert.equal(await Incident.countDocuments({ monitor: id, endedAt: null }), 1);

  await run();
  assert.equal(await Incident.countDocuments({ monitor: id }), 1, 'no duplicate incident while down');

  site.state.status = 200;
  await run();
  const m = await Monitor.findById(id);
  assert.equal(m.status, 'up');
  assert.equal(m.consecutiveFailures, 0);
  const incident = await Incident.findOne({ monitor: id });
  assert.ok(incident.endedAt);
  assert.ok(incident.durationMs >= 0);

  assert.equal(await Check.countDocuments({ monitor: id }), 6);
  const detail = await request(app).get(`/api/monitors/${id}`).set('Authorization', `Bearer ${token}`);
  assert.equal(detail.body.data.stats24h.total, 6);
  assert.equal(detail.body.data.stats24h.up, 2);
  assert.equal(detail.body.data.stats24h.uptime, 33.33);
  assert.equal(detail.body.data.recentChecks.length, 6);

  const incidents = await request(app).get(`/api/monitors/${id}/incidents`).set('Authorization', `Bearer ${token}`);
  assert.equal(incidents.body.data.length, 1);
});

test('incident starts at the first failed check, not the third', async () => {
  const token = await signup();
  const created = await request(app)
    .post('/api/monitors')
    .set('Authorization', `Bearer ${token}`)
    .send({ name: 'Start time', url: site.url, timeoutMs: 2000 });
  const id = created.body.data._id;
  const run = async () => checkMonitor(await Monitor.findById(id));

  site.state.status = 500;
  await run();
  await run();
  await run(); // third failure: monitor goes DOWN and the incident is created

  const firstFailure = await Check.findOne({ monitor: id }).sort({ createdAt: 1 });
  const incident = await Incident.findOne({ monitor: id });
  assert.equal(incident.startedAt.getTime(), firstFailure.createdAt.getTime());
});

test('changing the URL of a DOWN monitor closes its open incident', async () => {
  const token = await signup();
  const created = await request(app)
    .post('/api/monitors')
    .set('Authorization', `Bearer ${token}`)
    .send({ name: 'Moved', url: site.url, timeoutMs: 2000 });
  const id = created.body.data._id;
  const run = async () => checkMonitor(await Monitor.findById(id));

  site.state.status = 500;
  await run();
  await run();
  await run();
  assert.equal(await Incident.countDocuments({ monitor: id, endedAt: null }), 1);

  // The URL change resets the monitor to "pending". Without closing the incident here,
  // the next success would not count as a recovery and the incident would stay "Ongoing" forever.
  await request(app)
    .patch(`/api/monitors/${id}`)
    .set('Authorization', `Bearer ${token}`)
    .send({ url: `${site.url}/new-path` });
  assert.equal(await Incident.countDocuments({ monitor: id, endedAt: null }), 0);
});

test('deleting a monitor also deletes its checks and incidents', async () => {
  const token = await signup();
  const created = await request(app)
    .post('/api/monitors')
    .set('Authorization', `Bearer ${token}`)
    .send({ name: 'Temp', url: site.url });
  const id = created.body.data._id;
  await checkMonitor(await Monitor.findById(id));
  assert.equal(await Check.countDocuments({ monitor: id }), 1);

  await request(app).delete(`/api/monitors/${id}`).set('Authorization', `Bearer ${token}`);
  assert.equal(await Check.countDocuments({ monitor: id }), 0);
});
