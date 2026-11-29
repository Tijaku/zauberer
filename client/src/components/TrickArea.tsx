import { useEffect, useState } from 'react';
import type { ClientGameState, CompletedTrick, Suit } from '@wizcord/shared';
import { SUIT_META, suitLabel, suitLabelWithElement } from '../lib/ui';
import { CardView } from './CardView';
import { InitiativeTracker } from './InitiativeTracker';
import { BiddingPanel, TrumpSelectionPanel } from './Modals';
import { SuitIcon } from './SuitIcon';

interface TrickAreaProps {
  state: ClientGameState;
  onBid: (bid: number) => void;
  onChooseTrump: (suit: Suit) => void;
  onShowDiscard: () => void;
}

/** How long a finished trick stays on the table before the next one begins. */
const COMPLETED_TRICK_HOLD_MS = 2400;

function statusText(state: ClientGameState): string {
  const current = state.players.find((player) => player.id === state.currentPlayerId)?.name ?? '–';

  if (state.phase === 'trumpSelection') return `${current} wählt die Trumpffarbe …`;
  if (state.phase === 'bidding') {
    return state.you.canBid ? '' : `${current} sagt gerade seine Stiche an…`;
  }
  if (state.phase === 'playing') {
    return state.you.canPlay ? 'Du bist am Zug – wähle eine Karte' : `${current} spielt eine Karte …`;
  }
  if (state.phase === 'roundEnd') return 'Runde beendet – Punkte werden verteilt';
  if (state.phase === 'gameEnd') return 'Das Spiel ist vorbei';
  return '';
}

function RuneWatermark() {
  return (
    <div className="pointer-events-none absolute inset-0 grid place-items-center text-gold opacity-[0.11]" aria-hidden>
      <svg
        viewBox="0 0 200 200"
        className="h-80 w-80 animate-[spin_90s_linear_infinite] sm:h-96 sm:w-96"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.1"
      >
        <circle cx="100" cy="100" r="92" />
        <circle cx="100" cy="100" r="74" strokeDasharray="2 7" />
        <circle cx="100" cy="100" r="44" />
        <path d="M100 8v28M100 164v28M8 100h28M164 100h28" />
        <path d="m100 42 16 27H84l16-27ZM158 100l-27 16v-32l27 16ZM100 158l-16-27h32l-16 27ZM42 100l27-16v32l-27-16Z" />
        <path d="M100 74v52M74 100h52M82 82l36 36M118 82l-36 36" strokeDasharray="3 5" />
      </svg>
    </div>
  );
}

export function TrickArea({ state, onBid, onChooseTrump, onShowDiscard }: TrickAreaProps) {
  const lead = state.leadSuit ? SUIT_META[state.leadSuit] : null;
  const trumpMeta = state.trumpSuit ? SUIT_META[state.trumpSuit] : null;
  const completedTrick = state.lastCompletedTrick;
  const completedKey = completedTrick
    ? `${state.round}:${completedTrick.trickNumber}:${completedTrick.winnerId}`
    : null;
  const [heldTrick, setHeldTrick] = useState<CompletedTrick | null>(null);

  useEffect(() => {
    if (!completedKey || !completedTrick) return;
    setHeldTrick(completedTrick);
    const timer = setTimeout(() => setHeldTrick(null), COMPLETED_TRICK_HOLD_MS);
    return () => clearTimeout(timer);
    // The key identifies a newly completed trick; other state updates must not restart the timer.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [completedKey]);

  const actionPanel = state.you.canBid ? (
    <BiddingPanel state={state} onBid={onBid} />
  ) : state.you.canChooseTrump ? (
    <TrumpSelectionPanel state={state} onChoose={onChooseTrump} />
  ) : null;

  const showHeldTrick =
    heldTrick !== null && state.currentTrick.length === 0 && actionPanel === null && state.phase === 'playing';
  const visibleCards = showHeldTrick && heldTrick ? heldTrick.cards : state.currentTrick;
  const heldWinner = showHeldTrick && heldTrick
    ? state.players.find((player) => player.id === heldTrick.winnerId)
    : undefined;
  const lastWinner = state.players.find(
    (player) => player.id === state.lastCompletedTrick?.winnerId,
  );
  const status = heldWinner
    ? `Stich von ${heldWinner.name} gewonnen – nächster Stich folgt …`
    : statusText(state);
  const showStatusLayer = actionPanel === null;

  return (
    <section className="table-felt relative flex min-h-[24rem] flex-1 flex-col overflow-hidden rounded-[2rem] border border-brass/35 px-4 py-5 sm:min-h-[31rem] sm:px-8">
      <div className="pointer-events-none absolute inset-0 animate-candle-flicker opacity-30 [background:radial-gradient(circle_at_50%_46%,rgba(212,175,55,0.16),transparent_58%)]" />

      <div className="relative z-20 flex items-start justify-between gap-4">
        <div className="rune-altar relative flex items-center gap-4 px-4 py-3">
          {trumpMeta && (
            <div
              className="pointer-events-none absolute inset-0 animate-pulse rounded-[inherit]"
              style={{ boxShadow: `inset 0 0 26px ${trumpMeta.hex}44, 0 0 16px ${trumpMeta.hex}33` }}
            />
          )}
          <div className="relative">
            {state.trumpCard ? (
              <CardView card={state.trumpCard} size="sm" label={`Trumpf: ${suitLabelWithElement(state.trumpSuit)}`} />
            ) : (
              <div className="grid h-[4.5rem] w-12 place-items-center rounded-lg border border-dashed border-brass/40 text-2xl text-gold/40">
                ✧
              </div>
            )}
          </div>
          <div className="relative">
            <div className="text-sm font-semibold uppercase tracking-[0.2em] text-gold/80">Trumpf</div>
            <div className={`font-display text-lg font-bold sm:text-xl ${trumpMeta ? trumpMeta.text : 'text-parchment/55'}`}>
              {state.trumpSelectionPending ? 'Geber wählt …' : suitLabelWithElement(state.trumpSuit)}
            </div>
          </div>
        </div>

        <div className="flex flex-col items-end gap-2.5">
          <div className="rune-plaque px-4 py-3 text-right">
            <div className="text-sm font-semibold uppercase tracking-[0.2em] text-gold/80">Runde</div>
            <div className="font-display text-lg font-bold text-parchment sm:text-xl">
              {state.round} <span className="text-parchment/50">/ {state.maxRounds}</span>
            </div>
            <div className="text-sm font-medium text-parchment/70">{state.cardsThisRound} Karten</div>
          </div>

          <button
            type="button"
            onClick={onShowDiscard}
            title="Ablagestapel anzeigen"
            className="plaque-button flex items-center gap-2.5 text-base font-semibold text-parchment/85 hover:text-gold"
          >
            <span className="relative block h-10 w-7 shrink-0" aria-hidden>
              <span className="absolute inset-0 -rotate-[10deg] rounded border border-parchment/25 bg-parchment/10" />
              <span className="absolute inset-0 rotate-[8deg] rounded border border-parchment/25 bg-parchment/10" />
              <span className="absolute inset-0 rounded border border-gold/60 bg-parchment/25" />
            </span>
            Ablage
          </button>
        </div>
      </div>

      <div className="relative z-10 flex flex-1 flex-col gap-3 py-3 md:flex-row md:items-center md:gap-4">
        <div className="shrink-0 md:h-full md:w-[13.75rem]">
          <InitiativeTracker state={state} />
        </div>

        {/* Rune and trick share this exact centre; hints are positioned independently below. */}
        <div className="relative flex min-w-0 flex-1 items-center justify-center">
          <RuneWatermark />

          <div className="relative z-10 flex w-full items-center justify-center">
            {actionPanel ?? (
              <div className="flex min-h-[11.5rem] flex-wrap items-center justify-center gap-3 sm:gap-4">
                {visibleCards.length === 0 ? (
                  <div className="rounded-full border border-brass/30 bg-black/35 px-6 py-4 text-base font-medium text-parchment/60">
                    Der Stich wartet auf die erste Karte
                  </div>
                ) : (
                  visibleCards.map((played, index) => {
                    const player = state.players.find((candidate) => candidate.id === played.playerId);
                    const center = (visibleCards.length - 1) / 2;
                    const rotation = (index - center) * 3;
                    const arc = Math.abs(index - center) * 3;
                    return (
                      <div
                        key={`${played.playerId}-${played.card.id}-${index}`}
                        className="flex animate-slide-up flex-col items-center gap-2"
                        style={{
                          transform: `translateY(${arc}px) rotate(${rotation}deg)`,
                          zIndex: index,
                        }}
                      >
                        <CardView card={played.card} size="trick" />
                        <span
                          className={`max-w-[7.5rem] truncate rounded-full px-3 py-1 text-center text-sm font-semibold ${
                            heldWinner && played.playerId === heldWinner.id
                              ? 'bg-gold/25 text-[#f7e3a6]'
                              : player?.isCurrentPlayer
                                ? 'bg-arcane/25 text-[#c4b5fd]'
                                : 'bg-black/55 text-parchment/85'
                          }`}
                        >
                          {player?.name ?? '–'}
                        </span>
                      </div>
                    );
                  })
                )}
              </div>
            )}
          </div>

          {showStatusLayer && (
            <div className="pointer-events-none absolute inset-x-0 top-[calc(50%+108px)] z-20 flex flex-col items-center gap-2 px-4 text-center">
              <div className="flex flex-wrap items-center justify-center gap-2">
                {lead && !showHeldTrick && (
                  <span className={`rune-plaque flex items-center gap-2 px-4 py-2 text-base font-semibold ${lead.text}`}>
                    <SuitIcon suit={state.leadSuit!} className="h-5 w-5" />
                    Angespielt: {suitLabel(state.leadSuit)}
                  </span>
                )}
                {lastWinner && !showHeldTrick && state.phase === 'playing' && (
                  <span className="rune-plaque px-4 py-2 text-base font-medium text-parchment/75">
                    Letzter Stich: {lastWinner.name}
                  </span>
                )}
              </div>
              {status && (
                <p className="text-lg font-semibold text-parchment sm:text-xl">
                  {status}
                </p>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
