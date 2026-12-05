export const GENERATED_ASSETS = {
  titleBackdrop: '/src/assets/images/title_hollow_star_1796445275422.jpg',
  arenaBoard: '/src/assets/images/arena_battle_board_1796445277589.jpg',
  cardBack: '/src/assets/images/card_back_hollow_star_1796445283098.jpg',
  heroColosso: '/src/assets/images/hero_colosso_bigorna_1796445279552.jpg',
  heroArauto: '/src/assets/images/hero_arauto_cinza_1796445281143.jpg',
  heroTita: '/src/assets/images/hero_tita_obsidiana_1796445282300.jpg',
} as const;

export const BUILTIN_CARD_ART: Partial<Record<number, string>> = {
  1: GENERATED_ASSETS.heroColosso,
  14: GENERATED_ASSETS.heroArauto,
  25: GENERATED_ASSETS.heroTita,
};
