import { useEffect, useState, type MutableRefObject } from 'react';
import type { ClientGameState } from '@wizcord/shared';
import { BookOpen, LogOut, WifiOff } from 'lucide-react';
import { soundEngine } from '../audio/soundEngine';
import { AudioControls } from '../components/AudioControls';
import { Hand } from '../components/Hand';
import { DiscardModal, GameEndModal, RoundScoreModal, RulesModal } from '../components/Modals';
import { PlayerSeat } from '../components/PlayerSeat';
import { TrickArea } from '../components/TrickArea';
import type { GameActions } from '../hooks/useGameSession';

interface GameScreenProps {
  state: ClientGameState;
  connected: boolean;
  actions: GameActions;
  /** Card IDs already voiced by the local click, so effects don't double them. */
  localPlaysRef: MutableRefObject<Set<string>>;
}

/** Keep the final trick visible for a moment before the scoreboard covers it. */
const RESULT_MODAL_DELAY_MS = 2400;

export function GameScreen({ state, connected, actions, localPlaysRef }: GameScreenProps) {
  const [showRules, setShowRules] = useState(false);
  const [showDiscard, setShowDiscard] = useState(false);
  const [showResultModal, setShowResultModal] = useState(false);
  const resultKey = `${state.phase}:${state.round}`;

  useEffect(() => {
    if (state.phase !== 'roundEnd' && state.phase !== 'gameEnd') {
      setShowResultModal(false);
      return;
    }
    setShowResultModal(false);
    const timer = setTimeout(() => setShowResultModal(true), RESULT_MODAL_DELAY_MS);
    return () => clearTimeout(timer);
    // resultKey identifies a new result; unrelated state updates must not restart the timer.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resultKey]);

  useEffect(() => {
    if (showResultModal && (state.phase === 'roundEnd' || state.phase === 'gameEnd')) {
      soundEngine.playRoundEnd();
    }
  }, [showResultModal, state.phase]);

  const opponents = state.players
    .filter((player) => player.id !== state.you.id)
    .sort((left, right) => left.seat - right.seat);

  return (
    <main className="relative z-10 flex min-h-screen flex-col px-3 pb-0 pt-4 sm:px-6">
      <header className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-4">
          <div className="rune-altar grid h-14 w-14 place-items-center text-3xl text-gold">
            ✧
          </div>
          <div>
            <h1 className="gold-title font-display text-4xl font-bold tracking-[0.18em]">WIZCORD</h1>
            <p className="text-sm font-medium uppercase tracking-[0.2em] text-parchment/60 sm:text-base">
              Raum {state.roomCode} · Runde {state.round}/{state.maxRounds}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <AudioControls />
          {!connected && (
            <span className="flex items-center gap-2 rounded-xl border border-amber-400/30 bg-amber-500/10 px-4 py-2.5 text-base font-medium text-amber-100">
              <WifiOff className="h-5 w-5" /> Reconnect …
            </span>
          )}
          <button
            type="button"
            onClick={() => setShowRules(true)}
            className="plaque-button flex items-center gap-2 text-base font-semibold"
          >
            <BookOpen className="h-5 w-5" /> Regeln
          </button>
          <button
            type="button"
            onClick={actions.leave}
            className="plaque-button flex items-center gap-2 text-base font-semibold"
          >
            <LogOut className="h-5 w-5" /> Verlassen
          </button>
        </div>
      </header>

      <section className="mb-4 flex flex-wrap justify-center gap-3">
        {opponents.map((player) => (
          <PlayerSeat key={player.id} player={player} />
        ))}
      </section>

      <TrickArea
        state={state}
        onBid={actions.bid}
        onChooseTrump={actions.chooseTrump}
        onShowDiscard={() => setShowDiscard(true)}
      />
      <Hand
        state={state}
        onPlay={(cardId) => {
          const card = state.you.hand.find((held) => held.id === cardId);
          if (card) {
            soundEngine.playCardForKind(card.kind);
            localPlaysRef.current.add(card.id);
          }
          actions.playCard(cardId);
        }}
      />

      {showDiscard && (
        <DiscardModal state={state} onClose={() => setShowDiscard(false)} />
      )}
      {showResultModal && state.phase === 'roundEnd' && state.roundResult && (
        <RoundScoreModal state={state} onAdvance={actions.advance} />
      )}
      {showResultModal && state.phase === 'gameEnd' && state.gameResult && (
        <GameEndModal state={state} onRestart={actions.restart} />
      )}
      {showRules && <RulesModal onClose={() => setShowRules(false)} />}
    </main>
  );
}
