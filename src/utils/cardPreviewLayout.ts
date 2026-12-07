export interface AnchorRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface PreviewScrollState {
  canScroll: boolean;
  atTop: boolean;
  atBottom: boolean;
}

export interface HandPreviewPlacement {
  /** Left edge (px) of the preview card itself (NOT centered transform). */
  cardLeft: number;
  calloutsSide: 'left' | 'right';
}

export interface FieldPreviewPlacement {
  /** Left edge (px) of the preview card itself. */
  cardLeft: number;
  /** Top edge (px) of the preview card itself. */
  cardTop: number;
  calloutsSide: 'left' | 'right';
}

const EDGE_PAD = 12;
const GAP = 14;
const CALLOUT_GAP = 10;

/**
 * Normalizes MouseEvent/WheelEvent deltaY across DOM_DELTA_PIXEL (0),
 * DOM_DELTA_LINE (1), and DOM_DELTA_PAGE (2) modes.
 */
export function normalizeWheelDeltaY(
  deltaY: number,
  deltaMode: number,
  pageHeight: number
): number {
  if (!Number.isFinite(deltaY) || deltaY === 0) return 0;
  if (deltaMode === 1) return deltaY * 18;
  if (deltaMode === 2) return deltaY * Math.max(80, pageHeight * 0.85);
  return deltaY;
}

/**
 * Returns whether a scrollable card text area genuinely overflows and whether
 * it currently rests at the top or bottom boundary (with 2px subpixel guard).
 */
export function computeScrollState(
  scrollTop: number,
  scrollHeight: number,
  clientHeight: number
): PreviewScrollState {
  const overflow = scrollHeight - clientHeight;
  if (overflow <= 2) {
    return { canScroll: false, atTop: true, atBottom: true };
  }
  return {
    canScroll: true,
    atTop: scrollTop <= 2,
    atBottom: scrollTop >= overflow - 2,
  };
}

/**
 * Positions the floating enlarged hand-card preview above the hovered card,
 * keeping both the card and any adjacent Hearthstone keyword callouts inside
 * the usable viewport width.
 */
export function computeHandPreviewPlacement(params: {
  anchorCenterX: number;
  viewportWidth: number;
  rightRailWidth: number;
  cardWidth: number;
  calloutWidth: number;
  hasCallouts: boolean;
}): HandPreviewPlacement {
  const {
    anchorCenterX,
    viewportWidth,
    rightRailWidth,
    cardWidth,
    calloutWidth,
    hasCallouts,
  } = params;

  const maxRight = Math.max(cardWidth + EDGE_PAD * 2, viewportWidth - rightRailWidth) - EDGE_PAD;
  let cardLeft = Math.round(anchorCenterX - cardWidth / 2);
  cardLeft = Math.max(EDGE_PAD, Math.min(maxRight - cardWidth, cardLeft));

  if (!hasCallouts) {
    return { cardLeft, calloutsSide: 'right' };
  }

  const spaceRight = viewportWidth - EDGE_PAD - (cardLeft + cardWidth);
  const spaceLeft = cardLeft - EDGE_PAD;
  const needed = calloutWidth + CALLOUT_GAP;

  if (spaceRight >= needed) {
    return { cardLeft, calloutsSide: 'right' };
  }
  if (spaceLeft >= needed) {
    return { cardLeft, calloutsSide: 'left' };
  }
  return { cardLeft, calloutsSide: spaceRight >= spaceLeft ? 'right' : 'left' };
}

/**
 * Positions the floating enlarged board-card preview beside the hovered enemy
 * or allied card so the hovered zone remains uncovered while reading rules.
 */
export function computeFieldPreviewPlacement(params: {
  anchorRect: AnchorRect;
  col: number;
  viewportWidth: number;
  viewportHeight: number;
  rightRailWidth: number;
  cardWidth: number;
  cardHeight: number;
  calloutWidth: number;
  hasCallouts: boolean;
  topInset?: number;
  bottomInset?: number;
}): FieldPreviewPlacement {
  const {
    anchorRect,
    col,
    viewportWidth,
    viewportHeight,
    rightRailWidth,
    cardWidth,
    cardHeight,
    calloutWidth,
    hasCallouts,
    topInset = 52,
    bottomInset = 158,
  } = params;

  const anchorRight = anchorRect.left + anchorRect.width;
  const usableRight = Math.max(cardWidth + EDGE_PAD * 2, viewportWidth - rightRailWidth) - EDGE_PAD;
  const totalCallout = hasCallouts ? calloutWidth + CALLOUT_GAP : 0;

  // Prefer right side for left-half columns (0, 1) and left side for right-half columns (2, 3)
  const preferRight = col <= 1;
  const rightCandidate = anchorRight + GAP;
  const leftCandidate = anchorRect.left - GAP - cardWidth;

  const fitsRightFull = rightCandidate + cardWidth + totalCallout <= viewportWidth - EDGE_PAD;
  const fitsRightCard = rightCandidate + cardWidth <= usableRight;
  const fitsLeftFull = leftCandidate - totalCallout >= EDGE_PAD;
  const fitsLeftCard = leftCandidate >= EDGE_PAD;

  let cardLeft: number;
  let calloutsSide: 'left' | 'right';

  if (preferRight) {
    if (fitsRightFull || fitsRightCard) {
      cardLeft = rightCandidate;
      calloutsSide =
        cardLeft + cardWidth + totalCallout <= viewportWidth - EDGE_PAD ? 'right' : 'left';
    } else if (fitsLeftFull || fitsLeftCard) {
      cardLeft = leftCandidate;
      calloutsSide = cardLeft - totalCallout >= EDGE_PAD ? 'left' : 'right';
    } else {
      cardLeft = Math.max(EDGE_PAD, Math.min(usableRight - cardWidth, rightCandidate));
      calloutsSide = 'right';
    }
  } else {
    if (fitsLeftFull || fitsLeftCard) {
      cardLeft = leftCandidate;
      calloutsSide = cardLeft - totalCallout >= EDGE_PAD ? 'left' : 'right';
    } else if (fitsRightFull || fitsRightCard) {
      cardLeft = rightCandidate;
      calloutsSide =
        cardLeft + cardWidth + totalCallout <= viewportWidth - EDGE_PAD ? 'right' : 'left';
    } else {
      cardLeft = Math.max(EDGE_PAD, Math.min(usableRight - cardWidth, leftCandidate));
      calloutsSide = 'left';
    }
  }

  // Final horizontal clamp for card itself
  cardLeft = Math.round(Math.max(EDGE_PAD, Math.min(viewportWidth - EDGE_PAD - cardWidth, cardLeft)));

  // If callout would clip outside the viewport on the chosen side, nudge card slightly or flip
  if (hasCallouts) {
    if (calloutsSide === 'right' && cardLeft + cardWidth + totalCallout > viewportWidth - EDGE_PAD) {
      const spaceLeft = cardLeft - EDGE_PAD;
      if (spaceLeft >= totalCallout) {
        calloutsSide = 'left';
      }
    } else if (calloutsSide === 'left' && cardLeft - totalCallout < EDGE_PAD) {
      const spaceRight = viewportWidth - EDGE_PAD - (cardLeft + cardWidth);
      if (spaceRight >= totalCallout) {
        calloutsSide = 'right';
      }
    }
  }

  // Vertically center against the hovered zone, clamped cleanly between top HUD and bottom dock
  const anchorMidY = anchorRect.top + anchorRect.height / 2;
  const maxTop = Math.max(topInset, viewportHeight - bottomInset - cardHeight);
  const cardTop = Math.round(Math.max(topInset, Math.min(maxTop, anchorMidY - cardHeight / 2)));

  return { cardLeft, cardTop, calloutsSide };
}
