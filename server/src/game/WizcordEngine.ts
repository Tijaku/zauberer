import {
  DEFAULT_SETTINGS,
  MAX_PLAYERS,
  MIN_PLAYERS,
  maxRoundsFor,
} from '@wizcord/shared';
import type {
  Card,
  ClientGameState,
  ClientPlayer,
  GamePhase,
  GameState,
  GameStanding,
  LobbySettings,
  Player,
  PlusMinusOneScope,
  RoundResult,
  Suit,
} from '@wizcord/shared';
import { chooseBotBid, chooseBotCard, chooseBotTrump } from './bots.js';
import { createDeck, shuffle, sortCards } from './cards.js';
import {
  calculateScore,
  determineTrickWinner,
  forbiddenBidFor,
  isLegalCard,
  isPlusMinusOneViolation,
  legalCardIds as getLegalCardIds,
  resolveTrumpCard,
} from './rules.js';

export class GameError extends Error {
  constructor(
    message: string,
    readonly code: string = 'INVALID_MOVE',
  ) {
    super(message);
    this.name = 'GameError';
  }
}

export interface PlayerInput {
  id: string;
  name: string;
  avatarUrl?: string | null;
  discordId?: string | null;
  connected?: boolean;
  isBot?: boolean;
}

export interface WizcordEngineOptions {
  roomCode: string;
  hostId?: string | null;
  players?: PlayerInput[];
  settings?: Partial<LobbySettings>;
  rng?: () => number;
  /** Deterministic deck for tests. The production engine always uses createDeck(). */
  fixedDeck?: Card[];
  now?: () => number;
}

/**
 * Pure, network-independent Wizcord state machine. All mutations go through
 * methods that validate rules and authority; `state` is authoritative and
 * must never be sent to a client directly.
 */
export class WizcordEngine {
  readonly state: GameState;

  private readonly rng: () => number;
  private readonly fixedDeck?: Card[];
  private readonly now: () => number;

  constructor(options: WizcordEngineOptions) {
    this.rng = options.rng ?? Math.random;
    this.fixedDeck = options.fixedDeck ? [...options.fixedDeck] : undefined;
    this.now = options.now ?? Date.now;

    const players: Player[] = (options.players ?? []).map((input, index) => ({
      id: input.id,
      name: input.name,
      avatarUrl: input.avatarUrl ?? null,
      discordId: input.discordId ?? null,
      seat: index,
      connected: input.connected ?? true,
      isBot: input.isBot ?? false,
      hand: [],
      scoreHistory: [0],
    }));

    this.state = {
      roomCode: options.roomCode,
      phase: 'lobby',
      players,
      settings: { ...DEFAULT_SETTINGS, ...options.settings },
      hostId: options.hostId ?? players[0]?.id ?? null,
      round: 0,
      maxRounds: 0,
      cardsThisRound: 0,
      dealerIndex: 0,
      currentPlayerIndex: 0,
      deck: [],
      trumpCard: null,
      trumpSuit: null,
      trumpSelectionPending: false,
      bids: players.map(() => null),
      tricksWon: players.map(() => 0),
      scores: players.map(() => 0),
      currentTrick: [],
      leadSuit: null,
      followSuitActive: true,
      trickNumber: 0,
      lastCompletedTrick: null,
      trickCompletedAt: null,
      discardPile: [],
      roundResult: null,
      gameResult: null,
      history: [],
      createdAt: this.now(),
      version: 0,
    };
  }

  // ---------------------------------------------------------------------------
  // Queries
  // ---------------------------------------------------------------------------

  get playerCount(): number {
    return this.state.players.length;
  }

  get currentPlayerId(): string | null {
    return this.state.players[this.state.currentPlayerIndex]?.id ?? null;
  }

  get dealerId(): string | null {
    return this.state.players[this.state.dealerIndex]?.id ?? null;
  }

  get hostId(): string | null {
    return this.state.hostId;
  }

  getPlayer(playerId: string): Player | undefined {
    return this.state.players.find((player) => player.id === playerId);
  }

  /** True when the next action belongs to a server-controlled bot. */
  isCurrentPlayerBot(): boolean {
    return this.state.players[this.state.currentPlayerIndex]?.isBot === true;
  }

  /** Used to decide whether a room still needs to be kept alive. */
  hasConnectedHuman(): boolean {
    return this.state.players.some((player) => !player.isBot && player.connected);
  }

  /** Milliseconds since a trick was completed; Infinity if none has been. */
  millisSinceTrickComplete(): number {
    const completedAt = this.state.trickCompletedAt;
    return completedAt === null ? Infinity : this.now() - completedAt;
  }

  isPlusMinusOneActive(): boolean {
    const { settings, round, maxRounds } = this.state;
    if (!settings.plusMinusOne || round <= 0) return false;
    return settings.plusMinusOneScope === 'everyRound' || round === maxRounds;
  }

  /** Cards this player may legally play right now. */
  legalCardIds(playerId: string): string[] {
    if (this.state.phase !== 'playing') return [];
    const index = this.requirePlayerIndex(playerId);
    if (this.state.currentPlayerIndex !== index) return [];

    const hand = this.state.players[index]?.hand ?? [];
    return getLegalCardIds(hand, {
      hand,
      leadSuit: this.state.leadSuit,
      followSuitActive: this.state.followSuitActive,
    });
  }

  forbiddenBid(playerId: string): number | null {
    if (this.state.phase !== 'bidding') return null;
    const index = this.requirePlayerIndex(playerId);
    if (this.state.currentPlayerIndex !== index) return null;

    return forbiddenBidFor(
      this.state.bids,
      index,
      this.state.cardsThisRound,
      this.isPlusMinusOneActive(),
    );
  }

  // ---------------------------------------------------------------------------
  // Lobby management
  // ---------------------------------------------------------------------------

  addPlayer(input: PlayerInput): Player {
    this.requirePhase('lobby');
    if (this.playerCount >= MAX_PLAYERS) {
      throw new GameError(`Maximal ${MAX_PLAYERS} Spieler`, 'ROOM_FULL');
    }
    if (this.getPlayer(input.id)) {
      throw new GameError('Spieler ist bereits im Raum', 'DUPLICATE_PLAYER');
    }

    const player: Player = {
      id: input.id,
      name: input.name,
      avatarUrl: input.avatarUrl ?? null,
      discordId: input.discordId ?? null,
      seat: this.state.players.length,
      connected: input.connected ?? true,
      isBot: false,
      hand: [],
      scoreHistory: [0],
    };

    this.state.players.push(player);
    this.state.bids.push(null);
    this.state.tricksWon.push(0);
    this.state.scores.push(0);
    if (!this.state.hostId) this.state.hostId = player.id;

    this.bumpVersion();
    return player;
  }

  /** Adds a server-controlled player. Only the host may do this in the lobby. */
  addBot(hostId: string): Player {
    this.requireHost(hostId);
    this.requirePhase('lobby');
    if (this.playerCount >= MAX_PLAYERS) {
      throw new GameError(`Maximal ${MAX_PLAYERS} Spieler`, 'ROOM_FULL');
    }

    let number = this.state.players.filter((player) => player.isBot).length + 1;
    let name = `Bot ${number}`;
    while (this.state.players.some((player) => player.name === name)) {
      number += 1;
      name = `Bot ${number}`;
    }

    let id = `bot-${number}`;
    let suffix = 1;
    while (this.getPlayer(id)) {
      id = `bot-${number}-${suffix}`;
      suffix += 1;
    }

    const bot: Player = {
      id,
      name,
      avatarUrl: null,
      discordId: null,
      seat: this.state.players.length,
      connected: true,
      isBot: true,
      hand: [],
      scoreHistory: [0],
    };

    this.state.players.push(bot);
    this.state.bids.push(null);
    this.state.tricksWon.push(0);
    this.state.scores.push(0);
    this.bumpVersion();
    return bot;
  }

  removePlayer(playerId: string): void {
    this.requirePhase('lobby');
    const index = this.requirePlayerIndex(playerId);

    this.state.players.splice(index, 1);
    this.state.bids.splice(index, 1);
    this.state.tricksWon.splice(index, 1);
    this.state.scores.splice(index, 1);
    this.state.players.forEach((player, seat) => {
      player.seat = seat;
    });

    if (this.state.hostId === playerId) {
      this.state.hostId =
        this.state.players.find((player) => player.connected && !player.isBot)?.id ??
        this.state.players[0]?.id ??
        null;
    }

    this.state.currentPlayerIndex = 0;
    this.state.dealerIndex = 0;
    this.bumpVersion();
  }

  setConnected(playerId: string, connected: boolean): void {
    const index = this.requirePlayerIndex(playerId);
    const player = this.state.players[index];
    if (!player || player.connected === connected) return;

    player.connected = connected;
    this.ensureHost();
    this.bumpVersion();
  }

  kickPlayer(hostId: string, playerId: string): void {
    this.requireHost(hostId);
    if (hostId === playerId) {
      throw new GameError('Du kannst dich nicht selbst rauswerfen', 'CANNOT_KICK_SELF');
    }
    this.removePlayer(playerId);
  }

  updateSettings(hostId: string, settings: Partial<LobbySettings>): void {
    this.requireHost(hostId);
    this.requirePhase('lobby');

    if (typeof settings.plusMinusOne === 'boolean') {
      this.state.settings.plusMinusOne = settings.plusMinusOne;
    }
    if (
      settings.plusMinusOneScope === 'lastRound' ||
      settings.plusMinusOneScope === 'everyRound'
    ) {
      this.state.settings.plusMinusOneScope = settings.plusMinusOneScope as PlusMinusOneScope;
    }
    if (typeof settings.hiddenBids === 'boolean') {
      this.state.settings.hiddenBids = settings.hiddenBids;
    }

    this.bumpVersion();
  }

  // ---------------------------------------------------------------------------
  // Game flow
  // ---------------------------------------------------------------------------

  startGame(hostId: string): void {
    this.requireHost(hostId);
    this.requirePhase('lobby');

    if (this.playerCount < MIN_PLAYERS || this.playerCount > MAX_PLAYERS) {
      throw new GameError(`Wizcord benötigt ${MIN_PLAYERS}–${MAX_PLAYERS} Spieler`, 'BAD_PLAYER_COUNT');
    }
    if (this.state.players.some((player) => !player.connected && !player.isBot)) {
      throw new GameError('Alle Spieler müssen verbunden sein', 'PLAYER_DISCONNECTED');
    }

    this.state.maxRounds = maxRoundsFor(this.playerCount);
    this.state.round = 1;
    this.state.scores = this.state.players.map(() => 0);
    this.state.players.forEach((player) => {
      player.scoreHistory = [0];
    });
    this.state.history = [];
    this.state.roundResult = null;
    this.state.gameResult = null;
    this.state.dealerIndex = Math.floor(this.rng() * this.playerCount) % this.playerCount;

    this.dealRound();
  }

  /** Dealer picks a suit after an exposed wizard. */
  chooseTrump(playerId: string, suit: Suit): void {
    this.requirePhase('trumpSelection');
    this.requireCurrentPlayer(playerId);

    if (suit !== 'red' && suit !== 'yellow' && suit !== 'green' && suit !== 'blue') {
      throw new GameError('Ungültige Farbe', 'INVALID_SUIT');
    }

    this.state.trumpSuit = suit;
    this.state.trumpSelectionPending = false;
    this.beginBidding();
    this.bumpVersion();
  }

  placeBid(playerId: string, bid: number): void {
    this.requirePhase('bidding');
    const index = this.requireCurrentPlayer(playerId);

    if (this.state.bids[index] !== null) {
      throw new GameError('Du hast bereits angesagt', 'ALREADY_BID');
    }
    if (!Number.isInteger(bid) || bid < 0 || bid > this.state.cardsThisRound) {
      throw new GameError(
        `Ansage muss zwischen 0 und ${this.state.cardsThisRound} liegen`,
        'INVALID_BID',
      );
    }

    if (
      this.isPlusMinusOneActive() &&
      this.isLastRemainingBid(index) &&
      isPlusMinusOneViolation(
        this.state.bids.map((value, at) => (at === index ? bid : value)),
        this.state.cardsThisRound,
        true,
      )
    ) {
      throw new GameError(
        `Plus/Minus-Regel: Die Ansagen dürfen nicht ${this.state.cardsThisRound} ergeben`,
        'BID_SUM_FORBIDDEN',
      );
    }

    this.state.bids[index] = bid;
    if (this.state.bids.every((value) => value !== null)) {
      this.beginTrickPlay();
    } else {
      this.state.currentPlayerIndex = (index + 1) % this.playerCount;
    }

    this.bumpVersion();
  }

  playCard(playerId: string, cardId: string): void {
    this.requirePhase('playing');
    const index = this.requireCurrentPlayer(playerId);
    const player = this.state.players[index];
    if (!player) throw new GameError('Spieler nicht gefunden', 'PLAYER_NOT_FOUND');

    const card = player.hand.find((held) => held.id === cardId);
    if (!card) throw new GameError('Diese Karte ist nicht auf deiner Hand', 'CARD_NOT_IN_HAND');

    const isLegal = isLegalCard(card, {
      hand: player.hand,
      leadSuit: this.state.leadSuit,
      followSuitActive: this.state.followSuitActive,
    });
    if (!isLegal) {
      throw new GameError('Du musst die angespielte Farbe bedienen', 'MUST_FOLLOW_SUIT');
    }

    player.hand = player.hand.filter((held) => held.id !== cardId);
    this.state.currentTrick.push({ playerId, card });
    this.state.discardPile.push({
      playerId,
      card,
      round: this.state.round,
      trickNumber: this.state.trickNumber,
    });

    if (card.kind === 'number' && this.state.leadSuit === null) {
      this.state.leadSuit = card.suit;
    }
    if (card.kind === 'wizard' && this.state.leadSuit === null) {
      this.state.followSuitActive = false;
    }

    if (this.state.currentTrick.length < this.playerCount) {
      this.state.currentPlayerIndex = (index + 1) % this.playerCount;
      this.bumpVersion();
      return;
    }

    this.completeTrick();
  }

  /**
   * Plays the current bot's move. Called by RoomManager after a short delay so
   * human players can follow what is happening. Returns false if it is not a
   * bot's turn or the phase needs no bot action.
   */
  performBotAction(): boolean {
    const bot = this.state.players[this.state.currentPlayerIndex];
    if (!bot?.isBot) return false;

    if (this.state.phase === 'trumpSelection') {
      this.chooseTrump(bot.id, chooseBotTrump(bot.hand));
      return true;
    }

    if (this.state.phase === 'bidding') {
      this.placeBid(
        bot.id,
        chooseBotBid({
          hand: bot.hand,
          cardsThisRound: this.state.cardsThisRound,
          trumpSuit: this.state.trumpSuit,
          bids: this.state.bids,
          bidderIndex: this.state.currentPlayerIndex,
          plusMinusOneActive: this.isPlusMinusOneActive(),
        }),
      );
      return true;
    }

    if (this.state.phase === 'playing') {
      const index = this.state.currentPlayerIndex;
      const needed = (this.state.bids[index] ?? 0) - (this.state.tricksWon[index] ?? 0);
      const remaining = this.state.cardsThisRound - this.state.trickNumber + 1;

      this.playCard(
        bot.id,
        chooseBotCard({
          hand: bot.hand,
          legalCardIds: this.legalCardIds(bot.id),
          currentTrick: this.state.currentTrick,
          trumpSuit: this.state.trumpSuit,
          leadSuit: this.state.leadSuit,
          botId: bot.id,
          needTrick: needed > 0,
          mustWin: needed >= remaining,
          isLastToPlay: this.state.currentTrick.length === this.playerCount - 1,
        }),
      );
      return true;
    }

    return false;
  }

  /** Called by host or server timer after a round scoreboard. */
  advanceRound(): void {
    this.requirePhase('roundEnd');

    if (this.state.round >= this.state.maxRounds) {
      this.finishGame();
    } else {
      this.state.round += 1;
      this.state.dealerIndex = (this.state.dealerIndex + 1) % this.playerCount;
      this.dealRound();
    }

    this.bumpVersion();
  }

  restart(hostId: string): void {
    this.requireHost(hostId);
    if (this.state.phase !== 'gameEnd') {
      throw new GameError('Eine Partie kann erst nach Spielende neu gestartet werden', 'BAD_PHASE');
    }

    this.state.phase = 'lobby';
    this.state.round = 0;
    this.state.maxRounds = 0;
    this.state.cardsThisRound = 0;
    this.state.dealerIndex = 0;
    this.state.currentPlayerIndex = 0;
    this.state.deck = [];
    this.state.trumpCard = null;
    this.state.trumpSuit = null;
    this.state.trumpSelectionPending = false;
    this.state.bids = this.state.players.map(() => null);
    this.state.tricksWon = this.state.players.map(() => 0);
    this.state.scores = this.state.players.map(() => 0);
    this.state.players.forEach((player) => {
      player.scoreHistory = [0];
    });
    this.state.currentTrick = [];
    this.state.leadSuit = null;
    this.state.followSuitActive = true;
    this.state.trickNumber = 0;
    this.state.lastCompletedTrick = null;
    this.state.trickCompletedAt = null;
    this.state.discardPile = [];
    this.state.roundResult = null;
    this.state.gameResult = null;
    this.state.history = [];
    this.state.players.forEach((player) => {
      player.hand = [];
    });

    this.bumpVersion();
  }

  // ---------------------------------------------------------------------------
  // Filtered client projection – the ONLY state that may leave the server.
  // ---------------------------------------------------------------------------

  getClientState(viewerId: string): ClientGameState {
    const viewerIndex = this.requirePlayerIndex(viewerId);
    const viewer = this.state.players[viewerIndex];
    if (!viewer) throw new GameError('Spieler nicht gefunden', 'PLAYER_NOT_FOUND');

    const biddingPhase = this.state.phase === 'bidding';
    const revealBids = !this.state.settings.hiddenBids || !biddingPhase;

    const players: ClientPlayer[] = this.state.players.map((player, index) => ({
      id: player.id,
      name: player.name,
      avatarUrl: player.avatarUrl,
      seat: player.seat,
      connected: player.connected,
      isBot: player.isBot,
      isHost: this.state.hostId === player.id,
      isDealer: this.dealerId === player.id,
      isCurrentPlayer: this.currentPlayerId === player.id,
      score: this.state.scores[index] ?? 0,
      tricksWon: this.state.tricksWon[index] ?? 0,
      bid: index === viewerIndex || revealBids ? (this.state.bids[index] ?? null) : null,
      bidSubmitted: this.state.bids[index] !== null,
      handCount: player.hand.length,
      scoreHistory: [...player.scoreHistory],
    }));

    const biddingComplete =
      (this.state.phase === 'playing' ||
        this.state.phase === 'roundEnd' ||
        this.state.phase === 'gameEnd') &&
      this.state.bids.every((bid) => bid !== null);

    return {
      roomCode: this.state.roomCode,
      phase: this.state.phase,
      round: this.state.round,
      maxRounds: this.state.maxRounds,
      cardsThisRound: this.state.cardsThisRound,
      players,
      you: {
        id: viewer.id,
        hand: sortCards(viewer.hand),
        bid: this.state.bids[viewerIndex] ?? null,
        score: this.state.scores[viewerIndex] ?? 0,
        tricksWon: this.state.tricksWon[viewerIndex] ?? 0,
        canBid:
          this.state.phase === 'bidding' &&
          this.state.currentPlayerIndex === viewerIndex &&
          this.state.bids[viewerIndex] === null,
        canPlay: this.state.phase === 'playing' && this.state.currentPlayerIndex === viewerIndex,
        canChooseTrump:
          this.state.phase === 'trumpSelection' && this.state.currentPlayerIndex === viewerIndex,
        legalCardIds: this.legalCardIds(viewer.id),
        forbiddenBid: this.forbiddenBid(viewer.id),
      },
      hostId: this.state.hostId,
      dealerId: this.dealerId,
      currentPlayerId: this.currentPlayerId,
      trumpCard: this.state.trumpCard,
      trumpSuit: this.state.trumpSuit,
      trumpSelectionPending: this.state.trumpSelectionPending,
      currentTrick: this.state.currentTrick.map((played) => ({ ...played })),
      leadSuit: this.state.leadSuit,
      trickNumber: this.state.trickNumber,
      biddingComplete,
      plusMinusOneActive: this.isPlusMinusOneActive(),
      roundResult: this.state.roundResult,
      gameResult: this.state.gameResult,
      lastCompletedTrick: this.state.lastCompletedTrick,
      discardPile: this.state.discardPile.map((entry) => ({ ...entry })),
      settings: { ...this.state.settings },
      version: this.state.version,
      serverTime: this.now(),
    };
  }

  // ---------------------------------------------------------------------------
  // Internals
  // ---------------------------------------------------------------------------

  private requirePhase(...phases: GamePhase[]): void {
    if (!phases.includes(this.state.phase)) {
      throw new GameError(`Aktuelle Phase erlaubt diese Aktion nicht: ${this.state.phase}`, 'BAD_PHASE');
    }
  }

  private requirePlayerIndex(playerId: string): number {
    const index = this.state.players.findIndex((player) => player.id === playerId);
    if (index < 0) throw new GameError('Spieler nicht im Raum', 'PLAYER_NOT_FOUND');
    return index;
  }

  private requireHost(hostId: string): void {
    if (this.state.hostId !== hostId) {
      throw new GameError('Nur der Host darf diese Aktion ausführen', 'NOT_HOST');
    }
  }

  private requireCurrentPlayer(playerId: string): number {
    const index = this.requirePlayerIndex(playerId);
    if (this.state.currentPlayerIndex !== index) {
      throw new GameError('Du bist nicht am Zug', 'NOT_YOUR_TURN');
    }
    return index;
  }

  private ensureHost(): void {
    const host = this.state.players.find((player) => player.id === this.state.hostId);
    if (host?.connected) return;

    const nextHost = this.state.players.find((player) => player.connected && !player.isBot);
    if (nextHost && nextHost.id !== this.state.hostId) {
      this.state.hostId = nextHost.id;
    }
  }

  private bumpVersion(): void {
    this.state.version += 1;
  }

  private isLastRemainingBid(index: number): boolean {
    return (
      this.state.bids[index] === null &&
      this.state.bids.filter((bid) => bid === null).length === 1
    );
  }

  private dealRound(): void {
    const round = this.state.round;
    this.state.cardsThisRound = round;
    this.state.players.forEach((player) => {
      player.hand = [];
    });

    this.state.bids = this.state.players.map(() => null);
    this.state.tricksWon = this.state.players.map(() => 0);
    this.state.currentTrick = [];
    this.state.leadSuit = null;
    this.state.followSuitActive = true;
    this.state.trickNumber = 0;
    this.state.lastCompletedTrick = null;
    this.state.trickCompletedAt = null;
    this.state.roundResult = null;
    this.state.gameResult = null;
    this.state.trumpCard = null;
    this.state.trumpSuit = null;
    this.state.trumpSelectionPending = false;

    const drawPile = this.fixedDeck
      ? [...this.fixedDeck]
      : shuffle(createDeck(), this.rng);
    this.state.deck = drawPile;

    for (let dealt = 0; dealt < round; dealt += 1) {
      for (const player of this.state.players) {
        const card = drawPile.pop();
        if (card) player.hand.push(card);
      }
    }
    this.state.deck = drawPile;

    if (round < this.state.maxRounds) {
      const trumpCard = drawPile.pop() ?? null;
      this.state.trumpCard = trumpCard;

      const resolution = resolveTrumpCard(trumpCard);
      if (resolution.kind === 'suit') {
        this.state.trumpSuit = resolution.suit;
        this.beginBidding();
        return;
      }
      if (resolution.kind === 'choose') {
        this.state.trumpSelectionPending = true;
        this.state.phase = 'trumpSelection';
        this.state.currentPlayerIndex = this.state.dealerIndex;
        this.bumpVersion();
        return;
      }
    }

    this.beginBidding();
  }

  private beginBidding(): void {
    this.state.phase = 'bidding';
    this.state.currentPlayerIndex = (this.state.dealerIndex + 1) % this.playerCount;
    this.bumpVersion();
  }

  private beginTrickPlay(): void {
    this.state.phase = 'playing';
    this.state.currentPlayerIndex = (this.state.dealerIndex + 1) % this.playerCount;
    this.state.trickNumber = 1;
    this.state.currentTrick = [];
    this.state.leadSuit = null;
    this.state.followSuitActive = true;
    this.state.lastCompletedTrick = null;
    this.state.trickCompletedAt = null;
  }

  private completeTrick(): void {
    const winnerId = determineTrickWinner(
      this.state.currentTrick,
      this.state.trumpSuit,
      this.state.leadSuit,
    );
    if (!winnerId) throw new GameError('Leerer Stich kann nicht gewertet werden', 'EMPTY_TRICK');

    const winnerIndex = this.requirePlayerIndex(winnerId);
    this.state.tricksWon[winnerIndex] = (this.state.tricksWon[winnerIndex] ?? 0) + 1;

    this.state.lastCompletedTrick = {
      trickNumber: this.state.trickNumber,
      winnerId,
      cards: this.state.currentTrick.map((played) => ({ ...played })),
    };
    this.state.trickCompletedAt = this.now();

    if (this.state.trickNumber >= this.state.cardsThisRound) {
      this.finishRound();
      return;
    }

    this.state.trickNumber += 1;
    this.state.currentPlayerIndex = winnerIndex;
    this.state.currentTrick = [];
    this.state.leadSuit = null;
    this.state.followSuitActive = true;
    this.bumpVersion();
  }

  private finishRound(): void {
    const results: RoundResult = {
      round: this.state.round,
      trumpCard: this.state.trumpCard,
      trumpSuit: this.state.trumpSuit,
      players: this.state.players.map((player, index) => {
        const bid = this.state.bids[index] ?? 0;
        const tricks = this.state.tricksWon[index] ?? 0;
        const delta = calculateScore(bid, tricks);
        const total = (this.state.scores[index] ?? 0) + delta;
        this.state.scores[index] = total;
        player.scoreHistory.push(total);

        return { playerId: player.id, bid, tricks, delta, total };
      }),
    };

    this.state.roundResult = results;
    this.state.history.push(results);
    this.state.phase = 'roundEnd';
    this.bumpVersion();
  }

  private finishGame(): void {
    const standings: GameStanding[] = this.state.players
      .map((player, index) => ({
        playerId: player.id,
        score: this.state.scores[index] ?? 0,
        rank: 0,
      }))
      .sort((left, right) => right.score - left.score)
      .map((standing, index) => ({ ...standing, rank: index + 1 }));

    const highestScore = standings[0]?.score ?? 0;
    this.state.gameResult = {
      winners: standings.filter((standing) => standing.score === highestScore).map((s) => s.playerId),
      standings,
    };
    this.state.phase = 'gameEnd';
  }
}
