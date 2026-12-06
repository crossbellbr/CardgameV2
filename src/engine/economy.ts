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
    composition: '4 cartas de qualquer pool do catálogo (01–126)',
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
    composition: '3 cartas de Ferrúneos (14) + 1 independente da parcela Ferrúnea (7)',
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
    composition: '3 cartas da Vigília (14) + 1 independente da parcela Vigília (7)',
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
    composition: '3 cartas de Orun (14) + 1 independente da parcela Orun (7)',
    description: 'Maior direcionamento para domínio territorial e o Herói Titã de Obsidiana.',
    oddsRows: [
      { rarity: 'common', primaryPercent: '0%*', fourthSlotPercent: '55,56%' },
      { rarity: 'uncommon', primaryPercent: '55,56%*', fourthSlotPercent: '25,25%' },
      { rarity: 'rare', primaryPercent: '31,11%*', fourthSlotPercent: '14,14%' },
      { rarity: 'epic', primaryPercent: '11,11%*', fourthSlotPercent: '5,05%' },
      { rarity: 'legendary', primaryPercent: '2,22%*', fourthSlotPercent: '0%' },
    ],
    poolNote:
      '*A tabela oficial (§12.1) não possui cartas Comuns em Despertos de Orun; nos 3 espaços do arquétipo os pesos exatos 25:14:5:1 são redistribuídos entre as raridades existentes.',
  },
  {
    type: 'miriades',
    name: 'Pacote Miríades',
    price: 700,
    archetype: 'miriades',
    composition: '3 cartas de Miríades (14) + 1 independente da parcela Miríades (7)',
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
    composition: '3 cartas da Companhia do Elo (14) + 1 independente da parcela Companhia (7)',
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
    composition: '3 cartas do Círculo da Seiva (14) + 1 independente da parcela Seiva (7)',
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

export interface OpenedPackCard {
  cardId: number;
  rarity: Rarity;
  isDuplicate: boolean;
  isNew: boolean;
  convertedPoints: number;
  newOwnedCount: number;
  slotLabel: string;
}

export interface PackOpenResult {
  transactionId: string;
  packType: PackType;
  pricePaid: number;
  cards: OpenedPackCard[];
  totalConvertedPoints: number;
  nextPoints: number;
  nextCollection: Record<number, number>;
}

/**
 * Pure transactional pack purchase & opening (Doc Complementar 1.0.0 §11, §12, §14, §16).
 * Resolves card-by-card so duplicate conversion inside the same pack is exact.
 */
export function openPackTransaction(
  packType: PackType,
  currentPoints: number,
  currentCollection: Record<number, number>,
  rng: () => number = Math.random,
  transactionId: string = `pack-${Date.now()}-${Math.floor(Math.random() * 1e6)}`
): PackOpenResult {
  const price = PACK_PRICES[packType];
  if (currentPoints < price) {
    throw new Error(`Pontos insuficientes: necessário ${price}, disponível ${currentPoints}.`);
  }

  const slots: Array<{ pool: number[]; weights: Record<Rarity, number>; label: string }> = [];
  const allIds = CARDS.map((c) => c.id);

  if (packType === 'general') {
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

  const nextCollection: Record<number, number> = { ...currentCollection };
  const opened: OpenedPackCard[] = [];
  let totalConvertedPoints = 0;

  for (const slot of slots) {
    const { candidates } = rollWeightedRarity(slot.pool, slot.weights, rng);
    const cardId = pickUniform(candidates, rng);
    const card = getCard(cardId);
    const prevCount = nextCollection[cardId] ?? 0;
    const limit = getCollectionLimit(card);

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
