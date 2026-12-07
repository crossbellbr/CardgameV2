import test from 'node:test';
import assert from 'node:assert/strict';
import { CARDS } from '../data/cards';
import {
  CARD_TITLE_FONT_PX,
  CARD_TITLE_SIZE_CLASSES,
  CardTitleScale,
  CardTitleSizeVariant,
  getCardTitleClass,
  getCardTitleScale,
  UNIFORM_RARITY_CORNER_PATH,
} from './cardTitleScale';

test('getCardTitleScale maps strictly into grande, media, or pequena across all 150 cards', () => {
  const counts: Record<CardTitleScale, number> = { grande: 0, media: 0, pequena: 0 };

  for (const card of CARDS) {
    const scale = getCardTitleScale(card.name);
    assert.ok(
      scale === 'grande' || scale === 'media' || scale === 'pequena',
      `Unexpected scale for #${card.id} ${card.name}: ${scale}`
    );
    counts[scale]++;
  }

  assert.equal(counts.grande + counts.media + counts.pequena, 150);
  assert.ok(counts.grande > 0 && counts.media > 0 && counts.pequena > 0, 'All 3 tiers must be populated');

  // Spot-check canonical boundaries
  assert.equal(getCardTitleScale('Musgo-Vivo'), 'grande'); // 10
  assert.equal(getCardTitleScale('Mestre da Forja'), 'grande'); // 15
  assert.equal(getCardTitleScale('Sentinela de Aço'), 'media'); // 16
  assert.equal(getCardTitleScale('Brumálio Tempestuoso'), 'media'); // 20
  assert.equal(getCardTitleScale('Juramento do Monólito'), 'pequena'); // 21
  assert.equal(getCardTitleScale('Fada do Orvalho Desabrochado'), 'pequena'); // 28
});

test('Title scale is strictly monotonic (grande > media > pequena) and keeps pequena legible in every card size', () => {
  const sizes: CardTitleSizeVariant[] = ['inspect', 'grid', 'hand', 'board'];
  const minLegiblePx: Record<CardTitleSizeVariant, number> = {
    inspect: 10,
    grid: 8.5,
    hand: 7,
    board: 7,
  };

  for (const size of sizes) {
    const px = CARD_TITLE_FONT_PX[size];
    assert.ok(px.grande > px.media, `${size}: grande (${px.grande}) must exceed media (${px.media})`);
    assert.ok(px.media > px.pequena, `${size}: media (${px.media}) must exceed pequena (${px.pequena})`);
    assert.ok(
      px.pequena >= minLegiblePx[size],
      `${size}: pequena (${px.pequena}px) must stay >= ${minLegiblePx[size]}px for legibility`
    );

    // Confirm class table exposes exactly 3 distinct standardized entries per size
    const cls = CARD_TITLE_SIZE_CLASSES[size];
    assert.equal(new Set([cls.grande, cls.media, cls.pequena]).size, 3);
    assert.equal(getCardTitleClass('Musgo-Vivo', size), cls.grande);
    assert.equal(getCardTitleClass('Sentinela de Aço', size), cls.media);
    assert.equal(getCardTitleClass('Fada do Orvalho Desabrochado', size), cls.pequena);
  }
});

test('Canonical uniform Rare-style corner bracket path is clean 4-corner framing', () => {
  assert.equal(
    UNIFORM_RARITY_CORNER_PATH,
    'M2 16 V2 H16 M84 2 H98 V16 M2 126 V140 H16 M84 140 H98 V126'
  );
});
