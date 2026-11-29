import { useState, type ReactNode } from 'react';
import { SUITS, type ClientGameState, type DiscardEntry, type Suit } from '@wizcord/shared';
import { Crown, Trophy, X } from 'lucide-react';
import { soundEngine } from '../audio/soundEngine';
import { cardLabel, SUIT_META, signedScore, suitLabel } from '../lib/ui';
import { CardView } from './CardView';
import { ScoreHistoryChart } from './ScoreHistoryChart';
import { SuitIcon } from './SuitIcon';

interface ModalShellProps {
  children: ReactNode;
  wide?: boolean;
}

function ModalShell({ children, wide = false }: ModalShellProps) {
  return (
    // The backdrop is visual only: hand hover must keep working while a modal is open.
    <div className="pointer-events-none fixed inset-0 z-[90] grid place-items-center overflow-y-auto bg-black/80 p-4 backdrop-blur-sm animate-fade-in">
      <div
        className={`panel-ornate pointer-events-auto w-full ${wide ? 'max-w-3xl' : 'max-w-lg'} animate-slide-up p-7 sm:p-10`}
      >
        {children}
      </div>
    </div>
  );
}

/** Compact action panel that sits inside the table – trump and hand stay visible. */
function InlinePanel({
  children,
  parchment = false,
  className = 'max-w-xl p-3 sm:p-4',
}: {
  children: ReactNode;
  parchment?: boolean;
  className?: string;
}) {
  return (
    <div
      className={`w-full animate-slide-up ${parchment ? 'scroll-panel' : 'rune-plaque border-gold/40'} ${className}`}
    >
      {children}
    </div>
  );
}

export function DiscardModal({
  state,
  onClose,
}: {
  state: ClientGameState;
  onClose: () => void;
}) {
  const rounds = Array.from(new Set(state.discardPile.map((entry) => entry.round))).sort(
    (left, right) => left - right,
  );
  const [selectedRound, setSelectedRound] = useState<number | null>(null);
  const activeRound =
    selectedRound && rounds.includes(selectedRound)
      ? selectedRound
      : (rounds[rounds.length - 1] ?? state.round);

  const entries = state.discardPile.filter((entry) => entry.round === activeRound);
  const tricks = new Map<number, DiscardEntry[]>();
  for (const entry of entries) {
    const trickEntries = tricks.get(entry.trickNumber) ?? [];
    trickEntries.push(entry);
    tricks.set(entry.trickNumber, trickEntries);
  }
  const trickNumbers = Array.from(tricks.keys()).sort((left, right) => left - right);

  return (
    <ModalShell wide>
      <div className="flex items-start justify-between gap-4">
        <div>
          <div className="text-sm uppercase tracking-[0.28em] text-gold/70">Ablagestapel</div>
          <h2 className="gold-title mt-1 font-display text-3xl">Gespielte Karten</h2>
          <p className="mt-1 text-base text-parchment/60">
            {entries.length} Karte{entries.length === 1 ? '' : 'n'} in Runde {activeRound}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Ablagestapel schließen"
          className="plaque-button p-2.5 text-parchment/70 hover:text-parchment"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {rounds.length === 0 ? (
        <p className="mt-10 text-center text-base text-parchment/50">Noch keine Karten gespielt.</p>
      ) : (
        <>
          <div className="mt-4 flex gap-2 overflow-x-auto pb-1">
            {rounds.map((round) => (
              <button
                key={round}
                type="button"
                onClick={() => setSelectedRound(round)}
                className={`shrink-0 rounded-full border px-4 py-2 text-sm transition-all duration-200 ${
                  round === activeRound
                    ? 'border-gold/60 bg-gold/15 text-[#f7e3a6]'
                    : 'border-brass/30 bg-black/20 text-parchment/60 hover:text-parchment'
                }`}
              >
                Runde {round}
              </button>
            ))}
          </div>

          <div className="mt-4 max-h-[55vh] space-y-5 overflow-y-auto pr-1">
            {trickNumbers.map((trickNumber) => (
              <div key={trickNumber}>
                <div className="mb-2 flex items-center gap-3 text-xs uppercase tracking-[0.2em] text-gold/70">
                  <span>Stich {trickNumber}</span>
                  <span className="divider-gold flex-1" />
                </div>
                <div className="grid grid-cols-4 gap-2 sm:grid-cols-6 md:grid-cols-8">
                  {tricks.get(trickNumber)!.map((entry, index) => {
                    const player = state.players.find((candidate) => candidate.id === entry.playerId);
                    return (
                      <div
                        key={`${entry.card.id}-${entry.playerId}-${index}`}
                        className="flex flex-col items-center gap-1"
                      >
                        <CardView card={entry.card} size="xs" label={cardLabel(entry.card)} />
                        <span
                          className="max-w-[3.5rem] truncate text-xs text-parchment/60"
                          title={player?.name}
                        >
                          {player?.name ?? '–'}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </ModalShell>
  );
}

export function BiddingPanel({
  state,
  onBid,
}: {
  state: ClientGameState;
  onBid: (bid: number) => void;
}) {
  const options = Array.from({ length: state.cardsThisRound + 1 }, (_, index) => index);
  const forbidden = state.you.forbiddenBid;

  return (
    <InlinePanel parchment className="max-w-3xl px-5 py-4 sm:px-8 sm:py-5">
      <div className="text-center">
        <h2 className="font-display text-2xl font-bold text-[#3a2614] sm:text-3xl">
          Wie viele Stiche sagst du an?
        </h2>
        <p className="mt-1.5 text-sm text-[#5c4224] sm:text-base">
          Runde {state.round} von {state.maxRounds} · {state.cardsThisRound} Karten auf der Hand
        </p>
      </div>

      <div className="mt-4 flex flex-wrap justify-center gap-2">
        {options.map((bid) => {
          const blocked = bid === forbidden;
          return (
            <button
              key={bid}
              type="button"
              disabled={blocked}
              onClick={() => {
                soundEngine.playBidSelect();
                onBid(bid);
              }}
              title={blocked ? 'Diese Ansage ist wegen Plus/Minus verboten' : `${bid} Stiche ansagen`}
              className="brass-token"
            >
              {bid}
            </button>
          );
        })}
      </div>

      {forbidden !== null && (
        <p className="mt-3 rounded-lg border border-[#b91c1c]/40 bg-[#b91c1c]/10 px-4 py-2 text-center text-sm text-[#8b1e1e]">
          Plus/Minus-Regel: {forbidden} würde die Summe {state.cardsThisRound} ergeben.
        </p>
      )}

      <p className="mt-3 text-center text-sm leading-relaxed text-[#5c4224]/85">
        Exakte Ansage: +20 Punkte (+10 pro Stich) · Abweichung: −10 Punkte pro Stich Differenz
      </p>
    </InlinePanel>
  );
}

export function TrumpSelectionPanel({
  state,
  onChoose,
}: {
  state: ClientGameState;
  onChoose: (suit: Suit) => void;
}) {
  return (
    <InlinePanel className="max-w-2xl px-5 py-4 sm:px-7">
      <div className="text-center">
        <div className="font-display text-sm font-semibold uppercase tracking-[0.2em] text-gold/80 sm:text-base">
          Trumpf-Zauberer
        </div>
        <p className="mt-1.5 text-sm text-parchment/65 sm:text-base">
          Als Geber bestimmst du, welche Farbe in Runde {state.round} Trumpf ist.
        </p>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-3">
        {SUITS.map((suit) => {
          const meta = SUIT_META[suit];
          return (
            <button
              key={suit}
              type="button"
              onClick={() => onChoose(suit)}
              className={`flex flex-col items-center justify-center gap-1 rounded-xl border border-brass/35 px-3 py-3 text-sm font-semibold transition-all duration-200 sm:flex-row sm:gap-2 sm:text-base ${meta.text} ${meta.bg} hover:border-gold hover:shadow-glow`}
            >
              <SuitIcon suit={suit} className="h-7 w-7 shrink-0" />
              <span className="flex flex-col items-center leading-tight sm:items-start">
                {suitLabel(suit)}
                <span className="text-xs font-normal opacity-70">{meta.element}</span>
              </span>
            </button>
          );
        })}
      </div>
    </InlinePanel>
  );
}

export function RoundScoreModal({
  state,
  onAdvance,
}: {
  state: ClientGameState;
  onAdvance: () => void;
}) {
  const result = state.roundResult;
  if (!result) return null;

  const isHost = state.hostId === state.you.id;
  const isLastRound = state.round >= state.maxRounds;

  return (
    <ModalShell wide>
      <div className="text-center">
        <div className="text-sm uppercase tracking-[0.28em] text-gold/70">Runde {result.round}</div>
        <h2 className="gold-title mt-1 font-display text-3xl">Rundenabrechnung</h2>
        <p className="mt-1 text-base text-parchment/60">Trumpf: {suitLabel(result.trumpSuit)}</p>
      </div>

      <div className="rune-plaque mt-6 overflow-hidden">
        <table className="w-full text-left text-base">
          <thead className="bg-black/30 text-xs uppercase tracking-wider text-gold/70">
            <tr>
              <th className="px-4 py-2.5">Spieler</th>
              <th className="px-4 py-2.5 text-center">Ansage</th>
              <th className="px-4 py-2.5 text-center">Stiche</th>
              <th className="px-4 py-2.5 text-right">Punkte</th>
              <th className="px-4 py-2.5 text-right">Gesamt</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-brass/15">
            {result.players.map((row) => {
              const player = state.players.find((candidate) => candidate.id === row.playerId);
              const isYou = row.playerId === state.you.id;
              return (
                <tr key={row.playerId} className={isYou ? 'bg-gold/[0.08]' : ''}>
                  <td className="px-4 py-3 font-semibold text-parchment">
                    {player?.name ?? '–'} {isYou && <span className="text-xs text-parchment/45">(du)</span>}
                  </td>
                  <td className="px-4 py-3 text-center text-parchment/85">{row.bid}</td>
                  <td className="px-4 py-3 text-center text-parchment/85">{row.tricks}</td>
                  <td className={`px-4 py-3 text-right font-semibold ${row.delta >= 0 ? 'text-emerald-300' : 'text-rose-300'}`}>
                    {signedScore(row.delta)}
                  </td>
                  <td className="px-4 py-3 text-right font-semibold text-gold">{row.total}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="mt-6 text-center">
        {isHost ? (
          <button type="button" onClick={onAdvance} className="brass-button">
            {isLastRound ? 'Spielergebnis anzeigen' : 'Nächste Runde'}
          </button>
        ) : (
          <p className="text-base text-parchment/60">Warte auf den Host …</p>
        )}
      </div>
    </ModalShell>
  );
}

export function GameEndModal({
  state,
  onRestart,
}: {
  state: ClientGameState;
  onRestart: () => void;
}) {
  const result = state.gameResult;
  if (!result) return null;

  const isHost = state.hostId === state.you.id;
  const winnerNames = result.winners
    .map((id) => state.players.find((player) => player.id === id)?.name ?? '–')
    .join(' & ');

  return (
    <ModalShell wide>
      <div className="text-center">
        <Trophy className="mx-auto h-12 w-12 text-gold drop-shadow-[0_0_14px_rgba(212,175,55,0.55)]" />
        <div className="mt-2 text-sm uppercase tracking-[0.28em] text-gold/70">Spielende</div>
        <h2 className="gold-title mt-1 font-display text-3xl">{winnerNames} gewinnt!</h2>
      </div>

      <div className="mt-6 space-y-2">
        {result.standings.map((standing) => {
          const player = state.players.find((candidate) => candidate.id === standing.playerId);
          const isWinner = result.winners.includes(standing.playerId);
          return (
            <div
              key={standing.playerId}
              className={`rune-plaque flex items-center gap-3 px-4 py-3 text-base ${
                isWinner ? 'border-gold/50 bg-gold/10' : ''
              }`}
            >
              <span className="w-7 text-center font-display text-xl text-gold">{standing.rank}</span>
              <span className="flex-1 font-semibold text-parchment">
                {player?.name ?? '–'}
                {standing.playerId === state.you.id && (
                  <span className="ml-2 text-sm text-parchment/45">(du)</span>
                )}
              </span>
              {isWinner && <Crown className="h-5 w-5 text-gold" />}
              <span className="font-display text-lg font-semibold text-gold">{standing.score}</span>
            </div>
          );
        })}
      </div>

      <ScoreHistoryChart players={state.players} />

      <div className="mt-6 text-center">
        {isHost ? (
          <button type="button" onClick={onRestart} className="brass-button">
            Neue Partie in der Lobby
          </button>
        ) : (
          <p className="text-base text-parchment/60">Warte auf den Host für eine neue Partie …</p>
        )}
      </div>
    </ModalShell>
  );
}

export function RulesModal({ onClose }: { onClose: () => void }) {
  return (
    <ModalShell wide>
      <h2 className="gold-title font-display text-3xl">Spielregeln</h2>
      <div className="mt-5 space-y-3 text-base leading-relaxed text-parchment/80">
        <p>
          <strong className="text-[#f7e3a6]">Karten:</strong> 60 Karten – je 13 in Rot, Gelb, Grün und Blau,
          dazu 4 Zauberer (Wert 14) und 4 Narren (Wert 0).
        </p>
        <p>
          <strong className="text-[#f7e3a6]">Ansage:</strong> Reihum wird angegeben, wie viele Stiche man
          machen will. Werden Ansage und Stiche gleich, gibt es +20 und +10 pro Stich, sonst −10 je
          Punkt Differenz.
        </p>
        <p>
          <strong className="text-[#f7e3a6]">Bedienzwang:</strong> Wer die angespielte Farbe hat, muss sie
          bedienen. Zauberer und Narren dürfen immer gespielt werden. Wird ein Zauberer vor der ersten
          Farbkarte gespielt, entfällt der Bedienzwang für diesen Stich.
        </p>
        <p>
          <strong className="text-[#f7e3a6]">Stich:</strong> Erster Zauberer gewinnt, sonst die höchste
          Trumpfkarte, sonst die höchste Karte der angespielten Farbe. Nur Narren → der erste Narr gewinnt.
        </p>
        <p className="text-parchment/50">
          Der Server kennt nur deine Handkarten. Ansagen, Stiche und Punktestände sind für alle sichtbar,
          sofern «Verborgene Ansagen» deaktiviert ist.
        </p>
      </div>
      <div className="mt-6 text-right">
        <button type="button" onClick={onClose} className="plaque-button">
          Schließen
        </button>
      </div>
    </ModalShell>
  );
}
