import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  buildStarterCollection,
  CARDS,
  getCard,
  getMonsterClass,
  STARTER_DECKS,
} from '../data/cards';
import {
  BUILTIN_CARD_ART,
  CARD_ART_CROP_CLASS,
  CARD_ART_MANIFEST,
  DEFAULT_CARD_ART_CROP_CLASS,
  getCardArtCropClass,
  getCardArtStatus,
  PAINTED_CARD_IDS,
  PENDING_CARD_IDS,
} from '../data/assets';
import { canAddCardToDraft } from './deckBuilderRules';
import {
  createInitialDuelSelection,
  reconcileDuelSelection,
  selectAlliedFieldColumn,
  setInspectedCard,
  toggleSelectedHandCard,
} from './duelUiState';
import {
  ALL_OPPONENT_STRATEGIES,
  generateOpponentDeck,
  OpponentDifficulty,
} from './deckGenerator';
import {
  canStartRoguelikeNode,
  createRoguelikeRun,
  getAvailableNodeIds,
  markRoguelikeNodeActive,
  resolveRoguelikeBattle,
  ROGUELIKE_COMPLETION_BONUS,
  sanitizeRoguelikeRun,
  verifyRoguelikeDag,
} from './roguelike';
import { buildDialogueBatch, buildDialogueFromVisualEvent } from './dialogue';
import { validateDeck } from './economy';
import { createMatch, dispatchAction, getCurrentAtk } from './engine';
import { parseImportedSaveDetailed, SAVE_SCHEMA_VERSION } from '../utils/storage';

test('§6: ONLY Monsters (86 total; 32 base) have cardClass; all 64 Spells & Responses have cardClass === undefined', () => {
  const monsters = CARDS.filter((c) => c.category === 'monster');
  const nonMonsters = CARDS.filter((c) => c.category !== 'monster');

  assert.equal(monsters.length, 86);
  assert.equal(nonMonsters.length, 64);
  assert.equal(monsters.filter((c) => c.id <= 63).length, 32);
  assert.equal(nonMonsters.filter((c) => c.id <= 63).length, 31);

  for (const m of monsters) {
    assert.ok(
      typeof m.cardClass === 'string' && m.cardClass.length > 0,
      `Monster #${m.id} (${m.name}) is missing cardClass`
    );
    assert.equal(getMonsterClass(m), m.cardClass);
  }

  for (const s of nonMonsters) {
    assert.equal(
      s.cardClass,
      undefined,
      `Non-monster #${s.id} (${s.name}, ${s.category}) must NOT have cardClass`
    );
    assert.equal(getMonsterClass(s), undefined);
  }
});

test('§7: all 150 cards have clean non-empty effectText AND 150 unique non-empty flavorText sentences', () => {
  const seenFlavor = new Set<string>();
  for (const c of CARDS) {
    assert.ok(c.effectText.trim().length >= 8, `Card #${c.id} effectText too short`);
    assert.ok(c.flavorText.trim().length >= 12, `Card #${c.id} flavorText too short`);
    assert.ok(
      !seenFlavor.has(c.flavorText.trim()),
      `Duplicate flavorText on card #${c.id}: "${c.flavorText}"`
    );
    seenFlavor.add(c.flavorText.trim());
  }
  assert.equal(seenFlavor.size, 150);
});

test('§2: CARD_ART_MANIFEST tracks all 150 cards accurately (75 painted on disk, 75 pending_illustration)', () => {
  assert.equal(CARD_ART_MANIFEST.length, 150);
  assert.equal(PAINTED_CARD_IDS.length, 75);
  assert.equal(PENDING_CARD_IDS.length, 75);
  const expectedPainted = [
    ...Array.from({ length: 63 }, (_, i) => i + 1),
    64,
    65,
    68,
    71,
    78,
    79,
    80,
    84,
    92,
    100,
    102,
    103,
  ];
  assert.deepEqual(
    [...PAINTED_CARD_IDS].sort((a, b) => a - b),
    expectedPainted
  );

  for (const entry of CARD_ART_MANIFEST) {
    assert.equal(getCardArtStatus(entry.cardId), entry.status);
    if (entry.status === 'painted') {
      assert.ok(entry.assetPath && entry.assetPath.startsWith('/src/assets/images/'));
      assert.equal(BUILTIN_CARD_ART[entry.cardId], entry.assetPath);
      const diskPath = path.join(process.cwd(), entry.assetPath.slice(1));
      assert.ok(fs.existsSync(diskPath), `Missing painted art file on disk: ${diskPath}`);
    } else {
      assert.equal(BUILTIN_CARD_ART[entry.cardId], undefined);
    }
  }
});

test('§6 synergy verification: #20 (Mago/Ladino) and #06 (Guerreiro/Guardião) strictly check Monsters and ignore Spells/Responses', () => {
  // #20 Eco das Chamas requires controlling an allied Mago or Ladino monster -> -2 opponent PV
  let state = createMatch({
    playerDeck: STARTER_DECKS[1].cards,
    aiDeck: STARTER_DECKS[0].cards,
    playerDeckName: 'P',
    aiDeckName: 'A',
    seed: 501,
    forceFirstPlayer: 'player',
  });
  state.players.player.hand = [
    { instanceId: 'h-22', cardId: 22, ownerId: 'player', controllerId: 'player' },
    { instanceId: 'h-20', cardId: 20, ownerId: 'player', controllerId: 'player' },
    { instanceId: 'h-13', cardId: 13, ownerId: 'player', controllerId: 'player' },
  ];
  state = dispatchAction(state, {
    type: 'ACTIVATE_SPELL',
    player: 'player',
    handInstanceId: 'h-22',
    target: { col: 0 },
  }).state;
  // With only a Vigília permanent spell (#22) on board, #20 must NOT activate
  const fail20 = dispatchAction(state, {
    type: 'ACTIVATE_SPELL',
    player: 'player',
    handInstanceId: 'h-20',
  });
  assert.ok(fail20.error, '#20 should fail when only a spell (#22) is on board and no Mago/Ladino monster');

  // Summon #13 Espectro da Brasa (Mago) -> #20 activates legally and deals 2 PV to opponent
  state = dispatchAction(state, {
    type: 'NORMAL_SUMMON',
    player: 'player',
    handInstanceId: 'h-13',
    col: 0,
  }).state;
  assert.equal(getMonsterClass(getCard(13)), 'Mago');
  const ok20 = dispatchAction(state, {
    type: 'ACTIVATE_SPELL',
    player: 'player',
    handInstanceId: 'h-20',
  });
  assert.equal(ok20.error, undefined);
  assert.equal(ok20.state.players.ai.pv, 18);

  // #06 must NOT gain +2 ATK from a Ferrúneos spell (#09) alone
  let s6 = createMatch({
    playerDeck: STARTER_DECKS[0].cards,
    aiDeck: STARTER_DECKS[1].cards,
    playerDeckName: 'P',
    aiDeckName: 'A',
    seed: 502,
    forceFirstPlayer: 'player',
  });
  s6.players.player.hand = [
    { instanceId: 'h-09', cardId: 9, ownerId: 'player', controllerId: 'player' },
    { instanceId: 'h-06', cardId: 6, ownerId: 'player', controllerId: 'player' },
  ];
  s6 = dispatchAction(s6, {
    type: 'ACTIVATE_SPELL',
    player: 'player',
    handInstanceId: 'h-09',
    target: { col: 0 },
  }).state;
  s6 = dispatchAction(s6, {
    type: 'NORMAL_SUMMON',
    player: 'player',
    handInstanceId: 'h-06',
    col: 1,
  }).state;
  assert.equal(getCurrentAtk(s6.players.player.monsters[1]!), getCard(6).baseAtk);
});

test('§5: canAddCardToDraft enforces unowned, max_owned, max_copies, hero_limit, deck_full, and starter_readonly', () => {
  const ferrCol = buildStarterCollection(STARTER_DECKS[0].id);
  const ownedCard = getCard(5); // Aprendiz (2 owned in Ferrúneos starter)
  const unownedCard = getCard(25); // Titã de Obsidiana (Hero Orun, 0 owned)
  const ownedHero = getCard(1); // Colosso da Bigorna (1 owned)

  // Starter deck is strictly read-only
  assert.equal(canAddCardToDraft(ownedCard, [], ferrCol, true).allowed, false);
  assert.equal(canAddCardToDraft(ownedCard, [], ferrCol, true).reason, 'starter_readonly');

  // Unowned card blocked
  const unownedRes = canAddCardToDraft(unownedCard, [], ferrCol, false);
  assert.equal(unownedRes.allowed, false);
  assert.equal(unownedRes.reason, 'unowned');

  // Valid addition allowed
  assert.equal(canAddCardToDraft(ownedCard, [], ferrCol, false).allowed, true);
  assert.equal(canAddCardToDraft(ownedCard, [5], ferrCol, false).allowed, true);

  // Max 2 copies blocked
  const maxCopyRes = canAddCardToDraft(ownedCard, [5, 5], ferrCol, false);
  assert.equal(maxCopyRes.allowed, false);
  assert.equal(maxCopyRes.reason, 'max_copies');

  // Single owned copy exhausted
  const oneOwnedCol = { ...ferrCol, 5: 1 };
  const maxOwnedRes = canAddCardToDraft(ownedCard, [5], oneOwnedCol, false);
  assert.equal(maxOwnedRes.allowed, false);
  assert.equal(maxOwnedRes.reason, 'max_owned');

  // Second Hero blocked even when owned
  const twoHeroCol = { ...ferrCol, 1: 1, 14: 1 };
  const heroLimitRes = canAddCardToDraft(getCard(14), [1], twoHeroCol, false);
  assert.equal(heroLimitRes.allowed, false);
  assert.equal(heroLimitRes.reason, 'hero_limit');
  assert.equal(canAddCardToDraft(ownedHero, [1], twoHeroCol, false).reason, 'max_copies');

  // Full 30-card deck blocked
  const fullDraft = [...STARTER_DECKS[0].cards];
  const extraOwnedCol = { ...ferrCol, 47: 2 };
  const fullRes = canAddCardToDraft(getCard(47), fullDraft, extraOwnedCol, false);
  assert.equal(fullRes.allowed, false);
  assert.equal(fullRes.reason, 'deck_full');
});

test('§9: decoupled duelUiState keeps selectedFieldCol intact while hovering/selecting multiple hand cards', () => {
  let sel = createInitialDuelSelection();
  sel = selectAlliedFieldColumn(sel, 1, { cardId: 5, atk: 2 });
  assert.equal(sel.selectedFieldCol, 1);

  // Hover-inspecting a hand card or enemy card NEVER clears selectedFieldCol
  sel = setInspectedCard(sel, { cardId: 25, zone: 'monster', owner: 'ai', col: 2 });
  assert.equal(sel.selectedFieldCol, 1);

  // Clicking 1st, 2nd, 3rd hand card sequentially NEVER clears selectedFieldCol
  sel = toggleSelectedHandCard(sel, 'hand-a', 7);
  assert.equal(sel.selectedHandId, 'hand-a');
  assert.equal(sel.selectedFieldCol, 1);

  sel = toggleSelectedHandCard(sel, 'hand-b', 11);
  assert.equal(sel.selectedHandId, 'hand-b');
  assert.equal(sel.selectedFieldCol, 1);

  // Toggling hand card off STILL keeps selectedFieldCol
  sel = toggleSelectedHandCard(sel, 'hand-b', 11);
  assert.equal(sel.selectedHandId, null);
  assert.equal(sel.selectedFieldCol, 1);

  // Reconcile preserves selectedFieldCol while monster remains in col 1, clears only when gone
  sel = reconcileDuelSelection(sel, (c) => c === 1, () => false);
  assert.equal(sel.selectedFieldCol, 1);
  sel = reconcileDuelSelection(sel, () => false, () => false);
  assert.equal(sel.selectedFieldCol, null);
});

test('§10: generateOpponentDeck builds 90/90 valid 30-card decks across all 18 strategies & difficulties 1..5 independently of player collection', () => {
  assert.equal(ALL_OPPONENT_STRATEGIES.length, 18);
  const signatures = new Set<string>();
  const difficulties: OpponentDifficulty[] = [1, 2, 3, 4, 5];

  for (let sIdx = 0; sIdx < ALL_OPPONENT_STRATEGIES.length; sIdx++) {
    const strategy = ALL_OPPONENT_STRATEGIES[sIdx];
    for (const diff of difficulties) {
      const seed = 7000 + sIdx * 100 + diff;
      const opp = generateOpponentDeck({ seed, strategy, difficulty: diff });
      assert.equal(opp.deck.cards.length, 30);
      assert.equal(opp.strategy, strategy);
      assert.equal(opp.difficulty, diff);

      // Must pass global GDD deck validation (independent of any player collection!)
      const check = validateDeck(opp.deck.cards);
      assert.equal(
        check.valid,
        true,
        `Strategy ${strategy} diff ${diff} seed ${seed} invalid: ${check.errors.join('; ')}`
      );

      signatures.add([...opp.deck.cards].sort((a, b) => a - b).join(','));
    }
  }

  // Expect high variety (at least 70 distinct decks out of 90)
  assert.ok(signatures.size >= 70, `Expected >= 70 unique decks, got ${signatures.size}`);
});

test('§11: Roguelike 5-stage branching DAG, progression, +100 idempotent bonus, failure termination, and v2->v3 save migration', () => {
  // 15 seeded runs all form valid connected DAGs with valid opponent decks
  for (let i = 0; i < 15; i++) {
    const run = createRoguelikeRun(STARTER_DECKS[0].id, STARTER_DECKS[0].name, 9100 + i);
    assert.equal(verifyRoguelikeDag(run), true, `Run seed ${9100 + i} DAG invalid`);
    for (const node of run.nodes) {
      assert.equal(validateDeck(node.opponent.deck.cards).valid, true);
    }
  }

  // Full 5-stage victory run
  let run = createRoguelikeRun(STARTER_DECKS[0].id, STARTER_DECKS[0].name, 12345);
  let claimedIds: string[] = [];
  for (let stage = 1; stage <= 5; stage++) {
    const avail = getAvailableNodeIds(run);
    assert.ok(avail.length >= 1, `No available node at stage ${stage}`);
    const chosenId = avail[0];
    assert.equal(canStartRoguelikeNode(run, chosenId), true);
    run = markRoguelikeNodeActive(run, chosenId);
    const res = resolveRoguelikeBattle(run, chosenId, 'win', `match-s${stage}`, claimedIds);
    assert.equal(res.alreadyResolved, false);
    run = res.nextRun;
    if (stage < 5) {
      assert.equal(res.bonusAwarded, 0);
      assert.equal(run.status, 'in_progress');
    } else {
      assert.equal(res.bonusAwarded, ROGUELIKE_COMPLETION_BONUS);
      assert.equal(res.bonusAwarded, 100);
      assert.equal(res.newlyClaimedRunId, run.runId);
      assert.equal(run.status, 'completed');
      assert.equal(run.rewardClaimed, true);
      claimedIds = [...claimedIds, run.runId];
    }
  }

  // Idempotency: re-resolving completed Stage 5 returns 0 bonus & alreadyResolved = true
  const replay = resolveRoguelikeBattle(run, 's5-n0', 'win', 'match-s5', claimedIds);
  assert.equal(replay.bonusAwarded, 0);
  assert.equal(replay.alreadyResolved, true);

  // Even tampering run.status/rewardClaimed cannot claim bonus twice when runId is in claimedRunIds
  const tamperedRun = {
    ...createRoguelikeRun(STARTER_DECKS[0].id, STARTER_DECKS[0].name, 12345),
    runId: run.runId,
  };
  const bossNode = tamperedRun.nodes.find((n) => n.id === 's5-n0')!;
  bossNode.status = 'available';
  const dupClaim = resolveRoguelikeBattle(tamperedRun, 's5-n0', 'win', 'match-dup', claimedIds);
  assert.equal(dupClaim.bonusAwarded, 0);

  // Defeat, draw, and forfeit ALL immediately fail run with 0 bonus
  for (const outcome of ['loss', 'draw', 'forfeit'] as const) {
    const r = createRoguelikeRun(STARTER_DECKS[1].id, STARTER_DECKS[1].name, 555);
    const failed = resolveRoguelikeBattle(r, 's1-n0', outcome, `m-${outcome}`, []);
    assert.equal(failed.bonusAwarded, 0);
    assert.equal(failed.nextRun.status, 'failed');
    assert.equal(failed.nextRun.lastOutcome, outcome);
    assert.equal(failed.nextRun.failedNodeId, 's1-n0');
    assert.equal(getAvailableNodeIds(failed.nextRun).length, 0);
  }

  // Sanitization & persistence through parseImportedSaveDetailed (v2 -> v3 migration)
  const midRun = markRoguelikeNodeActive(
    createRoguelikeRun(STARTER_DECKS[0].id, STARTER_DECKS[0].name, 777),
    's1-n0'
  );
  const sanitized = sanitizeRoguelikeRun(JSON.parse(JSON.stringify(midRun)));
  assert.ok(sanitized);
  assert.equal(sanitized!.activeNodeId, 's1-n0');

  const v2Save = {
    version: 2,
    onboardingCompleted: true,
    claimedStarterDeckId: STARTER_DECKS[0].id,
    points: 1100,
    collection: buildStarterCollection(STARTER_DECKS[0].id),
    customDecks: [],
    selectedPlayerDeckId: STARTER_DECKS[0].id,
    selectedAiDeckId: STARTER_DECKS[1].id,
    matchHistory: [],
    processedMatchIds: [],
    packHistory: [],
  };
  const migrated = parseImportedSaveDetailed(JSON.stringify(v2Save));
  assert.ok(migrated);
  assert.equal(migrated!.save.version, SAVE_SCHEMA_VERSION);
  assert.equal(migrated!.save.version, 3);
  assert.equal(migrated!.save.migratedFromVersion, 2);
  assert.equal(migrated!.save.aiOpponentMode, 'random');
  assert.equal(migrated!.save.points, 1100);
});

test('§13: event-driven duelist dialogue maps resolved VisualEvents and stays silent on rejected actions', () => {
  let state = createMatch({
    playerDeck: STARTER_DECKS[0].cards,
    aiDeck: STARTER_DECKS[1].cards,
    playerDeckName: 'Ferrúneos',
    aiDeckName: 'Vigília',
    seed: 333,
    forceFirstPlayer: 'player',
  });
  state.players.player.hand = [
    { instanceId: 'h-hero', cardId: 1, ownerId: 'player', controllerId: 'player' },
    { instanceId: 'h-bad', cardId: 63, ownerId: 'player', controllerId: 'player' },
  ];

  // Rejected action emits NO new visual events and NO dialogue
  const countBefore = state.visualEvents.length;
  const bad = dispatchAction(state, {
    type: 'ACTIVATE_SPELL',
    player: 'player',
    handInstanceId: 'h-bad',
    target: { col: 0 },
  });
  assert.ok(bad.error);
  assert.equal(bad.state.visualEvents.length, countBefore);

  // Valid Hero summon emits hero-summoned VisualEvent -> generates player dialogue mentioning hero name
  const ok = dispatchAction(state, {
    type: 'NORMAL_SUMMON',
    player: 'player',
    handInstanceId: 'h-hero',
    col: 0,
  });
  assert.equal(ok.error, undefined);
  const freshEvents = ok.state.visualEvents.slice(countBefore);
  const lines = buildDialogueBatch(freshEvents, {
    playerName: 'Você',
    opponentName: 'Inimigo',
    turn: ok.state.turnNumber,
  });
  assert.ok(lines.length >= 1);
  assert.equal(lines[0].speaker, 'player');
  assert.ok(lines[0].text.includes('Colosso da Bigorna'));

  // Non-speech events (e.g. card-drawn) return null
  const quiet = buildDialogueFromVisualEvent({
    eventId: 'ev-draw',
    eventType: 'card-drawn',
    cardId: 3,
    cardCategory: 'monster',
    rarity: 'common',
    archetype: 'ferruneos',
    source: { player: 'player', zone: 'deck' },
    target: { player: 'player', zone: 'hand' },
    result: 'drawn',
    timestamp: 100,
  });
  assert.equal(quiet, null);
});

test('Art framing: all 75 painted cards have explicit focal classes, all 150 resolve validly with official flavorText', () => {
  assert.equal(CARDS.length, 150);
  const validClassPattern = /^(?:scale-\[1\.\d{2}\]\s+)?object-(?:center|top|bottom|\[\d+%_\d+%\])$/;
  const paintedSet = new Set(PAINTED_CARD_IDS);
  for (const card of CARDS) {
    if (paintedSet.has(card.id)) {
      assert.ok(
        CARD_ART_CROP_CLASS[card.id],
        `Painted card #${card.code} (${card.name}) should have an explicit focal class in CARD_ART_CROP_CLASS`
      );
    }
    const resolved = getCardArtCropClass(card.id);
    assert.match(resolved, validClassPattern, `Invalid crop class for #${card.code}: ${resolved}`);
    // Custom imported artwork must always receive the neutral default crop fallback
    assert.equal(getCardArtCropClass(card.id, 'data:image/png;base64,abc'), DEFAULT_CARD_ART_CROP_CLASS);
    // Catalog narrative quote exists and is non-empty for the expanded artwork lightbox
    assert.ok(
      typeof card.flavorText === 'string' && card.flavorText.trim().length > 0,
      `Card #${card.code} (${card.name}) is missing official flavorText`
    );
  }
  // Edge-frame scale guards preserved for #04, #47, #54
  assert.ok(getCardArtCropClass(4).includes('scale-[1.13]'));
  assert.ok(getCardArtCropClass(47).includes('scale-[1.10]'));
  assert.ok(getCardArtCropClass(54).includes('scale-[1.10]'));
});
