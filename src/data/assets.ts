export const GENERATED_ASSETS = {
  titleBackdrop: '/src/assets/images/title_hollow_star_1796445275422.jpg',
  arenaBoard: '/src/assets/images/arena_battle_board_1796445277589.jpg',
  cardBack: '/src/assets/images/card_back_hollow_star_1796445283098.jpg',
  // 3 Legendary Heroes
  heroColosso: '/src/assets/images/hero_colosso_bigorna_1796445279552.jpg',
  heroArauto: '/src/assets/images/hero_arauto_cinza_1796445281143.jpg',
  heroTita: '/src/assets/images/hero_tita_obsidiana_1796445282300.jpg',
  // 6 Signature Archetype & Independent Painted Cards (9/63 total integrated raster artworks)
  cardMestreForja: '/src/assets/images/card_mestre_forja_1796453527390.jpg',
  cardLaminaRubra: '/src/assets/images/card_lamina_rubra_1796453528428.jpg',
  cardCaoFuligem: '/src/assets/images/card_cao_fuligem_1796453530770.jpg',
  cardPiraCinzas: '/src/assets/images/card_pira_cinzas_1796453532005.jpg',
  cardGoliasRunico: '/src/assets/images/card_golias_runico_1796453534863.jpg',
  cardQuebraRocha: '/src/assets/images/card_quebra_rocha_1796453534676.jpg',
} as const;

/**
 * Integrated painted raster artwork manifest indexed by official card ID (1..63).
 * Remaining cards gracefully render their dedicated procedural archetype SVG illustration.
 */
export const BUILTIN_CARD_ART: Partial<Record<number, string>> = {
  1: GENERATED_ASSETS.heroColosso,
  2: GENERATED_ASSETS.cardMestreForja,
  7: GENERATED_ASSETS.cardLaminaRubra,
  14: GENERATED_ASSETS.heroArauto,
  15: GENERATED_ASSETS.cardCaoFuligem,
  22: GENERATED_ASSETS.cardPiraCinzas,
  25: GENERATED_ASSETS.heroTita,
  26: GENERATED_ASSETS.cardGoliasRunico,
  63: GENERATED_ASSETS.cardQuebraRocha,
};

export const BUILTIN_CARD_ART_COUNT = Object.keys(BUILTIN_CARD_ART).length;

export function resolveCardArtworkUrl(
  cardId: number,
  customArtMap?: Record<number, string>
): string | undefined {
  return customArtMap?.[cardId] ?? BUILTIN_CARD_ART[cardId];
}
