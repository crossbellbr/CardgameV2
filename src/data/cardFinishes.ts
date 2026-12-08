import {
  Archetype,
  ARCHETYPE_META,
  CARDS,
  findCard,
  PlayableArchetype,
  Rarity,
} from './cards';
import { BUILTIN_CARD_ART } from './assets';
import type { PackType } from '../engine/economy';

/**
 * Stable identifiers for cosmetic Ultra-Rare (UR) card finishes.
 * Separated strictly from CARDS, BUILTIN_CARD_ART, and CARD_ART_MANIFEST:
 * a finish NEVER creates a new card, changes cardId, alters ATK/rarity/rules,
 * or modifies collection copy limits.
 */
export type CardFinishId = 'prisma_estelar' | 'gravura_astral' | 'veu_cromatico';
export type ActiveCardFinish = CardFinishId | 'normal';

export const ALL_CARD_FINISH_IDS: readonly CardFinishId[] = [
  'prisma_estelar',
  'gravura_astral',
  'veu_cromatico',
] as const;

export const VALID_CARD_FINISH_SET: ReadonlySet<string> = new Set<string>(ALL_CARD_FINISH_IDS);

/** Fixed cosmetic unlock cost per locked finish (20.000 Pontos). */
export const CARD_FINISH_UNLOCK_COST = 20_000;

/** Independent chance per eligible Rare/Epic/Legendary pull with >= 1 locked finish. */
export const CARD_FINISH_BOOSTER_CHANCE = 0.05;

export const CARD_FINISH_ELIGIBLE_RARITIES: ReadonlySet<Rarity> = new Set<Rarity>([
  'rare',
  'epic',
  'legendary',
]);

export interface CardFinishMeta {
  id: CardFinishId;
  label: string;
  shortLabel: string;
  tagline: string;
  description: string;
  cssClass: string;
  swatchClass: string;
  accentColor: string;
}

export const CARD_FINISH_META: Record<CardFinishId, CardFinishMeta> = {
  prisma_estelar: {
    id: 'prisma_estelar',
    label: 'Prisma Estelar',
    shortLabel: 'Prisma',
    tagline: 'Refração prismática em faixas finas',
    description:
      'Feixes diagonais e verticais de difração RGB percorrem moldura e ilustração com brilho metálico controlado.',
    cssClass: 'card-ur-prisma',
    swatchClass: 'ur-swatch-prisma',
    accentColor: '#E8C988',
  },
  gravura_astral: {
    id: 'gravura_astral',
    label: 'Gravura Astral',
    shortLabel: 'Gravura',
    tagline: 'Microgravuras em metal envelhecido',
    description:
      'Linhas geométricas irregulares e relevo gravado com reflexos RGB lentos concentrados nas bordas e na cena.',
    cssClass: 'card-ur-gravura',
    swatchClass: 'ur-swatch-gravura',
    accentColor: '#9AC9C0',
  },
  veu_cromatico: {
    id: 'veu_cromatico',
    label: 'Véu Cromático',
    shortLabel: 'Véu',
    tagline: 'Interferência líquida iridescente',
    description:
      'Ondulações cromáticas orgânicas e amplas com transição contínua de tonalidades sob luz sombria.',
    cssClass: 'card-ur-veu',
    swatchClass: 'ur-swatch-veu',
    accentColor: '#D4A8C4',
  },
};

const ALL_THREE_HERO_FINISHES: readonly CardFinishId[] = [
  'prisma_estelar',
  'gravura_astral',
  'veu_cromatico',
] as const;

/**
 * Explicit initial catalog of 35 UR finishes distributed across 23 official cards:
 * - 6 Legendary Heroes × 3 finishes = 18
 * - 17 special Rare/Epic non-Hero cards × 1 finish = 17
 * Extensible for future finishes without structural changes.
 */
export const CARD_FINISH_CATALOG: Readonly<Partial<Record<number, readonly CardFinishId[]>>> = {
  // 6 Heróis Lendários — 3 variantes cada (18)
  1: ALL_THREE_HERO_FINISHES, // #1 Colosso da Bigorna
  14: ALL_THREE_HERO_FINISHES, // #14 Arauto da Cinza
  25: ALL_THREE_HERO_FINISHES, // #25 Titã de Obsidiana
  71: ALL_THREE_HERO_FINISHES, // #71 Quimera das Muitas Formas
  78: ALL_THREE_HERO_FINISHES, // #78 Mestre dos Laços
  100: ALL_THREE_HERO_FINISHES, // #100 Coração da Floresta

  // 17 Cartas especiais não-Herói — 1 variante cada (17)
  2: ['prisma_estelar'], // #2 Mestre da Forja
  7: ['gravura_astral'], // #7 Lâmina Rubra
  15: ['veu_cromatico'], // #15 Cão de Fuligem
  22: ['prisma_estelar'], // #22 Pira de Cinzas
  27: ['gravura_astral'], // #27 Devorador de Pedra
  28: ['veu_cromatico'], // #28 Guardião do Monólito
  49: ['prisma_estelar'], // #49 Terreno Instável
  53: ['gravura_astral'], // #53 Dissipar Encanto
  58: ['veu_cromatico'], // #58 Véu de Cinzas
  59: ['prisma_estelar'], // #59 Lastro de Basalto
  63: ['gravura_astral'], // #63 Quebra-Rocha
  68: ['veu_cromatico'], // #68 Brumálio Tempestuoso
  79: ['prisma_estelar'], // #79 Domadora das Trilhas
  80: ['gravura_astral'], // #80 Corcel de Luar
  84: ['veu_cromatico'], // #84 Grifo de Carga
  102: ['prisma_estelar'], // #102 Muda da Árvore-Mãe
  103: ['gravura_astral'], // #103 Bosque de Raízes Cruzadas
};

export const UR_CATALOG_CARD_IDS: readonly number[] = Object.keys(CARD_FINISH_CATALOG)
  .map(Number)
  .sort((a, b) => a - b);

export const TOTAL_UR_CARD_COUNT = UR_CATALOG_CARD_IDS.length; // 23
export const TOTAL_UR_FINISH_COUNT = UR_CATALOG_CARD_IDS.reduce(
  (sum, id) => sum + (CARD_FINISH_CATALOG[id]?.length ?? 0),
  0
); // 35

export function getCardAvailableFinishes(cardId: number): readonly CardFinishId[] {
  return CARD_FINISH_CATALOG[cardId] ?? [];
}

export function cardHasFinishes(cardId: number): boolean {
  return (CARD_FINISH_CATALOG[cardId]?.length ?? 0) > 0;
}

export function isValidCardFinishForCard(cardId: number, finishId: unknown): finishId is CardFinishId {
  if (typeof finishId !== 'string' || !VALID_CARD_FINISH_SET.has(finishId)) return false;
  const list = CARD_FINISH_CATALOG[cardId];
  return Boolean(list && list.includes(finishId as CardFinishId));
}

export function getUnlockedFinishesForCard(
  cardId: number,
  unlockedMap?: Readonly<Record<number, readonly CardFinishId[]>>
): CardFinishId[] {
  const allowed = CARD_FINISH_CATALOG[cardId];
  if (!allowed || !unlockedMap) return [];
  const raw = unlockedMap[cardId];
  if (!Array.isArray(raw) || raw.length === 0) return [];
  const seen = new Set<CardFinishId>();
  const out: CardFinishId[] = [];
  for (const f of raw) {
    if (allowed.includes(f) && !seen.has(f)) {
      seen.add(f);
      out.push(f);
    }
  }
  return out;
}

export function getLockedFinishesForCard(
  cardId: number,
  unlockedMap?: Readonly<Record<number, readonly CardFinishId[]>>
): CardFinishId[] {
  const allowed = CARD_FINISH_CATALOG[cardId];
  if (!allowed || allowed.length === 0) return [];
  const unlocked = new Set(getUnlockedFinishesForCard(cardId, unlockedMap));
  return allowed.filter((f) => !unlocked.has(f));
}

export function isCardEligibleForBoosterUr(
  cardId: number,
  rarity: Rarity,
  unlockedMap?: Readonly<Record<number, readonly CardFinishId[]>>
): boolean {
  if (!CARD_FINISH_ELIGIBLE_RARITIES.has(rarity)) return false;
  return getLockedFinishesForCard(cardId, unlockedMap).length > 0;
}

/**
 * Resolves the active cosmetic finish strictly for a PLAYER-owned card.
 * Always verifies the chosen finish is genuinely unlocked for that cardId.
 * NEVER call this for AI/opponent cards (pass 'normal' explicitly instead).
 */
export function resolvePlayerCardFinish(
  cardId: number,
  selectedMap?: Readonly<Record<number, CardFinishId>>,
  unlockedMap?: Readonly<Record<number, readonly CardFinishId[]>>
): ActiveCardFinish {
  if (!selectedMap || !unlockedMap) return 'normal';
  const chosen = selectedMap[cardId];
  if (!chosen || !isValidCardFinishForCard(cardId, chosen)) return 'normal';
  const unlocked = getUnlockedFinishesForCard(cardId, unlockedMap);
  return unlocked.includes(chosen) ? chosen : 'normal';
}

export function countUnlockedFinishes(
  unlockedMap?: Readonly<Record<number, readonly CardFinishId[]>>
): number {
  let total = 0;
  for (const cardId of UR_CATALOG_CARD_IDS) {
    total += getUnlockedFinishesForCard(cardId, unlockedMap).length;
  }
  return total;
}

export interface ArchetypeCollectionProgress {
  archetype: Archetype;
  label: string;
  accent: string;
  ownedUnique: number;
  totalUnique: number;
  ownedCopies: number;
  maxCopies: number;
  complete: boolean;
  urUnlocked: number;
  urTotal: number;
}

export interface CollectorProgressSnapshot {
  ownedUnique: number;
  totalUnique: number;
  ownedCopies: number;
  maxCopies: number;
  heroesOwned: number;
  heroesTotal: number;
  urUnlocked: number;
  urLocked: number;
  urTotal: number;
  byArchetype: ArchetypeCollectionProgress[];
  completedArchetypes: Archetype[];
}

const ARCHETYPE_ORDER: readonly Archetype[] = [
  'ferruneos',
  'vigilia',
  'orun',
  'miriades',
  'companhia',
  'seiva',
  'independent',
] as const;

export function getCollectorProgress(
  collection: Readonly<Record<number, number>>,
  unlockedFinishes?: Readonly<Record<number, readonly CardFinishId[]>>
): CollectorProgressSnapshot {
  let ownedUnique = 0;
  let ownedCopies = 0;
  let maxCopies = 0;
  let heroesOwned = 0;
  let heroesTotal = 0;

  const byArchMap = new Map<
    Archetype,
    {
      ownedUnique: number;
      totalUnique: number;
      ownedCopies: number;
      maxCopies: number;
      urUnlocked: number;
      urTotal: number;
    }
  >();

  for (const a of ARCHETYPE_ORDER) {
    byArchMap.set(a, {
      ownedUnique: 0,
      totalUnique: 0,
      ownedCopies: 0,
      maxCopies: 0,
      urUnlocked: 0,
      urTotal: 0,
    });
  }

  for (const card of CARDS) {
    const cap = card.isHero ? 1 : 2;
    const owned = Math.min(cap, Math.max(0, Math.floor(collection[card.id] ?? 0)));
    const bucket = byArchMap.get(card.archetype)!;
    bucket.totalUnique += 1;
    bucket.maxCopies += cap;
    bucket.ownedCopies += owned;
    maxCopies += cap;
    ownedCopies += owned;
    if (owned > 0) {
      ownedUnique += 1;
      bucket.ownedUnique += 1;
    }
    if (card.isHero) {
      heroesTotal += 1;
      if (owned > 0) heroesOwned += 1;
    }
    const cardFinishes = CARD_FINISH_CATALOG[card.id];
    if (cardFinishes && cardFinishes.length > 0) {
      bucket.urTotal += cardFinishes.length;
      bucket.urUnlocked += getUnlockedFinishesForCard(card.id, unlockedFinishes).length;
    }
  }

  const byArchetype: ArchetypeCollectionProgress[] = ARCHETYPE_ORDER.map((a) => {
    const b = byArchMap.get(a)!;
    return {
      archetype: a,
      label: ARCHETYPE_META[a].label,
      accent: ARCHETYPE_META[a].light,
      ownedUnique: b.ownedUnique,
      totalUnique: b.totalUnique,
      ownedCopies: b.ownedCopies,
      maxCopies: b.maxCopies,
      complete: b.totalUnique > 0 && b.ownedUnique >= b.totalUnique,
      urUnlocked: b.urUnlocked,
      urTotal: b.urTotal,
    };
  });

  const urUnlocked = countUnlockedFinishes(unlockedFinishes);
  return {
    ownedUnique,
    totalUnique: CARDS.length,
    ownedCopies,
    maxCopies,
    heroesOwned,
    heroesTotal,
    urUnlocked,
    urLocked: Math.max(0, TOTAL_UR_FINISH_COUNT - urUnlocked),
    urTotal: TOTAL_UR_FINISH_COUNT,
    byArchetype,
    completedArchetypes: byArchetype.filter((b) => b.complete).map((b) => b.archetype),
  };
}

/**
 * The 4 illustrations reserved exclusively for the main menu navigation cards.
 * MUST NEVER be used to decorate booster boxes or pouches (§2).
 */
export const MAIN_MENU_RESERVED_ART_IDS: readonly number[] = [1, 71, 78, 100] as const;

export type PackLayoutVariant =
  | 'hex_mosaic'
  | 'frontier_split'
  | 'forge_diagonal'
  | 'cinder_triptych'
  | 'monolith_pillars'
  | 'prism_shards'
  | 'crest_banner'
  | 'canopy_arch';

export interface PackPackagingConfig {
  type: PackType;
  /** Distinct layout composition id so each of the 8 packages feels physically unique */
  layout: PackLayoutVariant;
  /** Complete list of source card IDs mapped per §2.1 (all verified in BUILTIN_CARD_ART, zero menu cards) */
  artCardIds: readonly number[];
  primaryCardId: number;
  secondaryCardIds: readonly number[];
  leftSideCardId: number;
  rightSideCardId: number;
  lidCardId: number;
  backCardId: number;
  editionCode: string;
  shortTitle: string;
  tagline: string;
  finishLabel: string;
  archetype?: PlayableArchetype;
  accent: string;
  foilPrimary: string;
  foilDark: string;
  foilRim: string;
  trimGold: string;
  innerLining: string;
  glowRgba: string;
  /** Subtle focal tweaks for the 5 individual booster pouches inside the display box */
  boosterCrops: readonly string[];
}

export const PACK_PACKAGING_CONFIG: Record<PackType, PackPackagingConfig> = {
  general: {
    type: 'general',
    layout: 'hex_mosaic',
    artCardIds: [54, 2, 14, 64, 79, 92],
    primaryCardId: 54,
    secondaryCardIds: [2, 14, 64, 79, 92],
    leftSideCardId: 14,
    rightSideCardId: 79,
    lidCardId: 54,
    backCardId: 92,
    editionCode: 'SÉRIE I · 01–150',
    shortTitle: 'Geral',
    tagline: 'Relíquias do Catálogo Completo',
    finishLabel: 'Laminado Bronze Antigo',
    accent: '#F3D49B',
    foilPrimary: '#241D15',
    foilDark: '#0D0E12',
    foilRim: '#9C8150',
    trimGold: '#DFBC78',
    innerLining: '#181410',
    glowRgba: 'rgba(223, 188, 120, 0.24)',
    boosterCrops: ['50% 54%', '46% 58%', '54% 50%', '48% 60%', '52% 52%'],
  },
  independent: {
    type: 'independent',
    layout: 'frontier_split',
    artCardIds: [37, 43, 49, 63],
    primaryCardId: 63,
    secondaryCardIds: [37, 43, 49],
    leftSideCardId: 37,
    rightSideCardId: 43,
    lidCardId: 49,
    backCardId: 49,
    editionCode: 'SÉRIE I · 42 CARTAS',
    shortTitle: 'Independente',
    tagline: 'Feras, Fronteira e Rupturas',
    finishLabel: 'Película Aço Escovado',
    accent: '#E6DFD1',
    foilPrimary: '#1E232A',
    foilDark: '#0E1014',
    foilRim: '#7D858C',
    trimGold: '#CFC3A8',
    innerLining: '#14171C',
    glowRgba: 'rgba(207, 195, 168, 0.2)',
    boosterCrops: ['50% 34%', '44% 38%', '55% 32%', '47% 40%', '52% 36%'],
  },
  ferruneos: {
    type: 'ferruneos',
    layout: 'forge_diagonal',
    artCardIds: [2, 7, 9],
    primaryCardId: 2,
    secondaryCardIds: [7, 9],
    leftSideCardId: 7,
    rightSideCardId: 9,
    lidCardId: 7,
    backCardId: 9,
    editionCode: 'ARQ · FERRÚNEOS',
    shortTitle: 'Ferrúneos',
    tagline: 'Forjadores do Impossível',
    finishLabel: 'Cobre Forjado & Fuligem',
    accent: '#F4BC68',
    foilPrimary: '#2D1D14',
    foilDark: '#100E0E',
    foilRim: '#A85E32',
    trimGold: '#F2B45B',
    innerLining: '#1B130E',
    glowRgba: 'rgba(242, 180, 91, 0.26)',
    boosterCrops: ['50% 32%', '46% 36%', '54% 28%', '48% 38%', '52% 30%'],
  },
  vigilia: {
    type: 'vigilia',
    layout: 'cinder_triptych',
    artCardIds: [14, 15, 22],
    primaryCardId: 14,
    secondaryCardIds: [15, 22],
    leftSideCardId: 15,
    rightSideCardId: 22,
    lidCardId: 22,
    backCardId: 15,
    editionCode: 'ARQ · VIGÍLIA',
    shortTitle: 'Vigília de Véspera',
    tagline: 'Herdeiros das Cinzas',
    finishLabel: 'Laca Carmesim & Brasa',
    accent: '#F0977B',
    foilPrimary: '#2D1617',
    foilDark: '#120D0F',
    foilRim: '#9E3D2E',
    trimGold: '#E58A43',
    innerLining: '#1B1011',
    glowRgba: 'rgba(229, 138, 67, 0.25)',
    boosterCrops: ['50% 20%', '46% 24%', '54% 18%', '49% 28%', '52% 22%'],
  },
  orun: {
    type: 'orun',
    layout: 'monolith_pillars',
    artCardIds: [25, 27, 28],
    primaryCardId: 25,
    secondaryCardIds: [27, 28],
    leftSideCardId: 27,
    rightSideCardId: 28,
    lidCardId: 28,
    backCardId: 27,
    editionCode: 'ARQ · ORUN',
    shortTitle: 'Despertos de Orun',
    tagline: 'Ecos da Primeira Era',
    finishLabel: 'Obsidiana & Jade Mineral',
    accent: '#9ECFC5',
    foilPrimary: '#142228',
    foilDark: '#0B1014',
    foilRim: '#4E756F',
    trimGold: '#81A7A0',
    innerLining: '#0F181C',
    glowRgba: 'rgba(129, 167, 160, 0.25)',
    boosterCrops: ['50% 18%', '47% 23%', '53% 20%', '48% 26%', '52% 19%'],
  },
  miriades: {
    type: 'miriades',
    layout: 'prism_shards',
    artCardIds: [64, 65, 68],
    primaryCardId: 68,
    secondaryCardIds: [64, 65],
    leftSideCardId: 64,
    rightSideCardId: 65,
    lidCardId: 64,
    backCardId: 65,
    editionCode: 'ARQ · MIRÍADES',
    shortTitle: 'Miríades',
    tagline: 'Povos de Muitas Formas',
    finishLabel: 'Folha Ametista Fumê',
    accent: '#D9CBE1',
    foilPrimary: '#281F31',
    foilDark: '#100D15',
    foilRim: '#755E8A',
    trimGold: '#D2C4D9',
    innerLining: '#17121E',
    glowRgba: 'rgba(210, 196, 217, 0.24)',
    boosterCrops: ['50% 24%', '45% 28%', '55% 22%', '48% 30%', '52% 26%'],
  },
  companhia: {
    type: 'companhia',
    layout: 'crest_banner',
    artCardIds: [79, 80, 84],
    primaryCardId: 79,
    secondaryCardIds: [80, 84],
    leftSideCardId: 80,
    rightSideCardId: 84,
    lidCardId: 80,
    backCardId: 84,
    editionCode: 'ARQ · COMPANHIA',
    shortTitle: 'Companhia do Elo',
    tagline: 'Guardiões do Vínculo',
    finishLabel: 'Veludo Ardósia & Latão',
    accent: '#D8AB69',
    foilPrimary: '#1A2B2A',
    foilDark: '#0F1112',
    foilRim: '#3B6360',
    trimGold: '#C99B59',
    innerLining: '#121B1B',
    glowRgba: 'rgba(201, 155, 89, 0.24)',
    boosterCrops: ['50% 24%', '46% 29%', '54% 24%', '49% 32%', '52% 26%'],
  },
  seiva: {
    type: 'seiva',
    layout: 'canopy_arch',
    artCardIds: [92, 102, 103],
    primaryCardId: 103,
    secondaryCardIds: [92, 102],
    leftSideCardId: 92,
    rightSideCardId: 102,
    lidCardId: 92,
    backCardId: 102,
    editionCode: 'ARQ · SEIVA',
    shortTitle: 'Círculo da Seiva',
    tagline: 'Guardiões do Florescimento',
    finishLabel: 'Musgo Profundo & Pétala',
    accent: '#E0AEC6',
    foilPrimary: '#1A2C21',
    foilDark: '#0D1410',
    foilRim: '#4C765A',
    trimGold: '#C78BA7',
    innerLining: '#111B15',
    glowRgba: 'rgba(199, 139, 167, 0.24)',
    boosterCrops: ['50% 42%', '45% 46%', '55% 40%', '48% 48%', '52% 44%'],
  },
};

/** Resolves a verified local BUILTIN_CARD_ART path for packaging without ever inventing URLs. */
export function getPackagingArtUrl(cardId: number): string | undefined {
  if (MAIN_MENU_RESERVED_ART_IDS.includes(cardId)) return undefined;
  return BUILTIN_CARD_ART[cardId];
}

export function getPackagingCardTitle(cardId: number): string {
  return findCard(cardId)?.name ?? `Carta #${cardId}`;
}
