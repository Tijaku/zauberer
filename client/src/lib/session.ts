import type { JoinRoomResult } from '@wizcord/shared';

export interface StoredSession extends JoinRoomResult {}

const PREFIX = 'wizcord.session.v1.';

function key(scope: string): string {
  return `${PREFIX}${scope}`;
}

export function loadSession(scope: string): StoredSession | null {
  try {
    const raw = window.localStorage.getItem(key(scope));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredSession>;
    if (
      typeof parsed.playerId === 'string' &&
      typeof parsed.token === 'string' &&
      typeof parsed.roomCode === 'string'
    ) {
      return parsed as StoredSession;
    }
  } catch {
    // Ignore invalid or unavailable storage.
  }
  return null;
}

export function saveSession(scope: string, session: StoredSession): void {
  try {
    window.localStorage.setItem(key(scope), JSON.stringify(session));
  } catch {
    // Ignore storage errors.
  }
}

export function clearSession(scope: string): void {
  try {
    window.localStorage.removeItem(key(scope));
  } catch {
    // Ignore storage errors.
  }
}

export function roomCodeFromQuery(): string | null {
  const code = new URLSearchParams(window.location.search).get('room');
  return code && /^[A-Za-z0-9]{3,8}$/.test(code) ? code.toUpperCase() : null;
}

export function writeRoomCodeToQuery(code: string): void {
  const url = new URL(window.location.href);
  url.searchParams.set('room', code);
  window.history.replaceState({}, '', url.toString());
}
