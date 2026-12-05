import { CARDS, type Archetype, type CardCategory, type Rarity } from './cards';

export const GENERATED_ASSETS = {
  titleBackdrop: '/src/assets/images/title_hollow_star_1796445275422.jpg',
  arenaBoard: '/src/assets/images/arena_battle_board_1796445277589.jpg',
  cardBack: '/src/assets/images/card_back_hollow_star_1796445283098.jpg',
  // 3 Legendary Heroes
  heroColosso: '/src/assets/images/hero_colosso_bigorna_1796445279552.jpg',
  heroArauto: '/src/assets/images/hero_arauto_cinza_1796445281143.jpg',
  heroTita: '/src/assets/images/hero_tita_obsidiana_1796445282300.jpg',
  // Batch 1 — 6 Signature Painted Cards
  cardMestreForja: '/src/assets/images/card_mestre_forja_1796453527390.jpg',
  cardLaminaRubra: '/src/assets/images/card_lamina_rubra_1796453528428.jpg',
  cardCaoFuligem: '/src/assets/images/card_cao_fuligem_1796453530770.jpg',
  cardPiraCinzas: '/src/assets/images/card_pira_cinzas_1796453532005.jpg',
  cardGoliasRunico: '/src/assets/images/card_golias_runico_1796453534863.jpg',
  cardQuebraRocha: '/src/assets/images/card_quebra_rocha_1796453534676.jpg',
  // Batch 2 — 6 Priority Painted Cards (15/63 total integrated painted artworks)
  cardSentinelaAco: '/src/assets/images/card_sentinela_aco_1796458618315.jpg',
  cardPlacaTempera: '/src/assets/images/card_placa_tempera_1796458620711.jpg',
  cardEspectroBrasa: '/src/assets/images/card_espectro_brasa_1796458622840.jpg',
  cardMuralhaPedra: '/src/assets/images/card_muralha_pedra_1796458625584.jpg',
  cardCorvoCarniceiro: '/src/assets/images/card_corvo_carniceiro_1796458626684.jpg',
  cardRaposaAstuta: '/src/assets/images/card_raposa_astuta_1796458625807.jpg',
} as const;

/**
 * Integrated painted raster artwork indexed by official card ID (1..63).
 * ONLY cards with genuine static painted image files appear here (15/63).
 * Remaining 48 cards render their temporary procedural vector fallback and are
 * explicitly tracked as 'pending_illustration' in CARD_ART_MANIFEST.
 */
export const BUILTIN_CARD_ART: Partial<Record<number, string>> = {
  1: GENERATED_ASSETS.heroColosso,
  2: GENERATED_ASSETS.cardMestreForja,
  4: GENERATED_ASSETS.cardSentinelaAco,
  7: GENERATED_ASSETS.cardLaminaRubra,
  8: GENERATED_ASSETS.cardPlacaTempera,
  13: GENERATED_ASSETS.cardEspectroBrasa,
  14: GENERATED_ASSETS.heroArauto,
  15: GENERATED_ASSETS.cardCaoFuligem,
  22: GENERATED_ASSETS.cardPiraCinzas,
  25: GENERATED_ASSETS.heroTita,
  26: GENERATED_ASSETS.cardGoliasRunico,
  34: GENERATED_ASSETS.cardMuralhaPedra,
  37: GENERATED_ASSETS.cardCorvoCarniceiro,
  46: GENERATED_ASSETS.cardRaposaAstuta,
  63: GENERATED_ASSETS.cardQuebraRocha,
};

/** Optional framing scale overrides to ensure strict full-bleed edge cropping (no inner border). */
export const CARD_ART_CROP_CLASS: Partial<Record<number, string>> = {
  4: 'scale-[1.13] object-center',
};

export type CardArtStatus = 'painted' | 'pending_illustration';

export interface CardArtManifestEntry {
  cardId: number;
  code: string;
  name: string;
  archetype: Archetype;
  category: CardCategory;
  rarity: Rarity;
  status: CardArtStatus;
  assetPath: string | null;
}

/**
 * Formal artwork manifest covering all 63 cards truthfully.
 * Never marks procedural SVG fallbacks as completed painted illustrations.
 */
export const CARD_ART_MANIFEST: CardArtManifestEntry[] = CARDS.map((card) => {
  const assetPath = BUILTIN_CARD_ART[card.id] ?? null;
  return {
    cardId: card.id,
    code: card.code,
    name: card.name,
    archetype: card.archetype,
    category: card.category,
    rarity: card.rarity,
    status: assetPath ? 'painted' : 'pending_illustration',
    assetPath,
  };
});

export const PAINTED_CARD_IDS: number[] = CARD_ART_MANIFEST.filter(
  (entry) => entry.status === 'painted'
).map((entry) => entry.cardId);

export const PENDING_CARD_IDS: number[] = CARD_ART_MANIFEST.filter(
  (entry) => entry.status === 'pending_illustration'
).map((entry) => entry.cardId);

export const BUILTIN_CARD_ART_COUNT = PAINTED_CARD_IDS.length;

export function getCardArtStatus(
  cardId: number,
  customArtMap?: Record<number, string>
): CardArtStatus {
  if (customArtMap?.[cardId] || BUILTIN_CARD_ART[cardId]) {
    return 'painted';
  }
  return 'pending_illustration';
}

export function resolveCardArtworkUrl(
  cardId: number,
  customArtMap?: Record<number, string>
): string | undefined {
  return customArtMap?.[cardId] ?? BUILTIN_CARD_ART[cardId];
}
