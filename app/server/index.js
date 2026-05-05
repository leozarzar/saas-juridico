import express from 'express';
import { createServer } from 'node:http';
import pino from 'pino';
import { env } from './config/env.js';
import { attachWebSocket } from './ws/broadcaster.js';
import { runMigrations } from './config/migrations.js';

const logger = pino({
  level: env.LOG_LEVEL,
  transport: { target: 'pino-pretty', options: { colorize: true, translateTime: 'HH:MM:ss' } },
});

process.on('uncaughtException', (err) => {
  logger.error({ err }, 'uncaughtException — servidor continua rodando');
});
process.on('unhandledRejection', (reason) => {
  logger.error({ reason }, 'unhandledRejection — servidor continua rodando');
});

const app = express();
app.use(express.json({ limit: '1mb' }));

runMigrations({ logger });

const [
  { default: leadsRoute },
  { default: conversationsRoute },
  { default: activitiesRoute },
  { default: connectionsRoute },
  { default: channelsRoute },
  { default: mergeSuggestionsRoute },
  { default: settingsRoute },
  { startEmailPoller },
] = await Promise.all([
  import('./routes/leads.js'),
  import('./routes/conversations.js'),
  import('./routes/activities.js'),
  import('./routes/connections.js'),
  import('./routes/channels.js'),
  import('./routes/mergeSuggestions.js'),
  import('./routes/settings.js'),
  import('./services/channels/emailPoller.js'),
]);

app.use((req, _res, next) => {
  logger.debug({ method: req.method, url: req.url }, 'request');
  next();
});

// CORS for the Vite dev server
app.use((req, res, next) => {
  res.header('Access-Control-Allow-Origin', '*');
  res.header('Access-Control-Allow-Methods', 'GET,POST,PUT,DELETE,OPTIONS');
  res.header('Access-Control-Allow-Headers', 'Content-Type,Authorization');
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  next();
});

app.get('/health', (_req, res) => res.json({ ok: true }));

app.use('/api/leads', leadsRoute);
app.use('/api/leads', conversationsRoute);
app.use('/api/activities', activitiesRoute);
app.use('/api/connections', connectionsRoute);
app.use('/api/channels', channelsRoute);
app.use('/api/merge-suggestions', mergeSuggestionsRoute);
app.use('/api/settings', settingsRoute);

const server = createServer(app);
attachWebSocket(server);

server.listen(env.PORT, () => {
  logger.info(`API listening on http://localhost:${env.PORT}`);
  logger.info(`WebSocket on ws://localhost:${env.PORT}/ws`);
  startEmailPoller();
});
