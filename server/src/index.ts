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

/** Keeps the OAuth client secret on the server. */
app.post('/api/token', async (req, res) => {
  const code: unknown = req.body?.code;
  if (typeof code !== 'string' || !code) {
    res.status(400).json({ error: 'Missing authorization code' });
    return;
  }

  const clientId = process.env.DISCORD_CLIENT_ID;
  const clientSecret = process.env.DISCORD_CLIENT_SECRET;
  if (!clientId || !clientSecret) {
    res.status(500).json({ error: 'Discord OAuth credentials are not configured' });
    return;
  }

  try {
    const response = await fetch('https://discord.com/api/oauth2/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        grant_type: 'authorization_code',
        code,
      }),
    });

    const data = (await response.json().catch(() => null)) as {
      access_token?: string;
      error?: string;
    } | null;

    if (!response.ok || !data?.access_token) {
      res.status(401).json({ error: data?.error ?? 'Token exchange failed' });
      return;
    }

    res.json({ access_token: data.access_token });
  } catch (error) {
    console.error('Token exchange failed', error);
    res.status(502).json({ error: 'Token exchange failed' });
  }
});

app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'Unknown API route' });
});

// In production the same process serves the built activity, API and sockets.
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
