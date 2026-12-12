import { WebSocketServer, WebSocket } from 'ws';
import { verifyToken } from '../utils/jwt.js';
import { User } from '../models/User.js';
import { Notification } from '../models/Notification.js';

/**
 * In-memory registry of live connections: userId (string) -> Set<WebSocket>.
 * A user may have several tabs/devices open at once, hence a Set per user.
 */
const clients = new Map();

function register(userId, socket) {
  let sockets = clients.get(userId);
  if (!sockets) {
    sockets = new Set();
    clients.set(userId, sockets);
  }
  sockets.add(socket);
}

function unregister(userId, socket) {
  const sockets = clients.get(userId);
  if (!sockets) return;
  sockets.delete(socket);
  if (sockets.size === 0) clients.delete(userId);
}

/**
 * Pushes a JSON payload to every open socket belonging to `userId`.
 * Returns how many sockets received it (0 => user is offline).
 */
export function pushToUser(userId, payload) {
  const sockets = clients.get(String(userId));
  if (!sockets || sockets.size === 0) return 0;

  const data = JSON.stringify(payload);
  let delivered = 0;
  for (const socket of sockets) {
    if (socket.readyState === WebSocket.OPEN) {
      socket.send(data);
      delivered += 1;
    }
  }
  return delivered;
}

export function isOnline(userId) {
  return clients.has(String(userId));
}

export function onlineCount() {
  return clients.size;
}

/**
 * Sends a JSON payload to every open socket (any user). Used for public
 * streams like the live match scorecard.
 */
export function broadcast(payload) {
  const data = JSON.stringify(payload);
  let delivered = 0;
  for (const sockets of clients.values()) {
    for (const socket of sockets) {
      if (socket.readyState === WebSocket.OPEN) {
        socket.send(data);
        delivered += 1;
      }
    }
  }
  return delivered;
}

/** Attaches a JWT-authenticated WebSocket server to the given HTTP server. */
export function initRealtime(server) {
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', async (socket, req) => {
    const url = new URL(req.url, 'http://localhost');
    const token = url.searchParams.get('token');

    let payload;
    try {
      payload = verifyToken(token);
    } catch {
      socket.send(JSON.stringify({ type: 'error', error: 'invalid or missing token' }));
      socket.close(4001, 'invalid token');
      return;
    }

    const userId = String(payload.sub);
    const user = await User.findById(userId).catch(() => null);
    if (!user) {
      socket.close(4001, 'user not found');
      return;
    }

    register(userId, socket);
    socket.send(JSON.stringify({ type: 'connected', userId }));

    // Replay every unread notification on connect, so a user who was offline
    // still sees what they missed the moment they come back online (req 5/6).
    try {
      const unread = await Notification.find({ userId, read: false })
        .sort({ createdAt: 1 })
        .lean();
      if (unread.length > 0) {
        socket.send(JSON.stringify({ type: 'replay', notifications: unread }));
      }
    } catch (err) {
      console.error('[ws] failed to replay unread notifications', err);
    }

    socket.on('message', (raw) => {
      try {
        const msg = JSON.parse(raw.toString());
        if (msg.type === 'ping') {
          socket.send(JSON.stringify({ type: 'pong' }));
        }
      } catch {
        // ignore malformed frames
      }
    });
    socket.on('close', () => unregister(userId, socket));
    socket.on('error', () => unregister(userId, socket));

    console.log(`[ws] ${user.username} connected (${clients.size} user(s) online)`);
  });

  console.log('[ws] websocket server ready on path /ws');
  return wss;
}
