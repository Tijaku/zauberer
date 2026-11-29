import { useEffect, useState } from 'react';
import { Crown, Medal, Trophy } from 'lucide-react';
import type { HighscoreEntry } from '@wizcord/shared';
import { apiPath } from '../lib/discord';
import { Avatar } from './Avatar';

const TOP_LIMIT = 10;
const dateFormatter = new Intl.DateTimeFormat('de-DE', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
});

function isEntry(value: unknown): value is HighscoreEntry {
  if (!value || typeof value !== 'object') return false;
  const entry = value as Record<string, unknown>;
  return (
    typeof entry.id === 'string' &&
    typeof entry.playerName === 'string' &&
    typeof entry.score === 'number' &&
    typeof entry.playerCount === 'number' &&
    typeof entry.roundsPlayed === 'number' &&
    typeof entry.date === 'string'
  );
}

function formatDate(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '–' : dateFormatter.format(date);
}

function RankBadge({ rank }: { rank: number }) {
  if (rank === 1) {
    return (
      <span
        className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-gold/70 bg-gold/15 shadow-[0_0_14px_rgba(212,175,55,0.35)]"
        title="Platz 1"
      >
        <Crown className="h-5 w-5 text-gold" />
      </span>
    );
  }
  if (rank === 2 || rank === 3) {
    return (
      <span
        className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-brass/40 bg-black/25"
        title={`Platz ${rank}`}
      >
        <Medal className={`h-5 w-5 ${rank === 2 ? 'text-[#cbd5e1]' : 'text-[#cd7f32]'}`} />
      </span>
    );
  }
  return (
    <span className="grid h-9 w-9 shrink-0 place-items-center font-display text-lg text-parchment/55">
      {rank}
    </span>
  );
}

export function HighscoreBoard() {
  const [entries, setEntries] = useState<HighscoreEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);

    fetch(apiPath('/api/highscores'), { signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error('Highscores nicht verfügbar');
        return response.json() as Promise<unknown>;
      })
      .then((data) => {
        const records = Array.isArray(data) ? data.filter(isEntry) : [];
        setEntries(
          records
            .slice()
            .sort((left, right) => right.score - left.score)
            .slice(0, TOP_LIMIT),
        );
        setFailed(false);
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, []);

  return (
    <section className="panel-ornate p-5 sm:p-7" aria-label="Allzeit-Highscores">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 font-display text-xl text-[#f7e3a6] sm:text-2xl">
          <Trophy className="h-5 w-5 text-gold" />
          Halle der Erzmagier
        </h2>
        <span className="rune-plaque px-3 py-1.5 text-[0.7rem] uppercase tracking-[0.2em] text-parchment/55">
          Allzeit
        </span>
      </div>
      <p className="mt-1 text-sm text-parchment/50">
        Die größten Taten aller Zeiten – ausschließlich von echten Spielern.
      </p>

      <div className="mt-5 space-y-2">
        {loading ? (
          <p className="rune-plaque px-4 py-6 text-center text-sm text-parchment/55">
            Die Chroniken werden gelesen …
          </p>
        ) : entries.length === 0 ? (
          <p className="rune-plaque px-4 py-6 text-center text-sm text-parchment/55">
            Noch keine Legenden verzeichnet – bestreite die erste Partie!
          </p>
        ) : (
          entries.map((entry, index) => (
            <div
              key={entry.id}
              className={`rune-plaque flex items-center gap-3 px-3 py-2.5 ${
                index === 0 ? 'border-gold/55 bg-gold/10' : ''
              }`}
            >
              <RankBadge rank={index + 1} />
              <Avatar name={entry.playerName} src={entry.avatarUrl} size="sm" />
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-semibold text-parchment">{entry.playerName}</div>
                <div className="mt-0.5 truncate text-[0.7rem] text-parchment/50">
                  {entry.playerCount} Spieler · {entry.roundsPlayed} Runden · {formatDate(entry.date)}
                </div>
              </div>
              <div className="shrink-0 text-right">
                <span className="font-display text-xl font-bold text-gold sm:text-2xl">{entry.score}</span>
                <span className="ml-1 text-xs text-gold/70">Pkt.</span>
              </div>
            </div>
          ))
        )}
      </div>

      {failed && !loading && (
        <p className="mt-3 text-center text-xs text-amber-100/60">
          Die Chroniken konnten gerade nicht geladen werden.
        </p>
      )}
    </section>
  );
}
