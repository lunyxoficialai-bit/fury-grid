import 'dotenv/config';
import http from 'node:http';
import { Server, matchMaker } from 'colyseus';
import { WebSocketTransport } from '@colyseus/ws-transport';
import cors from 'cors';
import express from 'express';
import { ONLINE_ROOM_NAME } from '../../src/shared/onlineProtocol.js';
import { getSupabaseAdmin } from './db.js';
import { RaceRoom, getRealServerMetrics } from './RaceRoom.js';

const PORT = Number(process.env.PORT ?? 2567);

function parseAllowedOrigins(): string[] {
  const raw = process.env.ALLOWED_ORIGINS ?? 'http://localhost:3000';
  return raw
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);
}

const allowedOrigins = parseAllowedOrigins();
const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '64kb' }));
app.use(
  cors({
    origin(origin, callback) {
      if (!origin || allowedOrigins.includes(origin)) {
        callback(null, true);
      } else {
        callback(new Error('Origin não autorizada pelo servidor multiplayer.'));
      }
    },
    credentials: true,
  }),
);

app.get('/health', (_req, res) => {
  res.json({
    ok: true,
    supabaseReady: Boolean(getSupabaseAdmin()),
    uptimeSec: Math.round(process.uptime()),
  });
});

/** Real connected player count & active rooms (NEVER fabricated!) */
app.get('/api/online/status', async (_req, res) => {
  try {
    const rooms = await matchMaker.query({ name: ONLINE_ROOM_NAME });
    const metrics = getRealServerMetrics();
    res.json({
      online: true,
      connectedPlayers: metrics.connectedPlayers,
      activeRooms: rooms.length,
    });
  } catch {
    const metrics = getRealServerMetrics();
    res.json({
      online: true,
      connectedPlayers: metrics.connectedPlayers,
      activeRooms: 0,
    });
  }
});

const httpServer = http.createServer(app);

const gameServer = new Server({
  transport: new WebSocketTransport({
    server: httpServer,
  }),
});

gameServer.define(ONLINE_ROOM_NAME, RaceRoom);

httpServer.listen(PORT, '0.0.0.0', () => {
  const supabaseReady = Boolean(getSupabaseAdmin());
  console.log(`[FURY GRID] Colyseus Multiplayer Server running on port ${PORT}`);
  console.log(`[FURY GRID] Allowed origins: ${allowedOrigins.join(', ')}`);
  console.log(`[FURY GRID] Supabase Admin configured: ${supabaseReady ? 'YES' : 'NO (set SUPABASE_URL & SUPABASE_SERVICE_ROLE_KEY)'}`);
});
