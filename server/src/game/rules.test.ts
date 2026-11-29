import { describe, expect, it } from 'vitest';
import type { Card, JesterCard, NumberCard, PlayedCard, WizardCard } from '@wizcord/shared';
import {
  calculateScore,
  determineTrickWinner,
  forbiddenBidFor,
  isLegalCard,
  isPlusMinusOneViolation,
  resolveTrumpCard,
} from './rules.js';

const number = (suit: NumberCard['suit'], value: number): NumberCard => ({
  id: `${suit}-${value}`,
  kind: 'number',
  suit,
  value,
});
const wizard = (id = 'wizard-1'): WizardCard => ({ id, kind: 'wizard', suit: null, value: 14 });
const jester = (id = 'jester-1'): JesterCard => ({ id, kind: 'jester', suit: null, value: 0 });
const played = (playerId: string, card: Card): PlayedCard => ({ playerId, card });

describe('resolveTrumpCard', () => {
  it('uses the suit of a coloured card', () => {
    expect(resolveTrumpCard(number('green', 7))).toEqual({ kind: 'suit', suit: 'green' });
  });

  it('means no trump for a jester', () => {
    expect(resolveTrumpCard(jester())).toEqual({ kind: 'none' });
  });

  it('lets the dealer choose after a wizard', () => {
    expect(resolveTrumpCard(wizard())).toEqual({ kind: 'choose' });
  });

  it('means no trump when there is no remaining card (last round)', () => {
    expect(resolveTrumpCard(null)).toEqual({ kind: 'none' });
  });
});

describe('follow suit validation', () => {
  const context = {
    hand: [number('red', 3), number('blue', 9), wizard(), jester()],
    leadSuit: 'red' as const,
    followSuitActive: true,
  };

  it('requires the led suit when possible', () => {
    expect(isLegalCard(number('red', 3), context)).toBe(true);
    expect(isLegalCard(number('blue', 9), context)).toBe(false);
  });

  it('always allows wizards and jesters', () => {
    expect(isLegalCard(wizard(), context)).toBe(true);
    expect(isLegalCard(jester(), context)).toBe(true);
  });

  it('allows any card if the led suit is not held', () => {
    expect(isLegalCard(number('blue', 9), { ...context, hand: [number('blue', 9)] })).toBe(true);
  });

  it('allows any card when a wizard was played before a colour', () => {
    expect(isLegalCard(number('blue', 9), { ...context, followSuitActive: false })).toBe(true);
  });

  it('does not force a suit when no colour has been led', () => {
    expect(isLegalCard(number('blue', 9), { ...context, leadSuit: null })).toBe(true);
  });
});

describe('determineTrickWinner', () => {
  it('gives the trick to the first wizard, even with several wizards', () => {
    const trick = [
      played('p1', number('red', 13)),
      played('p2', wizard('wizard-1')),
      played('p3', wizard('wizard-2')),
    ];

    expect(determineTrickWinner(trick, 'red', 'red')).toBe('p2');
  });

  it('lets a wizard beat the highest trump', () => {
    const trick = [
      played('p1', number('blue', 13)),
      played('p2', wizard()),
    ];

    expect(determineTrickWinner(trick, 'blue', 'blue')).toBe('p2');
  });

  it('uses the highest trump before the highest card of the led suit', () => {
    const trick = [
      played('p1', number('red', 13)),
      played('p2', number('blue', 12)),
      played('p3', number('blue', 3)),
    ];

    expect(determineTrickWinner(trick, 'blue', 'red')).toBe('p2');
  });

  it('uses the highest card of the led suit when there is no trump', () => {
    const trick = [
      played('p1', number('green', 9)),
      played('p2', jester()),
      played('p3', number('green', 11)),
    ];

    expect(determineTrickWinner(trick, null, 'green')).toBe('p3');
  });

  it('gives the trick to the first jester when only jesters are played', () => {
    const trick = [played('p1', jester('jester-1')), played('p2', jester('jester-2'))];

    expect(determineTrickWinner(trick, 'red', null)).toBe('p1');
  });

  it('returns null for an empty trick', () => {
    expect(determineTrickWinner([], null, null)).toBeNull();
  });
});

describe('calculateScore', () => {
  it('rewards an exact bid with 20 plus 10 per trick', () => {
    expect(calculateScore(0, 0)).toBe(20);
    expect(calculateScore(3, 3)).toBe(50);
  });

  it('penalises a wrong bid with 10 per point of difference', () => {
    expect(calculateScore(0, 2)).toBe(-20);
    expect(calculateScore(4, 1)).toBe(-30);
  });
});

describe('plus/minus one rule', () => {
  it('detects a forbidden total', () => {
    expect(isPlusMinusOneViolation([1, 2, 3], 6, true)).toBe(true);
    expect(isPlusMinusOneViolation([1, 2, 2], 6, true)).toBe(false);
    expect(isPlusMinusOneViolation([1, 2, 3], 6, false)).toBe(false);
    expect(isPlusMinusOneViolation([1, null, 3], 6, true)).toBe(false);
  });

  it('computes the forbidden bid for the last bidder', () => {
    expect(forbiddenBidFor([1, 2, null], 2, 6, true)).toBe(3);
    expect(forbiddenBidFor([1, 2, null], 2, 5, true)).toBe(2);
    expect(forbiddenBidFor([3, null, 3], 1, 4, true)).toBeNull();
  });
});
