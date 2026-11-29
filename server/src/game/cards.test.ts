import { describe, expect, it } from 'vitest';
import { createDeck, shuffle, sortCards } from './cards.js';

describe('createDeck', () => {
  it('creates exactly 60 unique cards', () => {
    const deck = createDeck();

    expect(deck).toHaveLength(60);
    expect(new Set(deck.map((card) => card.id)).size).toBe(60);
  });

  it('contains 52 coloured cards, 4 wizards and 4 jesters', () => {
    const deck = createDeck();

    expect(deck.filter((card) => card.kind === 'number')).toHaveLength(52);
    expect(deck.filter((card) => card.kind === 'wizard')).toHaveLength(4);
    expect(deck.filter((card) => card.kind === 'jester')).toHaveLength(4);
    expect(deck.filter((card) => card.kind === 'wizard').every((card) => card.value === 14)).toBe(true);
    expect(deck.filter((card) => card.kind === 'jester').every((card) => card.value === 0)).toBe(true);
  });

  it('has values 1 to 13 in every suit', () => {
    const deck = createDeck();

    for (const suit of ['red', 'yellow', 'green', 'blue'] as const) {
      const values = deck
        .filter((card) => card.kind === 'number' && card.suit === suit)
        .map((card) => card.value)
        .sort((left, right) => left - right);

      expect(values).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13]);
    }
  });
});

describe('shuffle', () => {
  it('is deterministic for a given rng and does not mutate the input', () => {
    const source = createDeck();
    const rngValues = [0.9, 0.1, 0.5, 0.2, 0.7];
    let call = 0;
    const rng = () => rngValues[call++ % rngValues.length] ?? 0.5;

    const first = shuffle(source, rng);
    call = 0;
    const second = shuffle(source, rng);

    expect(first).toEqual(second);
    expect(first).not.toBe(source);
    expect(source[0]?.id).toBe('red-1');
  });
});

describe('sortCards', () => {
  it('sorts jesters first, coloured cards by suit/value, wizards last', () => {
    const deck = createDeck();
    const subset = [
      deck.find((card) => card.id === 'wizard-1')!,
      deck.find((card) => card.id === 'blue-2')!,
      deck.find((card) => card.id === 'jester-1')!,
      deck.find((card) => card.id === 'red-13')!,
    ];

    expect(sortCards(subset).map((card) => card.id)).toEqual([
      'jester-1',
      'red-13',
      'blue-2',
      'wizard-1',
    ]);
  });
});
