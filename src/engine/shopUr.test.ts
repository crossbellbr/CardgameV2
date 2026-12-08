import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { ARCHETYPE_INDEPENDENT_PARCELS, ARCHETYPE_POOLS, CARDS, getCard } from '../data/cards';
import { BUILTIN_CARD_ART } from '../data/assets';
import {
  CARD_FINISH_BOOSTER_CHANCE,
  CARD_FINISH_CATALOG,
  CARD_FINISH_ELIGIBLE_RARITIES,
  CARD_FINISH_UNLOCK_COST,
  CardFinishId,
  getCardAvailableFinishes,
  getCollectorProgress,
  getPackagingArtUrl,
  MAIN_MENU_RESERVED_ART_IDS,
  PACK_PACKAGING_CONFIG,
  resolvePlayerCardFinish,
  TOTAL_UR_CARD_COUNT,
  TOTAL_UR_FINISH_COUNT,
  UR_CATALOG_CARD_IDS,
} from '../data/cardFinishes';
import {
  calculatePackUrOdds,
  openPackTransaction,
  PACK_PRICES,
  PACK_SPECS,
  PackType,
  unlockCardFinishTransaction,
} from './economy';
import {
  createDefaultSave,
  parseImportedSaveDetailed,
  SAVE_SCHEMA_VERSION,
  sanitizeSaveWithWarnings,
} from '../utils/storage';

function makeSequenceRng(values: number[], fallback = 0.99): () => number {
  let i = 0;
  return () => {
    if (i < values.length) return values[i++];
    return fallback;
  };
}

describe('Packaging Art Mapping & Reserved Menu Exclusion (§2)', () => {
  const allPackTypes: PackType[] = [
    'general',
    'independent',
    'ferruneos',
    'vigilia',
    'orun',
    'miriades',
    'companhia',
    'seiva',
  ];

  it('defines all 8 packs with unique layout variants and official untouched prices', () => {
    assert.equal(PACK_SPECS.length, 8);
    assert.equal(PACK_PRICES.general, 350);
    assert.equal(PACK_PRICES.independent, 600);
    for (const arch of ['ferruneos', 'vigilia', 'orun', 'miriades', 'companhia', 'seiva'] as const) {
      assert.equal(PACK_PRICES[arch], 700);
    }

    const layouts = new Set<string>();
    const primaryCards = new Set<number>();
    for (const pt of allPackTypes) {
      const cfg = PACK_PACKAGING_CONFIG[pt];
      assert.ok(cfg, `Missing packaging config for ${pt}`);
      layouts.add(cfg.layout);
      primaryCards.add(cfg.primaryCardId);
      assert.equal(cfg.boosterCrops.length, 5, `${pt} must define 5 booster crop positions`);
    }
    assert.equal(layouts.size, 8, 'Every pack type must have a distinct layout composition');
    assert.equal(primaryCards.size, 8, 'Every pack type must have a unique primary centerpiece card');
    assert.equal(PACK_PACKAGING_CONFIG.general.primaryCardId, 54);
    assert.notEqual(PACK_PACKAGING_CONFIG.general.primaryCardId, PACK_PACKAGING_CONFIG.orun.primaryCardId);
  });

  it('uses ONLY local BUILTIN_CARD_ART paths and NEVER uses the 4 main-menu reserved card arts (#1, #71, #78, #100)', () => {
    assert.deepEqual([...MAIN_MENU_RESERVED_ART_IDS], [1, 71, 78, 100]);
    const reserved = new Set(MAIN_MENU_RESERVED_ART_IDS);

    for (const id of MAIN_MENU_RESERVED_ART_IDS) {
      assert.equal(getPackagingArtUrl(id), undefined, `Reserved card #${id} must return undefined`);
    }

    for (const pt of allPackTypes) {
      const cfg = PACK_PACKAGING_CONFIG[pt];
      const allReferenced = [
        ...cfg.artCardIds,
        cfg.primaryCardId,
        ...cfg.secondaryCardIds,
        cfg.leftSideCardId,
        cfg.rightSideCardId,
        cfg.lidCardId,
        cfg.backCardId,
      ];
      for (const cid of allReferenced) {
        assert.ok(!reserved.has(cid), `Pack ${pt} illegally references reserved menu card #${cid}`);
        assert.ok(BUILTIN_CARD_ART[cid], `Pack ${pt} references card #${cid} missing BUILTIN_CARD_ART`);
        const url = getPackagingArtUrl(cid);
        assert.ok(url && url.startsWith('/'), `Expected local relative path for #${cid}, got ${url}`);
        assert.ok(!url.startsWith('http'), `External URL forbidden for #${cid}`);
      }
    }
  });
});

describe('UR Cosmetic Finish Catalog Integrity (§6)', () => {
  it('contains exact 35 finishes across 23 official cards without duplicating CARDS (150)', () => {
    assert.equal(CARDS.length, 150, 'Base card catalog must remain untouched at 150 cards');
    assert.equal(TOTAL_UR_CARD_COUNT, 23);
    assert.equal(TOTAL_UR_FINISH_COUNT, 35);
    assert.equal(UR_CATALOG_CARD_IDS.length, 23);

    const heroIds = CARDS.filter((c) => c.isHero).map((c) => c.id);
    assert.equal(heroIds.length, 6);
    for (const hid of heroIds) {
      assert.equal(
        getCardAvailableFinishes(hid).length,
        3,
        `Hero #${hid} must have all 3 UR finishes`
      );
    }

    let nonHeroCards = 0;
    for (const cid of UR_CATALOG_CARD_IDS) {
      const card = getCard(cid);
      assert.ok(
        CARD_FINISH_ELIGIBLE_RARITIES.has(card.rarity),
        `Cataloged card #${cid} (${card.name}) must be rare/epic/legendary, got ${card.rarity}`
      );
      if (!card.isHero) {
        nonHeroCards += 1;
        assert.equal(CARD_FINISH_CATALOG[cid]?.length, 1, `Special non-hero #${cid} must have 1 finish`);
      }
    }
    assert.equal(nonHeroCards, 17);
    assert.equal(CARD_FINISH_UNLOCK_COST, 20_000);
    assert.equal(CARD_FINISH_BOOSTER_CHANCE, 0.05);
  });
});

describe('Independent 5% UR Booster Roll Rules (§7)', () => {
  it('unlocks a UR finish when roll < 0.05 on an eligible Legendary Hero pull (and does NOT auto-select)', () => {
    // ferruneos weights: 55 common, 25 uncommon, 14 rare, 5 epic, 1 legendary (total 100)
    // Slot 0: roll 0.995 -> legendary (#1 Colosso da Bigorna, only hero in pool)
    //         pickUniform: 0.0 -> #1
    //         urRoll: 0.01 (< 0.05 -> hit!)
    //         pickUniform finish from 3: 0.5 -> 'gravura_astral'
    // Slots 1..3: roll 0.1 -> common (no UR roll consumed!)
    const rng = makeSequenceRng([
      0.995, 0.0, 0.01, 0.5, // slot 0: Hero #1 + gravura_astral
      0.1, 0.0, // slot 1: common
      0.1, 0.0, // slot 2: common
      0.1, 0.0, // slot 3: common
    ]);

    const res = openPackTransaction('ferruneos', 700, {}, rng, 'tx-ur-hit', {});
    assert.equal(res.cards.length, 4);
    assert.equal(res.cards[0].cardId, 1);
    assert.equal(res.cards[0].isNew, true);
    assert.equal(res.cards[0].unlockedFinishId, 'gravura_astral');
    assert.equal(res.unlockedFinishes.length, 1);
    assert.deepEqual(res.unlockedFinishes[0], {
      cardId: 1,
      finishId: 'gravura_astral',
      slotIndex: 0,
    });
    assert.deepEqual(res.nextUnlockedCardFinishes[1], ['gravura_astral']);
    // No auto-select helper check (selected map remains empty)
    assert.equal(resolvePlayerCardFinish(1, {}, res.nextUnlockedCardFinishes), 'normal');
  });

  it('fails to unlock UR when roll >= 0.05 (exact boundary 0.05 does not unlock)', () => {
    const rng = makeSequenceRng([
      0.995, 0.0, 0.05, // boundary 0.05 -> miss
      0.1, 0.0,
      0.1, 0.0,
      0.1, 0.0,
    ]);
    const res = openPackTransaction('ferruneos', 700, {}, rng, 'tx-ur-miss', {});
    assert.equal(res.cards[0].cardId, 1);
    assert.equal(res.cards[0].unlockedFinishId, null);
    assert.equal(res.unlockedFinishes.length, 0);
  });

  it('CAN unlock UR on a duplicate card converted to Points (hero already owned)', () => {
    const rng = makeSequenceRng([
      0.995, 0.0, 0.02, 0.0, // duplicate Hero #1 + prisma_estelar
      0.1, 0.0,
      0.1, 0.0,
      0.1, 0.0,
    ]);
    const res = openPackTransaction('ferruneos', 700, { 1: 1 }, rng, 'tx-ur-dup', {});
    assert.equal(res.cards[0].cardId, 1);
    assert.equal(res.cards[0].isDuplicate, true);
    assert.equal(res.cards[0].convertedPoints, 300);
    assert.equal(res.cards[0].unlockedFinishId, 'prisma_estelar');
    assert.equal(res.nextCollection[1], 1);
    assert.equal(res.nextPoints, 700 - 700 + 300);
    assert.deepEqual(res.nextUnlockedCardFinishes[1], ['prisma_estelar']);
  });

  it('unlocks the single remaining finish without extra rng draw, and never repeats when drawn twice in same pack', () => {
    // Card #1 starts with 2 unlocked finishes; only 'veu_cromatico' remains
    const preUnlocked: Record<number, CardFinishId[]> = {
      1: ['prisma_estelar', 'gravura_astral'],
    };
    const rng = makeSequenceRng([
      0.995, 0.0, 0.001, // slot 0: Hero #1 -> unlocks 'veu_cromatico' (last locked)
      0.995, 0.0, // slot 1: Hero #1 again -> 0 locked left, so NO UR roll even called!
      0.1, 0.0, // slot 2: common
      0.1, 0.0, // slot 3: common
    ]);
    const res = openPackTransaction('ferruneos', 700, {}, rng, 'tx-ur-twice', preUnlocked);
    assert.equal(res.cards[0].unlockedFinishId, 'veu_cromatico');
    assert.equal(res.cards[1].unlockedFinishId, null);
    assert.equal(res.unlockedFinishes.length, 1);
    assert.deepEqual(res.nextUnlockedCardFinishes[1], [
      'prisma_estelar',
      'gravura_astral',
      'veu_cromatico',
    ]);
  });

  it('never rolls UR for Common or Uncommon pulls', () => {
    // Every pull is common (0.01) or uncommon (0.60); even if rng returned 0.001, no UR unlocks
    const rng = makeSequenceRng([0.01, 0.0, 0.6, 0.0, 0.01, 0.0, 0.6, 0.0], 0.001);
    const res = openPackTransaction('ferruneos', 700, {}, rng, 'tx-no-common-ur', {});
    assert.equal(res.unlockedFinishes.length, 0);
    for (const c of res.cards) {
      assert.equal(c.unlockedFinishId, null);
      assert.ok(c.rarity === 'common' || c.rarity === 'uncommon');
    }
  });

  it('never unlocks two finishes in one single slot and never alters cardId', () => {
    const rng = makeSequenceRng([
      0.995, 0.0, 0.001, 0.0,
      0.995, 0.0, 0.001, 0.0,
      0.995, 0.0, 0.001,
      0.1, 0.0,
    ]);
    const res = openPackTransaction('ferruneos', 700, {}, rng, 'tx-3-heroes', {});
    assert.equal(res.cards[0].cardId, 1);
    assert.equal(res.cards[1].cardId, 1);
    assert.equal(res.cards[2].cardId, 1);
    const distinct = new Set(res.unlockedFinishes.map((u) => u.finishId));
    assert.equal(distinct.size, 3);
    assert.equal(res.unlockedFinishes.length, 3);
  });
});

describe('Dynamic calculatePackUrOdds (§7.1)', () => {
  it('returns positive exact probabilities for all 8 packs and drops to 0 when all finishes are unlocked', () => {
    const fullUnlocked: Record<number, CardFinishId[]> = {};
    for (const cid of UR_CATALOG_CARD_IDS) {
      fullUnlocked[cid] = [...getCardAvailableFinishes(cid)];
    }

    for (const spec of PACK_SPECS) {
      const fresh = calculatePackUrOdds(spec.type, {});
      assert.equal(fresh.slotCount, 4);
      assert.ok(fresh.atLeastOneChance > 0 && fresh.atLeastOneChance < 1);
      assert.ok(fresh.lockedFinishesRemaining > 0);
      assert.equal(fresh.lockedFinishesRemaining, fresh.totalFinishesInPool);

      const done = calculatePackUrOdds(spec.type, fullUnlocked);
      assert.equal(done.atLeastOneChance, 0);
      assert.equal(done.lockedFinishesRemaining, 0);
      assert.equal(done.eligibleCardsRemaining, 0);
    }

    // Verify unlocking #1's 3 finishes reduces ferruneos probability strictly
    const before = calculatePackUrOdds('ferruneos', {});
    const afterHero = calculatePackUrOdds('ferruneos', {
      1: ['prisma_estelar', 'gravura_astral', 'veu_cromatico'],
    });
    assert.ok(afterHero.atLeastOneChance < before.atLeastOneChance);
    assert.equal(afterHero.lockedFinishesRemaining, before.lockedFinishesRemaining - 3);

    // Double check manual formula for Seiva (no epic in independent parcel #120..#126)
    const seivaArch = ARCHETYPE_POOLS.seiva;
    const seivaParcel = ARCHETYPE_INDEPENDENT_PARCELS.seiva;
    const seivaOdds = calculatePackUrOdds('seiva', {});
    const countElig = (ids: number[], r: string) => {
      const inR = ids.filter((id) => getCard(id).rarity === r);
      const elig = inR.filter((id) => getCardAvailableFinishes(id).length > 0);
      return inR.length ? elig.length / inR.length : 0;
    };
    const pPrimary =
      (0.14 * countElig(seivaArch, 'rare') +
        0.05 * countElig(seivaArch, 'epic') +
        0.01 * countElig(seivaArch, 'legendary')) *
      0.05;
    const pFourth = ((14 / 94) * countElig(seivaParcel, 'rare')) * 0.05;
    const expectedAtLeastOne = 1 - Math.pow(1 - pPrimary, 3) * (1 - pFourth);
    assert.ok(Math.abs(seivaOdds.atLeastOneChance - expectedAtLeastOne) < 1e-12);
  });
});

describe('Direct 20.000-Point UR Unlock Transaction (§8.1)', () => {
  it('deducts exactly 20.000 pts, preserves card copy count, and adds only the chosen finish', () => {
    const col = { 1: 1, 2: 2 };
    const res = unlockCardFinishTransaction(1, 'prisma_estelar', 25_500, col, {});
    assert.equal(res.pricePaid, 20_000);
    assert.equal(res.nextPoints, 5_500);
    assert.deepEqual(res.nextUnlockedCardFinishes[1], ['prisma_estelar']);
    assert.equal(col[1], 1);
    assert.equal(col[2], 2);
  });

  it('rejects unowned card, insufficient points, invalid finish, and duplicate unlock', () => {
    assert.throws(() => unlockCardFinishTransaction(1, 'prisma_estelar', 50_000, {}, {}));
    assert.throws(() => unlockCardFinishTransaction(1, 'prisma_estelar', 19_999, { 1: 1 }, {}));
    assert.throws(() => unlockCardFinishTransaction(3, 'prisma_estelar', 50_000, { 3: 1 }, {}));
    assert.throws(() => unlockCardFinishTransaction(2, 'veu_cromatico', 50_000, { 2: 1 }, {}));
    assert.throws(() =>
      unlockCardFinishTransaction(1, 'prisma_estelar', 50_000, { 1: 1 }, { 1: ['prisma_estelar'] })
    );
  });
});

describe('Player vs AI Finish Resolution & Collector Progress (§9, §15)', () => {
  it('resolves player finish only when unlocked + selected', () => {
    assert.equal(
      resolvePlayerCardFinish(1, { 1: 'prisma_estelar' }, {}),
      'normal',
      'Cannot activate locked finish'
    );
    assert.equal(
      resolvePlayerCardFinish(1, { 1: 'prisma_estelar' }, { 1: ['prisma_estelar'] }),
      'prisma_estelar'
    );
    assert.equal(
      resolvePlayerCardFinish(2, { 2: 'veu_cromatico' }, { 2: ['prisma_estelar'] }),
      'normal'
    );
  });

  it('computes accurate collector snapshot', () => {
    const empty = getCollectorProgress({}, {});
    assert.equal(empty.totalUnique, 150);
    assert.equal(empty.maxCopies, 294);
    assert.equal(empty.heroesTotal, 6);
    assert.equal(empty.urTotal, 35);
    assert.equal(empty.urUnlocked, 0);
    assert.equal(empty.urLocked, 35);
    assert.equal(empty.completedArchetypes.length, 0);

    const partial = getCollectorProgress({ 1: 1, 2: 2 }, { 1: ['prisma_estelar', 'gravura_astral'] });
    assert.equal(partial.ownedUnique, 2);
    assert.equal(partial.ownedCopies, 3);
    assert.equal(partial.heroesOwned, 1);
    assert.equal(partial.urUnlocked, 2);
    assert.equal(partial.urLocked, 33);
  });
});

describe('Save Schema v3 -> v4 Migration & Pending Pack Reveal Recovery (§10)', () => {
  it('migrates v3 save losslessly to v4 with initialized finish maps and null pendingPackReveal', () => {
    const v3Raw = {
      version: 3,
      onboardingCompleted: true,
      claimedStarterDeckId: 'starter-ferruneos',
      points: 1450,
      collection: { 1: 1, 2: 2 },
      customDecks: [],
      selectedPlayerDeckId: 'starter-ferruneos',
      selectedAiDeckId: 'starter-vigilia',
      aiOpponentMode: 'random',
      matchHistory: [],
      processedMatchIds: ['m-1'],
      packHistory: [
        {
          transactionId: 'old-tx',
          packType: 'general',
          openedAt: '2026-01-01T00:00:00.000Z',
          pricePaid: 350,
          cardIds: [1, 2, 3, 4],
          convertedPoints: 15,
        },
      ],
      settings: { audioEnabled: true, audioVolume: 0.6, animationSpeed: 'normal', reducedMotion: false },
    };

    const result = sanitizeSaveWithWarnings(v3Raw);
    assert.ok(result);
    const { save } = result;
    assert.equal(save.version, SAVE_SCHEMA_VERSION);
    assert.equal(save.version, 4);
    assert.equal(save.migratedFromVersion, 3);
    assert.equal(save.points, 1450);
    assert.equal(save.collection[1], 1);
    assert.equal(save.collection[2], 2);
    assert.deepEqual(save.unlockedCardFinishes, {});
    assert.deepEqual(save.selectedCardFinishes, {});
    assert.equal(save.pendingPackReveal, null);
    assert.equal(save.packHistory.length, 1);
  });

  it('sanitizes invalid/duplicate finishes, strips unowned selected finish with warning, and round-trips pendingPackReveal', () => {
    const base = createDefaultSave();
    const raw = {
      ...base,
      points: 3200,
      collection: { 1: 1, 2: 1 },
      unlockedCardFinishes: {
        1: ['prisma_estelar', 'prisma_estelar', 'invalido'],
        3: ['prisma_estelar'], // card #3 has no cataloged finish
        2: ['veu_cromatico'], // card #2 only allows prisma_estelar
      },
      selectedCardFinishes: {
        1: 'gravura_astral', // not unlocked!
        2: 'prisma_estelar', // not unlocked!
      },
      pendingPackReveal: {
        transactionId: 'tx-pending-1',
        packType: 'ferruneos',
        openedAt: '2026-06-01T12:00:00.000Z',
        pricePaid: 700,
        cards: [
          { cardId: 1, rarity: 'legendary', isDuplicate: false, isNew: true, convertedPoints: 0, newOwnedCount: 1, slotLabel: 'Arquétipo', unlockedFinishId: 'prisma_estelar' },
          { cardId: 2, rarity: 'epic', isDuplicate: false, isNew: true, convertedPoints: 0, newOwnedCount: 1, slotLabel: 'Arquétipo', unlockedFinishId: null },
          { cardId: 3, rarity: 'common', isDuplicate: false, isNew: true, convertedPoints: 0, newOwnedCount: 1, slotLabel: 'Arquétipo', unlockedFinishId: null },
          { cardId: 37, rarity: 'common', isDuplicate: false, isNew: true, convertedPoints: 0, newOwnedCount: 1, slotLabel: 'Parcela Independente', unlockedFinishId: null },
        ],
        totalConvertedPoints: 0,
        nextPoints: 3200,
        unlockedFinishes: [{ cardId: 1, finishId: 'prisma_estelar', slotIndex: 0 }],
        revealedIndices: [0, 2, 2, 9], // duplicate 2 & out-of-range 9
        torn: true,
        selectedBoosterSlot: 3,
      },
    };

    const parsed = parseImportedSaveDetailed(JSON.stringify(raw));
    assert.ok(parsed);
    assert.deepEqual(parsed.save.unlockedCardFinishes, { 1: ['prisma_estelar'] });
    assert.deepEqual(parsed.save.selectedCardFinishes, {});
    assert.ok(parsed.warnings.length >= 1, 'Expected Portuguese sanitization warning');
    assert.ok(parsed.save.pendingPackReveal);
    assert.equal(parsed.save.pendingPackReveal?.transactionId, 'tx-pending-1');
    assert.deepEqual(parsed.save.pendingPackReveal?.revealedIndices, [0, 2]);
    assert.equal(parsed.save.pendingPackReveal?.torn, true);
    assert.equal(parsed.save.pendingPackReveal?.cards.length, 4);
  });

  it('drops corrupted pendingPackReveal safely without wiping points or collection', () => {
    const raw = {
      ...createDefaultSave(),
      points: 9999,
      collection: { 14: 1 },
      pendingPackReveal: { transactionId: 'bad', packType: 'invalid', cards: [] },
    };
    const result = sanitizeSaveWithWarnings(raw);
    assert.ok(result);
    const { save, warnings } = result;
    assert.equal(save.points, 9999);
    assert.equal(save.collection[14], 1);
    assert.equal(save.pendingPackReveal, null);
    assert.ok(warnings.length >= 1);
  });
});
