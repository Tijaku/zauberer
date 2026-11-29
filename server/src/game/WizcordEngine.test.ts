import { describe, expect, it } from 'vitest';
import type { Card, NumberCard } from '@wizcord/shared';
import { createDeck } from './cards.js';
import {
  GameError,
  WizcordEngine,
  type PlayerInput,
  type WizcordEngineOptions,
} from './WizcordEngine.js';

const playerInputs: PlayerInput[] = [
  { id: 'p1', name: 'Merlin', connected: true },
  { id: 'p2', name: 'Morgana', connected: true },
  { id: 'p3', name: 'Gandalf', connected: true },
];

function makeEngine(overrides: Partial<WizcordEngineOptions> = {}): WizcordEngine {
  return new WizcordEngine({
    roomCode: 'TEST01',
    hostId: 'p1',
    players: playerInputs.map((player) => ({ ...player })),
    rng: () => 0,
    ...overrides,
  });
}

function card(id: string): Card {
  const found = createDeck().find((candidate) => candidate.id === id);
  if (!found) throw new Error(`Unknown test card ${id}`);
  return found;
}

function number(suit: NumberCard['suit'], value: number): NumberCard {
  return { id: `${suit}-${value}`, kind: 'number', suit, value };
}

function wizard(): Card {
  return card('wizard-1');
}

function jester(): Card {
  return card('jester-1');
}

/** Puts the wanted first cards at the end so pop() deals them to p1,p2,p3. */
function arrangedDeck(trumpId: string, firstCards: [string, string, string]): Card[] {
  const used = [trumpId, ...firstCards];
  const filler = createDeck().filter((candidate) => !used.includes(candidate.id));
  return [
    ...filler,
    card(trumpId),
    card(firstCards[2]!),
    card(firstCards[1]!),
    card(firstCards[0]!),
  ];
}

const normalDeck = () => arrangedDeck('blue-4', ['red-1', 'yellow-2', 'green-3']);

describe('WizcordEngine – dealing and trump', () => {
  it('deals one card per player and exposes a coloured trump card', () => {
    const engine = makeEngine({ fixedDeck: normalDeck() });

    engine.startGame('p1');

    expect(engine.state.phase).toBe('bidding');
    expect(engine.state.maxRounds).toBe(20);
    expect(engine.state.cardsThisRound).toBe(1);
    expect(engine.currentPlayerId).toBe('p2');
    expect(engine.state.players.map((player) => player.hand[0]?.id)).toEqual([
      'red-1',
      'yellow-2',
      'green-3',
    ]);
    expect(engine.state.trumpCard?.id).toBe('blue-4');
    expect(engine.state.trumpSuit).toBe('blue');
  });

  it('plays without a trump when the exposed card is a jester', () => {
    const engine = makeEngine({ fixedDeck: arrangedDeck('jester-1', ['red-1', 'yellow-2', 'green-3']) });

    engine.startGame('p1');

    expect(engine.state.trumpCard?.kind).toBe('jester');
    expect(engine.state.trumpSuit).toBeNull();
    expect(engine.state.phase).toBe('bidding');
  });

  it('lets the dealer choose a suit after an exposed wizard', () => {
    const engine = makeEngine({ fixedDeck: arrangedDeck('wizard-1', ['red-1', 'yellow-2', 'green-3']) });

    engine.startGame('p1');

    expect(engine.state.phase).toBe('trumpSelection');
    expect(engine.currentPlayerId).toBe('p1');
    expect(engine.state.trumpSelectionPending).toBe(true);

    engine.chooseTrump('p1', 'green');

    expect(engine.state.trumpSuit).toBe('green');
    expect(engine.state.trumpSelectionPending).toBe(false);
    expect(engine.state.phase).toBe('bidding');
    expect(engine.currentPlayerId).toBe('p2');
  });

  it('has no trump card in the final round', () => {
    const engine = makeEngine();
    engine.startGame('p1');

    engine.state.round = engine.state.maxRounds;
    engine.state.phase = 'roundEnd';
    (engine as unknown as { dealRound(): void }).dealRound();

    expect(engine.state.trumpCard).toBeNull();
    expect(engine.state.trumpSuit).toBeNull();
    expect(engine.state.phase).toBe('bidding');
    expect(engine.state.players.every((player) => player.hand.length === 20)).toBe(true);
  });

  it('calculates the maximum round count per player number', () => {
    for (const [players, expected] of [
      [3, 20],
      [4, 15],
      [5, 12],
      [6, 10],
    ] as const) {
      const engine = new WizcordEngine({
        roomCode: 'TEST',
        players: Array.from({ length: players }, (_, index) => ({
          id: `p${index}`,
          name: `P${index}`,
        })),
        hostId: 'p0',
      });
      engine.startGame('p0');
      expect(engine.state.maxRounds).toBe(expected);
    }
  });
});

describe('WizcordEngine – bidding', () => {
  it('bids clockwise from the player left of the dealer', () => {
    const engine = makeEngine({ fixedDeck: normalDeck() });
    engine.startGame('p1');

    expect(engine.currentPlayerId).toBe('p2');
    engine.placeBid('p2', 0);
    expect(engine.currentPlayerId).toBe('p3');
    engine.placeBid('p3', 1);
    expect(engine.currentPlayerId).toBe('p1');
    engine.placeBid('p1', 1);

    expect(engine.state.phase).toBe('playing');
    expect(engine.currentPlayerId).toBe('p2');
    expect(engine.state.bids).toEqual([1, 0, 1]);
  });

  it('rejects a bid outside 0..cardsThisRound', () => {
    const engine = makeEngine({ fixedDeck: normalDeck() });
    engine.startGame('p1');

    expect(() => engine.placeBid('p2', 2)).toThrow(GameError);
  });

  it('enforces the optional plus/minus-one rule for the last bidder', () => {
    const engine = makeEngine({
      fixedDeck: normalDeck(),
      settings: { plusMinusOne: true, plusMinusOneScope: 'everyRound' },
    });
    engine.startGame('p1');

    engine.state.cardsThisRound = 2;
    engine.state.bids = [0, 1, null];
    engine.state.currentPlayerIndex = 2;

    expect(engine.forbiddenBid('p3')).toBe(1);

    try {
      engine.placeBid('p3', 1);
      throw new Error('Expected BID_SUM_FORBIDDEN');
    } catch (error) {
      expect(error).toBeInstanceOf(GameError);
      expect((error as GameError).code).toBe('BID_SUM_FORBIDDEN');
    }

    engine.placeBid('p3', 0);
    expect(engine.state.phase).toBe('playing');
    expect(engine.state.bids).toEqual([0, 1, 0]);
  });
});

describe('WizcordEngine – playing cards', () => {
  it('blocks invalid plays and allows wizards/jesters regardless of the led suit', () => {
    const engine = makeEngine({ fixedDeck: normalDeck() });
    engine.startGame('p1');

    engine.state.phase = 'playing';
    engine.state.currentPlayerIndex = 0;
    engine.state.leadSuit = 'red';
    engine.state.followSuitActive = true;
    engine.state.players[0]!.hand = [number('red', 3), number('blue', 9), wizard(), jester()];

    expect(engine.legalCardIds('p1')).toEqual(['red-3', 'wizard-1', 'jester-1']);
    expect(() => engine.playCard('p1', 'blue-9')).toThrow(/Farbe bedienen/);

    engine.playCard('p1', 'wizard-1');
    // A wizard played after a colour was led does NOT remove the follow-suit rule.
    expect(engine.state.followSuitActive).toBe(true);
    expect(engine.state.leadSuit).toBe('red');
    expect(engine.currentPlayerId).toBe('p2');
  });

  it('removes follow-suit enforcement when a wizard opens the trick', () => {
    const engine = makeEngine({ fixedDeck: normalDeck() });
    engine.startGame('p1');

    engine.state.phase = 'playing';
    engine.state.currentPlayerIndex = 0;
    engine.state.players[0]!.hand = [wizard(), number('blue', 9)];

    engine.playCard('p1', 'wizard-1');

    expect(engine.state.leadSuit).toBeNull();
    expect(engine.state.followSuitActive).toBe(false);
    expect(engine.legalCardIds('p2')).toHaveLength(engine.state.players[1]!.hand.length);
  });

  it('evaluates a completed trick, awards it and scores the round', () => {
    const engine = makeEngine({ fixedDeck: normalDeck() });
    engine.startGame('p1');

    engine.state.phase = 'playing';
    engine.state.currentPlayerIndex = 0;
    engine.state.cardsThisRound = 1;
    engine.state.trickNumber = 1;
    engine.state.bids = [0, 0, 0];
    engine.state.trumpSuit = 'red';
    engine.state.players[0]!.hand = [jester()];
    engine.state.players[1]!.hand = [number('blue', 5)];
    engine.state.players[2]!.hand = [number('red', 3)];

    engine.playCard('p1', 'jester-1');
    engine.playCard('p2', 'blue-5');
    engine.playCard('p3', 'red-3');

    expect(engine.state.phase).toBe('roundEnd');
    expect(engine.state.tricksWon).toEqual([0, 0, 1]);
    expect(engine.state.lastCompletedTrick?.winnerId).toBe('p3');
    expect(engine.state.scores).toEqual([20, 20, -10]);
    expect(engine.state.history).toHaveLength(1);
    expect(engine.state.players.map((player) => player.scoreHistory)).toEqual([
      [0, 20],
      [0, 20],
      [0, -10],
    ]);
    expect(engine.getClientState('p1').players.map((player) => player.scoreHistory)).toEqual([
      [0, 20],
      [0, 20],
      [0, -10],
    ]);
  });
});

describe('WizcordEngine – client projection', () => {
  it('never leaks other hands, the draw pile or session tokens', () => {
    const engine = makeEngine({ fixedDeck: normalDeck() });
    engine.startGame('p1');

    const client = engine.getClientState('p1');
    const serialized = JSON.stringify(client);

    expect(client.you.hand).toHaveLength(1);
    expect(client.you.hand[0]?.id).toBe('red-1');
    expect(serialized).not.toContain('yellow-2');
    expect(serialized).not.toContain('green-3');
    expect(serialized).not.toContain('deck');
    expect(client.players[1]?.handCount).toBe(1);
  });

  it('hides other bids during bidding when hiddenBids is enabled', () => {
    const engine = makeEngine({
      fixedDeck: normalDeck(),
      settings: { hiddenBids: true },
    });
    engine.startGame('p1');

    engine.state.bids = [1, 2, null];
    const duringBidding = engine.getClientState('p1');
    expect(duringBidding.you.bid).toBe(1);
    expect(duringBidding.players[1]?.bid).toBeNull();
    expect(duringBidding.players[1]?.bidSubmitted).toBe(true);

    engine.state.phase = 'playing';
    expect(engine.getClientState('p1').players[1]?.bid).toBe(2);
  });
});

describe('WizcordEngine – flow and lobby', () => {
  it('plays a whole round and advances to round two', () => {
    const engine = makeEngine();
    engine.startGame('p1');

    if (engine.state.phase === 'trumpSelection') {
      engine.chooseTrump(engine.currentPlayerId!, 'red');
    }

    while (engine.state.phase === 'bidding') {
      const current = engine.currentPlayerId!;
      engine.placeBid(current, 1);
    }

    let guard = 0;
    while (engine.state.phase === 'playing' && guard < 50) {
      guard += 1;
      const current = engine.currentPlayerId!;
      const legal = engine.legalCardIds(current);
      expect(legal.length).toBeGreaterThan(0);
      engine.playCard(current, legal[0]!);
    }

    expect(engine.state.phase).toBe('roundEnd');
    expect(engine.state.tricksWon.reduce((sum, tricks) => sum + tricks, 0)).toBe(1);
    expect(engine.state.history).toHaveLength(1);
    expect(engine.state.discardPile).toHaveLength(3);
    expect(engine.state.discardPile.every((entry) => entry.round === 1 && entry.trickNumber === 1)).toBe(true);
    expect(engine.getClientState('p1').discardPile.map((entry) => entry.card.id)).toEqual(
      engine.state.discardPile.map((entry) => entry.card.id),
    );

    engine.advanceRound();

    expect(engine.state.round).toBe(2);
    expect(engine.state.cardsThisRound).toBe(2);
    expect(engine.dealerId).toBe('p2');
    expect(engine.state.discardPile).toHaveLength(3);
  });

  it('starts every game with an empty score history', () => {
    const engine = makeEngine({ fixedDeck: normalDeck() });
    engine.startGame('p1');

    engine.state.players.forEach((player) => player.scoreHistory.push(99));
    engine.state.phase = 'gameEnd';
    engine.restart('p1');
    expect(engine.state.players.map((player) => player.scoreHistory)).toEqual([[0], [0], [0]]);

    engine.startGame('p1');
    expect(engine.state.players.map((player) => player.scoreHistory)).toEqual([[0], [0], [0]]);
  });

  it('transfers the host role when the host disconnects', () => {
    const engine = makeEngine();
    engine.startGame('p1');

    engine.setConnected('p1', false);

    expect(engine.hostId).toBe('p2');
  });

  it('adds and removes bots only in the lobby and only as host', () => {
    const engine = makeEngine();

    expect(() => engine.addBot('p2')).toThrow(GameError);

    const bot = engine.addBot('p1');
    const client = engine.getClientState('p1');
    expect(bot.isBot).toBe(true);
    expect(client.players.find((player) => player.id === bot.id)?.isBot).toBe(true);

    engine.startGame('p1');
    expect(() => engine.addBot('p1')).toThrow(GameError);
  });

  it('drives bots through trump selection, bidding and playing a full round', () => {
    const engine = makeEngine({
      players: [
        { id: 'p1', name: 'Merlin', connected: true },
        { id: 'p2', name: 'Bot 1', connected: true, isBot: true },
        { id: 'p3', name: 'Bot 2', connected: true, isBot: true },
      ],
    });

    engine.startGame('p1');

    let guard = 0;
    while (engine.state.phase !== 'roundEnd' && guard < 100) {
      guard += 1;
      const current = engine.currentPlayerId;
      if (current && engine.state.players.find((player) => player.id === current)?.isBot) {
        expect(engine.performBotAction()).toBe(true);
      } else if (engine.state.phase === 'trumpSelection') {
        engine.chooseTrump(current!, 'red');
      } else if (engine.state.phase === 'bidding') {
        engine.placeBid(current!, 1);
      } else if (engine.state.phase === 'playing') {
        const legal = engine.legalCardIds(current!);
        expect(legal.length).toBeGreaterThan(0);
        engine.playCard(current!, legal[0]!);
      }
    }

    expect(guard).toBeLessThan(100);
    expect(engine.state.phase).toBe('roundEnd');
    expect(engine.state.tricksWon).toHaveLength(3);
    expect(engine.getClientState('p1').players.every((player) => player.handCount === 0)).toBe(true);
  });

  it('never makes a bot host and allows starting with bots connected', () => {
    const engine = makeEngine({
      players: [
        { id: 'p1', name: 'Merlin', connected: false },
        { id: 'p2', name: 'Bot 1', connected: true, isBot: true },
        { id: 'p3', name: 'Bot 2', connected: true, isBot: true },
      ],
    });

    expect(engine.hostId).toBe('p1');

    engine.setConnected('p1', true);
    expect(() => engine.startGame('p1')).not.toThrow();
    expect(engine.hostId).toBe('p1');
  });
});
