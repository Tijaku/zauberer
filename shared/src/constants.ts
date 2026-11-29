import type { LobbySettings, Suit } from './types.js';

export const MIN_PLAYERS = 3;
export const MAX_PLAYERS = 6;
export const DECK_SIZE = 60;

export const SUITS = ['red', 'yellow', 'green', 'blue'] as const satisfies readonly Suit[];

export const SUIT_LABELS: Record<Suit, string> = {
  red: 'Rot',
  yellow: 'Gelb',
  green: 'Grün',
  blue: 'Blau',
};

export const DEFAULT_SETTINGS: LobbySettings = {
  plusMinusOne: false,
  plusMinusOneScope: 'lastRound',
  hiddenBids: false,
};

export function maxRoundsFor(playerCount: number): number {
  return Math.floor(DECK_SIZE / playerCount);
}

export function isSuit(value: unknown): value is Suit {
  return typeof value === 'string' && (SUITS as readonly string[]).includes(value);
}
