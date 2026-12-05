import { ColumnIndex, PlayerId } from './types';

export interface InspectedCardRef {
  cardId: number;
  atk?: number;
  owner?: PlayerId;
  zone: 'hand' | 'monster' | 'spell' | 'equipment';
  col?: ColumnIndex;
  instanceId?: string;
}

/**
 * Pure decoupled UI selection model for DuelArena (§9).
 *
 * Invariant:
 * - `inspected` (hovering or inspecting ANY card in hand or on board)
 * - `selectedHandId` (selected card in hand for play/info)
 * - `selectedFieldCol` (selected allied monster column owning Mover / Sacrificar / #46 buttons)
 *
 * Inspecting or selecting a card in hand MUST NEVER clear `selectedFieldCol`!
 * Field monster action buttons remain explicitly tied to `selectedFieldCol` until:
 *   1. The player explicitly deselects / cancels the field monster,
 *   2. The player selects a different allied monster column, or
 *   3. The engine state no longer has an allied monster in `selectedFieldCol`.
 */
export interface DuelSelectionState {
  inspected: InspectedCardRef | null;
  selectedHandId: string | null;
  selectedFieldCol: ColumnIndex | null;
}

export function createInitialDuelSelection(): DuelSelectionState {
  return {
    inspected: null,
    selectedHandId: null,
    selectedFieldCol: null,
  };
}

/** Pure card inspection (hover preview or detail click). Never wipes `selectedFieldCol` or `selectedHandId`. */
export function setInspectedCard(
  state: DuelSelectionState,
  inspected: InspectedCardRef | null
): DuelSelectionState {
  return {
    ...state,
    inspected,
  };
}

/** Selects or toggles a card in the player's hand. Preserves `selectedFieldCol` so Mover/Sacrificar never vanish! */
export function toggleSelectedHandCard(
  state: DuelSelectionState,
  handInstanceId: string | null,
  inspectedCardId?: number
): DuelSelectionState {
  if (!handInstanceId || state.selectedHandId === handInstanceId) {
    return {
      ...state,
      selectedHandId: null,
    };
  }
  return {
    ...state,
    selectedHandId: handInstanceId,
    inspected:
      inspectedCardId !== undefined
        ? { cardId: inspectedCardId, owner: 'player', zone: 'hand', instanceId: handInstanceId }
        : state.inspected,
  };
}

/** Selects or toggles an allied field monster column. */
export function selectAlliedFieldColumn(
  state: DuelSelectionState,
  col: ColumnIndex | null,
  cardInfo?: { cardId: number; atk?: number }
): DuelSelectionState {
  if (col === null) {
    return { ...state, selectedFieldCol: null };
  }
  const same = state.selectedFieldCol === col;
  return {
    ...state,
    selectedFieldCol: same ? null : col,
    inspected:
      !same && cardInfo
        ? { cardId: cardInfo.cardId, atk: cardInfo.atk, owner: 'player', zone: 'monster', col }
        : state.inspected,
  };
}

/** Reconciles `selectedFieldCol` and `selectedHandId` after an engine state change (clears only stale refs). */
export function reconcileDuelSelection(
  state: DuelSelectionState,
  hasAlliedMonsterAt: (col: ColumnIndex) => boolean,
  hasHandCard: (instanceId: string) => boolean
): DuelSelectionState {
  const nextFieldCol =
    state.selectedFieldCol !== null && hasAlliedMonsterAt(state.selectedFieldCol)
      ? state.selectedFieldCol
      : null;
  const nextHandId =
    state.selectedHandId !== null && hasHandCard(state.selectedHandId)
      ? state.selectedHandId
      : null;

  if (nextFieldCol === state.selectedFieldCol && nextHandId === state.selectedHandId) {
    return state;
  }
  return {
    ...state,
    selectedFieldCol: nextFieldCol,
    selectedHandId: nextHandId,
  };
}
