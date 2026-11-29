import { describe, expect, it } from 'vitest';
import type { Card, NumberCard } from '@wizcord/shared';
import { chooseBotBid, chooseBotCard, chooseBotTrump, type BotCardContext } from './bots.js';
import { createDeck } from './cards.js';

const number = (suit: NumberCard['suit'], value: number): NumberCard => ({
  id: `${suit}-${value}`,
  kind: 'number',
  suit,
  value,
});
const card = (id: string): Card => {
  const found = createDeck().find((candidate) => candidate.id === id);
  if (!found) throw new Error(`Unknown card ${id}`);
  return found;
};

function cardContext(overrides: Partial<BotCardContext> = {}): BotCardContext {
  return {
    hand: [],
    legalCardIds: [],
    currentTrick: [],
    trumpSuit: null,
    leadSuit: null,
    botId: 'bot',
    needTrick: false,
    mustWin: false,
    isLastToPlay: false,
    ...overrides,
  };
}

describe('chooseBotBid', () => {
  it('estimates from wizards and high cards within the allowed range', () => {
    expect(
      chooseBotBid({
        hand: [card('wizard-1'), card('wizard-2'), card('red-13'), card('jester-1')],
        cardsThisRound: 4,
        trumpSuit: null,
        bids: [null, null],
        bidderIndex: 0,
        plusMinusOneActive: false,
      }),
    ).toBe(3);
  });

  it('avoids the forbidden sum for the last bidder', () => {
    expect(
      chooseBotBid({
        hand: [card('wizard-1')],
        cardsThisRound: 2,
        trumpSuit: null,
        bids: [1, null],
        bidderIndex: 1,
        plusMinusOneActive: true,
      }),
    ).toBe(0);
  });
});

describe('chooseBotTrump', () => {
  it('picks the suit with the most valuable cards', () => {
    expect(chooseBotTrump([number('red', 13), number('red', 12), number('blue', 2)])).toBe('red');
  });
});

describe('chooseBotCard', () => {
  it('throws a low card away when the bid is already reached', () => {
    const hand = [card('jester-1'), number('red', 3), number('blue', 10)];
    const result = chooseBotCard(
      cardContext({
        hand,
        legalCardIds: hand.map((c) => c.id),
        currentTrick: [{ playerId: 'p1', card: number('red', 13) }],
        leadSuit: 'red',
      }),
    );

    expect(result).toBe('jester-1');
  });

  it('wins with the cheapest sufficient card when it needs a trick', () => {
    const hand = [number('red', 3), number('red', 9), card('wizard-1'), card('jester-1')];
    const result = chooseBotCard(
      cardContext({
        hand,
        legalCardIds: hand.map((c) => c.id),
        currentTrick: [{ playerId: 'p1', card: number('red', 5) }],
        leadSuit: 'red',
        needTrick: true,
      }),
    );

    expect(result).toBe('red-9');
  });

  it('leads with a high coloured card and saves the wizard', () => {
    const hand = [card('wizard-1'), number('red', 13), card('jester-1')];
    const result = chooseBotCard(
      cardContext({
        hand,
        legalCardIds: hand.map((c) => c.id),
        needTrick: true,
      }),
    );

    expect(result).toBe('red-13');
  });

  it('uses the wizard when every remaining trick is needed', () => {
    const hand = [card('wizard-1'), number('red', 13), card('jester-1')];
    const result = chooseBotCard(
      cardContext({
        hand,
        legalCardIds: hand.map((c) => c.id),
        needTrick: true,
        mustWin: true,
      }),
    );

    expect(result).toBe('wizard-1');
  });

  it('only returns legal cards when follow suit applies', () => {
    const hand = [number('red', 3), number('blue', 9)];
    const result = chooseBotCard(
      cardContext({
        hand,
        legalCardIds: ['red-3'],
        currentTrick: [{ playerId: 'p1', card: number('red', 8) }],
        leadSuit: 'red',
        needTrick: true,
      }),
    );

    expect(result).toBe('red-3');
  });
});
