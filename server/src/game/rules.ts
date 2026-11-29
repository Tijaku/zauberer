import { isSuit } from '@wizcord/shared';
import type { Card, PlayedCard, Suit } from '@wizcord/shared';
import { isNumberCard } from './cards.js';

export type TrumpResolution =
  | { kind: 'suit'; suit: Suit }
  | { kind: 'none' }
  | { kind: 'choose' };

/** The exposed top card decides the trump for the current round. */
export function resolveTrumpCard(card: Card | null): TrumpResolution {
  if (!card) return { kind: 'none' };
  if (card.kind === 'number') return { kind: 'suit', suit: card.suit };
  if (card.kind === 'wizard') return { kind: 'choose' };
  return { kind: 'none' };
}

export interface FollowSuitContext {
  hand: readonly Card[];
  leadSuit: Suit | null;
  followSuitActive: boolean;
}

/**
 * Wizards and jesters are always legal. A coloured card may only be played if
 * the player cannot serve the led suit. If a wizard was played before the
 * first coloured card, there is no suit to follow for the rest of the trick.
 */
export function isLegalCard(card: Card, context: FollowSuitContext): boolean {
  if (context.leadSuit === null || !context.followSuitActive) return true;
  if (card.kind !== 'number') return true;

  const canFollow = context.hand.some(
    (held) => isNumberCard(held) && held.suit === context.leadSuit,
  );

  if (!canFollow) return true;
  return card.suit === context.leadSuit;
}

export function legalCardIds(hand: readonly Card[], context: FollowSuitContext): string[] {
  return hand.filter((card) => isLegalCard(card, context)).map((card) => card.id);
}

function highestCard(cards: PlayedCard[]): PlayedCard | undefined {
  return cards.reduce<PlayedCard | undefined>((best, current) => {
    if (!best) return current;
    return current.card.value > best.card.value ? current : best;
  }, undefined);
}

/**
 * Winner priority: first wizard, highest trump, highest led suit, first jester.
 * Returns null for an empty trick.
 */
export function determineTrickWinner(
  trick: readonly PlayedCard[],
  trumpSuit: Suit | null,
  leadSuit: Suit | null,
): string | null {
  if (trick.length === 0) return null;

  const firstWizard = trick.find((played) => played.card.kind === 'wizard');
  if (firstWizard) return firstWizard.playerId;

  if (trumpSuit !== null) {
    const trumps = trick.filter(
      (played) => isNumberCard(played.card) && played.card.suit === trumpSuit,
    );
    const highestTrump = highestCard(trumps);
    if (highestTrump) return highestTrump.playerId;
  }

  if (leadSuit !== null) {
    const led = trick.filter(
      (played) => isNumberCard(played.card) && played.card.suit === leadSuit,
    );
    const highestLed = highestCard(led);
    if (highestLed) return highestLed.playerId;
  }

  const firstJester = trick.find((played) => played.card.kind === 'jester');
  if (firstJester) return firstJester.playerId;

  // Defensive fallback; valid Wizcord tricks always reach one of the cases above.
  return trick[0]!.playerId;
}

export function calculateScore(bid: number, tricks: number): number {
  return bid === tricks ? 20 + 10 * tricks : -10 * Math.abs(bid - tricks);
}

export function isPlusMinusOneViolation(
  bids: readonly (number | null)[],
  trickCount: number,
  active: boolean,
): boolean {
  if (!active || bids.some((bid) => bid === null)) return false;
  const sum = bids.reduce<number>((total, bid) => total + (bid ?? 0), 0);
  return sum === trickCount;
}

/** The bid that would complete a forbidden total, for UI hints. */
export function forbiddenBidFor(
  bids: readonly (number | null)[],
  bidderIndex: number,
  trickCount: number,
  active: boolean,
): number | null {
  if (!active || bids[bidderIndex] !== null) return null;

  const others = bids.filter((_, index) => index !== bidderIndex);
  if (others.some((bid) => bid === null)) return null;

  const sumOfOthers = others.reduce<number>((total, bid) => total + (bid ?? 0), 0);
  const forbidden = trickCount - sumOfOthers;
  return forbidden >= 0 && forbidden <= trickCount ? forbidden : null;
}

export function isValidSuit(value: unknown): value is Suit {
  return isSuit(value);
}
