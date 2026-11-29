import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  ClientGameState,
  JoinRoomPayload,
  JoinRoomResult,
  LobbySettings,
  Suit,
  ToastPayload,
  ToastTone,
} from '@wizcord/shared';
import type { AppContext } from '../lib/discord';
import { clearSession, loadSession, roomCodeFromQuery, saveSession, writeRoomCodeToQuery } from '../lib/session';
import { createGameSocket, type GameSocket } from '../lib/socket';

export interface Toast extends ToastPayload {
  id: number;
  tone: ToastTone;
}

export interface GameActions {
  updateSettings: (settings: Partial<LobbySettings>) => void;
  start: () => void;
  addBot: () => void;
  chooseTrump: (suit: Suit) => void;
  bid: (bid: number) => void;
  playCard: (cardId: string) => void;
  advance: () => void;
  restart: () => void;
  kick: (playerId: string) => void;
  leave: () => void;
  retry: () => void;
}

export interface GameSessionResult {
  state: ClientGameState | null;
  connected: boolean;
  status: 'connecting' | 'ready' | 'error';
  error: string | null;
  session: JoinRoomResult | null;
  toasts: Toast[];
  dismissToast: (id: number) => void;
  actions: GameActions;
}

interface Options {
  context: AppContext;
  roomCode: string | null;
  onExit: () => void;
}

let toastId = 0;

export function useGameSession({ context, roomCode, onExit }: Options): GameSessionResult {
  const [state, setState] = useState<ClientGameState | null>(null);
  const [connected, setConnected] = useState(false);
  const [status, setStatus] = useState<'connecting' | 'ready' | 'error'>('connecting');
  const [error, setError] = useState<string | null>(null);
  const [session, setSession] = useState<JoinRoomResult | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);

  const socketRef = useRef<GameSocket | null>(null);
  const joinRef = useRef<(allowSession: boolean) => void>(() => {});
  const onExitRef = useRef(onExit);
  onExitRef.current = onExit;
  const scope = context.instanceId ?? roomCode ?? 'mock';

  const pushToast = useCallback((payload: ToastPayload) => {
    const id = ++toastId;
    setToasts((current) => [...current.slice(-3), { ...payload, id, tone: payload.tone ?? 'info' }]);
    window.setTimeout(() => {
      setToasts((current) => current.filter((toast) => toast.id !== id));
    }, 4200);
  }, []);

  const dismissToast = useCallback((id: number) => {
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);

  useEffect(() => {
    const socket = createGameSocket();
    socketRef.current = socket;
    setStatus('connecting');
    setError(null);

    const join = (allowSession: boolean) => {
      const stored = allowSession ? loadSession(scope) : null;
      const payload: JoinRoomPayload = {
        profile: context.profile,
        instanceId: context.instanceId,
        roomCode: context.instanceId
          ? stored?.roomCode ?? null
          : roomCode ?? stored?.roomCode ?? roomCodeFromQuery(),
        session: stored ? { playerId: stored.playerId, token: stored.token } : null,
      };

      socket.emit('room:join', payload, (ack) => {
        if (!ack.ok) {
          if (ack.code === 'SESSION_INVALID' && allowSession) {
            clearSession(scope);
            join(false);
            return;
          }
          setStatus('error');
          setError(ack.error);
          return;
        }

        saveSession(scope, ack.data);
        saveSession(context.instanceId ?? ack.data.roomCode, ack.data);
        if (!context.instanceId) writeRoomCodeToQuery(ack.data.roomCode);
        setSession(ack.data);
        setStatus('ready');
        setError(null);
      });
    };
    joinRef.current = join;

    socket.on('connect', () => {
      setConnected(true);
      join(true);
    });
    socket.on('disconnect', () => setConnected(false));
    socket.on('connect_error', (cause) => {
      setConnected(false);
      setStatus('error');
      setError(`Verbindung fehlgeschlagen: ${cause.message}`);
    });
    socket.on('room:state', (nextState) => {
      setState(nextState);
      setStatus('ready');
    });
    socket.on('game:toast', pushToast);
    socket.on('game:error', (payload) => {
      pushToast({ message: payload.message, tone: 'warning' });
    });
    socket.on('room:kicked', (payload) => {
      setStatus('error');
      setError(payload.message);
      onExitRef.current();
    });

    socket.connect();

    return () => {
      socket.removeAllListeners();
      socket.disconnect();
      socketRef.current = null;
    };
  }, [context, roomCode, scope, pushToast]);

  const actions: GameActions = {
    updateSettings: (settings) => socketRef.current?.emit('lobby:updateSettings', settings),
    start: () => socketRef.current?.emit('lobby:start'),
    addBot: () => socketRef.current?.emit('lobby:addBot'),
    chooseTrump: (suit) => socketRef.current?.emit('game:chooseTrump', suit),
    bid: (bid) => socketRef.current?.emit('game:bid', bid),
    playCard: (cardId) => socketRef.current?.emit('game:playCard', cardId),
    advance: () => socketRef.current?.emit('game:advance'),
    restart: () => socketRef.current?.emit('game:restart'),
    kick: (playerId) => socketRef.current?.emit('lobby:kick', playerId),
    leave: () => {
      socketRef.current?.emit('room:leave');
      socketRef.current?.disconnect();
      clearSession(scope);
      setStatus('error');
      setError('Du hast den Raum verlassen.');
      onExitRef.current();
    },
    retry: () => {
      setStatus('connecting');
      setError(null);
      joinRef.current(true);
    },
  };

  return { state, connected, status, error, session, toasts, dismissToast, actions };
}
