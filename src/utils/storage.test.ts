import test from 'node:test';
import assert from 'node:assert/strict';
import { buildStarterCollection, CARDS, STARTER_DECKS } from '../data/cards';
import {
  claimInitialStarterDeck,
  createDefaultSave,
  INITIAL_POINTS,
  markPrologueSeen,
  markTutorialCompleted,
  parseImportedSave,
  parseImportedSaveDetailed,
  SAVE_SCHEMA_VERSION,
} from './storage';

test('createDefaultSave starts awaiting onboarding with empty collection and 700 points', () => {
  const fresh = createDefaultSave();
  assert.equal(fresh.version, SAVE_SCHEMA_VERSION);
  assert.equal(SAVE_SCHEMA_VERSION, 5);
  assert.equal(fresh.prologueSeen, false);
  assert.equal(fresh.onboardingCompleted, false);
  assert.equal(fresh.tutorialCompleted, false);
  assert.equal(fresh.claimedStarterDeckId, null);
  assert.equal(fresh.points, INITIAL_POINTS);
  assert.equal(fresh.points, 700);
  assert.deepEqual(fresh.collection, {});
  assert.equal(fresh.customDecks.length, 0);

  // Explicit starter skips prologue, tutorial and starter onboarding and seeds ONLY that starter's 18 unique / 30 copies
  const seeded = createDefaultSave(STARTER_DECKS[2].id);
  assert.equal(seeded.prologueSeen, true);
  assert.equal(seeded.onboardingCompleted, true);
  assert.equal(seeded.tutorialCompleted, true);
  assert.equal(seeded.claimedStarterDeckId, STARTER_DECKS[2].id);
  assert.equal(Object.keys(seeded.collection).length, 18);
  assert.equal(Object.values(seeded.collection).reduce((a, b) => a + b, 0), 30);
  assert.equal(seeded.selectedPlayerDeckId, STARTER_DECKS[2].id);
  assert.notEqual(seeded.selectedAiDeckId, STARTER_DECKS[2].id);
});

test('markPrologueSeen records prologue completion without altering collection or tutorialCompleted and is idempotent', () => {
  const fresh = createDefaultSave();
  assert.equal(fresh.prologueSeen, false);

  const afterPrologue = markPrologueSeen(fresh);
  assert.equal(afterPrologue.prologueSeen, true);
  assert.equal(afterPrologue.tutorialCompleted, false);
  assert.equal(afterPrologue.onboardingCompleted, false);
  assert.deepEqual(afterPrologue.collection, {});

  const secondCall = markPrologueSeen(afterPrologue);
  assert.equal(secondCall, afterPrologue);
});

test('markTutorialCompleted unlocks starter selection without altering collection and is idempotent', () => {
  const fresh = createDefaultSave();
  assert.equal(fresh.tutorialCompleted, false);
  assert.equal(fresh.onboardingCompleted, false);

  const afterTutorial = markTutorialCompleted(fresh);
  assert.equal(afterTutorial.tutorialCompleted, true);
  assert.equal(afterTutorial.onboardingCompleted, false);
  assert.deepEqual(afterTutorial.collection, {});

  const secondCall = markTutorialCompleted(afterTutorial);
  assert.equal(secondCall, afterTutorial);
});

test('claimInitialStarterDeck seeds chosen starter, completes tutorial+onboarding, and is strictly idempotent', () => {
  const fresh = createDefaultSave();
  const afterClaim = claimInitialStarterDeck(fresh, STARTER_DECKS[1].id);
  assert.equal(afterClaim.onboardingCompleted, true);
  assert.equal(afterClaim.tutorialCompleted, true);
  assert.equal(afterClaim.claimedStarterDeckId, STARTER_DECKS[1].id);
  assert.deepEqual(afterClaim.collection, buildStarterCollection(STARTER_DECKS[1].id));

  // Second claim attempt with a different starter must NOT alter collection or claimedStarterDeckId
  const secondAttempt = claimInitialStarterDeck(afterClaim, STARTER_DECKS[2].id);
  assert.equal(secondAttempt, afterClaim);
  assert.equal(secondAttempt.claimedStarterDeckId, STARTER_DECKS[1].id);
  assert.equal(Object.keys(secondAttempt.collection).length, 18);
});

test('lossless v1 -> v2 migration preserves all owned cards (e.g. 62 legacy cards), points, decks, and history', () => {
  const legacyCollection: Record<number, number> = {};
  for (const card of CARDS) {
    if (card.id >= 63) continue; // 62/63 legacy v1 collection (before #63 and #64–#126 expansion)
    legacyCollection[card.id] = card.isHero ? 1 : 2;
  }

  const v1Save = {
    version: 1,
    points: 1850,
    collection: legacyCollection,
    customDecks: [
      {
        id: 'custom-legacy-1',
        name: 'Meu Deck Legado',
        description: 'Salvo na v1',
        archetypeFocus: 'ferruneos',
        cards: [...STARTER_DECKS[0].cards],
        isStarter: false,
      },
    ],
    selectedPlayerDeckId: 'custom-legacy-1',
    selectedAiDeckId: STARTER_DECKS[2].id,
    matchHistory: [
      {
        id: 'm-1',
        playedAt: '2026-01-01T00:00:00.000Z',
        outcome: 'win',
        playerDeckName: 'Meu Deck Legado',
        aiDeckName: 'Bastião de Orun',
        turns: 9,
        playerFinalPv: 14,
        aiFinalPv: 0,
        pointsAwarded: 100,
        reason: 'PV do oponente chegou a 0',
      },
    ],
    processedMatchIds: ['m-1'],
    packHistory: [
      {
        transactionId: 'p-1',
        packType: 'general',
        openedAt: '2026-01-01T00:00:00.000Z',
        pricePaid: 350,
        cardIds: [5, 5, 3, 2],
        convertedPoints: 15,
      },
    ],
    settings: {
      audioEnabled: false,
      audioVolume: 0.25,
      animationSpeed: 'fast',
      reducedMotion: true,
    },
  };

  const parsed = parseImportedSaveDetailed(JSON.stringify(v1Save));
  assert.ok(parsed);
  assert.equal(parsed.warnings.length, 0);
  assert.equal(parsed.save.version, 5);
  assert.equal(parsed.save.migratedFromVersion, 1);
  assert.equal(parsed.save.prologueSeen, true);
  assert.equal(parsed.save.onboardingCompleted, true);
  assert.equal(parsed.save.tutorialCompleted, true);
  assert.equal(parsed.save.points, 1850);
  assert.equal(Object.keys(parsed.save.collection).length, 62);
  assert.equal(parsed.save.collection[63], undefined); // never backfilled!
  assert.equal(parsed.save.collection[64], undefined); // expansion never backfilled!
  assert.equal(parsed.save.customDecks.length, 1);
  assert.equal(parsed.save.selectedPlayerDeckId, 'custom-legacy-1');
  assert.equal(parsed.save.matchHistory.length, 1);
  assert.equal(parsed.save.packHistory.length, 1);
  assert.equal(parsed.save.settings.reducedMotion, true);
  assert.equal(parsed.save.settings.animationSpeed, 'fast');
});

test('v2 import never backfills unowned cards, clamps excess counts, and rejects invalid custom decks with Portuguese warnings', () => {
  const ferruneosCol = buildStarterCollection(STARTER_DECKS[0].id);
  const tamperedV2 = {
    version: 2,
    onboardingCompleted: true,
    claimedStarterDeckId: STARTER_DECKS[0].id,
    points: 920.9,
    collection: {
      ...ferruneosCol,
      1: 5, // Hero clamped to 1
      5: 9, // Non-hero clamped to 2
      999: 2, // Invalid ID dropped
      badKey: 1, // Invalid key dropped
    },
    customDecks: [
      {
        id: 'custom-valid',
        name: 'Forja Válida',
        archetypeFocus: 'ferruneos',
        cards: [...STARTER_DECKS[0].cards],
        isStarter: false,
      },
      {
        id: 'custom-unowned',
        name: 'Orun Roubado',
        archetypeFocus: 'orun',
        cards: [...STARTER_DECKS[2].cards], // not owned!
        isStarter: false,
      },
      {
        id: STARTER_DECKS[0].id, // reserved starter ID!
        name: 'Colisão Starter',
        archetypeFocus: 'ferruneos',
        cards: [...STARTER_DECKS[0].cards],
        isStarter: false,
      },
      {
        id: 'custom-valid', // duplicate ID!
        name: 'Duplicado',
        archetypeFocus: 'ferruneos',
        cards: [...STARTER_DECKS[0].cards],
        isStarter: false,
      },
      {
        id: 'custom-bad-id',
        name: 'ID Inexistente',
        archetypeFocus: 'ferruneos',
        cards: [999, ...STARTER_DECKS[0].cards.slice(1)],
        isStarter: false,
      },
    ],
    selectedPlayerDeckId: 'custom-unowned', // rejected deck -> restored!
    selectedAiDeckId: 'does-not-exist',
  };

  const parsed = parseImportedSaveDetailed(JSON.stringify(tamperedV2));
  assert.ok(parsed);
  assert.equal(parsed.save.points, 920);
  assert.equal(parsed.save.collection[1], 1);
  assert.equal(parsed.save.collection[5], 2);
  assert.equal(parsed.save.collection[999], undefined);
  assert.equal(Object.keys(parsed.save.collection).length, 18); // never backfilled!

  // Only the 1 truly valid custom deck survives
  assert.deepEqual(
    parsed.save.customDecks.map((d) => d.id),
    ['custom-valid']
  );

  // Selected deck restored to valid starter
  assert.equal(parsed.save.selectedPlayerDeckId, STARTER_DECKS[0].id);
  assert.ok(STARTER_DECKS.some((d) => d.id === parsed.save.selectedAiDeckId));

  // Clear Portuguese warnings emitted for each adjustment/rejection
  assert.ok(parsed.warnings.length >= 6, `Expected >=6 warnings, got ${parsed.warnings.length}`);
  assert.ok(parsed.warnings.some((w) => w.includes('Orun Roubado')));
  assert.ok(parsed.warnings.some((w) => w.includes('Colisão Starter')));
  assert.ok(parsed.warnings.some((w) => w.includes('Duplicado')));
  assert.ok(parsed.warnings.some((w) => w.includes('ID Inexistente')));
});

test('corrupted JSON and negative/missing mandatory fields return null cleanly', () => {
  assert.equal(parseImportedSave('{broken json'), null);
  assert.equal(parseImportedSave('[]'), null);
  assert.equal(parseImportedSave('null'), null);
  assert.equal(parseImportedSave(JSON.stringify({ version: 2, points: -10, collection: {} })), null);
  assert.equal(parseImportedSave(JSON.stringify({ version: 2, points: 100, collection: [] })), null);
  assert.equal(parseImportedSave(JSON.stringify({ version: 2, points: '100', collection: {} })), null);
});

test('animationSpeed supports normal, fast, and cinematic with safe fallback to normal', () => {
  const base = createDefaultSave(STARTER_DECKS[0].id);

  for (const speed of ['normal', 'fast', 'cinematic'] as const) {
    const imported = parseImportedSaveDetailed(
      JSON.stringify({ ...base, settings: { ...base.settings, animationSpeed: speed } })
    );
    assert.ok(imported);
    assert.equal(imported.save.settings.animationSpeed, speed);
  }

  const invalid = parseImportedSaveDetailed(
    JSON.stringify({ ...base, settings: { ...base.settings, animationSpeed: 'turbo' } })
  );
  assert.ok(invalid);
  assert.equal(invalid.save.settings.animationSpeed, 'normal');

  const missing = parseImportedSaveDetailed(
    JSON.stringify({ ...base, settings: { audioEnabled: true, audioVolume: 0.5, reducedMotion: false } })
  );
  assert.ok(missing);
  assert.equal(missing.save.settings.animationSpeed, 'normal');
});

test('sanitizeSaveWithWarnings keeps tutorialCompleted and prologueSeen false on fresh saves and persists after skipping', () => {
  const fresh = createDefaultSave();
  const importedFresh = parseImportedSaveDetailed(JSON.stringify(fresh));
  assert.ok(importedFresh);
  assert.equal(importedFresh.save.prologueSeen, false);
  assert.equal(importedFresh.save.tutorialCompleted, false);
  assert.equal(importedFresh.save.onboardingCompleted, false);

  const afterPrologue = markPrologueSeen(fresh);
  const importedAfterPrologue = parseImportedSaveDetailed(JSON.stringify(afterPrologue));
  assert.ok(importedAfterPrologue);
  assert.equal(importedAfterPrologue.save.prologueSeen, true);
  assert.equal(importedAfterPrologue.save.tutorialCompleted, false);
  assert.equal(importedAfterPrologue.save.onboardingCompleted, false);

  const afterSkip = markTutorialCompleted(fresh);
  const importedAfterSkip = parseImportedSaveDetailed(JSON.stringify(afterSkip));
  assert.ok(importedAfterSkip);
  assert.equal(importedAfterSkip.save.prologueSeen, true);
  assert.equal(importedAfterSkip.save.tutorialCompleted, true);
  assert.equal(importedAfterSkip.save.onboardingCompleted, false);
});

test('v4 -> v5 migration marks prologueSeen true for returning players and keeps false for untouched empty saves', () => {
  const returningByOnboarding = parseImportedSaveDetailed(
    JSON.stringify({
      version: 4,
      onboardingCompleted: true,
      claimedStarterDeckId: STARTER_DECKS[0].id,
      points: 700,
      collection: {},
    })
  );
  assert.ok(returningByOnboarding);
  assert.equal(returningByOnboarding.save.version, 5);
  assert.equal(returningByOnboarding.save.prologueSeen, true);

  const returningByCollection = parseImportedSaveDetailed(
    JSON.stringify({
      version: 4,
      onboardingCompleted: false,
      points: 500,
      collection: { 5: 1 },
    })
  );
  assert.ok(returningByCollection);
  assert.equal(returningByCollection.save.prologueSeen, true);

  const untouchedV4 = parseImportedSaveDetailed(
    JSON.stringify({
      version: 4,
      onboardingCompleted: false,
      tutorialCompleted: false,
      points: 700,
      collection: {},
    })
  );
  assert.ok(untouchedV4);
  assert.equal(untouchedV4.save.prologueSeen, false);
});



