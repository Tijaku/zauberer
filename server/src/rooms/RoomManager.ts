import { createHash, randomUUID } from 'node:crypto';
import { MAX_PLAYERS, type ClientToServerEvents, type JoinRoomAck, type JoinRoomPayload, type ServerToClientEvents, type SocketData, type ToastPayload } from '@wizcord/shared';
import type { Server, Socket } from 'socket.io';
import { GameError, WizcordEngine } from '../game/WizcordEngine.js';
import { recordGameHighscores } from '../highscores.js';

type GameSocket = Socket<ClientToServerEvents, ServerToClientEvents, never, SocketData>;
type GameServer = Server<ClientToServerEvents, ServerToClientEvents, never, SocketData>;

interface Room {
  code: string;
  instanceId: string | null;
  engine: WizcordEngine;
  tokens: Map<string, string>;
  sockets: Map<string, GameSocket>;
  createdAt: number;
  /** Guards against writing the same finished game more than once. */
  gameRecorded: boolean;
  emptyTimer?: ReturnType<typeof setTimeout>;
  botTimer?: ReturnType<typeof setTimeout>;
}

const EMPTY_ROOM_TTL_MS = 10 * 60 * 1000;
const BOT_DELAY_MS = 700;
/** Extra pause so humans can see a completed trick before a bot starts the next one. */
const TRICK_REVEAL_BOT_EXTRA_MS = 1800;

function sanitizeName(value: unknown): string {
  if (typeof value !== 'string') return '';
  return value.replace(/[<>]/g, '').trim().slice(0, 24);
}

function sanitizeAvatar(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:') return null;
    if (
      url.hostname === 'cdn.discordapp.com' ||
      url.hostname === 'media.discordapp.net'
    ) {
      return url.toString();
    }
    return null;
  } catch {
    return null;
  }
}

function sanitizeDiscordId(value: unknown): string | null {
  return typeof value === 'string' && /^\d{5,25}$/.test(value) ? value : null;
}

function normalizeRoomCode(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const code = value.trim().toUpperCase();
  return /^[A-Z0-9]{3,8}$/.test(code) ? code : null;
}

function generateRoomCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let index = 0; index < 6; index += 1) {
    code += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return code;
}

function codeFromInstanceId(instanceId: string): string {
  const hash = createHash('sha256').update(instanceId).digest('hex');
  return parseInt(hash.slice(0, 10), 16).toString(36).toUpperCase().padStart(6, '0').slice(0, 6);
}

/** Owns rooms, socket-to-player mapping and all client-facing state emission. */
export class RoomManager {
  private readonly roomsByCode = new Map<string, Room>();
  private readonly roomsByInstance = new Map<string, Room>();

  constructor(private readonly io: GameServer) {}

  registerConnection(socket: GameSocket): void {
    socket.on('room:join', (payload, ack) => this.safe(socket, () => this.joinRoom(socket, payload, ack)));
    socket.on('room:leave', () => this.safe(socket, () => this.leaveRoom(socket)));
    socket.on('room:requestState', () =>
      this.safe(socket, () => {
        const context = this.requireContext(socket);
        if (context) this.emitState(context.room);
      }),
    );
    socket.on('lobby:updateSettings', (settings) =>
      this.safe(socket, () => {
        const context = this.requireContext(socket);
        if (!context) return;
        context.room.engine.updateSettings(context.playerId, settings);
        this.emitState(context.room);
      }),
    );
    socket.on('lobby:start', () =>
      this.safe(socket, () => {
        const context = this.requireContext(socket);
        if (!context) return;
        context.room.engine.startGame(context.playerId);
        context.room.gameRecorded = false;
        this.broadcastToast(context.room, { message: 'Die Partie beginnt!', tone: 'success' });
        this.emitState(context.room);
      }),
    );
    socket.on('lobby:addBot', () =>
      this.safe(socket, () => {
        const context = this.requireContext(socket);
        if (!context) return;
        const bot = context.room.engine.addBot(context.playerId);
        this.broadcastToast(context.room, { message: `${bot.name} ist dabei`, tone: 'info' });
        this.emitState(context.room);
      }),
    );
    socket.on('lobby:kick', (targetId) =>
      this.safe(socket, () => {
        const context = this.requireContext(socket);
        if (!context) return;
        this.kickPlayer(context.room, context.playerId, targetId);
      }),
    );
    socket.on('game:chooseTrump', (suit) =>
      this.safe(socket, () => {
        const context = this.requireContext(socket);
        if (!context) return;
        context.room.engine.chooseTrump(context.playerId, suit);
        this.emitState(context.room);
      }),
    );
    socket.on('game:bid', (bid) =>
      this.safe(socket, () => {
        const context = this.requireContext(socket);
        if (!context) return;
        context.room.engine.placeBid(context.playerId, bid);
        this.emitState(context.room);
      }),
    );
    socket.on('game:playCard', (cardId) =>
      this.safe(socket, () => {
        const context = this.requireContext(socket);
        if (!context) return;
        context.room.engine.playCard(context.playerId, cardId);
        this.emitState(context.room);
      }),
    );
    socket.on('game:advance', () =>
      this.safe(socket, () => {
        const context = this.requireContext(socket);
        if (!context) return;
        this.requireHost(context.room, context.playerId);
        context.room.engine.advanceRound();
        this.emitState(context.room);
      }),
    );
    socket.on('game:restart', () =>
      this.safe(socket, () => {
        const context = this.requireContext(socket);
        if (!context) return;
        context.room.engine.restart(context.playerId);
        this.broadcastToast(context.room, { message: 'Neue Lobby erstellt', tone: 'info' });
        this.emitState(context.room);
      }),
    );

    socket.on('disconnect', () => this.handleDisconnect(socket));
  }

  // ---------------------------------------------------------------------------
  // Joining / leaving
  // ---------------------------------------------------------------------------

  private joinRoom(socket: GameSocket, payload: JoinRoomPayload, ack: (result: JoinRoomAck) => void): void {
    if (!payload || typeof payload !== 'object') {
      ack({ ok: false, code: 'INVALID_PAYLOAD', error: 'Ungültige Beitrittsdaten' });
      return;
    }

    const name = sanitizeName(payload.profile?.name);
    if (!name) {
      ack({ ok: false, code: 'INVALID_PAYLOAD', error: 'Bitte einen Namen angeben' });
      return;
    }

    const session = payload.session;
    const sessionRoom =
      session && typeof session.playerId === 'string' && typeof session.token === 'string'
        ? this.findRoomBySession(session.playerId, session.token)
        : undefined;

    const room = sessionRoom ?? this.getOrCreateRoom(payload);
    if (room.emptyTimer) {
      clearTimeout(room.emptyTimer);
      room.emptyTimer = undefined;
    }

    let player =
      (session && room.engine.getPlayer(session.playerId)) ??
      undefined;

    if (session && !player) {
      ack({ ok: false, code: 'SESSION_INVALID', error: 'Sitzung abgelaufen' });
      return;
    }

    // Discord users can rejoin even if local storage was cleared.
    if (!player) {
      const discordId = sanitizeDiscordId(payload.profile?.discordId);
      if (discordId) {
        player = room.engine.state.players.find((candidate) => candidate.discordId === discordId);
      }
    }

    if (!player) {
      if (room.engine.state.phase !== 'lobby') {
        ack({ ok: false, code: 'GAME_IN_PROGRESS', error: 'Die Partie läuft bereits' });
        return;
      }
      if (room.engine.playerCount >= MAX_PLAYERS) {
        ack({ ok: false, code: 'ROOM_FULL', error: 'Der Raum ist voll' });
        return;
      }

      player = room.engine.addPlayer({
        id: randomUUID(),
        name,
        avatarUrl: sanitizeAvatar(payload.profile?.avatarUrl),
        discordId: sanitizeDiscordId(payload.profile?.discordId),
        connected: true,
      });
    } else {
      player.name = name;
      player.avatarUrl = sanitizeAvatar(payload.profile?.avatarUrl);
    }

    const token = randomUUID();
    room.tokens.set(player.id, token);
    room.engine.setConnected(player.id, true);
    this.attachSocket(room, player.id, socket);

    ack({
      ok: true,
      data: { playerId: player.id, token, roomCode: room.code },
    });

    this.broadcastToast(room, { message: `${player.name} ist dabei`, tone: 'info' });
    this.emitState(room);
  }

  private leaveRoom(socket: GameSocket): void {
    const room = this.roomsByCode.get(socket.data.roomCode ?? '');
    const playerId = socket.data.playerId;
    if (!room || !playerId) return;

    const player = room.engine.getPlayer(playerId);
    room.sockets.delete(playerId);
    room.tokens.delete(playerId);
    socket.leave(room.code);
    delete socket.data.roomCode;
    delete socket.data.playerId;

    if (room.engine.state.phase === 'lobby') {
      try {
        room.engine.removePlayer(playerId);
        this.broadcastToast(room, { message: `${player?.name ?? 'Spieler'} hat den Raum verlassen`, tone: 'info' });
      } catch {
        // Player may already be gone.
      }
    } else {
      room.engine.setConnected(playerId, false);
      this.broadcastToast(room, { message: `${player?.name ?? 'Spieler'} ist offline`, tone: 'warning' });
    }

    this.emitState(room);
    this.scheduleCleanup(room);
  }

  private handleDisconnect(socket: GameSocket): void {
    const room = this.roomsByCode.get(socket.data.roomCode ?? '');
    const playerId = socket.data.playerId;
    if (!room || !playerId) return;

    // A newer socket has taken over this player – keep the session alive.
    if (room.sockets.get(playerId)?.id !== socket.id) return;

    const player = room.engine.getPlayer(playerId);
    room.sockets.delete(playerId);
    room.engine.setConnected(playerId, false);

    this.broadcastToast(room, { message: `${player?.name ?? 'Spieler'} ist offline`, tone: 'warning' });
    this.emitState(room);
    this.scheduleCleanup(room);
  }

  private kickPlayer(room: Room, hostId: string, targetId: string): void {
    const target = room.engine.getPlayer(targetId);
    room.engine.kickPlayer(hostId, targetId);

    const targetSocket = room.sockets.get(targetId);
    if (targetSocket) {
      targetSocket.emit('room:kicked', { message: 'Du wurdest vom Host entfernt.' });
      targetSocket.leave(room.code);
      targetSocket.data.roomCode = undefined;
      targetSocket.data.playerId = undefined;
    }
    room.sockets.delete(targetId);
    room.tokens.delete(targetId);

    this.broadcastToast(room, { message: `${target?.name ?? 'Spieler'} wurde entfernt`, tone: 'warning' });
    this.emitState(room);
  }

  // ---------------------------------------------------------------------------
  // Room helpers
  // ---------------------------------------------------------------------------

  private getOrCreateRoom(payload: JoinRoomPayload): Room {
    const instanceId =
      typeof payload.instanceId === 'string' && payload.instanceId.trim()
        ? payload.instanceId.trim().slice(0, 128)
        : null;

    if (instanceId) {
      const existing = this.roomsByInstance.get(instanceId);
      if (existing) return existing;

      let code = codeFromInstanceId(instanceId);
      while (this.roomsByCode.has(code)) code = generateRoomCode();
      return this.createRoom(code, instanceId);
    }

    const requested = normalizeRoomCode(payload.roomCode);
    if (requested) {
      const existing = this.roomsByCode.get(requested);
      if (existing) return existing;
      return this.createRoom(requested, null);
    }

    let code = generateRoomCode();
    while (this.roomsByCode.has(code)) code = generateRoomCode();
    return this.createRoom(code, null);
  }

  private createRoom(code: string, instanceId: string | null): Room {
    const room: Room = {
      code,
      instanceId,
      engine: new WizcordEngine({ roomCode: code }),
      tokens: new Map(),
      sockets: new Map(),
      createdAt: Date.now(),
      gameRecorded: false,
    };

    this.roomsByCode.set(code, room);
    if (instanceId) this.roomsByInstance.set(instanceId, room);
    return room;
  }

  private findRoomBySession(playerId: string, token: string): Room | undefined {
    for (const room of this.roomsByCode.values()) {
      if (room.tokens.get(playerId) === token && room.engine.getPlayer(playerId)) {
        return room;
      }
    }
    return undefined;
  }

  private attachSocket(room: Room, playerId: string, socket: GameSocket): void {
    const previous = room.sockets.get(playerId);
    if (previous && previous.id !== socket.id) {
      previous.emit('game:error', {
        message: 'Diese Sitzung wurde in einem anderen Fenster übernommen.',
        code: 'SESSION_REPLACED',
      });
      previous.leave(room.code);
    }

    room.sockets.set(playerId, socket);
    socket.data.roomCode = room.code;
    socket.data.playerId = playerId;
    socket.join(room.code);
  }

  private requireContext(socket: GameSocket): { room: Room; playerId: string } | null {
    const room = this.roomsByCode.get(socket.data.roomCode ?? '');
    const playerId = socket.data.playerId;
    if (!room || !playerId || !room.engine.getPlayer(playerId)) {
      socket.emit('game:error', { message: 'Du bist keinem Raum beigetreten', code: 'NOT_JOINED' });
      return null;
    }
    return { room, playerId };
  }

  private requireHost(room: Room, playerId: string): void {
    if (room.engine.hostId !== playerId) {
      throw new GameError('Nur der Host darf diese Aktion ausführen', 'NOT_HOST');
    }
  }

  private emitState(room: Room): void {
    if (room.engine.state.phase === 'gameEnd' && !room.gameRecorded) {
      room.gameRecorded = true;
      recordGameHighscores(room.engine.state);
    }

    for (const player of room.engine.state.players) {
      const socket = room.sockets.get(player.id);
      if (!socket?.connected) continue;
      try {
        socket.emit('room:state', room.engine.getClientState(player.id));
      } catch (error) {
        console.error('Failed to build client state', error);
      }
    }

    this.scheduleBots(room);
  }

  /** Drives all bot turns, one delayed action at a time. */
  private scheduleBots(room: Room): void {
    if (room.botTimer) {
      clearTimeout(room.botTimer);
      room.botTimer = undefined;
    }
    if (this.roomsByCode.get(room.code) !== room) return;

    const engine = room.engine;

    // With no humans left, bots still need someone to advance the scoreboard.
    if (!engine.hasConnectedHuman() && engine.state.phase === 'roundEnd') {
      room.botTimer = setTimeout(() => {
        room.botTimer = undefined;
        if (this.roomsByCode.get(room.code) !== room) return;
        try {
          engine.advanceRound();
        } catch {
          // Round already advanced through another event.
        }
        this.emitState(room);
      }, BOT_DELAY_MS);
      room.botTimer.unref?.();
      return;
    }

    if (!engine.isCurrentPlayerBot()) return;

    const trickJustCompleted =
      engine.state.currentTrick.length === 0 &&
      engine.millisSinceTrickComplete() < TRICK_REVEAL_BOT_EXTRA_MS;
    const delay = BOT_DELAY_MS + (trickJustCompleted ? TRICK_REVEAL_BOT_EXTRA_MS : 0);

    room.botTimer = setTimeout(() => {
      room.botTimer = undefined;
      if (this.roomsByCode.get(room.code) !== room) return;
      try {
        if (engine.performBotAction()) this.emitState(room);
      } catch (error) {
        console.error('Bot action failed', error);
      }
    }, delay);
    room.botTimer.unref?.();
  }

  private broadcastToast(room: Room, payload: ToastPayload): void {
    this.io.to(room.code).emit('game:toast', payload);
  }

  private scheduleCleanup(room: Room): void {
    if (room.emptyTimer) clearTimeout(room.emptyTimer);

    room.emptyTimer = setTimeout(() => {
      const stillOnline = room.engine.hasConnectedHuman();
      if (stillOnline) return;

      if (room.botTimer) clearTimeout(room.botTimer);
      room.botTimer = undefined;
      for (const socket of room.sockets.values()) socket.leave(room.code);
      room.sockets.clear();
      room.tokens.clear();
      this.roomsByCode.delete(room.code);
      if (room.instanceId) this.roomsByInstance.delete(room.instanceId);
    }, EMPTY_ROOM_TTL_MS);
    room.emptyTimer.unref?.();
  }

  private safe(socket: GameSocket, action: () => void): void {
    try {
      action();
    } catch (error) {
      if (error instanceof GameError) {
        socket.emit('game:error', { message: error.message, code: error.code });
      } else {
        console.error('Unexpected socket handler error', error);
        socket.emit('game:error', { message: 'Unerwarteter Serverfehler', code: 'INTERNAL' });
      }
    }
  }
}
