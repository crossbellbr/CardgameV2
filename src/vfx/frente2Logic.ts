import { Archetype, CardDefinition, Rarity } from '../data/cards';
import { VisualEvent } from '../engine/types';
import { getResponseVisualLabel } from './vfxConfig';

export interface ZonePoint {
  zoneKey: string;
  x: number;
  y: number;
}

export type SummonRippleTier = 'none' | 'subtle' | 'strong' | 'hero';

export interface ZoneRippleEntry {
  zoneKey: string;
  distancePx: number;
  delayMs: number;
  durationMs: number;
  liftPx: number;
  pushX: number;
  pushY: number;
  tiltDeg: number;
  scale: number;
}

export interface SummonRipplePlan {
  tier: SummonRippleTier;
  waveRadiusPx: number;
  waveDurationMs: number;
  entries: ZoneRippleEntry[];
}

const RIPPLE_TIER_SPECS: Record<
  Exclude<SummonRippleTier, 'none'>,
  {
    speedPxPerMs: number;
    durationMs: number;
    baseLiftPx: number;
    basePushPx: number;
    baseTiltDeg: number;
    baseScale: number;
    waveRadiusPx: number;
    waveDurationMs: number;
  }
> = {
  subtle: {
    speedPxPerMs: 2.35,
    durationMs: 260,
    baseLiftPx: -3.5,
    basePushPx: 2.0,
    baseTiltDeg: 0.9,
    baseScale: 1.016,
    waveRadiusPx: 430,
    waveDurationMs: 560,
  },
  strong: {
    speedPxPerMs: 2.05,
    durationMs: 320,
    baseLiftPx: -6.5,
    basePushPx: 3.8,
    baseTiltDeg: 1.7,
    baseScale: 1.032,
    waveRadiusPx: 620,
    waveDurationMs: 700,
  },
  hero: {
    speedPxPerMs: 1.75,
    durationMs: 380,
    baseLiftPx: -9.5,
    basePushPx: 5.5,
    baseTiltDeg: 2.5,
    baseScale: 1.048,
    waveRadiusPx: 820,
    waveDurationMs: 880,
  },
};

export function getSummonRippleTier(rarity: Rarity, isHero: boolean): SummonRippleTier {
  if (isHero || rarity === 'legendary') return 'hero';
  if (rarity === 'epic') return 'strong';
  if (rarity === 'rare') return 'subtle';
  return 'none';
}

/**
 * Computes progressive distance-ordered board reaction for powerful summons.
 * Guarantees the summoned card itself is never rippled and distant cards react later.
 */
export function computeSummonRipplePlan(
  originZoneKey: string,
  origin: { x: number; y: number },
  occupiedZones: ZonePoint[],
  rarity: Rarity,
  isHero: boolean,
  durationMult = 1
): SummonRipplePlan {
  const tier = getSummonRippleTier(rarity, isHero);
  if (tier === 'none') {
    return { tier: 'none', waveRadiusPx: 0, waveDurationMs: 0, entries: [] };
  }

  const spec = RIPPLE_TIER_SPECS[tier];
  const entries: ZoneRippleEntry[] = [];

  for (const z of occupiedZones) {
    if (z.zoneKey === originZoneKey) continue;
    const dx = z.x - origin.x;
    const dy = z.y - origin.y;
    const dist = Math.hypot(dx, dy);
    const nx = dist > 1 ? dx / dist : 0;
    const ny = dist > 1 ? dy / dist : 0;
    const falloff = Math.max(0.45, Math.min(1, 1 - dist / 1450));
    const rawDelay = Math.max(24, Math.min(720, dist / spec.speedPxPerMs));

    entries.push({
      zoneKey: z.zoneKey,
      distancePx: Math.round(dist),
      delayMs: Math.round(rawDelay * durationMult),
      durationMs: Math.max(120, Math.round(spec.durationMs * durationMult)),
      liftPx: Number((spec.baseLiftPx * falloff).toFixed(2)),
      pushX: Number((nx * spec.basePushPx * falloff).toFixed(2)),
      pushY: Number((ny * spec.basePushPx * falloff).toFixed(2)),
      tiltDeg: Number(((nx >= 0 ? 1 : -1) * spec.baseTiltDeg * falloff * (Math.abs(nx) * 0.75 + 0.25)).toFixed(2)),
      scale: Number((1 + (spec.baseScale - 1) * falloff).toFixed(4)),
    });
  }

  entries.sort((a, b) => a.distancePx - b.distancePx);

  return {
    tier,
    waveRadiusPx: spec.waveRadiusPx,
    waveDurationMs: Math.max(220, Math.round(spec.waveDurationMs * durationMult)),
    entries,
  };
}

export interface EquipmentSlotOffset {
  /** Horizontal shift in px relative to zone center for this mini equipment card */
  offsetX: number;
  /** Vertical shift in px relative to zone center */
  offsetY: number;
  /** Relative height ratio of the monster zone (0..1) */
  heightPct: number;
  /** Stacking z-index under host card (unless hovered/selected) */
  zIndex: number;
}

export interface EquipmentStackLayout {
  /** Subtle left shift in px applied to host monster so the right-side staircase stays inside the column */
  hostShiftX: number;
  slots: EquipmentSlotOffset[];
}

/**
 * Computes compact, progressive staircase ("escadinha") geometry for attached equipment cards.
 * Every card retains visible artwork, header, and frame without spilling into neighboring columns.
 */
export function computeEquipmentStackLayout(count: number): EquipmentStackLayout {
  if (count <= 0) {
    return { hostShiftX: 0, slots: [] };
  }

  // Adaptive step compresses cleanly for 3+ equipments so none ever stack invisibly
  const stepX = count === 1 ? 0 : count === 2 ? 15 : count === 3 ? 12 : Math.max(8, Math.round(34 / (count - 1)));
  const stepY = count === 1 ? 0 : count === 2 ? 7 : count === 3 ? 5 : Math.max(3, Math.round(14 / (count - 1)));
  const hostShiftX = count === 1 ? -18 : count === 2 ? -24 : count === 3 ? -28 : -31;
  const baseX = count === 1 ? 27 : count === 2 ? 23 : 20;
  const baseY = count === 1 ? 2 : -Math.round(((count - 1) * stepY) * 0.45);
  const heightPct = count <= 2 ? 82 : count === 3 ? 78 : 74;

  const slots: EquipmentSlotOffset[] = [];
  for (let i = 0; i < count; i++) {
    slots.push({
      offsetX: baseX + i * stepX,
      offsetY: baseY + i * stepY,
      heightPct,
      zIndex: 8 + i,
    });
  }

  return { hostShiftX, slots };
}

export type EquipmentBehaviorKind = 'passive' | 'auto_trigger';

export interface EquipmentAbilityMeta {
  kind: EquipmentBehaviorKind;
  badge: string;
  summary: string;
  condition: string;
  manualActivatable: false;
}

/**
 * Strictly classifies real equipment cards from GDD 1.0.3 / Expansão 126.
 * No equipment in the rules has a manual activatable ability (manualActivatable is always false).
 */
export function getEquipmentAbilityMeta(cardId: number): EquipmentAbilityMeta {
  switch (cardId) {
    case 7: // Lâmina Rubra
      return {
        kind: 'passive',
        badge: 'Passivo Contínuo',
        summary: 'Concede +2 ATK de Equipamento ao portador.',
        condition: 'Permanece ativo enquanto estiver anexado e o portador não sofrer Mover.',
        manualActivatable: false,
      };
    case 8: // Placa de Têmpera
      return {
        kind: 'auto_trigger',
        badge: 'Gatilho Automático',
        summary: 'Reduz em 1 (mín. 0) a perda total de PV quando o portador perde um combate por ATK menor.',
        condition: 'Resolve automaticamente na perda de combate por ATK menor (acumula com outras reduções).',
        manualActivatable: false,
      };
    case 34: // Muralha de Pedra
      return {
        kind: 'auto_trigger',
        badge: 'Gatilho Automático (1×)',
        summary: 'Substitui a destruição em combate do portador destruindo a si mesma e anulando a perda de PV.',
        condition: 'Resolve automaticamente uma única vez quando o portador seria destruído em combate.',
        manualActivatable: false,
      };
    case 117: // Sela de Couro Lunar
      return {
        kind: 'passive',
        badge: 'Passivo Contínuo',
        summary: 'Concede +1 ATK de Equipamento ao portador.',
        condition: 'Permanece ativo enquanto estiver anexado e o portador não sofrer Mover.',
        manualActivatable: false,
      };
    default:
      return {
        kind: 'passive',
        badge: 'Passivo de Equipamento',
        summary: 'Aplica seu efeito enquanto estiver anexado à Invocação portadora.',
        condition: 'Resolução automática conforme o texto oficial da carta.',
        manualActivatable: false,
      };
  }
}

export type ActivationTier = 'center' | 'side';

export interface ActivationItem {
  id: string;
  eventType: VisualEvent['eventType'];
  tier: ActivationTier;
  cardId: number;
  cardName: string;
  archetype: Archetype;
  rarity: Rarity;
  tag: string;
  detail: string;
  actorLabel: string;
  baseDurationMs: number;
}

export interface ActivationQueueState {
  active: ActivationItem | null;
  pending: ActivationItem[];
  seenIds: string[];
}

export const MAX_ACTIVATION_QUEUE = 8;

export function createActivationQueue(): ActivationQueueState {
  return { active: null, pending: [], seenIds: [] };
}

function resolveActorLabel(
  ev: VisualEvent,
  playerName: string,
  aiName: string
): string {
  const actor = ev.source?.player ?? ev.target?.player;
  if (actor === 'player') return playerName || 'Você';
  if (actor === 'ai') return aiName || 'Adversário';
  return 'Campo';
}

/**
 * Classifies a real engine VisualEvent into either a spotlight ('center'),
 * compact corner presentation ('side'), or null (no card popup needed).
 */
export function classifyActivationEvent(
  ev: VisualEvent,
  card: CardDefinition | undefined,
  playerName = 'Você',
  aiName = 'Adversário'
): ActivationItem | null {
  if (!card) return null;
  const actorLabel = resolveActorLabel(ev, playerName, aiName);
  const cleanDetail = (ev.result || '').trim();

  switch (ev.eventType) {
    case 'hero-summoned':
      return {
        id: ev.eventId,
        eventType: ev.eventType,
        tier: 'center',
        cardId: card.id,
        cardName: card.name,
        archetype: card.archetype,
        rarity: card.rarity,
        tag: 'Invocação de Herói',
        detail: cleanDetail || 'Entrada Lendária em campo',
        actorLabel,
        baseDurationMs: 1450,
      };

    case 'monster-transformed':
      return {
        id: ev.eventId,
        eventType: ev.eventType,
        tier: 'center',
        cardId: card.id,
        cardName: card.name,
        archetype: card.archetype,
        rarity: card.rarity,
        tag: 'Transformação',
        detail: cleanDetail || 'Evolução concluída em campo',
        actorLabel,
        baseDurationMs: 1180,
      };

    case 'response-activated': {
      const rv = ev.responseVisual ? getResponseVisualLabel(ev.responseVisual) : 'Interceptação';
      return {
        id: ev.eventId,
        eventType: ev.eventType,
        tier: 'center',
        cardId: card.id,
        cardName: card.name,
        archetype: card.archetype,
        rarity: card.rarity,
        tag: `Resposta · ${rv}`,
        detail: cleanDetail || 'Carta Resposta ativada',
        actorLabel,
        baseDurationMs: 1120,
      };
    }

    case 'spell-activated': {
      const isMajor = card.rarity === 'epic' || card.rarity === 'legendary';
      const isPerm = card.subType === 'permanent_spell';
      return {
        id: ev.eventId,
        eventType: ev.eventType,
        tier: isMajor ? 'center' : 'side',
        cardId: card.id,
        cardName: card.name,
        archetype: card.archetype,
        rarity: card.rarity,
        tag: isPerm ? 'Magia Permanente' : isMajor ? 'Magia de Impacto' : 'Magia Ativada',
        detail: cleanDetail || card.effectText.slice(0, 88),
        actorLabel,
        baseDurationMs: isMajor ? 1050 : 920,
      };
    }

    case 'equipment-attached':
      return {
        id: ev.eventId,
        eventType: ev.eventType,
        tier: 'side',
        cardId: card.id,
        cardName: card.name,
        archetype: card.archetype,
        rarity: card.rarity,
        tag: 'Equipamento',
        detail: cleanDetail || 'Anexado à Invocação',
        actorLabel,
        baseDurationMs: 880,
      };

    case 'monster-summoned':
      if (card.rarity === 'legendary') {
        return {
          id: ev.eventId,
          eventType: ev.eventType,
          tier: 'center',
          cardId: card.id,
          cardName: card.name,
          archetype: card.archetype,
          rarity: card.rarity,
          tag: 'Invocação Lendária',
          detail: cleanDetail || 'Entrou em campo',
          actorLabel,
          baseDurationMs: 1080,
        };
      }
      if (card.rarity === 'epic') {
        return {
          id: ev.eventId,
          eventType: ev.eventType,
          tier: 'side',
          cardId: card.id,
          cardName: card.name,
          archetype: card.archetype,
          rarity: card.rarity,
          tag: 'Invocação Épica',
          detail: cleanDetail || 'Entrou em campo',
          actorLabel,
          baseDurationMs: 860,
        };
      }
      return null;

    case 'counter-added':
      return {
        id: ev.eventId,
        eventType: ev.eventType,
        tier: 'side',
        cardId: card.id,
        cardName: card.name,
        archetype: card.archetype,
        rarity: card.rarity,
        tag: card.counterRules?.some((r) => r.typeId === 'growth')
          ? 'Crescimento'
          : card.counterRules?.some((r) => r.typeId === 'ash')
            ? 'Cinza'
            : 'Marcador',
        detail: cleanDetail || 'Marcador adicionado',
        actorLabel,
        baseDurationMs: 780,
      };

    case 'monsters-swapped':
      return {
        id: ev.eventId,
        eventType: ev.eventType,
        tier: 'side',
        cardId: card.id,
        cardName: card.name,
        archetype: card.archetype,
        rarity: card.rarity,
        tag: 'Reposicionar',
        detail: cleanDetail || 'Colunas reposicionadas',
        actorLabel,
        baseDurationMs: 760,
      };

    case 'card-returned':
      return {
        id: ev.eventId,
        eventType: ev.eventType,
        tier: 'side',
        cardId: card.id,
        cardName: card.name,
        archetype: card.archetype,
        rarity: card.rarity,
        tag: 'Retornar',
        detail: cleanDetail || 'Devolvida à mão do dono',
        actorLabel,
        baseDurationMs: 800,
      };

    case 'permanent-destroyed':
      // Highlight #34 Muralha de Pedra automatic combat substitution so player sees why the monster survived!
      if (card.id === 34 && /substituiu/i.test(cleanDetail)) {
        return {
          id: ev.eventId,
          eventType: ev.eventType,
          tier: 'side',
          cardId: card.id,
          cardName: card.name,
          archetype: card.archetype,
          rarity: card.rarity,
          tag: 'Gatilho Automático',
          detail: 'Substituiu destruição em combate e anulou perda de PV',
          actorLabel,
          baseDurationMs: 1020,
        };
      }
      return null;

    default:
      return null;
  }
}

export function enqueueActivations(
  state: ActivationQueueState,
  incoming: ActivationItem[]
): ActivationQueueState {
  if (incoming.length === 0) return state;
  const seen = new Set(state.seenIds);
  const fresh: ActivationItem[] = [];
  for (const item of incoming) {
    if (seen.has(item.id)) continue;
    seen.add(item.id);
    fresh.push(item);
  }
  if (fresh.length === 0) return state;

  let active = state.active;
  const pending = [...state.pending];
  for (const item of fresh) {
    if (!active) {
      active = item;
    } else if (pending.length < MAX_ACTIVATION_QUEUE) {
      pending.push(item);
    } else {
      // Keep the chain bounded while prioritizing center-tier highlights over older side entries
      const firstSideIdx = pending.findIndex((p) => p.tier === 'side');
      if (firstSideIdx >= 0 && item.tier === 'center') {
        pending.splice(firstSideIdx, 1);
        pending.push(item);
      } else {
        pending.shift();
        pending.push(item);
      }
    }
  }

  return {
    active,
    pending,
    seenIds: Array.from(seen).slice(-120),
  };
}

export function advanceActivationQueue(state: ActivationQueueState): ActivationQueueState {
  if (state.pending.length === 0) {
    if (!state.active) return state;
    return { ...state, active: null };
  }
  const [next, ...rest] = state.pending;
  return {
    ...state,
    active: next,
    pending: rest,
  };
}

/**
 * Computes effective display duration for the active presentation item,
 * gently accelerating when multiple chain entries are queued behind it.
 */
export function getEffectiveActivationDurationMs(
  item: ActivationItem,
  pendingCount: number,
  durationMult: number,
  reducedMotion: boolean
): number {
  const backlogFactor = pendingCount >= 3 ? 0.68 : pendingCount >= 1 ? 0.8 : 1.0;
  const motionFactor = reducedMotion ? 0.62 : 1.0;
  return Math.max(360, Math.round(item.baseDurationMs * backlogFactor * durationMult * motionFactor));
}
