import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { GameState } from '@wizcord/shared';
import { WizcordEngine } from './game/WizcordEngine.js';

const tempDir = mkdtempSync(join(tmpdir(), 'wizcord-highscores-'));
vi.stubEnv('WIZCORD_DATA_DIR', tempDir);

const { buildHighscoreEntries, listHighscores, recordGameHighscores } = await import('./highscores.js');

function finishedGame(): GameState {
  const engine = new WizcordEngine({
    roomCode: 'TEST01',
    players: [
      { id: 'p1', name: 'Merlin', avatarUrl: 'https://cdn.discordapp.com/avatar.png' },
      { id: 'b1', name: 'Bot 1', isBot: true },
      { id: 'p3', name: 'Gandalf' },
    ],
  });
  engine.state.round = 15;
  engine.state.gameResult = {
    winners: ['p1'],
    standings: [
      { playerId: 'p1', score: 340, rank: 1 },
      { playerId: 'p3', score: 120, rank: 2 },
      { playerId: 'b1', score: 999, rank: 0 },
    ],
  };
  return engine.state;
}

beforeEach(() => {
  rmSync(join(tempDir, 'highscores.json'), { force: true });
});

afterAll(() => {
  vi.unstubAllEnvs();
  rmSync(tempDir, { recursive: true, force: true });
});

describe('highscores', () => {
  it('records humans only, with game metadata and an ISO date', () => {
    const endedAt = new Date('2026-11-21T12:00:00.000Z');
    const entries = buildHighscoreEntries(finishedGame(), endedAt);

    expect(entries).toHaveLength(2);
    expect(entries.map((entry) => entry.playerName)).toEqual(['Merlin', 'Gandalf']);
    expect(entries[0]).toMatchObject({
      score: 340,
      avatarUrl: 'https://cdn.discordapp.com/avatar.png',
      playerCount: 3,
      roundsPlayed: 15,
      date: endedAt.toISOString(),
    });
    expect(entries[0]?.id).toBeTruthy();
  });

  it('creates the JSON file on demand and keeps entries sorted by score', () => {
    expect(listHighscores()).toEqual([]);

    recordGameHighscores(finishedGame(), new Date('2026-11-20T12:00:00.000Z'));

    const lower = finishedGame();
    lower.gameResult!.standings[0] = { playerId: 'p1', score: 55, rank: 2 };
    recordGameHighscores(lower, new Date('2026-11-21T12:00:00.000Z'));

    expect(listHighscores().map((entry) => entry.score)).toEqual([340, 120, 120, 55]);
  });
});
