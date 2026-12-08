import { ARCHETYPE_META, CardDefinition, getCard } from '../data/cards';

export type CounterTypeId = 'growth' | 'ash' | (string & {});

export type CounterOverflowBehavior = 'clamp' | 'reject' | 'trigger_or_clamp';

export interface CardCounterGroup {
  typeId: CounterTypeId;
  count: number;
}

export interface CardCounterRule {
  typeId: CounterTypeId;
  /** Optional upper cap for this counter type on this card. Undefined means uncapped. */
  max?: number;
  /** Behavior when an addition would exceed `max`. Defaults to 'clamp'. */
  overflowBehavior?: CounterOverflowBehavior;
}

export interface CounterTypeMeta {
  id: CounterTypeId;
  label: string;
  pluralLabel: string;
  shortLabel: string;
  shape: 'circle' | 'diamond' | 'square';
}

export interface CounterHolder {
  cardId: number;
  counters?: CardCounterGroup[];
}

export interface AddCounterOptions {
  max?: number;
  requireRule?: boolean;
}

export interface AddCounterResult {
  added: number;
  previous: number;
  next: number;
  capped: boolean;
  rejected: boolean;
}

export interface RemoveCounterResult {
  removed: number;
  previous: number;
  next: number;
}

export interface TransferCounterResult {
  transferred: number;
  fromNext: number;
  toNext: number;
}

export const NEUTRAL_COUNTER_COLOR = '#AEBABB';

export const COUNTER_TYPE_REGISTRY: Record<string, CounterTypeMeta> = {
  growth: {
    id: 'growth',
    label: 'Crescimento',
    pluralLabel: 'Crescimento',
    shortLabel: 'Cresc.',
    shape: 'circle',
  },
  ash: {
    id: 'ash',
    label: 'Cinza',
    pluralLabel: 'Cinza',
    shortLabel: 'Cinza',
    shape: 'diamond',
  },
};

export function registerCounterType(meta: CounterTypeMeta): void {
  COUNTER_TYPE_REGISTRY[meta.id] = { ...meta };
}

export function getCounterTypeMeta(typeId: CounterTypeId): CounterTypeMeta {
  const existing = COUNTER_TYPE_REGISTRY[typeId];
  if (existing) return existing;
  const formatted = typeId.length > 0 ? typeId.charAt(0).toUpperCase() + typeId.slice(1) : 'Marcador';
  return {
    id: typeId,
    label: formatted,
    pluralLabel: formatted,
    shortLabel: formatted.slice(0, 6),
    shape: 'square',
  };
}

function resolveCardDef(cardOrId: Pick<CardDefinition, 'counterRules'> | number): Pick<CardDefinition, 'counterRules'> | undefined {
  if (typeof cardOrId === 'number') {
    try {
      return getCard(cardOrId);
    } catch {
      return undefined;
    }
  }
  return cardOrId;
}

export function getCardCounterRules(cardOrId: Pick<CardDefinition, 'counterRules'> | number): CardCounterRule[] {
  const def = resolveCardDef(cardOrId);
  return def?.counterRules ? [...def.counterRules] : [];
}

export function getCounterRule(
  cardOrId: Pick<CardDefinition, 'counterRules'> | number,
  typeId: CounterTypeId
): CardCounterRule | undefined {
  const def = resolveCardDef(cardOrId);
  return def?.counterRules?.find((rule) => rule.typeId === typeId);
}

export function cardAcceptsCounter(
  cardOrId: Pick<CardDefinition, 'counterRules'> | number,
  typeId: CounterTypeId
): boolean {
  return getCounterRule(cardOrId, typeId) !== undefined;
}

export function getCounterLimit(
  cardOrId: Pick<CardDefinition, 'counterRules'> | number,
  typeId: CounterTypeId
): number | undefined {
  return getCounterRule(cardOrId, typeId)?.max;
}

export function getCounterGroups(entity: { counters?: CardCounterGroup[] } | null | undefined): CardCounterGroup[] {
  if (!entity?.counters || !Array.isArray(entity.counters)) return [];
  const merged = new Map<CounterTypeId, number>();
  for (const group of entity.counters) {
    if (!group || typeof group.typeId !== 'string') continue;
    const count = Math.floor(Number(group.count));
    if (!Number.isFinite(count) || count <= 0) continue;
    merged.set(group.typeId, (merged.get(group.typeId) ?? 0) + count);
  }
  return Array.from(merged.entries()).map(([typeId, count]) => ({ typeId, count }));
}

function writeNormalizedGroups(entity: { counters?: CardCounterGroup[] }, groups: CardCounterGroup[]): void {
  const cleaned = groups.filter((g) => Number.isFinite(g.count) && Math.floor(g.count) > 0).map((g) => ({
    typeId: g.typeId,
    count: Math.floor(g.count),
  }));
  if (cleaned.length === 0) {
    delete entity.counters;
  } else {
    entity.counters = cleaned;
  }
}

export function getCounterCount(
  entity: { counters?: CardCounterGroup[] } | null | undefined,
  typeId: CounterTypeId
): number {
  const groups = getCounterGroups(entity);
  return groups.find((g) => g.typeId === typeId)?.count ?? 0;
}

export function getTotalCounterCount(entity: { counters?: CardCounterGroup[] } | null | undefined): number {
  return getCounterGroups(entity).reduce((sum, g) => sum + g.count, 0);
}

export function hasCounter(
  entity: { counters?: CardCounterGroup[] } | null | undefined,
  typeId?: CounterTypeId,
  minCount = 1
): boolean {
  if (typeId === undefined) return getTotalCounterCount(entity) >= minCount;
  return getCounterCount(entity, typeId) >= minCount;
}

export function canAddCounter(
  entity: CounterHolder | null | undefined,
  typeId: CounterTypeId,
  amount = 1,
  options?: AddCounterOptions
): boolean {
  if (!entity || amount <= 0 || !Number.isFinite(amount)) return false;
  const intAmount = Math.floor(amount);
  if (intAmount <= 0) return false;
  const rule = getCounterRule(entity.cardId, typeId);
  if (options?.requireRule && !rule) return false;
  const limit = options?.max !== undefined ? options.max : rule?.max;
  if (limit === undefined) return true;
  const prev = getCounterCount(entity, typeId);
  if (rule?.overflowBehavior === 'reject') {
    return prev + intAmount <= limit;
  }
  return prev < limit;
}

export function addCounter(
  entity: CounterHolder,
  typeId: CounterTypeId,
  amount = 1,
  options?: AddCounterOptions
): AddCounterResult {
  const previous = getCounterCount(entity, typeId);
  const intAmount = Math.floor(amount);
  if (!Number.isFinite(intAmount) || intAmount <= 0) {
    return { added: 0, previous, next: previous, capped: false, rejected: true };
  }
  const rule = getCounterRule(entity.cardId, typeId);
  if (options?.requireRule && !rule) {
    return { added: 0, previous, next: previous, capped: false, rejected: true };
  }
  const limit = options?.max !== undefined ? options.max : rule?.max;
  if (limit !== undefined && rule?.overflowBehavior === 'reject' && previous + intAmount > limit) {
    return { added: 0, previous, next: previous, capped: true, rejected: true };
  }
  const rawNext = previous + intAmount;
  const next = limit !== undefined ? Math.min(limit, Math.max(previous, rawNext)) : rawNext;
  const added = next - previous;
  const capped = limit !== undefined && rawNext > limit;
  if (added > 0) {
    const groups = getCounterGroups(entity);
    const idx = groups.findIndex((g) => g.typeId === typeId);
    if (idx >= 0) {
      groups[idx] = { typeId, count: next };
    } else {
      groups.push({ typeId, count: next });
    }
    writeNormalizedGroups(entity, groups);
  }
  return { added, previous, next, capped, rejected: false };
}

export function removeCounter(
  entity: { counters?: CardCounterGroup[] },
  typeId: CounterTypeId,
  amount = 1
): RemoveCounterResult {
  const previous = getCounterCount(entity, typeId);
  const intAmount = Math.floor(amount);
  if (!Number.isFinite(intAmount) || intAmount <= 0 || previous <= 0) {
    return { removed: 0, previous, next: previous };
  }
  const removed = Math.min(previous, intAmount);
  const next = previous - removed;
  const groups = getCounterGroups(entity);
  const idx = groups.findIndex((g) => g.typeId === typeId);
  if (idx >= 0) {
    if (next <= 0) {
      groups.splice(idx, 1);
    } else {
      groups[idx] = { typeId, count: next };
    }
    writeNormalizedGroups(entity, groups);
  }
  return { removed, previous, next };
}

export function setCounterCount(
  entity: CounterHolder,
  typeId: CounterTypeId,
  count: number,
  options?: { max?: number }
): number {
  const rule = getCounterRule(entity.cardId, typeId);
  const limit = options?.max !== undefined ? options.max : rule?.max;
  const sanitized = Math.max(0, Math.floor(Number.isFinite(count) ? count : 0));
  const next = limit !== undefined ? Math.min(limit, sanitized) : sanitized;
  const groups = getCounterGroups(entity);
  const idx = groups.findIndex((g) => g.typeId === typeId);
  if (next <= 0) {
    if (idx >= 0) groups.splice(idx, 1);
  } else if (idx >= 0) {
    groups[idx] = { typeId, count: next };
  } else {
    groups.push({ typeId, count: next });
  }
  writeNormalizedGroups(entity, groups);
  return next;
}

export function transferCounter(
  from: CounterHolder,
  to: CounterHolder,
  typeId: CounterTypeId,
  amount = 1,
  options?: AddCounterOptions
): TransferCounterResult {
  const fromPrev = getCounterCount(from, typeId);
  const toPrev = getCounterCount(to, typeId);
  const intAmount = Math.floor(amount);
  if (!Number.isFinite(intAmount) || intAmount <= 0 || fromPrev <= 0) {
    return { transferred: 0, fromNext: fromPrev, toNext: toPrev };
  }
  const rule = getCounterRule(to.cardId, typeId);
  if (options?.requireRule && !rule) {
    return { transferred: 0, fromNext: fromPrev, toNext: toPrev };
  }
  const limit = options?.max !== undefined ? options.max : rule?.max;
  let transferable = Math.min(fromPrev, intAmount);
  if (limit !== undefined) {
    const capacity = Math.max(0, limit - toPrev);
    if (rule?.overflowBehavior === 'reject' && transferable > capacity) {
      return { transferred: 0, fromNext: fromPrev, toNext: toPrev };
    }
    transferable = Math.min(transferable, capacity);
  }
  if (transferable <= 0) {
    return { transferred: 0, fromNext: fromPrev, toNext: toPrev };
  }
  const rem = removeCounter(from, typeId, transferable);
  const added = addCounter(to, typeId, rem.removed, options);
  return { transferred: added.added, fromNext: rem.next, toNext: added.next };
}

export function clearCounters(entity: { counters?: CardCounterGroup[] }, typeId?: CounterTypeId): void {
  if (typeId === undefined) {
    delete entity.counters;
    return;
  }
  const groups = getCounterGroups(entity).filter((g) => g.typeId !== typeId);
  writeNormalizedGroups(entity, groups);
}

/**
 * Returns the visual dot color for a card's counters:
 * uses the card's own accent color when available, falling back to archetype light accent
 * or muted steel-gray (#AEBABB) for independent cards.
 */
export function getCounterDotColor(
  card: Pick<CardDefinition, 'archetype'> & { accentColor?: string | null }
): string {
  const accent = typeof card.accentColor === 'string' ? card.accentColor.trim() : '';
  if (accent.length > 0) return accent;
  if (card.archetype === 'independent') return NEUTRAL_COUNTER_COLOR;
  return ARCHETYPE_META[card.archetype]?.light ?? NEUTRAL_COUNTER_COLOR;
}

export function formatCounterGroupLabel(
  group: CardCounterGroup,
  cardOrId?: Pick<CardDefinition, 'counterRules'> | number
): string {
  const meta = getCounterTypeMeta(group.typeId);
  const limit = cardOrId !== undefined ? getCounterLimit(cardOrId, group.typeId) : undefined;
  return limit !== undefined ? `${meta.label}: ${group.count}/${limit}` : `${meta.label}: ${group.count}`;
}
