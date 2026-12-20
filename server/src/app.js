const express = require('express');
const cors = require('cors');
const mongoose = require('mongoose');
const authRoutes = require('./routes/authRoutes');
const monitorRoutes = require('./routes/monitorRoutes');
const { notFound, errorHandler } = require('./middleware/errorHandler');

const app = express();

app.use(cors({ origin: process.env.CLIENT_ORIGIN || true }));
app.use(express.json({ limit: '100kb' }));

app.get('/api/health', (_req, res) => {
  const dbUp = mongoose.connection.readyState === 1;
  res.status(dbUp ? 200 : 503).json({ success: dbUp, data: { db: dbUp ? 'up' : 'down', uptimeSec: Math.round(process.uptime()) } });
});

app.use('/api/auth', authRoutes);
app.use('/api/monitors', monitorRoutes);

app.use(notFound);
app.use(errorHandler);

module.exports = app;
