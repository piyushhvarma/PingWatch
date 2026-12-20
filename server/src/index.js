require('dotenv').config();
const mongoose = require('mongoose');
const app = require('./app');
const { startWorker } = require('./worker/checker');

const PORT = process.env.PORT || 5000;

async function main() {
  if (!process.env.MONGO_URI || !process.env.JWT_SECRET) {
    console.error('MONGO_URI and JWT_SECRET must be set. Copy .env.example to .env first.');
    process.exit(1);
  }

  await mongoose.connect(process.env.MONGO_URI);
  console.log('[db] connected');

  const server = app.listen(PORT, () => console.log(`[api] listening on http://localhost:${PORT}`));

  // shortcut: worker runs inside the API process; split it into its own process if checks ever slow the API down.
  const workerTimer = process.env.DISABLE_WORKER === 'true' ? null : startWorker();

  const shutdown = async () => {
    clearInterval(workerTimer);
    server.close();
    await mongoose.disconnect();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((err) => {
  console.error('[startup] failed:', err.message);
  process.exit(1);
});
