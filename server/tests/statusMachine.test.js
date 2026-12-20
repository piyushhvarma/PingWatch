const test = require('node:test');
const assert = require('node:assert/strict');
const { nextState, FAILURE_THRESHOLD } = require('../src/services/statusMachine');

test('first success moves pending to up without an alert', () => {
  assert.deepEqual(nextState({ status: 'pending', consecutiveFailures: 0 }, true), {
    status: 'up',
    consecutiveFailures: 0,
    event: null,
  });
});

test('single failures below the threshold do not mark the monitor down', () => {
  let s = { status: 'up', consecutiveFailures: 0 };
  for (let i = 1; i < FAILURE_THRESHOLD; i++) {
    s = nextState(s, false);
    assert.equal(s.status, 'up');
    assert.equal(s.event, null);
    assert.equal(s.consecutiveFailures, i);
  }
});

test('reaching the threshold marks down exactly once', () => {
  let s = { status: 'up', consecutiveFailures: FAILURE_THRESHOLD - 1 };
  s = nextState(s, false);
  assert.equal(s.status, 'down');
  assert.equal(s.event, 'down');

  s = nextState(s, false);
  assert.equal(s.status, 'down');
  assert.equal(s.event, null, 'no repeat alert while still down');
});

test('a success in between resets the failure count', () => {
  let s = { status: 'up', consecutiveFailures: FAILURE_THRESHOLD - 1 };
  s = nextState(s, true);
  assert.equal(s.consecutiveFailures, 0);
  s = nextState(s, false);
  assert.equal(s.status, 'up');
});

test('recovery from down emits an up event', () => {
  const s = nextState({ status: 'down', consecutiveFailures: 7 }, true);
  assert.deepEqual(s, { status: 'up', consecutiveFailures: 0, event: 'up' });
});

test('a brand new monitor that never succeeds still goes down', () => {
  let s = { status: 'pending', consecutiveFailures: 0 };
  for (let i = 0; i < FAILURE_THRESHOLD; i++) s = nextState(s, false);
  assert.equal(s.status, 'down');
  assert.equal(s.event, 'down');
});
