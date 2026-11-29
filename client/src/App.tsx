import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { PlayerProfile } from '@wizcord/shared';
import { useGameSounds } from './audio/useSound';
import { Toasts } from './components/Toasts';
import { useGameSession } from './hooks/useGameSession';
import {
  initDiscordContext,
  isDiscordFrame,
  readMockProfile,
  type AppContext,
} from './lib/discord';
import { GameScreen } from './screens/GameScreen';
import { LobbyScreen } from './screens/LobbyScreen';
import { MockEntryScreen } from './screens/MockEntryScreen';

type Boot =
  | { status: 'loading' }
  | { status: 'ready'; context: AppContext }
  | { status: 'error'; message: string };

interface MockEntry {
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
  context,
  roomCode,
  onExit,
}: {
  context: AppContext;
  roomCode: string | null;
  onExit: () => void;
}) {
  const { state, connected, status, error, toasts, dismissToast, actions } = useGameSession({
    context,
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
  const [boot, setBoot] = useState<Boot>({ status: 'loading' });
  const [mockEntry, setMockEntry] = useState<MockEntry | null>(null);
  const [exited, setExited] = useState(false);

  useEffect(() => {
    let cancelled = false;

    if (!isDiscordFrame()) {
      setBoot({
        status: 'ready',
        context: { mode: 'mock', instanceId: null, profile: readMockProfile() },
      });
      return;
    }

    initDiscordContext()
      .then((context) => {
        if (!cancelled) setBoot({ status: 'ready', context });
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setBoot({
            status: 'error',
            message: error instanceof Error ? error.message : 'Unbekannter Startfehler',
          });
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const handleExit = useCallback(() => {
    setMockEntry(null);
    setExited(true);
  }, []);

  const activeContext = useMemo<AppContext | null>(() => {
    if (boot.status !== 'ready') return null;
    if (boot.context.mode === 'discord' || !mockEntry) return boot.context;
    return { mode: 'mock', instanceId: null, profile: mockEntry.profile };
  }, [boot, mockEntry]);

  if (boot.status === 'loading') {
    return <CenterPanel title="Wizcord">Die magische Kartenwelt erwacht …</CenterPanel>;
  }

  if (boot.status === 'error') {
    return (
      <CenterPanel title="Start fehlgeschlagen">
        <p>{boot.message}</p>
        <p className="mt-2 text-sm text-parchment/50">Prüfe VITE_DISCORD_CLIENT_ID und die URL-Mappings.</p>
      </CenterPanel>
    );
  }

  if (exited) {
    return (
      <CenterPanel title="Raum verlassen">
        <p>Du bist nicht mehr mit einer Wizcord-Partie verbunden.</p>
        <button
          type="button"
          onClick={() => {
            setExited(false);
            setMockEntry(null);
          }}
          className="plaque-button mt-6 text-sm text-gold"
        >
          Neuen Raum öffnen
        </button>
      </CenterPanel>
    );
  }

  if (activeContext?.mode === 'mock' && !mockEntry) {
    return (
      <MockEntryScreen
        onStart={(profile, roomCode) => setMockEntry({ profile, roomCode })}
      />
    );
  }

  if (!activeContext) return null;

  return (
    <div className="app-shell min-h-screen">
      <GameRoot
        context={activeContext}
        roomCode={activeContext.instanceId ? null : (mockEntry?.roomCode ?? null)}
        onExit={handleExit}
      />
    </div>
  );
}
