import {
  Fragment,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type FocusEvent,
} from 'react';
import type { ClientGameState } from '@wizcord/shared';
import { soundEngine } from '../audio/soundEngine';
import {
  STAGE_BOTTOM_PADDING_PX,
  cardVisual,
  computeHandLayout,
  hitboxLeft,
  hitboxWidth,
} from '../lib/handLayout';
import { cardLabel } from '../lib/ui';
import { Avatar } from './Avatar';
import { CardView } from './CardView';

interface HandProps {
  state: ClientGameState;
  onPlay: (cardId: string) => void;
}

function useViewportWidth(): number {
  const [width, setWidth] = useState(() =>
    typeof window === 'undefined' ? 1280 : window.innerWidth,
  );

  useEffect(() => {
    const update = () => setWidth(window.innerWidth);
    window.addEventListener('resize', update);
    window.addEventListener('orientationchange', update);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('orientationchange', update);
    };
  }, []);

  return width;
}

function isAnotherHandSlot(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && target.closest('[data-hand-slot]') !== null;
}

export function Hand({ state, onPlay }: HandProps) {
  const you = state.you;
  const cards = you.hand;
  const legal = useMemo(() => new Set(you.legalCardIds), [you.legalCardIds]);
  const viewportWidth = useViewportWidth();

  const cardAreaRef = useRef<HTMLDivElement | null>(null);
  const [containerWidth, setContainerWidth] = useState(0);

  // Measure the real middle column between the "Deine Hand" and stats blocks.
  useEffect(() => {
    const element = cardAreaRef.current;
    if (!element) return;

    const measure = () => setContainerWidth(element.clientWidth);
    measure();

    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', measure);
      return () => window.removeEventListener('resize', measure);
    }

    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const layout = useMemo(
    () => computeHandLayout(cards.length, viewportWidth, containerWidth),
    [cards.length, viewportWidth, containerWidth],
  );

  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const activeIndex = hoveredIndex !== null && hoveredIndex < cards.length ? hoveredIndex : null;
  // Only used to deduplicate the hover sound; the state above is the single source of truth.
  const lastHoveredIndexRef = useRef<number | null>(null);

  const handKey = cards.map((card) => card.id).join('|');
  // Only a changed hand invalidates the index; phases never disable hovering.
  useEffect(() => {
    lastHoveredIndexRef.current = null;
    setHoveredIndex(null);
  }, [handKey]);

  // Hovering is independent of the phase. Only the click/cursor semantics change.
  const isMyTurn = state.phase === 'playing' && you.canPlay;
  const blockedBySuit = isMyTurn && legal.size < cards.length;

  const hoverCard = (index: number) => {
    setHoveredIndex(index);
    if (lastHoveredIndexRef.current !== index) {
      lastHoveredIndexRef.current = index;
      soundEngine.playCardHover();
    }
  };

  const clearHover = () => {
    lastHoveredIndexRef.current = null;
    setHoveredIndex(null);
  };

  const handleBlur = (event: FocusEvent<HTMLButtonElement>) => {
    if (isAnotherHandSlot(event.relatedTarget)) return;
    lastHoveredIndexRef.current = null;
    setHoveredIndex(null);
  };

  const stageStyle = {
    width: `${layout.totalWidth}px`,
    height: `${layout.stageHeight}px`,
    '--hand-card-w': `${layout.cardWidth}px`,
    '--hand-card-h': `${layout.cardHeight}px`,
    '--hand-card-scale': String(layout.scale),
  } as CSSProperties;

  return (
    <section className="pointer-events-auto relative z-[75] mt-3 rounded-t-[2rem] border-t border-brass/35 bg-gradient-to-b from-oak/80 to-ink px-3 pb-6 pt-5 sm:px-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:gap-6">
        <div className="flex shrink-0 items-center gap-3">
          <Avatar
            name={state.players.find((player) => player.id === you.id)?.name ?? you.id}
            size="md"
          />
          <div>
            <div className="text-base font-bold uppercase tracking-[0.2em] text-gold/85">
              Deine Hand
            </div>
            <div className="font-display text-lg font-bold text-parchment">
              {cards.length} Karte{cards.length === 1 ? '' : 'n'}
            </div>
          </div>
        </div>

        <div ref={cardAreaRef} className="min-w-0 flex-1">
          {cards.length === 0 ? (
            <p className="py-6 text-center text-base text-parchment/45">Keine Karten auf der Hand.</p>
          ) : (
            <div className="hand-viewport w-full overflow-x-auto overflow-y-hidden">
              <div
                className="hand-stage relative mx-auto"
                style={stageStyle}
                onMouseLeave={clearHover}
              >
                {cards.map((card, index) => {
                  const playable = isMyTurn && legal.has(card.id);
                  const blocked = isMyTurn && !legal.has(card.id);
                  const active = activeIndex === index;
                  const visual = cardVisual(index, activeIndex, layout);
                  const left = hitboxLeft(layout, index);

                  return (
                    <Fragment key={card.id}>
                      <div
                        className="hand-visual pointer-events-none absolute transition-transform duration-150 ease-out"
                        style={{
                          left,
                          bottom: STAGE_BOTTOM_PADDING_PX,
                          transform: visual.transform,
                          transition: 'transform 180ms cubic-bezier(0.2, 0.8, 0.2, 1)',
                          zIndex: visual.zIndex,
                        }}
                      >
                        <CardView
                          card={card}
                          size="hand"
                          blocked={blocked}
                          className={`pointer-events-none ${active ? 'hand-card--hovered' : ''} ${
                            blocked && active ? 'hand-card--blocked-hovered' : ''
                          }`}
                        />
                      </div>

                      {/* Static, unrotated, non-overlapping pointer target. */}
                      <button
                        type="button"
                        data-hand-slot={index}
                        aria-label={cardLabel(card)}
                        aria-disabled={playable ? undefined : true}
                        title={blocked ? 'Bedienzwang: Diese Karte ist gesperrt' : undefined}
                        className={`hand-hitbox pointer-events-auto appearance-none border-0 bg-transparent p-0 outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-gold ${
                          playable
                            ? 'cursor-pointer'
                            : blocked
                              ? 'cursor-not-allowed'
                              : 'cursor-default'
                        }`}
                        style={{ left, width: hitboxWidth(layout, index) }}
                        onMouseEnter={() => hoverCard(index)}
                        onMouseMove={() => hoverCard(index)}
                        onFocus={() => hoverCard(index)}
                        onBlur={handleBlur}
                        onClick={playable ? () => onPlay(card.id) : undefined}
                      />
                    </Fragment>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        <div className="flex shrink-0 gap-5 text-base font-medium text-parchment/75 lg:flex-col lg:items-end lg:gap-1 lg:whitespace-nowrap">
          <span>
            Ansage <span className="font-display text-lg font-bold text-amber-200">{you.bid ?? '–'}</span>
          </span>
          <span>
            Stiche <span className="font-display text-lg font-bold text-amber-200">{you.tricksWon}</span>
          </span>
          <span>
            Punkte <span className="font-display text-lg font-bold text-gold">{you.score}</span>
          </span>
        </div>
      </div>

      {blockedBySuit && (
        <p className="mt-1 text-center text-sm text-amber-100/75">
          Karten mit Schloss sind wegen Bedienzwang gesperrt – Zauberer und Narren darfst du immer spielen.
        </p>
      )}
    </section>
  );
}
