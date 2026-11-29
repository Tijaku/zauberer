import { SUITS } from '@wizcord/shared';
import type { Card, NumberCard, Suit } from '@wizcord/shared';

/** Generates the complete 60-card Wizcord deck. */
export function createDeck(): Card[] {
  const cards: Card[] = [];

  for (const suit of SUITS) {
    for (let value = 1; value <= 13; value += 1) {
      cards.push({ id: `${suit}-${value}`, kind: 'number', suit, value });
    }
  }

  for (let index = 1; index <= 4; index += 1) {
    cards.push({ id: `wizard-${index}`, kind: 'wizard', suit: null, value: 14 });
  }

  for (let index = 1; index <= 4; index += 1) {
    cards.push({ id: `jester-${index}`, kind: 'jester', suit: null, value: 0 });
  }

  return cards;
}

/** Fisher-Yates shuffle that does not mutate its input. */
export function shuffle<T>(items: readonly T[], rng: () => number = Math.random): T[] {
  const result = [...items];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const swapWith = Math.floor(rng() * (index + 1));
    const current = result[index]!;
    result[index] = result[swapWith]!;
    result[swapWith] = current;
  }
  return result;
}

export function isNumberCard(card: Card): card is NumberCard {
  return card.kind === 'number';
}

const KIND_ORDER: Record<Card['kind'], number> = {
  jester: 0,
  number: 1,
  wizard: 2,
};

const SUIT_ORDER: Record<Suit, number> = { red: 0, yellow: 1, green: 2, blue: 3 };

/** Stable display order: jesters, then coloured cards, then wizards. */
export function sortCards(cards: readonly Card[]): Card[] {
  return [...cards].sort((left, right) => {
    const byKind = KIND_ORDER[left.kind] - KIND_ORDER[right.kind];
    if (byKind !== 0) return byKind;

    if (left.kind === 'number' && right.kind === 'number') {
      const bySuit = SUIT_ORDER[left.suit] - SUIT_ORDER[right.suit];
      if (bySuit !== 0) return bySuit;
      return left.value - right.value;
    }

    return left.id.localeCompare(right.id);
  });
}
