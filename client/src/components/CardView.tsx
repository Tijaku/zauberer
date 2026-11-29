import type { CSSProperties, ReactNode } from 'react';
import type { Card } from '@wizcord/shared';
import { Lock } from 'lucide-react';
import { cardLabel, SUIT_META } from '../lib/ui';
import { SuitIcon } from './SuitIcon';

interface CardViewProps {
  card?: Card | null;
  faceDown?: boolean;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'trick' | 'hand';
  disabled?: boolean;
  /** Visual "blocked" state – keeps the suit colours visible. */
  blocked?: boolean;
  onClick?: () => void;
  className?: string;
  style?: CSSProperties;
  label?: string;
}

type CardSize = NonNullable<CardViewProps['size']>;

const SIZES: Record<CardSize, string> = {
  xs: 'h-14 w-9 rounded-lg',
  sm: 'h-[4.5rem] w-12 rounded-lg',
  md: 'h-[6.25rem] w-[4.25rem] rounded-xl',
  lg: 'h-28 w-20 rounded-xl',
  trick: 'h-[10.25rem] w-[7.25rem] rounded-xl',
  hand: 'hand-card',
};

const CENTER_BADGE: Record<CardSize, string> = {
  xs: 'h-6 w-6',
  sm: 'h-7 w-7',
  md: 'h-11 w-11',
  lg: 'h-14 w-14',
  trick: 'h-12 w-12 sm:h-14 sm:w-14',
  hand: 'h-11 w-11 sm:h-14 sm:w-14',
};

const CENTER_ICON: Record<CardSize, string> = {
  xs: 'h-4 w-4',
  sm: 'h-5 w-5',
  md: 'h-8 w-8',
  lg: 'h-10 w-10',
  trick: 'h-9 w-9 sm:h-10 sm:w-10',
  hand: 'h-8 w-8 sm:h-10 sm:w-10',
};

const WASH_ICON: Record<CardSize, string> = {
  xs: 'h-10 w-10',
  sm: 'h-12 w-12',
  md: 'h-20 w-20',
  lg: 'h-24 w-24',
  trick: 'h-28 w-28',
  hand: 'h-24 w-24 sm:h-32 sm:w-32',
};

const CORNER_TEXT: Record<CardSize, string> = {
  xs: 'text-xs',
  sm: 'text-sm',
  md: 'text-base',
  lg: 'text-lg',
  trick: 'text-base sm:text-lg',
  hand: 'text-base sm:text-xl',
};

function WizardFace({ size }: { size: CardSize }) {
  const rune = size === 'xs' || size === 'sm' ? 'h-9 w-9' : 'h-12 w-12';
  return (
    <div className="pointer-events-none absolute inset-0 grid place-items-center">
      <svg viewBox="0 0 64 64" className={`${rune} text-gold/60`} fill="none" stroke="currentColor" strokeWidth="1.2" aria-hidden>
        <circle cx="32" cy="32" r="27" />
        <circle cx="32" cy="32" r="22" strokeDasharray="3 4" />
        <path d="M32 5v6M32 53v6M5 32h6M53 32h6" />
      </svg>
      <svg viewBox="0 0 64 64" className={`absolute ${size === 'xs' || size === 'sm' ? 'h-8 w-8' : 'h-11 w-11'} text-[#f7e3a6]`} fill="currentColor" aria-hidden>
        <path d="M32 5 17 45h30L32 5Zm0 11 7 20H25l7-20Z" />
        <path d="M13 46h38v4H13z" />
        <circle cx="21" cy="17" r="2" />
        <circle cx="45" cy="22" r="1.6" />
        <circle cx="12" cy="29" r="1.3" />
      </svg>
    </div>
  );
}

function JesterFace({ size }: { size: CardSize }) {
  return (
    <div className="pointer-events-none absolute inset-0 grid place-items-center">
      <svg viewBox="0 0 64 64" className={size === 'xs' || size === 'sm' ? 'h-8 w-8 text-[#6b5b95]' : 'h-10 w-10 text-[#6b5b95]'} fill="currentColor" aria-hidden>
        <path d="M32 10c-8 0-14 6-14 14v6h28v-6c0-8-6-14-14-14Z" />
        <path d="m18 22-9-6 2 13 7 1Zm28 0 9-6-2 13-7 1Z" />
        <circle cx="14" cy="15" r="3" />
        <circle cx="50" cy="15" r="3" />
        <circle cx="32" cy="8" r="3" />
        <path d="M22 44h20l4 10H18l4-10Z" />
      </svg>
    </div>
  );
}

export function CardView({
  card,
  faceDown = false,
  size = 'md',
  disabled = false,
  blocked,
  onClick,
  className = '',
  style,
  label,
}: CardViewProps) {
  const interactive = Boolean(onClick);
  const Wrapper = interactive ? 'button' : 'div';
  const isBlocked = blocked ?? disabled;
  const suitMeta = card?.kind === 'number' ? SUIT_META[card.suit] : null;

  const content: ReactNode = faceDown || !card ? (
    <div className="pointer-events-none absolute inset-0 grid place-items-center overflow-hidden rounded-[inherit]">
      <div className="absolute inset-1 rounded-[inherit] border border-gold/30" />
      <div className="absolute h-16 w-16 rounded-full border border-gold/25" />
      <div className="absolute h-10 w-10 rounded-full border border-gold/30" />
      <span className="font-display text-2xl text-gold/80 drop-shadow-[0_0_8px_rgba(212,175,55,0.5)]">✧</span>
    </div>
  ) : card.kind === 'number' ? (
    (() => {
      const meta = SUIT_META[card.suit];
      return (
        <>
          <div className={`pointer-events-none absolute inset-0 bg-gradient-to-br opacity-25 ${meta.cardFace}`} />
          <div className={`pointer-events-none absolute -bottom-2 -right-2 opacity-[0.16] ${meta.deep}`}>
            <SuitIcon suit={card.suit} className={WASH_ICON[size]} />
          </div>
          <div className={`pointer-events-none absolute left-1.5 top-1 flex flex-col items-center leading-none ${meta.deep}`}>
            <span className={`font-display font-bold ${CORNER_TEXT[size]}`}>{card.value}</span>
            <SuitIcon suit={card.suit} className="mt-0.5 h-3.5 w-3.5" />
          </div>
          <div className="pointer-events-none absolute inset-0 grid place-items-center">
            <div className={`card-emblem ${CENTER_BADGE[size]} ${meta.bg} ${meta.cardBorder}`}>
              <SuitIcon suit={card.suit} className={`${CENTER_ICON[size]} ${meta.deep}`} />
            </div>
          </div>
          <div className={`pointer-events-none absolute bottom-1 right-1.5 rotate-180 font-bold ${CORNER_TEXT[size]} ${meta.deep}`}>
            {card.value}
          </div>
        </>
      );
    })()
  ) : card.kind === 'wizard' ? (
    <>
      <WizardFace size={size} />
      <div className="pointer-events-none absolute inset-x-0 bottom-1 text-center font-display text-[0.55rem] tracking-[0.2em] text-[#f7e3a6]">
        ZAUBERER
      </div>
    </>
  ) : (
    <>
      <JesterFace size={size} />
      <div className="pointer-events-none absolute inset-x-0 bottom-1 text-center font-display text-[0.55rem] tracking-[0.2em] text-[#6b5b95]">
        NARR
      </div>
    </>
  );

  const faceClasses = faceDown
    ? 'card-frame--back border-gold/50'
    : card?.kind === 'wizard'
      ? 'card-frame--wizard border-gold/70 text-[#f7e3a6]'
      : card?.kind === 'jester'
        ? 'card-frame--jester border-[#a89463] text-[#6b5b95]'
        : suitMeta
          ? `card-frame ${suitMeta.cardBorder} text-ink`
          : 'card-frame border-gold/40 text-ink';

  const blockedOverlay = isBlocked && !faceDown ? (
    <div className="pointer-events-none absolute inset-0 grid place-items-center rounded-[inherit] bg-ink/20">
      <span className="grid h-6 w-6 place-items-center rounded-full bg-[#6b1110] text-[#f9d9b4] shadow-lg ring-1 ring-gold/50">
        <Lock className="h-3.5 w-3.5" />
      </span>
    </div>
  ) : null;

  return (
    <Wrapper
      type={interactive ? 'button' : undefined}
      onClick={onClick}
      disabled={interactive ? disabled : undefined}
      aria-label={label ?? (faceDown ? 'Verdeckte Karte' : card ? cardLabel(card) : 'Karte')}
      style={style}
      className={`card-frame relative shrink-0 ${SIZES[size]} ${faceClasses} duration-200 ${
        isBlocked && !faceDown ? 'card-blocked' : ''
      } ${className}`}
    >
      {size === 'hand' ? (
        <div className="hand-card-content">
          {content}
          {blockedOverlay}
        </div>
      ) : (
        <>
          {content}
          {blockedOverlay}
        </>
      )}
    </Wrapper>
  );
}
