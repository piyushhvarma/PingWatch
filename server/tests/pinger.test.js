const test = require('node:test');
const assert = require('node:assert/strict');
const { ping } = require('../src/services/pinger');
const { startFakeSite } = require('./helpers/fakeSite');

test('pinger reports up, wrong status, timeout and connection errors', async (t) => {
  const site = await startFakeSite();
  t.after(site.close);

  const up = await ping({ url: site.url, timeoutMs: 2000, expectedStatus: 200 });
  assert.equal(up.ok, true);
  assert.equal(up.statusCode, 200);
  assert.ok(up.latencyMs >= 0);

  site.state.status = 503;
  const wrong = await ping({ url: site.url, timeoutMs: 2000, expectedStatus: 200 });
  assert.equal(wrong.ok, false);
  assert.equal(wrong.statusCode, 503);
  assert.match(wrong.error, /Expected 200, got 503/);

  site.state.status = 200;
  site.state.delayMs = 500;
  const slow = await ping({ url: site.url, timeoutMs: 100, expectedStatus: 200 });
  assert.equal(slow.ok, false);
  assert.match(slow.error, /Timed out/);

  const refused = await ping({ url: 'http://127.0.0.1:1/', timeoutMs: 2000, expectedStatus: 200 });
  assert.equal(refused.ok, false);
  assert.ok(refused.error);
});
