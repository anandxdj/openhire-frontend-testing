// Single source of truth for realtime channel + socket event names and payloads.
// Both publishers (orchestrator/services) and the subscriber (socket.ts) import here.

export const REALTIME_CHANNELS = {
  sessionUpdate: 'session:update', // Redis channel for interview-session fanout
} as const;

export const SOCKET_EVENTS = {
  // client → server
  sessionJoin: 'session:join',
  sessionLeave: 'session:leave',
  // server → client (spec R45–R47)
  newQuestion: 'new_question',
  progressUpdate: 'progress_update',
  timeWarning: 'time_warning',
  roundResult: 'round_result',
  advancement: 'advancement',
  eliminated: 'eliminated',
} as const;

export type SocketEvent = (typeof SOCKET_EVENTS)[keyof typeof SOCKET_EVENTS];

/** Envelope published to Redis; subscriber re-emits `type` to room `session_<id>`. */
export interface SessionUpdateEvent {
  sessionId: string;
  type: SocketEvent;
  payload: unknown;
  emittedAt: string;
}
