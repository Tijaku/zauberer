import { existsSync } from 'node:fs';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import cors from 'cors';
import dotenv from 'dotenv';
import express from 'express';
import { Server } from 'socket.io';
import type { ClientToServerEvents, ServerToClientEvents, SocketData } from '@wizcord/shared';
import { listHighscores } from './highscores.js';
import { RoomManager } from './rooms/RoomManager.js';

dotenv.config({
  path: fileURLToPath(new URL('../../.env', import.meta.url)),
});

const app = express();
const port = Number(process.env.PORT ?? 3001);
const host = process.env.HOST ?? '0.0.0.0';

app.use(cors({ origin: process.env.CLIENT_ORIGIN?.split(',') ?? true, credentials: true }));
app.use(express.json({ limit: '16kb' }));

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'wizcord-server' });
});

/** All-time human-only leaderboard for the start screen. */
app.get('/api/highscores', (_req, res) => {
  res.json(listHighscores());
});

app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'Unknown API route' });
});

// In production the same process serves the built client, API and sockets.
const clientDist = fileURLToPath(new URL('../../client/dist', import.meta.url));
const indexHtml = fileURLToPath(new URL('../../client/dist/index.html', import.meta.url));
if (existsSync(indexHtml)) {
  app.use(express.static(clientDist));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/socket.io')) return next();
    res.sendFile(indexHtml);
  });
}

const httpServer = createServer(app);

const io = new Server<ClientToServerEvents, ServerToClientEvents, never, SocketData>(httpServer, {
  cors: { origin: process.env.CLIENT_ORIGIN?.split(',') ?? true, credentials: true },
});

const rooms = new RoomManager(io);
io.on('connection', (socket) => rooms.registerConnection(socket));

httpServer.listen(port, host, () => {
  console.log(`Wizcord server listening on http://${host}:${port}`);
  console.log(existsSync(indexHtml) ? 'Serving built client from client/dist' : 'Client dist not built yet');
});
