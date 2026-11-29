import { useState } from 'react';
import { Sparkles } from 'lucide-react';
import type { PlayerProfile } from '@wizcord/shared';
import { HighscoreBoard } from '../components/HighscoreBoard';
import { readMockProfile, saveMockProfile } from '../lib/discord';
import { roomCodeFromQuery } from '../lib/session';

interface MockEntryScreenProps {
  onStart: (profile: PlayerProfile, roomCode: string | null) => void;
}

export function MockEntryScreen({ onStart }: MockEntryScreenProps) {
  const initial = readMockProfile();
  const [name, setName] = useState(initial.name);
  const [roomCode, setRoomCode] = useState(roomCodeFromQuery() ?? '');

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const profile: PlayerProfile = {
      name: name.trim() || initial.name,
      avatarUrl: null,
      discordId: null,
    };
    saveMockProfile(profile);
    onStart(profile, roomCode.trim() || null);
  };

  return (
    <main className="relative z-10 mx-auto grid min-h-screen w-full max-w-6xl items-start gap-6 px-4 py-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:items-center">
      <form onSubmit={submit} className="panel-ornate w-full animate-slide-up p-7 sm:p-9">
        <div className="text-center">
          <div className="rune-altar mx-auto grid h-14 w-14 place-items-center text-2xl text-gold animate-float">
            <Sparkles className="h-7 w-7" />
          </div>
          <h1 className="gold-title mt-4 font-display text-4xl tracking-[0.2em]">WIZCORD</h1>
          <p className="mt-2 text-sm text-parchment/60">
            Im Browser spielen – teile den Raumcode oder den Link mit deinen Freunden.
          </p>
        </div>

        <label className="mt-8 block">
          <span className="text-xs uppercase tracking-[0.2em] text-parchment/50">Dein Name</span>
          <input
            value={name}
            onChange={(event) => setName(event.target.value.slice(0, 24))}
            maxLength={24}
            autoFocus
            className="ink-field mt-2"
            placeholder="Merlin"
          />
        </label>

        <label className="mt-4 block">
          <span className="text-xs uppercase tracking-[0.2em] text-parchment/50">Raumcode (optional)</span>
          <input
            value={roomCode}
            onChange={(event) => setRoomCode(event.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8))}
            className="ink-field mt-2 font-display tracking-[0.25em] text-[#5c3b0d]"
            placeholder="Leer lassen = neuer Raum"
          />
          <span className="mt-1.5 block text-[0.7rem] text-parchment/45">
            Gleiche Code eingeben, um einem bestehenden Raum beizutreten.
          </span>
        </label>

        <button type="submit" className="brass-button mt-7 w-full font-display text-lg tracking-wide">
          Wizcord-Raum öffnen
        </button>
      </form>

      <HighscoreBoard />
    </main>
  );
}
