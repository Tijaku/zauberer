/**
 * Deterministic hand layout.
 *
 * The hitboxes and the visual cards are deliberately driven by the same math:
 * slot i owns [i * step, i * step + width), where width is `step` for every
 * card except the last one, which owns the full card width. The visual card is
 * free to rotate/lift/scale, but the hitbox never moves.
 */

/** Small visible gap when all cards fit side by side without overlapping. */
export const HAND_CARD_GAP = 10;
/** Safety margin on both sides of the measured card container. */
export const HAND_SAFETY_INSET_PX = 24;

/** The card face is drawn for this size; every other width scales it uniformly. */
export const HAND_REFERENCE_CARD_WIDTH = 130;
export const HAND_REFERENCE_CARD_HEIGHT = 184;
export const HAND_MIN_CARD_WIDTH = 80;
export const HAND_MAX_CARD_WIDTH = 180;

export const HOVER_LIFT_PX = 36;
export const HOVER_SCALE = 1.12;
export const NEIGHBOUR_LEFT_SHIFT_PX = -22;
export const NEIGHBOUR_RIGHT_SHIFT_PX = 28;
export const HOVER_CLEARANCE_PX = 8;

export const STAGE_BOTTOM_PADDING_PX = 16;

/**
 * Space the hand stage needs above the resting cards. The hovered card is
 * lifted and scaled around its bottom edge, so it grows upward as well; a
 * fixed padding would clip large cards at the top of the scroll container.
 */
export function stageTopPadding(scale: number, cardHeight: number): number {
  return Math.ceil(
    HOVER_LIFT_PX * scale +
      cardHeight * (HOVER_SCALE - 1) +
      HOVER_CLEARANCE_PX * scale,
  );
}

export const MAX_FAN_ANGLE_DEG = 6;
export const ARC_HEIGHT_PX = 6;

export interface HandLayout {
  cardCount: number;
  cardWidth: number;
  cardHeight: number;
  /** Multiplier applied to the card face (1 = reference size). */
  scale: number;
  /** Distance between the left edges of two adjacent cards. */
  step: number;
  /** Distance from the first card's left edge to the last card's right edge. */
  totalWidth: number;
  stageHeight: number;
}

export interface CardVisual {
  transform: string;
  zIndex: number;
}

interface CardSize {
  width: number;
  height: number;
}

function lerpCardWidth(viewport: number, from: number, to: number, fromWidth: number, toWidth: number): number {
  return Math.round(fromWidth + ((viewport - from) / (to - from)) * (toWidth - fromWidth));
}

/**
 * Viewport width -> card width. The stop sizes match the old breakpoints, while
 * everything in between (and beyond 1024px) scales continuously.
 */
function cardWidthForViewport(viewportWidth: number): number {
  if (viewportWidth <= 320) return HAND_MIN_CARD_WIDTH;
  if (viewportWidth <= 640) return lerpCardWidth(viewportWidth, 320, 640, HAND_MIN_CARD_WIDTH, 116);
  if (viewportWidth <= 1024) return lerpCardWidth(viewportWidth, 640, 1024, 116, HAND_REFERENCE_CARD_WIDTH);
  if (viewportWidth <= 1920) return lerpCardWidth(viewportWidth, 1024, 1920, HAND_REFERENCE_CARD_WIDTH, HAND_MAX_CARD_WIDTH);
  return HAND_MAX_CARD_WIDTH;
}

function cardSizeForViewport(viewportWidth: number): CardSize {
  const width = cardWidthForViewport(viewportWidth);
  return {
    width,
    height: Math.round((width * HAND_REFERENCE_CARD_HEIGHT) / HAND_REFERENCE_CARD_WIDTH),
  };
}

/**
 * Computes the fan geometry from the card count and the measured card area.
 *
 * Card width (and with it the artwork scale) grows continuously with the
 * viewport, from 80px on small screens up to 180px on very wide ones. The step
 * uses the whole measured container: cards sit side by side with a small gap
 * while that fits, and only overlap by the minimum amount afterwards.
 */
export function computeHandLayout(
  cardCount: number,
  viewportWidth: number,
  containerWidth: number,
): HandLayout {
  const count = Math.max(1, cardCount);
  const { width, height } = cardSizeForViewport(viewportWidth);
  const scale = width / HAND_REFERENCE_CARD_WIDTH;
  const stageHeight = height + stageTopPadding(scale, height) + STAGE_BOTTOM_PADDING_PX;

  // Before the ResizeObserver reports a size, fall back to the viewport.
  const measuredWidth = containerWidth > 0 ? containerWidth : viewportWidth;
  const availableWidth = Math.max(width, measuredWidth - HAND_SAFETY_INSET_PX * 2);

  if (count === 1) {
    return {
      cardCount: 1,
      cardWidth: width,
      cardHeight: height,
      scale,
      step: 0,
      totalWidth: width,
      stageHeight,
    };
  }

  const sideBySideStep = width + HAND_CARD_GAP;
  const sideBySideWidth = width + (count - 1) * sideBySideStep;
  const step =
    sideBySideWidth <= availableWidth
      ? sideBySideStep
      : Math.max(1, Math.floor((availableWidth - width) / (count - 1)));

  return {
    cardCount: count,
    cardWidth: width,
    cardHeight: height,
    scale,
    step,
    totalWidth: width + (count - 1) * step,
    stageHeight,
  };
}

export function hitboxLeft(layout: HandLayout, index: number): number {
  return index * layout.step;
}

/** All slots are `step` wide except the last one, which covers the full card. */
export function hitboxWidth(layout: HandLayout, index: number): number {
  return index === layout.cardCount - 1 ? layout.cardWidth : layout.step;
}

/**
 * Visual-only transform. Neighbours shift aside (scaled with the card size) and
 * get extra room when the fan is compressed, so the active card stays readable.
 */
export function cardVisual(index: number, activeIndex: number | null, layout: HandLayout): CardVisual {
  const isActive = activeIndex === index;
  const t = layout.cardCount <= 1 ? 0.5 : index / (layout.cardCount - 1);
  const restRotation = (t - 0.5) * 2 * MAX_FAN_ANGLE_DEG;
  const arcY = layout.cardCount <= 1 ? 0 : -Math.sin(t * Math.PI) * ARC_HEIGHT_PX * layout.scale;

  const clearance = HOVER_CLEARANCE_PX * layout.scale;
  const neighbourLeft = NEIGHBOUR_LEFT_SHIFT_PX * layout.scale;
  const neighbourRight = NEIGHBOUR_RIGHT_SHIFT_PX * layout.scale;

  let offsetX = 0;
  if (activeIndex !== null && !isActive) {
    const expansion = (layout.cardWidth * (HOVER_SCALE - 1)) / 2 + clearance;
    if (index < activeIndex) {
      const extra = Math.max(0, layout.cardWidth + expansion - layout.step + neighbourLeft);
      offsetX = neighbourLeft - extra;
    } else {
      const extra = Math.max(0, layout.cardWidth + expansion - layout.step - neighbourRight);
      offsetX = neighbourRight + extra;
    }
  }

  const hasActiveNeighbour = activeIndex !== null && !isActive;
  const translateY = isActive
    ? -HOVER_LIFT_PX * layout.scale
    : arcY + (hasActiveNeighbour ? 5 * layout.scale : 0);
  const rotation = isActive ? 0 : restRotation;
  const visualScale = isActive ? HOVER_SCALE : hasActiveNeighbour ? 0.97 : 1;

  return {
    transform:
      `translate3d(${offsetX.toFixed(2)}px, ${translateY.toFixed(2)}px, 0) ` +
      `rotate(${rotation.toFixed(2)}deg) scale(${visualScale})`,
    zIndex: isActive ? 100 : index + 1,
  };
}
