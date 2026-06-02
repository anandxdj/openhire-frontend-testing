import { createClient } from 'redis';
import type { Server } from 'socket.io';
import { REALTIME_CHANNELS, SOCKET_EVENTS, type SessionUpdateEvent } from './events';

/**
 * Wires Socket.io rooms + a dedicated Redis subscriber. Any backend instance can
 * publish to REALTIME_CHANNELS.sessionUpdate; every instance's subscriber fans out
 * to its own sockets in room `session_<id>` → horizontal scaling (spec R46).
 */
export const setupSocket = async (io: Server) => {
  const subscriber = createClient({ url: process.env.REDIS_URL || 'redis://127.0.0.1:6379' });
  subscriber.on('error', (e) => console.error('[Redis] Subscriber Error:', e));
  if (!subscriber.isOpen) await subscriber.connect();

  io.on('connection', (socket) => {
    socket.on(SOCKET_EVENTS.sessionJoin, (sessionId: string) => {
      if (sessionId) socket.join(`session_${sessionId}`);
    });
    socket.on(SOCKET_EVENTS.sessionLeave, (sessionId: string) => {
      if (sessionId) socket.leave(`session_${sessionId}`);
    });
  });

  await subscriber.subscribe(REALTIME_CHANNELS.sessionUpdate, (raw: string) => {
    const evt = JSON.parse(raw) as SessionUpdateEvent;
    io.to(`session_${evt.sessionId}`).emit(evt.type, evt.payload);
  });

  console.log('[Socket] Realtime + Redis pub/sub ready 📡');
};
