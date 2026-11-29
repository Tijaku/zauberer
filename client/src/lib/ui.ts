import type { Card, Suit } from '@wizcord/shared';
import { SUIT_LABELS } from '@wizcord/shared';

export interface SuitStyle {
  label: string;
  /** Element behind the colour, used for icons and accessible labels. */
  element: string;
  text: string;
  /** Higher-contrast text for light card faces. */
  deep: string;
  /** Raw accent colour for glows and altar lighting. */
  hex: string;
  ring: string;
  bg: string;
  glow: string;
  /** Card face tint and border, so suits are recognisable at a glance. */
  cardFace: string;
  cardBorder: string;
}

export const SUIT_META: Record<Suit, SuitStyle> = {
  red: {
    label: SUIT_LABELS.red,
    element: 'Feuer',
    text: 'text-rose-300',
    deep: 'text-rose-700',
    hex: '#ef4444',
    ring: 'ring-rose-400/60',
    bg: 'bg-rose-500/15',
    glow: 'shadow-[0_0_24px_rgba(244,63,94,0.35)]',
    cardFace: 'from-rose-200 via-rose-100 to-orange-100',
    cardBorder: 'border-[#991b1b]',
  },
  yellow: {
    label: SUIT_LABELS.yellow,
    element: 'Sonne',
    text: 'text-amber-300',
    deep: 'text-amber-700',
    hex: '#f59e0b',
    ring: 'ring-amber-300/60',
    bg: 'bg-amber-400/15',
    glow: 'shadow-[0_0_24px_rgba(251,191,36,0.35)]',
    cardFace: 'from-amber-200 via-yellow-100 to-orange-100',
    cardBorder: 'border-[#b45309]',
  },
  green: {
    label: SUIT_LABELS.green,
    element: 'Baum',
    text: 'text-emerald-300',
    deep: 'text-emerald-700',
    hex: '#10b981',
    ring: 'ring-emerald-400/60',
    bg: 'bg-emerald-500/15',
    glow: 'shadow-[0_0_24px_rgba(16,185,129,0.35)]',
    cardFace: 'from-emerald-200 via-green-100 to-teal-100',
    cardBorder: 'border-[#166534]',
  },
  blue: {
    label: SUIT_LABELS.blue,
    element: 'Tropfen',
    text: 'text-sky-300',
    deep: 'text-sky-700',
    hex: '#3b82f6',
    ring: 'ring-sky-400/60',
    bg: 'bg-sky-500/15',
    glow: 'shadow-[0_0_24px_rgba(56,189,248,0.35)]',
    cardFace: 'from-sky-200 via-cyan-100 to-indigo-100',
    cardBorder: 'border-[#1e40af]',
  },
};

export function suitLabel(suit: Suit | null): string {
  return suit ? SUIT_LABELS[suit] : 'Kein Trumpf';
}

export function suitLabelWithElement(suit: Suit | null): string {
  return suit ? `${SUIT_LABELS[suit]} · ${SUIT_META[suit].element}` : 'Kein Trumpf';
}

export function cardLabel(card: Card | null | undefined): string {
  if (!card) return 'Keine Karte';
  if (card.kind === 'wizard') return 'Zauberer';
  if (card.kind === 'jester') return 'Narr';
  return `${SUIT_META[card.suit].element} ${card.value} (${SUIT_LABELS[card.suit]})`;
}

export function signedScore(score: number): string {
  return score > 0 ? `+${score}` : String(score);
}

export function playerName(state: { players: Array<{ id: string; name: string }> }, id: string | null): string {
  if (!id) return '–';
  return state.players.find((player) => player.id === id)?.name ?? '–';
}
