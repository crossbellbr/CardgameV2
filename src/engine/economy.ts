import {
  ARCHETYPE_INDEPENDENT_PARCELS,
  ARCHETYPE_POOLS,
  CardDefinition,
  CARDS,
  DeckDefinition,
  findCard,
  getCard,
  isStarterDeckId,
  PlayableArchetype,
  Rarity,
  RARITY_META,
} from '../data/cards';
import {
  CARD_FINISH_BOOSTER_CHANCE,
  CARD_FINISH_ELIGIBLE_RARITIES,
  CARD_FINISH_UNLOCK_COST,
  CardFinishId,
  getCardAvailableFinishes,
  getLockedFinishesForCard,
  getUnlockedFinishesForCard,
  isValidCardFinishForCard,
} from '../data/cardFinishes';

export type PackType = 'general' | 'independent' | PlayableArchetype;

export interface PackSpec {
  type: PackType;
  name: string;
  price: number;
  composition: string;
  description: string;
  archetype?: PlayableArchetype;
  /** Exact probability notes shown BEFORE purchase (Doc Complementar §16) */
  oddsRows: Array<{
    rarity: Rarity;
    primaryPercent: string;
    fourthSlotPercent?: string;
  }>;
  poolNote?: string;
}

export const MATCH_REWARDS = {
  win: 100,
  draw: 60,
  loss: 40,
  forfeit: 0,
} as const;

export const PACK_PRICES: Record<PackType, number> = {
  general: 350,
  independent: 600,
  ferruneos: 700,
  vigilia: 700,
  orun: 700,
  miriades: 700,
  companhia: 700,
  seiva: 700,
};

/** Exact integer weights (Doc Complementar 1.0.0 §12.2) — no floating point rounding drift */
export const RARITY_WEIGHTS_GENERAL: Record<Rarity, number> = {
  common: 8500, // 85.00%
  uncommon: 1200, // 12.00%
  rare: 250, // 2.50%
  epic: 45, // 0.45%
  legendary: 5, // 0.05%
};

export const RARITY_WEIGHTS_ARCHETYPE: Record<Rarity, number> = {
  common: 55, // 55%
  uncommon: 25, // 25%
  rare: 14, // 14%
  epic: 5, // 5%
  legendary: 1, // 1%
};

export const RARITY_WEIGHTS_INDEPENDENT: Record<Rarity, number> = {
  common: 55, // 55/99 = 55.56%
  uncommon: 25, // 25/99 = 25.25%
  rare: 14, // 14/99 = 14.14%
  epic: 5, // 5/99 = 5.05%
  legendary: 0, // 0% (no Heroes)
};

export const PACK_SPECS: PackSpec[] = [
  {
    type: 'general',
    name: 'Pacote Geral',
    price: 350,
    composition: '4 cartas de qualquer pool do catálogo (01–150)',
    description: 'Opção mais acessível com acesso a todo o catálogo, incluindo os seis Heróis Lendários.',
    oddsRows: [
      { rarity: 'common', primaryPercent: '85%' },
      { rarity: 'uncommon', primaryPercent: '12%' },
      { rarity: 'rare', primaryPercent: '2,5%' },
      { rarity: 'epic', primaryPercent: '0,45%' },
      { rarity: 'legendary', primaryPercent: '0,05%' },
    ],
  },
  {
    type: 'independent',
    name: 'Pacote Independente',
    price: 600,
    composition: '4 cartas da pool independente completa (42 cartas)',
    description: 'Focado em criaturas, magias e respostas independentes utilizáveis em qualquer deck.',
    oddsRows: [
      { rarity: 'common', primaryPercent: '55,56%' },
      { rarity: 'uncommon', primaryPercent: '25,25%' },
      { rarity: 'rare', primaryPercent: '14,14%' },
      { rarity: 'epic', primaryPercent: '5,05%' },
      { rarity: 'legendary', primaryPercent: '0%' },
    ],
  },
  {
    type: 'ferruneos',
    name: 'Pacote Ferrúneos',
    price: 700,
    archetype: 'ferruneos',
    composition: '3 cartas de Ferrúneos (18) + 1 independente da parcela Ferrúnea (7)',
    description: 'Maior direcionamento para equipamentos, forja e o Herói Colosso da Bigorna.',
    oddsRows: [
      { rarity: 'common', primaryPercent: '55%', fourthSlotPercent: '55,56%' },
      { rarity: 'uncommon', primaryPercent: '25%', fourthSlotPercent: '25,25%' },
      { rarity: 'rare', primaryPercent: '14%', fourthSlotPercent: '14,14%' },
      { rarity: 'epic', primaryPercent: '5%', fourthSlotPercent: '5,05%' },
      { rarity: 'legendary', primaryPercent: '1%', fourthSlotPercent: '0%' },
    ],
  },
  {
    type: 'vigilia',
    name: 'Pacote Vigília de Véspera',
    price: 700,
    archetype: 'vigilia',
    composition: '3 cartas da Vigília (18) + 1 independente da parcela Vigília (7)',
    description: 'Maior direcionamento para mobilidade, desgaste e o Herói Arauto da Cinza.',
    oddsRows: [
      { rarity: 'common', primaryPercent: '55%', fourthSlotPercent: '55,56%' },
      { rarity: 'uncommon', primaryPercent: '25%', fourthSlotPercent: '25,25%' },
      { rarity: 'rare', primaryPercent: '14%', fourthSlotPercent: '14,14%' },
      { rarity: 'epic', primaryPercent: '5%', fourthSlotPercent: '5,05%' },
      { rarity: 'legendary', primaryPercent: '1%', fourthSlotPercent: '0%' },
    ],
  },
  {
    type: 'orun',
    name: 'Pacote Despertos de Orun',
    price: 700,
    archetype: 'orun',
    composition: '3 cartas de Orun (18) + 1 independente da parcela Orun (7)',
    description: 'Maior direcionamento para domínio territorial e o Herói Titã de Obsidiana.',
    oddsRows: [
      { rarity: 'common', primaryPercent: '55%', fourthSlotPercent: '55,56%' },
      { rarity: 'uncommon', primaryPercent: '25%', fourthSlotPercent: '25,25%' },
      { rarity: 'rare', primaryPercent: '14%', fourthSlotPercent: '14,14%' },
      { rarity: 'epic', primaryPercent: '5%', fourthSlotPercent: '5,05%' },
      { rarity: 'legendary', primaryPercent: '1%', fourthSlotPercent: '0%' },
    ],
  },
  {
    type: 'miriades',
    name: 'Pacote Miríades',
    price: 700,
    archetype: 'miriades',
    composition: '3 cartas de Miríades (18) + 1 independente da parcela Miríades (7)',
    description: 'Maior direcionamento para transformações entre mão e deck e a Heroína Quimera das Muitas Formas.',
    oddsRows: [
      { rarity: 'common', primaryPercent: '55%', fourthSlotPercent: '55,56%' },
      { rarity: 'uncommon', primaryPercent: '25%', fourthSlotPercent: '25,25%' },
      { rarity: 'rare', primaryPercent: '14%', fourthSlotPercent: '14,14%' },
      { rarity: 'epic', primaryPercent: '5%', fourthSlotPercent: '5,05%' },
      { rarity: 'legendary', primaryPercent: '1%', fourthSlotPercent: '0%' },
    ],
  },
  {
    type: 'companhia',
    name: 'Pacote Companhia do Elo',
    price: 700,
    archetype: 'companhia',
    composition: '3 cartas da Companhia do Elo (18) + 1 independente da parcela Companhia (7)',
    description: 'Maior direcionamento para vínculos, saídas de campo, trocas táticas e o Herói Mestre dos Laços.',
    oddsRows: [
      { rarity: 'common', primaryPercent: '55%', fourthSlotPercent: '55,56%' },
      { rarity: 'uncommon', primaryPercent: '25%', fourthSlotPercent: '25,25%' },
      { rarity: 'rare', primaryPercent: '14%', fourthSlotPercent: '14,14%' },
      { rarity: 'epic', primaryPercent: '5%', fourthSlotPercent: '5,05%' },
      { rarity: 'legendary', primaryPercent: '1%', fourthSlotPercent: '0%' },
    ],
  },
  {
    type: 'seiva',
    name: 'Pacote Círculo da Seiva',
    price: 700,
    archetype: 'seiva',
    composition: '3 cartas do Círculo da Seiva (18) + 1 independente da parcela Seiva (7)',
    description: 'Maior direcionamento para árvores permanentes, marcadores de crescimento e o Herói Coração da Floresta.',
    oddsRows: [
      { rarity: 'common', primaryPercent: '55%', fourthSlotPercent: '58,51%*' },
      { rarity: 'uncommon', primaryPercent: '25%', fourthSlotPercent: '26,60%*' },
      { rarity: 'rare', primaryPercent: '14%', fourthSlotPercent: '14,89%*' },
      { rarity: 'epic', primaryPercent: '5%', fourthSlotPercent: '0%*' },
      { rarity: 'legendary', primaryPercent: '1%', fourthSlotPercent: '0%' },
    ],
    poolNote:
      '*A parcela independente do Círculo da Seiva (#120–#126) não possui cartas Épicas; no 4º espaço os pesos exatos 55:25:14 (soma 94) são redistribuídos entre Comum, Incomum e Rara.',
  },
];

export function getDuplicateConversionPoints(card: CardDefinition): number {
  if (card.isHero) return 300;
  return RARITY_META[card.rarity].duplicatePoints;
}

export function getCollectionLimit(card: CardDefinition): number {
  return card.isHero ? 1 : 2;
}

export function getMatchReward(
  result: 'win' | 'draw' | 'loss' | 'forfeit'
): number {
  return MATCH_REWARDS[result];
}

function rollWeightedRarity(
  poolIds: number[],
  weights: Record<Rarity, number>,
  rng: () => number
): { rarity: Rarity; candidates: number[] } {
  const byRarity: Record<Rarity, number[]> = {
    common: [],
    uncommon: [],
    rare: [],
    epic: [],
    legendary: [],
  };
  for (const id of poolIds) {
    byRarity[getCard(id).rarity].push(id);
  }

  const rarities: Rarity[] = ['common', 'uncommon', 'rare', 'epic', 'legendary'];
  const eligible = rarities.filter((r) => byRarity[r].length > 0 && weights[r] > 0);
  const totalWeight = eligible.reduce((sum, r) => sum + weights[r], 0);

  if (totalWeight <= 0) {
    // Fallback to any non-empty rarity
    const anyRarity = rarities.find((r) => byRarity[r].length > 0) ?? 'common';
    return { rarity: anyRarity, candidates: byRarity[anyRarity] };
  }

  let roll = rng() * totalWeight;
  for (const r of eligible) {
    roll -= weights[r];
    if (roll < 0) {
      return { rarity: r, candidates: byRarity[r] };
    }
  }
  const last = eligible[eligible.length - 1];
  return { rarity: last, candidates: byRarity[last] };
}

function pickUniform<T>(items: T[], rng: () => number): T {
  const idx = Math.min(items.length - 1, Math.floor(rng() * items.length));
  return items[idx];
}

export interface UnlockedPackFinishEntry {
  cardId: number;
  finishId: CardFinishId;
  slotIndex: number;
}

export interface OpenedPackCard {
  cardId: number;
  rarity: Rarity;
  isDuplicate: boolean;
  isNew: boolean;
  convertedPoints: number;
  newOwnedCount: number;
  slotLabel: string;
  /** Newly unlocked UR finish rolled independently on this slot (null when none). */
  unlockedFinishId?: CardFinishId | null;
}

export interface PackOpenResult {
  transactionId: string;
  packType: PackType;
  pricePaid: number;
  cards: OpenedPackCard[];
  totalConvertedPoints: number;
  nextPoints: number;
  nextCollection: Record<number, number>;
  unlockedFinishes: UnlockedPackFinishEntry[];
  nextUnlockedCardFinishes: Record<number, CardFinishId[]>;
}

function getPackSlots(
  packType: PackType
): Array<{ pool: number[]; weights: Record<Rarity, number>; label: string }> {
  const slots: Array<{ pool: number[]; weights: Record<Rarity, number>; label: string }> = [];
  if (packType === 'general') {
    const allIds = CARDS.map((c) => c.id);
    for (let i = 0; i < 4; i++) {
      slots.push({ pool: allIds, weights: RARITY_WEIGHTS_GENERAL, label: 'Catálogo Geral' });
    }
  } else if (packType === 'independent') {
    for (let i = 0; i < 4; i++) {
      slots.push({
        pool: ARCHETYPE_POOLS.independent,
        weights: RARITY_WEIGHTS_INDEPENDENT,
        label: 'Independente',
      });
    }
  } else {
    for (let i = 0; i < 3; i++) {
      slots.push({
        pool: ARCHETYPE_POOLS[packType],
        weights: RARITY_WEIGHTS_ARCHETYPE,
        label: 'Arquétipo',
      });
    }
    slots.push({
      pool: ARCHETYPE_INDEPENDENT_PARCELS[packType],
      weights: RARITY_WEIGHTS_INDEPENDENT,
      label: 'Parcela Independente',
    });
  }
  return slots;
}

function cloneUnlockedFinishesMap(
  source: Readonly<Record<number, readonly CardFinishId[]>>
): Record<number, CardFinishId[]> {
  const copy: Record<number, CardFinishId[]> = {};
  for (const [k, v] of Object.entries(source)) {
    const id = Number(k);
    if (!Number.isInteger(id) || !Array.isArray(v)) continue;
    const clean = getUnlockedFinishesForCard(id, source);
    if (clean.length > 0) copy[id] = clean;
  }
  return copy;
}

/**
 * Pure transactional pack purchase & opening (Doc Complementar 1.0.0 §11, §12, §14, §16 + UR §7).
 * Resolves card-by-card so duplicate conversion AND UR finish unlocking inside the same pack are exact.
 * - Never alters rarity weights, pools, prices, duplicate values, or collection limits.
 * - Independent 5% UR finish roll runs ONLY on Rare/Epic/Legendary pulls with >= 1 locked finish.
 * - Never unlocks two finishes in a single card slot; never auto-selects the unlocked finish.
 */
export function openPackTransaction(
  packType: PackType,
  currentPoints: number,
  currentCollection: Record<number, number>,
  rng: () => number = Math.random,
  transactionId: string = `pack-${Date.now()}-${Math.floor(Math.random() * 1e6)}`,
  currentUnlockedFinishes: Readonly<Record<number, readonly CardFinishId[]>> = {}
): PackOpenResult {
  const price = PACK_PRICES[packType];
  if (currentPoints < price) {
    throw new Error(`Pontos insuficientes: necessário ${price}, disponível ${currentPoints}.`);
  }

  const slots = getPackSlots(packType);
  const nextCollection: Record<number, number> = { ...currentCollection };
  const nextUnlockedCardFinishes = cloneUnlockedFinishesMap(currentUnlockedFinishes);
  const opened: OpenedPackCard[] = [];
  const unlockedFinishes: UnlockedPackFinishEntry[] = [];
  let totalConvertedPoints = 0;

  for (let slotIndex = 0; slotIndex < slots.length; slotIndex++) {
    const slot = slots[slotIndex];
    const { candidates } = rollWeightedRarity(slot.pool, slot.weights, rng);
    const cardId = pickUniform(candidates, rng);
    const card = getCard(cardId);
    const prevCount = nextCollection[cardId] ?? 0;
    const limit = getCollectionLimit(card);

    // Independent 5% UR finish check (runs equally for new copies AND duplicates converted to Points)
    let unlockedFinishId: CardFinishId | null = null;
    if (CARD_FINISH_ELIGIBLE_RARITIES.has(card.rarity)) {
      const lockedForCard = getLockedFinishesForCard(cardId, nextUnlockedCardFinishes);
      if (lockedForCard.length > 0) {
        const urRoll = rng();
        if (urRoll < CARD_FINISH_BOOSTER_CHANCE) {
          unlockedFinishId =
            lockedForCard.length === 1 ? lockedForCard[0] : pickUniform(lockedForCard, rng);
          const existing = nextUnlockedCardFinishes[cardId] ?? [];
          nextUnlockedCardFinishes[cardId] = [...existing, unlockedFinishId];
          unlockedFinishes.push({ cardId, finishId: unlockedFinishId, slotIndex });
        }
      }
    }

    if (prevCount >= limit) {
      const converted = getDuplicateConversionPoints(card);
      totalConvertedPoints += converted;
      opened.push({
        cardId,
        rarity: card.rarity,
        isDuplicate: true,
        isNew: false,
        convertedPoints: converted,
        newOwnedCount: prevCount,
        slotLabel: slot.label,
        unlockedFinishId,
      });
    } else {
      const updated = prevCount + 1;
      nextCollection[cardId] = updated;
      opened.push({
        cardId,
        rarity: card.rarity,
        isDuplicate: false,
        isNew: prevCount === 0,
        convertedPoints: 0,
        newOwnedCount: updated,
        slotLabel: slot.label,
        unlockedFinishId,
      });
    }
  }

  return {
    transactionId,
    packType,
    pricePaid: price,
    cards: opened,
    totalConvertedPoints,
    nextPoints: currentPoints - price + totalConvertedPoints,
    nextCollection,
    unlockedFinishes,
    nextUnlockedCardFinishes,
  };
}

export interface PackUrOddsSummary {
  packType: PackType;
  /** Exact probability [0..1] of unlocking at least one UR finish in a 4-card pack */
  atLeastOneChance: number;
  /** Per-slot probability [0..1] for primary slots (all 4 for general/independent, slots 1–3 for archetype) */
  perSlotPrimaryChance: number;
  /** Per-slot probability [0..1] for the 4th independent parcel slot (archetype packs only) */
  perSlotFourthChance: number | null;
  /** Count of distinct cards in this pack's effective pool with >= 1 locked UR finish */
  eligibleCardsRemaining: number;
  /** Total locked UR finishes remaining across this pack's pool */
  lockedFinishesRemaining: number;
  /** Total UR finishes cataloged across this pack's pool */
  totalFinishesInPool: number;
  /** Exact number of slots in this pack (always 4) */
  slotCount: number;
}

function computeSlotUrChance(
  poolIds: readonly number[],
  weights: Record<Rarity, number>,
  unlockedFinishes: Readonly<Record<number, readonly CardFinishId[]>>
): number {
  const byRarity: Record<Rarity, number[]> = {
    common: [],
    uncommon: [],
    rare: [],
    epic: [],
    legendary: [],
  };
  for (const id of poolIds) {
    byRarity[getCard(id).rarity].push(id);
  }
  const rarities: Rarity[] = ['common', 'uncommon', 'rare', 'epic', 'legendary'];
  const activeRarities = rarities.filter((r) => byRarity[r].length > 0 && weights[r] > 0);
  const totalWeight = activeRarities.reduce((sum, r) => sum + weights[r], 0);
  if (totalWeight <= 0) return 0;

  let slotChance = 0;
  for (const r of activeRarities) {
    if (!CARD_FINISH_ELIGIBLE_RARITIES.has(r)) continue;
    const ids = byRarity[r];
    const eligibleCount = ids.filter(
      (id) => getLockedFinishesForCard(id, unlockedFinishes).length > 0
    ).length;
    if (eligibleCount === 0) continue;
    const pRarity = weights[r] / totalWeight;
    const pCardEligible = eligibleCount / ids.length;
    slotChance += pRarity * pCardEligible * CARD_FINISH_BOOSTER_CHANCE;
  }
  return slotChance;
}

/**
 * Exact dynamic probability of unlocking at least one UR finish in the given pack,
 * recalculated directly from the pack's real pools, rarity weights, slot count (4),
 * and the player's currently unlocked UR finishes.
 */
export function calculatePackUrOdds(
  packType: PackType,
  unlockedFinishes: Readonly<Record<number, readonly CardFinishId[]>> = {}
): PackUrOddsSummary {
  const slots = getPackSlots(packType);
  const slotChances = slots.map((s) => computeSlotUrChance(s.pool, s.weights, unlockedFinishes));
  const noUrProb = slotChances.reduce((acc, p) => acc * (1 - p), 1);
  const atLeastOneChance = Math.max(0, Math.min(1, 1 - noUrProb));

  const uniquePoolIds = new Set<number>();
  for (const s of slots) {
    for (const id of s.pool) uniquePoolIds.add(id);
  }

  let eligibleCardsRemaining = 0;
  let lockedFinishesRemaining = 0;
  let totalFinishesInPool = 0;
  for (const id of uniquePoolIds) {
    const all = getCardAvailableFinishes(id);
    if (all.length === 0) continue;
    const card = getCard(id);
    if (!CARD_FINISH_ELIGIBLE_RARITIES.has(card.rarity)) continue;
    totalFinishesInPool += all.length;
    const locked = getLockedFinishesForCard(id, unlockedFinishes).length;
    lockedFinishesRemaining += locked;
    if (locked > 0) eligibleCardsRemaining += 1;
  }

  return {
    packType,
    atLeastOneChance,
    perSlotPrimaryChance: slotChances[0] ?? 0,
    perSlotFourthChance:
      packType !== 'general' && packType !== 'independent' ? slotChances[3] ?? 0 : null,
    eligibleCardsRemaining,
    lockedFinishesRemaining,
    totalFinishesInPool,
    slotCount: slots.length,
  };
}

export interface UnlockFinishResult {
  cardId: number;
  finishId: CardFinishId;
  pricePaid: number;
  nextPoints: number;
  nextUnlockedCardFinishes: Record<number, CardFinishId[]>;
}

/**
 * Pure atomic cosmetic finish unlock transaction (20.000 Pontos fixed per locked variant).
 * - Requires owning >= 1 copy of the base card in collection.
 * - Never consumes the card or alters copy counts.
 * - Rejects unknown finishes, already-unlocked finishes, and insufficient points.
 */
export function unlockCardFinishTransaction(
  cardId: number,
  finishId: CardFinishId,
  currentPoints: number,
  currentCollection: Readonly<Record<number, number>>,
  currentUnlockedFinishes: Readonly<Record<number, readonly CardFinishId[]>>
): UnlockFinishResult {
  const card = findCard(cardId);
  if (!card) {
    throw new Error('Carta inválida.');
  }
  const owned = Math.max(0, Math.floor(currentCollection[cardId] ?? 0));
  if (owned < 1) {
    throw new Error(`Você precisa possuir pelo menos 1 cópia de ${card.name} para desbloquear variantes.`);
  }
  if (!isValidCardFinishForCard(cardId, finishId)) {
    throw new Error('Acabamento UR indisponível para esta carta.');
  }
  const existing = getUnlockedFinishesForCard(cardId, currentUnlockedFinishes);
  if (existing.includes(finishId)) {
    throw new Error('Este acabamento UR já está desbloqueado.');
  }
  if (!Number.isFinite(currentPoints) || currentPoints < CARD_FINISH_UNLOCK_COST) {
    throw new Error(
      `Pontos insuficientes: necessário ${CARD_FINISH_UNLOCK_COST.toLocaleString('pt-BR')}, disponível ${Math.max(0, Math.floor(currentPoints)).toLocaleString('pt-BR')}.`
    );
  }
  const nextUnlockedCardFinishes = cloneUnlockedFinishesMap(currentUnlockedFinishes);
  nextUnlockedCardFinishes[cardId] = [...existing, finishId];
  return {
    cardId,
    finishId,
    pricePaid: CARD_FINISH_UNLOCK_COST,
    nextPoints: Math.floor(currentPoints) - CARD_FINISH_UNLOCK_COST,
    nextUnlockedCardFinishes,
  };
}

export interface MissingCardEntry {
  cardId: number;
  owned: number;
  required: number;
}

export interface DeckValidationResult {
  valid: boolean;
  totalCards: number;
  heroCount: number;
  heroIds: number[];
  missingCards: MissingCardEntry[];
  errors: string[];
}

/**
 * Validates deck strictly against GDD 1.0.3 §2.2 & §9.5 (30 cards, max 2 per non-hero, max 1 hero total).
 * Never throws on non-existent, out-of-range, or non-integer card IDs.
 */
export function validateDeck(
  cardIds: ReadonlyArray<unknown>,
  collection?: Record<number, number>
): DeckValidationResult {
  const errors: string[] = [];
  const counts: Record<number, number> = {};
  const invalidIds: string[] = [];
  const missingCards: MissingCardEntry[] = [];
  let heroCount = 0;
  const heroIds: number[] = [];

  if (!Array.isArray(cardIds)) {
    return {
      valid: false,
      totalCards: 0,
      heroCount: 0,
      heroIds: [],
      missingCards: [],
      errors: ['Lista de cartas inválida.'],
    };
  }

  for (const rawId of cardIds) {
    if (typeof rawId !== 'number' || !Number.isInteger(rawId) || rawId < 1 || rawId > CARDS.length) {
      invalidIds.push(String(rawId));
      continue;
    }
    const card = findCard(rawId);
    if (!card) {
      invalidIds.push(String(rawId));
      continue;
    }
    counts[rawId] = (counts[rawId] ?? 0) + 1;
    if (card.isHero) {
      heroCount++;
      if (!heroIds.includes(rawId)) heroIds.push(rawId);
    }
  }

  if (invalidIds.length > 0) {
    const sample = invalidIds.slice(0, 5).join(', ');
    errors.push(
      `O deck contém ${invalidIds.length} ID${invalidIds.length > 1 ? 's' : ''} de carta inválido${invalidIds.length > 1 ? 's' : ''} (${sample}${invalidIds.length > 5 ? '…' : ''}).`
    );
  }

  if (cardIds.length !== 30) {
    errors.push(`O deck precisa ter exatamente 30 cartas (atual: ${cardIds.length}).`);
  }

  if (heroCount > 1) {
    errors.push(`Cada deck pode conter no máximo 1 Herói no total (atual: ${heroCount}).`);
  }

  for (const [idStr, cnt] of Object.entries(counts)) {
    const id = Number(idStr);
    const card = findCard(id);
    if (!card) continue;
    const cap = card.isHero ? 1 : 2;
    if (cnt > cap) {
      errors.push(`${card.name}: máximo de ${cap} cópia${cap > 1 ? 's' : ''} por deck (atual: ${cnt}).`);
    }
    if (collection) {
      const owned = Math.max(0, Math.floor(collection[id] ?? 0));
      if (cnt > owned) {
        missingCards.push({ cardId: id, owned, required: cnt });
        errors.push(`${card.name}: você possui ${owned} na coleção, mas incluiu ${cnt}.`);
      }
    }
  }

  return {
    valid: errors.length === 0,
    totalCards: cardIds.length,
    heroCount,
    heroIds,
    missingCards,
    errors,
  };
}

/**
 * Validates whether a deck can enter a match.
 * Official starter decks are free ready-to-play (no individual ownership required);
 * custom decks strictly require ownership of every card in `collection`.
 */
export function validatePlayableDeck(
  deck: DeckDefinition,
  collection: Record<number, number>
): DeckValidationResult {
  const isOfficialStarter = Boolean(deck.isStarter) && isStarterDeckId(deck.id);
  return validateDeck(deck.cards, isOfficialStarter ? undefined : collection);
}
