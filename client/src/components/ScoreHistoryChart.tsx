import { useMemo, useState } from 'react';
import { TrendingUp } from 'lucide-react';
import type { ClientPlayer } from '@wizcord/shared';
import { signedScore } from '../lib/ui';

const VIEW_WIDTH = 820;
const VIEW_HEIGHT = 340;
const PLOT = { left: 62, right: 20, top: 24, bottom: 44 };
const PLOT_WIDTH = VIEW_WIDTH - PLOT.left - PLOT.right;
const PLOT_HEIGHT = VIEW_HEIGHT - PLOT.top - PLOT.bottom;

/** Strong, easy to tell apart on the dark parchment. */
const LINE_COLORS = ['#e6c15a', '#e0555f', '#5aa9f2', '#4fc38a', '#b98ae8', '#3fd0c5'];

function niceStep(rough: number): number {
  const magnitude = 10 ** Math.floor(Math.log10(Math.max(1, rough)));
  const normalized = rough / magnitude;
  const factor = normalized <= 1 ? 1 : normalized <= 2 ? 2 : normalized <= 5 ? 5 : 10;
  return factor * magnitude;
}

interface Point {
  round: number;
  value: number;
  x: number;
  y: number;
}

interface Series {
  player: ClientPlayer;
  color: string;
  points: Point[];
}

interface ChartModel {
  series: Series[];
  ticks: number[];
  roundCount: number;
  xFor: (round: number) => number;
  yFor: (value: number) => number;
}

function buildModel(players: ClientPlayer[]): ChartModel {
  const histories = players.map((player) =>
    Array.isArray(player.scoreHistory) && player.scoreHistory.length > 0
      ? player.scoreHistory
      : [0],
  );
  const roundCount = Math.max(0, ...histories.map((history) => history.length - 1));
  const values = histories.flat();
  const rawMin = Math.min(0, ...values);
  const rawMax = Math.max(0, ...values);
  const step = niceStep((rawMax - rawMin || 20) / 4);
  const yMin = Math.floor(rawMin / step) * step - step * 0.5;
  const yMax = Math.ceil(rawMax / step) * step + step * 0.5;

  const xFor = (round: number) =>
    PLOT.left + (roundCount === 0 ? PLOT_WIDTH / 2 : (round / roundCount) * PLOT_WIDTH);
  const yFor = (value: number) =>
    PLOT.top + ((yMax - value) / (yMax - yMin)) * PLOT_HEIGHT;

  const series = players.map<Series>((player, index) => {
    const history = histories[index] ?? [0];
    return {
      player,
      color: LINE_COLORS[index % LINE_COLORS.length] ?? '#e6c15a',
      points: Array.from({ length: roundCount + 1 }, (_, round) => {
        const value = history[round] ?? history[history.length - 1] ?? 0;
        return { round, value, x: xFor(round), y: yFor(value) };
      }),
    };
  });

  const ticks: number[] = [];
  for (let tick = Math.ceil(yMin / step) * step; tick <= yMax + 0.001; tick += step) {
    ticks.push(Math.round(tick * 100) / 100);
  }

  return { series, ticks, roundCount, xFor, yFor };
}

function roundLabel(round: number): string {
  return round === 0 ? 'Start' : `R${round}`;
}

export function ScoreHistoryChart({ players }: { players: ClientPlayer[] }) {
  const [hovered, setHovered] = useState<number | null>(null);
  const model = useMemo(() => buildModel(players), [players]);
  const { series, ticks, roundCount, xFor, yFor } = model;

  if (players.length === 0 || roundCount === 0) {
    return (
      <p className="rune-plaque mt-6 px-4 py-5 text-center text-sm text-parchment/55">
        Noch keine Punkte aufgezeichnet.
      </p>
    );
  }

  const plotBottom = VIEW_HEIGHT - PLOT.bottom;
  const plotRight = VIEW_WIDTH - PLOT.right;
  const columnWidth = roundCount > 0 ? PLOT_WIDTH / roundCount : PLOT_WIDTH;
  const hoveredTooltipLeft = hovered === null ? 50 : (xFor(hovered) / VIEW_WIDTH) * 100;

  return (
    <section className="mt-7">
      <div className="mb-3 flex items-center gap-2">
        <TrendingUp className="h-5 w-5 text-gold" />
        <h3 className="font-display text-lg font-bold tracking-wide text-[#f7e3a6]">
          Punkteverlauf über alle Runden
        </h3>
      </div>

      <div className="score-chart overflow-x-auto rounded-xl p-2 sm:p-3">
        <div className="relative min-w-[640px]">
          <svg
            viewBox={`0 0 ${VIEW_WIDTH} ${VIEW_HEIGHT}`}
            className="h-auto w-full"
            role="img"
            aria-label="Liniendiagramm der Gesamtpunkte aller Spieler pro Runde"
            onMouseLeave={() => setHovered(null)}
          >
            {/* Horizontal helper lines – the zero line is the visual anchor. */}
            {ticks.map((tick) => (
              <g key={`y-${tick}`}>
                <line
                  x1={PLOT.left}
                  x2={plotRight}
                  y1={yFor(tick)}
                  y2={yFor(tick)}
                  stroke={tick === 0 ? '#d4af37' : '#aa771c'}
                  strokeOpacity={tick === 0 ? 0.85 : 0.2}
                  strokeWidth={tick === 0 ? 1.8 : 1}
                  strokeDasharray={tick === 0 ? undefined : '4 6'}
                />
                <text
                  x={PLOT.left - 10}
                  y={yFor(tick) + 4}
                  textAnchor="end"
                  fontSize={11}
                  fontFamily="Cinzel, Georgia, serif"
                  fill={tick === 0 ? '#f7e3a6' : '#f4ebd8'}
                  fillOpacity={tick === 0 ? 1 : 0.6}
                >
                  {tick}
                </text>
              </g>
            ))}

            {/* Round columns and labels. */}
            {Array.from({ length: roundCount + 1 }, (_, round) => {
              const x = xFor(round);
              const active = hovered === round;
              const left = Math.max(PLOT.left, x - columnWidth / 2);
              const right = Math.min(plotRight, x + columnWidth / 2);
              return (
                <g key={`x-${round}`}>
                  {active && (
                    <rect
                      x={left}
                      y={PLOT.top}
                      width={Math.max(1, right - left)}
                      height={PLOT_HEIGHT}
                      fill="#d4af37"
                      fillOpacity={0.07}
                    />
                  )}
                  <line
                    x1={x}
                    x2={x}
                    y1={PLOT.top}
                    y2={plotBottom}
                    stroke="#aa771c"
                    strokeOpacity={active ? 0.5 : 0.1}
                  />
                  <text
                    x={x}
                    y={plotBottom + 23}
                    textAnchor="middle"
                    fontSize={roundCount > 12 ? 10 : 11}
                    fontFamily="Cinzel, Georgia, serif"
                    fill={active ? '#f7e3a6' : '#f4ebd8'}
                    fillOpacity={active ? 1 : 0.6}
                  >
                    {roundLabel(round)}
                  </text>
                </g>
              );
            })}

            <line x1={PLOT.left} x2={PLOT.left} y1={PLOT.top} y2={plotBottom} stroke="#aa771c" strokeOpacity={0.35} />
            <line x1={PLOT.left} x2={plotRight} y1={plotBottom} y2={plotBottom} stroke="#aa771c" strokeOpacity={0.35} />

            {series.map(({ player, color, points }) => (
              <g key={player.id}>
                <polyline
                  points={points.map((point) => `${point.x},${point.y}`).join(' ')}
                  fill="none"
                  stroke={color}
                  strokeWidth={2.6}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                {points.map((point) => (
                  <circle
                    key={point.round}
                    cx={point.x}
                    cy={point.y}
                    r={hovered === point.round ? 5.2 : 3.4}
                    fill={color}
                    stroke="#160e08"
                    strokeWidth={1.4}
                  />
                ))}
              </g>
            ))}

            {/* Transparent, keyboard-focusable hit areas, one per round. */}
            {Array.from({ length: roundCount + 1 }, (_, round) => {
              const x = xFor(round);
              const left = Math.max(PLOT.left, x - columnWidth / 2);
              const right = Math.min(plotRight, x + columnWidth / 2);
              return (
                <rect
                  key={`hit-${round}`}
                  x={left}
                  y={PLOT.top}
                  width={Math.max(1, right - left)}
                  height={PLOT_HEIGHT}
                  fill="transparent"
                  tabIndex={0}
                  role="button"
                  aria-label={`Punktestände ${roundLabel(round)}`}
                  onMouseEnter={() => setHovered(round)}
                  onFocus={() => setHovered(round)}
                  onBlur={() => setHovered(null)}
                />
              );
            })}
          </svg>

          {hovered !== null && (
            <div
              className="scroll-panel pointer-events-none absolute top-2 z-10 w-56 max-w-[80%] px-3 py-2 text-[#3a2614] shadow-xl"
              style={{
                left: `${Math.min(84, Math.max(16, hoveredTooltipLeft))}%`,
                transform: 'translateX(-50%)',
              }}
            >
              <div className="font-display text-sm font-bold">
                {hovered === 0 ? 'Start' : `Runde ${hovered}`}
              </div>
              <div className="mt-1.5 space-y-1">
                {series.map(({ player, color, points }) => (
                  <div key={player.id} className="flex items-center gap-2 text-xs">
                    <span
                      className="h-2 w-2 shrink-0 rounded-full ring-1 ring-black/30"
                      style={{ backgroundColor: color }}
                    />
                    <span className="min-w-0 flex-1 truncate">{player.name}</span>
                    <span className="font-display font-bold">{signedScore(points[hovered]?.value ?? 0)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="mt-4 flex flex-wrap justify-center gap-x-5 gap-y-2">
        {series.map(({ player, color, points }) => (
          <div key={player.id} className="flex items-center gap-2 text-sm text-parchment/80">
            <span className="h-0.5 w-5 rounded-full" style={{ backgroundColor: color }} />
            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: color }} />
            <span className="font-medium">{player.name}</span>
            <span className="font-display font-bold text-gold">
              {points[points.length - 1]?.value ?? player.score}
            </span>
          </div>
        ))}
      </div>
    </section>
  );
}
