import http from 'node:http';
import express from 'express';
import cors from 'cors';
import { config } from './config/env.js';
import { connectDB } from './config/db.js';
import authRoutes from './routes/auth.js';
import teamRoutes from './routes/teams.js';
import adminRoutes from './routes/admin.js';
import subscriptionRoutes from './routes/subscriptions.js';
import notificationRoutes from './routes/notifications.js';
import matchRoutes from './routes/matches.js';
import { startTeamWatcher } from './services/teamWatcher.js';
import { startMatchWatcher } from './services/matchWatcher.js';
import { bootstrapMatches } from './services/scoreSimulator.js';
import { initRealtime } from './realtime/socket.js';

const app = express();
app.use(cors());
app.use(express.json());

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'ipl-notify-server' });
});

app.use('/api/auth', authRoutes);
app.use('/api/teams', teamRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/subscriptions', subscriptionRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/matches', matchRoutes);

// Central error handler — turns thrown errors into JSON instead of HTML stacks.
app.use((err, _req, res, _next) => {
  console.error('[server] unhandled error', err);
  res.status(err.status || 500).json({ error: err.message || 'Internal error' });
});

async function start() {
  await connectDB(config.mongoUri);
  startTeamWatcher();
  startMatchWatcher();
  await bootstrapMatches({ intervalMs: config.simIntervalMs });

  const server = http.createServer(app);
  initRealtime(server);

  server.listen(config.port, () => {
    console.log(`[server] listening on http://localhost:${config.port}`);
  });
}

start().catch((err) => {
  console.error('[server] failed to start', err);
  process.exit(1);
});
