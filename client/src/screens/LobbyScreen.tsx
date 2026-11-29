import { useState } from 'react';
import { MAX_PLAYERS, type ClientGameState, type LobbySettings } from '@wizcord/shared';
import { Bot, Check, Copy, LogOut, Play, ShieldCheck, Sparkles } from 'lucide-react';
import { AudioControls } from '../components/AudioControls';
import { HighscoreBoard } from '../components/HighscoreBoard';
import { PlayerSeat } from '../components/PlayerSeat';
import type { GameActions } from '../hooks/useGameSession';
import { roomUrl } from '../lib/session';

interface LobbyScreenProps {
  state: ClientGameState;
  connected: boolean;
  actions: GameActions;
}

function Toggle({
  checked,
  onChange,
  label,
  description,
  disabled,
}: {
  checked: boolean;
  onChange: (value: boolean) => void;
  label: string;
  description: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`rune-plaque flex w-full items-center justify-between gap-4 px-4 py-3 text-left transition-all duration-200 ${
        checked ? 'border-gold/60' : ''
      } ${disabled ? 'opacity-45' : 'hover:border-gold/40'}`}
    >
      <span>
        <span className="block text-base font-semibold text-parchment">{label}</span>
        <span className="mt-1 block text-sm text-parchment/60">{description}</span>
      </span>
      <span
        className={`relative h-6 w-11 shrink-0 rounded-full border transition-colors ${
          checked ? 'border-gold/70 bg-gold/70' : 'border-brass/30 bg-black/40'
        }`}
      >
        <span
          className={`absolute top-0.5 h-5 w-5 rounded-full shadow transition-transform ${
            checked ? 'translate-x-5 bg-[#f7e3a6]' : 'translate-x-0.5 bg-parchment/50'
          }`}
        />
      </span>
    </button>
  );
}

export function LobbyScreen({ state, connected, actions }: LobbyScreenProps) {
  const [copied, setCopied] = useState(false);
  const isHost = state.hostId === state.you.id;
  const readyPlayers = state.players.filter((player) => player.connected).length;
  const canStart = isHost && connected && readyPlayers >= 3 && state.players.length <= MAX_PLAYERS;

  const copyRoomLink = async () => {
    try {
      await navigator.clipboard.writeText(roomUrl(state.roomCode));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const update = (patch: Partial<LobbySettings>) => actions.updateSettings(patch);

  return (
    <main className="relative z-10 mx-auto flex min-h-screen w-full max-w-6xl flex-col gap-6 px-4 py-8 sm:px-8">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="rune-altar grid h-14 w-14 place-items-center text-2xl text-gold animate-float">
            ✧
          </div>
          <div>
            <h1 className="gold-title font-display text-4xl tracking-[0.2em]">WIZCORD</h1>
            <p className="text-xs uppercase tracking-[0.24em] text-parchment/45">Das magische Stichspiel</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <AudioControls />
          <button
            type="button"
            onClick={copyRoomLink}
            className="plaque-button flex items-center gap-2 text-sm"
            title="Einladungslink kopieren"
            aria-label={`Einladungslink für Raum ${state.roomCode} kopieren`}
          >
            {copied ? <Check className="h-4 w-4 text-emerald-300" /> : <Copy className="h-4 w-4" />}
            <span className="text-parchment/55">Raumlink</span>
            <span className="font-display font-bold tracking-widest text-gold">{state.roomCode}</span>
          </button>
          <button
            type="button"
            onClick={actions.leave}
            className="plaque-button flex items-center gap-2 text-sm"
          >
            <LogOut className="h-4 w-4" />
            Verlassen
          </button>
        </div>
      </header>

      <div className="grid flex-1 gap-6 lg:grid-cols-[1.4fr_1fr]">
        <section className="panel-ornate p-5 sm:p-7">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 font-display text-2xl text-[#f7e3a6]">
              <Sparkles className="h-5 w-5 text-gold" />
              Spieler
            </h2>
            <span className="rune-plaque px-3 py-1.5 text-sm text-parchment/65">
              {readyPlayers} / {MAX_PLAYERS} bereit
            </span>
          </div>

          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            {Array.from({ length: MAX_PLAYERS }, (_, index) => {
              const player = state.players[index];
              if (!player) {
                return (
                  <div
                    key={`empty-${index}`}
                    className="flex min-h-[5.25rem] items-center gap-3 rounded-xl border border-dashed border-brass/25 px-4 text-base text-parchment/35"
                  >
                    <span className="grid h-11 w-11 place-items-center rounded-full border border-brass/25">+</span>
                    Wartet auf Spieler …
                  </div>
                );
              }
              return (
                <PlayerSeat
                  key={player.id}
                  player={player}
                  isYou={player.id === state.you.id}
                  onKick={isHost && player.id !== state.you.id ? actions.kick : undefined}
                />
              );
            })}
          </div>

          <div className="mt-6 flex flex-col items-center gap-3 border-t border-brass/25 pt-6">
            <button
              type="button"
              disabled={!isHost || !connected || state.players.length >= MAX_PLAYERS}
              onClick={actions.addBot}
              title="Bot-Platz vor dem Spielstart füllen"
              className="plaque-button flex items-center gap-2 border-arcane/40 text-[#c4b5fd] disabled:opacity-35"
            >
              <Bot className="h-4 w-4" />
              Bot hinzufügen
            </button>
            <button
              type="button"
              disabled={!canStart}
              onClick={actions.start}
              className="brass-button flex w-full max-w-sm items-center justify-center gap-2 font-display text-lg tracking-wide"
            >
              <Play className="h-5 w-5 fill-current" />
              {isHost ? 'Spiel starten' : 'Warte auf den Host …'}
            </button>
            <p className="text-center text-sm text-parchment/55">
              {isHost
                ? readyPlayers >= 3
                  ? 'Alle Spieler sind bereit.'
                  : 'Mindestens 3 Spieler werden benötigt.'
                : 'Der Host startet die Partie, sobald alle da sind.'}
            </p>
          </div>
        </section>

        <section className="panel-ornate p-5 sm:p-7">
          <h2 className="flex items-center gap-2 font-display text-2xl text-[#f7e3a6]">
            <ShieldCheck className="h-5 w-5 text-gold" />
            Regeln
          </h2>

          <div className="mt-5 space-y-3">
            <Toggle
              checked={state.settings.plusMinusOne}
              onChange={(plusMinusOne) => update({ plusMinusOne })}
              disabled={!isHost}
              label="Plus / Minus One"
              description="Die Summe aller Ansagen darf nicht der Stichzahl entsprechen."
            />
            <Toggle
              checked={state.settings.plusMinusOneScope === 'everyRound'}
              onChange={(everyRound) =>
                update({ plusMinusOneScope: everyRound ? 'everyRound' : 'lastRound' })
              }
              disabled={!isHost || !state.settings.plusMinusOne}
              label="In jeder Runde anwenden"
              description="Sonst gilt die Regel nur in der letzten Runde."
            />
            <Toggle
              checked={state.settings.hiddenBids}
              onChange={(hiddenBids) => update({ hiddenBids })}
              disabled={!isHost}
              label="Verborgene Ansagen"
              description="Ansagen der anderen bleiben bis zum Ende der Ansagephase geheim."
            />
          </div>

          <div className="rune-plaque mt-6 p-4 text-sm leading-relaxed text-parchment/65">
            <p className="font-semibold text-parchment/90">Kurzfassung</p>
            <p className="mt-2">
              Runde 1 beginnt mit 1 Karte pro Spieler; jede weitere Runde eine mehr.
              Wer seine Ansage trifft, erhält 20 + 10 pro Stich, sonst −10 je Differenz.
            </p>
          </div>

          {!connected && (
            <p className="rune-plaque mt-4 border-amber-400/30 px-4 py-2.5 text-center text-sm text-amber-100/85">
              Verbindung unterbrochen – Reconnect läuft …
            </p>
          )}
        </section>
      </div>

      <HighscoreBoard />
    </main>
  );
}
