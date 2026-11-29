import { useCallback, useRef, useState } from 'react';
import type { PlayerProfile } from '@wizcord/shared';
import { useGameSounds } from './audio/useSound';
import { Toasts } from './components/Toasts';
import { useGameSession } from './hooks/useGameSession';
import { GameScreen } from './screens/GameScreen';
import { LobbyScreen } from './screens/LobbyScreen';
import { EntryScreen } from './screens/EntryScreen';

interface Entry {
  profile: PlayerProfile;
  roomCode: string | null;
}

function CenterPanel({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="app-shell grid place-items-center px-6 text-center">
      <div className="panel-ornate max-w-lg animate-slide-up p-8">
        <h1 className="gold-title font-display text-3xl">{title}</h1>
        <div className="mt-3 text-parchment/75">{children}</div>
      </div>
    </div>
  );
}

function GameRoot({
  profile,
  roomCode,
  onExit,
}: {
  profile: PlayerProfile;
  roomCode: string | null;
  onExit: () => void;
}) {
  const { state, connected, status, error, toasts, dismissToast, actions } = useGameSession({
    profile,
    roomCode,
    onExit,
  });
  const localPlaysRef = useRef<Set<string>>(new Set());

  useGameSounds(state, connected, localPlaysRef);

  return (
    <>
      {!state && status === 'connecting' && (
        <CenterPanel title="Magie wird geladen …">
          <p>Verbinde mit dem Wizcord-Server …</p>
        </CenterPanel>
      )}

      {!state && status === 'error' && (
        <CenterPanel title="Verbindung nicht möglich">
          <p>{error ?? 'Unbekannter Fehler'}</p>
          <div className="mt-6 flex justify-center gap-3">
            <button type="button" onClick={actions.retry} className="plaque-button text-sm text-gold">
              Erneut versuchen
            </button>
            <button type="button" onClick={onExit} className="plaque-button text-sm">
              Zurück
            </button>
          </div>
        </CenterPanel>
      )}

      {state && state.phase === 'lobby' && (
        <LobbyScreen state={state} connected={connected} actions={actions} />
      )}
      {state && state.phase !== 'lobby' && (
        <GameScreen
          state={state}
          connected={connected}
          actions={actions}
          localPlaysRef={localPlaysRef}
        />
      )}

      <Toasts toasts={toasts} onDismiss={dismissToast} />
    </>
  );
}

export default function App() {
  const [entry, setEntry] = useState<Entry | null>(null);
  const [exited, setExited] = useState(false);

  const handleExit = useCallback(() => {
    setEntry(null);
    setExited(true);
  }, []);

  if (exited) {
    return (
      <CenterPanel title="Raum verlassen">
        <p>Du bist nicht mehr mit einer Wizcord-Partie verbunden.</p>
        <button
          type="button"
          onClick={() => {
            setExited(false);
            setEntry(null);
          }}
          className="plaque-button mt-6 text-sm text-gold"
        >
          Neuen Raum öffnen
        </button>
      </CenterPanel>
    );
  }

  if (!entry) {
    return <EntryScreen onStart={(profile, roomCode) => setEntry({ profile, roomCode })} />;
  }

  return (
    <div className="app-shell min-h-screen">
      <GameRoot profile={entry.profile} roomCode={entry.roomCode} onExit={handleExit} />
    </div>
  );
}
