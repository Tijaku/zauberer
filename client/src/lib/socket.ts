import { io, type Socket } from 'socket.io-client';
import type { ClientToServerEvents, ServerToClientEvents } from '@wizcord/shared';
import { isDiscordFrame } from './discord';

export type GameSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

export function createGameSocket(): GameSocket {
  const path =
    import.meta.env.VITE_SOCKET_PATH ||
    (isDiscordFrame() ? '/.proxy/socket.io' : '/socket.io');
  const url = import.meta.env.VITE_SOCKET_URL || window.location.origin;

  return io(url, {
    path,
    transports: ['websocket', 'polling'],
    autoConnect: false,
    reconnection: true,
  });
}

export function socketPath(): string {
  return import.meta.env.VITE_SOCKET_PATH || (isDiscordFrame() ? '/.proxy/socket.io' : '/socket.io');
}
