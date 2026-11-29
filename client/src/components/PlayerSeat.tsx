import type { ClientPlayer } from '@wizcord/shared';
import { Bot, Crown, WifiOff, X } from 'lucide-react';
import { signedScore } from '../lib/ui';
import { Avatar } from './Avatar';

interface PlayerSeatProps {
  player: ClientPlayer;
  isYou?: boolean;
  onKick?: (playerId: string) => void;
}

export function PlayerSeat({ player, isYou = false, onKick }: PlayerSeatProps) {
  const bidText = player.bidSubmitted ? (player.bid ?? '?') : '–';

  return (
    <div
      className={`player-plaque group relative flex min-w-[13.5rem] items-center gap-3.5 px-4 py-3 transition-all duration-200 ${
        player.isCurrentPlayer ? 'border-gold/70 shadow-[0_0_24px_rgba(212,175,55,0.32)]' : ''
      } ${!player.connected ? 'opacity-50' : ''}`}
    >
      <Avatar
        name={player.name}
        src={player.avatarUrl}
        size="md"
        connected={player.connected}
        className={player.isCurrentPlayer ? 'animate-halo-pulse' : ''}
      />

      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <span className="truncate font-display text-lg font-bold text-parchment">
            {player.name}
            {isYou && <span className="ml-1 text-sm font-normal text-parchment/60">(du)</span>}
          </span>
          {player.isBot && (
            <span className="flex items-center gap-1 rounded-full border border-arcane/40 bg-arcane/20 px-2 py-0.5 text-xs font-bold uppercase tracking-wide text-[#c4b5fd]">
              <Bot className="h-4 w-4" /> Bot
            </span>
          )}
          {player.isHost && <Crown className="h-5 w-5 shrink-0 text-gold" aria-label="Host" />}
          {!player.connected && <WifiOff className="h-5 w-5 shrink-0 text-parchment/60" />}
        </div>

        <div className="mt-1.5 flex flex-wrap items-center gap-x-3.5 gap-y-1 text-sm font-medium text-parchment/75">
          {player.isDealer && <span className="font-semibold text-gold">Geber</span>}
          <span title="Ansage">
            Ansage <span className="font-display text-base font-bold text-amber-200">{bidText}</span>
          </span>
          <span title="Stiche">
            Stiche <span className="font-display text-base font-bold text-amber-200">{player.tricksWon}</span>
          </span>
          <span title="Punkte">
            Punkte{' '}
            <span className="font-display text-base font-bold text-amber-200">
              {signedScore(player.score)}
            </span>
          </span>
        </div>
      </div>

      {onKick && (
        <button
          type="button"
          onClick={() => onKick(player.id)}
          title={`${player.name} entfernen`}
          className="absolute -right-2 -top-2 hidden rounded-full border border-rose-400/40 bg-[#6b1110] p-1 text-[#f9d9b4] group-hover:block hover:bg-[#8b1e1e]"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  );
}
