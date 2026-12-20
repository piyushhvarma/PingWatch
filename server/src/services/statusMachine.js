// Pure logic, no database: given a monitor's current state and one check result, decide the next state.
// Kept separate so the trickiest rules in the app are easy to unit test.

const FAILURE_THRESHOLD = 3;

/**
 * @param {{status: 'pending'|'up'|'down', consecutiveFailures: number}} current
 * @param {boolean} ok result of the latest check
 * @returns {{status, consecutiveFailures, event: 'down'|'up'|null}}
 */
function nextState(current, ok) {
  if (ok) {
    return {
      status: 'up',
      consecutiveFailures: 0,
      // Only a recovery from DOWN is worth an alert; pending to up is just the first successful check.
      event: current.status === 'down' ? 'up' : null,
    };
  }

  const failures = current.consecutiveFailures + 1;
  // One failed ping is usually a network blip, so only declare DOWN after several in a row.
  if (failures >= FAILURE_THRESHOLD && current.status !== 'down') {
    return { status: 'down', consecutiveFailures: failures, event: 'down' };
  }
  return { status: current.status, consecutiveFailures: failures, event: null };
}

module.exports = { nextState, FAILURE_THRESHOLD };
