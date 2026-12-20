// Sends one HTTP request and reports what happened. Never throws: every failure becomes a result.
async function ping({ url, timeoutMs, expectedStatus }) {
  const started = performance.now();
  try {
    const res = await fetch(url, {
      method: 'GET',
      redirect: 'follow',
      signal: AbortSignal.timeout(timeoutMs),
      headers: { 'User-Agent': 'PingWatch/1.0 (+uptime monitor)' },
    });
    // We only need the status code; cancel the body so large pages are not downloaded.
    res.body?.cancel().catch(() => {});
    const latencyMs = Math.round(performance.now() - started);
    const ok = res.status === expectedStatus;
    return { ok, statusCode: res.status, latencyMs, error: ok ? undefined : `Expected ${expectedStatus}, got ${res.status}` };
  } catch (err) {
    const timedOut = err.name === 'TimeoutError';
    return {
      ok: false,
      statusCode: undefined,
      latencyMs: timedOut ? timeoutMs : undefined,
      error: timedOut ? `Timed out after ${timeoutMs} ms` : err.cause?.code || err.message,
    };
  }
}

module.exports = { ping };
