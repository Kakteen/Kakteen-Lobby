import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket, type RawData } from 'ws';

interface PlayerSnapshot {
  id: string;
  name: string;
  color: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  speed: number;
  grounded: boolean;
  aura: boolean;
  skinId: string;
  hatId: string;
  backId: string;
  sitting: boolean;
}

const VALID_SKIN_IDS = new Set([
  'classic',
  'golden',
  'marble',
  'obsidian',
  'emerald',
  'crimson',
  'cyber',
  'pastel',
]);
const VALID_HAT_IDS = new Set(['none', 'crown', 'wizard', 'laurel', 'visor', 'astronaut']);
const VALID_BACK_IDS = new Set(['none', 'cape', 'wings', 'jetpack', 'scrollpack']);

interface ActivePeer {
  socket: WebSocket;
  player: PlayerSnapshot;
  isAlive: boolean;
  lastUpdatedAt: number;
}

const PORT = Number(process.env.PORT) || 3000;
const MAX_PEERS = 48;
const PEER_STALE_MS = 22_000;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function roundCoord(value: number): number {
  return Math.round(value * 1000) / 1000;
}

function sanitizeName(raw: string): string {
  return raw
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .trim()
    .slice(0, 24);
}

function validateSnapshot(raw: unknown): PlayerSnapshot | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const p = raw as Partial<PlayerSnapshot>;
  if (typeof p.id !== 'string' || !/^[a-zA-Z0-9_-]{4,48}$/.test(p.id)) return null;
  if (typeof p.name !== 'string') return null;
  if (
    typeof p.color !== 'number' ||
    !Number.isInteger(p.color) ||
    p.color < 0 ||
    p.color > 0xffffff
  ) {
    return null;
  }
  if (
    typeof p.x !== 'number' ||
    !Number.isFinite(p.x) ||
    typeof p.y !== 'number' ||
    !Number.isFinite(p.y) ||
    typeof p.z !== 'number' ||
    !Number.isFinite(p.z) ||
    typeof p.yaw !== 'number' ||
    !Number.isFinite(p.yaw)
  ) {
    return null;
  }
  const speed =
    typeof p.speed === 'number' && Number.isFinite(p.speed) ? clamp(p.speed, 0, 18) : 0;
  const grounded = typeof p.grounded === 'boolean' ? p.grounded : true;
  const aura = typeof p.aura === 'boolean' ? p.aura : false;
  const sitting = typeof p.sitting === 'boolean' ? p.sitting : false;
  const skinId = typeof p.skinId === 'string' && VALID_SKIN_IDS.has(p.skinId) ? p.skinId : 'classic';
  const hatId = typeof p.hatId === 'string' && VALID_HAT_IDS.has(p.hatId) ? p.hatId : 'none';
  const backId = typeof p.backId === 'string' && VALID_BACK_IDS.has(p.backId) ? p.backId : 'none';
  const name = sanitizeName(p.name) || 'Wanderer';

  return {
    id: p.id,
    name,
    color: p.color,
    x: roundCoord(clamp(p.x, -140, 140)),
    y: roundCoord(clamp(p.y, -20, 60)),
    z: roundCoord(clamp(p.z, -140, 140)),
    yaw: roundCoord(p.yaw),
    speed: Math.round(speed * 100) / 100,
    grounded,
    aura,
    skinId,
    hatId,
    backId,
    sitting,
  };
}

function rawDataToString(data: RawData): string {
  if (typeof data === 'string') return data;
  if (Array.isArray(data)) return Buffer.concat(data).toString('utf8');
  if (data instanceof ArrayBuffer) return Buffer.from(data).toString('utf8');
  return data.toString('utf8');
}

async function startServer() {
  const app = express();
  const server = http.createServer(app);

  // Authoritative Lobby WebSocket Server on /ws/lobby
  const wss = new WebSocketServer({
    noServer: true,
    maxPayload: 4096,
  });

  const peers = new Map<string, ActivePeer>();
  const socketToId = new Map<WebSocket, string>();

  const sendJson = (socket: WebSocket, payload: unknown) => {
    if (socket.readyState === WebSocket.OPEN) {
      socket.send(JSON.stringify(payload));
    }
  };

  const broadcastExcept = (excludeSocket: WebSocket | null, payload: unknown) => {
    const encoded = JSON.stringify(payload);
    for (const peer of peers.values()) {
      if (peer.socket !== excludeSocket && peer.socket.readyState === WebSocket.OPEN) {
        peer.socket.send(encoded);
      }
    }
  };

  const removePeerBySocket = (socket: WebSocket) => {
    const id = socketToId.get(socket);
    if (!id) return;
    socketToId.delete(socket);
    const existing = peers.get(id);
    if (existing && existing.socket === socket) {
      peers.delete(id);
      broadcastExcept(socket, { type: 'leave', id });
    }
  };

  server.on('upgrade', (request, socket, head) => {
    const reqUrl = request.url ?? '';
    const pathname = reqUrl.split('?')[0];
    if (pathname === '/ws/lobby') {
      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit('connection', ws, request);
      });
    } else if (process.env.NODE_ENV === 'production') {
      socket.destroy();
    }
  });

  wss.on('connection', (ws) => {
    ws.on('pong', () => {
      const id = socketToId.get(ws);
      if (id) {
        const peer = peers.get(id);
        if (peer) peer.isAlive = true;
      }
    });

    ws.on('message', (data) => {
      let msg: { type?: unknown; player?: unknown };
      try {
        msg = JSON.parse(rawDataToString(data)) as { type?: unknown; player?: unknown };
      } catch {
        return;
      }

      if (msg.type === 'leave') {
        removePeerBySocket(ws);
        return;
      }

      if (msg.type !== 'join' && msg.type !== 'state') return;
      const snapshot = validateSnapshot(msg.player);
      if (!snapshot) return;

      const boundId = socketToId.get(ws);
      if (boundId && boundId !== snapshot.id) {
        // Ignore mismatched ID spoofing from an already bound socket
        return;
      }

      if (!boundId) {
        if (!peers.has(snapshot.id) && peers.size >= MAX_PEERS) {
          sendJson(ws, { type: 'full' });
          ws.close(1013, 'Lobby full');
          return;
        }
        // If reconnecting with same session ID, detach older socket cleanly
        const oldPeer = peers.get(snapshot.id);
        if (oldPeer && oldPeer.socket !== ws) {
          socketToId.delete(oldPeer.socket);
          try {
            oldPeer.socket.terminate();
          } catch {
            // Ignore cleanup failure
          }
        }
        socketToId.set(ws, snapshot.id);
      }

      const isNewJoin = !peers.has(snapshot.id) || msg.type === 'join';
      peers.set(snapshot.id, {
        socket: ws,
        player: snapshot,
        isAlive: true,
        lastUpdatedAt: Date.now(),
      });

      if (isNewJoin) {
        const currentRoster = [...peers.values()]
          .filter((entry) => entry.player.id !== snapshot.id)
          .map((entry) => entry.player);
        sendJson(ws, { type: 'snapshot', players: currentRoster });
      }

      broadcastExcept(ws, { type: 'upsert', player: snapshot });
    });

    ws.on('close', () => {
      removePeerBySocket(ws);
    });

    ws.on('error', () => {
      removePeerBySocket(ws);
    });
  });

  // Keep-alive & stale peer sweep
  const heartbeatInterval = setInterval(() => {
    const now = Date.now();
    for (const [id, peer] of peers.entries()) {
      if (!peer.isAlive || now - peer.lastUpdatedAt > PEER_STALE_MS || peer.socket.readyState !== WebSocket.OPEN) {
        socketToId.delete(peer.socket);
        peers.delete(id);
        try {
          peer.socket.terminate();
        } catch {
          // Ignore terminate error
        }
        broadcastExcept(null, { type: 'leave', id });
        continue;
      }
      peer.isAlive = false;
      try {
        peer.socket.ping();
      } catch {
        // Handled on next sweep or close
      }
    }
  }, 10_000);

  wss.on('close', () => {
    clearInterval(heartbeatInterval);
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, peers: peers.size });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Lobby Atrium listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Lobby Atrium server:', err);
  process.exit(1);
});
