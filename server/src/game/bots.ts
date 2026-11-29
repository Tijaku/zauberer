import { SUITS } from '@wizcord/shared';
import type { Card, PlayedCard, Suit } from '@wizcord/shared';
import { isNumberCard } from './cards.js';
import { determineTrickWinner, forbiddenBidFor } from './rules.js';

export interface BotBidContext {
  hand: readonly Card[];
  cardsThisRound: number;
  trumpSuit: Suit | null;
  bids: readonly (number | null)[];
  bidderIndex: number;
  plusMinusOneActive: boolean;
}

/** Estimates a sensible bid from wizards, trumps and high cards. */
export function chooseBotBid(context: BotBidContext): number {
  let strength = 0;

  for (const card of context.hand) {
    if (card.kind === 'wizard') {
      strength += 1;
      continue;
    }
    if (!isNumberCard(card)) continue;

    if (context.trumpSuit && card.suit === context.trumpSuit) {
      strength += card.value >= 10 ? 1 : 0.25;
    } else if (card.value === 13) {
      strength += 0.75;
    } else if (card.value >= 11) {
      strength += 0.35;
    }
  }

  let bid = Math.min(context.cardsThisRound, Math.max(0, Math.round(strength)));

  // The bot must not make the forbidden sum when plus/minus-one applies.
  const forbidden = forbiddenBidFor(
    context.bids,
    context.bidderIndex,
    context.cardsThisRound,
    context.plusMinusOneActive,
  );
  if (bid === forbidden) {
    const lower = bid - 1;
    bid = lower >= 0 ? lower : Math.min(context.cardsThisRound, bid + 1);
  }

  return bid;
}

/** Dealer-bot picks the suit it holds strongest. */
export function chooseBotTrump(hand: readonly Card[]): Suit {
  const totals: Record<Suit, number> = { red: 0, yellow: 0, green: 0, blue: 0 };

  for (const card of hand) {
    if (isNumberCard(card)) {
      totals[card.suit] += card.value / 13 + 0.2;
    }
  }

  return SUITS.reduce((best, suit) => (totals[suit] > totals[best] ? suit : best), SUITS[0]);
}

export interface BotCardContext {
  hand: readonly Card[];
  legalCardIds: readonly string[];
  currentTrick: readonly PlayedCard[];
  trumpSuit: Suit | null;
  leadSuit: Suit | null;
  botId: string;
  /** The bot still needs at least one more trick to reach its bid. */
  needTrick: boolean;
  /** Every remaining trick must be won to reach the bid. */
  mustWin: boolean;
  /** The bot plays the last card of the current trick. */
  isLastToPlay: boolean;
}

function strength(card: Card, trumpSuit: Suit | null, leadSuit: Suit | null): number {
  if (card.kind === 'wizard') return 1000;
  if (card.kind === 'jester') return -10;

  let value = card.value;
  if (trumpSuit && card.suit === trumpSuit) value += 200;
  if (leadSuit && card.suit === leadSuit) value += 40;
  return value;
}

/** Cheap approximation of the trick winner before all cards are played. */
function wouldWin(card: Card, context: BotCardContext): boolean {
  if (context.currentTrick.some((played) => played.card.kind === 'wizard')) return false;

  if (context.isLastToPlay) {
    return (
      determineTrickWinner(
        [...context.currentTrick, { playerId: context.botId, card }],
        context.trumpSuit,
        context.leadSuit,
      ) === context.botId
    );
  }

  const bestPlayed = context.currentTrick.reduce(
    (best, played) =>
      Math.max(best, strength(played.card, context.trumpSuit, context.leadSuit)),
    -Infinity,
  );
  return strength(card, context.trumpSuit, context.leadSuit) > bestPlayed;
}

/** Chooses a legal card: try to win when behind, dump low cards when satisfied. */
export function chooseBotCard(context: BotCardContext): string {
  const legal = context.hand.filter((card) => context.legalCardIds.includes(card.id));
  const pool = legal.length > 0 ? legal : context.hand;
  if (pool.length === 0) throw new Error('Bot has no cards to play');

  const ranked = [...pool].sort(
    (left, right) =>
      strength(left, context.trumpSuit, context.leadSuit) -
      strength(right, context.trumpSuit, context.leadSuit),
  );
  const weakest = ranked[0]!;
  const strongest = ranked[ranked.length - 1]!;

  // Leading a trick: save wizards unless every remaining trick is needed.
  if (context.currentTrick.length === 0) {
    if (context.mustWin) return strongest.id;
    if (context.needTrick) {
      const coloured = ranked.filter((card) => card.kind === 'number');
      return (coloured.length > 0 ? coloured[coloured.length - 1]! : strongest).id;
    }
    return weakest.id;
  }

  if (context.needTrick) {
    const winners = ranked.filter((card) => wouldWin(card, context));
    // Prefer the cheapest winner and keep wizards back if another card suffices.
    return (winners.find((card) => card.kind !== 'wizard') ?? winners[0] ?? weakest).id;
  }

  const losers = ranked.filter((card) => !wouldWin(card, context));
  return (losers[0] ?? weakest).id;
}
