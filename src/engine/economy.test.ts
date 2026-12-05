import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ARCHETYPE_INDEPENDENT_PARCELS,
  ARCHETYPE_POOLS,
  buildInitialCollection,
  CARDS,
  getCard,
  STARTER_DECKS,
} from '../data/cards';
import {
  getDuplicateConversionPoints,
  getMatchReward,
  openPackTransaction,
  PACK_PRICES,
  validateDeck,
} from './economy';
import { CARD_ART_PROMPTS } from '../data/cardArtPrompts';

test('catalog integrity: 63 official cards, exact rarities, pools, parcels, and Hero ATK cap', () => {
  assert.equal(CARDS.length, 63);
  const ids = new Set(CARDS.map((c) => c.id));
  assert.equal(ids.size, 63);
  for (let i = 1; i <= 63; i++) {
    assert.ok(ids.has(i), `Missing card ID ${i}`);
    assert.ok(CARD_ART_PROMPTS[i]?.prompt.length > 50, `Missing art prompt for card ${i}`);
  }

  // Exact Doc Complementar §12.1 rarity counts
  const rarityCounts: Record<string, number> = {};
  for (const c of CARDS) {
    rarityCounts[c.rarity] = (rarityCounts[c.rarity] ?? 0) + 1;
  }
  assert.equal(rarityCounts.common, 13);
  assert.equal(rarityCounts.uncommon, 18);
  assert.equal(rarityCounts.rare, 16);
  assert.equal(rarityCounts.epic, 13);
  assert.equal(rarityCounts.legendary, 3);

  // Exact pools §10
  assert.equal(ARCHETYPE_POOLS.ferruneos.length, 14);
  assert.equal(ARCHETYPE_POOLS.vigilia.length, 14);
  assert.equal(ARCHETYPE_POOLS.orun.length, 14);
  assert.equal(ARCHETYPE_POOLS.independent.length, 21);

  // Exact disjoint independent parcels §10.1
  const parcelUnion = new Set([
    ...ARCHETYPE_INDEPENDENT_PARCELS.ferruneos,
    ...ARCHETYPE_INDEPENDENT_PARCELS.vigilia,
    ...ARCHETYPE_INDEPENDENT_PARCELS.orun,
  ]);
  assert.equal(ARCHETYPE_INDEPENDENT_PARCELS.ferruneos.length, 7);
  assert.equal(ARCHETYPE_INDEPENDENT_PARCELS.vigilia.length, 7);
  assert.equal(ARCHETYPE_INDEPENDENT_PARCELS.orun.length, 7);
  assert.equal(parcelUnion.size, 21);

  // Only the 3 Heroes have base ATK >= 7 (GDD §9.5)
  const heroes = CARDS.filter((c) => c.isHero);
  assert.deepEqual(heroes.map((h) => h.id).sort((a, b) => a - b), [1, 14, 25]);
  for (const c of CARDS) {
    if (!c.isHero && c.baseAtk !== null) {
      assert.ok(c.baseAtk <= 6, `Non-hero ${c.name} has baseAtk ${c.baseAtk} > 6`);
    }
    if (c.isHero) {
      assert.ok((c.baseAtk ?? 0) >= 7);
    }
  }
});

test('starter decks and deck validation rules', () => {
  const initialCollection = buildInitialCollection();
  assert.equal(STARTER_DECKS.length, 4);
  for (const deck of STARTER_DECKS) {
    const res = validateDeck(deck.cards, initialCollection);
    assert.equal(res.valid, true, `Starter deck ${deck.name} invalid: ${res.errors.join('; ')}`);
    assert.equal(res.totalCards, 30);
    assert.ok(res.heroCount <= 1);
  }

  // Reject 2 Heroes
  const twoHeroes = [...STARTER_DECKS[0].cards];
  twoHeroes[twoHeroes.length - 1] = 14; // Add Arauto alongside Colosso
  const resTwo = validateDeck(twoHeroes);
  assert.equal(resTwo.valid, false);
  assert.ok(resTwo.errors.some((e) => e.includes('Herói')));

  // Reject 3 copies of a non-hero
  const threeCopies = [...STARTER_DECKS[0].cards];
  threeCopies[threeCopies.length - 1] = 2; // Already has 2x Mestre da Forja
  const resThree = validateDeck(threeCopies);
  assert.equal(resThree.valid, false);
  assert.ok(resThree.errors.some((e) => e.includes('máximo de 2')));

  // Reject 29 cards
  const shortDeck = STARTER_DECKS[0].cards.slice(0, 29);
  assert.equal(validateDeck(shortDeck).valid, false);
});

test('pack opening, Orun zero-common safe redistribution, duplicate conversion, and match rewards', () => {
  assert.equal(PACK_PRICES.general, 350);
  assert.equal(PACK_PRICES.independent, 600);
  assert.equal(PACK_PRICES.ferruneos, 700);
  assert.equal(PACK_PRICES.vigilia, 700);
  assert.equal(PACK_PRICES.orun, 700);

  // Duplicate conversion table §14
  assert.equal(getDuplicateConversionPoints(getCard(5)), 15); // common
  assert.equal(getDuplicateConversionPoints(getCard(3)), 25); // uncommon
  assert.equal(getDuplicateConversionPoints(getCard(2)), 50); // rare
  assert.equal(getDuplicateConversionPoints(getCard(22)), 90); // epic
  assert.equal(getDuplicateConversionPoints(getCard(1)), 300); // hero overrides legendary 150

  // Match rewards §13
  assert.equal(getMatchReward('win'), 100);
  assert.equal(getMatchReward('draw'), 60);
  assert.equal(getMatchReward('loss'), 40);
  assert.equal(getMatchReward('forfeit'), 0);

  // Insufficient points throws
  assert.throws(() => openPackTransaction('general', 100, {}));

  // Open Despertos de Orun pack 25 times with deterministic RNG (never returns undefined despite 0 Orun commons)
  let rngSeed = 42;
  const rng = () => {
    rngSeed = (rngSeed * 1664525 + 1013904223) % 4294967296;
    return rngSeed / 4294967296;
  };
  let pts = 50000;
  let col: Record<number, number> = {};
  for (let i = 0; i < 25; i++) {
    const res = openPackTransaction('orun', pts, col, rng, `tx-${i}`);
    assert.equal(res.cards.length, 4);
    for (let s = 0; s < 3; s++) {
      assert.ok(ARCHETYPE_POOLS.orun.includes(res.cards[s].cardId));
    }
    assert.ok(ARCHETYPE_INDEPENDENT_PARCELS.orun.includes(res.cards[3].cardId));
    assert.equal(res.nextPoints, pts - 700 + res.totalConvertedPoints);
    pts = res.nextPoints;
    col = res.nextCollection;
  }
  // Verify collection never exceeds limit
  for (const [idStr, cnt] of Object.entries(col)) {
    const c = getCard(Number(idStr));
    assert.ok(cnt <= (c.isHero ? 1 : 2));
  }
});

test('independent pack never pulls a Hero', () => {
  let s = 999;
  const rng = () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
  for (let i = 0; i < 40; i++) {
    const res = openPackTransaction('independent', 1000, {}, rng);
    for (const c of res.cards) {
      assert.equal(getCard(c.cardId).isHero, false);
      assert.ok(ARCHETYPE_POOLS.independent.includes(c.cardId));
    }
  }
});
