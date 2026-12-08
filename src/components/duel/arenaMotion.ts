import type { ColumnIndex, GameState, PlayerId } from '../../engine/types';

export type BattleIntroPhase =
  | 'waiting_transition'
  | 'assembling_board'
  | 'revealing_zone_labels'
  | 'duelist_versus'
  | 'ready';

export type BattlefieldRowKey =
  | 'ai_spell'
  | 'ai_monster'
  | 'player_monster'
  | 'player_spell';

export const BATTLEFIELD_ROWS: readonly BattlefieldRowKey[] = [
  'ai_spell',
  'ai_monster',
  'player_monster',
  'player_spell',
] as const;

/**
 * Exact 4-column board entry order per row: C1 (0) -> C4 (3) -> C2 (1) -> C3 (2).
 * Across 4 rows, this yields 16 distinct zone entries converging from outer edges inward.
 */
export const ZONE_COLUMN_ORDER: readonly ColumnIndex[] = [0, 3, 1, 2] as const;

export const ZONE_STAGGER_MS = 85;
export const ZONE_SLIDE_DISTANCE_PX = 45;

export interface ZoneAssemblySlotMeta {
  row: BattlefieldRowKey;
  col: ColumnIndex;
  stepIndex: number;
  delayMs: number;
  offsetX: number;
}

export function getZoneAssemblySlotMeta(
  row: BattlefieldRowKey,
  col: ColumnIndex,
): ZoneAssemblySlotMeta {
  const rowIndex = BATTLEFIELD_ROWS.indexOf(row);
  const colOrderIndex = ZONE_COLUMN_ORDER.indexOf(col);
  const safeRow = rowIndex >= 0 ? rowIndex : 0;
  const safeColOrder = colOrderIndex >= 0 ? colOrderIndex : 0;
  const stepIndex = safeRow * 4 + safeColOrder;
  return {
    row,
    col,
    stepIndex,
    delayMs: stepIndex * ZONE_STAGGER_MS,
    offsetX: col <= 1 ? -ZONE_SLIDE_DISTANCE_PX : ZONE_SLIDE_DISTANCE_PX,
  };
}

export interface BattleIntroTimings {
  assemblingMs: number;
  labelDelayMs: number;
  labelsRevealMs: number;
  versusHoldMs: number;
  versusFadeMs: number;
}

export function getBattleIntroTimings(reducedMotion: boolean): BattleIntroTimings {
  if (reducedMotion) {
    return {
      assemblingMs: 140,
      labelDelayMs: 60,
      labelsRevealMs: 140,
      versusHoldMs: 850,
      versusFadeMs: 180,
    };
  }
  // 16 slots * 85ms => last starts at 15*85 = 1275ms; +360ms transition = 1635ms -> 1680ms settle.
  return {
    assemblingMs: 1680,
    labelDelayMs: 300,
    labelsRevealMs: 480,
    versusHoldMs: 2250,
    versusFadeMs: 420,
  };
}

export interface HandArcTransform {
  offsetY: number;
  baseArcY: number;
  rotateDeg: number;
  marginLeftPx: number;
  scale: number;
  zIndex: number;
}

export interface HandArcOptions {
  isSelected?: boolean;
  isHovered?: boolean;
  isAiTelegraphed?: boolean;
}

export function computeHandArcTransform(
  index: number,
  total: number,
  side: PlayerId,
  options: HandArcOptions = {},
): HandArcTransform {
  const { isSelected = false, isHovered = false, isAiTelegraphed = false } = options;
  const safeTotal = Math.max(1, total);
  const mid = (safeTotal - 1) / 2;
  const normalized = safeTotal <= 1 ? 0 : (index - mid) / Math.max(1, mid);

  let maxArcY = 0;
  let maxRot = 0;
  let marginLeftPx = 0;

  if (safeTotal <= 4) {
    maxArcY = side === 'player' ? 6 : 5;
    maxRot = side === 'player' ? 2.1 : 1.9;
    marginLeftPx = index === 0 ? 0 : side === 'player' ? 6 : 3;
  } else if (safeTotal <= 7) {
    maxArcY = side === 'player' ? 12 : 10;
    maxRot = side === 'player' ? 4.4 : 3.8;
    marginLeftPx = index === 0 ? 0 : side === 'player' ? -12 : -8;
  } else if (safeTotal <= 10) {
    maxArcY = side === 'player' ? 18 : 15;
    maxRot = side === 'player' ? 6.4 : 5.4;
    marginLeftPx = index === 0 ? 0 : side === 'player' ? -28 : -16;
  } else {
    maxArcY = 20;
    maxRot = side === 'player' ? 7.4 : 6.2;
    marginLeftPx = index === 0 ? 0 : side === 'player' ? -44 : -22;
  }

  // Strictly clamp base arc vertical displacement <= 20px
  const rawArc = normalized * normalized * maxArcY;
  const clampedArc = Math.min(20, Math.round(rawArc * 10) / 10);
  const baseArcY = side === 'player' ? clampedArc : -clampedArc;

  let offsetY = baseArcY;
  let rotateDeg = Math.round(normalized * maxRot * (side === 'player' ? 1 : -1) * 10) / 10;
  let scale = 1;
  let zIndex = 10 + index;

  if (side === 'player') {
    if (isSelected) {
      offsetY = -22;
      rotateDeg = 0;
      scale = 1.05;
      zIndex = 60;
    } else if (isHovered) {
      offsetY = Math.min(baseArcY - 13, -10);
      rotateDeg = 0;
      scale = 1.03;
      zIndex = 55;
    }
  } else if (isAiTelegraphed) {
    offsetY = 22;
    rotateDeg = 0;
    scale = 1.12;
    zIndex = 65;
  }

  return {
    offsetY,
    baseArcY,
    rotateDeg,
    marginLeftPx,
    scale,
    zIndex,
  };
}

export type PvChangeTier = 'heal' | 'light' | 'medium' | 'heavy';

export function getPvChangeTier(delta: number): PvChangeTier {
  if (delta > 0) return 'heal';
  const mag = Math.abs(delta);
  if (mag >= 6) return 'heavy';
  if (mag >= 3) return 'medium';
  return 'light';
}

export function resolveActiveSide(game: GameState): PlayerId {
  if (!game.pending) {
    return game.activePlayer;
  }
  if (game.pending.kind === 'response_window') {
    return game.pending.priorityPlayer;
  }
  if (game.pending.kind === 'choice') {
    return game.pending.player;
  }
  return game.activePlayer;
}

/**
 * Computes physical deck thickness layers (0 when empty, up to 6 visible stacked card rims).
 */
export function getDeckStackLayerCount(cardCount: number): number {
  if (cardCount <= 0) return 0;
  if (cardCount === 1) return 1;
  if (cardCount <= 4) return 2;
  if (cardCount <= 9) return 3;
  if (cardCount <= 16) return 4;
  if (cardCount <= 24) return 5;
  return 6;
}
