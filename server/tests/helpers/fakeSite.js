const http = require('node:http');

// A tiny local site whose response we control, so tests never depend on the real internet.
async function startFakeSite() {
  const state = { status: 200, delayMs: 0 };
  const server = http.createServer((_req, res) => {
    setTimeout(() => {
      res.writeHead(state.status);
      res.end('ok');
    }, state.delayMs);
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  return {
    url: `http://127.0.0.1:${server.address().port}/`,
    state,
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}

module.exports = { startFakeSite };
