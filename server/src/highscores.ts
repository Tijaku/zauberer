import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { GameState, HighscoreEntry } from '@wizcord/shared';

/** Defaults to server/data/; overridable for isolated tests and deployments. */
const DATA_DIR = process.env.WIZCORD_DATA_DIR
  ? resolve(process.env.WIZCORD_DATA_DIR)
  : fileURLToPath(new URL('../data/', import.meta.url));
const HIGHSCORES_FILE = join(DATA_DIR, 'highscores.json');
/** More than enough for the Top 10 board while keeping the file small. */
export const MAX_STORED_HIGHSCORES = 50;

function numberOr(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function parseEntries(raw: unknown): HighscoreEntry[] {
  if (!Array.isArray(raw)) return [];

  return raw
    .filter((entry): entry is Record<string, unknown> => Boolean(entry) && typeof entry === 'object')
    .map((entry) => ({
      id: typeof entry.id === 'string' && entry.id ? entry.id : randomUUID(),
      playerName:
        typeof entry.playerName === 'string' && entry.playerName.trim()
          ? entry.playerName.slice(0, 24)
          : 'Unbekannt',
      avatarUrl: typeof entry.avatarUrl === 'string' ? entry.avatarUrl : null,
      score: numberOr(entry.score, 0),
      playerCount: numberOr(entry.playerCount, 0),
      roundsPlayed: numberOr(entry.roundsPlayed, 0),
      date: typeof entry.date === 'string' ? entry.date : new Date(0).toISOString(),
    }))
    .sort(compareEntries)
    .slice(0, MAX_STORED_HIGHSCORES);
}

function compareEntries(left: HighscoreEntry, right: HighscoreEntry): number {
  return right.score - left.score || left.date.localeCompare(right.date);
}

/** Reads the persisted board. Missing or broken files simply mean "no records yet". */
export function listHighscores(): HighscoreEntry[] {
  if (!existsSync(HIGHSCORES_FILE)) return [];
  try {
    return parseEntries(JSON.parse(readFileSync(HIGHSCORES_FILE, 'utf8')) as unknown);
  } catch (error) {
    console.error('Highscores konnten nicht gelesen werden', error);
    return [];
  }
}

function writeHighscores(entries: HighscoreEntry[]): void {
  mkdirSync(dirname(HIGHSCORES_FILE), { recursive: true });
  writeFileSync(HIGHSCORES_FILE, `${JSON.stringify(entries, null, 2)}\n`, 'utf8');
}

/**
 * One entry per human player of a finished game. Bots are deliberately excluded
 * so bot matches cannot pollute the all-time rankings.
 */
export function buildHighscoreEntries(state: GameState, endedAt = new Date()): HighscoreEntry[] {
  const standings = state.gameResult?.standings ?? [];
  return state.players
    .filter((player) => !player.isBot && player.name.trim().length > 0)
    .map((player) => ({
      id: randomUUID(),
      playerName: player.name,
      avatarUrl: player.avatarUrl ?? null,
      score: standings.find((standing) => standing.playerId === player.id)?.score ?? 0,
      playerCount: state.players.length,
      roundsPlayed: state.round,
      date: endedAt.toISOString(),
    }));
}

/** Adds a finished game's human players and persists the sorted board. */
export function recordGameHighscores(state: GameState, endedAt = new Date()): HighscoreEntry[] {
  const entries = buildHighscoreEntries(state, endedAt);
  if (entries.length === 0) return listHighscores();

  const combined = [...entries, ...listHighscores()]
    .sort(compareEntries)
    .slice(0, MAX_STORED_HIGHSCORES);

  try {
    writeHighscores(combined);
  } catch (error) {
    console.error('Highscores konnten nicht gespeichert werden', error);
  }
  return combined;
}
