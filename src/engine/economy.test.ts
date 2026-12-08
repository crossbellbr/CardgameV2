import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ARCHETYPE_INDEPENDENT_PARCELS,
  ARCHETYPE_POOLS,
  buildInitialCollection,
  buildStarterCollection,
  CARDS,
  findCard,
  getCard,
  isStarterDeckId,
  STARTER_DECKS,
} from '../data/cards';
import {
  getDuplicateConversionPoints,
  getMatchReward,
  openPackTransaction,
  PACK_PRICES,
  PACK_SPECS,
  validateDeck,
  validatePlayableDeck,
} from './economy';
import { CARD_ART_PROMPTS } from '../data/cardArtPrompts';
import { BUILTIN_CARD_ART, BUILTIN_CARD_ART_COUNT } from '../data/assets';

test('catalog integrity: 150 official cards, exact rarities, pools, parcels, and Hero ATK cap', () => {
  assert.equal(CARDS.length, 150);
  const ids = new Set(CARDS.map((c) => c.id));
  assert.equal(ids.size, 150);
  for (let i = 1; i <= 150; i++) {
    assert.ok(ids.has(i), `Missing card ID ${i}`);
    assert.ok(findCard(i)?.id === i);
    assert.ok(CARD_ART_PROMPTS[i]?.prompt.length > 50, `Missing art prompt for card ${i}`);
  }
  assert.equal(findCard(0), undefined);
  assert.equal(findCard(151), undefined);
  assert.equal(findCard(-5), undefined);

  // Built-in painted artwork registry matches count (63 base + 12 expansion painted = 75/150)
  assert.equal(BUILTIN_CARD_ART_COUNT, Object.keys(BUILTIN_CARD_ART).length);
  assert.equal(BUILTIN_CARD_ART_COUNT, 75);

  // Exact base + expansion rarity counts (30 + 44 + 45 + 25 + 6 = 150)
  const rarityCounts: Record<string, number> = {};
  for (const c of CARDS) {
    rarityCounts[c.rarity] = (rarityCounts[c.rarity] ?? 0) + 1;
  }
  assert.equal(rarityCounts.common, 30);
  assert.equal(rarityCounts.uncommon, 44);
  assert.equal(rarityCounts.rare, 45);
  assert.equal(rarityCounts.epic, 25);
  assert.equal(rarityCounts.legendary, 6);

  // Exact pools (6 playable archetypes × 18 + 42 independent = 150)
  assert.equal(ARCHETYPE_POOLS.ferruneos.length, 18);
  assert.equal(ARCHETYPE_POOLS.vigilia.length, 18);
  assert.equal(ARCHETYPE_POOLS.orun.length, 18);
  assert.equal(ARCHETYPE_POOLS.miriades.length, 18);
  assert.equal(ARCHETYPE_POOLS.companhia.length, 18);
  assert.equal(ARCHETYPE_POOLS.seiva.length, 18);
  assert.equal(ARCHETYPE_POOLS.independent.length, 42);

  // Exact disjoint independent parcels (6 × 7 = 42)
  const parcelUnion = new Set([
    ...ARCHETYPE_INDEPENDENT_PARCELS.ferruneos,
    ...ARCHETYPE_INDEPENDENT_PARCELS.vigilia,
    ...ARCHETYPE_INDEPENDENT_PARCELS.orun,
    ...ARCHETYPE_INDEPENDENT_PARCELS.miriades,
    ...ARCHETYPE_INDEPENDENT_PARCELS.companhia,
    ...ARCHETYPE_INDEPENDENT_PARCELS.seiva,
  ]);
  assert.equal(ARCHETYPE_INDEPENDENT_PARCELS.ferruneos.length, 7);
  assert.equal(ARCHETYPE_INDEPENDENT_PARCELS.vigilia.length, 7);
  assert.equal(ARCHETYPE_INDEPENDENT_PARCELS.orun.length, 7);
  assert.equal(ARCHETYPE_INDEPENDENT_PARCELS.miriades.length, 7);
  assert.equal(ARCHETYPE_INDEPENDENT_PARCELS.companhia.length, 7);
  assert.equal(ARCHETYPE_INDEPENDENT_PARCELS.seiva.length, 7);
  assert.equal(parcelUnion.size, 42);

  // Heroes cap: only Heroes have base ATK >= 7 (#1 Colosso da Bigorna reduced 7 -> 6 in balance patch)
  const heroes = CARDS.filter((c) => c.isHero);
  assert.deepEqual(
    heroes.map((h) => h.id).sort((a, b) => a - b),
    [1, 14, 25, 71, 78, 100]
  );
  for (const c of CARDS) {
    if (!c.isHero && c.baseAtk !== null) {
      assert.ok(c.baseAtk <= 6, `Non-hero ${c.name} has baseAtk ${c.baseAtk} > 6`);
    }
    if (c.isHero) {
      const minHeroAtk = c.id === 1 ? 6 : 7;
      assert.ok((c.baseAtk ?? 0) >= minHeroAtk, `Hero #${c.id} ${c.name} has baseAtk ${c.baseAtk} < ${minHeroAtk}`);
    }
  }
});

test('starter collection grants ONLY the chosen starter deck (30 copies, never full catalog)', () => {
  assert.equal(STARTER_DECKS.length, 7);

  for (const starter of STARTER_DECKS) {
    assert.equal(isStarterDeckId(starter.id), true);
    const col = buildStarterCollection(starter.id);
    const uniqueCount = Object.keys(col).length;
    const totalCopies = Object.values(col).reduce((acc, n) => acc + n, 0);
    assert.ok(uniqueCount >= 15 && uniqueCount <= 22, `${starter.id} unique count ${uniqueCount} out of expected range`);
    assert.equal(totalCopies, 30, `${starter.id} should grant exactly 30 total copies`);

    // Respects copy limits (1 Hero / 2 non-Hero)
    for (const [idStr, cnt] of Object.entries(col)) {
      const card = getCard(Number(idStr));
      assert.ok(cnt >= 1 && cnt <= (card.isHero ? 1 : 2));
    }

    // Own starter passes strict collection validation
    const ownCheck = validateDeck(starter.cards, col);
    assert.equal(ownCheck.valid, true, `${starter.name} failed against its own collection`);
    assert.equal(ownCheck.missingCards.length, 0);

    // Other starters are FREE ready-to-play via validatePlayableDeck even with missing owned cards
    for (const other of STARTER_DECKS) {
      if (other.id === starter.id) continue;
      const strictOther = validateDeck(other.cards, col);
      assert.equal(
        strictOther.valid,
        false,
        `${other.name} should NOT be fully owned when only ${starter.name} was chosen`
      );
      assert.ok(strictOther.missingCards.length > 0);

      // Ready-to-play official starter bypasses ownership
      assert.equal(validatePlayableDeck(other, col).valid, true);

      // Duplicated custom deck from that starter STRICTLY requires ownership
      const clonedCustom = {
        ...other,
        id: `custom-copy-${other.id}`,
        name: `${other.name} (Cópia)`,
        isStarter: false,
      };
      const customCheck = validatePlayableDeck(clonedCustom, col);
      assert.equal(customCheck.valid, false);
      assert.ok(customCheck.missingCards.length > 0);
    }
  }

  // Default buildInitialCollection() matches first starter ONLY (not merged 62/63)
  const defaultCol = buildInitialCollection();
  assert.equal(Object.keys(defaultCol).length, 18);
  assert.equal(isStarterDeckId('custom-123'), false);
});

test('validateDeck enforces GDD rules and NEVER throws on malformed/invalid card IDs', () => {
  // Reject 2 Heroes
  const twoHeroes = [...STARTER_DECKS[0].cards];
  twoHeroes[twoHeroes.length - 1] = 14;
  const resTwo = validateDeck(twoHeroes);
  assert.equal(resTwo.valid, false);
  assert.ok(resTwo.errors.some((e) => e.includes('Herói')));

  // Reject 3 copies of a non-hero
  const threeCopies = [...STARTER_DECKS[0].cards];
  threeCopies[threeCopies.length - 1] = 2;
  const resThree = validateDeck(threeCopies);
  assert.equal(resThree.valid, false);
  assert.ok(resThree.errors.some((e) => e.includes('máximo de 2')));

  // Reject 29 cards and 31 cards
  assert.equal(validateDeck(STARTER_DECKS[0].cards.slice(0, 29)).valid, false);
  assert.equal(validateDeck([...STARTER_DECKS[0].cards, 47]).valid, false);

  // Never throw on out-of-range, negative, float, NaN, null, string IDs
  const malformed: unknown[] = [0, 127, -1, 1.5, Number.NaN, null, undefined, 'abc', {}, ...STARTER_DECKS[0].cards.slice(0, 21)];
  const resBad = validateDeck(malformed);
  assert.equal(resBad.valid, false);
  assert.ok(resBad.errors.some((e) => e.includes('inválido')));

  // Non-array input handled safely
  const resNonArray = validateDeck('not-an-array' as unknown as number[]);
  assert.equal(resNonArray.valid, false);

  // Spoofed isStarter flag with non-official ID must still check collection!
  const spoofed = {
    ...STARTER_DECKS[1],
    id: 'spoofed-starter-id',
    isStarter: true,
  };
  const spoofCheck = validatePlayableDeck(spoofed, buildStarterCollection(STARTER_DECKS[0].id));
  assert.equal(spoofCheck.valid, false);
  assert.ok(spoofCheck.missingCards.length > 0);
});

test('all 8 pack types, Orun/Seiva zero-rarity redistribution, duplicate conversion, and match rewards', () => {
  assert.equal(PACK_SPECS.length, 8);
  assert.equal(PACK_PRICES.general, 350);
  assert.equal(PACK_PRICES.independent, 600);
  assert.equal(PACK_PRICES.ferruneos, 700);
  assert.equal(PACK_PRICES.vigilia, 700);
  assert.equal(PACK_PRICES.orun, 700);
  assert.equal(PACK_PRICES.miriades, 700);
  assert.equal(PACK_PRICES.companhia, 700);
  assert.equal(PACK_PRICES.seiva, 700);

  // Duplicate conversion table §14 (Hero = 300 overrides non-Hero legendary = 150)
  assert.equal(getDuplicateConversionPoints(getCard(5)), 15); // common
  assert.equal(getDuplicateConversionPoints(getCard(3)), 25); // uncommon
  assert.equal(getDuplicateConversionPoints(getCard(2)), 50); // rare
  assert.equal(getDuplicateConversionPoints(getCard(22)), 90); // epic
  assert.equal(getDuplicateConversionPoints(getCard(1)), 300); // hero overrides legendary 150
  assert.equal(
    getDuplicateConversionPoints({ ...getCard(1), isHero: false, rarity: 'legendary' }),
    150
  );

  // Match rewards §13
  assert.equal(getMatchReward('win'), 100);
  assert.equal(getMatchReward('draw'), 60);
  assert.equal(getMatchReward('loss'), 40);
  assert.equal(getMatchReward('forfeit'), 0);

  // Insufficient points throws
  assert.throws(() => openPackTransaction('general', 349, {}));
  assert.throws(() => openPackTransaction('ferruneos', 699, {}));

  // Verify all 5 pack types obey slot pools and exact points accounting
  let rngSeed = 42;
  const rng = () => {
    rngSeed = (rngSeed * 1664525 + 1013904223) % 4294967296;
    return rngSeed / 4294967296;
  };

  for (const packType of [
    'general',
    'independent',
    'ferruneos',
    'vigilia',
    'orun',
    'miriades',
    'companhia',
    'seiva',
  ] as const) {
    let pts = 30000;
    let col: Record<number, number> = {};
    for (let i = 0; i < 20; i++) {
      const res = openPackTransaction(packType, pts, col, rng, `tx-${packType}-${i}`);
      assert.equal(res.cards.length, 4);
      assert.equal(res.pricePaid, PACK_PRICES[packType]);
      assert.equal(res.nextPoints, pts - PACK_PRICES[packType] + res.totalConvertedPoints);

      if (packType === 'independent') {
        for (const c of res.cards) {
          assert.equal(getCard(c.cardId).isHero, false);
          assert.ok(ARCHETYPE_POOLS.independent.includes(c.cardId));
        }
      } else if (packType !== 'general') {
        for (let s = 0; s < 3; s++) {
          assert.ok(ARCHETYPE_POOLS[packType].includes(res.cards[s].cardId));
        }
        assert.ok(ARCHETYPE_INDEPENDENT_PARCELS[packType].includes(res.cards[3].cardId));
      }

      pts = res.nextPoints;
      col = res.nextCollection;
    }

    for (const [idStr, cnt] of Object.entries(col)) {
      const c = getCard(Number(idStr));
      assert.ok(cnt <= (c.isHero ? 1 : 2));
    }
  }
});

test('intra-pack duplicate conversion resolves card-by-card when same card hits 3rd/4th copy inside 1 pack', () => {
  // Constant rng = 0 always selects lowest-weight eligible rarity (common) and first candidate in pool
  const zeroRng = () => 0;
  const res = openPackTransaction('general', 1000, {}, zeroRng, 'tx-dup');
  const firstId = res.cards[0].cardId;
  const firstCard = getCard(firstId);
  assert.equal(firstCard.rarity, 'common');
  assert.equal(firstCard.isHero, false);

  // Pull 1: new (owned 1), Pull 2: owned 2, Pull 3 & 4: converted (+15 each = +30 total)
  assert.equal(res.cards[0].isNew, true);
  assert.equal(res.cards[0].isDuplicate, false);
  assert.equal(res.cards[0].newOwnedCount, 1);

  assert.equal(res.cards[1].isNew, false);
  assert.equal(res.cards[1].isDuplicate, false);
  assert.equal(res.cards[1].newOwnedCount, 2);

  assert.equal(res.cards[2].isDuplicate, true);
  assert.equal(res.cards[2].convertedPoints, 15);
  assert.equal(res.cards[3].isDuplicate, true);
  assert.equal(res.cards[3].convertedPoints, 15);

  assert.equal(res.totalConvertedPoints, 30);
  assert.equal(res.nextPoints, 1000 - 350 + 30);
  assert.equal(res.nextCollection[firstId], 2);
});
