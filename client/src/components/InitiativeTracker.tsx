import type { ClientGameState, ClientPlayer } from '@wizcord/shared';
import { Check, ChevronRight, Star } from 'lucide-react';
import { Avatar } from './Avatar';

interface InitiativeTrackerProps {
  state: ClientGameState;
}

interface TurnEntry {
  player: ClientPlayer;
  isStart: boolean;
  isActive: boolean;
  isDone: boolean;
  isYou: boolean;
}

/** Players in the exact order in which they act this round/trick. */
function turnOrder(state: ClientGameState): ClientPlayer[] {
  const players = [...state.players].sort((left, right) => left.seat - right.seat);
  if (players.length === 0) return [];

  const firstPlayerId = players[0]?.id ?? '';
  const dealerIndex = Math.max(
    0,
    players.findIndex((player) => player.id === state.dealerId),
  );

  let startIndex: number;
  if (state.phase === 'trumpSelection') {
    startIndex = dealerIndex;
  } else if (state.phase === 'bidding') {
    startIndex = (dealerIndex + 1) % players.length;
  } else {
    const leaderId =
      state.currentTrick[0]?.playerId ??
      state.currentPlayerId ??
      state.lastCompletedTrick?.winnerId ??
      firstPlayerId;
    const leaderIndex = players.findIndex((player) => player.id === leaderId);
    startIndex = leaderIndex >= 0 ? leaderIndex : dealerIndex;
  }

  return Array.from(
    { length: players.length },
    (_, offset) => players[(startIndex + offset) % players.length]!,
  );
}

function buildEntries(state: ClientGameState): TurnEntry[] {
  const ordered = turnOrder(state);
  const bidding = state.phase === 'bidding';
  const playing = state.phase === 'playing';
  const finished = state.phase === 'roundEnd' || state.phase === 'gameEnd';

  return ordered.map((player, index) => ({
    player,
    isStart: index === 0,
    isActive:
      player.id === state.currentPlayerId &&
      (bidding || playing || state.phase === 'trumpSelection'),
    isDone: bidding
      ? player.bidSubmitted
      : playing
        ? state.currentTrick.some((played) => played.playerId === player.id)
        : finished,
    isYou: player.id === state.you.id,
  }));
}

export function InitiativeTracker({ state }: InitiativeTrackerProps) {
  const entries = buildEntries(state);
  const youIndex = entries.findIndex((entry) => entry.isYou);

  return (
    <aside
      aria-label="Zugreihenfolge"
      className="rune-plaque flex flex-row gap-2 overflow-x-auto p-2.5 md:max-h-full md:flex-col md:overflow-x-hidden md:overflow-y-auto"
    >
      <div className="hidden px-1 pb-1 font-display text-sm font-bold uppercase tracking-wider text-gold/85 md:block">
        Ablauf
      </div>

      {entries.map((entry, index) => (
        <div
          key={entry.player.id}
          title={
            entry.isActive
              ? `${entry.player.name} ist am Zug`
              : entry.isDone
                ? `${entry.player.name} hat diesen Durchgang abgeschlossen`
                : entry.isYou
                  ? 'Du'
                  : index > youIndex
                    ? 'Nach dir dran'
                    : entry.player.name
          }
          className={`flex shrink-0 items-center gap-2.5 rounded-lg border px-3 py-2 transition-all duration-200 md:w-full ${
            entry.isActive
              ? 'border-gold/75 bg-gold/10 shadow-[0_0_18px_rgba(212,175,55,0.4)]'
              : entry.isDone
                ? 'border-brass/20 bg-black/25 opacity-55'
                : 'border-brass/30 bg-black/20'
          } ${entry.isYou ? 'ring-1 ring-arcane/60' : ''}`}
        >
          <span
            className={`w-6 shrink-0 text-center font-display text-base font-bold sm:text-lg ${
              entry.isStart ? 'text-gold' : 'text-parchment/55'
            }`}
            aria-label={entry.isStart ? 'Startspieler' : `Position ${index + 1}`}
          >
            {entry.isStart ? <Star className="inline h-5 w-5 fill-current" /> : `${index + 1}.`}
          </span>

          <Avatar
            name={entry.player.name}
            src={entry.player.avatarUrl}
            size="sm"
            connected={entry.player.connected}
          />

          <span className="min-w-0 flex-1 truncate text-base font-semibold text-parchment">
            {entry.player.name}
            {entry.isYou && <span className="ml-1 text-sm text-gold">(Du)</span>}
            {entry.isActive && (
              <span className="block text-sm font-semibold text-gold">Am Zug</span>
            )}
          </span>

          {entry.isDone && <Check className="h-5 w-5 shrink-0 text-emerald-300" />}
          {entry.isActive && <ChevronRight className="h-5 w-5 shrink-0 text-gold" />}
        </div>
      ))}
    </aside>
  );
}
