import { getCard, getMonsterClass, CardDefinition } from '../data/cards';
import {
  ExperimentOverrides,
  getEffectiveBaseAtk,
  getExperimentParam,
  sanitizeOverrides,
} from '../balance/experimentRegistry';
import {
  addCounter,
  canAddCounter,
  cardAcceptsCounter,
  clearCounters,
  formatCounterGroupLabel,
  getCardCounterRules,
  getCounterCount,
  getCounterDotColor,
  getCounterGroups,
  getCounterLimit,
  getCounterRule,
  getCounterTypeMeta,
  getTotalCounterCount,
  hasCounter,
  registerCounterType,
  removeCounter,
  setCounterCount,
  transferCounter,
} from './counters';
import { migrateFieldMonster, migrateFieldSpell, migrateGameState } from './migration';
import {
  ActionValidation,
  AtkModifier,
  AtkModifierDuration,
  AtkModifierScope,
  AttachedEquipment,
  CardInstance,
  ChoiceOption,
  ChoicePromptState,
  ColumnIndex,
  FieldMonster,
  FieldSpell,
  GameAction,
  GameState,
  LogEntry,
  PendingEvent,
  PlayerId,
  PlayerState,
  ResponseWindowState,
  SpellTargetPayload,
  VisualEvent,
} from './types';

export {
  addCounter,
  canAddCounter,
  cardAcceptsCounter,
  clearCounters,
  formatCounterGroupLabel,
  getCardCounterRules,
  getCounterCount,
  getCounterDotColor,
  getCounterGroups,
  getCounterLimit,
  getCounterRule,
  getCounterTypeMeta,
  getTotalCounterCount,
  hasCounter,
  migrateFieldMonster,
  migrateFieldSpell,
  migrateGameState,
  registerCounterType,
  removeCounter,
  setCounterCount,
  transferCounter,
};

export const COLUMNS: ColumnIndex[] = [0, 1, 2, 3];
export const MIN_ATK = 0;
export const MAX_ATK = 10;
export const MAX_PV = 40;
const INITIAL_HAND_SIZE = 7;
const MAX_EVENT_BUDGET = 60;

export function clampAtk(rawAtk: number): number {
  return Math.max(MIN_ATK, Math.min(MAX_ATK, rawAtk));
}

/**
 * Empty-column direct attack deals full combat ATK directly to opponent PV
 * (minus any explicit damage reduction effects, floored at 0).
 */
export function computeEmptyColumnDamage(combatAtk: number, reduction = 0): number {
  return Math.max(0, Math.max(0, combatAtk) - Math.max(0, reduction));
}

export function getOpponent(player: PlayerId): PlayerId {
  return player === 'player' ? 'ai' : 'player';
}

export function isAdjacent(a: ColumnIndex, b: ColumnIndex): boolean {
  return Math.abs(a - b) === 1;
}

export function colLabel(col: ColumnIndex): string {
  return `Coluna ${col + 1}`;
}

function nextRandom(state: GameState): number {
  let t = (state.rngState += 0x6d2b79f5);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

function allocId(state: GameState, prefix: string): string {
  state.nextId += 1;
  return `${prefix}-${state.nextId}`;
}

function shuffleInPlace<T>(state: GameState, arr: T[]): void {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(nextRandom(state) * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
}

function addLog(
  state: GameState,
  text: string,
  tone: LogEntry['tone'] = 'neutral',
  cardId?: number
): void {
  state.log.push({
    id: allocId(state, 'log'),
    turn: state.turnNumber,
    phase: state.phase,
    text,
    tone,
    cardId,
  });
  if (state.log.length > 160) {
    state.log.shift();
  }
}

function emitVisual(
  state: GameState,
  partial: Omit<VisualEvent, 'eventId' | 'timestamp' | 'cardCategory' | 'rarity' | 'archetype' | 'heroAnimation'>
): void {
  const card = getCard(partial.cardId);
  state.visualEvents.push({
    eventId: allocId(state, 'vfx'),
    cardCategory: card.category,
    rarity: card.rarity,
    archetype: card.archetype,
    heroAnimation: card.heroAnimation,
    timestamp: state.nextId,
    ...partial,
  });
}

function cloneState(state: GameState): GameState {
  return structuredClone(state);
}

// ============================================================================
// QUERY HELPERS (Pure — safe for UI, AI, and Engine)
// ============================================================================

export function countEmptyMonsterZones(state: GameState): number {
  let count = 0;
  for (const p of ['player', 'ai'] as PlayerId[]) {
    for (const col of COLUMNS) {
      if (!state.players[p].monsters[col]) count++;
    }
  }
  return count;
}

export function countAlliedMonsters(state: GameState, player: PlayerId): number {
  return state.players[player].monsters.filter(Boolean).length;
}

export function controllerHasAnyPermanent(state: GameState, player: PlayerId): boolean {
  const ps = state.players[player];
  if (ps.spells.some(Boolean)) return true;
  return ps.monsters.some((m) => m && m.attachedEquipment.length > 0);
}

export function columnHasAlliedPermanent(
  state: GameState,
  player: PlayerId,
  col: ColumnIndex
): boolean {
  const ps = state.players[player];
  if (ps.spells[col]) return true;
  const m = ps.monsters[col];
  return Boolean(m && m.attachedEquipment.length > 0);
}

export function columnHasAnyPermanent(state: GameState, col: ColumnIndex): boolean {
  return (
    columnHasAlliedPermanent(state, 'player', col) ||
    columnHasAlliedPermanent(state, 'ai', col)
  );
}

export function controllerHasHero(state: GameState, player: PlayerId): boolean {
  return state.players[player].monsters.some((m) => m && getCard(m.cardId).isHero);
}

export function countEquippedMonsters(state: GameState, player: PlayerId): number {
  return state.players[player].monsters.filter((m) => m && m.attachedEquipment.length > 0).length;
}

export function canControllerMoveAllies(state: GameState, player: PlayerId): boolean {
  // #01 Colosso da Bigorna locks allied Move (both voluntary and effect)
  return !state.players[player].monsters.some((m) => m && m.cardId === 1);
}

export function isColumnLockedForSummon(
  state: GameState,
  player: PlayerId,
  col: ColumnIndex
): boolean {
  if (col !== 3) return false;
  // #26 Golias Rúnico prevents summons into controller's Coluna 4
  return state.players[player].monsters.some((m) => m && m.cardId === 26);
}

export function isSpellZoneLocked(
  state: GameState,
  player: PlayerId,
  col: ColumnIndex
): boolean {
  // #28 Guardião do Monólito prevents occupying Spell Zone of its own column
  const m = state.players[player].monsters[col];
  return Boolean(m && m.cardId === 28);
}

export function isTreeSpell(cardId: number): boolean {
  return cardAcceptsCounter(cardId, 'growth');
}

export function hasAlliedTreeWithCounters(
  state: GameState,
  player: PlayerId,
  minCounters: number
): boolean {
  return state.players[player].spells.some(
    (sp) => sp !== null && isTreeSpell(sp.cardId) && getCounterCount(sp, 'growth') >= minCounters
  );
}

export function hasAlliedTreeNearColumn(
  state: GameState,
  player: PlayerId,
  col: ColumnIndex,
  minCounters = 0
): boolean {
  return COLUMNS.some((c) => {
    if (c !== col && !isAdjacent(c, col)) return false;
    const sp = state.players[player].spells[c];
    return Boolean(sp && isTreeSpell(sp.cardId) && getCounterCount(sp, 'growth') >= minCounters);
  });
}

export function hasAlliedArchetypeArcher(
  state: GameState,
  player: PlayerId,
  archetype: CardDefinition['archetype']
): boolean {
  return state.players[player].monsters.some((m) => {
    if (!m) return false;
    const d = getCard(m.cardId);
    return d.archetype === archetype && getMonsterClass(d) === 'Arqueiro';
  });
}

export function controllerHasFerruneosPermanent(state: GameState, player: PlayerId): boolean {
  const ps = state.players[player];
  if (ps.spells.some((sp) => sp !== null && getCard(sp.cardId).archetype === 'ferruneos')) {
    return true;
  }
  return ps.monsters.some(
    (m) =>
      m !== null &&
      m.attachedEquipment.some((eq) => {
        const d = getCard(eq.cardId);
        return d.countsAsPermanent && d.archetype === 'ferruneos';
      })
  );
}

function columnHasTremorTarget(state: GameState, col: ColumnIndex): boolean {
  const maxAtk = getExperimentParam(state, 'c33_max_target_atk', 3);
  for (const side of ['player', 'ai'] as PlayerId[]) {
    const m = state.players[side].monsters[col];
    if (m && getCurrentAtk(m, state) <= maxAtk) return true;
  }
  return false;
}

export function getNormalAtkModifiers(monster: FieldMonster): AtkModifier[] {
  return monster.atkModifiers.filter((mod) => mod.scope === 'normal');
}

export function getCombatOnlyAtkModifiers(monster: FieldMonster): AtkModifier[] {
  return monster.atkModifiers.filter((mod) => mod.scope === 'combat');
}

export function hasNormalAtkModifier(monster: FieldMonster): boolean {
  return monster.atkModifiers.some((mod) => mod.scope === 'normal');
}

export function hasPositiveAtkModifier(monster: FieldMonster): boolean {
  return monster.atkModifiers.some((mod) => mod.value > 0);
}

export function hasNegativeAtkModifier(monster: FieldMonster): boolean {
  return monster.atkModifiers.some((mod) => mod.value < 0);
}

export function removeAtkModifierById(monster: FieldMonster, modifierId: string): AtkModifier | null {
  const idx = monster.atkModifiers.findIndex((m) => m.id === modifierId);
  if (idx === -1) return null;
  const [removed] = monster.atkModifiers.splice(idx, 1);
  return removed;
}

export function removeModifiersBySource(monster: FieldMonster, sourceInstanceId: string): AtkModifier[] {
  const removed: AtkModifier[] = [];
  const kept: AtkModifier[] = [];
  for (const mod of monster.atkModifiers) {
    if (mod.sourceInstanceId === sourceInstanceId) {
      removed.push(mod);
    } else {
      kept.push(mod);
    }
  }
  monster.atkModifiers = kept;
  return removed;
}

function pickNormalModifierToRemove(
  monster: FieldMonster,
  prefer: 'positive' | 'negative'
): AtkModifier | null {
  const normals = monster.atkModifiers.filter((m) => m.scope === 'normal');
  if (normals.length === 0) return null;
  if (prefer === 'positive') {
    const positives = normals.filter((m) => m.value > 0);
    if (positives.length > 0) {
      positives.sort((a, b) => b.value - a.value);
      return positives[0];
    }
    return normals[0];
  }
  const negatives = normals.filter((m) => m.value < 0);
  if (negatives.length > 0) {
    negatives.sort((a, b) => a.value - b.value);
    return negatives[0];
  }
  return normals[0];
}

export function removeOneNegativeAtkModifier(
  state: GameState,
  player: PlayerId,
  monster: FieldMonster,
  sourceCardId: number,
  reason: string
): boolean {
  const targetMod =
    monster.atkModifiers.find((m) => m.scope === 'normal' && m.value < 0) ??
    monster.atkModifiers.find((m) => m.scope === 'combat' && m.value < 0);
  if (!targetMod) return false;
  const prev = getCurrentAtk(monster, state);
  removeAtkModifierById(monster, targetMod.id);
  const next = getCurrentAtk(monster, state);
  emitVisual(state, {
    eventType: 'atk-changed',
    cardId: sourceCardId,
    target: { player, zone: 'monster', col: monster.column, instanceId: monster.instanceId },
    value: targetMod.scope === 'normal' ? next - prev : Math.abs(targetMod.value),
    result: `${reason}: removeu ${targetMod.label}`,
  });
  addLog(
    state,
    `${reason} removeu ${targetMod.label} de ${getCard(monster.cardId).name} (${colLabel(monster.column)}).`,
    'spell',
    sourceCardId
  );
  return true;
}

export function isProtectedFromEnemyMove(
  state: GameState,
  targetPlayer: PlayerId,
  monster: FieldMonster
): boolean {
  const def = getCard(monster.cardId);
  // #04 Sentinela de Aço: protected while allied Permanent in same column
  if (monster.cardId === 4 && columnHasAlliedPermanent(state, targetPlayer, monster.column)) {
    return true;
  }
  // #28 Guardião do Monólito (nerf): protects ONLY adjacent allied Orun monsters with baseAtk <= 4
  const c28Max = getExperimentParam(state, 'c28_max_base_atk', 4);
  if (def.archetype === 'orun' && getEffectiveBaseAtk(state, monster.cardId) <= c28Max) {
    for (const c of COLUMNS) {
      if (isAdjacent(c, monster.column)) {
        const ally = state.players[targetPlayer].monsters[c];
        if (ally && ally.cardId === 28) return true;
      }
    }
  }
  // #133 Arqueiro das Plumas Errantes: immune to enemy Move while adjacent to another allied Miríades
  if (monster.cardId === 133) {
    const hasAdjMiriades = COLUMNS.some((c) => {
      if (!isAdjacent(c, monster.column)) return false;
      const ally = state.players[targetPlayer].monsters[c];
      return Boolean(ally && getCard(ally.cardId).archetype === 'miriades');
    });
    if (hasAdjMiriades) return true;
  }
  // #80 Corcel de Luar / #123 Aranha de Orvalho temporary Move protection
  if (monster.moveProtectedUntilNextActionOf) {
    return true;
  }
  // #96 Musgo-Vivo: immune to enemy Move while an allied Tree Permanent is in same or adjacent column
  if (monster.cardId === 96 && hasAlliedTreeNearColumn(state, targetPlayer, monster.column, 0)) {
    return true;
  }
  // #103 Bosque de Raízes Cruzadas (2+ counters): allied Seiva monsters in same or adjacent column
  if (def.archetype === 'seiva') {
    const minC = getExperimentParam(state, 'c103_protect_min_counters', 2);
    const protectedByBosque = COLUMNS.some((c) => {
      if (c !== monster.column && !isAdjacent(c, monster.column)) return false;
      const sp = state.players[targetPlayer].spells[c];
      return Boolean(sp && sp.cardId === 103 && getCounterCount(sp, 'growth') >= minC);
    });
    if (protectedByBosque) return true;
  }
  return false;
}

export function isProtectedFromEnemyAtkReduction(
  state: GameState,
  targetPlayer: PlayerId,
  monster: FieldMonster
): boolean {
  const def = getCard(monster.cardId);
  const minAtk = getExperimentParam(state, 'c30_orun_min_base_atk', 6);
  if (def.archetype !== 'orun' || getEffectiveBaseAtk(state, monster.cardId) < minAtk) return false;
  // #30 Baluarte de Basalto: cushions enemy ATK penalties on allied Orun base ATK 6+ (-1 reduction)
  return state.players[targetPlayer].monsters.some((m) => m && m.cardId === 30);
}

/** #30 Baluarte de Basalto (nerf): reduces enemy ATK penalties on allied Orun baseAtk >= 6 by 1 (-3→-2, -2→-1, -1→0). */
export function adjustEnemyAtkPenalty(
  state: GameState,
  targetPlayer: PlayerId,
  monster: FieldMonster,
  initiatorId: PlayerId,
  rawValue: number
): number {
  if (rawValue < 0 && initiatorId !== targetPlayer && isProtectedFromEnemyAtkReduction(state, targetPlayer, monster)) {
    const reduction = getExperimentParam(state, 'c30_penalty_reduction', 1);
    return Math.min(0, rawValue + reduction);
  }
  return rawValue;
}

export function formatModifierDuration(
  mod: Pick<AtkModifier, 'duration' | 'currentCombatOnly'>
): string {
  switch (mod.duration) {
    case 'permanent':
      return 'Permanente em campo';
    case 'next_combat':
      return 'Até o próximo combate da Invocação';
    case 'while_source_exists':
      return 'Contínuo';
    case 'equipment':
      return 'Equipamento';
    case 'end_of_turn':
      return mod.currentCombatOnly ? 'Apenas neste combate' : 'Até o fim do turno';
  }
}

export interface AtkBreakdownEntry {
  id: string;
  label: string;
  sourceName: string;
  value: number;
  scope: AtkModifierScope;
  duration: AtkModifierDuration;
  durationLabel: string;
  suppressed?: boolean;
}

export interface AtkBreakdown {
  baseAtk: number;
  normalModifiers: AtkBreakdownEntry[];
  combatModifiers: AtkBreakdownEntry[];
  situationalCombatBonus: number;
  rawCurrentAtk: number;
  finalCurrentAtk: number;
  currentClampedMax: boolean;
  currentClampedMin: boolean;
  rawCombatAtk: number;
  finalCombatAtk: number;
  combatClampedMax: boolean;
  combatClampedMin: boolean;
  suspendPositiveNextCombat: boolean;
}

export function getRawCurrentAtk(monster: FieldMonster, state?: GameState): number {
  const base = getEffectiveBaseAtk(state, monster.cardId);
  let modSum = 0;
  for (const mod of monster.atkModifiers) {
    if (mod.scope === 'normal') modSum += mod.value;
  }
  return base + modSum;
}

export function getCurrentAtk(monster: FieldMonster, state?: GameState): number {
  return clampAtk(getRawCurrentAtk(monster, state));
}

function getRawCombatAtkDetails(
  state: GameState,
  player: PlayerId,
  monster: FieldMonster,
  context?: { isAttacker?: boolean; defender?: FieldMonster | null; activeCombat?: boolean }
): { rawCombatAtk: number; situationalCombatBonus: number } {
  const def = getCard(monster.cardId);
  const base = getEffectiveBaseAtk(state, monster.cardId);
  const suppressPos = monster.suspendPositiveNextCombat;

  let normalSum = 0;
  let explicitCombatSum = 0;
  for (const mod of monster.atkModifiers) {
    if (suppressPos && mod.value > 0) continue;
    if (mod.scope === 'normal') normalSum += mod.value;
    else explicitCombatSum += mod.value;
  }

  let combatSum = 0;

  // #42 Javali de Carga: +1 combat ATK during controller's combat phase if no Move happened this turn
  if (
    monster.cardId === 42 &&
    state.activePlayer === player &&
    (state.phase === 'combat' || context?.activeCombat) &&
    !state.players[player].movedAnyMonsterThisTurn
  ) {
    if (!suppressPos) combatSum += getExperimentParam(state, 'c42_combat_bonus', 1);
  }

  // #31 Demolidor de Colunas (nerf): +1 combat ATK when attacking a monster with current ATK >= 5
  if (
    monster.cardId === 31 &&
    context?.isAttacker &&
    context.defender &&
    getCurrentAtk(context.defender, state) >= getExperimentParam(state, 'c31_enemy_min_atk', 5)
  ) {
    if (!suppressPos) combatSum += getExperimentParam(state, 'c31_combat_bonus', 1);
  }

  // #48 Serpente da Cinza: +1 combat ATK when declaring attack against empty opponent field
  if (
    monster.cardId === 48 &&
    context?.isAttacker &&
    countAlliedMonsters(state, getOpponent(player)) === 0
  ) {
    if (!suppressPos) combatSum += getExperimentParam(state, 'c48_combat_bonus', 1);
  }

  // --- Expansão 126: bônus exclusivos de combate ---
  const ps = state.players[player];
  const opp = state.players[getOpponent(player)];
  const isDefending = Boolean(context?.activeCombat && context.isAttacker === false);
  const inAnyCombat = Boolean(context?.activeCombat || context?.isAttacker);

  if (!suppressPos) {
    // #73 Guardião da Toca Alta: +1 ATK defending when adjacent allied Miríades has baseAtk <= 3
    if (
      monster.cardId === 73 &&
      isDefending &&
      COLUMNS.some((c) => {
        if (!isAdjacent(c, monster.column)) return false;
        const ally = ps.monsters[c];
        if (!ally) return false;
        const ad = getCard(ally.cardId);
        return (
          ad.archetype === 'miriades' &&
          getEffectiveBaseAtk(state, ally.cardId) <= getExperimentParam(state, 'c73_ally_max_base_atk', 3)
        );
      })
    ) {
      combatSum += getExperimentParam(state, 'c73_combat_bonus', 1);
    }

    // #74 Refúgio das Muitas Peles: +1 ATK defending for Miríades baseAtk <= 3 in same column (non-stacking)
    if (
      isDefending &&
      def.archetype === 'miriades' &&
      base <= 3 &&
      ps.spells[monster.column]?.cardId === 74
    ) {
      combatSum += 1;
    }

    // #110 Ninho Suspenso: +1 ATK defending for any allied monster baseAtk <= 3 in same column (non-stacking)
    if (isDefending && base <= 3 && ps.spells[monster.column]?.cardId === 110) {
      combatSum += 1;
    }

    // #102 Muda da Árvore-Mãe: 1+ same col, 3 counters same or adjacent col (+1 combat ATK, non-stacking)
    if (inAnyCombat) {
      const hasMudaBonus = COLUMNS.some((c) => {
        const sp = ps.spells[c];
        if (!sp || sp.cardId !== 102) return false;
        const growth = getCounterCount(sp, 'growth');
        if (c === monster.column && growth >= 1) return true;
        if (isAdjacent(c, monster.column) && growth >= 3) return true;
        return false;
      });
      if (hasMudaBonus) combatSum += 1;
    }

    // #100 Coração da Floresta: chosen column gives allied Seiva monsters +1 combat ATK until end of turn
    if (
      inAnyCombat &&
      def.archetype === 'seiva' &&
      ps.seivaBoostedColumnsThisTurn?.includes(monster.column)
    ) {
      combatSum += 1;
    }

    // #109 Serpe do Brejo: +1 ATK attacking if no enemy monster in any adjacent column
    if (
      monster.cardId === 109 &&
      context?.isAttacker &&
      COLUMNS.every((c) => !isAdjacent(c, monster.column) || opp.monsters[c] === null)
    ) {
      combatSum += 1;
    }

    // #115 Lobo de Senda: +1 ATK attacking while another allied monster is adjacent
    if (
      monster.cardId === 115 &&
      context?.isAttacker &&
      COLUMNS.some((c) => isAdjacent(c, monster.column) && ps.monsters[c] !== null)
    ) {
      combatSum += 1;
    }

    // #120 Gamo de Musgo: +1 ATK defending while an allied Permanent is in same or adjacent column
    if (
      monster.cardId === 120 &&
      isDefending &&
      COLUMNS.some(
        (c) => (c === monster.column || isAdjacent(c, monster.column)) && columnHasAlliedPermanent(state, player, c)
      )
    ) {
      combatSum += 1;
    }

    // #124 Clareira de Esporos: +1 ATK defending in its column while another allied monster is adjacent
    if (
      isDefending &&
      ps.spells[monster.column]?.cardId === 124 &&
      COLUMNS.some((c) => isAdjacent(c, monster.column) && ps.monsters[c] !== null)
    ) {
      combatSum += 1;
    }

    // --- Expansão 150: Arqueiros (#128, #132, #138) ---
    // #128 Vigia da Muralha Rubra: +1 ATK defending while equipped
    if (monster.cardId === 128 && isDefending && monster.attachedEquipment.length > 0) {
      combatSum += getExperimentParam(state, 'c128_combat_bonus', 1);
    }

    // #132 Arqueiro das Fendas: +1 ATK defending when adjacent to allied Orun baseAtk >= 5
    if (
      monster.cardId === 132 &&
      isDefending &&
      COLUMNS.some((c) => {
        if (!isAdjacent(c, monster.column)) return false;
        const ally = ps.monsters[c];
        if (!ally) return false;
        const ad = getCard(ally.cardId);
        return (
          ad.archetype === 'orun' &&
          getEffectiveBaseAtk(state, ally.cardId) >= getExperimentParam(state, 'c132_orun_min_base_atk', 5)
        );
      })
    ) {
      combatSum += getExperimentParam(state, 'c132_combat_bonus', 1);
    }

    // #138 Guardião do Dossel: +1 ATK defending near allied Tree with 2+ growth counters
    if (
      monster.cardId === 138 &&
      isDefending &&
      hasAlliedTreeNearColumn(state, player, monster.column, getExperimentParam(state, 'c138_tree_min_counters', 2))
    ) {
      combatSum += getExperimentParam(state, 'c138_combat_bonus', 1);
    }
  }

  return {
    rawCombatAtk: base + normalSum + explicitCombatSum + combatSum,
    situationalCombatBonus: combatSum,
  };
}

export function getCombatAtk(
  state: GameState,
  player: PlayerId,
  monster: FieldMonster,
  context?: { isAttacker?: boolean; defender?: FieldMonster | null; activeCombat?: boolean }
): number {
  return clampAtk(getRawCombatAtkDetails(state, player, monster, context).rawCombatAtk);
}

export function getAtkBreakdown(
  monster: FieldMonster,
  state?: GameState,
  player?: PlayerId,
  context?: { isAttacker?: boolean; defender?: FieldMonster | null; activeCombat?: boolean }
): AtkBreakdown {
  const baseAtk = getEffectiveBaseAtk(state, monster.cardId);
  const suppressPos = monster.suspendPositiveNextCombat;
  const toEntry = (mod: AtkModifier): AtkBreakdownEntry => {
    let sourceName = mod.label;
    try {
      sourceName = getCard(mod.sourceCardId).name;
    } catch {
      // keep label fallback
    }
    return {
      id: mod.id,
      label: mod.label,
      sourceName,
      value: mod.value,
      scope: mod.scope,
      duration: mod.duration,
      durationLabel: formatModifierDuration(mod),
      suppressed: suppressPos && mod.value > 0,
    };
  };
  const normalModifiers = monster.atkModifiers.filter((m) => m.scope === 'normal').map(toEntry);
  const combatModifiers = monster.atkModifiers.filter((m) => m.scope === 'combat').map(toEntry);
  const rawCurrentAtk = getRawCurrentAtk(monster, state);
  const finalCurrentAtk = clampAtk(rawCurrentAtk);

  let rawCombatAtk = baseAtk;
  let situationalCombatBonus = 0;
  if (state) {
    const owner = player ?? monster.controllerId;
    const details = getRawCombatAtkDetails(state, owner, monster, context);
    rawCombatAtk = details.rawCombatAtk;
    situationalCombatBonus = details.situationalCombatBonus;
  } else {
    for (const mod of monster.atkModifiers) {
      if (suppressPos && mod.value > 0) continue;
      rawCombatAtk += mod.value;
    }
  }
  const finalCombatAtk = clampAtk(rawCombatAtk);

  return {
    baseAtk,
    normalModifiers,
    combatModifiers,
    situationalCombatBonus,
    rawCurrentAtk,
    finalCurrentAtk,
    currentClampedMax: rawCurrentAtk > MAX_ATK,
    currentClampedMin: rawCurrentAtk < MIN_ATK,
    rawCombatAtk,
    finalCombatAtk,
    combatClampedMax: rawCombatAtk > MAX_ATK,
    combatClampedMin: rawCombatAtk < MIN_ATK,
    suspendPositiveNextCombat: suppressPos,
  };
}

export function findMonsterById(
  state: GameState,
  instanceId: string
): { player: PlayerId; col: ColumnIndex; monster: FieldMonster } | null {
  for (const p of ['player', 'ai'] as PlayerId[]) {
    for (const col of COLUMNS) {
      const m = state.players[p].monsters[col];
      if (m && m.instanceId === instanceId) {
        return { player: p, col, monster: m };
      }
    }
  }
  return null;
}

export function getAllPermanentTargets(
  state: GameState,
  player: PlayerId
): Array<{
  zone: 'spell' | 'equipment';
  col: ColumnIndex;
  instanceId: string;
  cardId: number;
  hostMonsterId?: string;
}> {
  const results: Array<{
    zone: 'spell' | 'equipment';
    col: ColumnIndex;
    instanceId: string;
    cardId: number;
    hostMonsterId?: string;
  }> = [];
  const ps = state.players[player];
  for (const col of COLUMNS) {
    const sp = ps.spells[col];
    if (sp) {
      results.push({ zone: 'spell', col, instanceId: sp.instanceId, cardId: sp.cardId });
    }
    const m = ps.monsters[col];
    if (m) {
      for (const eq of m.attachedEquipment) {
        results.push({
          zone: 'equipment',
          col,
          instanceId: eq.instanceId,
          cardId: eq.cardId,
          hostMonsterId: m.instanceId,
        });
      }
    }
  }
  return results;
}

// ============================================================================
// CONTINUOUS MODIFIER ENGINE (GDD §9.2)
// ============================================================================

export function reconcileContinuousModifier(
  state: GameState,
  monster: FieldMonster,
  key: string,
  desired: Omit<AtkModifier, 'id' | 'continuousEffectKey'> | null
): void {
  const existingIdx = monster.atkModifiers.findIndex((m) => m.continuousEffectKey === key);
  const isBlocked =
    desired !== null &&
    (monster.suspendedSourceIds.includes(desired.sourceInstanceId) ||
      monster.suppressedThisResolution.includes(desired.sourceInstanceId));

  if (!desired || desired.value === 0 || isBlocked) {
    if (existingIdx !== -1) {
      monster.atkModifiers.splice(existingIdx, 1);
    }
    return;
  }

  if (existingIdx !== -1) {
    const cur = monster.atkModifiers[existingIdx];
    cur.sourceInstanceId = desired.sourceInstanceId;
    cur.sourceCardId = desired.sourceCardId;
    cur.sourceOwnerId = desired.sourceOwnerId;
    cur.value = desired.value;
    cur.scope = desired.scope;
    cur.duration = desired.duration;
    cur.label = desired.label;
    cur.currentCombatOnly = desired.currentCombatOnly;
  } else {
    monster.atkModifiers.push({
      ...desired,
      id: allocId(state, 'mod'),
      continuousEffectKey: key,
    });
  }
}

export function recalculateContinuousModifiers(state: GameState): void {
  const emptyZones = countEmptyMonsterZones(state);
  const order: PlayerId[] = [state.activePlayer, getOpponent(state.activePlayer)];

  for (const p of order) {
    const hasPerm = controllerHasAnyPermanent(state, p);
    for (const col of COLUMNS) {
      const m = state.players[p].monsters[col];
      if (!m) continue;

      const prevAtk = getCurrentAtk(m, state);

      // Remove any suspended/suppressed modifiers and orphaned equipment/continuous entries
      const attachedIds = new Set(m.attachedEquipment.map((eq) => eq.instanceId));
      m.atkModifiers = m.atkModifiers.filter((mod) => {
        if (
          m.suspendedSourceIds.includes(mod.sourceInstanceId) ||
          m.suppressedThisResolution.includes(mod.sourceInstanceId)
        ) {
          return false;
        }
        if (mod.duration === 'equipment' && !attachedIds.has(mod.sourceInstanceId)) {
          return false;
        }
        return true;
      });

      // Reconcile EVERY attached ATK-granting equipment independently (stack freely across copies/sources)
      for (const eq of m.attachedEquipment) {
        if (eq.cardId !== 7 && eq.cardId !== 117) continue;
        const val =
          eq.cardId === 7
            ? getExperimentParam(state, 'c07_atk_bonus', 2)
            : getExperimentParam(state, 'c117_atk_bonus', 1);
        reconcileContinuousModifier(
          state,
          m,
          `eq:${eq.instanceId}:atk`,
          val > 0
            ? {
                sourceInstanceId: eq.instanceId,
                sourceCardId: eq.cardId,
                sourceOwnerId: eq.controllerId,
                value: val,
                scope: 'normal',
                duration: 'equipment',
                label: `${getCard(eq.cardId).name} (+${val})`,
              }
            : null
        );
      }

      // Reconcile monster-intrinsic continuous effects via stable keys (never duplicates, never blocks others)
      const c13Key = `cont:${m.instanceId}:c13_empty_zones`;
      if (m.cardId === 13) {
        const val = Math.min(getExperimentParam(state, 'c13_max_bonus', 3), emptyZones);
        reconcileContinuousModifier(
          state,
          m,
          c13Key,
          val > 0
            ? {
                sourceInstanceId: m.instanceId,
                sourceCardId: 13,
                sourceOwnerId: p,
                value: val,
                scope: 'normal',
                duration: 'while_source_exists',
                label: `Espectro da Brasa (+${val})`,
              }
            : null
        );
      } else {
        reconcileContinuousModifier(state, m, c13Key, null);
      }

      const c18Key = `cont:${m.instanceId}:c18_no_perms`;
      if (m.cardId === 18) {
        const c18Val = getExperimentParam(state, 'c18_atk_bonus', 1);
        reconcileContinuousModifier(
          state,
          m,
          c18Key,
          !hasPerm && c18Val > 0
            ? {
                sourceInstanceId: m.instanceId,
                sourceCardId: 18,
                sourceOwnerId: p,
                value: c18Val,
                scope: 'normal',
                duration: 'while_source_exists',
                label: `Vigia das Cinzas (+${c18Val})`,
              }
            : null
        );
      } else {
        reconcileContinuousModifier(state, m, c18Key, null);
      }

      const c97Key = `cont:${m.instanceId}:c97_adj_tree`;
      if (m.cardId === 97) {
        const entBonus = computeEntCascaNovaBonus(state, p, col);
        reconcileContinuousModifier(
          state,
          m,
          c97Key,
          entBonus > 0
            ? {
                sourceInstanceId: m.instanceId,
                sourceCardId: 97,
                sourceOwnerId: p,
                value: entBonus,
                scope: 'normal',
                duration: 'while_source_exists',
                label: `Ent de Casca Nova (+${entBonus})`,
              }
            : null
        );
      } else {
        reconcileContinuousModifier(state, m, c97Key, null);
      }

      const nextAtk = getCurrentAtk(m, state);
      if (nextAtk !== prevAtk) {
        emitVisual(state, {
          eventType: 'atk-changed',
          cardId: m.cardId,
          target: { player: p, zone: 'monster', col, instanceId: m.instanceId },
          value: nextAtk - prevAtk,
          result: `${prevAtk} → ${nextAtk}`,
        });
      }
    }
  }
}

function computeEntCascaNovaBonus(
  state: GameState,
  player: PlayerId,
  col: ColumnIndex
): number {
  let maxCounters = 0;
  for (const c of COLUMNS) {
    if (!isAdjacent(c, col)) continue;
    const sp = state.players[player].spells[c];
    const g = sp && isTreeSpell(sp.cardId) ? getCounterCount(sp, 'growth') : 0;
    if (g > maxCounters) {
      maxCounters = g;
    }
  }
  if (maxCounters >= 3) return 2;
  if (maxCounters >= 2) return 1;
  return 0;
}

function clearResolutionSuppressions(state: GameState): void {
  for (const p of ['player', 'ai'] as PlayerId[]) {
    for (const col of COLUMNS) {
      const m = state.players[p].monsters[col];
      if (m && m.suppressedThisResolution.length > 0) {
        m.suppressedThisResolution = [];
      }
    }
  }
}

export function applyAtkModifier(
  state: GameState,
  targetPlayer: PlayerId,
  monster: FieldMonster,
  mod: Omit<AtkModifier, 'id'>,
  initiatorId: PlayerId,
  options?: { emitVisual?: boolean; adjustPenalty?: boolean }
): AtkModifier | null {
  if (mod.value === 0) return null;
  if (monster.suspendedSourceIds.includes(mod.sourceInstanceId)) return null;
  if (monster.suppressedThisResolution.includes(mod.sourceInstanceId)) return null;

  let appliedValue = mod.value;
  let appliedLabel = mod.label;
  const shouldAdjust = options?.adjustPenalty !== false;
  if (shouldAdjust && mod.value < 0 && initiatorId !== targetPlayer) {
    const adjusted = adjustEnemyAtkPenalty(state, targetPlayer, monster, initiatorId, mod.value);
    if (adjusted === 0) {
      addLog(
        state,
        `Baluarte de Basalto reduziu a penalidade em ${getCard(monster.cardId).name} de ${mod.value} para 0 ATK (anulada).`,
        'neutral',
        30
      );
      return null;
    }
    if (adjusted !== mod.value) {
      appliedValue = adjusted;
      appliedLabel = mod.label.includes(`(${mod.value})`)
        ? mod.label.replace(`(${mod.value})`, `(${adjusted})`)
        : `${mod.label} [Baluarte: ${adjusted}]`;
      addLog(
        state,
        `Baluarte de Basalto reduziu a penalidade em ${getCard(monster.cardId).name} (${mod.value} → ${adjusted} ATK).`,
        'neutral',
        30
      );
    }
  }

  const prev = getCurrentAtk(monster, state);
  const created: AtkModifier = {
    ...mod,
    value: appliedValue,
    label: appliedLabel,
    id: allocId(state, 'mod'),
  };

  if (mod.continuousEffectKey) {
    const existingIdx = monster.atkModifiers.findIndex(
      (existing) => existing.continuousEffectKey === mod.continuousEffectKey
    );
    if (existingIdx !== -1) {
      monster.atkModifiers[existingIdx] = created;
    } else {
      monster.atkModifiers.push(created);
    }
  } else {
    monster.atkModifiers.push(created);
  }

  if (options?.emitVisual !== false && mod.scope === 'normal') {
    const next = getCurrentAtk(monster, state);
    emitVisual(state, {
      eventType: 'atk-changed',
      cardId: mod.sourceCardId,
      target: { player: targetPlayer, zone: 'monster', col: monster.column, instanceId: monster.instanceId },
      value: next - prev,
      result: appliedLabel,
    });
  }
  return created;
}

// ============================================================================
// SETUP & TURN LIFECYCLE
// ============================================================================

export function createMatch(params: {
  playerDeck: number[];
  aiDeck: number[];
  playerDeckName: string;
  aiDeckName: string;
  playerName?: string;
  aiName?: string;
  seed?: number;
  forceFirstPlayer?: PlayerId;
  experimentOverrides?: ExperimentOverrides;
}): GameState {
  const seed = params.seed ?? Math.floor(Date.now() % 2147483647);
  const cleanOverrides = sanitizeOverrides(params.experimentOverrides);
  const state: GameState = {
    seed,
    rngState: seed || 1,
    nextId: 1,
    turnNumber: 0,
    firstPlayer: 'player',
    activePlayer: 'player',
    phase: 'draw',
    combatColumn: 0,
    combatAwaitingDecision: false,
    players: {
      player: makeEmptyPlayer('player', params.playerName ?? 'Você', params.playerDeckName),
      ai: makeEmptyPlayer('ai', params.aiName ?? 'Guardião Local', params.aiDeckName),
    },
    pending: null,
    promptQueue: [],
    combatResumeAfterPending: false,
    endPhaseAfterPending: false,
    outcome: null,
    outcomeReason: null,
    forfeitedBy: null,
    monstersDestroyed: { player: 0, ai: 0 },
    damageDealt: { player: 0, ai: 0 },
    spellsPlayed: { player: 0, ai: 0 },
    responsesPlayed: { player: 0, ai: 0 },
    log: [],
    visualEvents: [],
    eventBudget: MAX_EVENT_BUDGET,
    ...(cleanOverrides ? { experimentOverrides: cleanOverrides } : {}),
  };

  for (const cardId of params.playerDeck) {
    state.players.player.deck.push({
      instanceId: allocId(state, 'p'),
      cardId,
      ownerId: 'player',
      controllerId: 'player',
    });
  }
  for (const cardId of params.aiDeck) {
    state.players.ai.deck.push({
      instanceId: allocId(state, 'a'),
      cardId,
      ownerId: 'ai',
      controllerId: 'ai',
    });
  }

  shuffleInPlace(state, state.players.player.deck);
  shuffleInPlace(state, state.players.ai.deck);

  // Coin flip (GDD §2.1)
  state.firstPlayer = params.forceFirstPlayer ?? (nextRandom(state) < 0.5 ? 'player' : 'ai');
  state.activePlayer = state.firstPlayer;

  // Initial 7 cards (no mulligan)
  for (let i = 0; i < INITIAL_HAND_SIZE; i++) {
    const pc = state.players.player.deck.shift();
    if (pc) state.players.player.hand.push(pc);
    const ac = state.players.ai.deck.shift();
    if (ac) state.players.ai.hand.push(ac);
  }

  addLog(
    state,
    `Sorteio: ${state.players[state.firstPlayer].name} começa a partida. ${state.players[getOpponent(state.firstPlayer)].name} terá até 2 Invocações Normais em seu primeiro turno.`,
    'system'
  );

  // Start Turn 1 (includes personal Turn 1 draw per GDD §3.1!)
  beginTurn(state, state.firstPlayer);
  return state;
}

function makeEmptyPlayer(id: PlayerId, name: string, deckName: string): PlayerState {
  return {
    id,
    name,
    deckName,
    pv: MAX_PV,
    deck: [],
    hand: [],
    discard: [],
    monsters: [null, null, null, null],
    spells: [null, null, null, null],
    personalTurns: 0,
    normalSummonsUsed: 0,
    maxNormalSummons: 1,
    bonusActionUsed: false,
    movedAnyMonsterThisTurn: false,
    rockOfferingCharges: 0,
    usedVidralidaTransformInMatch: false,
    usedChamadoDaFormaThisTurn: false,
    usedAssobioReuniaoThisTurn: false,
    usedTexugoRecoveryThisTurn: false,
    usedMestreDosLacosThisTurn: false,
    seivaFirstAttackBuffUsedThisTurn: false,
    seivaBoostedColumnsThisTurn: [],
    companhiaLeftColsThisTurn: [],
  };
}

function sendToOwnerDiscard(state: GameState, card: CardInstance): void {
  const owner = state.players[card.ownerId];
  owner.discard.push({
    instanceId: card.instanceId,
    cardId: card.cardId,
    ownerId: card.ownerId,
    controllerId: card.ownerId,
  });
}

function changePv(
  state: GameState,
  targetPlayer: PlayerId,
  delta: number,
  sourceCardId: number,
  reason: string
): number {
  if (delta === 0) return 0;
  const ps = state.players[targetPlayer];
  const prev = ps.pv;
  let next = prev + delta;
  if (delta > 0) {
    next = Math.min(MAX_PV, next);
  }
  ps.pv = next;
  const actual = next - prev;
  if (actual < 0) {
    state.damageDealt[getOpponent(targetPlayer)] += Math.abs(actual);
    addLog(state, `${ps.name} perdeu ${Math.abs(actual)} PV (${reason}). [PV: ${ps.pv}]`, 'damage', sourceCardId);
  } else if (actual > 0) {
    addLog(state, `${ps.name} restaurou ${actual} PV (${reason}). [PV: ${ps.pv}]`, 'heal', sourceCardId);
  }
  emitVisual(state, {
    eventType: 'pv-changed',
    cardId: sourceCardId,
    target: { player: targetPlayer, zone: 'board' },
    value: actual,
    result: reason,
  });
  return actual;
}

/** Atomic batch defeat check (GDD §10) */
export function checkMatchEnd(state: GameState): boolean {
  if (state.outcome) return true;
  const pPv = state.players.player.pv;
  const aPv = state.players.ai.pv;
  if (pPv <= 0 && aPv <= 0) {
    state.outcome = 'draw';
    state.outcomeReason = 'Ambos os jogadores chegaram a 0 PV ou menos no mesmo lote de resolução.';
    state.phase = 'finished';
    state.pending = null;
    state.promptQueue = [];
    addLog(state, `EMPATE! ${state.outcomeReason}`, 'system');
    return true;
  }
  if (pPv <= 0) {
    state.outcome = 'ai_win';
    state.outcomeReason = `${state.players.player.name} chegou a ${pPv} PV.`;
    state.phase = 'finished';
    state.pending = null;
    state.promptQueue = [];
    addLog(state, `DERROTA! ${state.outcomeReason}`, 'system');
    return true;
  }
  if (aPv <= 0) {
    state.outcome = 'player_win';
    state.outcomeReason = `${state.players.ai.name} chegou a ${aPv} PV.`;
    state.phase = 'finished';
    state.pending = null;
    state.promptQueue = [];
    addLog(state, `VITÓRIA! ${state.outcomeReason}`, 'system');
    return true;
  }
  return false;
}

function drawCard(state: GameState, player: PlayerId, reason = 'Compra'): boolean {
  if (state.outcome) return false;
  const ps = state.players[player];
  if (ps.deck.length === 0) {
    state.outcome = player === 'player' ? 'ai_win' : 'player_win';
    state.outcomeReason = `${ps.name} tentou comprar com o deck vazio (${reason}).`;
    state.phase = 'finished';
    state.pending = null;
    state.promptQueue = [];
    addLog(state, `${state.outcomeReason}`, 'system');
    return false;
  }
  const card = ps.deck.shift()!;
  card.controllerId = player;
  ps.hand.push(card);
  emitVisual(state, {
    eventType: 'card-drawn',
    cardId: card.cardId,
    source: { player, zone: 'deck' },
    target: { player, zone: 'hand', instanceId: card.instanceId },
    result: reason,
  });
  if (player === 'player') {
    addLog(state, `${ps.name} comprou ${getCard(card.cardId).name} (${reason}).`, 'neutral', card.cardId);
  } else {
    addLog(state, `${ps.name} comprou uma carta (${reason}).`, 'neutral');
  }
  return true;
}

function beginTurn(state: GameState, player: PlayerId): void {
  state.turnNumber += 1;
  state.activePlayer = player;
  state.phase = 'draw';
  state.combatColumn = 0;
  state.combatAwaitingDecision = false;
  state.combatResumeAfterPending = false;
  state.endPhaseAfterPending = false;

  const ps = state.players[player];
  const opp = state.players[getOpponent(player)];

  ps.personalTurns += 1;
  ps.normalSummonsUsed = 0;
  // Universal 2nd player compensation: up to 2 Normal Summons on first personal turn (GDD §4.1)
  ps.maxNormalSummons = ps.personalTurns === 1 && player !== state.firstPlayer ? 2 : 1;
  ps.bonusActionUsed = false;
  ps.movedAnyMonsterThisTurn = false;
  ps.rockOfferingCharges = 0;
  ps.usedChamadoDaFormaThisTurn = false;
  ps.usedAssobioReuniaoThisTurn = false;
  ps.usedTexugoRecoveryThisTurn = false;
  ps.usedMestreDosLacosThisTurn = false;
  ps.seivaFirstAttackBuffUsedThisTurn = false;
  ps.seivaBoostedColumnsThisTurn = [];
  ps.companhiaLeftColsThisTurn = [];

  // Reset active player's once-per-turn & attack flags; expire Move protections granted by active player
  for (const col of COLUMNS) {
    const m = ps.monsters[col];
    if (m) {
      m.hasAttackedThisTurn = false;
      m.usedOncePerTurn = false;
      if (m.moveProtectedUntilNextActionOf === player) {
        m.moveProtectedUntilNextActionOf = null;
      }
    }
    const sp = ps.spells[col];
    if (sp) {
      sp.usedOncePerTurn = false;
    }
    // Mark all opponent monsters present at START of this turn (for full opponent turn prep, GDD §5.1)
    const om = opp.monsters[col];
    if (om) {
      if (!om.isReady) {
        om.sawOpponentTurnStart = true;
      }
      if (om.moveProtectedUntilNextActionOf === player) {
        om.moveProtectedUntilNextActionOf = null;
      }
    }
  }

  addLog(
    state,
    `--- Turno ${state.turnNumber}: ${ps.name}${ps.maxNormalSummons === 2 ? ' (2 Invocações Normais disponíveis)' : ''} ---`,
    'system'
  );

  // Step 1: Mandatory draw on start of EVERY personal turn (GDD §3.1)
  if (!drawCard(state, player, 'início de turno')) return;

  // Step 2: Maintenance
  state.phase = 'maintenance';
  recalculateContinuousModifiers(state);

  // Step 3: Enter Action Phase & resolve "início da Fase de Ação" effects (GDD §3.3, Magias > Monstros, Col 1 -> 4)
  state.phase = 'action';
  for (const col of COLUMNS) {
    const sp = ps.spells[col];
    if (!sp) continue;
    // #102 Muda da Árvore-Mãe: +1 growth counter (max 3); at 3 counters restore 1 PV
    if (sp.cardId === 102) {
      addGrowthCounter(state, player, col, 1, 102, 'início da Fase de Ação');
      if (getCounterCount(sp, 'growth') >= 3) {
        changePv(state, player, 1, 102, 'Muda da Árvore-Mãe (estágio 3)');
      }
    }
    // #103 Bosque de Raízes Cruzadas: +1 growth counter if allied Seiva monster in same or adjacent col
    if (sp.cardId === 103) {
      const hasSeivaNear = COLUMNS.some((c) => {
        if (c !== col && !isAdjacent(c, col)) return false;
        const am = ps.monsters[c];
        return Boolean(am && getCard(am.cardId).archetype === 'seiva');
      });
      if (hasSeivaNear) {
        addGrowthCounter(state, player, col, 1, 103, 'início da Fase de Ação');
      }
    }
    // #125 Fonte de Seiva: restore 1 PV if controlling >= 2 allied monsters
    if (sp.cardId === 125 && countAlliedMonsters(state, player) >= 2) {
      changePv(state, player, 1, 125, 'Fonte de Seiva');
    }
    // #88 Pátio dos Companheiros: if 2+ allied Companhia monsters, pick 1 for +1 next combat ATK
    if (sp.cardId === 88) {
      const compAllies = COLUMNS.map((c) => ({ col: c, m: ps.monsters[c] })).filter(
        (x): x is { col: ColumnIndex; m: FieldMonster } =>
          Boolean(x.m && getCard(x.m.cardId).archetype === 'companhia')
      );
      if (compAllies.length >= 2) {
        enqueueChoice(state, {
          kind: 'choice',
          promptId: allocId(state, 'ch'),
          player,
          sourceCardId: 88,
          title: 'Pátio dos Companheiros',
          subtitle: 'Escolha uma Invocação Companhia do Elo para receber +1 ATK no próximo combate dela.',
          optional: false,
          effectKey: 'patio_buff',
          options: compAllies.map(({ col: ac, m: am }) => ({
            id: am.instanceId,
            label: `${getCard(am.cardId).name} (${colLabel(ac)})`,
            cardId: am.cardId,
            instanceId: am.instanceId,
            col: ac,
          })),
        });
      }
    }
    // #119 Estábulo de Pedra: if empty monster zone here, adjacent allied monster, and hand monster baseAtk <= 3
    if (
      sp.cardId === 119 &&
      ps.monsters[col] === null &&
      !isColumnLockedForSummon(state, player, col) &&
      COLUMNS.some((c) => isAdjacent(c, col) && ps.monsters[c] !== null)
    ) {
      const candidates = ps.hand.filter((inst) => {
        const d = getCard(inst.cardId);
        return d.category === 'monster' && getEffectiveBaseAtk(state, inst.cardId) <= 3;
      });
      if (candidates.length > 0) {
        enqueueChoice(state, {
          kind: 'choice',
          promptId: allocId(state, 'ch'),
          player,
          sourceCardId: 119,
          title: `Estábulo de Pedra (${colLabel(col)})`,
          subtitle: `Você pode invocar especialmente da mão um monstro com ATK base 3 ou menos na ${colLabel(col)}.`,
          optional: true,
          effectKey: 'estabulo_summon',
          options: candidates.map((inst) => ({
            id: inst.instanceId,
            label: `${getCard(inst.cardId).name} (ATK ${getEffectiveBaseAtk(state, inst.cardId)})`,
            cardId: inst.cardId,
            instanceId: inst.instanceId,
            col,
          })),
          context: { targetCol: col },
        });
      }
    }
  }

  for (const col of COLUMNS) {
    const m = ps.monsters[col];
    if (!m) continue;
    // #03 Martelo de Escória: mandatory +2 ATK until end of turn
    if (m.cardId === 3) {
      if (
        applyAtkModifier(
          state,
          player,
          m,
          {
            sourceInstanceId: m.instanceId,
            sourceCardId: 3,
            sourceOwnerId: player,
            value: 2,
            scope: 'normal',
            duration: 'end_of_turn',
            label: 'Martelo de Escória (+2)',
          },
          player
        )
      ) {
        addLog(state, `Martelo de Escória (${colLabel(col)}) recebeu +2 ATK até o fim do turno.`, 'neutral', 3);
      }
    }
    // #16 Piromante da Fenda: if opponent has 3+ cards in hand, opponent loses 1 PV
    if (m.cardId === 16 && opp.hand.length >= 3) {
      changePv(state, opp.id, -1, 16, 'Piromante da Fenda');
    }
    // #129 Arqueiro das Brasas Mortas: if opponent has <= 3 cards in hand, +1 ATK until end of turn
    if (m.cardId === 129 && opp.hand.length <= 3) {
      if (
        applyAtkModifier(
          state,
          player,
          m,
          {
            sourceInstanceId: m.instanceId,
            sourceCardId: 129,
            sourceOwnerId: player,
            value: 1,
            scope: 'normal',
            duration: 'end_of_turn',
            label: 'Arqueiro das Brasas Mortas (+1)',
          },
          player
        )
      ) {
        addLog(
          state,
          `Arqueiro das Brasas Mortas (${colLabel(col)}) recebeu +1 ATK até o fim do turno (oponente com ${opp.hand.length} cartas).`,
          'neutral',
          129
        );
      }
    }
    // Start-of-Action-Phase transformations (#64, #67, #92, #133)
    if (m.cardId === 64 || m.cardId === 67 || m.cardId === 92 || m.cardId === 133) {
      if (isTransformConditionMet(state, player, m)) {
        queueTransformChoice(state, player, m, col, 'início da Fase de Ação');
      }
    }
  }

  recalculateContinuousModifiers(state);
  if (!checkMatchEnd(state)) {
    pumpPromptQueue(state);
  }
}

function finishTurn(state: GameState): void {
  if (state.outcome) return;
  const active = state.activePlayer;
  const ps = state.players[active];
  const opp = state.players[getOpponent(active)];

  state.phase = 'end';

  // #14 Arauto da Cinza downside: at start of controller's End Phase, destroy 1 Permanent controlled by controller, if any
  const hasArauto = ps.monsters.some((m) => m && m.cardId === 14);
  if (hasArauto && controllerHasAnyPermanent(state, active) && !state.endPhaseAfterPending) {
    const perms = getAllPermanentTargets(state, active);
    if (perms.length === 1) {
      destroyPermanent(state, active, perms[0].zone, perms[0].col, perms[0].instanceId, 'Arauto da Cinza (contrapartida)');
      recalculateContinuousModifiers(state);
    } else if (perms.length > 1) {
      state.endPhaseAfterPending = true;
      enqueueChoice(state, {
        kind: 'choice',
        promptId: allocId(state, 'ch'),
        player: active,
        sourceCardId: 14,
        title: 'Arauto da Cinza — Contrapartida',
        subtitle: 'Escolha uma Magia Permanente ou equipamento aliado para destruir na Fase Final.',
        optional: false,
        effectKey: 'arauto_destroy_perm',
        options: perms.map((pm) => ({
          id: `${pm.zone}:${pm.col}:${pm.instanceId}`,
          label: `${getCard(pm.cardId).name} (${colLabel(pm.col)})`,
          description: pm.zone === 'equipment' ? 'Equipamento anexado' : 'Zona de Magia',
          cardId: pm.cardId,
          instanceId: pm.instanceId,
          player: active,
          col: pm.col,
          zone: pm.zone,
        })),
      });
      pumpPromptQueue(state);
      return;
    }
  }

  state.endPhaseAfterPending = false;

  // #78 Mestre dos Laços downside: at start of controller's End Phase, lose 2 PV if alone
  if (ps.monsters.some((m) => m && m.cardId === 78) && countAlliedMonsters(state, active) === 1) {
    changePv(state, active, -2, 78, 'Mestre dos Laços (sozinho na Fase Final)');
  }

  // Expire "até o fim do turno" effects & combat mods & suspensions on BOTH sides (GDD §3.1)
  for (const p of ['player', 'ai'] as PlayerId[]) {
    const side = state.players[p];
    side.seivaBoostedColumnsThisTurn = [];
    side.seivaFirstAttackBuffUsedThisTurn = false;
    side.companhiaLeftColsThisTurn = [];
    side.usedChamadoDaFormaThisTurn = false;
    side.usedAssobioReuniaoThisTurn = false;
    side.usedTexugoRecoveryThisTurn = false;
    side.usedMestreDosLacosThisTurn = false;
    for (const col of COLUMNS) {
      const m = side.monsters[col];
      if (!m) continue;
      // Expire strictly `end_of_turn` modifiers; `next_combat` survives turn transitions until consumed in combat.
      m.atkModifiers = m.atkModifiers.filter((mod) => mod.duration !== 'end_of_turn');
      m.suspendedSourceIds = [];
      m.suppressedThisResolution = [];
      m.suspendPositiveNextCombat = false;
      m.cannotVoluntaryMoveThisTurn = false;
      m.healOnLeaveFieldThisTurn = false;
    }
    for (const col of COLUMNS) {
      const sp = side.spells[col];
      if (sp) sp.usedOncePerTurn = false;
    }
  }

  // Opponent monsters that saw the start of this full turn are now READY (GDD §5.1)
  for (const col of COLUMNS) {
    const om = opp.monsters[col];
    if (om && !om.isReady && om.sawOpponentTurnStart) {
      om.isReady = true;
    }
  }

  recalculateContinuousModifiers(state);
  if (checkMatchEnd(state)) return;

  beginTurn(state, getOpponent(active));
}

// ============================================================================
// DESTRUCTION, SACRIFICE, PIRA DE CINZAS BATCHING
// ============================================================================

function destroyPermanent(
  state: GameState,
  controller: PlayerId,
  zone: 'spell' | 'equipment',
  col: ColumnIndex,
  instanceId: string,
  reason: string
): boolean {
  const ps = state.players[controller];
  if (zone === 'spell') {
    const sp = ps.spells[col];
    if (!sp || sp.instanceId !== instanceId) return false;
    ps.spells[col] = null;
    sendToOwnerDiscard(state, sp);
    emitVisual(state, {
      eventType: 'permanent-destroyed',
      cardId: sp.cardId,
      target: { player: controller, zone: 'spell', col, instanceId: sp.instanceId },
      result: reason,
    });
    addLog(state, `${getCard(sp.cardId).name} (${colLabel(col)}) foi destruída (${reason}).`, 'spell', sp.cardId);
    return true;
  } else {
    const m = ps.monsters[col];
    if (!m) return false;
    const idx = m.attachedEquipment.findIndex((e) => e.instanceId === instanceId);
    if (idx === -1) return false;
    const [eq] = m.attachedEquipment.splice(idx, 1);
    if (eq.occupiesSpellZone && ps.spells[col]?.instanceId === eq.instanceId) {
      ps.spells[col] = null;
    }
    removeModifiersBySource(m, eq.instanceId);
    sendToOwnerDiscard(state, eq);
    emitVisual(state, {
      eventType: 'permanent-destroyed',
      cardId: eq.cardId,
      target: { player: controller, zone: 'monster', col, instanceId: eq.instanceId },
      result: reason,
    });
    addLog(state, `Equipamento ${getCard(eq.cardId).name} (${colLabel(col)}) foi destruído (${reason}).`, 'spell', eq.cardId);
    return true;
  }
}

/** Handles #22 Pira de Cinzas batch destruction counters (GDD §11.2 #22 & §12.5). */
function notifyMonsterDestructionsBatch(state: GameState, count: number): void {
  if (count <= 0) return;
  const order: PlayerId[] = [state.activePlayer, getOpponent(state.activePlayer)];
  for (const p of order) {
    const ps = state.players[p];
    for (const col of COLUMNS) {
      const sp = ps.spells[col];
      if (!sp || sp.cardId !== 22) continue;
      const ashLimit = getCounterLimit(sp.cardId, 'ash') ?? 2;
      const res = addCounter(sp, 'ash', count);
      const currentAsh = res.next;
      emitVisual(state, {
        eventType: 'counter-added',
        cardId: 22,
        target: { player: p, zone: 'spell', col, instanceId: sp.instanceId },
        value: currentAsh,
        result: `Cinzas: ${currentAsh}/${ashLimit}`,
      });
      addLog(
        state,
        `Pira de Cinzas (${ps.name}, ${colLabel(col)}) recebeu +${count} marcador${count > 1 ? 'es' : ''} de Cinza (${currentAsh}/${ashLimit}).`,
        'spell',
        22
      );
      if (currentAsh >= ashLimit) {
        ps.spells[col] = null;
        sendToOwnerDiscard(state, sp);
        emitVisual(state, {
          eventType: 'permanent-destroyed',
          cardId: 22,
          target: { player: p, zone: 'spell', col, instanceId: sp.instanceId },
          result: `Pira consumida (${ashLimit}/${ashLimit})`,
        });
        changePv(state, getOpponent(p), -2, 22, 'Pira de Cinzas');
      }
    }
  }
}

// ============================================================================
// GROWTH COUNTERS, TRANSFORMATION & LEAVE-FIELD (Expansão 126)
// ============================================================================

export type LeaveFieldReason =
  | 'destroyed_combat'
  | 'destroyed_effect'
  | 'sacrificed'
  | 'returned';

/** Adds growth counters strictly to Permanent spells declaring a `growth` counterRule (never #22 Pira de Cinzas). */
export function addGrowthCounter(
  state: GameState,
  player: PlayerId,
  spellCol: ColumnIndex,
  amount: number,
  sourceCardId: number,
  reason: string
): number {
  if (amount <= 0) return 0;
  const ps = state.players[player];
  const sp = ps.spells[spellCol];
  if (!sp) return 0;
  const def = getCard(sp.cardId);
  if (!cardAcceptsCounter(def, 'growth')) return 0;

  const limit = getCounterLimit(def, 'growth');
  const res = addCounter(sp, 'growth', amount, { requireRule: true });
  const prev = res.previous;
  const next = res.next;
  const actual = res.added;
  if (actual <= 0) return 0;

  const ratioLabel = limit !== undefined ? `${next}/${limit}` : `${next}`;
  emitVisual(state, {
    eventType: 'counter-added',
    cardId: sp.cardId,
    target: { player, zone: 'spell', col: spellCol, instanceId: sp.instanceId },
    value: next,
    result: `Cresc.: ${ratioLabel}`,
  });
  addLog(
    state,
    `${def.name} (${ps.name}, ${colLabel(spellCol)}) ganhou +${actual} marcador de Crescimento (${ratioLabel}, ${reason}).`,
    'spell',
    sourceCardId
  );

  // #94 Guardiã do Pólen: once per turn when an allied Tree gains a growth counter, +1 next combat ATK
  for (const col of COLUMNS) {
    const m = ps.monsters[col];
    if (m && m.cardId === 94 && !m.usedOncePerTurn) {
      m.usedOncePerTurn = true;
      applyAtkModifier(
        state,
        player,
        m,
        {
          sourceInstanceId: m.instanceId,
          sourceCardId: 94,
          sourceOwnerId: player,
          value: 1,
          scope: 'combat',
          duration: 'next_combat',
          label: 'Guardiã do Pólen (+1)',
        },
        player
      );
      addLog(
        state,
        `Guardiã do Pólen (${colLabel(col)}) recebeu +1 ATK em seu próximo combate.`,
        'neutral',
        94
      );
    }
  }

  // #93 Fada de Broto Lunar: triggers when an allied Tree reaches 2 growth counters
  if (prev < 2 && next >= 2) {
    for (const col of COLUMNS) {
      const m = ps.monsters[col];
      if (m && m.cardId === 93) {
        queueTransformChoice(state, player, m, col, `${def.name} alcançou 2 marcadores`);
      }
    }
  }

  recalculateContinuousModifiers(state);
  return actual;
}

export function findTransformCandidates(
  state: GameState,
  player: PlayerId,
  targetCardId: number
): Array<{ zone: 'hand' | 'deck'; instance: CardInstance }> {
  const ps = state.players[player];
  const results: Array<{ zone: 'hand' | 'deck'; instance: CardInstance }> = [];
  const handMatch = ps.hand.find((c) => c.cardId === targetCardId);
  if (handMatch) results.push({ zone: 'hand', instance: handMatch });
  const deckMatch = ps.deck.find((c) => c.cardId === targetCardId);
  if (deckMatch) results.push({ zone: 'deck', instance: deckMatch });
  return results;
}

export function isTransformConditionMet(
  state: GameState,
  player: PlayerId,
  monster: FieldMonster
): boolean {
  const ps = state.players[player];
  switch (monster.cardId) {
    case 64:
      return monster.isReady;
    case 65:
      return !ps.usedVidralidaTransformInMatch && Boolean(monster.transformConditionFulfilled);
    case 66:
      return Boolean(monster.transformConditionFulfilled);
    case 67:
      return monster.isReady && countAlliedMonsters(state, player) >= 3;
    case 92:
      return monster.isReady && hasAlliedTreeWithCounters(state, player, 1);
    case 93:
      return hasAlliedTreeWithCounters(state, player, 2);
    case 133:
      return (
        monster.isReady &&
        COLUMNS.some((c) => {
          if (!isAdjacent(c, monster.column)) return false;
          const ally = ps.monsters[c];
          return Boolean(ally && getCard(ally.cardId).archetype === 'miriades');
        })
      );
    default:
      return false;
  }
}

function queueTransformChoice(
  state: GameState,
  player: PlayerId,
  monster: FieldMonster,
  col: ColumnIndex,
  reason: string,
  extra?: { markVidralidaUsed?: boolean }
): boolean {
  const srcDef = getCard(monster.cardId);
  const targetId = srcDef.transformTargetCardId;
  if (!targetId) return false;
  const candidates = findTransformCandidates(state, player, targetId);
  if (candidates.length === 0) return false;
  const targetDef = getCard(targetId);
  enqueueChoice(state, {
    kind: 'choice',
    promptId: allocId(state, 'ch'),
    player,
    sourceCardId: srcDef.id,
    title: `Transformar ${srcDef.name}`,
    subtitle: `Você pode transformar em ${targetDef.name} (ATK ${getEffectiveBaseAtk(state, targetDef.id)}) na ${colLabel(col)} (${reason}).`,
    optional: true,
    effectKey: 'transform_choice',
    options: candidates.map((cand) => ({
      id: `${cand.zone}:${cand.instance.instanceId}`,
      label: `${targetDef.name} (${cand.zone === 'hand' ? 'da mão' : 'do deck'})`,
      description: cand.zone === 'deck' ? 'Será revelada e o deck embaralhado' : 'Sai da sua mão',
      cardId: targetDef.id,
      instanceId: cand.instance.instanceId,
      zone: cand.zone,
      col,
    })),
    context: {
      sourceInstanceId: monster.instanceId,
      reason,
      markVidralidaUsed: Boolean(extra?.markVidralidaUsed),
    },
  });
  return true;
}

/**
 * Explicit Transformation operation (Expansão 126).
 * - NOT a Move; does NOT consume Normal Summon or voluntary bonus action.
 * - Replaces in the exact same column; previous card goes to owner's discard WITHOUT triggering leave-field/death/sacrifice.
 * - Inherits sawOpponentTurnStart, isReady, hasAttackedThisTurn, attached equipment, and valid modifiers/states.
 * - Counts as a special entrance (opens hero_summon_initiated window for Heroes unless inside active combat stack).
 */
export function transformMonster(
  state: GameState,
  player: PlayerId,
  col: ColumnIndex,
  opts: {
    sourceZone?: 'hand' | 'deck';
    sourceInstanceId?: string;
    reason: string;
    combatAtkPenalty?: number;
    inCombatResponse?: boolean;
    markVidralidaUsed?: boolean;
  }
): FieldMonster | null {
  const ps = state.players[player];
  const prev = ps.monsters[col];
  if (!prev) return null;
  const prevDef = getCard(prev.cardId);
  const targetId = prevDef.transformTargetCardId;
  if (!targetId) return null;

  let chosenZone: 'hand' | 'deck' | null = null;
  let newInst: CardInstance | null = null;

  if (opts.sourceInstanceId) {
    const hIdx = ps.hand.findIndex((c) => c.instanceId === opts.sourceInstanceId && c.cardId === targetId);
    if (hIdx !== -1) {
      [newInst] = ps.hand.splice(hIdx, 1);
      chosenZone = 'hand';
    } else {
      const dIdx = ps.deck.findIndex((c) => c.instanceId === opts.sourceInstanceId && c.cardId === targetId);
      if (dIdx !== -1) {
        [newInst] = ps.deck.splice(dIdx, 1);
        chosenZone = 'deck';
      }
    }
  }

  if (!newInst) {
    const zoneOrder: Array<'hand' | 'deck'> =
      opts.sourceZone === 'deck' ? ['deck', 'hand'] : ['hand', 'deck'];
    for (const z of zoneOrder) {
      const pile = z === 'hand' ? ps.hand : ps.deck;
      const idx = pile.findIndex((c) => c.cardId === targetId);
      if (idx !== -1) {
        [newInst] = pile.splice(idx, 1);
        chosenZone = z;
        break;
      }
    }
  }

  if (!newInst || !chosenZone) return null;
  if (chosenZone === 'deck') {
    shuffleInPlace(state, ps.deck);
    emitVisual(state, {
      eventType: 'deck-shuffled',
      cardId: newInst.cardId,
      target: { player, zone: 'deck' },
      result: 'Deck embaralhado',
    });
  }

  const newDef = getCard(newInst.cardId);

  // Previous base card goes straight to owner's discard (NOT death/sacrifice/leave-field!)
  sendToOwnerDiscard(state, {
    instanceId: prev.instanceId,
    cardId: prev.cardId,
    ownerId: prev.ownerId,
    controllerId: prev.ownerId,
  });

  // Preserve equipment (rebind host id) & valid ATK modifiers (drop self-sourced continuous mods from old form)
  const preservedEquipment = prev.attachedEquipment.map((eq) => ({
    ...eq,
    attachedToInstanceId: newInst!.instanceId,
  }));
  const preservedMods: AtkModifier[] = prev.atkModifiers
    .filter((mod) => !(mod.duration === 'while_source_exists' && mod.sourceInstanceId === prev.instanceId))
    .map((mod) => ({ ...mod }));

  if (opts.combatAtkPenalty && opts.combatAtkPenalty !== 0) {
    preservedMods.push({
      id: allocId(state, 'mod'),
      sourceInstanceId: `resp-77-${newInst.instanceId}`,
      sourceCardId: 77,
      sourceOwnerId: player,
      value: opts.combatAtkPenalty,
      scope: 'combat',
      duration: 'end_of_turn',
      currentCombatOnly: true,
      label: `Metamorfose Repentina (${opts.combatAtkPenalty})`,
    });
  }

  const prevCounters = getCounterGroups(prev);
  const nextFm: FieldMonster = {
    instanceId: newInst.instanceId,
    cardId: newInst.cardId,
    ownerId: newInst.ownerId,
    controllerId: player,
    ...(prevCounters.length > 0 ? { counters: prevCounters } : {}),
    summonerId: player,
    column: col,
    sawOpponentTurnStart: prev.sawOpponentTurnStart,
    isReady: prev.isReady,
    hasAttackedThisTurn: prev.hasAttackedThisTurn,
    usedOncePerTurn: false,
    atkModifiers: preservedMods,
    suspendedSourceIds: [...prev.suspendedSourceIds],
    suppressedThisResolution: [...prev.suppressedThisResolution],
    suspendPositiveNextCombat: prev.suspendPositiveNextCombat,
    attachedEquipment: preservedEquipment,
    enteredByTransform: true,
    transformedFromCardId: prev.cardId,
    cannotVoluntaryMoveThisTurn: prev.cannotVoluntaryMoveThisTurn,
    moveProtectedUntilNextActionOf: prev.moveProtectedUntilNextActionOf,
    healOnLeaveFieldThisTurn: prev.healOnLeaveFieldThisTurn,
  };

  ps.monsters[col] = nextFm;

  if (prev.cardId === 65 && opts.markVidralidaUsed) {
    ps.usedVidralidaTransformInMatch = true;
  }

  emitVisual(state, {
    eventType: 'monster-transformed',
    cardId: newDef.id,
    source: { player, zone: chosenZone, col, instanceId: prev.instanceId },
    target: { player, zone: 'monster', col, instanceId: nextFm.instanceId },
    result: `${prevDef.name} → ${newDef.name} (${chosenZone === 'deck' ? 'deck revelado e embaralhado' : 'mão'})`,
  });
  addLog(
    state,
    `${ps.name} transformou ${prevDef.name} em ${newDef.name} (${colLabel(col)}, ${
      chosenZone === 'deck' ? 'revelada do deck e embaralhou' : 'da mão'
    } — ${opts.reason}).`,
    'summon',
    newDef.id
  );

  // #111 Poço de Ecos: once per turn when an allied monster transforms in its column, scry top 1
  const wellSpell = ps.spells[col];
  if (wellSpell && wellSpell.cardId === 111 && !wellSpell.usedOncePerTurn && ps.deck.length >= 1) {
    wellSpell.usedOncePerTurn = true;
    queueScryTopOne(state, player, 111, 'Poço de Ecos');
  }

  // Counts as special entrance; Hero opens response window (#57 Passo de Fuligem) unless inside active combat stack
  if (newDef.isHero && !opts.inCombatResponse) {
    const evt: PendingEvent = {
      eventId: allocId(state, 'evt'),
      type: 'hero_summon_initiated',
      initiatorId: player,
      summonedInstanceId: nextFm.instanceId,
      summonedCardId: newDef.id,
      summonedCol: col,
      summonedPlayer: player,
      afterSummonContinuation: true,
    };
    openResponseWindowOrResolve(state, evt, newDef.id);
  } else {
    resolveMonsterEntrance(state, player, nextFm, col, { inCombatResponse: opts.inCombatResponse });
    recalculateContinuousModifiers(state);
    checkMatchEnd(state);
    if (!opts.inCombatResponse) {
      pumpPromptQueue(state);
    }
  }

  return nextFm;
}

function queueScryTopOne(
  state: GameState,
  player: PlayerId,
  sourceCardId: number,
  title: string
): void {
  const ps = state.players[player];
  if (ps.deck.length === 0) return;
  const top = ps.deck[0];
  const topDef = getCard(top.cardId);
  enqueueChoice(state, {
    kind: 'choice',
    promptId: allocId(state, 'ch'),
    player,
    sourceCardId,
    title: `${title} — Topo do Deck`,
    subtitle: `Carta do topo: ${topDef.name}. Manter no topo ou enviar ao fundo?`,
    optional: false,
    effectKey: 'scry_top_one',
    options: [
      { id: 'keep', label: `Manter ${topDef.name} no topo`, cardId: top.cardId },
      { id: 'bottom', label: `Colocar ${topDef.name} no fundo`, cardId: top.cardId },
    ],
  });
}

/**
 * Unified leave-field hook (Expansão 126).
 * Strictly invoked ONLY on destruction, sacrifice, or return-to-hand (#91).
 * NEVER invoked on Mover, Trocar de Posição, or Transformation.
 */
function handleMonsterLeftField(
  state: GameState,
  controller: PlayerId,
  monster: FieldMonster,
  col: ColumnIndex,
  reason: LeaveFieldReason
): void {
  const ps = state.players[controller];
  const def = getCard(monster.cardId);
  const isDestroyOrSacrifice =
    reason === 'destroyed_combat' || reason === 'destroyed_effect' || reason === 'sacrificed';

  if (isDestroyOrSacrifice) {
    if (def.archetype === 'companhia') {
      if (!ps.companhiaLeftColsThisTurn) ps.companhiaLeftColsThisTurn = [];
      if (!ps.companhiaLeftColsThisTurn.includes(col)) {
        ps.companhiaLeftColsThisTurn.push(col);
      }
    }

    // #118 Sino de Retorno
    if (monster.healOnLeaveFieldThisTurn) {
      changePv(state, controller, 1, 118, 'Sino de Retorno');
    }

    // #81 Coruja Mensageira: scry top 1
    if (monster.cardId === 81 && ps.deck.length >= 1) {
      queueScryTopOne(state, controller, 81, 'Coruja Mensageira');
    }

    // #86 Raposa de Sela: optional Move adjacent allied Companhia monster into vacated col
    if (monster.cardId === 86 && ps.monsters[col] === null && canControllerMoveAllies(state, controller)) {
      const adjComp = COLUMNS.map((c) => ({ col: c, m: ps.monsters[c] })).filter(
        (x): x is { col: ColumnIndex; m: FieldMonster } =>
          isAdjacent(x.col, col) && Boolean(x.m && getCard(x.m.cardId).archetype === 'companhia')
      );
      if (adjComp.length > 0) {
        enqueueChoice(state, {
          kind: 'choice',
          promptId: allocId(state, 'ch'),
          player: controller,
          sourceCardId: 86,
          title: 'Raposa de Sela — Reorganizar',
          subtitle: `Você pode mover um companheiro adjacente para a ${colLabel(col)} (não consome ação bônus).`,
          optional: true,
          effectKey: 'raposa_sela_move',
          options: adjComp.map(({ col: ac, m: am }) => ({
            id: `${ac}:${am.instanceId}`,
            label: `${getCard(am.cardId).name} (${colLabel(ac)} → ${colLabel(col)})`,
            cardId: am.cardId,
            instanceId: am.instanceId,
            col: ac,
          })),
          context: { destCol: col },
        });
      }
    }

    // #101 Guardião das Sementes: +1 growth counter on an allied Tree below max
    if (monster.cardId === 101) {
      const trees = COLUMNS.map((c) => ({ col: c, sp: ps.spells[c] })).filter(
        (x): x is { col: ColumnIndex; sp: FieldSpell } =>
          Boolean(x.sp && isTreeSpell(x.sp.cardId) && canAddCounter(x.sp, 'growth', 1, { requireRule: true }))
      );
      if (trees.length === 1) {
        addGrowthCounter(state, controller, trees[0].col, 1, 101, 'Guardião das Sementes');
      } else if (trees.length > 1) {
        enqueueChoice(state, {
          kind: 'choice',
          promptId: allocId(state, 'ch'),
          player: controller,
          sourceCardId: 101,
          title: 'Guardião das Sementes',
          subtitle: 'Escolha uma Árvore Permanente aliada para receber +1 marcador de Crescimento.',
          optional: false,
          effectKey: 'tree_growth_pick',
          options: trees.map(({ col: tc, sp }) => {
            const cur = getCounterCount(sp, 'growth');
            const lim = getCounterLimit(sp.cardId, 'growth');
            return {
              id: `${tc}:${sp.instanceId}`,
              label: `${getCard(sp.cardId).name} (${colLabel(tc)}, ${lim !== undefined ? `${cur}/${lim}` : cur})`,
              cardId: sp.cardId,
              col: tc,
            };
          }),
          context: { sourceCardId: 101, reason: 'Guardião das Sementes' },
        });
      }
    }

    // #114 Texugo de Alforje: once per turn recover an instant_spell (non-response) from discard
    if (monster.cardId === 114 && !ps.usedTexugoRecoveryThisTurn) {
      const instants = ps.discard.filter((c) => getCard(c.cardId).subType === 'instant_spell');
      if (instants.length > 0) {
        enqueueChoice(state, {
          kind: 'choice',
          promptId: allocId(state, 'ch'),
          player: controller,
          sourceCardId: 114,
          title: 'Texugo de Alforje',
          subtitle: 'Você pode devolver uma Magia Instantânea do descarte à sua mão (1× por turno).',
          optional: true,
          effectKey: 'texugo_recover',
          options: instants.map((ci) => ({
            id: ci.instanceId,
            label: getCard(ci.cardId).name,
            cardId: ci.cardId,
            instanceId: ci.instanceId,
          })),
        });
      }
    }

    // #136 Guarda da Estrada Velha: adjacent allied Companhia gets +1 next combat ATK on destroy or sacrifice
    if (monster.cardId === 136) {
      const bonus = getExperimentParam(state, 'c136_combat_bonus', 1);
      const adjComp = COLUMNS.map((c) => ({ col: c, m: ps.monsters[c] })).filter(
        (x): x is { col: ColumnIndex; m: FieldMonster } =>
          isAdjacent(x.col, col) && Boolean(x.m && getCard(x.m.cardId).archetype === 'companhia')
      );
      if (bonus > 0 && adjComp.length === 1) {
        applyAtkModifier(
          state,
          controller,
          adjComp[0].m,
          {
            sourceInstanceId: monster.instanceId,
            sourceCardId: 136,
            sourceOwnerId: controller,
            value: bonus,
            scope: 'combat',
            duration: 'next_combat',
            label: `Guarda da Estrada Velha (+${bonus})`,
          },
          controller,
          { emitVisual: false }
        );
        emitVisual(state, {
          eventType: 'atk-changed',
          cardId: 136,
          target: { player: controller, zone: 'monster', col: adjComp[0].col, instanceId: adjComp[0].m.instanceId },
          value: bonus,
          result: `Guarda da Estrada Velha (+${bonus} próximo combate)`,
        });
        addLog(
          state,
          `Guarda da Estrada Velha concedeu +${bonus} ATK no próximo combate a ${getCard(adjComp[0].m.cardId).name}.`,
          'combat',
          136
        );
      } else if (bonus > 0 && adjComp.length > 1) {
        enqueueChoice(state, {
          kind: 'choice',
          promptId: allocId(state, 'ch'),
          player: controller,
          sourceCardId: 136,
          title: 'Guarda da Estrada Velha',
          subtitle: `Escolha uma Invocação Companhia adjacente para receber +${bonus} ATK no próximo combate dela.`,
          optional: false,
          effectKey: 'combat_death_buff',
          options: adjComp.map(({ col: ac, m: am }) => ({
            id: am.instanceId,
            label: `${getCard(am.cardId).name} (${colLabel(ac)})`,
            cardId: am.cardId,
            instanceId: am.instanceId,
            col: ac,
          })),
          context: {
            sourceInstanceId: monster.instanceId,
            sourceCardId: 136,
            value: bonus,
            label: `Guarda da Estrada Velha (+${bonus})`,
          },
        });
      }
    }
  }

  if (reason === 'destroyed_combat') {
    // #65 Filhote de Vidrálida: once per match when ANOTHER allied monster is destroyed in combat
    for (const c of COLUMNS) {
      const ally = ps.monsters[c];
      if (ally && ally.cardId === 65 && ally.instanceId !== monster.instanceId) {
        ally.transformConditionFulfilled = true;
        if (!ps.usedVidralidaTransformInMatch) {
          queueTransformChoice(state, controller, ally, c, 'aliado destruído em combate', {
            markVidralidaUsed: true,
          });
        }
      }
    }

    // #83 Javali Couraçado: adjacent allied Companhia monster gets +1 next combat ATK
    if (monster.cardId === 83) {
      const adjComp = COLUMNS.map((c) => ({ col: c, m: ps.monsters[c] })).filter(
        (x): x is { col: ColumnIndex; m: FieldMonster } =>
          isAdjacent(x.col, col) && Boolean(x.m && getCard(x.m.cardId).archetype === 'companhia')
      );
      if (adjComp.length === 1) {
        applyAtkModifier(
          state,
          controller,
          adjComp[0].m,
          {
            sourceInstanceId: monster.instanceId,
            sourceCardId: 83,
            sourceOwnerId: controller,
            value: 1,
            scope: 'combat',
            duration: 'next_combat',
            label: 'Javali Couraçado (+1)',
          },
          controller
        );
        addLog(
          state,
          `Javali Couraçado concedeu +1 ATK no próximo combate a ${getCard(adjComp[0].m.cardId).name}.`,
          'combat',
          83
        );
      } else if (adjComp.length > 1) {
        enqueueChoice(state, {
          kind: 'choice',
          promptId: allocId(state, 'ch'),
          player: controller,
          sourceCardId: 83,
          title: 'Javali Couraçado',
          subtitle: 'Escolha uma Invocação Companhia adjacente para receber +1 ATK no próximo combate dela.',
          optional: false,
          effectKey: 'combat_death_buff',
          options: adjComp.map(({ col: ac, m: am }) => ({
            id: am.instanceId,
            label: `${getCard(am.cardId).name} (${colLabel(ac)})`,
            cardId: am.cardId,
            instanceId: am.instanceId,
            col: ac,
          })),
          context: { sourceInstanceId: monster.instanceId, sourceCardId: 83, label: 'Javali Couraçado (+1)' },
        });
      }
    }

    // #122 Lírio Guardião: allied monster in same or adjacent col gets +1 next combat ATK
    if (monster.cardId === 122) {
      const nearAllies = COLUMNS.map((c) => ({ col: c, m: ps.monsters[c] })).filter(
        (x): x is { col: ColumnIndex; m: FieldMonster } =>
          (x.col === col || isAdjacent(x.col, col)) && Boolean(x.m)
      );
      if (nearAllies.length === 1) {
        applyAtkModifier(
          state,
          controller,
          nearAllies[0].m,
          {
            sourceInstanceId: monster.instanceId,
            sourceCardId: 122,
            sourceOwnerId: controller,
            value: 1,
            scope: 'combat',
            duration: 'next_combat',
            label: 'Lírio Guardião (+1)',
          },
          controller
        );
        addLog(
          state,
          `Lírio Guardião concedeu +1 ATK no próximo combate a ${getCard(nearAllies[0].m.cardId).name}.`,
          'combat',
          122
        );
      } else if (nearAllies.length > 1) {
        enqueueChoice(state, {
          kind: 'choice',
          promptId: allocId(state, 'ch'),
          player: controller,
          sourceCardId: 122,
          title: 'Lírio Guardião',
          subtitle: 'Escolha uma Invocação aliada próxima para receber +1 ATK no próximo combate dela.',
          optional: false,
          effectKey: 'combat_death_buff',
          options: nearAllies.map(({ col: ac, m: am }) => ({
            id: am.instanceId,
            label: `${getCard(am.cardId).name} (${colLabel(ac)})`,
            cardId: am.cardId,
            instanceId: am.instanceId,
            col: ac,
          })),
          context: { sourceInstanceId: monster.instanceId, sourceCardId: 122, label: 'Lírio Guardião (+1)' },
        });
      }
    }
  }
}

function removeMonsterToDiscard(
  state: GameState,
  controller: PlayerId,
  col: ColumnIndex,
  mode: 'destroy' | 'sacrifice',
  reason: string,
  simultaneousGroup?: string,
  leaveReason?: LeaveFieldReason
): FieldMonster | null {
  const ps = state.players[controller];
  const m = ps.monsters[col];
  if (!m) return null;
  ps.monsters[col] = null;

  // Send attached equipment to owner discard (GDD §7.2)
  for (const eq of m.attachedEquipment) {
    if (eq.occupiesSpellZone && ps.spells[col]?.instanceId === eq.instanceId) {
      ps.spells[col] = null;
    }
    sendToOwnerDiscard(state, eq);
  }
  sendToOwnerDiscard(state, m);

  if (mode === 'destroy') {
    state.monstersDestroyed[getOpponent(controller)] += 1;
    emitVisual(state, {
      eventType: simultaneousGroup ? 'combat-tie' : 'monster-destroyed',
      cardId: m.cardId,
      target: { player: controller, zone: 'monster', col, instanceId: m.instanceId },
      result: reason,
      simultaneousGroup,
    });
    addLog(state, `${getCard(m.cardId).name} (${ps.name}, ${colLabel(col)}) foi destruído (${reason}).`, 'combat', m.cardId);
  } else {
    emitVisual(state, {
      eventType: 'monster-sacrificed',
      cardId: m.cardId,
      target: { player: controller, zone: 'monster', col, instanceId: m.instanceId },
      result: reason,
    });
    addLog(state, `${getCard(m.cardId).name} (${ps.name}, ${colLabel(col)}) foi sacrificado (${reason}).`, 'neutral', m.cardId);
  }

  const resolvedLeaveReason: LeaveFieldReason =
    leaveReason ?? (mode === 'sacrifice' ? 'sacrificed' : 'destroyed_effect');
  handleMonsterLeftField(state, controller, m, col, resolvedLeaveReason);
  return m;
}

// ============================================================================
// MOVEMENT & SWAP OPERATIONS (GDD §6)
// ============================================================================

function executeRawMove(
  state: GameState,
  targetPlayer: PlayerId,
  fromCol: ColumnIndex,
  toCol: ColumnIndex,
  moverPlayer: PlayerId,
  reason: string
): boolean {
  const ps = state.players[targetPlayer];
  const m = ps.monsters[fromCol];
  if (!m || ps.monsters[toCol] !== null) return false;

  // Track Move for Javali de Carga (#42) for the player performing the move
  state.players[moverPlayer].movedAnyMonsterThisTurn = true;
  if (moverPlayer !== targetPlayer) {
    // Also mark if targetPlayer didn't perform it? GDD §11.4 #42: "se seu controlador não realizou nenhuma operação Mover durante o turno atual"
    // Only moverPlayer performed it!
  }

  // Destroy ALL attached equipment (GDD §6.1)
  if (m.attachedEquipment.length > 0) {
    for (const eq of [...m.attachedEquipment]) {
      destroyPermanent(state, targetPlayer, 'equipment', fromCol, eq.instanceId, 'Mover');
    }
  }

  // Clear ALL ATK modifiers (positive and negative, normal and combat)
  m.atkModifiers = [];
  m.column = toCol;
  ps.monsters[fromCol] = null;
  ps.monsters[toCol] = m;

  emitVisual(state, {
    eventType: 'monster-moved',
    cardId: m.cardId,
    source: { player: targetPlayer, zone: 'monster', col: fromCol, instanceId: m.instanceId },
    target: { player: targetPlayer, zone: 'monster', col: toCol, instanceId: m.instanceId },
    result: reason,
  });
  addLog(
    state,
    `${getCard(m.cardId).name} (${ps.name}) moveu de ${colLabel(fromCol)} para ${colLabel(toCol)} (${reason}).`,
    'neutral',
    m.cardId
  );

  // #49 Terreno Instável trigger on Move into column
  triggerTerrenoInstavel(state, targetPlayer, m, toCol);
  recalculateContinuousModifiers(state);
  return true;
}

function executeSwapPosition(
  state: GameState,
  player: PlayerId,
  colA: ColumnIndex,
  colB: ColumnIndex,
  reason: string
): boolean {
  if (colA === colB) return false;
  const ps = state.players[player];
  const a = ps.monsters[colA];
  const b = ps.monsters[colB];
  if (!a || !b) return false;

  // Trocar de Posição preserves ALL equipment and modifiers (GDD §6.2)!
  a.column = colB;
  b.column = colA;
  ps.monsters[colA] = b;
  ps.monsters[colB] = a;

  emitVisual(state, {
    eventType: 'monsters-swapped',
    cardId: a.cardId,
    source: { player, zone: 'monster', col: colA, instanceId: a.instanceId },
    target: { player, zone: 'monster', col: colB, instanceId: b.instanceId },
    result: reason,
  });
  addLog(
    state,
    `${getCard(a.cardId).name} e ${getCard(b.cardId).name} trocaram de posição (${colLabel(colA)} ↔ ${colLabel(colB)}, ${reason}).`,
    'neutral',
    a.cardId
  );
  recalculateContinuousModifiers(state);
  return true;
}

function triggerTerrenoInstavel(
  state: GameState,
  targetPlayer: PlayerId,
  monster: FieldMonster,
  col: ColumnIndex
): void {
  const pendingEnemyTriggers: Array<{ owner: PlayerId; sourceInstanceId: string }> = [];

  for (const owner of ['player', 'ai'] as PlayerId[]) {
    if (owner === targetPlayer) continue; // #49 Terreno Instável penalizes enemy Invocations only
    const sp = state.players[owner].spells[col];
    if (!sp || sp.cardId !== 49) continue;

    // Opponent's #49 applies a negative ATK modifier once per real entrance/Move event (stacks freely).
    pendingEnemyTriggers.push({ owner, sourceInstanceId: sp.instanceId });
  }

  for (const trig of pendingEnemyTriggers) {
    const live = findMonsterById(state, monster.instanceId);
    if (!live) break;
    initiateNegativeModifier(
      state,
      trig.owner,
      targetPlayer,
      live.monster,
      trig.sourceInstanceId,
      49,
      -1,
      'end_of_turn',
      'Terreno Instável (-1)'
    );
  }
}

function initiateEffectMove(
  state: GameState,
  initiatorId: PlayerId,
  targetPlayer: PlayerId,
  fromCol: ColumnIndex,
  toCol: ColumnIndex,
  sourceCardId: number
): void {
  const ps = state.players[targetPlayer];
  const m = ps.monsters[fromCol];
  if (!m || ps.monsters[toCol] !== null) return;

  if (initiatorId === targetPlayer && !canControllerMoveAllies(state, initiatorId)) {
    addLog(state, `Colosso da Bigorna impede Mover aliado.`, 'neutral', 1);
    return;
  }
  if (initiatorId !== targetPlayer && isProtectedFromEnemyMove(state, targetPlayer, m)) {
    addLog(state, `${getCard(m.cardId).name} está protegido contra Mover inimigo.`, 'neutral', m.cardId);
    return;
  }

  const event: PendingEvent = {
    eventId: allocId(state, 'evt'),
    type: 'effect_move',
    initiatorId,
    moveTargetPlayer: targetPlayer,
    moveTargetInstanceId: m.instanceId,
    moveFromCol: fromCol,
    moveToCol: toCol,
  };
  openResponseWindowOrResolve(state, event, sourceCardId);
}

function initiateNegativeModifier(
  state: GameState,
  initiatorId: PlayerId,
  targetPlayer: PlayerId,
  monster: FieldMonster,
  sourceInstanceId: string,
  sourceCardId: number,
  value: number,
  duration: AtkModifierDuration,
  label: string,
  remainingTargets?: Array<{ player: PlayerId; instanceId: string }>,
  opts?: { modScope?: AtkModifierScope; currentCombatOnly?: boolean }
): void {
  const event: PendingEvent = {
    eventId: allocId(state, 'evt'),
    type: 'apply_negative_mod',
    initiatorId,
    modTargetPlayer: targetPlayer,
    modTargetInstanceId: monster.instanceId,
    modSourceInstanceId: sourceInstanceId,
    modSourceCardId: sourceCardId,
    modValue: value,
    modDuration: duration,
    modScope: opts?.modScope ?? 'normal',
    modCurrentCombatOnly: opts?.currentCombatOnly,
    modLabel: label,
    remainingModTargets: remainingTargets,
  };
  openResponseWindowOrResolve(state, event, sourceCardId);
}

function initiateEffectDestroyMonster(
  state: GameState,
  initiatorId: PlayerId,
  targetPlayer: PlayerId,
  col: ColumnIndex,
  sourceCardId: number,
  reason: string
): void {
  const m = state.players[targetPlayer].monsters[col];
  if (!m) return;
  const event: PendingEvent = {
    eventId: allocId(state, 'evt'),
    type: 'effect_destroy_monster',
    initiatorId,
    destroyTargetPlayer: targetPlayer,
    destroyTargetInstanceId: m.instanceId,
    destroyTargetCol: col,
    destroySourceCardId: sourceCardId,
    destroyReason: reason,
  };
  openResponseWindowOrResolve(state, event, sourceCardId);
}

// ============================================================================
// PROMPT QUEUE & RESPONSE WINDOWS (GDD §8.2)
// ============================================================================

function enqueueChoice(state: GameState, prompt: ChoicePromptState): void {
  state.promptQueue.push(prompt);
}

function pumpPromptQueue(state: GameState): void {
  if (state.outcome) return;
  if (state.pending) return;

  if (state.promptQueue.length > 0) {
    const next = state.promptQueue.shift()!;
    state.pending = next;
    return;
  }

  if (state.combatResumeAfterPending && state.phase === 'combat') {
    state.combatResumeAfterPending = false;
    advanceCombatWindow(state);
    return;
  }

  if (state.endPhaseAfterPending && state.phase === 'end') {
    finishTurn(state);
  }
}

export function getLegalResponses(
  state: GameState,
  responderId: PlayerId,
  event: PendingEvent,
  usedCardIds: number[] = []
): Array<{
  instance: CardInstance;
  card: CardDefinition;
  destCols?: ColumnIndex[];
  swapCols?: ColumnIndex[];
}> {
  const hand = state.players[responderId].hand;
  const opp = getOpponent(responderId);
  const results: Array<{
    instance: CardInstance;
    card: CardDefinition;
    destCols?: ColumnIndex[];
    swapCols?: ColumnIndex[];
  }> = [];

  for (const inst of hand) {
    const card = getCard(inst.cardId);
    if (card.category !== 'response') continue;
    // Max 1 copy of each Response name per event (GDD §8.2)
    if (usedCardIds.includes(card.id)) continue;

    switch (card.id) {
      case 55: {
        // Rebitagem de Emergência: enemy effect Mover sobre monstro aliado
        if (
          event.type === 'effect_move' &&
          event.initiatorId === opp &&
          event.moveTargetPlayer === responderId &&
          !event.moveCancelled &&
          !event.moveReplacedBySwap &&
          event.moveTargetInstanceId &&
          findMonsterById(state, event.moveTargetInstanceId)
        ) {
          results.push({ instance: inst, card });
        }
        break;
      }
      case 56: {
        // Contrapeso da Forja: enemy attacks allied monster with >=1 attached equipment
        if (event.type === 'attack_declared' && event.initiatorId === opp && event.attackColumn !== undefined) {
          const def = state.players[responderId].monsters[event.attackColumn];
          if (def && def.attachedEquipment.length > 0) {
            results.push({ instance: inst, card });
          }
        }
        break;
      }
      case 57: {
        // Passo de Fuligem: enemy initiates summon of Hero with adjacent empty zone on enemy side
        if (
          event.type === 'hero_summon_initiated' &&
          event.initiatorId === opp &&
          event.summonedPlayer !== undefined &&
          event.summonedCol !== undefined
        ) {
          const side = state.players[event.summonedPlayer];
          const adjEmpty = COLUMNS.filter(
            (c) => isAdjacent(c, event.summonedCol!) && side.monsters[c] === null
          );
          if (adjEmpty.length > 0) {
            results.push({ instance: inst, card, destCols: adjEmpty });
          }
        }
        break;
      }
      case 58: {
        // Véu de Cinzas: enemy monster with current ATK >= 6 attacks your monster in that column
        if (
          event.type === 'attack_declared' &&
          event.initiatorId === opp &&
          event.attackColumn !== undefined &&
          event.attackerInstanceId
        ) {
          const atkFound = findMonsterById(state, event.attackerInstanceId);
          const def = state.players[responderId].monsters[event.attackColumn];
          const minAtk = getExperimentParam(state, 'c58_min_attacker_atk', 6);
          if (atkFound && def && getCurrentAtk(atkFound.monster, state) >= minAtk) {
            results.push({ instance: inst, card });
          }
        }
        break;
      }
      case 59: {
        // Lastro de Basalto: enemy effect applies negative ATK mod to allied Orun base ATK >= 6
        if (
          event.type === 'apply_negative_mod' &&
          event.initiatorId === opp &&
          event.modTargetPlayer === responderId &&
          event.modTargetInstanceId &&
          !event.modCancelled &&
          (event.modValue ?? 0) < 0
        ) {
          const found = findMonsterById(state, event.modTargetInstanceId);
          if (found) {
            const def = getCard(found.monster.cardId);
            const minAtk = getExperimentParam(state, 'c59_orun_min_base_atk', 6);
            if (def.archetype === 'orun' && getEffectiveBaseAtk(state, found.monster.cardId) >= minAtk) {
              results.push({ instance: inst, card });
            }
          }
        }
        break;
      }
      case 60: {
        // Juramento do Monólito: enemy effect Mover on allied Orun base ATK >= 6, with adjacent ally
        if (
          event.type === 'effect_move' &&
          event.initiatorId === opp &&
          event.moveTargetPlayer === responderId &&
          event.moveTargetInstanceId &&
          !event.moveCancelled &&
          !event.moveReplacedBySwap
        ) {
          const found = findMonsterById(state, event.moveTargetInstanceId);
          if (found) {
            const def = getCard(found.monster.cardId);
            const minAtk = getExperimentParam(state, 'c60_orun_min_base_atk', 6);
            if (def.archetype === 'orun' && getEffectiveBaseAtk(state, found.monster.cardId) >= minAtk) {
              const adjAllies = COLUMNS.filter(
                (c) => isAdjacent(c, found.col) && state.players[responderId].monsters[c] !== null
              );
              if (adjAllies.length > 0) {
                results.push({ instance: inst, card, swapCols: adjAllies });
              }
            }
          }
        }
        break;
      }
      case 61: {
        // Instinto de Sobrevivência: enemy attacks empty column while you control NO monsters
        if (event.type === 'attack_declared' && event.initiatorId === opp && event.attackColumn !== undefined) {
          if (
            state.players[responderId].monsters[event.attackColumn] === null &&
            countAlliedMonsters(state, responderId) === 0
          ) {
            results.push({ instance: inst, card });
          }
        }
        break;
      }
      case 62: {
        // Esquiva Instintiva: enemy attacks your monster and you control an adjacent allied monster
        if (event.type === 'attack_declared' && event.initiatorId === opp && event.attackColumn !== undefined) {
          const def = state.players[responderId].monsters[event.attackColumn];
          if (def) {
            const adjAllies = COLUMNS.filter(
              (c) => isAdjacent(c, event.attackColumn!) && state.players[responderId].monsters[c] !== null
            );
            if (adjAllies.length > 0) {
              results.push({ instance: inst, card, swapCols: adjAllies });
            }
          }
        }
        break;
      }
      // --- Expansão 126: 6 novas Cartas Resposta (#76, #77, #90, #91, #104, #105) ---
      case 76: {
        // Reflexo da Ninhada: enemy attacks allied Miríades monster baseAtk <= 3 with adjacent ally
        if (event.type === 'attack_declared' && event.initiatorId === opp && event.attackColumn !== undefined) {
          const def = state.players[responderId].monsters[event.attackColumn];
          if (def) {
            const dd = getCard(def.cardId);
            if (dd.archetype === 'miriades' && getEffectiveBaseAtk(state, def.cardId) <= 3) {
              const adjAllies = COLUMNS.filter(
                (c) => isAdjacent(c, event.attackColumn!) && state.players[responderId].monsters[c] !== null
              );
              if (adjAllies.length > 0) {
                results.push({ instance: inst, card, swapCols: adjAllies });
              }
            }
          }
        }
        break;
      }
      case 77: {
        // Metamorfose Repentina: enemy attacks allied Miríades monster with a transformTargetCardId present in hand/deck
        if (event.type === 'attack_declared' && event.initiatorId === opp && event.attackColumn !== undefined) {
          const def = state.players[responderId].monsters[event.attackColumn];
          if (def) {
            const dd = getCard(def.cardId);
            if (
              dd.archetype === 'miriades' &&
              dd.transformTargetCardId !== undefined &&
              findTransformCandidates(state, responderId, dd.transformTargetCardId).length > 0
            ) {
              results.push({ instance: inst, card });
            }
          }
        }
        break;
      }
      case 90: {
        // Interposição Leal: enemy attacks allied Companhia monster with adjacent allied Companhia monster
        if (event.type === 'attack_declared' && event.initiatorId === opp && event.attackColumn !== undefined) {
          const def = state.players[responderId].monsters[event.attackColumn];
          if (def && getCard(def.cardId).archetype === 'companhia') {
            const adjComp = COLUMNS.filter((c) => {
              if (!isAdjacent(c, event.attackColumn!)) return false;
              const ally = state.players[responderId].monsters[c];
              return Boolean(ally && getCard(ally.cardId).archetype === 'companhia');
            });
            if (adjComp.length > 0) {
              results.push({ instance: inst, card, swapCols: adjComp });
            }
          }
        }
        break;
      }
      case 91: {
        // Chamado de Volta: enemy effect about to destroy allied Companhia monster
        if (
          event.type === 'effect_destroy_monster' &&
          event.initiatorId === opp &&
          event.destroyTargetPlayer === responderId &&
          !event.destroyReplacedByReturn &&
          event.destroyTargetInstanceId
        ) {
          const found = findMonsterById(state, event.destroyTargetInstanceId);
          if (found && found.player === responderId && getCard(found.monster.cardId).archetype === 'companhia') {
            results.push({ instance: inst, card });
          }
        }
        break;
      }
      case 104: {
        // Pétalas de Proteção: enemy attacks allied Seiva monster in/adjacent to an allied Tree Permanent
        if (event.type === 'attack_declared' && event.initiatorId === opp && event.attackColumn !== undefined) {
          const def = state.players[responderId].monsters[event.attackColumn];
          if (
            def &&
            getCard(def.cardId).archetype === 'seiva' &&
            hasAlliedTreeNearColumn(state, responderId, event.attackColumn, 0)
          ) {
            results.push({ instance: inst, card });
          }
        }
        break;
      }
      case 105: {
        // Raiz Inabalável: enemy effect Move on allied Seiva monster near allied Tree with >= 2 growth counters
        if (
          event.type === 'effect_move' &&
          event.initiatorId === opp &&
          event.moveTargetPlayer === responderId &&
          event.moveTargetInstanceId &&
          !event.moveCancelled &&
          !event.moveReplacedBySwap
        ) {
          const found = findMonsterById(state, event.moveTargetInstanceId);
          if (
            found &&
            found.player === responderId &&
            getCard(found.monster.cardId).archetype === 'seiva' &&
            hasAlliedTreeNearColumn(state, responderId, found.col, 2)
          ) {
            results.push({ instance: inst, card });
          }
        }
        break;
      }
      // --- Expansão 150: 6 novas Cartas Resposta (#145–#150) ---
      case 145: {
        // Trava de Rebites: enemy negative ATK mod targeting equipped allied Ferrúneos monster
        if (
          event.type === 'apply_negative_mod' &&
          event.initiatorId === opp &&
          event.modTargetPlayer === responderId &&
          event.modTargetInstanceId &&
          !event.modCancelled &&
          (event.modValue ?? 0) < 0
        ) {
          const found = findMonsterById(state, event.modTargetInstanceId);
          if (found && found.player === responderId) {
            const def = getCard(found.monster.cardId);
            if (def.archetype === 'ferruneos' && found.monster.attachedEquipment.length > 0) {
              results.push({ instance: inst, card });
            }
          }
        }
        break;
      }
      case 146: {
        // Cinza que Amortece: enemy attacks allied Vigília in same col as allied #22 Pira de Cinzas (1+ counter)
        if (event.type === 'attack_declared' && event.initiatorId === opp && event.attackColumn !== undefined) {
          const col = event.attackColumn;
          const def = state.players[responderId].monsters[col];
          const sp = state.players[responderId].spells[col];
          const minC = getExperimentParam(state, 'c146_pira_min_counters', 1);
          if (def && getCard(def.cardId).archetype === 'vigilia' && sp && sp.cardId === 22 && getCounterCount(sp, 'ash') >= minC) {
            results.push({ instance: inst, card });
          }
        }
        break;
      }
      case 147: {
        // Reflexo da Forma Plena: enemy attacks allied Miríades that entered by Transform
        if (event.type === 'attack_declared' && event.initiatorId === opp && event.attackColumn !== undefined) {
          const def = state.players[responderId].monsters[event.attackColumn];
          if (def && getCard(def.cardId).archetype === 'miriades' && Boolean(def.enteredByTransform)) {
            results.push({ instance: inst, card });
          }
        }
        break;
      }
      case 148: {
        // Guarda da Retaguarda: enemy attacks isolated allied Companhia (no adjacent allied Companhia)
        if (event.type === 'attack_declared' && event.initiatorId === opp && event.attackColumn !== undefined) {
          const col = event.attackColumn;
          const def = state.players[responderId].monsters[col];
          if (def && getCard(def.cardId).archetype === 'companhia') {
            const hasAdjComp = COLUMNS.some((c) => {
              if (!isAdjacent(c, col)) return false;
              const ally = state.players[responderId].monsters[c];
              return Boolean(ally && getCard(ally.cardId).archetype === 'companhia');
            });
            if (!hasAdjComp) {
              results.push({ instance: inst, card });
            }
          }
        }
        break;
      }
      case 149: {
        // Casca Ancestral: enemy negative ATK mod on allied Seiva near allied Tree (2+ growth counters)
        if (
          event.type === 'apply_negative_mod' &&
          event.initiatorId === opp &&
          event.modTargetPlayer === responderId &&
          event.modTargetInstanceId &&
          !event.modCancelled &&
          (event.modValue ?? 0) < 0
        ) {
          const found = findMonsterById(state, event.modTargetInstanceId);
          if (found && found.player === responderId) {
            const def = getCard(found.monster.cardId);
            const minC = getExperimentParam(state, 'c149_tree_min_counters', 2);
            if (
              def.archetype === 'seiva' &&
              hasAlliedTreeNearColumn(state, responderId, found.col, minC)
            ) {
              results.push({ instance: inst, card });
            }
          }
        }
        break;
      }
      case 150: {
        // Guarda de Basalto: enemy attacks allied Orun with baseAtk <= 4
        if (event.type === 'attack_declared' && event.initiatorId === opp && event.attackColumn !== undefined) {
          const def = state.players[responderId].monsters[event.attackColumn];
          if (def) {
            const dd = getCard(def.cardId);
            const maxAtk = getExperimentParam(state, 'c150_max_base_atk', 4);
            if (dd.archetype === 'orun' && getEffectiveBaseAtk(state, def.cardId) <= maxAtk) {
              results.push({ instance: inst, card });
            }
          }
        }
        break;
      }
    }
  }
  return results;
}

function openResponseWindowOrResolve(
  state: GameState,
  event: PendingEvent,
  _triggerCardId?: number
): void {
  if (state.eventBudget <= 0) {
    resolvePendingEvent(state, event);
    return;
  }
  state.eventBudget -= 1;

  const nonInit = getOpponent(event.initiatorId);
  const nonInitCan = getLegalResponses(state, nonInit, event, []).length > 0;
  const initCan = getLegalResponses(state, event.initiatorId, event, []).length > 0;

  if (!nonInitCan && !initCan) {
    resolvePendingEvent(state, event);
    return;
  }

  state.pending = {
    kind: 'response_window',
    event,
    priorityPlayer: nonInitCan ? nonInit : event.initiatorId,
    consecutivePasses: nonInitCan ? 0 : 1,
    stack: [],
    usedCardIds: [],
  };
}

function resolveResponseStack(state: GameState, rw: ResponseWindowState): void {
  // LIFO resolution (GDD §8.2 step 5)
  const event = rw.event;
  while (rw.stack.length > 0) {
    const entry = rw.stack.pop()!;
    const card = getCard(entry.instance.cardId);
    const p = entry.responderId;
    const opp = getOpponent(p);

    let resolvedText = 'sem efeito (condição inválida)';
    let targetCol: ColumnIndex | undefined = event.attackColumn ?? event.moveFromCol ?? event.summonedCol;
    let targetPlayer: PlayerId = event.moveTargetPlayer ?? event.summonedPlayer ?? opp;

    switch (card.id) {
      case 55: {
        // Rebitagem de Emergência
        if (event.type === 'effect_move' && !event.moveCancelled && !event.moveReplacedBySwap && event.moveTargetInstanceId) {
          const found = findMonsterById(state, event.moveTargetInstanceId);
          if (found && found.player === p) {
            const bonus = getExperimentParam(state, 'c55_combat_bonus', 2);
            event.moveCancelled = true;
            if (bonus > 0) {
              applyAtkModifier(
                state,
                p,
                found.monster,
                {
                  sourceInstanceId: entry.instance.instanceId,
                  sourceCardId: 55,
                  sourceOwnerId: p,
                  value: bonus,
                  scope: 'combat',
                  duration: 'next_combat',
                  label: `Rebitagem (+${bonus})`,
                },
                p
              );
            }
            resolvedText = `Mover cancelado; ${getCard(found.monster.cardId).name} recebeu +${bonus} ATK no próximo combate`;
            targetPlayer = p;
            targetCol = found.col;
          }
        }
        break;
      }
      case 56: {
        // Contrapeso da Forja
        if (event.type === 'attack_declared' && event.attackColumn !== undefined) {
          const def = state.players[p].monsters[event.attackColumn];
          if (def && def.attachedEquipment.length > 0) {
            const bonus = getExperimentParam(state, 'c56_combat_bonus', 2);
            if (bonus > 0) {
              applyAtkModifier(
                state,
                p,
                def,
                {
                  sourceInstanceId: entry.instance.instanceId,
                  sourceCardId: 56,
                  sourceOwnerId: p,
                  value: bonus,
                  scope: 'combat',
                  duration: 'end_of_turn',
                  currentCombatOnly: true,
                  label: `Contrapeso (+${bonus})`,
                },
                p
              );
            }
            resolvedText = `${getCard(def.cardId).name} recebeu +${bonus} ATK de combate`;
            targetPlayer = p;
            targetCol = event.attackColumn;
          }
        }
        break;
      }
      case 57: {
        // Passo de Fuligem: strictly validate the player's chosen destination column (no auto-fallback)
        if (event.type === 'hero_summon_initiated' && event.summonedInstanceId && event.summonedPlayer) {
          const found = findMonsterById(state, event.summonedInstanceId);
          if (
            found &&
            entry.chosenDestCol !== undefined &&
            isAdjacent(entry.chosenDestCol, found.col) &&
            state.players[found.player].monsters[entry.chosenDestCol] === null
          ) {
            const dest = entry.chosenDestCol;
            executeRawMove(state, found.player, found.col, dest, p, 'Passo de Fuligem');
            event.summonedCol = dest;
            resolvedText = `Herói deslocado para ${colLabel(dest)}`;
            targetPlayer = found.player;
            targetCol = dest;
          } else {
            resolvedText = 'sem efeito (coluna escolhida tornou-se inválida)';
          }
        }
        break;
      }
      case 58: {
        // Véu de Cinzas (respeita redução de -1 do Baluarte de Basalto #30: -3 → -2)
        if (event.type === 'attack_declared' && event.attackerInstanceId && event.attackColumn !== undefined) {
          const atkFound = findMonsterById(state, event.attackerInstanceId);
          const def = state.players[p].monsters[event.attackColumn];
          const minAtk = getExperimentParam(state, 'c58_min_attacker_atk', 6);
          const rawPen = -Math.abs(getExperimentParam(state, 'c58_atk_penalty', 3));
          if (atkFound && def && getCurrentAtk(atkFound.monster, state) >= minAtk) {
            const finalVal = adjustEnemyAtkPenalty(state, atkFound.player, atkFound.monster, p, rawPen);
            if (finalVal !== rawPen) {
              addLog(
                state,
                `Baluarte de Basalto reduziu Véu de Cinzas em ${getCard(atkFound.monster.cardId).name} (${rawPen} → ${finalVal} ATK).`,
                'neutral',
                30
              );
            }
            if (finalVal < 0) {
              applyAtkModifier(
                state,
                atkFound.player,
                atkFound.monster,
                {
                  sourceInstanceId: entry.instance.instanceId,
                  sourceCardId: 58,
                  sourceOwnerId: p,
                  value: finalVal,
                  scope: 'combat',
                  duration: 'end_of_turn',
                  currentCombatOnly: true,
                  label: `Véu de Cinzas (${finalVal})`,
                },
                p,
                { adjustPenalty: false }
              );
            }
            resolvedText = `${getCard(atkFound.monster.cardId).name} recebeu ${finalVal} ATK de combate`;
            targetPlayer = atkFound.player;
            targetCol = atkFound.col;
          }
        }
        break;
      }
      case 59: {
        // Lastro de Basalto
        if (event.type === 'apply_negative_mod' && !event.modCancelled && event.modTargetInstanceId) {
          const found = findMonsterById(state, event.modTargetInstanceId);
          if (found && found.player === p) {
            const def = getCard(found.monster.cardId);
            const minAtk = getExperimentParam(state, 'c59_orun_min_base_atk', 6);
            const oppGain = getExperimentParam(state, 'c59_opp_pv_gain', 2);
            if (def.archetype === 'orun' && getEffectiveBaseAtk(state, found.monster.cardId) >= minAtk) {
              event.modCancelled = true;
              if (oppGain > 0) {
                changePv(state, opp, oppGain, 59, 'Lastro de Basalto (contrapartida)');
              }
              resolvedText = `Penalidade de ATK anulada; ${state.players[opp].name} ganhou ${oppGain} PV`;
              targetPlayer = p;
              targetCol = found.col;
            }
          }
        }
        break;
      }
      case 60: {
        // Juramento do Monólito: strictly validate chosen adjacent swap column (no auto-fallback)
        if (event.type === 'effect_move' && !event.moveCancelled && !event.moveReplacedBySwap && event.moveTargetInstanceId) {
          const found = findMonsterById(state, event.moveTargetInstanceId);
          if (
            found &&
            found.player === p &&
            entry.chosenSwapCol !== undefined &&
            isAdjacent(entry.chosenSwapCol, found.col) &&
            state.players[p].monsters[entry.chosenSwapCol] !== null
          ) {
            const swapCol = entry.chosenSwapCol;
            event.moveReplacedBySwap = true;
            executeSwapPosition(state, p, found.col, swapCol, 'Juramento do Monólito');
            resolvedText = `Mover substituído por Troca (${colLabel(found.col)} ↔ ${colLabel(swapCol)})`;
            targetPlayer = p;
            targetCol = found.col;
          } else {
            resolvedText = 'sem efeito (coluna escolhida tornou-se inválida)';
          }
        }
        break;
      }
      case 61: {
        // Instinto de Sobrevivência
        if (
          event.type === 'attack_declared' &&
          event.attackColumn !== undefined &&
          state.players[p].monsters[event.attackColumn] === null &&
          countAlliedMonsters(state, p) === 0
        ) {
          const red = getExperimentParam(state, 'c61_damage_reduction', 3);
          event.emptyColumnDamageReduction = (event.emptyColumnDamageReduction ?? 0) + red;
          resolvedText = `Dano de coluna vazia reduzido em ${red}`;
          targetPlayer = p;
          targetCol = event.attackColumn;
        }
        break;
      }
      case 62: {
        // Esquiva Instintiva: strictly validate chosen adjacent swap column (no auto-fallback)
        if (event.type === 'attack_declared' && event.attackColumn !== undefined) {
          const def = state.players[p].monsters[event.attackColumn];
          if (
            def &&
            entry.chosenSwapCol !== undefined &&
            isAdjacent(entry.chosenSwapCol, event.attackColumn) &&
            state.players[p].monsters[entry.chosenSwapCol] !== null
          ) {
            const swapCol = entry.chosenSwapCol;
            executeSwapPosition(state, p, event.attackColumn, swapCol, 'Esquiva Instintiva');
            resolvedText = `Defensor trocado (${colLabel(event.attackColumn)} ↔ ${colLabel(swapCol)})`;
            targetPlayer = p;
            targetCol = event.attackColumn;
          } else {
            resolvedText = 'sem efeito (coluna escolhida tornou-se inválida)';
          }
        }
        break;
      }
      case 76: {
        // Reflexo da Ninhada
        if (event.type === 'attack_declared' && event.attackColumn !== undefined) {
          const def = state.players[p].monsters[event.attackColumn];
          if (
            def &&
            getCard(def.cardId).archetype === 'miriades' &&
            getEffectiveBaseAtk(state, def.cardId) <= 3 &&
            entry.chosenSwapCol !== undefined &&
            isAdjacent(entry.chosenSwapCol, event.attackColumn) &&
            state.players[p].monsters[entry.chosenSwapCol] !== null
          ) {
            const swapCol = entry.chosenSwapCol;
            executeSwapPosition(state, p, event.attackColumn, swapCol, 'Reflexo da Ninhada');
            resolvedText = `Defensor trocado (${colLabel(event.attackColumn)} ↔ ${colLabel(swapCol)})`;
            targetPlayer = p;
            targetCol = event.attackColumn;
          } else {
            resolvedText = 'sem efeito (condição ou coluna inválida)';
          }
        }
        break;
      }
      case 77: {
        // Metamorfose Repentina: transform immediately ignoring printed condition, -1 ATK in this combat
        if (event.type === 'attack_declared' && event.attackColumn !== undefined) {
          const def = state.players[p].monsters[event.attackColumn];
          const dd = def ? getCard(def.cardId) : null;
          if (def && dd && dd.archetype === 'miriades' && dd.transformTargetCardId !== undefined) {
            const transformed = transformMonster(state, p, event.attackColumn, {
              reason: 'Metamorfose Repentina',
              combatAtkPenalty: -1,
              inCombatResponse: true,
            });
            if (transformed) {
              resolvedText = `Transformou em ${getCard(transformed.cardId).name} (-1 ATK neste combate)`;
              targetPlayer = p;
              targetCol = event.attackColumn;
            }
          }
        }
        break;
      }
      case 90: {
        // Interposição Leal
        if (event.type === 'attack_declared' && event.attackColumn !== undefined) {
          const def = state.players[p].monsters[event.attackColumn];
          const swapAlly =
            entry.chosenSwapCol !== undefined ? state.players[p].monsters[entry.chosenSwapCol] : null;
          if (
            def &&
            swapAlly &&
            getCard(def.cardId).archetype === 'companhia' &&
            getCard(swapAlly.cardId).archetype === 'companhia' &&
            entry.chosenSwapCol !== undefined &&
            isAdjacent(entry.chosenSwapCol, event.attackColumn)
          ) {
            const swapCol = entry.chosenSwapCol;
            executeSwapPosition(state, p, event.attackColumn, swapCol, 'Interposição Leal');
            resolvedText = `Companheiros trocados (${colLabel(event.attackColumn)} ↔ ${colLabel(swapCol)})`;
            targetPlayer = p;
            targetCol = event.attackColumn;
          } else {
            resolvedText = 'sem efeito (condição ou coluna inválida)';
          }
        }
        break;
      }
      case 91: {
        // Chamado de Volta: return monster to owner's hand instead of destruction; equipment goes to discard
        if (
          event.type === 'effect_destroy_monster' &&
          !event.destroyReplacedByReturn &&
          event.destroyTargetInstanceId
        ) {
          const found = findMonsterById(state, event.destroyTargetInstanceId);
          if (found && found.player === p && getCard(found.monster.cardId).archetype === 'companhia') {
            event.destroyReplacedByReturn = true;
            const ps = state.players[p];
            const returned = found.monster;
            ps.monsters[found.col] = null;
            for (const eq of returned.attachedEquipment) {
              if (eq.occupiesSpellZone && ps.spells[found.col]?.instanceId === eq.instanceId) {
                ps.spells[found.col] = null;
              }
              sendToOwnerDiscard(state, eq);
            }
            state.players[returned.ownerId].hand.push({
              instanceId: returned.instanceId,
              cardId: returned.cardId,
              ownerId: returned.ownerId,
              controllerId: returned.ownerId,
            });
            emitVisual(state, {
              eventType: 'card-returned',
              cardId: returned.cardId,
              source: { player: p, zone: 'monster', col: found.col, instanceId: returned.instanceId },
              target: { player: returned.ownerId, zone: 'hand', instanceId: returned.instanceId },
              result: 'Devolvido à mão (Chamado de Volta)',
            });
            handleMonsterLeftField(state, p, returned, found.col, 'returned');
            resolvedText = `${getCard(returned.cardId).name} devolvido à mão do dono`;
            targetPlayer = p;
            targetCol = found.col;
          }
        }
        break;
      }
      case 104: {
        // Pétalas de Proteção: +2 ATK exclusively in that combat
        if (event.type === 'attack_declared' && event.attackColumn !== undefined) {
          const def = state.players[p].monsters[event.attackColumn];
          if (
            def &&
            getCard(def.cardId).archetype === 'seiva' &&
            hasAlliedTreeNearColumn(state, p, event.attackColumn, 0)
          ) {
            applyAtkModifier(
              state,
              p,
              def,
              {
                sourceInstanceId: entry.instance.instanceId,
                sourceCardId: 104,
                sourceOwnerId: p,
                value: 2,
                scope: 'combat',
                duration: 'end_of_turn',
                currentCombatOnly: true,
                label: 'Pétalas de Proteção (+2)',
              },
              p
            );
            resolvedText = `${getCard(def.cardId).name} recebeu +2 ATK neste combate`;
            targetPlayer = p;
            targetCol = event.attackColumn;
          }
        }
        break;
      }
      case 105: {
        // Raiz Inabalável: cancel only the Move applied to the chosen monster
        if (
          event.type === 'effect_move' &&
          !event.moveCancelled &&
          !event.moveReplacedBySwap &&
          event.moveTargetInstanceId
        ) {
          const found = findMonsterById(state, event.moveTargetInstanceId);
          if (
            found &&
            found.player === p &&
            getCard(found.monster.cardId).archetype === 'seiva' &&
            hasAlliedTreeNearColumn(state, p, found.col, 2)
          ) {
            event.moveCancelled = true;
            resolvedText = `Mover de ${getCard(found.monster.cardId).name} cancelado`;
            targetPlayer = p;
            targetCol = found.col;
          }
        }
        break;
      }
      case 145: {
        // Trava de Rebites: cancel enemy negative ATK penalty only on this target
        if (event.type === 'apply_negative_mod' && !event.modCancelled && event.modTargetInstanceId) {
          const found = findMonsterById(state, event.modTargetInstanceId);
          if (
            found &&
            found.player === p &&
            getCard(found.monster.cardId).archetype === 'ferruneos' &&
            found.monster.attachedEquipment.length > 0
          ) {
            event.modCancelled = true;
            resolvedText = `Penalidade de ATK em ${getCard(found.monster.cardId).name} cancelada`;
            targetPlayer = p;
            targetCol = found.col;
          }
        }
        break;
      }
      case 146: {
        // Cinza que Amortece: remove 1 ash counter from Pira in same col -> +2 combat ATK
        if (event.type === 'attack_declared' && event.attackColumn !== undefined) {
          const col = event.attackColumn;
          const def = state.players[p].monsters[col];
          const sp = state.players[p].spells[col];
          const minC = getExperimentParam(state, 'c146_pira_min_counters', 1);
          const bonus = getExperimentParam(state, 'c146_combat_bonus', 2);
          if (def && getCard(def.cardId).archetype === 'vigilia' && sp && sp.cardId === 22 && getCounterCount(sp, 'ash') >= minC) {
            const rem = removeCounter(sp, 'ash', 1);
            const ashLimit = getCounterLimit(sp.cardId, 'ash') ?? 2;
            emitVisual(state, {
              eventType: 'counter-added',
              cardId: 22,
              target: { player: p, zone: 'spell', col, instanceId: sp.instanceId },
              value: rem.next,
              result: `Cinzas: ${rem.next}/${ashLimit}`,
            });
            if (bonus > 0) {
              applyAtkModifier(
                state,
                p,
                def,
                {
                  sourceInstanceId: entry.instance.instanceId,
                  sourceCardId: 146,
                  sourceOwnerId: p,
                  value: bonus,
                  scope: 'combat',
                  duration: 'end_of_turn',
                  currentCombatOnly: true,
                  label: `Cinza que Amortece (+${bonus})`,
                },
                p
              );
            }
            resolvedText = `-1 Cinza da Pira; ${getCard(def.cardId).name} recebeu +${bonus} ATK neste combate`;
            targetPlayer = p;
            targetCol = col;
          }
        }
        break;
      }
      case 147: {
        // Reflexo da Forma Plena: +2 combat ATK on transformed Miríades defender
        if (event.type === 'attack_declared' && event.attackColumn !== undefined) {
          const def = state.players[p].monsters[event.attackColumn];
          if (def && getCard(def.cardId).archetype === 'miriades' && Boolean(def.enteredByTransform)) {
            const bonus = getExperimentParam(state, 'c147_combat_bonus', 2);
            if (bonus > 0) {
              applyAtkModifier(
                state,
                p,
                def,
                {
                  sourceInstanceId: entry.instance.instanceId,
                  sourceCardId: 147,
                  sourceOwnerId: p,
                  value: bonus,
                  scope: 'combat',
                  duration: 'end_of_turn',
                  currentCombatOnly: true,
                  label: `Reflexo da Forma Plena (+${bonus})`,
                },
                p
              );
            }
            resolvedText = `${getCard(def.cardId).name} recebeu +${bonus} ATK neste combate`;
            targetPlayer = p;
            targetCol = event.attackColumn;
          }
        }
        break;
      }
      case 148: {
        // Guarda da Retaguarda: +2 combat ATK on isolated Companhia defender
        if (event.type === 'attack_declared' && event.attackColumn !== undefined) {
          const col = event.attackColumn;
          const def = state.players[p].monsters[col];
          const hasAdjComp = COLUMNS.some((c) => {
            if (!isAdjacent(c, col)) return false;
            const ally = state.players[p].monsters[c];
            return Boolean(ally && getCard(ally.cardId).archetype === 'companhia');
          });
          if (def && getCard(def.cardId).archetype === 'companhia' && !hasAdjComp) {
            const bonus = getExperimentParam(state, 'c148_combat_bonus', 2);
            if (bonus > 0) {
              applyAtkModifier(
                state,
                p,
                def,
                {
                  sourceInstanceId: entry.instance.instanceId,
                  sourceCardId: 148,
                  sourceOwnerId: p,
                  value: bonus,
                  scope: 'combat',
                  duration: 'end_of_turn',
                  currentCombatOnly: true,
                  label: `Guarda da Retaguarda (+${bonus})`,
                },
                p
              );
            }
            resolvedText = `${getCard(def.cardId).name} recebeu +${bonus} ATK neste combate`;
            targetPlayer = p;
            targetCol = col;
          }
        }
        break;
      }
      case 149: {
        // Casca Ancestral: cancel enemy negative ATK penalty on Seiva near Tree 2+
        if (event.type === 'apply_negative_mod' && !event.modCancelled && event.modTargetInstanceId) {
          const found = findMonsterById(state, event.modTargetInstanceId);
          const minC = getExperimentParam(state, 'c149_tree_min_counters', 2);
          if (
            found &&
            found.player === p &&
            getCard(found.monster.cardId).archetype === 'seiva' &&
            hasAlliedTreeNearColumn(state, p, found.col, minC)
          ) {
            event.modCancelled = true;
            resolvedText = `Penalidade de ATK em ${getCard(found.monster.cardId).name} cancelada`;
            targetPlayer = p;
            targetCol = found.col;
          }
        }
        break;
      }
      case 150: {
        // Guarda de Basalto: +1 combat ATK on Orun defender baseAtk <= 4
        if (event.type === 'attack_declared' && event.attackColumn !== undefined) {
          const def = state.players[p].monsters[event.attackColumn];
          if (def) {
            const dd = getCard(def.cardId);
            const maxAtk = getExperimentParam(state, 'c150_max_base_atk', 4);
            const bonus = getExperimentParam(state, 'c150_combat_bonus', 1);
            if (dd.archetype === 'orun' && getEffectiveBaseAtk(state, def.cardId) <= maxAtk) {
              if (bonus > 0) {
                applyAtkModifier(
                  state,
                  p,
                  def,
                  {
                    sourceInstanceId: entry.instance.instanceId,
                    sourceCardId: 150,
                    sourceOwnerId: p,
                    value: bonus,
                    scope: 'combat',
                    duration: 'end_of_turn',
                    currentCombatOnly: true,
                    label: `Guarda de Basalto (+${bonus})`,
                  },
                  p
                );
              }
              resolvedText = `${dd.name} recebeu +${bonus} ATK neste combate`;
              targetPlayer = p;
              targetCol = event.attackColumn;
            }
          }
        }
        break;
      }
    }

    sendToOwnerDiscard(state, entry.instance);
    emitVisual(state, {
      eventType: 'response-activated',
      cardId: card.id,
      source: { player: p, zone: 'hand', instanceId: entry.instance.instanceId },
      target: { player: targetPlayer, zone: 'monster', col: targetCol },
      result: resolvedText,
      responseVisual: card.responseVisual ?? 'block',
    });
    addLog(state, `Resposta ${card.name} resolveu: ${resolvedText}.`, 'response', card.id);
  }

  state.pending = null;
  resolvePendingEvent(state, event);
}

function resolvePendingEvent(state: GameState, event: PendingEvent): void {
  if (state.outcome) return;

  switch (event.type) {
    case 'effect_move': {
      if (!event.moveCancelled && !event.moveReplacedBySwap && event.moveTargetInstanceId && event.moveToCol !== undefined) {
        const found = findMonsterById(state, event.moveTargetInstanceId);
        if (found && state.players[found.player].monsters[event.moveToCol] === null) {
          executeRawMove(state, found.player, found.col, event.moveToCol, event.initiatorId, 'efeito');
        }
      }
      recalculateContinuousModifiers(state);
      checkMatchEnd(state);
      pumpPromptQueue(state);
      break;
    }

    case 'hero_summon_initiated': {
      if (event.summonedInstanceId && event.summonedPlayer) {
        const found = findMonsterById(state, event.summonedInstanceId);
        if (found) {
          resolveMonsterEntrance(state, found.player, found.monster, found.col);
        }
      }
      recalculateContinuousModifiers(state);
      checkMatchEnd(state);
      pumpPromptQueue(state);
      break;
    }

    case 'apply_negative_mod': {
      if (!event.modCancelled && event.modTargetInstanceId && event.modTargetPlayer) {
        const found = findMonsterById(state, event.modTargetInstanceId);
        if (found) {
          const scope: AtkModifierScope = event.modScope ?? 'normal';
          const created = applyAtkModifier(
            state,
            found.player,
            found.monster,
            {
              sourceInstanceId: event.modSourceInstanceId!,
              sourceCardId: event.modSourceCardId!,
              sourceOwnerId: event.initiatorId,
              value: event.modValue!,
              scope,
              duration: event.modDuration ?? 'end_of_turn',
              currentCombatOnly: event.modCurrentCombatOnly,
              label: event.modLabel ?? `${getCard(event.modSourceCardId!).name} (${event.modValue})`,
            },
            event.initiatorId,
            { emitVisual: scope === 'normal' }
          );
          if (created) {
            if (scope === 'combat') {
              emitVisual(state, {
                eventType: 'atk-changed',
                cardId: event.modSourceCardId!,
                target: {
                  player: found.player,
                  zone: 'monster',
                  col: found.col,
                  instanceId: found.monster.instanceId,
                },
                value: created.value,
                result: created.label,
              });
              addLog(
                state,
                `${getCard(event.modSourceCardId!).name} aplicou ${created.value} ATK de combate a ${getCard(found.monster.cardId).name} (${colLabel(found.col)}).`,
                'spell',
                event.modSourceCardId
              );
            } else {
              addLog(
                state,
                `${getCard(found.monster.cardId).name} (${colLabel(found.col)}) recebeu ${created.value} ATK.`,
                'spell',
                event.modSourceCardId
              );
            }
          }
        }
      }
      // Continue multi-target negative mod batch (e.g. Tremor de Terra #33), skipping any target that left the field
      if (event.remainingModTargets && event.remainingModTargets.length > 0) {
        const queue = [...event.remainingModTargets];
        while (queue.length > 0) {
          const next = queue.shift()!;
          const foundNext = findMonsterById(state, next.instanceId);
          if (foundNext) {
            initiateNegativeModifier(
              state,
              event.initiatorId,
              foundNext.player,
              foundNext.monster,
              event.modSourceInstanceId!,
              event.modSourceCardId!,
              event.modValue!,
              event.modDuration ?? 'end_of_turn',
              event.modLabel ?? '',
              queue,
              {
                modScope: event.modScope,
                currentCombatOnly: event.modCurrentCombatOnly,
              }
            );
            return;
          }
        }
      }
      recalculateContinuousModifiers(state);
      checkMatchEnd(state);
      pumpPromptQueue(state);
      break;
    }

    case 'attack_declared': {
      resolveDeclaredAttack(state, event);
      break;
    }

    case 'effect_destroy_monster': {
      if (!event.destroyReplacedByReturn && event.destroyTargetInstanceId) {
        const found = findMonsterById(state, event.destroyTargetInstanceId);
        if (found) {
          removeMonsterToDiscard(
            state,
            found.player,
            found.col,
            'destroy',
            event.destroyReason ?? 'efeito',
            undefined,
            'destroyed_effect'
          );
          notifyMonsterDestructionsBatch(state, 1);
        }
      }
      recalculateContinuousModifiers(state);
      checkMatchEnd(state);
      pumpPromptQueue(state);
      break;
    }
  }
}

// ============================================================================
// MONSTER SUMMON & ENTRANCE TRIGGERS
// ============================================================================

function placeMonsterOnField(
  state: GameState,
  cardInst: CardInstance,
  targetPlayer: PlayerId,
  summonerId: PlayerId,
  col: ColumnIndex,
  isSpecial: boolean
): FieldMonster {
  const def = getCard(cardInst.cardId);
  const fm: FieldMonster = {
    instanceId: cardInst.instanceId,
    cardId: cardInst.cardId,
    ownerId: cardInst.ownerId,
    controllerId: targetPlayer,
    summonerId,
    column: col,
    sawOpponentTurnStart: false,
    isReady: false, // Always requires full opponent turn (GDD §5.1)
    hasAttackedThisTurn: false,
    usedOncePerTurn: false,
    atkModifiers: [],
    suspendedSourceIds: [],
    suppressedThisResolution: [],
    suspendPositiveNextCombat: false,
    attachedEquipment: [],
  };
  state.players[targetPlayer].monsters[col] = fm;

  emitVisual(state, {
    eventType: def.isHero ? 'hero-summoned' : 'monster-summoned',
    cardId: def.id,
    source: { player: summonerId, zone: 'hand', instanceId: fm.instanceId },
    target: { player: targetPlayer, zone: 'monster', col, instanceId: fm.instanceId },
    result: isSpecial ? 'Invocação Especial' : 'Invocação Normal',
  });
  addLog(
    state,
    `${state.players[summonerId].name} invocou${isSpecial ? ' especialmente' : ''} ${def.name} (ATK ${getEffectiveBaseAtk(state, def.id)}) na ${colLabel(col)}.`,
    'summon',
    def.id
  );

  // If Hero, open hero_summon_initiated response window (for Passo de Fuligem #57) BEFORE entrance effects (GDD §12.3)!
  if (def.isHero) {
    const evt: PendingEvent = {
      eventId: allocId(state, 'evt'),
      type: 'hero_summon_initiated',
      initiatorId: summonerId,
      summonedInstanceId: fm.instanceId,
      summonedCardId: def.id,
      summonedCol: col,
      summonedPlayer: targetPlayer,
      afterSummonContinuation: true,
    };
    openResponseWindowOrResolve(state, evt, def.id);
  } else {
    resolveMonsterEntrance(state, targetPlayer, fm, col);
    recalculateContinuousModifiers(state);
    checkMatchEnd(state);
    pumpPromptQueue(state);
  }
  return fm;
}

function resolveMonsterEntrance(
  state: GameState,
  controller: PlayerId,
  monster: FieldMonster,
  col: ColumnIndex,
  opts?: { inCombatResponse?: boolean }
): void {
  const ps = state.players[controller];
  const oppId = getOpponent(controller);
  const opp = state.players[oppId];
  const summoner = state.players[monster.summonerId];
  const enteredDef = getCard(monster.cardId);

  // Allied field watchers on monster entrance (Companhia do Elo)
  if (enteredDef.archetype === 'companhia') {
    // #78 Mestre dos Laços: once per turn when ANOTHER allied Companhia monster enters play
    if (
      !ps.usedMestreDosLacosThisTurn &&
      ps.monsters.some((m) => m && m.cardId === 78 && m.instanceId !== monster.instanceId)
    ) {
      ps.usedMestreDosLacosThisTurn = true;
      enqueueChoice(state, {
        kind: 'choice',
        promptId: allocId(state, 'ch'),
        player: controller,
        sourceCardId: 78,
        title: 'Mestre dos Laços',
        subtitle: `${enteredDef.name} entrou em campo. Escolha o benefício (1× por turno):`,
        optional: false,
        effectKey: 'mestre_lacos_choice',
        options: [
          {
            id: 'buff',
            label: `+1 ATK no próximo combate (${enteredDef.name})`,
            cardId: monster.cardId,
            instanceId: monster.instanceId,
            col,
          },
          {
            id: 'heal',
            label: 'Restaurar 1 PV (máx. 40)',
            cardId: 78,
          },
        ],
      });
    }

    // #84 Grifo de Carga: once per turn when another allied Companhia enters in an adjacent column
    for (const ac of COLUMNS) {
      if (!isAdjacent(ac, col)) continue;
      const ally = ps.monsters[ac];
      if (ally && ally.cardId === 84 && !ally.usedOncePerTurn && ally.instanceId !== monster.instanceId) {
        enqueueChoice(state, {
          kind: 'choice',
          promptId: allocId(state, 'ch'),
          player: controller,
          sourceCardId: 84,
          title: 'Grifo de Carga — Troca Coordenada',
          subtitle: `Trocar de posição com ${enteredDef.name} (${colLabel(ac)} ↔ ${colLabel(col)}) sem gastar ação bônus?`,
          optional: true,
          effectKey: 'grifo_carga_swap',
          options: [
            {
              id: `swap:${ac}:${col}`,
              label: `Trocar ${colLabel(ac)} ↔ ${colLabel(col)}`,
              cardId: 84,
              instanceId: ally.instanceId,
              col: ac,
              secondaryCol: col,
            },
          ],
          context: { grifoInstanceId: ally.instanceId, allyInstanceId: monster.instanceId },
        });
      }
    }
  }

  // Field spells triggered by monster entering a column (Magias have priority over Monster effects in same col, GDD §8.3!)
  // #09 Fornalha da Linha
  const ownSpell = ps.spells[col];
  if (ownSpell && ownSpell.cardId === 9) {
    if (
      applyAtkModifier(
        state,
        controller,
        monster,
        {
          sourceInstanceId: ownSpell.instanceId,
          sourceCardId: 9,
          sourceOwnerId: controller,
          value: 1,
          scope: 'normal',
          duration: 'next_combat',
          label: 'Fornalha da Linha (+1)',
        },
        controller
      )
    ) {
      addLog(state, `Fornalha da Linha concedeu +1 ATK até o próximo combate a ${getCard(monster.cardId).name}.`, 'spell', 9);
    }
  }

  // #49 Terreno Instável
  triggerTerrenoInstavel(state, controller, monster, col);

  switch (monster.cardId) {
    case 1: {
      // Colosso da Bigorna: optional search deck for common Ferrúneos equipment (07 Lâmina Rubra or 08 Placa de Têmpera) & attach
      const validEquips = summoner.deck.filter((c) => {
        if (c.cardId === 8) return true;
        if (c.cardId === 7) return true;
        return false;
      });
      if (validEquips.length > 0) {
        const seen = new Set<number>();
        const opts: ChoiceOption[] = [];
        for (const c of validEquips) {
          if (seen.has(c.cardId)) continue;
          seen.add(c.cardId);
          opts.push({
            id: c.instanceId,
            label: getCard(c.cardId).name,
            description: getCard(c.cardId).roleSummary,
            cardId: c.cardId,
            instanceId: c.instanceId,
            zone: 'deck',
          });
        }
        enqueueChoice(state, {
          kind: 'choice',
          promptId: allocId(state, 'ch'),
          player: monster.summonerId,
          sourceCardId: 1,
          title: 'Colosso da Bigorna — Equipar do Deck',
          subtitle: 'Você pode procurar Lâmina Rubra ou Placa de Têmpera no seu deck e anexá-la diretamente.',
          optional: true,
          effectKey: 'colosso_equip',
          options: opts,
          context: { hostInstanceId: monster.instanceId },
        });
      }
      break;
    }

    case 2: {
      // Mestre da Forja: mandatory add 1 Ferrúneos Permanent Spell from deck to hand, shuffle
      const perms = ps.deck.filter((c) => {
        const d = getCard(c.cardId);
        return d.archetype === 'ferruneos' && d.countsAsPermanent;
      });
      if (perms.length === 1) {
        const found = perms[0];
        ps.deck = ps.deck.filter((c) => c.instanceId !== found.instanceId);
        ps.hand.push(found);
        emitVisual(state, {
          eventType: 'card-drawn',
          cardId: found.cardId,
          source: { player: controller, zone: 'deck', instanceId: found.instanceId },
          target: { player: controller, zone: 'hand', instanceId: found.instanceId },
          result: 'Busca: Mestre da Forja',
        });
        shuffleInPlace(state, ps.deck);
        emitVisual(state, {
          eventType: 'deck-shuffled',
          cardId: 2,
          target: { player: controller, zone: 'deck' },
          result: 'Deck embaralhado',
        });
        addLog(state, `Mestre da Forja buscou ${getCard(found.cardId).name} do deck.`, 'spell', 2);
      } else if (perms.length > 1) {
        const seen = new Set<number>();
        const opts: ChoiceOption[] = [];
        for (const c of perms) {
          if (seen.has(c.cardId)) continue;
          seen.add(c.cardId);
          opts.push({
            id: c.instanceId,
            label: getCard(c.cardId).name,
            description: getCard(c.cardId).roleSummary,
            cardId: c.cardId,
            instanceId: c.instanceId,
            zone: 'deck',
          });
        }
        enqueueChoice(state, {
          kind: 'choice',
          promptId: allocId(state, 'ch'),
          player: controller,
          sourceCardId: 2,
          title: 'Mestre da Forja — Buscar Permanente',
          subtitle: 'Escolha 1 Permanente de Ferrúneos (Magia Permanente ou Equipamento) do seu deck para adicionar à mão.',
          optional: false,
          effectKey: 'mestre_search',
          options: opts,
        });
      }
      break;
    }

    case 6: {
      // Operário Fundidor: if controller has OTHER allied Guerreiro or Guardião, +2 ATK unique permanent mod
      const hasOther = ps.monsters.some((m) => {
        if (!m || m.instanceId === monster.instanceId) return false;
        const cls = getMonsterClass(getCard(m.cardId));
        return cls === 'Guerreiro' || cls === 'Guardião';
      });
      if (hasOther) {
        if (
          applyAtkModifier(
            state,
            controller,
            monster,
            {
              sourceInstanceId: monster.instanceId,
              sourceCardId: 6,
              sourceOwnerId: controller,
              value: 2,
              scope: 'normal',
              duration: 'permanent',
              label: 'Operário Fundidor (+2)',
            },
            controller
          )
        ) {
          addLog(state, `Operário Fundidor recebeu +2 ATK permanente.`, 'neutral', 6);
        }
      }
      break;
    }

    case 15: {
      // Cão de Fuligem: optional Move 1 opponent monster to adjacent empty column
      const moveTargets: ChoiceOption[] = [];
      for (const c of COLUMNS) {
        const em = opp.monsters[c];
        if (!em || isProtectedFromEnemyMove(state, oppId, em)) continue;
        const hasAdj = COLUMNS.some((d) => isAdjacent(c, d) && opp.monsters[d] === null);
        if (hasAdj) {
          moveTargets.push({
            id: `${c}`,
            label: `${getCard(em.cardId).name} (${colLabel(c)})`,
            description: `ATK ${getCurrentAtk(em, state)} · Mover para coluna adjacente vazia`,
            cardId: em.cardId,
            instanceId: em.instanceId,
            player: oppId,
            col: c,
            zone: 'monster',
          });
        }
      }
      if (moveTargets.length > 0) {
        enqueueChoice(state, {
          kind: 'choice',
          promptId: allocId(state, 'ch'),
          player: controller,
          sourceCardId: 15,
          title: 'Cão de Fuligem — Mover Inimigo',
          subtitle: 'Você pode escolher um monstro adversário para mover para uma coluna adjacente vazia.',
          optional: true,
          effectKey: 'cao_move_target',
          options: moveTargets,
        });
      }
      break;
    }

    case 25: {
      // Titã de Obsidiana: summoner loses 2 PV (unless Oferenda de Rocha #35), opponent of summoner draws 1 & may special summon base ATK <= 4
      const summonerId = monster.summonerId;
      const summonerOpp = getOpponent(summonerId);
      if (state.players[summonerId].rockOfferingCharges > 0) {
        state.players[summonerId].rockOfferingCharges -= 1;
        addLog(
          state,
          `Oferenda de Rocha cancelou a perda de PV do Titã de Obsidiana.`,
          'spell',
          35
        );
      } else {
        const selfLoss = getExperimentParam(state, 'c25_self_pv_loss', 2);
        if (selfLoss > 0) {
          changePv(state, summonerId, -selfLoss, 25, 'Titã de Obsidiana (contrapartida)');
        }
      }

      // Opponent draws 1 card
      if (!drawCard(state, summonerOpp, 'Titã de Obsidiana')) return;

      // Opponent may special summon monster base ATK <= 4 from hand to empty slot
      const oppState = state.players[summonerOpp];
      const emptyCols = COLUMNS.filter(
        (c) => oppState.monsters[c] === null && !isColumnLockedForSummon(state, summonerOpp, c)
      );
      const eligibleCards = oppState.hand.filter((c) => {
        const d = getCard(c.cardId);
        return d.category === 'monster' && getEffectiveBaseAtk(state, c.cardId) <= 4;
      });
      if (emptyCols.length > 0 && eligibleCards.length > 0) {
        enqueueChoice(state, {
          kind: 'choice',
          promptId: allocId(state, 'ch'),
          player: summonerOpp,
          sourceCardId: 25,
          title: 'Titã de Obsidiana — Invocação Especial',
          subtitle: 'Você pode invocar especialmente um monstro da sua mão com ATK base até 4.',
          optional: true,
          effectKey: 'tita_opponent_summon_card',
          options: eligibleCards.map((c) => ({
            id: c.instanceId,
            label: `${getCard(c.cardId).name} (ATK ${getEffectiveBaseAtk(state, c.cardId)})`,
            description: getCard(c.cardId).roleSummary,
            cardId: c.cardId,
            instanceId: c.instanceId,
            zone: 'hand',
          })),
        });
      }
      break;
    }

    case 29: {
      // Escavador de Rocha (nerf): if controls another allied Orun baseAtk >= 6 AND hand <= 3, draw 1
      const minOrunAtk = getExperimentParam(state, 'c29_orun_min_base_atk', 6);
      const maxHand = getExperimentParam(state, 'c29_max_hand_size', 3);
      const drawCount = getExperimentParam(state, 'c29_draw_count', 1);
      const hasHeavyOrun = ps.monsters.some((m) => {
        if (!m || m.instanceId === monster.instanceId) return false;
        const d = getCard(m.cardId);
        return d.archetype === 'orun' && getEffectiveBaseAtk(state, m.cardId) >= minOrunAtk;
      });
      if (hasHeavyOrun && ps.hand.length <= maxHand) {
        for (let i = 0; i < drawCount; i++) {
          if (!drawCard(state, controller, 'Escavador de Rocha')) break;
        }
      }
      break;
    }

    case 32: {
      // Arauto Sísmico (nerf): optional Reposicionar THIS card with 1 adjacent allied Orun monster
      const adjOrun = COLUMNS.filter((c) => {
        if (!isAdjacent(c, col)) return false;
        const ally = ps.monsters[c];
        return Boolean(ally && getCard(ally.cardId).archetype === 'orun');
      });
      if (adjOrun.length > 0) {
        enqueueChoice(state, {
          kind: 'choice',
          promptId: allocId(state, 'ch'),
          player: controller,
          sourceCardId: 32,
          title: 'Arauto Sísmico — Reposicionar',
          subtitle: 'Você pode Reposicionar esta carta com 1 Invocação Orun aliada em coluna adjacente.',
          optional: true,
          effectKey: 'arauto_sismico_swap',
          options: adjOrun.map((ac) => ({
            id: `${col}:${ac}`,
            label: `Arauto Sísmico (${colLabel(col)}) ↔ ${getCard(ps.monsters[ac]!.cardId).name} (${colLabel(ac)})`,
            description: 'Preserva equipamentos e modificadores',
            cardId: ps.monsters[ac]!.cardId,
            col,
            secondaryCol: ac,
          })),
          context: { arautoInstanceId: monster.instanceId },
        });
      }
      break;
    }

    case 38: {
      // Lobo das Colunas: if summoned on Col 1 (0) or Col 4 (3), +1 ATK until end of turn
      if (col === 0 || col === 3) {
        if (
          applyAtkModifier(
            state,
            controller,
            monster,
            {
              sourceInstanceId: monster.instanceId,
              sourceCardId: 38,
              sourceOwnerId: controller,
              value: 1,
              scope: 'normal',
              duration: 'next_combat',
              label: 'Lobo das Colunas (+1)',
            },
            controller
          )
        ) {
          addLog(state, `Lobo das Colunas recebeu +1 ATK até o próximo combate na ${colLabel(col)}.`, 'neutral', 38);
        }
      }
      break;
    }

    case 40: {
      // Víbora da Fenda: optional -1 ATK until end of turn on enemy monster in same column
      const enemy = opp.monsters[col];
      if (enemy) {
        enqueueChoice(state, {
          kind: 'choice',
          promptId: allocId(state, 'ch'),
          player: controller,
          sourceCardId: 40,
          title: 'Víbora da Fenda — Peçonha',
          subtitle: `Aplicar -1 ATK até o fim do turno em ${getCard(enemy.cardId).name} (${colLabel(col)})?`,
          optional: true,
          effectKey: 'vibora_debuff',
          options: [
            {
              id: enemy.instanceId,
              label: `Aplicar -1 ATK em ${getCard(enemy.cardId).name}`,
              cardId: enemy.cardId,
              instanceId: enemy.instanceId,
              player: oppId,
              col,
            },
          ],
          context: { sourceInstanceId: monster.instanceId },
        });
      }
      break;
    }

    case 41: {
      // Coruja Vigia: look at up to 2 top cards of deck, return in chosen order, then draw 1
      if (ps.deck.length === 0) {
        drawCard(state, controller, 'Coruja Vigia');
      } else if (ps.deck.length === 1) {
        drawCard(state, controller, 'Coruja Vigia');
      } else {
        const first = ps.deck[0];
        const second = ps.deck[1];
        enqueueChoice(state, {
          kind: 'choice',
          promptId: allocId(state, 'ch'),
          player: controller,
          sourceCardId: 41,
          title: 'Coruja Vigia — Ordenar Topo do Deck',
          subtitle: 'A carta escolhida para o topo será comprada imediatamente.',
          optional: false,
          effectKey: 'coruja_order',
          options: [
            {
              id: 'keep',
              label: `Comprar ${getCard(first.cardId).name}`,
              description: `Deixar ${getCard(second.cardId).name} como próxima do deck`,
              cardId: first.cardId,
              order: [first.instanceId, second.instanceId],
            },
            {
              id: 'swap',
              label: `Comprar ${getCard(second.cardId).name}`,
              description: `Deixar ${getCard(first.cardId).name} como próxima do deck`,
              cardId: second.cardId,
              order: [second.instanceId, first.instanceId],
            },
          ],
        });
      }
      break;
    }

    case 43: {
      // Falcão Batedor: optional pick 1 column where opponent has Permanent Spell or attached equipment -> draw 1
      const validCols = COLUMNS.filter((c) => columnHasAlliedPermanent(state, oppId, c));
      if (validCols.length > 0) {
        enqueueChoice(state, {
          kind: 'choice',
          promptId: allocId(state, 'ch'),
          player: controller,
          sourceCardId: 43,
          title: 'Falcão Batedor — Reconhecimento',
          subtitle: 'Escolha uma coluna com Magia Permanente adversária para comprar 1 carta.',
          optional: true,
          effectKey: 'falcao_column',
          options: validCols.map((c) => ({
            id: `${c}`,
            label: `${colLabel(c)} (comprar 1 carta)`,
            col: c,
          })),
        });
      }
      break;
    }

    // --- Expansão 126: efeitos de entrada ---
    case 68: {
      // Brumálio Tempestuoso: +1 ATK next combat if entered by transformation
      if (monster.enteredByTransform) {
        applyAtkModifier(
          state,
          controller,
          monster,
          {
            sourceInstanceId: monster.instanceId,
            sourceCardId: 68,
            sourceOwnerId: controller,
            value: 1,
            scope: 'combat',
            duration: 'next_combat',
            label: 'Brumálio Tempestuoso (+1)',
          },
          controller,
          { emitVisual: false }
        );
        addLog(
          state,
          `Brumálio Tempestuoso (${colLabel(col)}) recebeu +1 ATK em seu próximo combate (entrada por transformação).`,
          'summon',
          68
        );
      }
      break;
    }

    case 69: {
      // Vidrálida Prismática: remove 1 negative ATK modifier from adjacent ally if transformed
      if (monster.enteredByTransform) {
        const adjNeg = COLUMNS.map((c) => ({ col: c, m: ps.monsters[c] })).filter(
          (x): x is { col: ColumnIndex; m: FieldMonster } =>
            isAdjacent(x.col, col) && Boolean(x.m && hasNegativeAtkModifier(x.m))
        );
        if (adjNeg.length === 1 || (opts?.inCombatResponse && adjNeg.length > 0)) {
          removeOneNegativeAtkModifier(state, controller, adjNeg[0].m, 69, 'Vidrálida Prismática');
        } else if (adjNeg.length > 1) {
          enqueueChoice(state, {
            kind: 'choice',
            promptId: allocId(state, 'ch'),
            player: controller,
            sourceCardId: 69,
            title: 'Vidrálida Prismática',
            subtitle: 'Remova 1 penalidade de ATK de uma Invocação aliada adjacente.',
            optional: false,
            effectKey: 'remove_neg_mod',
            options: adjNeg.map(({ col: ac, m: am }) => ({
              id: am.instanceId,
              label: `${getCard(am.cardId).name} (${colLabel(ac)})`,
              cardId: am.cardId,
              instanceId: am.instanceId,
              col: ac,
            })),
            context: { sourceCardId: 69, reason: 'Vidrálida Prismática' },
          });
        }
      }
      break;
    }

    case 70: {
      // Grifo das Correntes: enemy in adjacent col cannot voluntary Move until end of turn if transformed
      if (monster.enteredByTransform) {
        const adjOpp = COLUMNS.map((c) => ({ col: c, m: opp.monsters[c] })).filter(
          (x): x is { col: ColumnIndex; m: FieldMonster } => isAdjacent(x.col, col) && Boolean(x.m)
        );
        if (adjOpp.length === 1 || (opts?.inCombatResponse && adjOpp.length > 0)) {
          adjOpp[0].m.cannotVoluntaryMoveThisTurn = true;
          addLog(
            state,
            `Grifo das Correntes impediu Mover voluntário de ${getCard(adjOpp[0].m.cardId).name} até o fim do turno.`,
            'summon',
            70
          );
        } else if (adjOpp.length > 1) {
          enqueueChoice(state, {
            kind: 'choice',
            promptId: allocId(state, 'ch'),
            player: controller,
            sourceCardId: 70,
            title: 'Grifo das Correntes',
            subtitle: 'Escolha um monstro adversário adjacente para impedir Mover voluntário neste turno.',
            optional: false,
            effectKey: 'grifo_correntes_lock',
            options: adjOpp.map(({ col: oc, m: om }) => ({
              id: om.instanceId,
              label: `${getCard(om.cardId).name} (${colLabel(oc)})`,
              cardId: om.cardId,
              instanceId: om.instanceId,
              col: oc,
            })),
          });
        }
      }
      break;
    }

    case 71: {
      // Quimera das Muitas Formas (Herói de Miríades)
      // Contrapartida: oponente ganha 2 PV (máx. 40)
      changePv(state, oppId, 2, 71, 'Quimera das Muitas Formas (contrapartida)');

      const enemies = COLUMNS.map((c) => ({ col: c, m: opp.monsters[c] })).filter(
        (x): x is { col: ColumnIndex; m: FieldMonster } => Boolean(x.m)
      );

      if (opts?.inCombatResponse) {
        // Inside active attack response stack (#77): prioritize current column attacker + strongest other enemy
        const sorted = [...enemies].sort((a, b) => {
          if (a.col === col) return -1;
          if (b.col === col) return 1;
          return getCurrentAtk(b.m, state) - getCurrentAtk(a.m, state);
        });
        for (const target of sorted.slice(0, 2)) {
          const finalVal = adjustEnemyAtkPenalty(state, oppId, target.m, controller, -1);
          if (finalVal < 0) {
            applyAtkModifier(
              state,
              oppId,
              target.m,
              {
                sourceInstanceId: monster.instanceId,
                sourceCardId: 71,
                sourceOwnerId: controller,
                value: finalVal,
                scope: 'combat',
                duration: 'end_of_turn',
                currentCombatOnly: true,
                label: `Quimera das Muitas Formas (${finalVal})`,
              },
              controller,
              { emitVisual: false, adjustPenalty: false }
            );
            addLog(
              state,
              `Quimera das Muitas Formas aplicou ${finalVal} ATK no próximo combate a ${getCard(target.m.cardId).name} (${colLabel(target.col)}).`,
              'summon',
              71
            );
          } else {
            addLog(
              state,
              `Baluarte de Basalto anulou -1 ATK de Quimera em ${getCard(target.m.cardId).name}.`,
              'neutral',
              30
            );
          }
        }
      } else if (enemies.length > 0) {
        enqueueChoice(state, {
          kind: 'choice',
          promptId: allocId(state, 'ch'),
          player: controller,
          sourceCardId: 71,
          title: 'Quimera das Muitas Formas (1/2)',
          subtitle: 'Escolha até dois monstros adversários para receber -1 ATK no próximo combate deste turno.',
          optional: true,
          effectKey: 'quimera_debuff_1',
          options: enemies.map(({ col: oc, m: om }) => ({
            id: om.instanceId,
            label: `${getCard(om.cardId).name} (${colLabel(oc)}, ATK ${getCurrentAtk(om, state)})`,
            cardId: om.cardId,
            instanceId: om.instanceId,
            col: oc,
          })),
          context: { sourceInstanceId: monster.instanceId },
        });
      }

      // Bonus swap if transformed specifically from #67 Cria de Quimera
      if (monster.enteredByTransform && monster.transformedFromCardId === 67 && !opts?.inCombatResponse) {
        const swapPairs: Array<[ColumnIndex, ColumnIndex]> = [];
        for (let c = 0; c < 3; c++) {
          const cA = c as ColumnIndex;
          const cB = (c + 1) as ColumnIndex;
          if (ps.monsters[cA] && ps.monsters[cB]) swapPairs.push([cA, cB]);
        }
        if (swapPairs.length > 0) {
          enqueueChoice(state, {
            kind: 'choice',
            promptId: allocId(state, 'ch'),
            player: controller,
            sourceCardId: 71,
            title: 'Quimera — Troca de Posição',
            subtitle: 'Entrou por transformação de Cria de Quimera: você pode trocar dois aliados adjacentes.',
            optional: true,
            effectKey: 'quimera_swap',
            options: swapPairs.map(([cA, cB]) => ({
              id: `${cA}:${cB}`,
              label: `${getCard(ps.monsters[cA]!.cardId).name} (${colLabel(cA)}) ↔ ${getCard(ps.monsters[cB]!.cardId).name} (${colLabel(cB)})`,
              col: cA,
              secondaryCol: cB,
            })),
          });
        }
      }
      break;
    }

    case 72: {
      // Arauto da Ninhada: peek top 3, optional reveal/add 1 Miríades monster; rest to bottom in random order
      queueDeckPeekPick(state, controller, 72, 3, (c) => c.category === 'monster' && c.archetype === 'miriades', 'Monstro Miríades');
      break;
    }

    case 79: {
      // Domadora das Trilhas: if adjacent allied Companhia monster, buff self or that ally +1 next combat ATK
      const adjComp = COLUMNS.map((c) => ({ col: c, m: ps.monsters[c] })).filter(
        (x): x is { col: ColumnIndex; m: FieldMonster } =>
          isAdjacent(x.col, col) && Boolean(x.m && getCard(x.m.cardId).archetype === 'companhia')
      );
      if (adjComp.length > 0) {
        const targets = [{ col, m: monster }, ...adjComp];
        enqueueChoice(state, {
          kind: 'choice',
          promptId: allocId(state, 'ch'),
          player: controller,
          sourceCardId: 79,
          title: 'Domadora das Trilhas',
          subtitle: 'Escolha a Domadora ou um companheiro adjacente para receber +1 ATK no próximo combate.',
          optional: false,
          effectKey: 'domadora_buff',
          options: targets.map(({ col: tc, m: tm }) => ({
            id: tm.instanceId,
            label: `${getCard(tm.cardId).name} (${colLabel(tc)})`,
            cardId: tm.cardId,
            instanceId: tm.instanceId,
            col: tc,
          })),
        });
      }
      break;
    }

    case 80: {
      // Corcel de Luar: adjacent allied Companhia monster cannot be moved by enemy until controller's next Action phase
      const adjComp = COLUMNS.map((c) => ({ col: c, m: ps.monsters[c] })).filter(
        (x): x is { col: ColumnIndex; m: FieldMonster } =>
          isAdjacent(x.col, col) && Boolean(x.m && getCard(x.m.cardId).archetype === 'companhia')
      );
      if (adjComp.length === 1) {
        adjComp[0].m.moveProtectedUntilNextActionOf = controller;
        addLog(
          state,
          `Corcel de Luar protegeu ${getCard(adjComp[0].m.cardId).name} contra Mover inimigo até sua próxima Fase de Ação.`,
          'summon',
          80
        );
      } else if (adjComp.length > 1) {
        enqueueChoice(state, {
          kind: 'choice',
          promptId: allocId(state, 'ch'),
          player: controller,
          sourceCardId: 80,
          title: 'Corcel de Luar',
          subtitle: 'Escolha um companheiro adjacente para proteger contra Mover inimigo.',
          optional: false,
          effectKey: 'move_protect_ally',
          options: adjComp.map(({ col: tc, m: tm }) => ({
            id: tm.instanceId,
            label: `${getCard(tm.cardId).name} (${colLabel(tc)})`,
            cardId: tm.cardId,
            instanceId: tm.instanceId,
            col: tc,
          })),
          context: { sourceCardId: 80 },
        });
      }
      break;
    }

    case 82: {
      // Cão de Rastro: if adjacent allied monster (any), reveal top card; if Monster, optional add to hand
      const hasAdj = COLUMNS.some((c) => isAdjacent(c, col) && ps.monsters[c] !== null);
      if (hasAdj && ps.deck.length >= 1) {
        const top = ps.deck[0];
        const td = getCard(top.cardId);
        addLog(state, `Cão de Rastro revelou ${td.name} do topo do deck.`, 'neutral', 82);
        if (td.category === 'monster') {
          enqueueChoice(state, {
            kind: 'choice',
            promptId: allocId(state, 'ch'),
            player: controller,
            sourceCardId: 82,
            title: 'Cão de Rastro',
            subtitle: `Revelado: ${td.name} (Monstro). Adicionar à mão?`,
            optional: true,
            effectKey: 'cao_rastro_take',
            options: [
              {
                id: top.instanceId,
                label: `Adicionar ${td.name} à mão`,
                cardId: top.cardId,
                instanceId: top.instanceId,
              },
            ],
          });
        }
      }
      break;
    }

    case 85: {
      // Salamandra de Braseiro: optional return 1 allied Equipment to owner's hand -> +1 next combat ATK
      const eqs = getAllPermanentTargets(state, controller).filter((t) => t.zone === 'equipment');
      if (eqs.length > 0) {
        enqueueChoice(state, {
          kind: 'choice',
          promptId: allocId(state, 'ch'),
          player: controller,
          sourceCardId: 85,
          title: 'Salamandra de Braseiro',
          subtitle: 'Você pode devolver um Equipamento aliado à mão para esta carta ganhar +1 ATK no próximo combate.',
          optional: true,
          effectKey: 'salamandra_return_eq',
          options: eqs.map((e) => ({
            id: e.instanceId,
            label: `${getCard(e.cardId).name} (${colLabel(e.col)})`,
            cardId: e.cardId,
            instanceId: e.instanceId,
            col: e.col,
          })),
          context: { salamandraInstanceId: monster.instanceId },
        });
      }
      break;
    }

    case 87: {
      // Urso de Carga: if adjacent allied Companhia monster, restore 1 PV + +1 next combat ATK
      const hasAdjComp = COLUMNS.some((c) => {
        if (!isAdjacent(c, col)) return false;
        const ally = ps.monsters[c];
        return Boolean(ally && getCard(ally.cardId).archetype === 'companhia');
      });
      if (hasAdjComp) {
        changePv(state, controller, 1, 87, 'Urso de Carga');
        applyAtkModifier(
          state,
          controller,
          monster,
          {
            sourceInstanceId: monster.instanceId,
            sourceCardId: 87,
            sourceOwnerId: controller,
            value: 1,
            scope: 'combat',
            duration: 'next_combat',
            label: 'Urso de Carga (+1)',
          },
          controller,
          { emitVisual: false }
        );
        addLog(state, `Urso de Carga (${colLabel(col)}) recebeu +1 ATK em seu próximo combate.`, 'summon', 87);
      }
      break;
    }

    case 95: {
      // Semeador de Raízes: peek top 4, optional reveal/add 1 permanent_spell of Círculo da Seiva
      queueDeckPeekPick(
        state,
        controller,
        95,
        4,
        (c) => c.subType === 'permanent_spell' && c.archetype === 'seiva',
        'Magia Permanente da Seiva'
      );
      break;
    }

    case 98: {
      // Fada do Orvalho Desabrochado: heal up to 2 (1 per Tree w/ 2+ counters) if transformed, else 1 if any Tree
      if (monster.enteredByTransform) {
        const matureTrees = ps.spells.filter(
          (sp) => sp !== null && isTreeSpell(sp.cardId) && getCounterCount(sp, 'growth') >= 2
        ).length;
        const heal = Math.min(2, matureTrees);
        if (heal > 0) {
          changePv(state, controller, heal, 98, 'Fada do Orvalho Desabrochado (transformação)');
        }
      } else if (hasAlliedTreeWithCounters(state, controller, 0)) {
        changePv(state, controller, 1, 98, 'Fada do Orvalho Desabrochado');
      }
      break;
    }

    case 99: {
      // Dama da Lua em Flor: -1 next combat ATK to any enemy if transformed, or same-column enemy if normal
      if (monster.enteredByTransform) {
        const enemies = COLUMNS.map((c) => ({ col: c, m: opp.monsters[c] })).filter(
          (x): x is { col: ColumnIndex; m: FieldMonster } => Boolean(x.m)
        );
        if (opts?.inCombatResponse && enemies.length > 0) {
          const finalVal = adjustEnemyAtkPenalty(state, oppId, enemies[0].m, controller, -1);
          if (finalVal < 0) {
            applyAtkModifier(
              state,
              oppId,
              enemies[0].m,
              {
                sourceInstanceId: monster.instanceId,
                sourceCardId: 99,
                sourceOwnerId: controller,
                value: finalVal,
                scope: 'combat',
                duration: 'end_of_turn',
                currentCombatOnly: true,
                label: `Dama da Lua em Flor (${finalVal})`,
              },
              controller,
              { emitVisual: false, adjustPenalty: false }
            );
            addLog(
              state,
              `Dama da Lua em Flor aplicou ${finalVal} ATK no próximo combate a ${getCard(enemies[0].m.cardId).name}.`,
              'summon',
              99
            );
          } else {
            addLog(
              state,
              `Baluarte de Basalto anulou -1 ATK de Dama da Lua em Flor em ${getCard(enemies[0].m.cardId).name}.`,
              'neutral',
              30
            );
          }
        } else if (enemies.length === 1) {
          initiateNegativeModifier(
            state,
            controller,
            oppId,
            enemies[0].m,
            monster.instanceId,
            99,
            -1,
            'end_of_turn',
            'Dama da Lua em Flor (-1)',
            undefined,
            { modScope: 'combat', currentCombatOnly: true }
          );
        } else if (enemies.length > 1) {
          enqueueChoice(state, {
            kind: 'choice',
            promptId: allocId(state, 'ch'),
            player: controller,
            sourceCardId: 99,
            title: 'Dama da Lua em Flor',
            subtitle: 'Transformação: escolha 1 Invocação inimiga em qualquer coluna para receber -1 ATK no próximo combate deste turno.',
            optional: false,
            effectKey: 'dama_lua_debuff',
            options: enemies.map(({ col: oc, m: om }) => ({
              id: om.instanceId,
              label: `${getCard(om.cardId).name} (${colLabel(oc)})`,
              cardId: om.cardId,
              instanceId: om.instanceId,
              col: oc,
            })),
            context: { sourceInstanceId: monster.instanceId },
          });
        }
      } else {
        const oppSame = opp.monsters[col];
        if (oppSame) {
          if (opts?.inCombatResponse) {
            const finalVal = adjustEnemyAtkPenalty(state, oppId, oppSame, controller, -1);
            if (finalVal < 0) {
              applyAtkModifier(
                state,
                oppId,
                oppSame,
                {
                  sourceInstanceId: monster.instanceId,
                  sourceCardId: 99,
                  sourceOwnerId: controller,
                  value: finalVal,
                  scope: 'combat',
                  duration: 'end_of_turn',
                  currentCombatOnly: true,
                  label: `Dama da Lua em Flor (${finalVal})`,
                },
                controller,
                { emitVisual: false, adjustPenalty: false }
              );
              addLog(
                state,
                `Dama da Lua em Flor aplicou ${finalVal} ATK no próximo combate a ${getCard(oppSame.cardId).name}.`,
                'summon',
                99
              );
            } else {
              addLog(
                state,
                `Baluarte de Basalto anulou -1 ATK de Dama da Lua em Flor em ${getCard(oppSame.cardId).name}.`,
                'neutral',
                30
              );
            }
          } else {
            initiateNegativeModifier(
              state,
              controller,
              oppId,
              oppSame,
              monster.instanceId,
              99,
              -1,
              'end_of_turn',
              'Dama da Lua em Flor (-1)',
              undefined,
              { modScope: 'combat', currentCombatOnly: true }
            );
          }
        }
      }
      break;
    }

    case 100: {
      // Coração da Floresta (Herói do Círculo da Seiva)
      changePv(state, oppId, 2, 100, 'Coração da Floresta (contrapartida)');
      for (const tc of COLUMNS) {
        const sp = ps.spells[tc];
        if (sp && isTreeSpell(sp.cardId)) {
          addGrowthCounter(state, controller, tc, 1, 100, 'Coração da Floresta');
        }
      }
      enqueueChoice(state, {
        kind: 'choice',
        promptId: allocId(state, 'ch'),
        player: controller,
        sourceCardId: 100,
        title: 'Coração da Floresta — Escolher Coluna',
        subtitle: 'Monstros aliados do Círculo da Seiva na coluna escolhida recebem +1 ATK em seus combates neste turno.',
        optional: false,
        effectKey: 'coracao_column',
        options: COLUMNS.map((c) => {
          const am = ps.monsters[c];
          return {
            id: `${c}`,
            label: `${colLabel(c)}${am ? ` (${getCard(am.cardId).name})` : ' (vazia)'}`,
            col: c,
            cardId: am?.cardId,
          };
        }),
      });
      break;
    }

    case 106: {
      // Gralha de Prata: look at top 2; put 1 on top and 1 on bottom
      if (ps.deck.length >= 2) {
        const first = ps.deck[0];
        const second = ps.deck[1];
        enqueueChoice(state, {
          kind: 'choice',
          promptId: allocId(state, 'ch'),
          player: controller,
          sourceCardId: 106,
          title: 'Gralha de Prata — Topo do Deck',
          subtitle: 'Escolha qual carta permanece no topo; a outra irá para o fundo do deck.',
          optional: false,
          effectKey: 'gralha_order',
          options: [
            {
              id: 'keep_first',
              label: `Manter ${getCard(first.cardId).name} no topo`,
              description: `${getCard(second.cardId).name} vai para o fundo`,
              cardId: first.cardId,
            },
            {
              id: 'keep_second',
              label: `Manter ${getCard(second.cardId).name} no topo`,
              description: `${getCard(first.cardId).name} vai para o fundo`,
              cardId: second.cardId,
            },
          ],
        });
      }
      break;
    }

    case 113: {
      // Cavalo da Bruma: optional swap with adjacent allied monster
      const adj = COLUMNS.filter((c) => isAdjacent(c, col) && ps.monsters[c] !== null);
      if (adj.length > 0) {
        enqueueChoice(state, {
          kind: 'choice',
          promptId: allocId(state, 'ch'),
          player: controller,
          sourceCardId: 113,
          title: 'Cavalo da Bruma — Trocar de Posição',
          subtitle: 'Você pode trocar de posição com um monstro aliado em coluna adjacente.',
          optional: true,
          effectKey: 'cavalo_bruma_swap',
          options: adj.map((ac) => ({
            id: `${ac}`,
            label: `Trocar com ${getCard(ps.monsters[ac]!.cardId).name} (${colLabel(ac)})`,
            cardId: ps.monsters[ac]!.cardId,
            col: ac,
          })),
          context: { horseInstanceId: monster.instanceId },
        });
      }
      break;
    }

    case 116: {
      // Falcão-Correio: peek top 3, optional reveal/add 1 Magia (spell or response); rest to bottom random
      queueDeckPeekPick(
        state,
        controller,
        116,
        3,
        (c) => c.category === 'spell' || c.category === 'response',
        'Magia ou Carta Resposta'
      );
      break;
    }

    case 121: {
      // Vagalume de Raiz: +1 growth counter ONLY on Permanent with growth counter rule (never #22 Pira!)
      const trees = COLUMNS.map((c) => ({ col: c, sp: ps.spells[c] })).filter(
        (x): x is { col: ColumnIndex; sp: FieldSpell } =>
          Boolean(x.sp && isTreeSpell(x.sp.cardId) && canAddCounter(x.sp, 'growth', 1, { requireRule: true }))
      );
      if (trees.length === 1) {
        addGrowthCounter(state, controller, trees[0].col, 1, 121, 'Vagalume de Raiz');
      } else if (trees.length > 1) {
        enqueueChoice(state, {
          kind: 'choice',
          promptId: allocId(state, 'ch'),
          player: controller,
          sourceCardId: 121,
          title: 'Vagalume de Raiz',
          subtitle: 'Escolha uma Magia Permanente com marcadores de crescimento (+1).',
          optional: false,
          effectKey: 'tree_growth_pick',
          options: trees.map(({ col: tc, sp }) => ({
            id: `${tc}:${sp.instanceId}`,
            label: `${getCard(sp.cardId).name} (${colLabel(tc)}, ${getCounterCount(sp, 'growth')}/${getCounterLimit(sp.cardId, 'growth') ?? 3})`,
            cardId: sp.cardId,
            col: tc,
          })),
          context: { sourceCardId: 121, reason: 'Vagalume de Raiz' },
        });
      }
      break;
    }

    case 123: {
      // Aranha de Orvalho: adjacent allied monster (any) cannot be moved by enemy until next Action phase
      const adj = COLUMNS.map((c) => ({ col: c, m: ps.monsters[c] })).filter(
        (x): x is { col: ColumnIndex; m: FieldMonster } => isAdjacent(x.col, col) && Boolean(x.m)
      );
      if (adj.length === 1) {
        adj[0].m.moveProtectedUntilNextActionOf = controller;
        addLog(
          state,
          `Aranha de Orvalho protegeu ${getCard(adj[0].m.cardId).name} contra Mover inimigo até sua próxima Fase de Ação.`,
          'summon',
          123
        );
      } else if (adj.length > 1) {
        enqueueChoice(state, {
          kind: 'choice',
          promptId: allocId(state, 'ch'),
          player: controller,
          sourceCardId: 123,
          title: 'Aranha de Orvalho',
          subtitle: 'Escolha um monstro aliado adjacente para proteger contra Mover inimigo.',
          optional: false,
          effectKey: 'move_protect_ally',
          options: adj.map(({ col: tc, m: tm }) => ({
            id: tm.instanceId,
            label: `${getCard(tm.cardId).name} (${colLabel(tc)})`,
            cardId: tm.cardId,
            instanceId: tm.instanceId,
            col: tc,
          })),
          context: { sourceCardId: 123 },
        });
      }
      break;
    }

    // --- Expansão 150: entradas dos Arqueiros (#127, #131, #134, #135, #137) ---
    case 127: {
      // Batedor da Forja: if controls at least 1 Ferrúneos Permanent (incl. Equipment), draw 1
      if (controllerHasFerruneosPermanent(state, controller)) {
        drawCard(state, controller, 'Batedor da Forja');
      }
      break;
    }

    case 131: {
      // Batedor dos Despertos: if controls another allied Orun baseAtk >= 5, scry top 1
      const hasHeavyOrun = ps.monsters.some((m) => {
        if (!m || m.instanceId === monster.instanceId) return false;
        const d = getCard(m.cardId);
        return d.archetype === 'orun' && getEffectiveBaseAtk(state, m.cardId) >= 5;
      });
      if (hasHeavyOrun && ps.deck.length >= 1) {
        queueScryTopOne(state, controller, 131, 'Batedor dos Despertos');
      }
      break;
    }

    case 134: {
      // Arqueiro da Forma Desperta: when entered by Transform, adjacent enemy gets -1 ATK next combat this turn
      if (monster.enteredByTransform) {
        const adjEnemies = COLUMNS.map((c) => ({ col: c, m: opp.monsters[c] })).filter(
          (x): x is { col: ColumnIndex; m: FieldMonster } => isAdjacent(x.col, col) && Boolean(x.m)
        );
        if (opts?.inCombatResponse && adjEnemies.length > 0) {
          const sorted = [...adjEnemies].sort((a, b) => getCurrentAtk(b.m, state) - getCurrentAtk(a.m, state));
          const tgt = sorted[0];
          const finalVal = adjustEnemyAtkPenalty(state, oppId, tgt.m, controller, -1);
          if (finalVal < 0) {
            applyAtkModifier(
              state,
              oppId,
              tgt.m,
              {
                sourceInstanceId: monster.instanceId,
                sourceCardId: 134,
                sourceOwnerId: controller,
                value: finalVal,
                scope: 'combat',
                duration: 'end_of_turn',
                currentCombatOnly: true,
                label: `Arqueiro da Forma Desperta (${finalVal})`,
              },
              controller,
              { emitVisual: false, adjustPenalty: false }
            );
            emitVisual(state, {
              eventType: 'atk-changed',
              cardId: 134,
              target: { player: oppId, zone: 'monster', col: tgt.col, instanceId: tgt.m.instanceId },
              value: finalVal,
              result: `Arqueiro da Forma Desperta (${finalVal})`,
            });
            addLog(
              state,
              `Arqueiro da Forma Desperta aplicou ${finalVal} ATK no próximo combate a ${getCard(tgt.m.cardId).name} (${colLabel(tgt.col)}).`,
              'summon',
              134
            );
          } else {
            addLog(
              state,
              `Baluarte de Basalto anulou -1 ATK de Arqueiro da Forma Desperta em ${getCard(tgt.m.cardId).name}.`,
              'neutral',
              30
            );
          }
        } else if (adjEnemies.length === 1) {
          initiateNegativeModifier(
            state,
            controller,
            oppId,
            adjEnemies[0].m,
            monster.instanceId,
            134,
            -1,
            'end_of_turn',
            'Arqueiro da Forma Desperta (-1)',
            undefined,
            { modScope: 'combat', currentCombatOnly: true }
          );
        } else if (adjEnemies.length > 1) {
          enqueueChoice(state, {
            kind: 'choice',
            promptId: allocId(state, 'ch'),
            player: controller,
            sourceCardId: 134,
            title: 'Arqueiro da Forma Desperta',
            subtitle: 'Escolha 1 Invocação inimiga em coluna adjacente para receber -1 ATK no próximo combate deste turno.',
            optional: false,
            effectKey: 'arqueiro_desperta_debuff',
            options: adjEnemies.map(({ col: oc, m: om }) => ({
              id: om.instanceId,
              label: `${getCard(om.cardId).name} (${colLabel(oc)}, ATK ${getCurrentAtk(om, state)})`,
              cardId: om.cardId,
              instanceId: om.instanceId,
              col: oc,
            })),
            context: { sourceInstanceId: monster.instanceId },
          });
        }
      }
      break;
    }

    case 135: {
      // Batedor da Caravana: optional Reposicionar with 1 adjacent allied Companhia monster
      const adjComp = COLUMNS.filter((c) => {
        if (!isAdjacent(c, col)) return false;
        const ally = ps.monsters[c];
        return Boolean(ally && getCard(ally.cardId).archetype === 'companhia');
      });
      if (adjComp.length > 0) {
        enqueueChoice(state, {
          kind: 'choice',
          promptId: allocId(state, 'ch'),
          player: controller,
          sourceCardId: 135,
          title: 'Batedor da Caravana — Reposicionar',
          subtitle: 'Você pode Reposicionar esta carta com 1 Invocação Companhia aliada em coluna adjacente.',
          optional: true,
          effectKey: 'batedor_caravana_swap',
          options: adjComp.map((ac) => ({
            id: `${col}:${ac}`,
            label: `Batedor da Caravana (${colLabel(col)}) ↔ ${getCard(ps.monsters[ac]!.cardId).name} (${colLabel(ac)})`,
            cardId: ps.monsters[ac]!.cardId,
            col,
            secondaryCol: ac,
          })),
          context: { scoutInstanceId: monster.instanceId },
        });
      }
      break;
    }

    case 137: {
      // Arqueiro do Primeiro Broto: +1 growth counter on 1 allied Tree below max
      const trees = COLUMNS.map((c) => ({ col: c, sp: ps.spells[c] })).filter(
        (x): x is { col: ColumnIndex; sp: FieldSpell } =>
          Boolean(x.sp && isTreeSpell(x.sp.cardId) && canAddCounter(x.sp, 'growth', 1, { requireRule: true }))
      );
      if (trees.length === 1) {
        addGrowthCounter(state, controller, trees[0].col, 1, 137, 'Arqueiro do Primeiro Broto');
      } else if (trees.length > 1) {
        enqueueChoice(state, {
          kind: 'choice',
          promptId: allocId(state, 'ch'),
          player: controller,
          sourceCardId: 137,
          title: 'Arqueiro do Primeiro Broto',
          subtitle: 'Escolha uma Árvore Permanente aliada abaixo do limite (+1 marcador de Crescimento).',
          optional: false,
          effectKey: 'tree_growth_pick',
          options: trees.map(({ col: tc, sp }) => ({
            id: `${tc}:${sp.instanceId}`,
            label: `${getCard(sp.cardId).name} (${colLabel(tc)}, ${getCounterCount(sp, 'growth')}/${getCounterLimit(sp.cardId, 'growth') ?? 3})`,
            cardId: sp.cardId,
            col: tc,
          })),
          context: { sourceCardId: 137, reason: 'Arqueiro do Primeiro Broto' },
        });
      }
      break;
    }
  }
}

function queueDeckPeekPick(
  state: GameState,
  controller: PlayerId,
  sourceCardId: number,
  peekCount: number,
  predicate: (card: CardDefinition) => boolean,
  labelType: string
): void {
  const ps = state.players[controller];
  const srcName = getCard(sourceCardId).name;
  const count = Math.min(peekCount, ps.deck.length);
  if (count === 0) return;

  const peeked = ps.deck.slice(0, count);
  const matches = peeked.filter((ci) => predicate(getCard(ci.cardId)));
  const peekIds = peeked.map((ci) => ci.instanceId);

  if (matches.length === 0) {
    const removed = ps.deck.splice(0, count);
    shuffleInPlace(state, removed);
    ps.deck.push(...removed);
    addLog(
      state,
      `${srcName} olhou ${count} carta${count > 1 ? 's' : ''}: nenhum(a) ${labelType} encontrado(a); devolvidas ao fundo em ordem aleatória.`,
      'neutral',
      sourceCardId
    );
    return;
  }

  enqueueChoice(state, {
    kind: 'choice',
    promptId: allocId(state, 'ch'),
    player: controller,
    sourceCardId,
    title: `${srcName} — Escolher ${labelType}`,
    subtitle: `Das ${count} cartas do topo, você pode revelar e adicionar uma à mão (as demais vão ao fundo em ordem aleatória).`,
    optional: true,
    effectKey: 'deck_peek_pick',
    options: matches.map((ci) => ({
      id: ci.instanceId,
      label: getCard(ci.cardId).name,
      cardId: ci.cardId,
      instanceId: ci.instanceId,
    })),
    context: { peekIds, sourceCardId },
  });
}

// ============================================================================
// COMBAT PHASE (GDD §5 — Coluna 1 -> 2 -> 3 -> 4)
// ============================================================================

function enterCombatPhase(state: GameState): void {
  const active = state.activePlayer;
  const ps = state.players[active];

  // End-of-Action-Phase triggers (GDD §3.3): #44 Javali Escavador
  for (const col of COLUMNS) {
    const m = ps.monsters[col];
    if (m && m.cardId === 44 && ps.hand.length <= 2) {
      addLog(state, `Javali Escavador (${colLabel(col)}) disparou ao fim da Fase de Ação.`, 'neutral', 44);
      if (!drawCard(state, active, 'Javali Escavador')) return;
    }
  }

  state.phase = 'combat';
  state.combatColumn = 0;
  state.combatAwaitingDecision = false;
  addLog(state, `Fase de Combate de ${ps.name}.`, 'combat');
  advanceCombatWindow(state, true);
}

function advanceCombatWindow(state: GameState, starting = false): void {
  if (state.outcome || state.phase !== 'combat') return;
  const ps = state.players[state.activePlayer];
  let col: number = starting ? 0 : state.combatColumn + 1;

  while (col <= 3) {
    const c = col as ColumnIndex;
    const m = ps.monsters[c];
    if (m && m.isReady && !m.hasAttackedThisTurn) {
      state.combatColumn = c;
      state.combatAwaitingDecision = true;
      return;
    }
    col++;
  }

  // All 4 column windows completed
  state.combatAwaitingDecision = false;
  finishTurn(state);
}

function resolveDeclaredAttack(state: GameState, event: PendingEvent): void {
  const attackerPlayer = event.initiatorId;
  const defenderPlayer = getOpponent(attackerPlayer);
  const col = event.attackColumn!;

  // Revalidate attacker (GDD §5.4 / §12.4)
  const atkFound = event.attackerInstanceId ? findMonsterById(state, event.attackerInstanceId) : null;
  if (!atkFound || atkFound.player !== attackerPlayer || atkFound.col !== col) {
    // Cancelled attack: preserve duration === 'next_combat' bonuses, only discard single-attack currentCombatOnly mods
    if (atkFound) {
      atkFound.monster.atkModifiers = atkFound.monster.atkModifiers.filter((mod) => !mod.currentCombatOnly);
    }
    const defStill = state.players[defenderPlayer].monsters[col];
    if (defStill) {
      defStill.atkModifiers = defStill.atkModifiers.filter((mod) => !mod.currentCombatOnly);
    }
    addLog(state, `Ataque na ${colLabel(col)} foi cancelado (atacante deixou a coluna).`, 'combat');
    state.combatResumeAfterPending = true;
    pumpPromptQueue(state);
    return;
  }

  const attacker = atkFound.monster;
  const defender = state.players[defenderPlayer].monsters[col];

  // #50 Fosso de Espinhos: when enemy declares attack in this column with current ATK <= 5, attacker loses 1 PV
  const defSpell = state.players[defenderPlayer].spells[col];
  if (defSpell && defSpell.cardId === 50 && getCurrentAtk(attacker, state) <= 5) {
    changePv(state, attackerPlayer, -1, 50, 'Fosso de Espinhos');
  }

  if (!defender) {
    // Empty column attack: full combat ATK direct damage (after reductions)
    const atkVal = getCombatAtk(state, attackerPlayer, attacker, {
      isAttacker: true,
      defender: null,
      activeCombat: true,
    });
    const reduction = event.emptyColumnDamageReduction ?? 0;
    const finalDamage = computeEmptyColumnDamage(atkVal, reduction);

    emitVisual(state, {
      eventType: 'impact',
      cardId: attacker.cardId,
      source: { player: attackerPlayer, zone: 'monster', col, instanceId: attacker.instanceId },
      target: { player: defenderPlayer, zone: 'monster', col },
      value: finalDamage,
      result: `Coluna vazia: ATK ${atkVal} → ${finalDamage} PV${reduction > 0 ? ` (-${reduction})` : ''}`,
    });

    if (finalDamage > 0) {
      changePv(
        state,
        defenderPlayer,
        -finalDamage,
        attacker.cardId,
        `ataque a coluna vazia (${getCard(attacker.cardId).name}, ATK ${atkVal})`
      );
    } else {
      addLog(
        state,
        `${getCard(attacker.cardId).name} atacou ${colLabel(col)} vazia (ATK ${atkVal}) — 0 de dano aos PV.`,
        'combat',
        attacker.cardId
      );
    }

    cleanupAfterCombat(attacker, null);
    recalculateContinuousModifiers(state);
    if (checkMatchEnd(state)) return;
    state.combatResumeAfterPending = true;
    pumpPromptQueue(state);
    return;
  }

  // Occupied column: compare combat ATK (GDD §5.2)
  const atkVal = getCombatAtk(state, attackerPlayer, attacker, {
    isAttacker: true,
    defender,
    activeCombat: true,
  });
  const defVal = getCombatAtk(state, defenderPlayer, defender, {
    isAttacker: false,
    defender: null,
    activeCombat: true,
  });

  const atkCard = getCard(attacker.cardId);
  const defCard = getCard(defender.cardId);
  const defCurrentBeforeCombat = getCurrentAtk(defender, state);

  emitVisual(state, {
    eventType: 'impact',
    cardId: attacker.cardId,
    source: { player: attackerPlayer, zone: 'monster', col, instanceId: attacker.instanceId },
    target: { player: defenderPlayer, zone: 'monster', col, instanceId: defender.instanceId },
    value: Math.abs(atkVal - defVal),
    result: `${atkVal} vs ${defVal}`,
  });

  addLog(
    state,
    `Combate na ${colLabel(col)}: ${atkCard.name} (${atkVal}) vs ${defCard.name} (${defVal}).`,
    'combat',
    attacker.cardId
  );

  let destroyedCount = 0;

  if (atkVal > defVal) {
    // Defender loses
    const wall = defender.attachedEquipment.find((eq) => eq.cardId === 34);
    if (wall) {
      // #34 Muralha de Pedra (nerf): replaces destruction (bearer stays; no destruction triggers),
      // BUT controller STILL takes normal combat PV loss (diff - combat-loss reductions).
      const diff = atkVal - defVal;
      const reductions = computeCombatLossReduction(defender, false);
      const totalLoss = Math.max(0, diff - reductions);
      destroyPermanent(state, defenderPlayer, 'equipment', col, wall.instanceId, 'substituiu destruição em combate');
      addLog(state, `Muralha de Pedra evitou a destruição de ${defCard.name} (dano de combate ainda se aplica).`, 'spell', 34);
      if (totalLoss > 0) {
        changePv(
          state,
          defenderPlayer,
          -totalLoss,
          attacker.cardId,
          `combate na ${colLabel(col)}${reductions > 0 ? ` (reduzido em ${reductions})` : ''}`
        );
      } else {
        addLog(state, `Dano de combate a ${state.players[defenderPlayer].name} foi totalmente reduzido a 0.`, 'combat');
      }
    } else {
      const diff = atkVal - defVal;
      let extraDamageToDef = 0;
      // #47 Touro de Campo: when destroys monster with current ATK <= 3, +1 PV loss
      if (attacker.cardId === 47 && defCurrentBeforeCombat <= 3) {
        extraDamageToDef += 1;
      }
      const reductions = computeCombatLossReduction(defender, true);
      const totalLoss = Math.max(0, diff + extraDamageToDef - reductions);

      removeMonsterToDiscard(state, defenderPlayer, col, 'destroy', 'combate', undefined, 'destroyed_combat');
      destroyedCount += 1;

      if (totalLoss > 0) {
        changePv(
          state,
          defenderPlayer,
          -totalLoss,
          attacker.cardId,
          `combate na ${colLabel(col)}${reductions > 0 ? ` (reduzido em ${reductions})` : ''}`
        );
      } else {
        addLog(state, `Dano de combate a ${state.players[defenderPlayer].name} foi totalmente reduzido a 0.`, 'combat');
      }

      // #39 Urso de Pedra (defender destroyed in combat): attacker controller loses 1 PV
      if (defender.cardId === 39) {
        const dmg = getExperimentParam(state, 'c39_pv_damage', 1);
        if (dmg > 0) changePv(state, attackerPlayer, -dmg, 39, 'Urso de Pedra (destruído em combate)');
      }

      // #130 Sentinela do Último Fogo: after destroying enemy in combat and remaining on field, -1 PV to opponent
      if (attacker.cardId === 130 && state.players[attackerPlayer].monsters[col]?.instanceId === attacker.instanceId) {
        const dmg = getExperimentParam(state, 'c130_pv_damage', 1);
        if (dmg > 0) changePv(state, defenderPlayer, -dmg, 130, 'Sentinela do Último Fogo');
      }

      // #27 Devorador de Pedra: Mandíbula de Ruína (optional destroy opponent permanent in same column)
      if (attacker.cardId === 27 && state.players[attackerPlayer].monsters[col]?.instanceId === attacker.instanceId) {
        queueDevoradorPrompt(state, attackerPlayer, defenderPlayer, col);
      }

      // #17 Rastreador de Brasas: optional Move to empty allied slot
      if (
        attacker.cardId === 17 &&
        canControllerMoveAllies(state, attackerPlayer) &&
        state.players[attackerPlayer].monsters[col]?.instanceId === attacker.instanceId
      ) {
        queueRastreadorPrompt(state, attackerPlayer, attacker, col);
      }
    }
  } else if (defVal > atkVal) {
    // Attacker loses
    const wall = attacker.attachedEquipment.find((eq) => eq.cardId === 34);
    if (wall) {
      // #34 Muralha de Pedra (nerf): bearer stays, but controller still takes normal combat PV loss.
      const diff = defVal - atkVal;
      const reductions = computeCombatLossReduction(attacker, false);
      const totalLoss = Math.max(0, diff - reductions);
      destroyPermanent(state, attackerPlayer, 'equipment', col, wall.instanceId, 'substituiu destruição em combate');
      addLog(state, `Muralha de Pedra evitou a destruição de ${atkCard.name} (dano de combate ainda se aplica).`, 'spell', 34);
      if (totalLoss > 0) {
        changePv(
          state,
          attackerPlayer,
          -totalLoss,
          defender.cardId,
          `contra-combate na ${colLabel(col)}${reductions > 0 ? ` (reduzido em ${reductions})` : ''}`
        );
      } else {
        addLog(state, `Dano de combate a ${state.players[attackerPlayer].name} foi totalmente reduzido a 0.`, 'combat');
      }
    } else {
      const diff = defVal - atkVal;
      let extraDamageToAtk = 0;
      const atkCurrentBeforeCombat = getCurrentAtk(attacker, state);
      if (defender.cardId === 47 && atkCurrentBeforeCombat <= 3) {
        extraDamageToAtk += 1;
      }
      const reductions = computeCombatLossReduction(attacker, true);
      const totalLoss = Math.max(0, diff + extraDamageToAtk - reductions);

      removeMonsterToDiscard(state, attackerPlayer, col, 'destroy', 'combate', undefined, 'destroyed_combat');
      destroyedCount += 1;

      if (totalLoss > 0) {
        changePv(
          state,
          attackerPlayer,
          -totalLoss,
          defender.cardId,
          `contra-combate na ${colLabel(col)}${reductions > 0 ? ` (reduzido em ${reductions})` : ''}`
        );
      } else {
        addLog(state, `Dano de combate a ${state.players[attackerPlayer].name} foi totalmente reduzido a 0.`, 'combat');
      }

      if (attacker.cardId === 39) {
        const dmg = getExperimentParam(state, 'c39_pv_damage', 1);
        if (dmg > 0) changePv(state, defenderPlayer, -dmg, 39, 'Urso de Pedra (destruído em combate)');
      }

      // #130 Sentinela do Último Fogo (defending win)
      if (defender.cardId === 130 && state.players[defenderPlayer].monsters[col]?.instanceId === defender.instanceId) {
        const dmg = getExperimentParam(state, 'c130_pv_damage', 1);
        if (dmg > 0) changePv(state, attackerPlayer, -dmg, 130, 'Sentinela do Último Fogo');
      }

      if (defender.cardId === 27 && state.players[defenderPlayer].monsters[col]?.instanceId === defender.instanceId) {
        queueDevoradorPrompt(state, defenderPlayer, attackerPlayer, col);
      }

      if (
        defender.cardId === 17 &&
        canControllerMoveAllies(state, defenderPlayer) &&
        state.players[defenderPlayer].monsters[col]?.instanceId === defender.instanceId
      ) {
        queueRastreadorPrompt(state, defenderPlayer, defender, col);
      }
    }
  } else {
    // TIE: both destroyed simultaneously, NO difference PV damage (GDD §5.2)
    const tieGroup = allocId(state, 'tie');
    const atkWall = attacker.attachedEquipment.find((eq) => eq.cardId === 34);
    const defWall = defender.attachedEquipment.find((eq) => eq.cardId === 34);

    let atkDestroyed = false;
    let defDestroyed = false;

    if (atkWall) {
      destroyPermanent(state, attackerPlayer, 'equipment', col, atkWall.instanceId, 'substituiu empate em combate');
    } else {
      removeMonsterToDiscard(state, attackerPlayer, col, 'destroy', 'empate de combate', tieGroup, 'destroyed_combat');
      destroyedCount += 1;
      atkDestroyed = true;
    }

    if (defWall) {
      destroyPermanent(state, defenderPlayer, 'equipment', col, defWall.instanceId, 'substituiu empate em combate');
    } else {
      removeMonsterToDiscard(state, defenderPlayer, col, 'destroy', 'empate de combate', tieGroup, 'destroyed_combat');
      destroyedCount += 1;
      defDestroyed = true;
    }

    addLog(state, `Empate na ${colLabel(col)} — sem dano por diferença.`, 'combat');

    // Urso de Pedra (#39) still fires on tie destruction (GDD §11.4 #39)!
    const c39TieDmg = getExperimentParam(state, 'c39_pv_damage', 1);
    if (atkDestroyed && attacker.cardId === 39 && c39TieDmg > 0) {
      changePv(state, defenderPlayer, -c39TieDmg, 39, 'Urso de Pedra (empate em combate)');
    }
    if (defDestroyed && defender.cardId === 39 && c39TieDmg > 0) {
      changePv(state, attackerPlayer, -c39TieDmg, 39, 'Urso de Pedra (empate em combate)');
    }
    // #130 Sentinela do Último Fogo fires on tie ONLY if saved by Muralha (#34) while opponent was destroyed
    const c130TieDmg = getExperimentParam(state, 'c130_pv_damage', 1);
    if (!atkDestroyed && defDestroyed && attacker.cardId === 130 && c130TieDmg > 0) {
      changePv(state, defenderPlayer, -c130TieDmg, 130, 'Sentinela do Último Fogo');
    }
    if (!defDestroyed && atkDestroyed && defender.cardId === 130 && c130TieDmg > 0) {
      changePv(state, attackerPlayer, -c130TieDmg, 130, 'Sentinela do Último Fogo');
    }
    // Devorador de Pedra (#27) only fires if it REMAINS on field (e.g. saved by Muralha de Pedra)
    if (!atkDestroyed && defDestroyed && attacker.cardId === 27) {
      queueDevoradorPrompt(state, attackerPlayer, defenderPlayer, col);
    }
    if (!defDestroyed && atkDestroyed && defender.cardId === 27) {
      queueDevoradorPrompt(state, defenderPlayer, attackerPlayer, col);
    }
    // Rastreador de Brasas (#17) also fires on tie if saved by Muralha de Pedra (#34) while opponent was destroyed
    if (
      !atkDestroyed &&
      defDestroyed &&
      attacker.cardId === 17 &&
      canControllerMoveAllies(state, attackerPlayer) &&
      state.players[attackerPlayer].monsters[col]?.instanceId === attacker.instanceId
    ) {
      queueRastreadorPrompt(state, attackerPlayer, attacker, col);
    }
    if (
      !defDestroyed &&
      atkDestroyed &&
      defender.cardId === 17 &&
      canControllerMoveAllies(state, defenderPlayer) &&
      state.players[defenderPlayer].monsters[col]?.instanceId === defender.instanceId
    ) {
      queueRastreadorPrompt(state, defenderPlayer, defender, col);
    }
  }

  // Cleanup combat-only modifiers & Fratura Tectônica suspension
  cleanupAfterCombat(attacker, defender);

  // Batch Pira de Cinzas counters (simultaneous destructions counted before 3-limit check!)
  if (destroyedCount > 0) {
    notifyMonsterDestructionsBatch(state, destroyedCount);
  }

  recalculateContinuousModifiers(state);
  if (checkMatchEnd(state)) return;

  state.combatResumeAfterPending = true;
  pumpPromptQueue(state);
}

function computeCombatLossReduction(loser: FieldMonster, wasDestroyed = true): number {
  let reduction = 0;
  // #08 Placa de Têmpera (cumulative for each copy attached — applies on combat loss even if saved by #34)
  for (const eq of loser.attachedEquipment) {
    if (eq.cardId === 8) reduction += 1;
  }
  // #45 Tartaruga Couraçada ("ao perder combate")
  if (loser.cardId === 45) reduction += 1;
  // #83 Javali Couraçado & #107 Tatu de Cripta ("ao ser destruída em combate")
  if (wasDestroyed && (loser.cardId === 83 || loser.cardId === 107)) reduction += 1;
  return reduction;
}

function cleanupAfterCombat(attacker: FieldMonster | null, defender: FieldMonster | null): void {
  for (const m of [attacker, defender]) {
    if (!m) continue;
    m.atkModifiers = m.atkModifiers.filter((mod) => mod.duration !== 'next_combat' && !mod.currentCombatOnly);
    m.suspendPositiveNextCombat = false;
  }
}

function queueDevoradorPrompt(
  state: GameState,
  controller: PlayerId,
  oppId: PlayerId,
  col: ColumnIndex
): void {
  const perms = getAllPermanentTargets(state, oppId).filter((t) => t.col === col);
  if (perms.length === 0) return;
  enqueueChoice(state, {
    kind: 'choice',
    promptId: allocId(state, 'ch'),
    player: controller,
    sourceCardId: 27,
    title: 'Devorador de Pedra — Mandíbula de Ruína',
    subtitle: `Você pode destruir uma Magia Permanente adversária na ${colLabel(col)}.`,
    optional: true,
    effectKey: 'devorador_destroy_perm',
    options: perms.map((pm) => ({
      id: `${pm.zone}:${pm.col}:${pm.instanceId}`,
      label: getCard(pm.cardId).name,
      description: pm.zone === 'equipment' ? 'Equipamento anexado' : 'Zona de Magia',
      cardId: pm.cardId,
      instanceId: pm.instanceId,
      player: oppId,
      col: pm.col,
      zone: pm.zone,
    })),
  });
}

function queueRastreadorPrompt(
  state: GameState,
  controller: PlayerId,
  monster: FieldMonster,
  col: ColumnIndex
): void {
  const empties = COLUMNS.filter((c) => state.players[controller].monsters[c] === null);
  if (empties.length === 0) return;
  enqueueChoice(state, {
    kind: 'choice',
    promptId: allocId(state, 'ch'),
    player: controller,
    sourceCardId: 17,
    title: 'Rastreador de Brasas — Mover',
    subtitle:
      'Você pode mover Rastreador de Brasas para uma coluna aliada vazia (remove equipamentos/modificadores).',
    optional: true,
    effectKey: 'rastreador_move_dest',
    options: empties.map((c) => ({
      id: `${c}`,
      label: `Mover para ${colLabel(c)}`,
      col: c,
    })),
    context: { fromCol: col, instanceId: monster.instanceId },
  });
}

/**
 * Unified sacrifice resolver (GDD §4.4, §11.1 #05, §11.4 #37).
 * - Voluntary sacrifice draws the normal bonus card FIRST, then #37 Corvo Carniceiro draws its extra card.
 * - Effect sacrifice triggers #37 Corvo Carniceiro automatically regardless of sacrifice method.
 * - #05 Aprendiz da Bigorna triggers ONLY on voluntary sacrifice per GDD §11.1 #05 literal text.
 */
export function sacrificeMonster(
  state: GameState,
  controller: PlayerId,
  col: ColumnIndex,
  reason: string,
  opts: { isVoluntary: boolean }
): FieldMonster | null {
  const sacrificed = removeMonsterToDiscard(state, controller, col, 'sacrifice', reason);
  if (!sacrificed) return null;

  if (opts.isVoluntary) {
    if (!drawCard(state, controller, 'sacrifício voluntário')) {
      return sacrificed;
    }
  }

  // #37 Corvo Carniceiro: extra draw on ANY sacrifice method (after normal draw when voluntary)
  if (sacrificed.cardId === 37) {
    if (!drawCard(state, controller, 'Corvo Carniceiro')) {
      return sacrificed;
    }
  }

  // #05 Aprendiz da Bigorna: optional 1 direct PV damage to opponent on voluntary sacrifice
  if (opts.isVoluntary && sacrificed.cardId === 5) {
    enqueueChoice(state, {
      kind: 'choice',
      promptId: allocId(state, 'ch'),
      player: controller,
      sourceCardId: 5,
      title: 'Aprendiz da Bigorna',
      subtitle: 'Você pode causar 1 PV de dano direto ao oponente.',
      optional: true,
      effectKey: 'aprendiz_damage',
      options: [{ id: 'deal-1', label: 'Causar 1 PV de dano ao oponente', cardId: 5 }],
    });
  }

  return sacrificed;
}

// ============================================================================
// SPELL VALIDATION & TARGETING (ALL SPELLS 07-12, 19-24, 33-36, 49-54, 63)
// ============================================================================

export function canSpellBeActivated(
  state: GameState,
  player: PlayerId,
  cardId: number
): ActionValidation {
  if (state.outcome) return { valid: false, reason: 'A partida já terminou.' };
  if (state.pending) return { valid: false, reason: 'Resolva a escolha ou resposta pendente primeiro.' };
  if (state.activePlayer !== player || state.phase !== 'action') {
    return { valid: false, reason: 'Só pode ser ativada na sua Fase de Ação.' };
  }

  const card = getCard(cardId);
  if (card.category === 'monster') return { valid: false, reason: 'Monstros entram por Invocação.' };
  if (card.category === 'response') {
    return { valid: false, reason: 'Cartas Resposta só ativam quando seu gatilho ocorrer.' };
  }

  const ps = state.players[player];
  const oppId = getOpponent(player);
  const opp = state.players[oppId];

  switch (cardId) {
    case 7:
    case 117: {
      // Lâmina Rubra (#07) / Sela de Couro Lunar (#117): any allied monster
      const ok = ps.monsters.some(Boolean);
      return ok ? { valid: true } : { valid: false, reason: 'Exige uma Invocação aliada em campo.' };
    }
    case 8:
    case 34: {
      // Placa de Têmpera / Muralha de Pedra: any allied monster
      const ok = ps.monsters.some(Boolean);
      return ok ? { valid: true } : { valid: false, reason: 'Exige um monstro aliado em campo.' };
    }
    case 9:
    case 22:
    case 49:
    case 50:
    case 74:
    case 88:
    case 102:
    case 103:
    case 110:
    case 111:
    case 119:
    case 124:
    case 125: {
      // Permanent Spells occupying Spell Zone
      const ok = COLUMNS.some(
        (c) => ps.spells[c] === null && !isSpellZoneLocked(state, player, c)
      );
      return ok
        ? { valid: true }
        : { valid: false, reason: 'Nenhuma Zona de Magia livre e desbloqueada.' };
    }
    case 10: {
      // Desmontar Peça: always activatable (destroys enemy permanent, OR draws 1 if none!)
      return { valid: true };
    }
    case 11: {
      // Reparo de Campo: requires >= 1 equipped allied monster
      const ok = countEquippedMonsters(state, player) >= 1;
      return ok
        ? { valid: true }
        : { valid: false, reason: 'Exige pelo menos um monstro aliado equipado.' };
    }
    case 12: {
      // Falha de Têmpera: enemy monster with active normal ATK modifier
      const ok = opp.monsters.some((m) => m && hasNormalAtkModifier(m));
      return ok
        ? { valid: true }
        : { valid: false, reason: 'Nenhuma Invocação adversária possui bônus ou penalidade de ATK ativo.' };
    }
    case 19: {
      // Rajada Repulsora: enemy movable monster + empty enemy column
      const hasEmpty = opp.monsters.some((m) => m === null);
      const hasMovable = opp.monsters.some(
        (m) => m && !isProtectedFromEnemyMove(state, oppId, m)
      );
      if (!hasEmpty) return { valid: false, reason: 'Não há coluna vazia no lado adversário.' };
      if (!hasMovable) return { valid: false, reason: 'Nenhum monstro adversário pode sofrer Mover.' };
      return { valid: true };
    }
    case 20: {
      // Fagulha de Ruptura: requires allied Mago or Ladino
      const ok = ps.monsters.some((m) => {
        if (!m) return false;
        const cls = getMonsterClass(getCard(m.cardId));
        return cls === 'Mago' || cls === 'Ladino';
      });
      return ok
        ? { valid: true }
        : { valid: false, reason: 'Exige controlar um monstro Mago ou Ladino.' };
    }
    case 21: {
      // Fumaça Cegante: any enemy monster
      const ok = opp.monsters.some(Boolean);
      return ok ? { valid: true } : { valid: false, reason: 'Exige uma Invocação inimiga em campo.' };
    }
    case 23: {
      // Vento de Brasa: 2 occupied allied monster zones
      const ok = countAlliedMonsters(state, player) >= 2;
      return ok
        ? { valid: true }
        : { valid: false, reason: 'Exige pelo menos dois monstros aliados em campo.' };
    }
    case 24: {
      // Extinção de Chamas: at least 1 permanent or equipment in ANY column on either side
      const ok = COLUMNS.some((c) => columnHasAnyPermanent(state, c));
      return ok
        ? { valid: true }
        : { valid: false, reason: 'Não há Magias Permanentes nem equipamentos em campo.' };
    }
    case 33: {
      // Tremor de Terra: escolhe 1 coluna com ao menos 1 Invocação (qualquer lado) de ATK atual <= 3
      const ok = COLUMNS.some((c) => columnHasTremorTarget(state, c));
      return ok
        ? { valid: true }
        : { valid: false, reason: 'Nenhuma coluna possui Invocação com ATK atual ≤ 3.' };
    }
    case 35: {
      // Oferenda de Rocha: requires Titã de Obsidiana (#25) in hand + legal empty monster zone
      const hasTitan = ps.hand.some((c) => c.cardId === 25);
      const hasSlot = COLUMNS.some(
        (c) => ps.monsters[c] === null && !isColumnLockedForSummon(state, player, c)
      );
      if (!hasTitan) return { valid: false, reason: 'Exige Titã de Obsidiana na sua mão.' };
      if (!hasSlot) return { valid: false, reason: 'Exige uma Zona de Monstro vazia e legal.' };
      return { valid: true };
    }
    case 36: {
      // Fratura Tectônica: enemy monster with baseAtk <= 4 AND positive ATK modifier active
      const maxBase = getExperimentParam(state, 'c36_max_base_atk', 4);
      const ok = opp.monsters.some(
        (m) => m && getEffectiveBaseAtk(state, m.cardId) <= maxBase && hasPositiveAtkModifier(m)
      );
      return ok
        ? { valid: true }
        : { valid: false, reason: `Nenhuma Invocação inimiga com ATK base ≤ ${maxBase} possui bônus de ATK ativo.` };
    }
    case 51: {
      // Instinto de Matilha: allied Monstro class
      const ok = ps.monsters.some((m) => m && getMonsterClass(getCard(m.cardId)) === 'Monstro');
      return ok
        ? { valid: true }
        : { valid: false, reason: 'Exige aliado da classe Monstro em campo.' };
    }
    case 52: {
      // Troca de Trilha: Move allied monster to empty allied slot
      if (!canControllerMoveAllies(state, player)) {
        return { valid: false, reason: 'Colosso da Bigorna impede Mover aliados.' };
      }
      const hasAlly = countAlliedMonsters(state, player) >= 1;
      const hasEmpty = ps.monsters.some((m) => m === null);
      if (!hasAlly || !hasEmpty) {
        return { valid: false, reason: 'Exige um monstro aliado e uma coluna aliada vazia.' };
      }
      return { valid: true };
    }
    case 53: {
      // Dissipar Encanto: any monster on either side with active normal ATK modifier
      const ok = (['player', 'ai'] as PlayerId[]).some((p) =>
        state.players[p].monsters.some((m) => m && hasNormalAtkModifier(m))
      );
      return ok
        ? { valid: true }
        : { valid: false, reason: 'Nenhuma Invocação em campo possui bônus ou penalidade de ATK ativo.' };
    }
    case 54: {
      // Fôlego do Caçador: no allied Hero in play
      const ok = !controllerHasHero(state, player);
      return ok
        ? { valid: true }
        : { valid: false, reason: 'Não pode ser ativada enquanto você controlar um Herói.' };
    }
    case 63: {
      // Quebra-Rocha: enemy monster with current ATK >= 6
      const minAtk = getExperimentParam(state, 'c63_min_target_atk', 6);
      const ok = opp.monsters.some((m) => m && getCurrentAtk(m, state) >= minAtk);
      return ok
        ? { valid: true }
        : { valid: false, reason: `Nenhum monstro inimigo possui ATK atual ${minAtk} ou mais.` };
    }
    case 75: {
      // Chamado da Forma: once/turn, allied Miríades monster whose transform condition is met + target in hand/deck
      if (ps.usedChamadoDaFormaThisTurn) {
        return { valid: false, reason: 'Chamado da Forma só pode ser ativada uma vez por turno.' };
      }
      const ok = ps.monsters.some((m) => {
        if (!m) return false;
        const d = getCard(m.cardId);
        return (
          d.archetype === 'miriades' &&
          d.transformTargetCardId !== undefined &&
          isTransformConditionMet(state, player, m) &&
          findTransformCandidates(state, player, d.transformTargetCardId).length > 0
        );
      });
      return ok
        ? { valid: true }
        : {
            valid: false,
            reason: 'Exige monstro Miríades aliado com condição de transformação cumprida e forma correspondente disponível.',
          };
    }
    case 89: {
      // Assobio de Reunião: once/turn, Companhia left by destroy/sacrifice this turn & col empty + Companhia baseAtk<=3 in hand
      if (ps.usedAssobioReuniaoThisTurn) {
        return { valid: false, reason: 'Assobio de Reunião só pode ser ativada uma vez por turno.' };
      }
      const openCols = (ps.companhiaLeftColsThisTurn ?? []).filter(
        (c) => ps.monsters[c] === null && !isColumnLockedForSummon(state, player, c)
      );
      if (openCols.length === 0) {
        return {
          valid: false,
          reason: 'Exige coluna vazia onde um monstro Companhia do Elo tenha saído por destruição ou sacrifício neste turno.',
        };
      }
      const hasHandTarget = ps.hand.some((c) => {
        const d = getCard(c.cardId);
        return d.category === 'monster' && d.archetype === 'companhia' && getEffectiveBaseAtk(state, c.cardId) <= 3;
      });
      return hasHandTarget
        ? { valid: true }
        : { valid: false, reason: 'Exige monstro Companhia do Elo com ATK base 3 ou menos na mão.' };
    }
    case 112: {
      // Pó das Escamas: allied monster with negative ATK modifier
      const ok = ps.monsters.some((m) => m && hasNegativeAtkModifier(m));
      return ok
        ? { valid: true }
        : { valid: false, reason: 'Nenhuma Invocação aliada possui penalidade de ATK.' };
    }
    case 118: {
      // Sino de Retorno: any allied monster
      const ok = ps.monsters.some(Boolean);
      return ok ? { valid: true } : { valid: false, reason: 'Exige um monstro aliado em campo.' };
    }
    case 126: {
      // Pólen Revigorante: any allied monster
      const ok = ps.monsters.some(Boolean);
      return ok ? { valid: true } : { valid: false, reason: 'Exige uma Invocação aliada em campo.' };
    }
    // --- Expansão 150: 6 novas Magias Instantâneas (#139–#144) ---
    case 139: {
      // Recuperação da Bigorna: allied Ferrúneos Arqueiro + Ferrúneos Equipment in discard
      if (!hasAlliedArchetypeArcher(state, player, 'ferruneos')) {
        return { valid: false, reason: 'Exige controlar um Arqueiro de Ferrúneos.' };
      }
      const hasEq = ps.discard.some((c) => {
        const d = getCard(c.cardId);
        return d.isEquipment && d.archetype === 'ferruneos';
      });
      return hasEq
        ? { valid: true }
        : { valid: false, reason: 'Não há Equipamento de Ferrúneos no seu descarte.' };
    }
    case 140: {
      // Fôlego da Última Brasa: allied Vigília Arqueiro
      return hasAlliedArchetypeArcher(state, player, 'vigilia')
        ? { valid: true }
        : { valid: false, reason: 'Exige controlar um Arqueiro da Vigília.' };
    }
    case 141: {
      // Ressonância das Fendas: allied Orun Arqueiro + >= 2 cards in deck
      if (!hasAlliedArchetypeArcher(state, player, 'orun')) {
        return { valid: false, reason: 'Exige controlar um Arqueiro de Orun.' };
      }
      return ps.deck.length >= 2
        ? { valid: true }
        : { valid: false, reason: 'Exige ao menos 2 cartas no deck.' };
    }
    case 142: {
      // Instinto de Adaptação: allied Miríades Arqueiro + allied Miríades baseAtk <= 3
      if (!hasAlliedArchetypeArcher(state, player, 'miriades')) {
        return { valid: false, reason: 'Exige controlar um Arqueiro de Miríades.' };
      }
      const maxBase = getExperimentParam(state, 'c142_max_base_atk', 3);
      const hasAlly = ps.monsters.some((m) => {
        if (!m) return false;
        const d = getCard(m.cardId);
        return d.archetype === 'miriades' && getEffectiveBaseAtk(state, m.cardId) <= maxBase;
      });
      return hasAlly
        ? { valid: true }
        : { valid: false, reason: `Exige uma Invocação Miríades aliada com ATK base ≤ ${maxBase}.` };
    }
    case 143: {
      // Chamado da Caravana: allied Companhia Arqueiro + >= 1 card in deck
      if (!hasAlliedArchetypeArcher(state, player, 'companhia')) {
        return { valid: false, reason: 'Exige controlar um Arqueiro da Companhia.' };
      }
      return ps.deck.length >= 1
        ? { valid: true }
        : { valid: false, reason: 'Seu deck está vazio.' };
    }
    case 144: {
      // Pulso do Dossel: allied Seiva Arqueiro + allied Tree (2+ counters) + allied Seiva monster same/adjacent col
      if (!hasAlliedArchetypeArcher(state, player, 'seiva')) {
        return { valid: false, reason: 'Exige controlar um Arqueiro da Seiva.' };
      }
      const minC = getExperimentParam(state, 'c144_tree_min_counters', 2);
      const hasPair = COLUMNS.some((tc) => {
        const sp = ps.spells[tc];
        if (!sp || !isTreeSpell(sp.cardId) || getCounterCount(sp, 'growth') < minC) return false;
        return COLUMNS.some((mc) => {
          if (mc !== tc && !isAdjacent(mc, tc)) return false;
          const m = ps.monsters[mc];
          return Boolean(m && getCard(m.cardId).archetype === 'seiva');
        });
      });
      return hasPair
        ? { valid: true }
        : {
            valid: false,
            reason: `Exige uma Árvore Permanente aliada com ${minC}+ marcadores e uma Invocação da Seiva na mesma coluna ou adjacente.`,
          };
    }
  }
  return { valid: false, reason: 'Carta inválida.' };
}

export function validateAction(state: GameState, action: GameAction): ActionValidation {
  if (action.type === 'FORFEIT') {
    return state.outcome ? { valid: false, reason: 'Partida encerrada.' } : { valid: true };
  }
  if (state.outcome) return { valid: false, reason: 'A partida já terminou.' };

  if (state.pending) {
    if (state.pending.kind === 'response_window') {
      if (action.type !== 'ACTIVATE_RESPONSE' && action.type !== 'PASS_RESPONSE') {
        return { valid: false, reason: 'Aguardando decisão na janela de Carta Resposta.' };
      }
      if (action.player !== state.pending.priorityPlayer) {
        return { valid: false, reason: 'Não é sua vez de responder.' };
      }
      if (action.type === 'ACTIVATE_RESPONSE') {
        const legals = getLegalResponses(
          state,
          action.player,
          state.pending.event,
          state.pending.usedCardIds
        );
        const match = legals.find((l) => l.instance.instanceId === action.handInstanceId);
        if (!match) return { valid: false, reason: 'Carta Resposta inválida para este evento.' };
        if (match.card.id === 57) {
          if (action.chosenDestCol === undefined || !match.destCols?.includes(action.chosenDestCol)) {
            return {
              valid: false,
              reason: 'Escolha uma coluna adjacente vazia válida para Passo de Fuligem.',
            };
          }
        }
        if (match.card.id === 60 || match.card.id === 62 || match.card.id === 76 || match.card.id === 90) {
          if (action.chosenSwapCol === undefined || !match.swapCols?.includes(action.chosenSwapCol)) {
            return {
              valid: false,
              reason: `Escolha uma coluna adjacente ocupada válida para ${match.card.name}.`,
            };
          }
        }
      }
      return { valid: true };
    }
    if (state.pending.kind === 'choice') {
      if (action.type !== 'RESOLVE_CHOICE') {
        return { valid: false, reason: 'Resolva a escolha pendente primeiro.' };
      }
      if (action.player !== state.pending.player) {
        return { valid: false, reason: 'Aguardando escolha do adversário.' };
      }
      if (action.optionId === null && !state.pending.optional) {
        return { valid: false, reason: 'Esta escolha é obrigatória.' };
      }
      if (
        action.optionId !== null &&
        !state.pending.options.some((o) => o.id === action.optionId)
      ) {
        return { valid: false, reason: 'Opção inválida.' };
      }
      return { valid: true };
    }
  }

  if (action.player !== state.activePlayer) {
    return { valid: false, reason: 'Aguarde o seu turno.' };
  }

  const ps = state.players[action.player];

  switch (action.type) {
    case 'NORMAL_SUMMON': {
      if (state.phase !== 'action') return { valid: false, reason: 'Só é possível invocar na Fase de Ação.' };
      if (ps.normalSummonsUsed >= ps.maxNormalSummons) {
        return { valid: false, reason: `Limite de Invocação Normal atingido (${ps.maxNormalSummons}/turno).` };
      }
      const inst = ps.hand.find((c) => c.instanceId === action.handInstanceId);
      if (!inst) return { valid: false, reason: 'Carta não encontrada na mão.' };
      if (getCard(inst.cardId).category !== 'monster') {
        return { valid: false, reason: 'Apenas monstros podem ser invocados.' };
      }
      if (ps.monsters[action.col] !== null) {
        return { valid: false, reason: `${colLabel(action.col)} já está ocupada.` };
      }
      if (isColumnLockedForSummon(state, action.player, action.col)) {
        return { valid: false, reason: 'Golias Rúnico bloqueia invocações na Coluna 4.' };
      }
      return { valid: true };
    }

    case 'VOLUNTARY_MOVE': {
      if (state.phase !== 'action') return { valid: false, reason: 'Só na Fase de Ação.' };
      if (ps.bonusActionUsed) return { valid: false, reason: 'Ação bônus voluntária já utilizada neste turno.' };
      if (!canControllerMoveAllies(state, action.player)) {
        return { valid: false, reason: 'Colosso da Bigorna impede Mover voluntário.' };
      }
      if (!ps.monsters[action.fromCol]) return { valid: false, reason: 'Não há monstro nessa coluna.' };
      if (ps.monsters[action.fromCol]!.cannotVoluntaryMoveThisTurn) {
        return { valid: false, reason: 'Grifo das Correntes impede Mover voluntário deste monstro até o fim do turno.' };
      }
      if (!isAdjacent(action.fromCol, action.toCol)) {
        return { valid: false, reason: 'Mover voluntário exige coluna adjacente (Col. 1 e 4 não são adjacentes).' };
      }
      if (ps.monsters[action.toCol] !== null) {
        return { valid: false, reason: 'Coluna de destino não está vazia.' };
      }
      return { valid: true };
    }

    case 'VOLUNTARY_SACRIFICE': {
      if (state.phase !== 'action') return { valid: false, reason: 'Só na Fase de Ação.' };
      if (ps.bonusActionUsed) return { valid: false, reason: 'Ação bônus voluntária já utilizada neste turno.' };
      const m = ps.monsters[action.col];
      if (!m) return { valid: false, reason: 'Não há monstro nessa coluna.' };
      if (!m.isReady) {
        return { valid: false, reason: 'O monstro precisa sobreviver a um turno completo do oponente antes de ser sacrificado.' };
      }
      return { valid: true };
    }

    case 'ACTIVATE_SPELL': {
      const inst = ps.hand.find((c) => c.instanceId === action.handInstanceId);
      if (!inst) return { valid: false, reason: 'Carta não encontrada na mão.' };
      const baseCheck = canSpellBeActivated(state, action.player, inst.cardId);
      if (!baseCheck.valid) return baseCheck;
      if (action.target) {
        return validateExplicitSpellTarget(state, action.player, inst.cardId, action.target);
      }
      return { valid: true };
    }

    case 'USE_MONSTER_ABILITY': {
      if (state.phase !== 'action') return { valid: false, reason: 'Só na Fase de Ação.' };
      const m = ps.monsters[action.col];
      if (!m || (m.cardId !== 46 && m.cardId !== 108)) {
        return { valid: false, reason: 'Este monstro não possui habilidade ativável.' };
      }
      if (m.usedOncePerTurn) return { valid: false, reason: 'Habilidade já usada neste turno.' };
      if (!isAdjacent(action.col, action.targetCol) || !ps.monsters[action.targetCol]) {
        return { valid: false, reason: 'Escolha um monstro aliado ocupado em coluna adjacente.' };
      }
      return { valid: true };
    }

    case 'ENTER_COMBAT':
    case 'END_TURN': {
      if (state.phase !== 'action') return { valid: false, reason: 'Disponível apenas na Fase de Ação.' };
      return { valid: true };
    }

    case 'DECLARE_ATTACK':
    case 'SKIP_ATTACK': {
      if (state.phase !== 'combat' || !state.combatAwaitingDecision) {
        return { valid: false, reason: 'Nenhuma janela de combate aberta.' };
      }
      if (action.col !== state.combatColumn) {
        return { valid: false, reason: `Resolva a ${colLabel(state.combatColumn)} primeiro.` };
      }
      const m = ps.monsters[action.col];
      if (!m || !m.isReady || m.hasAttackedThisTurn) {
        return { valid: false, reason: 'Monstro não pode atacar agora.' };
      }
      return { valid: true };
    }

    case 'END_COMBAT': {
      if (state.phase !== 'combat') return { valid: false, reason: 'Não está na Fase de Combate.' };
      return { valid: true };
    }

    default:
      return { valid: false, reason: 'Ação não reconhecida.' };
  }
}

function isValidCol(col: unknown): col is ColumnIndex {
  return typeof col === 'number' && Number.isInteger(col) && col >= 0 && col <= 3;
}

function validateExplicitSpellTarget(
  state: GameState,
  player: PlayerId,
  cardId: number,
  target: NonNullable<Extract<GameAction, { type: 'ACTIVATE_SPELL' }>['target']>
): ActionValidation {
  if (target.col !== undefined && !isValidCol(target.col)) {
    return { valid: false, reason: 'Coluna alvo fora do intervalo (1–4).' };
  }
  if (target.destCol !== undefined && !isValidCol(target.destCol)) {
    return { valid: false, reason: 'Coluna de destino fora do intervalo (1–4).' };
  }
  if (target.secondCol !== undefined && !isValidCol(target.secondCol)) {
    return { valid: false, reason: 'Segunda coluna alvo fora do intervalo (1–4).' };
  }

  const ps = state.players[player];
  const oppId = getOpponent(player);
  const opp = state.players[oppId];

  switch (cardId) {
    case 7:
    case 117:
    case 126:
      if (target.col !== undefined && !ps.monsters[target.col]) {
        return {
          valid: false,
          reason: `${getCard(cardId).name} exige uma Invocação aliada nessa coluna.`,
        };
      }
      break;
    case 8:
    case 34:
    case 118:
      if (target.col !== undefined && !ps.monsters[target.col]) {
        return { valid: false, reason: 'Escolha uma coluna ocupada por um monstro aliado.' };
      }
      break;
    case 9:
    case 22:
    case 49:
    case 50:
    case 74:
    case 88:
    case 102:
    case 103:
    case 110:
    case 111:
    case 119:
    case 124:
    case 125:
      if (
        target.col !== undefined &&
        (ps.spells[target.col] !== null || isSpellZoneLocked(state, player, target.col))
      ) {
        return { valid: false, reason: 'Zona de Magia selecionada está ocupada ou bloqueada.' };
      }
      break;
    case 10: {
      const perms = getAllPermanentTargets(state, oppId);
      if (perms.length > 0) {
        if (target.equipmentInstanceId || target.targetInstanceId) {
          const id = target.equipmentInstanceId ?? target.targetInstanceId;
          if (!perms.some((p) => p.instanceId === id)) {
            return { valid: false, reason: 'Permanente alvo inválida para Desmontar Peça.' };
          }
        } else if (target.col !== undefined && !perms.some((p) => p.col === target.col)) {
          return { valid: false, reason: 'Não há permanente adversária nessa coluna.' };
        }
      }
      break;
    }
    case 12:
      if (target.col !== undefined) {
        const em = opp.monsters[target.col];
        if (!em || !hasNormalAtkModifier(em)) {
          return { valid: false, reason: 'Alvo não possui bônus ou penalidade de ATK ativo.' };
        }
      }
      break;
    case 19:
      if (target.col !== undefined) {
        const em = opp.monsters[target.col];
        if (!em || isProtectedFromEnemyMove(state, oppId, em)) {
          return { valid: false, reason: 'Monstro inimigo selecionado não pode sofrer Mover.' };
        }
      }
      if (target.destCol !== undefined && opp.monsters[target.destCol] !== null) {
        return { valid: false, reason: 'Coluna de destino inimiga não está vazia.' };
      }
      break;
    case 21:
      if (target.col !== undefined && !opp.monsters[target.col]) {
        return { valid: false, reason: 'Fumaça Cegante exige uma Invocação inimiga nessa coluna.' };
      }
      break;
    case 23:
      if (target.col !== undefined && !ps.monsters[target.col]) {
        return { valid: false, reason: 'Primeira coluna de Vento de Brasa está vazia.' };
      }
      if (target.secondCol !== undefined && !ps.monsters[target.secondCol]) {
        return { valid: false, reason: 'Segunda coluna de Vento de Brasa está vazia.' };
      }
      if (target.col !== undefined && target.secondCol !== undefined && target.col === target.secondCol) {
        return { valid: false, reason: 'Selecione duas colunas aliadas distintas.' };
      }
      break;
    case 24:
      if (target.col !== undefined && !columnHasAnyPermanent(state, target.col)) {
        return { valid: false, reason: 'A coluna escolhida não contém permanentes ou equipamentos.' };
      }
      break;
    case 33:
      if (target.col !== undefined && !columnHasTremorTarget(state, target.col)) {
        return {
          valid: false,
          reason: 'A coluna escolhida não possui Invocação com ATK atual ≤ 3.',
        };
      }
      break;
    case 36:
      if (target.col !== undefined) {
        const em = opp.monsters[target.col];
        const maxBase = getExperimentParam(state, 'c36_max_base_atk', 4);
        if (!em || getEffectiveBaseAtk(state, em.cardId) > maxBase || !hasPositiveAtkModifier(em)) {
          return {
            valid: false,
            reason: `Fratura Tectônica exige Invocação inimiga com ATK base ≤ ${maxBase} e bônus de ATK ativo.`,
          };
        }
      }
      break;
    case 51:
      if (target.col !== undefined) {
        const m = ps.monsters[target.col];
        if (!m || getMonsterClass(getCard(m.cardId)) !== 'Monstro') {
          return {
            valid: false,
            reason: 'Instinto de Matilha exige aliado da classe Monstro.',
          };
        }
      }
      break;
    case 52:
      if (target.col !== undefined && !ps.monsters[target.col]) {
        return { valid: false, reason: 'Não há monstro aliado nessa coluna.' };
      }
      if (target.destCol !== undefined && ps.monsters[target.destCol] !== null) {
        return { valid: false, reason: 'Coluna de destino aliada não está vazia.' };
      }
      break;
    case 53:
      if (target.col !== undefined) {
        const side: PlayerId = target.targetPlayer ?? oppId;
        const tm = state.players[side].monsters[target.col];
        if (!tm || !hasNormalAtkModifier(tm)) {
          return { valid: false, reason: 'A Invocação selecionada não possui bônus ou penalidade de ATK ativo.' };
        }
      }
      break;
    case 63:
      if (target.col !== undefined) {
        const em = opp.monsters[target.col];
        const minAtk = getExperimentParam(state, 'c63_min_target_atk', 6);
        if (!em || getCurrentAtk(em, state) < minAtk) {
          return { valid: false, reason: `Quebra-Rocha exige monstro inimigo com ATK atual ${minAtk} ou mais.` };
        }
      }
      break;
    case 75:
      if (target.col !== undefined) {
        const m = ps.monsters[target.col];
        const d = m ? getCard(m.cardId) : null;
        if (
          !m ||
          !d ||
          d.archetype !== 'miriades' ||
          d.transformTargetCardId === undefined ||
          !isTransformConditionMet(state, player, m) ||
          findTransformCandidates(state, player, d.transformTargetCardId).length === 0
        ) {
          return { valid: false, reason: 'Alvo não pode ser transformado por Chamado da Forma.' };
        }
      }
      break;
    case 89:
      if (target.col !== undefined) {
        if (
          !(ps.companhiaLeftColsThisTurn ?? []).includes(target.col) ||
          ps.monsters[target.col] !== null ||
          isColumnLockedForSummon(state, player, target.col)
        ) {
          return { valid: false, reason: 'Coluna inválida para Assobio de Reunião.' };
        }
      }
      break;
    case 112:
      if (target.col !== undefined) {
        const m = ps.monsters[target.col];
        if (!m || !hasNegativeAtkModifier(m)) {
          return { valid: false, reason: 'Pó das Escamas exige aliado com penalidade de ATK.' };
        }
      }
      break;
    case 139:
      if (target.targetInstanceId !== undefined) {
        const eq = ps.discard.find((c) => c.instanceId === target.targetInstanceId);
        const d = eq ? getCard(eq.cardId) : null;
        if (!eq || !d || !d.isEquipment || d.archetype !== 'ferruneos') {
          return { valid: false, reason: 'Equipamento de Ferrúneos inválido no descarte.' };
        }
      }
      break;
    case 142:
      if (target.col !== undefined) {
        const m = ps.monsters[target.col];
        const d = m ? getCard(m.cardId) : null;
        const maxBase = getExperimentParam(state, 'c142_max_base_atk', 3);
        if (!m || !d || d.archetype !== 'miriades' || getEffectiveBaseAtk(state, m.cardId) > maxBase) {
          return { valid: false, reason: `Instinto de Adaptação exige Invocação Miríades aliada com ATK base ≤ ${maxBase}.` };
        }
      }
      break;
    case 144:
      if (target.col !== undefined) {
        const sp = ps.spells[target.col];
        const minC = getExperimentParam(state, 'c144_tree_min_counters', 2);
        if (!sp || !isTreeSpell(sp.cardId) || getCounterCount(sp, 'growth') < minC) {
          return { valid: false, reason: `Escolha uma Árvore Permanente aliada com ${minC}+ marcadores de Crescimento.` };
        }
        const hasNear = COLUMNS.some((mc) => {
          if (mc !== target.col && !isAdjacent(mc, target.col!)) return false;
          const m = ps.monsters[mc];
          return Boolean(m && getCard(m.cardId).archetype === 'seiva');
        });
        if (!hasNear) {
          return { valid: false, reason: 'Essa Árvore não possui Invocação da Seiva na mesma coluna ou adjacente.' };
        }
      }
      if (target.secondCol !== undefined) {
        const am = ps.monsters[target.secondCol];
        if (!am || getCard(am.cardId).archetype !== 'seiva') {
          return { valid: false, reason: 'Escolha uma Invocação da Seiva aliada.' };
        }
        if (target.col !== undefined && target.secondCol !== target.col && !isAdjacent(target.secondCol, target.col)) {
          return { valid: false, reason: 'A Invocação da Seiva deve estar na mesma coluna ou adjacente à Árvore.' };
        }
      }
      break;
  }
  return { valid: true };
}

// ============================================================================
// MAIN DISPATCHER
// ============================================================================

export function dispatchAction(
  prevState: GameState,
  action: GameAction
): { state: GameState; error?: string } {
  const check = validateAction(prevState, action);
  if (!check.valid) {
    return { state: prevState, error: check.reason };
  }

  const state = cloneState(prevState);
  state.eventBudget = MAX_EVENT_BUDGET;
  clearResolutionSuppressions(state);

  if (action.type === 'FORFEIT') {
    state.forfeitedBy = action.player;
    state.outcome = action.player === 'player' ? 'ai_win' : 'player_win';
    state.outcomeReason = `${state.players[action.player].name} abandonou a partida (sem recompensa de Pontos).`;
    state.phase = 'finished';
    state.pending = null;
    state.promptQueue = [];
    addLog(state, state.outcomeReason, 'system');
    return { state };
  }

  switch (action.type) {
    case 'NORMAL_SUMMON': {
      const ps = state.players[action.player];
      const idx = ps.hand.findIndex((c) => c.instanceId === action.handInstanceId);
      const [inst] = ps.hand.splice(idx, 1);
      ps.normalSummonsUsed += 1;
      placeMonsterOnField(state, inst, action.player, action.player, action.col, false);
      break;
    }

    case 'VOLUNTARY_MOVE': {
      const ps = state.players[action.player];
      ps.bonusActionUsed = true;
      const moved = executeRawMove(
        state,
        action.player,
        action.fromCol,
        action.toCol,
        action.player,
        'ação bônus voluntária'
      );
      if (moved) {
        const fm = ps.monsters[action.toCol];
        // #66 Pisco das Nuvens: after resolving voluntary Move to adjacent empty allied column, may transform into #70
        if (fm && fm.cardId === 66) {
          fm.transformConditionFulfilled = true;
          queueTransformChoice(state, action.player, fm, action.toCol, 'Mover voluntário');
        }
      }
      if (!checkMatchEnd(state)) {
        pumpPromptQueue(state);
      }
      break;
    }

    case 'VOLUNTARY_SACRIFICE': {
      const ps = state.players[action.player];
      ps.bonusActionUsed = true;
      const sacrificed = sacrificeMonster(state, action.player, action.col, 'compra voluntária', {
        isVoluntary: true,
      });
      if (!sacrificed || state.outcome) break;
      recalculateContinuousModifiers(state);
      checkMatchEnd(state);
      pumpPromptQueue(state);
      break;
    }

    case 'USE_MONSTER_ABILITY': {
      const ps = state.players[action.player];
      const m = ps.monsters[action.col]!;
      m.usedOncePerTurn = true;
      executeSwapPosition(state, action.player, action.col, action.targetCol, getCard(m.cardId).name);
      break;
    }

    case 'ACTIVATE_SPELL': {
      resolveSpellActivation(state, action.player, action.handInstanceId, action.target ?? {});
      break;
    }

    case 'ENTER_COMBAT': {
      enterCombatPhase(state);
      break;
    }

    case 'DECLARE_ATTACK': {
      const ps = state.players[action.player];
      const oppId = getOpponent(action.player);
      const attacker = ps.monsters[action.col]!;
      const defender = state.players[oppId].monsters[action.col];
      attacker.hasAttackedThisTurn = true;
      state.combatAwaitingDecision = false;

      // #103 Bosque de Raízes Cruzadas (stage 3): first allied Seiva attacker each turn gains +1 ATK for that combat
      if (
        getCard(attacker.cardId).archetype === 'seiva' &&
        !ps.seivaFirstAttackBuffUsedThisTurn &&
        ps.spells.some((sp) => sp && sp.cardId === 103 && getCounterCount(sp, 'growth') >= 3)
      ) {
        ps.seivaFirstAttackBuffUsedThisTurn = true;
        const tree103 = ps.spells.find((sp) => sp && sp.cardId === 103 && getCounterCount(sp, 'growth') >= 3)!;
        applyAtkModifier(
          state,
          action.player,
          attacker,
          {
            sourceInstanceId: tree103.instanceId,
            sourceCardId: 103,
            sourceOwnerId: action.player,
            value: 1,
            scope: 'combat',
            duration: 'end_of_turn',
            currentCombatOnly: true,
            label: 'Bosque de Raízes Cruzadas (+1)',
          },
          action.player,
          { emitVisual: false }
        );
        addLog(
          state,
          `Bosque de Raízes Cruzadas (estágio 3) concedeu +1 ATK a ${getCard(attacker.cardId).name} neste combate.`,
          'spell',
          103
        );
      }

      emitVisual(state, {
        eventType: 'attack-declared',
        cardId: attacker.cardId,
        source: { player: action.player, zone: 'monster', col: action.col, instanceId: attacker.instanceId },
        target: {
          player: oppId,
          zone: 'monster',
          col: action.col,
          instanceId: defender?.instanceId,
        },
        result: defender ? 'Combate' : 'Coluna vazia',
      });
      addLog(
        state,
        `${getCard(attacker.cardId).name} declarou ataque na ${colLabel(action.col)}${defender ? ` contra ${getCard(defender.cardId).name}` : ' (coluna vazia)'}.`,
        'combat',
        attacker.cardId
      );

      const evt: PendingEvent = {
        eventId: allocId(state, 'evt'),
        type: 'attack_declared',
        initiatorId: action.player,
        attackColumn: action.col,
        attackerInstanceId: attacker.instanceId,
        defenderInstanceId: defender?.instanceId ?? null,
      };
      openResponseWindowOrResolve(state, evt, attacker.cardId);
      break;
    }

    case 'SKIP_ATTACK': {
      state.combatAwaitingDecision = false;
      addLog(state, `${state.players[action.player].name} pulou o ataque da ${colLabel(action.col)}.`, 'neutral');
      advanceCombatWindow(state);
      break;
    }

    case 'END_COMBAT': {
      state.combatAwaitingDecision = false;
      finishTurn(state);
      break;
    }

    case 'END_TURN': {
      const ps = state.players[action.player];
      // Run end-of-action-phase trigger (#44 Javali Escavador) before passing to End Phase
      for (const col of COLUMNS) {
        const m = ps.monsters[col];
        if (m && m.cardId === 44 && ps.hand.length <= 2) {
          addLog(state, `Javali Escavador (${colLabel(col)}) disparou ao fim da Fase de Ação.`, 'neutral', 44);
          if (!drawCard(state, action.player, 'Javali Escavador')) return { state };
        }
      }
      finishTurn(state);
      break;
    }

    case 'ACTIVATE_RESPONSE': {
      const rw = state.pending as ResponseWindowState;
      const ps = state.players[action.player];
      const idx = ps.hand.findIndex((c) => c.instanceId === action.handInstanceId);
      const [inst] = ps.hand.splice(idx, 1);
      state.responsesPlayed[action.player] += 1;
      rw.usedCardIds.push(inst.cardId);
      rw.stack.push({
        instance: inst,
        responderId: action.player,
        chosenDestCol: action.chosenDestCol,
        chosenSwapCol: action.chosenSwapCol,
      });
      rw.consecutivePasses = 0;
      addLog(state, `${ps.name} ativou Carta Resposta: ${getCard(inst.cardId).name}!`, 'response', inst.cardId);

      // Alternate priority; auto-skip player who has no legal responses
      const other = getOpponent(action.player);
      const otherCan = getLegalResponses(state, other, rw.event, rw.usedCardIds).length > 0;
      const selfCan = getLegalResponses(state, action.player, rw.event, rw.usedCardIds).length > 0;
      if (otherCan) {
        rw.priorityPlayer = other;
      } else if (selfCan) {
        rw.priorityPlayer = action.player;
        rw.consecutivePasses = 1;
      } else {
        resolveResponseStack(state, rw);
      }
      break;
    }

    case 'PASS_RESPONSE': {
      const rw = state.pending as ResponseWindowState;
      rw.consecutivePasses += 1;
      const other = getOpponent(action.player);
      const otherCan = getLegalResponses(state, other, rw.event, rw.usedCardIds).length > 0;
      if (rw.consecutivePasses >= 2 || !otherCan) {
        resolveResponseStack(state, rw);
      } else {
        rw.priorityPlayer = other;
      }
      break;
    }

    case 'RESOLVE_CHOICE': {
      const ch = state.pending as ChoicePromptState;
      state.pending = null;
      if (action.optionId !== null) {
        const opt = ch.options.find((o) => o.id === action.optionId)!;
        resolveChoiceOption(state, ch, opt);
      } else {
        if (ch.effectKey === 'deck_peek_pick') {
          finalizeDeckPeek(state, ch, null);
        } else {
          addLog(state, `${state.players[ch.player].name} recusou o efeito opcional de ${getCard(ch.sourceCardId).name}.`, 'neutral', ch.sourceCardId);
        }
      }
      recalculateContinuousModifiers(state);
      checkMatchEnd(state);
      pumpPromptQueue(state);
      break;
    }
  }

  return { state };
}

function resolveSpellActivation(
  state: GameState,
  player: PlayerId,
  handInstanceId: string,
  target: SpellTargetPayload
): void {
  const ps = state.players[player];
  const oppId = getOpponent(player);
  const opp = state.players[oppId];
  const idx = ps.hand.findIndex((c) => c.instanceId === handInstanceId);
  const [inst] = ps.hand.splice(idx, 1);
  const card = getCard(inst.cardId);
  state.spellsPlayed[player] += 1;

  // Equipment attachment (#07, #08, #34, #117)
  if (card.isEquipment) {
    const col = target.col ?? COLUMNS.find((c) => ps.monsters[c] !== null)!;
    const host = ps.monsters[col];
    if (!host) {
      sendToOwnerDiscard(state, inst);
      return;
    }
    const eq: AttachedEquipment = {
      ...inst,
      controllerId: player,
      attachedToInstanceId: host.instanceId,
      occupiesSpellZone: card.hasPermanentSeal,
    };
    host.attachedEquipment.push(eq);
    if (card.id === 7 || card.id === 117) {
      const bonus =
        card.id === 7
          ? getExperimentParam(state, 'c07_atk_bonus', 2)
          : getExperimentParam(state, 'c117_atk_bonus', 1);
      applyAtkModifier(
        state,
        player,
        host,
        {
          sourceInstanceId: eq.instanceId,
          sourceCardId: card.id,
          sourceOwnerId: player,
          value: bonus,
          scope: 'normal',
          duration: 'equipment',
          continuousEffectKey: `eq:${eq.instanceId}:atk`,
          label: `${card.name} (+${bonus})`,
        },
        player
      );
    }
    emitVisual(state, {
      eventType: 'equipment-attached',
      cardId: card.id,
      source: { player, zone: 'hand', instanceId: inst.instanceId },
      target: { player, zone: 'monster', col, instanceId: host.instanceId },
      result: `Anexado a ${getCard(host.cardId).name}`,
    });
    addLog(state, `${ps.name} equipou ${card.name} em ${getCard(host.cardId).name} (${colLabel(col)}).`, 'spell', card.id);
    recalculateContinuousModifiers(state);
    return;
  }

  // Permanent Spell occupying Spell Zone (#09, #22, #49, #50)
  if (card.subType === 'permanent_spell') {
    const col =
      target.col !== undefined && ps.spells[target.col] === null && !isSpellZoneLocked(state, player, target.col)
        ? target.col
        : COLUMNS.find((c) => ps.spells[c] === null && !isSpellZoneLocked(state, player, c))!;
    const sp: FieldSpell = {
      ...inst,
      controllerId: player,
      column: col,
    };
    ps.spells[col] = sp;
    emitVisual(state, {
      eventType: 'spell-activated',
      cardId: card.id,
      source: { player, zone: 'hand', instanceId: inst.instanceId },
      target: { player, zone: 'spell', col, instanceId: sp.instanceId },
      result: `Permanente na ${colLabel(col)}`,
    });
    addLog(state, `${ps.name} ativou ${card.name} na Zona de Magia (${colLabel(col)}).`, 'spell', card.id);
    recalculateContinuousModifiers(state);
    return;
  }

  // Instant Spells (go to discard after resolving, GDD §7.1)
  switch (card.id) {
    case 10: {
      // Desmontar Peça
      const perms = getAllPermanentTargets(state, oppId);
      if (perms.length === 0) {
        emitVisual(state, {
          eventType: 'spell-activated',
          cardId: 10,
          source: { player, zone: 'hand', instanceId: inst.instanceId },
          target: { player, zone: 'deck' },
          result: 'Sem alvo inimigo → compra 1 carta',
        });
        sendToOwnerDiscard(state, inst);
        addLog(state, `${ps.name} ativou Desmontar Peça (sem permanentes inimigas) e comprou 1 carta.`, 'spell', 10);
        drawCard(state, player, 'Desmontar Peça');
      } else {
        const chosen =
          perms.find((p) => p.instanceId === target.equipmentInstanceId || p.instanceId === target.targetInstanceId) ??
          (target.col !== undefined ? perms.find((p) => p.col === target.col) : undefined) ??
          perms[0];
        emitVisual(state, {
          eventType: 'spell-activated',
          cardId: 10,
          source: { player, zone: 'hand', instanceId: inst.instanceId },
          target: { player: oppId, zone: chosen.zone === 'spell' ? 'spell' : 'monster', col: chosen.col },
          result: `Destruiu ${getCard(chosen.cardId).name}`,
        });
        destroyPermanent(state, oppId, chosen.zone, chosen.col, chosen.instanceId, 'Desmontar Peça');
        sendToOwnerDiscard(state, inst);
      }
      break;
    }

    case 11: {
      // Reparo de Campo
      const eqCount = countEquippedMonsters(state, player);
      const heal = eqCount >= 2 ? 3 : 2;
      emitVisual(state, {
        eventType: 'spell-activated',
        cardId: 11,
        source: { player, zone: 'hand', instanceId: inst.instanceId },
        target: { player, zone: 'board' },
        value: heal,
        result: `+${heal} PV`,
      });
      changePv(state, player, heal, 11, 'Reparo de Campo');
      sendToOwnerDiscard(state, inst);
      break;
    }

    case 12: {
      // Falha de Têmpera: remove 1 active normal ATK modifier + suspend its source until end of turn
      const col = target.col ?? COLUMNS.find((c) => {
        const m = opp.monsters[c];
        return Boolean(m && hasNormalAtkModifier(m));
      })!;
      const em = opp.monsters[col];
      emitVisual(state, {
        eventType: 'spell-activated',
        cardId: 12,
        source: { player, zone: 'hand', instanceId: inst.instanceId },
        target: { player: oppId, zone: 'monster', col },
        result: 'Modificador removido e fonte silenciada',
      });
      const chosenMod = em ? pickNormalModifierToRemove(em, 'positive') : null;
      if (em && chosenMod) {
        // #30 Baluarte de Basalto NÃO bloqueia remoção/suspensão de bônus positivos
        removeAtkModifierById(em, chosenMod.id);
        const srcId = chosenMod.sourceInstanceId;
        if (!em.suspendedSourceIds.includes(srcId)) {
          em.suspendedSourceIds.push(srcId);
        }
        addLog(
          state,
          `Falha de Têmpera removeu ${chosenMod.label} de ${getCard(em.cardId).name} e suspendeu a fonte até o fim do turno.`,
          'spell',
          12
        );
      }
      sendToOwnerDiscard(state, inst);
      break;
    }

    case 19: {
      // Rajada Repulsora: Move opponent monster to any empty enemy column
      const fromCol =
        target.col ??
        COLUMNS.find((c) => {
          const m = opp.monsters[c];
          return m && !isProtectedFromEnemyMove(state, oppId, m);
        })!;
      const destCol = target.destCol ?? COLUMNS.find((c) => opp.monsters[c] === null)!;
      emitVisual(state, {
        eventType: 'spell-activated',
        cardId: 19,
        source: { player, zone: 'hand', instanceId: inst.instanceId },
        target: { player: oppId, zone: 'monster', col: fromCol },
        secondaryTarget: { player: oppId, zone: 'monster', col: destCol },
        result: `Mover ${colLabel(fromCol)} → ${colLabel(destCol)}`,
      });
      addLog(state, `${ps.name} ativou Rajada Repulsora.`, 'spell', 19);
      sendToOwnerDiscard(state, inst);
      initiateEffectMove(state, player, oppId, fromCol, destCol, 19);
      return;
    }

    case 20: {
      // Fagulha de Ruptura
      const dmg = getExperimentParam(state, 'c20_pv_damage', 2);
      emitVisual(state, {
        eventType: 'spell-activated',
        cardId: 20,
        source: { player, zone: 'hand', instanceId: inst.instanceId },
        target: { player: oppId, zone: 'board' },
        value: -dmg,
        result: `-${dmg} PV`,
      });
      if (dmg > 0) changePv(state, oppId, -dmg, 20, 'Fagulha de Ruptura');
      sendToOwnerDiscard(state, inst);
      break;
    }

    case 21: {
      // Fumaça Cegante: -2 ATK until end of turn on enemy monster
      const col = target.col ?? COLUMNS.find((c) => opp.monsters[c] !== null)!;
      const em = opp.monsters[col];
      const pen = -Math.abs(getExperimentParam(state, 'c21_atk_penalty', 2));
      emitVisual(state, {
        eventType: 'spell-activated',
        cardId: 21,
        source: { player, zone: 'hand', instanceId: inst.instanceId },
        target: { player: oppId, zone: 'monster', col },
        value: pen,
        result: `${pen} ATK até o fim do turno`,
      });
      addLog(state, `${ps.name} ativou Fumaça Cegante na ${colLabel(col)}.`, 'spell', 21);
      sendToOwnerDiscard(state, inst);
      if (em && pen < 0) {
        initiateNegativeModifier(
          state,
          player,
          oppId,
          em,
          inst.instanceId,
          21,
          pen,
          'end_of_turn',
          `Fumaça Cegante (${pen})`
        );
        return;
      }
      break;
    }

    case 23: {
      // Vento de Brasa: Swap Position between 2 occupied allied monsters
      const occupied = COLUMNS.filter((c) => ps.monsters[c] !== null);
      const cA = target.col ?? occupied[0];
      const cB = target.secondCol ?? occupied.find((c) => c !== cA)!;
      emitVisual(state, {
        eventType: 'spell-activated',
        cardId: 23,
        source: { player, zone: 'hand', instanceId: inst.instanceId },
        target: { player, zone: 'monster', col: cA },
        secondaryTarget: { player, zone: 'monster', col: cB },
        result: `Troca ${colLabel(cA)} ↔ ${colLabel(cB)}`,
      });
      executeSwapPosition(state, player, cA, cB, 'Vento de Brasa');
      sendToOwnerDiscard(state, inst);
      break;
    }

    case 24: {
      // Extinção de Chamas: destroy all Permanents & Equipment in chosen column on BOTH sides
      const col = target.col ?? COLUMNS.find((c) => columnHasAnyPermanent(state, c))!;
      emitVisual(state, {
        eventType: 'spell-activated',
        cardId: 24,
        source: { player, zone: 'hand', instanceId: inst.instanceId },
        target: { player: oppId, zone: 'spell', col },
        result: `Limpeza bilateral da ${colLabel(col)}`,
      });
      addLog(state, `${ps.name} ativou Extinção de Chamas na ${colLabel(col)}.`, 'spell', 24);
      for (const side of ['player', 'ai'] as PlayerId[]) {
        const sp = state.players[side].spells[col];
        if (sp) destroyPermanent(state, side, 'spell', col, sp.instanceId, 'Extinção de Chamas');
        const m = state.players[side].monsters[col];
        if (m) {
          for (const eq of [...m.attachedEquipment]) {
            destroyPermanent(state, side, 'equipment', col, eq.instanceId, 'Extinção de Chamas');
          }
        }
      }
      sendToOwnerDiscard(state, inst);
      break;
    }

    case 33: {
      // Tremor de Terra (nerf): escolhe 1 coluna; Invocações nessa coluna (ambos os lados) com ATK atual <= 3 recebem -1 ATK até o fim do turno
      const maxAtk = getExperimentParam(state, 'c33_max_target_atk', 3);
      const pen = -Math.abs(getExperimentParam(state, 'c33_atk_penalty', 1));
      const col = target.col ?? COLUMNS.find((c) => columnHasTremorTarget(state, c))!;
      emitVisual(state, {
        eventType: 'spell-activated',
        cardId: 33,
        source: { player, zone: 'hand', instanceId: inst.instanceId },
        target: { player: oppId, zone: 'monster', col },
        value: pen,
        result: `${pen} ATK (ATK ≤ ${maxAtk}) na ${colLabel(col)}`,
      });
      addLog(state, `${ps.name} ativou Tremor de Terra na ${colLabel(col)}.`, 'spell', 33);
      sendToOwnerDiscard(state, inst);
      const targets: Array<{ player: PlayerId; instanceId: string }> = [];
      for (const side of [state.activePlayer, getOpponent(state.activePlayer)]) {
        const m = state.players[side].monsters[col];
        if (m && getCurrentAtk(m, state) <= maxAtk) {
          targets.push({ player: side, instanceId: m.instanceId });
        }
      }
      if (targets.length > 0 && pen < 0) {
        const [first, ...rest] = targets;
        const fm = findMonsterById(state, first.instanceId);
        if (fm) {
          initiateNegativeModifier(
            state,
            player,
            fm.player,
            fm.monster,
            inst.instanceId,
            33,
            pen,
            'end_of_turn',
            `Tremor de Terra (${pen})`,
            rest
          );
          return;
        }
      }
      break;
    }

    case 35: {
      // Oferenda de Rocha
      ps.rockOfferingCharges += 1;
      emitVisual(state, {
        eventType: 'spell-activated',
        cardId: 35,
        source: { player, zone: 'hand', instanceId: inst.instanceId },
        target: { player, zone: 'board' },
        result: 'Perda de 2 PV do próximo Titã cancelada',
      });
      addLog(state, `${ps.name} ativou Oferenda de Rocha (próximo Titã de Obsidiana não custará 2 PV).`, 'spell', 35);
      sendToOwnerDiscard(state, inst);
      break;
    }

    case 36: {
      // Fratura Tectônica (nerf): suspend positive ATK mods of enemy monster (baseAtk <= 4) for its next combat this turn
      const maxBase = getExperimentParam(state, 'c36_max_base_atk', 4);
      const col =
        target.col ??
        COLUMNS.find((c) => {
          const m = opp.monsters[c];
          return Boolean(m && getEffectiveBaseAtk(state, m.cardId) <= maxBase && hasPositiveAtkModifier(m));
        })!;
      const em = opp.monsters[col];
      emitVisual(state, {
        eventType: 'spell-activated',
        cardId: 36,
        source: { player, zone: 'hand', instanceId: inst.instanceId },
        target: { player: oppId, zone: 'monster', col },
        result: 'Bônus de ATK suspensos no próximo combate',
      });
      if (em && getEffectiveBaseAtk(state, em.cardId) <= maxBase) {
        em.suspendPositiveNextCombat = true;
        addLog(
          state,
          `Fratura Tectônica suspendeu os bônus de ATK de ${getCard(em.cardId).name} no próximo combate deste turno.`,
          'spell',
          36
        );
      }
      sendToOwnerDiscard(state, inst);
      break;
    }

    case 51: {
      // Instinto de Matilha
      const bonus = getExperimentParam(state, 'c51_atk_bonus', 1);
      const col =
        target.col ??
        COLUMNS.find((c) => {
          const m = ps.monsters[c];
          return Boolean(m && getMonsterClass(getCard(m.cardId)) === 'Monstro');
        })!;
      const am = ps.monsters[col];
      emitVisual(state, {
        eventType: 'spell-activated',
        cardId: 51,
        source: { player, zone: 'hand', instanceId: inst.instanceId },
        target: { player, zone: 'monster', col },
        value: bonus,
        result: `+${bonus} ATK até o fim do turno`,
      });
      if (am && bonus > 0) {
        applyAtkModifier(
          state,
          player,
          am,
          {
            sourceInstanceId: inst.instanceId,
            sourceCardId: 51,
            sourceOwnerId: player,
            value: bonus,
            scope: 'normal',
            duration: 'end_of_turn',
            label: `Instinto de Matilha (+${bonus})`,
          },
          player
        );
        addLog(state, `Instinto de Matilha deu +${bonus} ATK a ${getCard(am.cardId).name}.`, 'spell', 51);
      }
      sendToOwnerDiscard(state, inst);
      break;
    }

    case 52: {
      // Troca de Trilha: Move allied monster to empty allied column (does NOT consume bonus action)
      const fromCol = target.col ?? COLUMNS.find((c) => ps.monsters[c] !== null)!;
      const destCol = target.destCol ?? COLUMNS.find((c) => ps.monsters[c] === null)!;
      emitVisual(state, {
        eventType: 'spell-activated',
        cardId: 52,
        source: { player, zone: 'hand', instanceId: inst.instanceId },
        target: { player, zone: 'monster', col: fromCol },
        secondaryTarget: { player, zone: 'monster', col: destCol },
        result: `Mover ${colLabel(fromCol)} → ${colLabel(destCol)}`,
      });
      sendToOwnerDiscard(state, inst);
      initiateEffectMove(state, player, player, fromCol, destCol, 52);
      return;
    }

    case 53: {
      // Dissipar Encanto: remove 1 active normal ATK modifier (continuous source NOT silenced beyond same resolution)
      const tp =
        target.targetPlayer ??
        (opp.monsters.some((m) => m && hasNormalAtkModifier(m)) ? oppId : player);
      const col =
        target.col ??
        COLUMNS.find((c) => {
          const m = state.players[tp].monsters[c];
          return Boolean(m && hasNormalAtkModifier(m));
        })!;
      const tm = state.players[tp].monsters[col];
      emitVisual(state, {
        eventType: 'spell-activated',
        cardId: 53,
        source: { player, zone: 'hand', instanceId: inst.instanceId },
        target: { player: tp, zone: 'monster', col },
        result: 'Modificador dissipado',
      });
      const chosenMod = tm ? pickNormalModifierToRemove(tm, tp === oppId ? 'positive' : 'negative') : null;
      if (tm && chosenMod) {
        // #30 Baluarte de Basalto NÃO bloqueia remoção de bônus positivos
        removeAtkModifierById(tm, chosenMod.id);
        tm.suppressedThisResolution.push(chosenMod.sourceInstanceId);
        addLog(state, `Dissipar Encanto removeu ${chosenMod.label} de ${getCard(tm.cardId).name}.`, 'spell', 53);
      }
      sendToOwnerDiscard(state, inst);
      // Do NOT clear suppressedThisResolution yet so continuous doesn't reapply inside same resolution!
      recalculateContinuousModifiers(state);
      checkMatchEnd(state);
      return;
    }

    case 54: {
      // Fôlego do Caçador: +2 PV if no allied Hero
      const heal = getExperimentParam(state, 'c54_pv_heal', 2);
      emitVisual(state, {
        eventType: 'spell-activated',
        cardId: 54,
        source: { player, zone: 'hand', instanceId: inst.instanceId },
        target: { player, zone: 'board' },
        value: heal,
        result: `+${heal} PV`,
      });
      if (heal > 0) changePv(state, player, heal, 54, 'Fôlego do Caçador');
      sendToOwnerDiscard(state, inst);
      break;
    }

    case 63: {
      // Quebra-Rocha: destroy opponent monster with current ATK >= 6 (opens response window for #91 Chamado de Volta!)
      const minAtk = getExperimentParam(state, 'c63_min_target_atk', 6);
      const col =
        target.col ?? COLUMNS.find((c) => opp.monsters[c] && getCurrentAtk(opp.monsters[c]!, state) >= minAtk)!;
      const em = opp.monsters[col];
      emitVisual(state, {
        eventType: 'spell-activated',
        cardId: 63,
        source: { player, zone: 'hand', instanceId: inst.instanceId },
        target: { player: oppId, zone: 'monster', col },
        result: em ? `Alvo: ${getCard(em.cardId).name}` : 'Sem alvo',
      });
      sendToOwnerDiscard(state, inst);
      if (em && getCurrentAtk(em, state) >= minAtk) {
        initiateEffectDestroyMonster(state, player, oppId, col, 63, 'Quebra-Rocha');
        return;
      }
      break;
    }

    case 75: {
      // Chamado da Forma: once/turn immediate transformation of eligible Miríades monster
      ps.usedChamadoDaFormaThisTurn = true;
      const col =
        target.col ??
        COLUMNS.find((c) => {
          const m = ps.monsters[c];
          if (!m) return false;
          const d = getCard(m.cardId);
          return (
            d.archetype === 'miriades' &&
            d.transformTargetCardId !== undefined &&
            isTransformConditionMet(state, player, m) &&
            findTransformCandidates(state, player, d.transformTargetCardId).length > 0
          );
        })!;
      const am = ps.monsters[col];
      emitVisual(state, {
        eventType: 'spell-activated',
        cardId: 75,
        source: { player, zone: 'hand', instanceId: inst.instanceId },
        target: { player, zone: 'monster', col },
        result: 'Chamado da Forma',
      });
      sendToOwnerDiscard(state, inst);
      if (am) {
        const markVid = am.cardId === 65;
        transformMonster(state, player, col, {
          reason: 'Chamado da Forma',
          sourceInstanceId: target.targetInstanceId,
          markVidralidaUsed: markVid,
        });
        return;
      }
      break;
    }

    case 89: {
      // Assobio de Reunião: special summon Companhia baseAtk<=3 from hand into vacated Companhia col (1x/turn)
      ps.usedAssobioReuniaoThisTurn = true;
      const openCols = (ps.companhiaLeftColsThisTurn ?? []).filter(
        (c) => ps.monsters[c] === null && !isColumnLockedForSummon(state, player, c)
      );
      const col = target.col !== undefined && openCols.includes(target.col) ? target.col : openCols[0];
      emitVisual(state, {
        eventType: 'spell-activated',
        cardId: 89,
        source: { player, zone: 'hand', instanceId: inst.instanceId },
        target: { player, zone: 'monster', col },
        result: `Reunião na ${colLabel(col)}`,
      });
      sendToOwnerDiscard(state, inst);
      const handMatches = ps.hand.filter((c) => {
        const d = getCard(c.cardId);
        return d.category === 'monster' && d.archetype === 'companhia' && getEffectiveBaseAtk(state, c.cardId) <= 3;
      });
      if (col !== undefined && handMatches.length > 0) {
        const explicit = target.targetInstanceId
          ? handMatches.find((h) => h.instanceId === target.targetInstanceId)
          : undefined;
        if (explicit || handMatches.length === 1) {
          const pick = explicit ?? handMatches[0];
          const hIdx = ps.hand.findIndex((h) => h.instanceId === pick.instanceId);
          if (hIdx !== -1) {
            const [summonInst] = ps.hand.splice(hIdx, 1);
            placeMonsterOnField(state, summonInst, player, player, col, true);
            return;
          }
        } else {
          enqueueChoice(state, {
            kind: 'choice',
            promptId: allocId(state, 'ch'),
            player,
            sourceCardId: 89,
            title: `Assobio de Reunião (${colLabel(col)})`,
            subtitle: `Escolha um monstro Companhia do Elo (ATK ≤ 3) para invocar especialmente na ${colLabel(col)}.`,
            optional: false,
            effectKey: 'asobio_summon_card',
            options: handMatches.map((h) => ({
              id: h.instanceId,
              label: `${getCard(h.cardId).name} (ATK ${getEffectiveBaseAtk(state, h.cardId)})`,
              cardId: h.cardId,
              instanceId: h.instanceId,
              col,
            })),
            context: { targetCol: col },
          });
        }
      }
      break;
    }

    case 112: {
      // Pó das Escamas: remove 1 negative ATK modifier from allied monster
      const col =
        target.col ?? COLUMNS.find((c) => ps.monsters[c] && hasNegativeAtkModifier(ps.monsters[c]!))!;
      const am = ps.monsters[col];
      emitVisual(state, {
        eventType: 'spell-activated',
        cardId: 112,
        source: { player, zone: 'hand', instanceId: inst.instanceId },
        target: { player, zone: 'monster', col },
        result: 'Penalidade removida',
      });
      if (am) {
        removeOneNegativeAtkModifier(state, player, am, 112, 'Pó das Escamas');
      }
      sendToOwnerDiscard(state, inst);
      break;
    }

    case 118: {
      // Sino de Retorno: mark allied monster to heal 1 PV if it leaves by destruction/sacrifice this turn
      const col = target.col ?? COLUMNS.find((c) => ps.monsters[c] !== null)!;
      const am = ps.monsters[col];
      emitVisual(state, {
        eventType: 'spell-activated',
        cardId: 118,
        source: { player, zone: 'hand', instanceId: inst.instanceId },
        target: { player, zone: 'monster', col },
        result: 'Sino vinculado (+1 PV ao sair)',
      });
      if (am) {
        am.healOnLeaveFieldThisTurn = true;
        addLog(
          state,
          `Sino de Retorno marcou ${getCard(am.cardId).name} (${colLabel(col)}): restaurará 1 PV se sair neste turno.`,
          'spell',
          118
        );
      }
      sendToOwnerDiscard(state, inst);
      break;
    }

    case 126: {
      // Pólen Revigorante: +1 ATK permanent modifier on allied monster
      const col = target.col ?? COLUMNS.find((c) => ps.monsters[c] !== null)!;
      const am = ps.monsters[col];
      emitVisual(state, {
        eventType: 'spell-activated',
        cardId: 126,
        source: { player, zone: 'hand', instanceId: inst.instanceId },
        target: { player, zone: 'monster', col },
        value: 1,
        result: '+1 ATK permanente',
      });
      if (am) {
        applyAtkModifier(
          state,
          player,
          am,
          {
            sourceInstanceId: inst.instanceId,
            sourceCardId: 126,
            sourceOwnerId: player,
            value: 1,
            scope: 'normal',
            duration: 'permanent',
            label: 'Pólen Revigorante (+1)',
          },
          player
        );
        addLog(state, `Pólen Revigorante concedeu +1 ATK permanente a ${getCard(am.cardId).name}.`, 'spell', 126);
      }
      sendToOwnerDiscard(state, inst);
      break;
    }

    // --- Expansão 150: resolução das 6 Magias Instantâneas (#139–#144) ---
    case 139: {
      // Recuperação da Bigorna
      emitVisual(state, {
        eventType: 'spell-activated',
        cardId: 139,
        source: { player, zone: 'hand', instanceId: inst.instanceId },
        target: { player, zone: 'discard' },
        result: 'Recuperar Equipamento de Ferrúneos',
      });
      sendToOwnerDiscard(state, inst);
      const equips = ps.discard.filter((c) => {
        const d = getCard(c.cardId);
        return d.isEquipment && d.archetype === 'ferruneos';
      });
      const explicit = target.targetInstanceId
        ? equips.find((e) => e.instanceId === target.targetInstanceId)
        : undefined;
      if (explicit || equips.length === 1) {
        const pick = explicit ?? equips[0];
        const dIdx = ps.discard.findIndex((c) => c.instanceId === pick.instanceId);
        if (dIdx !== -1) {
          const [recovered] = ps.discard.splice(dIdx, 1);
          recovered.controllerId = player;
          ps.hand.push(recovered);
          emitVisual(state, {
            eventType: 'card-returned',
            cardId: recovered.cardId,
            source: { player, zone: 'discard', instanceId: recovered.instanceId },
            target: { player, zone: 'hand', instanceId: recovered.instanceId },
            result: 'Recuperado por Recuperação da Bigorna',
          });
          addLog(
            state,
            `Recuperação da Bigorna devolveu ${getCard(recovered.cardId).name} do descarte à mão de ${ps.name}.`,
            'spell',
            139
          );
        }
      } else if (equips.length > 1) {
        enqueueChoice(state, {
          kind: 'choice',
          promptId: allocId(state, 'ch'),
          player,
          sourceCardId: 139,
          title: 'Recuperação da Bigorna',
          subtitle: 'Escolha 1 Equipamento de Ferrúneos no seu descarte para devolver à mão.',
          optional: false,
          effectKey: 'recover_ferruneos_equip',
          options: equips.map((ci) => ({
            id: ci.instanceId,
            label: getCard(ci.cardId).name,
            description: getCard(ci.cardId).roleSummary,
            cardId: ci.cardId,
            instanceId: ci.instanceId,
          })),
        });
      }
      break;
    }

    case 140: {
      // Fôlego da Última Brasa: heal 2 PV (or 3 if controlling #22 Pira with 2+ counters)
      const minPira = getExperimentParam(state, 'c140_pira_min_counters', 2);
      const baseHeal = getExperimentParam(state, 'c140_pv_heal_base', 2);
      const piraHeal = getExperimentParam(state, 'c140_pv_heal_pira', 3);
      const hasMaturePira = ps.spells.some((sp) => sp !== null && sp.cardId === 22 && getCounterCount(sp, 'ash') >= minPira);
      const heal = hasMaturePira ? piraHeal : baseHeal;
      emitVisual(state, {
        eventType: 'spell-activated',
        cardId: 140,
        source: { player, zone: 'hand', instanceId: inst.instanceId },
        target: { player, zone: 'board' },
        value: heal,
        result: `+${heal} PV`,
      });
      if (heal > 0) changePv(state, player, heal, 140, 'Fôlego da Última Brasa');
      sendToOwnerDiscard(state, inst);
      break;
    }

    case 141: {
      // Ressonância das Fendas: look at top 2; keep 1 on top, send other to bottom
      emitVisual(state, {
        eventType: 'spell-activated',
        cardId: 141,
        source: { player, zone: 'hand', instanceId: inst.instanceId },
        target: { player, zone: 'deck' },
        result: 'Prever 2 cartas do topo',
      });
      addLog(state, `${ps.name} ativou Ressonância das Fendas.`, 'spell', 141);
      sendToOwnerDiscard(state, inst);
      if (ps.deck.length >= 2) {
        const first = ps.deck[0];
        const second = ps.deck[1];
        enqueueChoice(state, {
          kind: 'choice',
          promptId: allocId(state, 'ch'),
          player,
          sourceCardId: 141,
          title: 'Ressonância das Fendas — Topo do Deck',
          subtitle: 'Escolha qual carta permanece no topo; a outra irá para o fundo do deck.',
          optional: false,
          effectKey: 'gralha_order',
          options: [
            {
              id: 'keep_first',
              label: `Manter ${getCard(first.cardId).name} no topo`,
              description: `${getCard(second.cardId).name} vai para o fundo`,
              cardId: first.cardId,
            },
            {
              id: 'keep_second',
              label: `Manter ${getCard(second.cardId).name} no topo`,
              description: `${getCard(first.cardId).name} vai para o fundo`,
              cardId: second.cardId,
            },
          ],
        });
      }
      break;
    }

    case 142: {
      // Instinto de Adaptação: +2 combat ATK on allied Miríades baseAtk <= 3
      const maxBase = getExperimentParam(state, 'c142_max_base_atk', 3);
      const bonus = getExperimentParam(state, 'c142_combat_bonus', 2);
      const col =
        target.col ??
        COLUMNS.find((c) => {
          const m = ps.monsters[c];
          if (!m) return false;
          const d = getCard(m.cardId);
          return d.archetype === 'miriades' && getEffectiveBaseAtk(state, m.cardId) <= maxBase;
        })!;
      const am = ps.monsters[col];
      emitVisual(state, {
        eventType: 'spell-activated',
        cardId: 142,
        source: { player, zone: 'hand', instanceId: inst.instanceId },
        target: { player, zone: 'monster', col },
        value: bonus,
        result: `+${bonus} ATK no próximo combate`,
      });
      if (am && bonus > 0) {
        applyAtkModifier(
          state,
          player,
          am,
          {
            sourceInstanceId: inst.instanceId,
            sourceCardId: 142,
            sourceOwnerId: player,
            value: bonus,
            scope: 'combat',
            duration: 'next_combat',
            label: `Instinto de Adaptação (+${bonus})`,
          },
          player,
          { emitVisual: false }
        );
        emitVisual(state, {
          eventType: 'atk-changed',
          cardId: 142,
          target: { player, zone: 'monster', col, instanceId: am.instanceId },
          value: bonus,
          result: `Instinto de Adaptação (+${bonus} combate)`,
        });
        addLog(
          state,
          `Instinto de Adaptação concedeu +${bonus} ATK no próximo combate a ${getCard(am.cardId).name} (${colLabel(col)}).`,
          'spell',
          142
        );
      }
      sendToOwnerDiscard(state, inst);
      break;
    }

    case 143: {
      // Chamado da Caravana: Vasculhe 3 para uma Invocação Companhia do Elo
      const peekCount = getExperimentParam(state, 'c143_peek_count', 3);
      emitVisual(state, {
        eventType: 'spell-activated',
        cardId: 143,
        source: { player, zone: 'hand', instanceId: inst.instanceId },
        target: { player, zone: 'deck' },
        result: `Vasculhe ${peekCount} (Companhia)`,
      });
      sendToOwnerDiscard(state, inst);
      queueDeckPeekPick(
        state,
        player,
        143,
        peekCount,
        (c) => c.category === 'monster' && c.archetype === 'companhia',
        'Invocação Companhia do Elo'
      );
      break;
    }

    case 144: {
      // Pulso do Dossel: -1 growth counter on allied Tree (2+) -> +2 next combat ATK on allied Seiva same/adj col
      const minC = getExperimentParam(state, 'c144_tree_min_counters', 2);
      const bonus = getExperimentParam(state, 'c144_combat_bonus', 2);
      let treeCol = target.col;
      if (treeCol === undefined) {
        treeCol = COLUMNS.find((tc) => {
          const sp = ps.spells[tc];
          if (!sp || !isTreeSpell(sp.cardId) || getCounterCount(sp, 'growth') < minC) return false;
          return COLUMNS.some((mc) => {
            if (mc !== tc && !isAdjacent(mc, tc)) return false;
            const m = ps.monsters[mc];
            return Boolean(m && getCard(m.cardId).archetype === 'seiva');
          });
        })!;
      }
      let allyCol = target.secondCol;
      if (allyCol === undefined) {
        allyCol = COLUMNS.find((mc) => {
          if (mc !== treeCol && !isAdjacent(mc, treeCol!)) return false;
          const m = ps.monsters[mc];
          return Boolean(m && getCard(m.cardId).archetype === 'seiva');
        })!;
      }
      const sp = ps.spells[treeCol];
      const am = ps.monsters[allyCol];
      emitVisual(state, {
        eventType: 'spell-activated',
        cardId: 144,
        source: { player, zone: 'hand', instanceId: inst.instanceId },
        target: { player, zone: 'spell', col: treeCol },
        secondaryTarget: { player, zone: 'monster', col: allyCol },
        value: bonus,
        result: `-1 Cresc. → +${bonus} ATK combate`,
      });
      if (sp && isTreeSpell(sp.cardId) && getCounterCount(sp, 'growth') >= minC && am) {
        const { next: afterGrowth } = removeCounter(sp, 'growth', 1);
        const maxC = getCounterLimit(sp.cardId, 'growth') ?? 3;
        emitVisual(state, {
          eventType: 'counter-added',
          cardId: sp.cardId,
          target: { player, zone: 'spell', col: treeCol, instanceId: sp.instanceId },
          value: afterGrowth,
          result: `Cresc.: ${afterGrowth}/${maxC}`,
        });
        if (bonus > 0) {
          applyAtkModifier(
            state,
            player,
            am,
            {
              sourceInstanceId: inst.instanceId,
              sourceCardId: 144,
              sourceOwnerId: player,
              value: bonus,
              scope: 'combat',
              duration: 'next_combat',
              label: `Pulso do Dossel (+${bonus})`,
            },
            player,
            { emitVisual: false }
          );
          emitVisual(state, {
            eventType: 'atk-changed',
            cardId: 144,
            target: { player, zone: 'monster', col: allyCol, instanceId: am.instanceId },
            value: bonus,
            result: `Pulso do Dossel (+${bonus} combate)`,
          });
        }
        addLog(
          state,
          `Pulso do Dossel removeu 1 marcador de ${getCard(sp.cardId).name} (${colLabel(treeCol)}) e deu +${bonus} ATK no próximo combate a ${getCard(am.cardId).name} (${colLabel(allyCol)}).`,
          'spell',
          144
        );
      }
      sendToOwnerDiscard(state, inst);
      break;
    }
  }

  recalculateContinuousModifiers(state);
  checkMatchEnd(state);
  pumpPromptQueue(state);
}

function resolveChoiceOption(
  state: GameState,
  ch: ChoicePromptState,
  opt: ChoiceOption
): void {
  const ps = state.players[ch.player];
  const oppId = getOpponent(ch.player);
  const opp = state.players[oppId];

  switch (ch.effectKey) {
    case 'colosso_equip': {
      const hostId = ch.context?.hostInstanceId as string;
      const found = findMonsterById(state, hostId);
      const deckIdx = ps.deck.findIndex((c) => c.instanceId === opt.instanceId);
      if (found && deckIdx !== -1) {
        const [eqInst] = ps.deck.splice(deckIdx, 1);
        shuffleInPlace(state, ps.deck);
        emitVisual(state, {
          eventType: 'deck-shuffled',
          cardId: 1,
          target: { player: ch.player, zone: 'deck' },
          result: 'Deck embaralhado',
        });
        const eq: AttachedEquipment = {
          ...eqInst,
          controllerId: found.player,
          attachedToInstanceId: found.monster.instanceId,
          occupiesSpellZone: false,
        };
        found.monster.attachedEquipment.push(eq);
        if (eq.cardId === 7) {
          const bonus7 = getExperimentParam(state, 'c07_atk_bonus', 2);
          applyAtkModifier(
            state,
            found.player,
            found.monster,
            {
              sourceInstanceId: eq.instanceId,
              sourceCardId: 7,
              sourceOwnerId: found.player,
              value: bonus7,
              scope: 'normal',
              duration: 'equipment',
              continuousEffectKey: `eq:${eq.instanceId}:atk`,
              label: `Lâmina Rubra (+${bonus7})`,
            },
            ch.player
          );
        }
        emitVisual(state, {
          eventType: 'equipment-attached',
          cardId: eq.cardId,
          source: { player: ch.player, zone: 'deck' },
          target: { player: found.player, zone: 'monster', col: found.col, instanceId: found.monster.instanceId },
          result: `Anexado via Colosso da Bigorna`,
        });
        addLog(state, `Colosso da Bigorna equipou ${getCard(eq.cardId).name} diretamente do deck.`, 'spell', 1);
      }
      break;
    }

    case 'mestre_search': {
      const idx = ps.deck.findIndex((c) => c.instanceId === opt.instanceId);
      if (idx !== -1) {
        const [found] = ps.deck.splice(idx, 1);
        ps.hand.push(found);
        emitVisual(state, {
          eventType: 'card-drawn',
          cardId: found.cardId,
          source: { player: ch.player, zone: 'deck', instanceId: found.instanceId },
          target: { player: ch.player, zone: 'hand', instanceId: found.instanceId },
          result: 'Busca: Mestre da Forja',
        });
        shuffleInPlace(state, ps.deck);
        emitVisual(state, {
          eventType: 'deck-shuffled',
          cardId: 2,
          target: { player: ch.player, zone: 'deck' },
          result: 'Deck embaralhado',
        });
        addLog(state, `Mestre da Forja adicionou ${getCard(found.cardId).name} à mão e embaralhou o deck.`, 'spell', 2);
      }
      break;
    }

    case 'aprendiz_damage': {
      changePv(state, oppId, -1, 5, 'Aprendiz da Bigorna');
      break;
    }

    case 'cao_move_target': {
      const fromCol = opt.col!;
      const adjEmpty = COLUMNS.filter((c) => isAdjacent(c, fromCol) && opp.monsters[c] === null);
      if (adjEmpty.length === 1) {
        initiateEffectMove(state, ch.player, oppId, fromCol, adjEmpty[0], 15);
      } else if (adjEmpty.length > 1) {
        enqueueChoice(state, {
          kind: 'choice',
          promptId: allocId(state, 'ch'),
          player: ch.player,
          sourceCardId: 15,
          title: 'Cão de Fuligem — Escolher Destino',
          subtitle: `Para qual coluna adjacente mover ${opt.label}?`,
          optional: false,
          effectKey: 'cao_move_dest',
          options: adjEmpty.map((c) => ({
            id: `${c}`,
            label: colLabel(c),
            col: c,
          })),
          context: { fromCol },
        });
      }
      break;
    }

    case 'cao_move_dest': {
      const fromCol = ch.context?.fromCol as ColumnIndex;
      initiateEffectMove(state, ch.player, oppId, fromCol, opt.col!, 15);
      break;
    }

    case 'rastreador_move_dest': {
      const fromCol = ch.context?.fromCol as ColumnIndex;
      initiateEffectMove(state, ch.player, ch.player, fromCol, opt.col!, 17);
      break;
    }

    case 'arauto_destroy_perm': {
      destroyPermanent(state, ch.player, opt.zone as 'spell' | 'equipment', opt.col!, opt.instanceId!, 'Arauto da Cinza');
      break;
    }

    case 'tita_opponent_summon_card': {
      const emptyCols = COLUMNS.filter(
        (c) => ps.monsters[c] === null && !isColumnLockedForSummon(state, ch.player, c)
      );
      if (emptyCols.length === 1) {
        const idx = ps.hand.findIndex((c) => c.instanceId === opt.instanceId);
        if (idx !== -1) {
          const [inst] = ps.hand.splice(idx, 1);
          placeMonsterOnField(state, inst, ch.player, ch.player, emptyCols[0], true);
        }
      } else if (emptyCols.length > 1) {
        enqueueChoice(state, {
          kind: 'choice',
          promptId: allocId(state, 'ch'),
          player: ch.player,
          sourceCardId: 25,
          title: 'Escolher Coluna da Invocação Especial',
          subtitle: `Onde invocar ${getCard(opt.cardId!).name}?`,
          optional: false,
          effectKey: 'tita_opponent_summon_col',
          options: emptyCols.map((c) => ({ id: `${c}`, label: colLabel(c), col: c })),
          context: { handInstanceId: opt.instanceId },
        });
      }
      break;
    }

    case 'tita_opponent_summon_col': {
      const handId = ch.context?.handInstanceId as string;
      const idx = ps.hand.findIndex((c) => c.instanceId === handId);
      if (idx !== -1 && ps.monsters[opt.col!] === null) {
        const [inst] = ps.hand.splice(idx, 1);
        placeMonsterOnField(state, inst, ch.player, ch.player, opt.col!, true);
      }
      break;
    }

    case 'devorador_destroy_perm': {
      destroyPermanent(state, oppId, opt.zone as 'spell' | 'equipment', opt.col!, opt.instanceId!, 'Devorador de Pedra');
      break;
    }

    case 'arauto_sismico_swap': {
      executeSwapPosition(state, ch.player, opt.col!, opt.secondaryCol!, 'Arauto Sísmico');
      break;
    }

    case 'vibora_debuff': {
      const found = findMonsterById(state, opt.instanceId!);
      const sourceInstanceId = ch.context?.sourceInstanceId as string;
      if (found) {
        initiateNegativeModifier(
          state,
          ch.player,
          found.player,
          found.monster,
          sourceInstanceId,
          40,
          -1,
          'end_of_turn',
          'Víbora da Fenda (-1)'
        );
      }
      break;
    }

    case 'coruja_order': {
      if (opt.id === 'swap' && ps.deck.length >= 2) {
        const tmp = ps.deck[0];
        ps.deck[0] = ps.deck[1];
        ps.deck[1] = tmp;
      }
      drawCard(state, ch.player, 'Coruja Vigia');
      break;
    }

    case 'falcao_column': {
      if (columnHasAlliedPermanent(state, oppId, opt.col!)) {
        drawCard(state, ch.player, 'Falcão Batedor');
      }
      break;
    }

    // --- Expansão 126 choice resolvers ---
    case 'transform_choice': {
      const srcId = ch.context?.sourceInstanceId as string;
      const found = findMonsterById(state, srcId);
      const reason = (ch.context?.reason as string) ?? 'transformação';
      const markVid = Boolean(ch.context?.markVidralidaUsed);
      if (found && found.player === ch.player) {
        if (markVid && ps.usedVidralidaTransformInMatch) break;
        transformMonster(state, ch.player, found.col, {
          sourceZone: opt.zone === 'deck' ? 'deck' : 'hand',
          sourceInstanceId: opt.instanceId,
          reason,
          markVidralidaUsed: markVid,
        });
      }
      break;
    }

    case 'remove_neg_mod': {
      const found = findMonsterById(state, opt.instanceId!);
      const srcCardId = (ch.context?.sourceCardId as number) ?? ch.sourceCardId;
      const reason = (ch.context?.reason as string) ?? getCard(srcCardId).name;
      if (found && found.player === ch.player) {
        removeOneNegativeAtkModifier(state, ch.player, found.monster, srcCardId, reason);
      }
      break;
    }

    case 'grifo_correntes_lock': {
      const found = findMonsterById(state, opt.instanceId!);
      if (found) {
        found.monster.cannotVoluntaryMoveThisTurn = true;
        addLog(
          state,
          `Grifo das Correntes impediu Mover voluntário de ${getCard(found.monster.cardId).name} até o fim do turno.`,
          'summon',
          70
        );
      }
      break;
    }

    case 'quimera_debuff_1': {
      const sourceInstanceId = (ch.context?.sourceInstanceId as string) ?? ch.promptId;
      const remaining = COLUMNS.map((c) => ({ col: c, m: opp.monsters[c] })).filter(
        (x): x is { col: ColumnIndex; m: FieldMonster } =>
          Boolean(x.m && x.m.instanceId !== opt.instanceId)
      );
      if (remaining.length > 0) {
        state.promptQueue.unshift({
          kind: 'choice',
          promptId: allocId(state, 'ch'),
          player: ch.player,
          sourceCardId: 71,
          title: 'Quimera das Muitas Formas (2/2)',
          subtitle: 'Você pode escolher um segundo monstro adversário para receber -1 ATK no próximo combate.',
          optional: true,
          effectKey: 'quimera_debuff_2',
          options: remaining.map(({ col: oc, m: om }) => ({
            id: om.instanceId,
            label: `${getCard(om.cardId).name} (${colLabel(oc)}, ATK ${getCurrentAtk(om, state)})`,
            cardId: om.cardId,
            instanceId: om.instanceId,
            col: oc,
          })),
          context: { sourceInstanceId },
        });
      }
      const found = findMonsterById(state, opt.instanceId!);
      if (found) {
        initiateNegativeModifier(
          state,
          ch.player,
          found.player,
          found.monster,
          sourceInstanceId,
          71,
          -1,
          'end_of_turn',
          'Quimera das Muitas Formas (-1)',
          undefined,
          { modScope: 'combat', currentCombatOnly: true }
        );
      }
      break;
    }

    case 'quimera_debuff_2': {
      const sourceInstanceId = (ch.context?.sourceInstanceId as string) ?? ch.promptId;
      const found = findMonsterById(state, opt.instanceId!);
      if (found) {
        initiateNegativeModifier(
          state,
          ch.player,
          found.player,
          found.monster,
          sourceInstanceId,
          71,
          -1,
          'end_of_turn',
          'Quimera das Muitas Formas (-1)',
          undefined,
          { modScope: 'combat', currentCombatOnly: true }
        );
      }
      break;
    }

    case 'quimera_swap': {
      if (opt.col !== undefined && opt.secondaryCol !== undefined) {
        executeSwapPosition(state, ch.player, opt.col, opt.secondaryCol, 'Quimera das Muitas Formas');
      }
      break;
    }

    case 'deck_peek_pick': {
      finalizeDeckPeek(state, ch, opt.instanceId ?? null);
      break;
    }

    case 'scry_top_one': {
      if (ps.deck.length >= 1) {
        const top = ps.deck[0];
        if (opt.id === 'bottom') {
          ps.deck.shift();
          ps.deck.push(top);
          addLog(
            state,
            `${getCard(ch.sourceCardId).name}: ${ps.name} colocou a carta do topo no fundo do deck.`,
            'neutral',
            ch.sourceCardId
          );
        } else {
          addLog(
            state,
            `${getCard(ch.sourceCardId).name}: ${ps.name} manteve a carta no topo do deck.`,
            'neutral',
            ch.sourceCardId
          );
        }
      }
      break;
    }

    case 'gralha_order': {
      if (ps.deck.length >= 2) {
        if (opt.id === 'keep_first') {
          const second = ps.deck.splice(1, 1)[0];
          ps.deck.push(second);
        } else {
          const first = ps.deck.shift()!;
          ps.deck.push(first);
        }
        addLog(
          state,
          `${getCard(ch.sourceCardId).name} manteve 1 carta no topo e enviou a outra ao fundo.`,
          'neutral',
          ch.sourceCardId
        );
      }
      break;
    }

    case 'mestre_lacos_choice': {
      if (opt.id === 'heal') {
        changePv(state, ch.player, 1, 78, 'Mestre dos Laços');
      } else if (opt.instanceId) {
        const found = findMonsterById(state, opt.instanceId);
        if (found && found.player === ch.player) {
          applyAtkModifier(
            state,
            ch.player,
            found.monster,
            {
              sourceInstanceId: (ch.context?.sourceInstanceId as string) ?? `mestre-lacos-${ch.promptId}`,
              sourceCardId: 78,
              sourceOwnerId: ch.player,
              value: 1,
              scope: 'combat',
              duration: 'next_combat',
              label: 'Mestre dos Laços (+1)',
            },
            ch.player,
            { emitVisual: false }
          );
          addLog(
            state,
            `Mestre dos Laços concedeu +1 ATK no próximo combate a ${getCard(found.monster.cardId).name}.`,
            'summon',
            78
          );
        }
      }
      break;
    }

    case 'domadora_buff': {
      const found = findMonsterById(state, opt.instanceId!);
      if (found && found.player === ch.player) {
        applyAtkModifier(
          state,
          ch.player,
          found.monster,
          {
            sourceInstanceId: (ch.context?.sourceInstanceId as string) ?? `domadora-${ch.promptId}`,
            sourceCardId: 79,
            sourceOwnerId: ch.player,
            value: 1,
            scope: 'combat',
            duration: 'next_combat',
            label: 'Domadora das Trilhas (+1)',
          },
          ch.player,
          { emitVisual: false }
        );
        addLog(
          state,
          `Domadora das Trilhas concedeu +1 ATK no próximo combate a ${getCard(found.monster.cardId).name}.`,
          'summon',
          79
        );
      }
      break;
    }

    case 'move_protect_ally': {
      const found = findMonsterById(state, opt.instanceId!);
      const srcId = (ch.context?.sourceCardId as number) ?? ch.sourceCardId;
      if (found && found.player === ch.player) {
        found.monster.moveProtectedUntilNextActionOf = ch.player;
        addLog(
          state,
          `${getCard(srcId).name} protegeu ${getCard(found.monster.cardId).name} contra Mover inimigo até sua próxima Fase de Ação.`,
          'summon',
          srcId
        );
      }
      break;
    }

    case 'cao_rastro_take': {
      if (ps.deck.length >= 1 && ps.deck[0].instanceId === opt.instanceId) {
        const [taken] = ps.deck.splice(0, 1);
        taken.controllerId = ch.player;
        ps.hand.push(taken);
        addLog(state, `Cão de Rastro adicionou ${getCard(taken.cardId).name} à mão.`, 'neutral', 82);
      }
      break;
    }

    case 'grifo_carga_swap': {
      const grifoId = ch.context?.grifoInstanceId as string;
      const allyId = ch.context?.allyInstanceId as string;
      const gFound = findMonsterById(state, grifoId);
      const aFound = findMonsterById(state, allyId);
      if (
        gFound &&
        aFound &&
        gFound.player === ch.player &&
        aFound.player === ch.player &&
        !gFound.monster.usedOncePerTurn &&
        isAdjacent(gFound.col, aFound.col)
      ) {
        gFound.monster.usedOncePerTurn = true;
        executeSwapPosition(state, ch.player, gFound.col, aFound.col, 'Grifo de Carga');
      }
      break;
    }

    case 'salamandra_return_eq': {
      const salId = ch.context?.salamandraInstanceId as string;
      const host = opt.col !== undefined ? ps.monsters[opt.col] : null;
      if (host && opt.instanceId) {
        const eIdx = host.attachedEquipment.findIndex((e) => e.instanceId === opt.instanceId);
        if (eIdx !== -1) {
          const [eq] = host.attachedEquipment.splice(eIdx, 1);
          if (eq.occupiesSpellZone && ps.spells[opt.col!]?.instanceId === eq.instanceId) {
            ps.spells[opt.col!] = null;
          }
          removeModifiersBySource(host, eq.instanceId);
          state.players[eq.ownerId].hand.push({
            instanceId: eq.instanceId,
            cardId: eq.cardId,
            ownerId: eq.ownerId,
            controllerId: eq.ownerId,
          });
          emitVisual(state, {
            eventType: 'card-returned',
            cardId: eq.cardId,
            source: { player: ch.player, zone: 'monster', col: opt.col, instanceId: eq.instanceId },
            target: { player: eq.ownerId, zone: 'hand', instanceId: eq.instanceId },
            result: 'Equipamento devolvido à mão',
          });
          const sFound = findMonsterById(state, salId);
          if (sFound && sFound.player === ch.player) {
            applyAtkModifier(
              state,
              ch.player,
              sFound.monster,
              {
                sourceInstanceId: salId,
                sourceCardId: 85,
                sourceOwnerId: ch.player,
                value: 1,
                scope: 'combat',
                duration: 'next_combat',
                label: 'Salamandra de Braseiro (+1)',
              },
              ch.player,
              { emitVisual: false }
            );
          }
          addLog(
            state,
            `Salamandra de Braseiro devolveu ${getCard(eq.cardId).name} à mão e ganhou +1 ATK no próximo combate.`,
            'summon',
            85
          );
        }
      }
      break;
    }

    case 'raposa_sela_move': {
      const destCol = ch.context?.destCol as ColumnIndex;
      const found = opt.instanceId ? findMonsterById(state, opt.instanceId) : null;
      if (
        found &&
        found.player === ch.player &&
        isAdjacent(found.col, destCol) &&
        ps.monsters[destCol] === null
      ) {
        executeRawMove(state, ch.player, found.col, destCol, ch.player, 'Raposa de Sela');
      }
      break;
    }

    case 'patio_buff': {
      const found = opt.instanceId ? findMonsterById(state, opt.instanceId) : null;
      if (found && found.player === ch.player) {
        applyAtkModifier(
          state,
          ch.player,
          found.monster,
          {
            sourceInstanceId: (ch.context?.sourceInstanceId as string) ?? `patio-${ch.promptId}`,
            sourceCardId: 88,
            sourceOwnerId: ch.player,
            value: 1,
            scope: 'combat',
            duration: 'next_combat',
            label: 'Pátio dos Companheiros (+1)',
          },
          ch.player,
          { emitVisual: false }
        );
        addLog(
          state,
          `Pátio dos Companheiros concedeu +1 ATK no próximo combate a ${getCard(found.monster.cardId).name}.`,
          'spell',
          88
        );
      }
      break;
    }

    case 'asobio_summon_card':
    case 'estabulo_summon': {
      const targetCol = ch.context?.targetCol as ColumnIndex;
      const hIdx = ps.hand.findIndex((c) => c.instanceId === opt.instanceId);
      if (
        hIdx !== -1 &&
        targetCol !== undefined &&
        ps.monsters[targetCol] === null &&
        !isColumnLockedForSummon(state, ch.player, targetCol)
      ) {
        const [summonInst] = ps.hand.splice(hIdx, 1);
        placeMonsterOnField(state, summonInst, ch.player, ch.player, targetCol, true);
      }
      break;
    }

    case 'texugo_recover': {
      if (ps.usedTexugoRecoveryThisTurn) break;
      const dIdx = ps.discard.findIndex((c) => c.instanceId === opt.instanceId);
      if (dIdx !== -1) {
        const [recovered] = ps.discard.splice(dIdx, 1);
        recovered.controllerId = ch.player;
        ps.hand.push(recovered);
        ps.usedTexugoRecoveryThisTurn = true;
        emitVisual(state, {
          eventType: 'card-returned',
          cardId: recovered.cardId,
          source: { player: ch.player, zone: 'discard', instanceId: recovered.instanceId },
          target: { player: ch.player, zone: 'hand', instanceId: recovered.instanceId },
          result: 'Recuperada por Texugo de Alforje',
        });
        addLog(
          state,
          `Texugo de Alforje devolveu ${getCard(recovered.cardId).name} do descarte à mão.`,
          'neutral',
          114
        );
      }
      break;
    }

    case 'cavalo_bruma_swap': {
      const horseId = ch.context?.horseInstanceId as string;
      const hFound = findMonsterById(state, horseId);
      if (
        hFound &&
        hFound.player === ch.player &&
        opt.col !== undefined &&
        isAdjacent(hFound.col, opt.col) &&
        ps.monsters[opt.col] !== null
      ) {
        executeSwapPosition(state, ch.player, hFound.col, opt.col, 'Cavalo da Bruma');
      }
      break;
    }

    case 'combat_death_buff': {
      const found = opt.instanceId ? findMonsterById(state, opt.instanceId) : null;
      const srcId = (ch.context?.sourceCardId as number) ?? ch.sourceCardId;
      const val = typeof ch.context?.value === 'number' ? ch.context.value : 1;
      const label = (ch.context?.label as string) ?? `${getCard(srcId).name} (+${val})`;
      if (found && found.player === ch.player && val > 0) {
        applyAtkModifier(
          state,
          ch.player,
          found.monster,
          {
            sourceInstanceId: (ch.context?.sourceInstanceId as string) ?? `death-${srcId}-${ch.promptId}`,
            sourceCardId: srcId,
            sourceOwnerId: ch.player,
            value: val,
            scope: 'combat',
            duration: 'next_combat',
            label,
          },
          ch.player,
          { emitVisual: false }
        );
        addLog(
          state,
          `${getCard(srcId).name} concedeu +${val} ATK no próximo combate a ${getCard(found.monster.cardId).name}.`,
          'combat',
          srcId
        );
      }
      break;
    }

    case 'tree_growth_pick': {
      const srcId = (ch.context?.sourceCardId as number) ?? ch.sourceCardId;
      const reason = (ch.context?.reason as string) ?? getCard(srcId).name;
      if (opt.col !== undefined) {
        addGrowthCounter(state, ch.player, opt.col, 1, srcId, reason);
      }
      break;
    }

    case 'dama_lua_debuff': {
      const sourceInstanceId = (ch.context?.sourceInstanceId as string) ?? ch.promptId;
      const found = opt.instanceId ? findMonsterById(state, opt.instanceId) : null;
      if (found) {
        initiateNegativeModifier(
          state,
          ch.player,
          found.player,
          found.monster,
          sourceInstanceId,
          99,
          -1,
          'end_of_turn',
          'Dama da Lua em Flor (-1)',
          undefined,
          { modScope: 'combat', currentCombatOnly: true }
        );
      }
      break;
    }

    case 'arqueiro_desperta_debuff': {
      const sourceInstanceId = (ch.context?.sourceInstanceId as string) ?? ch.promptId;
      const found = opt.instanceId ? findMonsterById(state, opt.instanceId) : null;
      if (found) {
        initiateNegativeModifier(
          state,
          ch.player,
          found.player,
          found.monster,
          sourceInstanceId,
          134,
          -1,
          'end_of_turn',
          'Arqueiro da Forma Desperta (-1)',
          undefined,
          { modScope: 'combat', currentCombatOnly: true }
        );
      }
      break;
    }

    case 'batedor_caravana_swap': {
      const scoutId = ch.context?.scoutInstanceId as string | undefined;
      const sFound = scoutId ? findMonsterById(state, scoutId) : null;
      const fromCol = sFound && sFound.player === ch.player ? sFound.col : opt.col;
      const toCol = opt.secondaryCol;
      if (
        fromCol !== undefined &&
        toCol !== undefined &&
        isAdjacent(fromCol, toCol) &&
        ps.monsters[fromCol] !== null &&
        ps.monsters[toCol] !== null
      ) {
        executeSwapPosition(state, ch.player, fromCol, toCol, 'Batedor da Caravana');
      }
      break;
    }

    case 'recover_ferruneos_equip': {
      const dIdx = ps.discard.findIndex((c) => c.instanceId === opt.instanceId);
      if (dIdx !== -1) {
        const [recovered] = ps.discard.splice(dIdx, 1);
        recovered.controllerId = ch.player;
        ps.hand.push(recovered);
        emitVisual(state, {
          eventType: 'card-returned',
          cardId: recovered.cardId,
          source: { player: ch.player, zone: 'discard', instanceId: recovered.instanceId },
          target: { player: ch.player, zone: 'hand', instanceId: recovered.instanceId },
          result: 'Recuperado por Recuperação da Bigorna',
        });
        addLog(
          state,
          `Recuperação da Bigorna devolveu ${getCard(recovered.cardId).name} do descarte à mão de ${ps.name}.`,
          'spell',
          139
        );
      }
      break;
    }

    case 'coracao_column': {
      if (opt.col !== undefined) {
        if (!ps.seivaBoostedColumnsThisTurn) ps.seivaBoostedColumnsThisTurn = [];
        if (!ps.seivaBoostedColumnsThisTurn.includes(opt.col)) {
          ps.seivaBoostedColumnsThisTurn.push(opt.col);
        }
        addLog(
          state,
          `Coração da Floresta fortaleceu monstros do Círculo da Seiva na ${colLabel(opt.col)} (+1 ATK em combates neste turno).`,
          'summon',
          100
        );
      }
      break;
    }
  }
}

function finalizeDeckPeek(
  state: GameState,
  ch: ChoicePromptState,
  pickedInstanceId: string | null
): void {
  const ps = state.players[ch.player];
  const peekIds = (ch.context?.peekIds as string[]) ?? [];
  const srcId = (ch.context?.sourceCardId as number) ?? ch.sourceCardId;
  const srcName = getCard(srcId).name;

  const rest: CardInstance[] = [];
  let picked: CardInstance | null = null;
  for (const id of peekIds) {
    const idx = ps.deck.findIndex((c) => c.instanceId === id);
    if (idx === -1) continue;
    const [ci] = ps.deck.splice(idx, 1);
    if (pickedInstanceId && ci.instanceId === pickedInstanceId && !picked) {
      picked = ci;
    } else {
      rest.push(ci);
    }
  }
  shuffleInPlace(state, rest);
  ps.deck.push(...rest);
  if (picked) {
    picked.controllerId = ch.player;
    ps.hand.push(picked);
    addLog(
      state,
      `${srcName} revelou ${getCard(picked.cardId).name}, adicionou à mão e enviou ${rest.length} carta(s) ao fundo em ordem aleatória.`,
      'neutral',
      srcId
    );
  } else {
    addLog(
      state,
      `${srcName}: nenhuma carta adicionada; ${rest.length} carta(s) devolvidas ao fundo em ordem aleatória.`,
      'neutral',
      srcId
    );
  }
}
