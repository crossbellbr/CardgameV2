import { getCardCounterRules, getCounterGroups, CardCounterGroup, CounterTypeId } from './counters';
import type { AtkModifier, AtkModifierDuration, FieldMonster, FieldSpell, GameState, PlayerId } from './types';

/** Legacy shapes kept strictly inside this migration module for lossless conversion. */
interface LegacyPersistentModifier {
  id: string;
  sourceInstanceId: string;
  sourceCardId: number;
  sourceOwnerId: PlayerId;
  value: number;
  duration: 'permanent' | 'end_of_turn' | 'continuous' | 'equipment' | 'while_source_exists' | 'next_combat';
  label: string;
}

interface LegacyCombatModifier {
  id: string;
  sourceCardId: number;
  sourceInstanceId?: string;
  sourceOwnerId?: PlayerId;
  value: number;
  label: string;
  untilNextCombatOrEndTurn?: boolean;
}

const NEXT_COMBAT_NORMAL_SOURCE_IDS = new Set([9, 38]);
const NEXT_COMBAT_COMBAT_SOURCE_IDS = new Set([55, 68, 78, 79, 83, 85, 87, 88, 94, 122, 136, 142, 144]);

function inferContinuousKey(monsterInstanceId: string, pm: LegacyPersistentModifier): string | undefined {
  if (pm.duration === 'equipment') {
    return `eq:${pm.sourceInstanceId}:atk`;
  }
  if (pm.duration === 'continuous' || pm.duration === 'while_source_exists') {
    if (pm.sourceCardId === 13) return `cont:${monsterInstanceId}:c13_empty_zones`;
    if (pm.sourceCardId === 18) return `cont:${monsterInstanceId}:c18_no_perms`;
    if (pm.sourceCardId === 97) return `cont:${monsterInstanceId}:c97_adj_tree`;
    return `cont:${pm.sourceInstanceId}:${pm.sourceCardId}`;
  }
  return undefined;
}

function mapLegacyDuration(pm: LegacyPersistentModifier): AtkModifierDuration {
  if (pm.duration === 'continuous') return 'while_source_exists';
  if (pm.duration === 'end_of_turn' && NEXT_COMBAT_NORMAL_SOURCE_IDS.has(pm.sourceCardId) && pm.value > 0) {
    return 'next_combat';
  }
  return pm.duration;
}

export function migrateLegacyCounters(cardId: number, rawCounters: unknown): CardCounterGroup[] | undefined {
  if (typeof rawCounters === 'number') {
    const count = Math.floor(rawCounters);
    if (!Number.isFinite(count) || count <= 0) return undefined;
    const rules = getCardCounterRules(cardId);
    const primaryType: CounterTypeId = rules[0]?.typeId ?? (cardId === 22 ? 'ash' : 'growth');
    const max = rules[0]?.max;
    const capped = max !== undefined ? Math.min(max, count) : count;
    return capped > 0 ? [{ typeId: primaryType, count: capped }] : undefined;
  }
  if (Array.isArray(rawCounters)) {
    const normalized = getCounterGroups({ counters: rawCounters as CardCounterGroup[] });
    return normalized.length > 0 ? normalized : undefined;
  }
  return undefined;
}

/**
 * Losslessly migrates a legacy FieldMonster record (with `persistentModifier` and/or `combatModifiers`)
 * to the unified `atkModifiers[]` and `counters?: CardCounterGroup[]` structure.
 * Idempotent: already-migrated monsters are preserved cleanly without duplication.
 */
export function migrateFieldMonster(raw: unknown): FieldMonster {
  const src = { ...(raw as Record<string, unknown>) };
  const existingMods = Array.isArray(src.atkModifiers)
    ? (src.atkModifiers as AtkModifier[]).map((m) => ({ ...m }))
    : [];
  const seenIds = new Set(existingMods.map((m) => m.id));
  const seenKeys = new Set(
    existingMods.map((m) => m.continuousEffectKey).filter((k): k is string => Boolean(k))
  );

  const legacyPersistent = src.persistentModifier as LegacyPersistentModifier | null | undefined;
  if (legacyPersistent && typeof legacyPersistent === 'object') {
    const monsterInstanceId = String(src.instanceId ?? '');
    const continuousEffectKey = inferContinuousKey(monsterInstanceId, legacyPersistent);
    const duplicateKey = continuousEffectKey !== undefined && seenKeys.has(continuousEffectKey);
    if (!seenIds.has(legacyPersistent.id) && !duplicateKey) {
      const migrated: AtkModifier = {
        id: legacyPersistent.id,
        sourceInstanceId: legacyPersistent.sourceInstanceId,
        sourceCardId: legacyPersistent.sourceCardId,
        sourceOwnerId: legacyPersistent.sourceOwnerId,
        value: legacyPersistent.value,
        scope: 'normal',
        duration: mapLegacyDuration(legacyPersistent),
        label: legacyPersistent.label,
        ...(continuousEffectKey ? { continuousEffectKey } : {}),
      };
      existingMods.push(migrated);
      seenIds.add(migrated.id);
      if (continuousEffectKey) seenKeys.add(continuousEffectKey);
    }
  }

  const legacyCombat = src.combatModifiers as LegacyCombatModifier[] | undefined;
  if (Array.isArray(legacyCombat)) {
    const fallbackOwner = (src.controllerId as PlayerId | undefined) ?? 'player';
    for (const cm of legacyCombat) {
      if (!cm || typeof cm !== 'object' || seenIds.has(cm.id)) continue;
      const isNextCombatBuff =
        cm.value > 0 && (cm.untilNextCombatOrEndTurn === true || NEXT_COMBAT_COMBAT_SOURCE_IDS.has(cm.sourceCardId));
      const migrated: AtkModifier = {
        id: cm.id,
        sourceInstanceId: cm.sourceInstanceId ?? `legacy-src-${cm.sourceCardId}`,
        sourceCardId: cm.sourceCardId,
        sourceOwnerId: cm.sourceOwnerId ?? fallbackOwner,
        value: cm.value,
        scope: 'combat',
        duration: isNextCombatBuff ? 'next_combat' : 'end_of_turn',
        label: cm.label,
        ...(isNextCombatBuff ? {} : { currentCombatOnly: true }),
      };
      existingMods.push(migrated);
      seenIds.add(migrated.id);
    }
  }

  delete src.persistentModifier;
  delete src.combatModifiers;
  src.atkModifiers = existingMods;

  const cardId = Number(src.cardId ?? 0);
  const migratedCounters = migrateLegacyCounters(cardId, src.counters);
  if (migratedCounters) {
    src.counters = migratedCounters;
  } else {
    delete src.counters;
  }

  if (Array.isArray(src.attachedEquipment)) {
    src.attachedEquipment = (src.attachedEquipment as Array<Record<string, unknown>>).map((eq) => {
      const nextEq = { ...eq };
      const eqCounters = migrateLegacyCounters(Number(nextEq.cardId ?? 0), nextEq.counters);
      if (eqCounters) {
        nextEq.counters = eqCounters;
      } else {
        delete nextEq.counters;
      }
      return nextEq;
    });
  }

  return src as unknown as FieldMonster;
}

/**
 * Losslessly migrates a legacy FieldSpell record (numeric `counters`) into
 * the universal `counters?: CardCounterGroup[]` structure.
 */
export function migrateFieldSpell(raw: unknown): FieldSpell {
  const src = { ...(raw as Record<string, unknown>) };
  const cardId = Number(src.cardId ?? 0);
  const migratedCounters = migrateLegacyCounters(cardId, src.counters);
  if (migratedCounters) {
    src.counters = migratedCounters;
  } else {
    delete src.counters;
  }
  return src as unknown as FieldSpell;
}

/**
 * Migrates a full serialized GameState from legacy persistent/combat modifiers
 * and numeric spell counters into the unified structures. Does not mutate the input.
 */
export function migrateGameState(raw: unknown): GameState {
  const cloned = structuredClone(raw) as Record<string, unknown>;
  const players = cloned.players as Record<PlayerId, Record<string, unknown>> | undefined;
  if (players) {
    for (const pid of ['player', 'ai'] as PlayerId[]) {
      const ps = players[pid];
      if (!ps) continue;
      if (Array.isArray(ps.monsters)) {
        ps.monsters = ps.monsters.map((m) => (m ? migrateFieldMonster(m) : null));
      }
      if (Array.isArray(ps.spells)) {
        ps.spells = ps.spells.map((s) => (s ? migrateFieldSpell(s) : null));
      }
    }
  }

  const pending = cloned.pending as Record<string, unknown> | null | undefined;
  if (pending && pending.kind === 'response_window' && pending.event && typeof pending.event === 'object') {
    const ev = pending.event as Record<string, unknown>;
    if (ev.modKind !== undefined) {
      ev.modScope = ev.modKind === 'combat' ? 'combat' : 'normal';
      delete ev.modKind;
    }
    if (ev.modDuration === 'continuous') {
      ev.modDuration = 'while_source_exists';
    }
    if (ev.modUntilNextCombatOrEndTurn !== undefined) {
      if (ev.modUntilNextCombatOrEndTurn === true) {
        ev.modCurrentCombatOnly = true;
      }
      delete ev.modUntilNextCombatOrEndTurn;
    }
  }

  return cloned as unknown as GameState;
}
