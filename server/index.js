import express from 'express';
import helmet from 'helmet';
import { createServer } from 'node:http';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Server } from 'socket.io';
import { api } from './api.js';
import { seedIfEmpty } from './db.js';
import { registerSockets } from './socket.js';
import { startDemoPeer } from './demoPeer.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = join(__dirname, '..', 'public');
const PORT = Number(process.env.PORT) || 3000;

if (seedIfEmpty()) {
  console.log('[rased] seeded the demo team, channels and chat history');
}

const app = express();
app.set('trust proxy', 1);
app.use(helmet({ contentSecurityPolicy: false, crossOriginEmbedderPolicy: false }));
app.use(express.json({ limit: '64kb' }));

app.get('/healthz', (req, res) => res.json({ ok: true }));
app.use('/api', api);

if (existsSync(PUBLIC_DIR)) {
  app.use(express.static(PUBLIC_DIR, { maxAge: '1h', index: false }));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api') || req.path.startsWith('/socket.io')) return next();
    res.sendFile(join(PUBLIC_DIR, 'index.html'));
  });
}

const server = createServer(app);
const io = new Server(server, { cors: { origin: true, credentials: true } });
registerSockets(io);

server.listen(PORT, () => {
  console.log(`[rased] listening on http://localhost:${PORT}`);
  startDemoPeer(PORT);
});
