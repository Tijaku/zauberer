/**
 * Shared contract between client and server.
 *
 * Security note: `GameState` is the authoritative server state and contains
 * private information (all hands, draw pile). It must never be sent to a
 * client. Sockets only receive `ClientGameState`, which is built per viewer.
 */

export type Suit = 'red' | 'yellow' | 'green' | 'blue';

export type CardKind = 'number' | 'wizard' | 'jester';

export interface NumberCard {
  id: string;
  kind: 'number';
  suit: Suit;
  value: number;
}

export interface WizardCard {
  id: string;
  kind: 'wizard';
  suit: null;
  value: 14;
}

export interface JesterCard {
  id: string;
  kind: 'jester';
  suit: null;
  value: 0;
}

export type Card = NumberCard | WizardCard | JesterCard;

export type GamePhase =
  | 'lobby'
  | 'trumpSelection'
  | 'bidding'
  | 'playing'
  | 'roundEnd'
  | 'gameEnd';

export type PlusMinusOneScope = 'lastRound' | 'everyRound';

export interface LobbySettings {
  /** The total of all bids may not equal the number of tricks in scope. */
  plusMinusOne: boolean;
  plusMinusOneScope: PlusMinusOneScope;
  /** Hides other players' bids until the bidding phase is complete. */
  hiddenBids: boolean;
}

export interface PlayerProfile {
  name: string;
  avatarUrl: string | null;
  /** Discord user id, if available. Used only for reconnects. */
  discordId?: string | null;
}

export interface Player {
  id: string;
  name: string;
  avatarUrl: string | null;
  discordId: string | null;
  seat: number;
  connected: boolean;
  /** Server-controlled player without a socket. */
  isBot: boolean;
  hand: Card[];
  /** Cumulative score after each round. Index 0 is the 0-point start. */
  scoreHistory: number[];
}

export interface PlayedCard {
  playerId: string;
  card: Card;
}

export interface CompletedTrick {
  trickNumber: number;
  winnerId: string;
  cards: PlayedCard[];
}

/** Public record of a played card – safe to send to every client. */
export interface DiscardEntry extends PlayedCard {
  round: number;
  trickNumber: number;
}

export interface PlayerRoundResult {
  playerId: string;
  bid: number;
  tricks: number;
  delta: number;
  total: number;
}

export interface RoundResult {
  round: number;
  trumpCard: Card | null;
  trumpSuit: Suit | null;
  players: PlayerRoundResult[];
}

export interface GameStanding {
  playerId: string;
  score: number;
  rank: number;
}

export interface GameResult {
  winners: string[];
  standings: GameStanding[];
}

/** One recorded human result for the all-time hall of fame. */
export interface HighscoreEntry {
  id: string;
  playerName: string;
  avatarUrl: string | null;
  score: number;
  playerCount: number;
  roundsPlayed: number;
  /** ISO timestamp of the end of the game. */
  date: string;
}

/** Authoritative state. Server only – never serialized to a socket directly. */
export interface GameState {
  roomCode: string;
  phase: GamePhase;
  players: Player[];
  settings: LobbySettings;
  hostId: string | null;
  round: number;
  maxRounds: number;
  cardsThisRound: number;
  dealerIndex: number;
  currentPlayerIndex: number;
  deck: Card[];
  trumpCard: Card | null;
  trumpSuit: Suit | null;
  trumpSelectionPending: boolean;
  bids: Array<number | null>;
  tricksWon: number[];
  scores: number[];
  currentTrick: PlayedCard[];
  leadSuit: Suit | null;
  followSuitActive: boolean;
  trickNumber: number;
  lastCompletedTrick: CompletedTrick | null;
  /** Server clock timestamp of the last completed trick, used for reveal timing. */
  trickCompletedAt: number | null;
  /** Every card played in this game, grouped by round/trick in the UI. */
  discardPile: DiscardEntry[];
  roundResult: RoundResult | null;
  gameResult: GameResult | null;
  history: RoundResult[];
  createdAt: number;
  version: number;
}

export interface ClientPlayer {
  id: string;
  name: string;
  avatarUrl: string | null;
  seat: number;
  connected: boolean;
  isBot: boolean;
  isHost: boolean;
  isDealer: boolean;
  isCurrentPlayer: boolean;
  score: number;
  tricksWon: number;
  bid: number | null;
  bidSubmitted: boolean;
  handCount: number;
  /** Cumulative score after each round. Index 0 is the 0-point start. */
  scoreHistory: number[];
}

export interface ClientSelf {
  id: string;
  hand: Card[];
  bid: number | null;
  score: number;
  tricksWon: number;
  canBid: boolean;
  canPlay: boolean;
  canChooseTrump: boolean;
  legalCardIds: string[];
  /** If set, this bid would make the sum of bids equal the trick count. */
  forbiddenBid: number | null;
}

/** The only game shape a socket is allowed to receive. */
export interface ClientGameState {
  roomCode: string;
  phase: GamePhase;
  round: number;
  maxRounds: number;
  cardsThisRound: number;
  players: ClientPlayer[];
  you: ClientSelf;
  hostId: string | null;
  dealerId: string | null;
  currentPlayerId: string | null;
  trumpCard: Card | null;
  trumpSuit: Suit | null;
  trumpSelectionPending: boolean;
  currentTrick: PlayedCard[];
  leadSuit: Suit | null;
  trickNumber: number;
  biddingComplete: boolean;
  plusMinusOneActive: boolean;
  roundResult: RoundResult | null;
  gameResult: GameResult | null;
  lastCompletedTrick: CompletedTrick | null;
  discardPile: DiscardEntry[];
  settings: LobbySettings;
  version: number;
  serverTime: number;
}

export interface JoinSession {
  playerId: string;
  token: string;
}

export interface JoinRoomPayload {
  profile: PlayerProfile;
  /** Discord Activity instance id. Takes precedence over roomCode. */
  instanceId?: string | null;
  /** Room code for local development / direct browser play. */
  roomCode?: string | null;
  session?: JoinSession | null;
}

export interface JoinRoomResult {
  playerId: string;
  token: string;
  roomCode: string;
}

export type JoinErrorCode =
  | 'INVALID_PAYLOAD'
  | 'ROOM_FULL'
  | 'GAME_IN_PROGRESS'
  | 'SESSION_INVALID'
  | 'ROOM_NOT_FOUND'
  | 'INTERNAL';

export type JoinRoomAck =
  | { ok: true; data: JoinRoomResult }
  | { ok: false; code: JoinErrorCode; error: string };

export interface ServerErrorPayload {
  message: string;
  code?: string;
}

export type ToastTone = 'info' | 'success' | 'warning';

export interface ToastPayload {
  message: string;
  tone?: ToastTone;
}

export interface SocketData {
  roomCode?: string;
  playerId?: string;
}

export interface ServerToClientEvents {
  'room:state': (state: ClientGameState) => void;
  'game:error': (payload: ServerErrorPayload) => void;
  'game:toast': (payload: ToastPayload) => void;
  'room:kicked': (payload: { message: string }) => void;
}

export interface ClientToServerEvents {
  'room:join': (payload: JoinRoomPayload, ack: (result: JoinRoomAck) => void) => void;
  'room:leave': () => void;
  'room:requestState': () => void;
  'lobby:updateSettings': (settings: Partial<LobbySettings>) => void;
  'lobby:start': () => void;
  'lobby:addBot': () => void;
  'lobby:kick': (playerId: string) => void;
  'game:chooseTrump': (suit: Suit) => void;
  'game:bid': (bid: number) => void;
  'game:playCard': (cardId: string) => void;
  'game:advance': () => void;
  'game:restart': () => void;
}

export type GameSocketEvents = {
  clientToServer: ClientToServerEvents;
  serverToClient: ServerToClientEvents;
};
