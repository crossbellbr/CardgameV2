export type CardTitleScale = 'grande' | 'media' | 'pequena';
export type CardTitleSizeVariant = 'board' | 'hand' | 'grid' | 'inspect';

/**
 * Fixed character-length thresholds mapping every card name into exactly
 * one of three standardized, legible typographic tiers: grande, media, pequena.
 */
export const CARD_TITLE_THRESHOLDS = {
  grandeMax: 15,
  mediaMax: 20,
} as const;

export const UNIFORM_RARITY_CORNER_PATH =
  'M2 16 V2 H16 M84 2 H98 V16 M2 126 V140 H16 M84 140 H98 V126';

export const CARD_TITLE_FONT_PX: Record<CardTitleSizeVariant, Record<CardTitleScale, number>> = {
  inspect: { grande: 13, media: 11.5, pequena: 10 },
  grid: { grande: 11, media: 9.8, pequena: 8.8 },
  hand: { grande: 8.4, media: 7.8, pequena: 7.2 },
  board: { grande: 8.8, media: 8, pequena: 7.4 },
};

export const CARD_TITLE_SIZE_CLASSES: Record<CardTitleSizeVariant, Record<CardTitleScale, string>> = {
  inspect: {
    grande: 'text-[13px] leading-[1.12]',
    media: 'text-[11.5px] leading-[1.12]',
    pequena: 'text-[10px] leading-[1.12]',
  },
  grid: {
    grande: 'text-[11px] leading-[1.12]',
    media: 'text-[9.8px] leading-[1.12]',
    pequena: 'text-[8.8px] leading-[1.12]',
  },
  hand: {
    grande: 'text-[8.4px] leading-[1.08]',
    media: 'text-[7.8px] leading-[1.08]',
    pequena: 'text-[7.2px] leading-[1.06]',
  },
  board: {
    grande: 'text-[8.8px] leading-[1.08]',
    media: 'text-[8px] leading-[1.08]',
    pequena: 'text-[7.4px] leading-[1.06]',
  },
};

/**
 * Deterministically assigns a card's title to one of the 3 official tiers:
 * - grande: <= 15 chars
 * - media: 16..20 chars
 * - pequena: >= 21 chars (still clearly legible; never micro-scaled)
 */
export function getCardTitleScale(name: string): CardTitleScale {
  const normalized = name.trim();
  if (normalized.length <= CARD_TITLE_THRESHOLDS.grandeMax) return 'grande';
  if (normalized.length <= CARD_TITLE_THRESHOLDS.mediaMax) return 'media';
  return 'pequena';
}

export function getCardTitleClass(name: string, size: CardTitleSizeVariant): string {
  return CARD_TITLE_SIZE_CLASSES[size][getCardTitleScale(name)];
}
