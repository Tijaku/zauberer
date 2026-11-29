import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type MutableRefObject,
} from 'react';
import type { ClientGameState, PlayedCard } from '@wizcord/shared';
import { soundEngine } from './soundEngine';

/** React-facing volume/mute state plus first-interaction AudioContext unlock. */
export function useSoundSettings() {
  const [volume, setVolumeState] = useState(() => soundEngine.getVolume());
  const [muted, setMutedState] = useState(() => soundEngine.isMuted());

  useEffect(
    () =>
      soundEngine.subscribe(() => {
        setVolumeState(soundEngine.getVolume());
        setMutedState(soundEngine.isMuted());
      }),
    [],
  );

  useEffect(() => {
    const unlock = () => {
      soundEngine.unlock();
    };
    window.addEventListener('pointerdown', unlock, { once: true, passive: true });
    window.addEventListener('keydown', unlock, { once: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, []);

  const setVolume = useCallback((value: number) => soundEngine.setVolume(value), []);
  const toggleMuted = useCallback(() => {
    soundEngine.unlock();
    soundEngine.toggleMuted();
  }, []);
  const unlock = useCallback(() => {
    soundEngine.unlock();
  }, []);

  return { volume, muted, setVolume, toggleMuted, unlock };
}

interface Snapshot {
  phase: ClientGameState['phase'];
  round: number;
  currentPlayerId: string | null;
  cardIds: string[];
  cards: PlayedCard[];
  completedKey: string | null;
}

function snapshotOf(state: ClientGameState): Snapshot {
  const trick = state.lastCompletedTrick;
  return {
    phase: state.phase,
    round: state.round,
    currentPlayerId: state.currentPlayerId,
    cardIds: state.currentTrick.map((played) => played.card.id),
    cards: state.currentTrick,
    completedKey: trick
      ? `${state.round}:${trick.trickNumber}:${trick.winnerId}`
      : null,
  };
}

/**
 * Derives one-shot sounds from authoritative state transitions.
 *
 * The first state (and every state right after a reconnect) only establishes a
 * baseline, so historical events are never replayed in a burst.
 */
export function useGameSounds(
  state: ClientGameState | null,
  connected: boolean,
  localPlays: MutableRefObject<Set<string>>,
): void {
  const previous = useRef<Snapshot | null>(null);
  const wasConnected = useRef(false);

  useEffect(() => {
    const reconnected = !wasConnected.current && connected;
    wasConnected.current = connected;

    if (!state) {
      previous.current = null;
      return;
    }
    if (!connected) return;

    const current = snapshotOf(state);
    const before = previous.current;
    previous.current = current;

    if (!before || reconnected) {
      localPlays.current.clear();
      return;
    }

    if (before.phase === 'lobby' && current.phase !== 'lobby') {
      localPlays.current.clear();
      soundEngine.playCardDeal();
    } else if (current.round !== before.round) {
      localPlays.current.clear();
      soundEngine.playCardDeal();
    }

    if (
      current.currentPlayerId === state.you.id &&
      current.currentPlayerId !== before.currentPlayerId &&
      (state.phase === 'bidding' ||
        state.phase === 'playing' ||
        state.phase === 'trumpSelection')
    ) {
      soundEngine.playYourTurn();
    }

    for (const played of current.cards) {
      if (before.cardIds.includes(played.card.id)) continue;
      // The local click already produced immediate feedback – don't double it.
      if (localPlays.current.delete(played.card.id)) continue;
      soundEngine.playCardForKind(played.card.kind);
    }

    if (current.completedKey && current.completedKey !== before.completedKey) {
      soundEngine.playTrickWon(state.lastCompletedTrick?.winnerId === state.you.id);
    }
  }, [state, connected, localPlays]);
}
