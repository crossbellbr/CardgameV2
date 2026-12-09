import test from 'node:test';
import assert from 'node:assert/strict';
import { CARDS, getCard, STARTER_DECKS } from '../data/cards';
import { decideAiAction } from '../engine/ai';
import { validateDeck } from '../engine/economy';
import { canSpellBeActivated, createMatch, dispatchAction, getCurrentAtk } from '../engine/engine';
import { BalanceAggregator, serializeBalanceReport } from './aggregator';
import {
  diffOverrides,
  EXPERIMENTAL_PARAM_REGISTRY,
  ExperimentOverrides,
  isCardExperimentallyEditable,
  sanitizeOverrides,
} from './experimentRegistry';
import { applyDeckAblation, recordFieldCoexistence, runSingleMatch } from './matchRunner';
import {
  buildSimulationPlan,
  estimateMatchCount,
  starterToDeckSource,
  strategyToDeckSource,
} from './planBuilder';
import { runSimulationSync } from './runnerClient';
import {
  buildScenarioState,
  cloneScenario,
  PRESET_SCENARIOS,
  validateScenario,
} from './scenarioBuilder';
import { computeCatalogFingerprint, wilsonCI95 } from './stats';
import {
  AuditConfig,
  BALANCE_LAB_VERSION,
  ControlledConfig,
  REPORT_SCHEMA_VERSION,
  ScenarioRunConfig,
  SingleMatchTelemetry,
} from './types';

function snapshotOfficialCatalog(): string {
  return JSON.stringify(
    CARDS.map((c) => ({
      id: c.id,
      name: c.name,
      baseAtk: c.baseAtk ?? null,
      effectText: c.effectText,
      archetype: c.archetype,
      category: c.category,
    }))
  );
}

test('1. Deterministic reproducibility with identical seed produces identical outcomes & card metrics', () => {
  const cfg: ControlledConfig = {
    mode: 'controlled',
    p1: starterToDeckSource(STARTER_DECKS[0].id),
    p2: starterToDeckSource(STARTER_DECKS[1].id),
    mirror: false,
    matchCount: 4,
    firstPlayerPolicy: 'alternate',
    baseSeed: 1337,
    limits: { maxTurns: 80, maxActions: 2000 },
    useOverrides: false,
    compareAB: false,
  };
  const runA = runSimulationSync(cfg).report;
  const runB = runSimulationSync(cfg).report;

  assert.equal(runA.execution.completedMatches, runB.execution.completedMatches);
  assert.equal(runA.overall.p1Wins, runB.overall.p1Wins);
  assert.equal(runA.overall.p2Wins, runB.overall.p2Wins);
  assert.equal(runA.overall.draws, runB.overall.draws);
  assert.equal(runA.overall.avgTurns, runB.overall.avgTurns);
  assert.equal(runA.overall.avgActions, runB.overall.avgActions);
  assert.deepEqual(runA.seeds, runB.seeds);
  assert.deepEqual(
    runA.cards.map((c) => [c.id, c.played, c.reachedHand, c.decksIncluded]),
    runB.cards.map((c) => [c.id, c.played, c.reachedHand, c.decksIncluded])
  );
});

test('2. First-player alternation enforces exact 50/50 split on even match counts', () => {
  const cfg: ControlledConfig = {
    mode: 'controlled',
    p1: starterToDeckSource(STARTER_DECKS[0].id),
    p2: starterToDeckSource(STARTER_DECKS[2].id),
    mirror: false,
    matchCount: 6,
    firstPlayerPolicy: 'alternate',
    baseSeed: 9001,
    limits: { maxTurns: 80, maxActions: 2000 },
    useOverrides: false,
    compareAB: false,
  };
  const { report, jobs } = runSimulationSync(cfg);
  assert.equal(jobs.length, 6);
  assert.equal(jobs.filter((j) => j.forceFirstPlayer === 'player').length, 3);
  assert.equal(jobs.filter((j) => j.forceFirstPlayer === 'ai').length, 3);
  assert.equal(report.firstPlayerAdvantage.p1StartedCount, 3);
  assert.equal(report.firstPlayerAdvantage.p2StartedCount, 3);
});

test('3. Incomplete / stuck matches by turn or action limit are NEVER classified as normal draws', () => {
  const turnCapCfg: ControlledConfig = {
    mode: 'controlled',
    p1: starterToDeckSource(STARTER_DECKS[0].id),
    p2: starterToDeckSource(STARTER_DECKS[1].id),
    mirror: false,
    matchCount: 2,
    firstPlayerPolicy: 'alternate',
    baseSeed: 55,
    limits: { maxTurns: 2, maxActions: 2000 },
    useOverrides: false,
    compareAB: false,
  };
  const rTurn = runSimulationSync(turnCapCfg).report;
  assert.equal(rTurn.execution.incompleteMatches, 2);
  assert.equal(rTurn.execution.incompleteByTurnLimit, 2);
  assert.equal(rTurn.execution.completedMatches, 0);
  assert.equal(rTurn.overall.draws, 0);

  const actionCapCfg: ControlledConfig = {
    ...turnCapCfg,
    limits: { maxTurns: 80, maxActions: 3 },
  };
  const rAct = runSimulationSync(actionCapCfg).report;
  assert.equal(rAct.execution.incompleteMatches, 2);
  assert.equal(rAct.execution.incompleteByActionLimit, 2);
  assert.equal(rAct.overall.draws, 0);
});

test('4. Real engine audit execution produces valid 150-card table and separates generator inclusion', () => {
  const cfg: AuditConfig = {
    mode: 'audit',
    scope: 'archetypes',
    preset: 'manual',
    matchesPerPair: 1, // 15 pairs * 1 = 15 real matches across all 6 pure strategies
    includeStartersInFull: false,
    difficulty: 3,
    baseSeed: 2026,
    limits: { maxTurns: 80, maxActions: 2000 },
    useOverrides: false,
    compareAB: false,
  };
  const est = estimateMatchCount(cfg);
  assert.equal(est.participants, 6);
  assert.equal(est.pairings, 15);
  assert.equal(est.totalMatches, 15);

  const { report } = runSimulationSync(cfg);
  assert.equal(report.cards.length, 150);
  assert.equal(report.execution.executedMatches, 15);
  assert.equal(report.execution.errorMatches, 0);
  assert.ok(report.execution.completedMatches >= 14, 'Expected nearly all/all matches to complete');
  // Generator decks observed equals 2 * completedMatches for pure strategy audit
  const totalPlayed = report.cards.reduce((sum, c) => sum + c.played, 0);
  assert.ok(totalPlayed > 50, `Expected real card plays > 50, got ${totalPlayed}`);
  assert.equal(report.cards[0].generatorDecksObserved, report.execution.completedMatches * 2);
  assert.equal(
    report.overall.p1Wins + report.overall.p2Wins + report.overall.draws,
    report.overall.completed
  );
});

test('5. Response telemetry tracks in-hand, legal opportunities, activation, and actual outcome change', () => {
  // Preset #1: #145 Trava de Rebites vs #21 Fumaça Cegante (P1 has #21, P2 has #145 & equipped #128)
  const preset145 = cloneScenario(PRESET_SCENARIOS[0]);
  const scCfg: ScenarioRunConfig = {
    mode: 'scenario',
    scenario: preset145,
    matchCount: 3,
    baseSeed: 777,
    limits: { maxTurns: 60, maxActions: 1500 },
    useOverrides: false,
    compareAB: false,
  };
  const { report } = runSimulationSync(scCfg);
  const c145 = report.cards.find((c) => c.id === 145)!;
  assert.ok(c145.responseMetrics, 'Expected responseMetrics block on #145');
  assert.ok(c145.responseMetrics.inHand >= 3, 'Expected #145 in hand in all 3 scenario runs');
  assert.ok(c145.responseMetrics.legalOpportunities >= 3, 'Expected #145 legal opportunities');
  assert.ok(c145.responseMetrics.activated >= 3, 'Expected AI to activate #145 against -2 debuff');
  assert.ok(c145.responseMetrics.changedOutcome >= 3, 'Expected #145 to register modCancelled outcome change');

  // Preset #6: #146 Cinza que Amortece + #22 Pira
  const preset146 = cloneScenario(PRESET_SCENARIOS[5]);
  const scCfg6: ScenarioRunConfig = {
    ...scCfg,
    scenario: preset146,
    matchCount: 1,
  };
  const rep6 = runSimulationSync(scCfg6).report;
  const c146 = rep6.cards.find((c) => c.id === 146)!;
  assert.ok(c146.responseMetrics && c146.responseMetrics.inHand >= 1);
  assert.ok(c146.responseMetrics.legalOpportunities >= 1);
});

test('6. Experimental overrides genuinely alter engine calculations (baseAtk, #07, #21, #30, #56, #140) with ZERO global mutation', () => {
  const beforeSnap = snapshotOfficialCatalog();
  const baseCard2Atk = getCard(2).baseAtk!;

  // A) baseAtk + #07 Lâmina Rubra override
  const ovA: ExperimentOverrides = {
    baseAtk: { 2: baseCard2Atk + 3 },
    params: { c07_atk_bonus: 5 },
  };
  const scA = cloneScenario(PRESET_SCENARIOS[0]);
  scA.player.monsters[0] = { cardId: 2, isReady: true, attachedEquipmentCardIds: [7] };
  const normalState = buildScenarioState(scA, 100);
  const expState = buildScenarioState(scA, 100, ovA);

  assert.equal(getCurrentAtk(normalState.players.player.monsters[0]!, normalState), baseCard2Atk + 2);
  assert.equal(
    getCurrentAtk(expState.players.player.monsters[0]!, expState),
    Math.min(10, baseCard2Atk + 3 + 5)
  );
  assert.equal(normalState.experimentOverrides, undefined);

  // B) #20 Fagulha de Ruptura direct damage override (2 -> 5 PV)
  const scDmg = cloneScenario(PRESET_SCENARIOS[0]);
  scDmg.player.hand = [20];
  scDmg.ai.pv = 15;
  const sDmgNorm = buildScenarioState(scDmg, 101);
  const sDmgExp = buildScenarioState(scDmg, 101, { params: { c20_pv_damage: 5 } });
  const rNorm = dispatchAction(sDmgNorm, {
    type: 'ACTIVATE_SPELL',
    player: 'player',
    handInstanceId: sDmgNorm.players.player.hand[0].instanceId,
  }).state;
  const rExp = dispatchAction(sDmgExp, {
    type: 'ACTIVATE_SPELL',
    player: 'player',
    handInstanceId: sDmgExp.players.player.hand[0].instanceId,
  }).state;
  assert.equal(rNorm.players.ai.pv, 13);
  assert.equal(rExp.players.ai.pv, 10);

  // C) #140 Fôlego da Última Brasa heal override (2 -> 6 base)
  const scHeal = cloneScenario(PRESET_SCENARIOS[0]);
  scHeal.player.pv = 10;
  scHeal.player.hand = [140];
  const sHealNorm = buildScenarioState(scHeal, 102);
  const sHealExp = buildScenarioState(scHeal, 102, { params: { c140_pv_heal_base: 6 } });
  const hNorm = dispatchAction(sHealNorm, {
    type: 'ACTIVATE_SPELL',
    player: 'player',
    handInstanceId: sHealNorm.players.player.hand[0].instanceId,
  }).state;
  const hExp = dispatchAction(sHealExp, {
    type: 'ACTIVATE_SPELL',
    player: 'player',
    handInstanceId: sHealExp.players.player.hand[0].instanceId,
  }).state;
  assert.equal(hNorm.players.player.pv, 12);
  assert.equal(hExp.players.player.pv, 16);

  // D) #30 Baluarte reduction override (1 -> 2) against #21 Fumaça Cegante (-2 -> 0)
  const scBal = cloneScenario(PRESET_SCENARIOS[2]);
  scBal.phase = 'action';
  scBal.activePlayer = 'ai';
  scBal.ai.hand = [21];
  scBal.player.hand = [];
  const sBalNorm = buildScenarioState(scBal, 103);
  const sBalExp = buildScenarioState(scBal, 103, { params: { c30_penalty_reduction: 2 } });
  const bNorm = dispatchAction(sBalNorm, {
    type: 'ACTIVATE_SPELL',
    player: 'ai',
    handInstanceId: sBalNorm.players.ai.hand[0].instanceId,
    target: { col: 0 },
  }).state;
  const bExp = dispatchAction(sBalExp, {
    type: 'ACTIVATE_SPELL',
    player: 'ai',
    handInstanceId: sBalExp.players.ai.hand[0].instanceId,
    target: { col: 0 },
  }).state;
  assert.equal(bNorm.players.player.monsters[0]!.atkModifiers[0]?.value, -1);
  assert.equal(bExp.players.player.monsters[0]!.atkModifiers.length, 0);

  // E) Official match & catalog remain 100% untouched
  const normalMatch = createMatch({
    playerDeck: STARTER_DECKS[0].cards,
    aiDeck: STARTER_DECKS[1].cards,
    playerDeckName: STARTER_DECKS[0].name,
    aiDeckName: STARTER_DECKS[1].name,
    seed: 123,
  });
  assert.equal(normalMatch.experimentOverrides, undefined);
  assert.equal(getCard(2).baseAtk, baseCard2Atk);
  assert.equal(snapshotOfficialCatalog(), beforeSnap);
});

test('7. Paired A/B comparison pairs identical seeds, decks, and firstPlayer and computes deltas', () => {
  const overrides: ExperimentOverrides = {
    baseAtk: { 1: 12, 2: 9 },
    params: { c07_atk_bonus: 5 },
  };
  const cfg: ControlledConfig = {
    mode: 'controlled',
    p1: starterToDeckSource(STARTER_DECKS[0].id), // Ferrúneos with #1, #2, #7
    p2: starterToDeckSource(STARTER_DECKS[1].id),
    mirror: false,
    matchCount: 6,
    firstPlayerPolicy: 'alternate',
    baseSeed: 4040,
    limits: { maxTurns: 80, maxActions: 2000 },
    useOverrides: true,
    compareAB: true,
    overrides,
  };
  const jobs = buildSimulationPlan(cfg);
  assert.equal(jobs.length, 12);
  for (let i = 0; i < 6; i++) {
    const baseJob = jobs[i * 2];
    const expJob = jobs[i * 2 + 1];
    assert.equal(baseJob.arm, 'baseline');
    assert.equal(expJob.arm, 'experimental');
    assert.equal(baseJob.pairIndex, expJob.pairIndex);
    assert.equal(baseJob.seed, expJob.seed);
    assert.equal(baseJob.deckSeedP1, expJob.deckSeedP1);
    assert.equal(baseJob.deckSeedP2, expJob.deckSeedP2);
    assert.equal(baseJob.forceFirstPlayer, expJob.forceFirstPlayer);
    assert.equal(baseJob.overrides, undefined);
    assert.ok(expJob.overrides);
  }

  const { report } = runSimulationSync(cfg);
  assert.ok(report.abComparison, 'Expected abComparison block');
  assert.equal(report.abComparison.pairedMatchesCompleted, 6);
  assert.equal(report.experimentalModifications.active, true);
  assert.equal(report.experimentalModifications.count, 3);
  assert.equal(report.abComparison.modifiedCardsDeltas.length, 3);
  assert.ok(
    report.abComparison.overall.p1WinRate.experimentalValue >=
      report.abComparison.overall.p1WinRate.baselineValue,
    'Massive buff to P1 cards should not reduce P1 WR'
  );
});

test('8. Cancellation preserves partial completed results and flags report as partial', () => {
  const cfg: ControlledConfig = {
    mode: 'controlled',
    p1: strategyToDeckSource('pure_ferruneos', 3),
    p2: strategyToDeckSource('pure_orun', 3),
    mirror: false,
    matchCount: 10,
    firstPlayerPolicy: 'alternate',
    baseSeed: 808,
    limits: { maxTurns: 80, maxActions: 2000 },
    useOverrides: false,
    compareAB: false,
  };
  const { report } = runSimulationSync(cfg, { stopAfterJobs: 4 });
  assert.equal(report.meta.cancelled, true);
  assert.equal(report.execution.isPartial, true);
  assert.equal(report.execution.plannedMatches, 10);
  assert.equal(report.execution.executedMatches, 4);
  assert.equal(report.cards.length, 150);
  const parsed = JSON.parse(serializeBalanceReport(report));
  assert.equal(parsed.meta.cancelled, true);
});

test('9. Deck ablation always produces a legal 30-card deck obeying copy & Hero limits', () => {
  const base = STARTER_DECKS[0].cards;
  const mutated = applyDeckAblation(base, [25, 145], [7, 2], 'ferruneos', 999);
  assert.equal(mutated.length, 30);
  assert.equal(validateDeck(mutated).valid, true);
  assert.ok(mutated.includes(25), 'Included Hero #25 should be present');
  assert.ok(mutated.includes(145), 'Included #145 should be present');
  assert.ok(!mutated.includes(7), 'Excluded #7 must be removed');
  assert.ok(!mutated.includes(2), 'Excluded #2 must be removed');
  assert.equal(
    mutated.filter((id) => getCard(id).isHero).length,
    1,
    'Must respect max 1 Hero rule'
  );
});

test('10. All 6 preset scenarios pass legal validation; illegal scenarios are rejected', () => {
  assert.equal(PRESET_SCENARIOS.length, 6);
  for (const preset of PRESET_SCENARIOS) {
    const res = validateScenario(preset);
    assert.equal(
      res.valid,
      true,
      `Preset ${preset.id} failed validation: ${res.errors.join('; ')}`
    );
  }

  // Illegal: 2 Heroes & 3 copies & 0 PV
  const bad = cloneScenario(PRESET_SCENARIOS[0]);
  bad.player.pv = 0;
  bad.player.hand.push(1, 14, 20, 20);
  const badRes = validateScenario(bad);
  assert.equal(badRes.valid, false);
  assert.ok(badRes.errors.length >= 2);
});

test('11. Registry integrity, sanitization, Wilson CI, and single-source UTF-8 JSON report schema', () => {
  assert.equal(EXPERIMENTAL_PARAM_REGISTRY.length, 57);
  const keys = new Set(EXPERIMENTAL_PARAM_REGISTRY.map((p) => p.key));
  assert.equal(keys.size, EXPERIMENTAL_PARAM_REGISTRY.length, 'Duplicate param keys found');

  // Uneditable structural card marked honestly
  const locked = isCardExperimentallyEditable(10); // #10 Desmontar Peça
  assert.equal(locked.baseAtkEditable, false);
  assert.equal(locked.paramCount, 0);
  assert.ok(locked.reasonIfLocked);

  // Sanitization drops no-op overrides & clamps out-of-range values
  const san = sanitizeOverrides({
    baseAtk: { 2: getCard(2).baseAtk!, 1: 99 },
    params: { c07_atk_bonus: 2, c20_pv_damage: 999 },
  });
  assert.ok(san);
  assert.equal(san.baseAtk?.[2], undefined);
  assert.equal(san.baseAtk?.[1], 15);
  assert.equal(san.params?.c07_atk_bonus, undefined);
  assert.equal(san.params?.c20_pv_damage, 6);
  assert.equal(diffOverrides(san).length, 2);

  // Wilson CI bounds
  const ci = wilsonCI95(50, 100);
  assert.ok(ci.low > 0.39 && ci.low < 0.42);
  assert.ok(ci.high > 0.58 && ci.high < 0.61);

  // Catalog fingerprint determinism
  assert.equal(computeCatalogFingerprint(), computeCatalogFingerprint());

  // Error telemetry path produces clean error row without crashing
  const agg = new BalanceAggregator();
  const single = runSingleMatch({
    jobIndex: 0,
    pairIndex: 0,
    arm: 'baseline',
    seed: 12,
    deckSeedP1: 12,
    deckSeedP2: 13,
    matchupKey: 'test',
    p1Source: starterToDeckSource(STARTER_DECKS[0].id),
    p2Source: starterToDeckSource(STARTER_DECKS[1].id),
    limits: { maxTurns: 80, maxActions: 2000 },
  });
  agg.addBatch([single]);
  const rep = agg.finalizeReport({
    config: {
      mode: 'controlled',
      p1: starterToDeckSource(STARTER_DECKS[0].id),
      p2: starterToDeckSource(STARTER_DECKS[1].id),
      mirror: false,
      matchCount: 1,
      firstPlayerPolicy: 'alternate',
      baseSeed: 12,
      limits: { maxTurns: 80, maxActions: 2000 },
      useOverrides: false,
      compareAB: false,
    },
    jobs: [],
    cancelled: false,
    durationMs: 10,
  });
  const json1 = serializeBalanceReport(rep);
  const json2 = serializeBalanceReport(rep);
  assert.equal(json1, json2);
  const parsed = JSON.parse(json1);
  for (const requiredKey of [
    'meta',
    'config',
    'seeds',
    'decksAndConditions',
    'execution',
    'overall',
    'firstPlayerAdvantage',
    'archetypes',
    'strategies',
    'matchupMatrix',
    'cards',
    'aiBiasSummary',
    'synergies',
    'experimentalModifications',
    'abComparison',
    'scenarioSummary',
    'warningsAndDiagnostics',
    'representativeSamples',
  ]) {
    assert.ok(requiredKey in parsed, `Missing report section: ${requiredKey}`);
  }
  assert.equal(parsed.meta.offlineOnly, true);
  assert.equal(parsed.meta.simulatorVersion, BALANCE_LAB_VERSION);
  assert.equal(parsed.meta.reportSchemaVersion, REPORT_SCHEMA_VERSION);
  assert.equal(parsed.meta.reportSchemaVersion, '1.1.0');
  assert.equal(parsed.synergies.fieldCoexistenceMethod, 'simultaneous_state_once_per_match');
  assert.equal(parsed.aiBiasSummary.skipMetricStatus, 'unavailable');
  assert.deepEqual(parsed.aiBiasSummary.highestSkipRateCards, []);
  assert.equal(parsed.experimentalModifications.officialCatalogPreserved, true);
});

function makeEmptyTelemetryCard(cardId: number, overrides: Partial<SingleMatchTelemetry['p1Cards'][number]> = {}) {
  return {
    cardId,
    deckCopies: 2,
    initialHand: 0,
    drawn: 1,
    reachedHand: 1,
    turnsInHand: 1,
    played: 0,
    legalOpportunities: 0,
    alternativeNotChosen: 0,
    passedWhileLegal: 0,
    aiSkippedOpportunities: null,
    unusedAtEnd: 0,
    effectsResolved: 0,
    recycled: 0,
    pvHealed: 0,
    pvDamageDealt: 0,
    cardsDrawnOrFetched: 0,
    modsApplied: 0,
    modsRemoved: 0,
    monstersDestroyed: 0,
    monstersPreserved: 0,
    noRelevantEffect: 0,
    combatOutcomeChanged: 0,
    respInHand: 0,
    respCompatibleEvents: 0,
    respLegalOpportunities: 0,
    respActivated: 0,
    respPassed: 0,
    respChangedOutcome: 0,
    invEntered: 0,
    invEnteredByTransform: 0,
    invSurvivedEnd: 0,
    invTurnsOnField: 0,
    invAttacks: 0,
    invCombats: 0,
    invDestroyedCombat: 0,
    invDestroyedEffect: 0,
    invSacrificed: 0,
    spellActivated: 0,
    spellResolved: 0,
    spellValidTargetOpps: 0,
    spellEffective: 0,
    ...overrides,
  };
}

function makeControlledConfigStub(matchCount: number): ControlledConfig {
  return {
    mode: 'controlled',
    p1: starterToDeckSource(STARTER_DECKS[0].id),
    p2: starterToDeckSource(STARTER_DECKS[1].id),
    mirror: false,
    matchCount,
    firstPlayerPolicy: 'alternate',
    baseSeed: 100,
    limits: { maxTurns: 80, maxActions: 2000 },
    useOverrides: false,
    compareAB: false,
  };
}

function makeSyntheticMatch(
  index: number,
  overrides: Partial<SingleMatchTelemetry> = {}
): SingleMatchTelemetry {
  return {
    jobIndex: index,
    pairIndex: index,
    arm: 'baseline',
    seed: 1000 + index,
    matchupKey: 'ferruneos_vs_orun',
    firstPlayer: index % 2 === 0 ? 'player' : 'ai',
    status: 'completed',
    outcome: 'player_win',
    outcomeReason: 'pv_zero',
    turns: 8,
    actions: 30,
    p1Label: 'P1',
    p2Label: 'P2',
    p1Key: 'p1',
    p2Key: 'p2',
    p1Archetype: 'ferruneos',
    p2Archetype: 'orun',
    p1WasGenerated: false,
    p2WasGenerated: false,
    p1FinalPv: 10,
    p2FinalPv: 0,
    p1DeckCardIds: [2, 3, 4],
    p2DeckCardIds: [28, 29, 30],
    p1DestroyedOpp: 2,
    p2DestroyedOpp: 1,
    p1DamageDealt: 15,
    p2DamageDealt: 5,
    p1Preserved: 0,
    p2Preserved: 0,
    p1ResponsesPlayed: 0,
    p2ResponsesPlayed: 0,
    p1SpellsPlayed: 0,
    p2SpellsPlayed: 0,
    p1Cards: [makeEmptyTelemetryCard(2), makeEmptyTelemetryCard(3), makeEmptyTelemetryCard(4)],
    p2Cards: [makeEmptyTelemetryCard(28)],
    p1FieldCoexistingPairs: [],
    p2FieldCoexistingPairs: [],
    p1FieldCoexistingTrios: [],
    p2FieldCoexistingTrios: [],
    ...overrides,
  };
}

test('12. Non-coexisting cards in different board snapshots are NOT counted as field synergy', () => {
  const pairKeys = new Set<number>();
  const trioKeys = new Set<string>();

  // Snapshot 1: #2 and #3 on field (no #4)
  const sc1 = cloneScenario(PRESET_SCENARIOS[0]);
  sc1.player.monsters = [
    { cardId: 2, isReady: true, attachedEquipmentCardIds: [] },
    { cardId: 3, isReady: true, attachedEquipmentCardIds: [] },
    null,
    null,
  ];
  sc1.player.spells = [null, null, null, null];
  const st1 = buildScenarioState(sc1, 201);
  recordFieldCoexistence(st1, 'player', pairKeys, trioKeys);

  // Snapshot 2: #2 left the field; #4 entered alongside #3
  const sc2 = cloneScenario(PRESET_SCENARIOS[0]);
  sc2.player.monsters = [
    { cardId: 4, isReady: true, attachedEquipmentCardIds: [] },
    { cardId: 3, isReady: true, attachedEquipmentCardIds: [] },
    null,
    null,
  ];
  sc2.player.spells = [null, null, null, null];
  const st2 = buildScenarioState(sc2, 202);
  recordFieldCoexistence(st2, 'player', pairKeys, trioKeys);

  const pairs = Array.from(pairKeys)
    .sort((a, b) => a - b)
    .map((k): [number, number] => [Math.floor(k / 1000), k % 1000]);

  assert.deepEqual(pairs, [
    [2, 3],
    [3, 4],
  ]);
  assert.equal(pairKeys.has(2 * 1000 + 4), false, 'Cards #2 and #4 never coexisted simultaneously');
  assert.equal(trioKeys.size, 0, 'Trio [2,3,4] must NOT be created across separate snapshots');

  // Verify BalanceAggregator keeps coFieldMatches === 0 for [2, 4] even when both share the same deck in 20 matches
  const agg = new BalanceAggregator();
  const batch: SingleMatchTelemetry[] = [];
  for (let i = 0; i < 20; i++) {
    batch.push(
      makeSyntheticMatch(i, {
        outcome: i % 2 === 0 ? 'player_win' : 'ai_win',
        p1FieldCoexistingPairs: pairs,
        p1FieldCoexistingTrios: [],
      })
    );
  }
  agg.addBatch(batch);
  const report = agg.finalizeReport({
    config: makeControlledConfigStub(20),
    jobs: [],
    cancelled: false,
    durationMs: 5,
  });

  const allReportedPairs = [
    ...report.synergies.topPairs,
    ...report.synergies.weakPairs,
    ...report.synergies.heroPairs,
  ];
  const pair24 = allReportedPairs.find((p) => p.cardA === 2 && p.cardB === 4);
  const pair23 = allReportedPairs.find((p) => p.cardA === 2 && p.cardB === 3);
  const pair34 = allReportedPairs.find((p) => p.cardA === 3 && p.cardB === 4);

  assert.ok(pair24, 'Expected [2,4] deck pair present in report');
  assert.equal(pair24.coDeckMatches, 20);
  assert.equal(pair24.coFieldMatches, 0, '[2,4] never coexisted on field so coFieldMatches must be 0');
  assert.equal(pair24.coFieldWinRate, null);
  assert.equal(pair23?.coFieldMatches, 20);
  assert.equal(pair34?.coFieldMatches, 20);
  assert.equal(report.synergies.topTrios.length, 0);
});

test('13. Coexisting cards are counted accurately and deduplicated to at most once per match per side', () => {
  const pairKeys = new Set<number>();
  const trioKeys = new Set<string>();

  // Duplicate copies of #2 plus #4 and attached equipment #7 on the exact same board snapshot
  const sc = cloneScenario(PRESET_SCENARIOS[0]);
  sc.player.monsters = [
    { cardId: 2, isReady: true, attachedEquipmentCardIds: [7] },
    { cardId: 2, isReady: true, attachedEquipmentCardIds: [] },
    { cardId: 4, isReady: true, attachedEquipmentCardIds: [] },
    null,
  ];
  sc.player.spells = [null, null, null, null];
  const st = buildScenarioState(sc, 303);

  // Calling across multiple turns/snapshots in the same match must never duplicate pairs or record [2,2]
  recordFieldCoexistence(st, 'player', pairKeys, trioKeys);
  recordFieldCoexistence(st, 'player', pairKeys, trioKeys);
  recordFieldCoexistence(st, 'player', pairKeys, trioKeys);

  assert.equal(pairKeys.has(2 * 1000 + 2), false, 'Self-pair [2,2] must never be recorded');
  assert.deepEqual(
    Array.from(pairKeys)
      .sort((a, b) => a - b)
      .map((k) => [Math.floor(k / 1000), k % 1000]),
    [
      [2, 4],
      [2, 7],
      [4, 7],
    ]
  );
  assert.deepEqual(Array.from(trioKeys), ['2-4-7']);

  // Aggregator also deduplicates duplicate or reversed tuples within the same match per side
  const agg = new BalanceAggregator();
  const batch: SingleMatchTelemetry[] = [];
  for (let i = 0; i < 12; i++) {
    batch.push(
      makeSyntheticMatch(i, {
        p1DeckCardIds: [2, 4, 7],
        p1Cards: [makeEmptyTelemetryCard(2), makeEmptyTelemetryCard(4), makeEmptyTelemetryCard(7)],
        p1FieldCoexistingPairs: [
          [2, 4],
          [4, 2],
          [2, 4],
          [2, 2],
          [2, 7],
          [4, 7],
        ],
        p1FieldCoexistingTrios: [
          [2, 4, 7],
          [7, 2, 4],
        ],
      })
    );
  }
  agg.addBatch(batch);
  const rep = agg.finalizeReport({
    config: makeControlledConfigStub(12),
    jobs: [],
    cancelled: false,
    durationMs: 5,
  });

  const pair24 = rep.synergies.topPairs.find((p) => p.cardA === 2 && p.cardB === 4);
  assert.ok(pair24, 'Expected [2,4] pair in report');
  assert.equal(pair24.coFieldMatches, 12, 'Must count at most once per match per side');
  assert.equal(
    rep.synergies.topTrios.find((t) => t.cardIds.join('-') === '2-4-7')?.matches,
    12,
    'Trio must count at most once per match per side'
  );
});

test('14. AI opportunity metric separates unchosen alternatives, keeps aiSkippedOpportunities null, and avoids false possible_ai_bias', () => {
  // Turn 4 action phase, max 1 normal summon, 3 legal vanilla/normal monsters in hand (#2, #3, #4)
  const sc = cloneScenario(PRESET_SCENARIOS[0]);
  sc.turnNumber = 4;
  sc.activePlayer = 'player';
  sc.phase = 'action';
  sc.player.hand = [2, 3, 4];
  sc.player.monsters = [null, null, null, null];
  sc.player.spells = [null, null, null, null];
  sc.player.deck = [7, 7, 10, 10, 8, 8];
  sc.ai.hand = [];
  sc.ai.monsters = [null, null, null, null];
  sc.ai.spells = [null, null, null, null];
  sc.ai.deck = [28, 29, 30, 31, 32, 33];

  const telemetry = runSingleMatch({
    jobIndex: 0,
    pairIndex: 0,
    arm: 'baseline',
    seed: 5150,
    deckSeedP1: 5150,
    deckSeedP2: 5151,
    matchupKey: 'opp_test',
    p1Source: starterToDeckSource(STARTER_DECKS[0].id),
    p2Source: starterToDeckSource(STARTER_DECKS[1].id),
    scenario: sc,
    limits: { maxTurns: 4, maxActions: 50 },
  });

  const handRows = [2, 3, 4].map((id) => telemetry.p1Cards.find((c) => c.cardId === id)!);
  for (const row of handRows) {
    assert.ok(row, 'Expected telemetry row for monster in hand');
    assert.equal(row.aiSkippedOpportunities, null, 'aiSkippedOpportunities must stay null');
    assert.equal(row.passedWhileLegal, 0, 'Once 1 normal summon is spent, other monsters are no longer legal on exit');
  }
  const playedSum = handRows.reduce((s, r) => s + r.played, 0);
  const altSum = handRows.reduce((s, r) => s + r.alternativeNotChosen, 0);
  assert.equal(playedSum, 1, 'AI spends its single normal summon on 1 of the 3 monsters');
  assert.equal(altSum, 2, 'The other 2 monsters must be classified as alternativeNotChosen');

  // Verify BalanceAggregator never flags possible_ai_bias purely from high alternativeNotChosen / passedWhileLegal
  const agg = new BalanceAggregator();
  const batch: SingleMatchTelemetry[] = [];
  for (let i = 0; i < 25; i++) {
    batch.push(
      makeSyntheticMatch(i, {
        p1DeckCardIds: [2, 3, 4],
        p1Cards: [
          makeEmptyTelemetryCard(2, {
            played: 1,
            legalOpportunities: 1,
            alternativeNotChosen: 0,
            passedWhileLegal: 0,
          }),
          makeEmptyTelemetryCard(3, {
            played: 0,
            legalOpportunities: 4,
            alternativeNotChosen: 4,
            passedWhileLegal: 0,
            unusedAtEnd: 1,
          }),
          makeEmptyTelemetryCard(4, {
            played: 0,
            legalOpportunities: 4,
            alternativeNotChosen: 2,
            passedWhileLegal: 2,
            unusedAtEnd: 1,
          }),
        ],
      })
    );
  }
  agg.addBatch(batch);
  const rep = agg.finalizeReport({
    config: makeControlledConfigStub(25),
    jobs: [],
    cancelled: false,
    durationMs: 5,
  });

  assert.equal(rep.aiBiasSummary.skipMetricStatus, 'unavailable');
  assert.deepEqual(rep.aiBiasSummary.highestSkipRateCards, []);
  const row3 = rep.cards.find((c) => c.id === 3)!;
  const row4 = rep.cards.find((c) => c.id === 4)!;
  assert.equal(row3.aiSkippedOpportunities, null);
  assert.equal(row3.alternativeNotChosen, 100);
  assert.equal(row3.passedWhileLegal, 0);
  assert.equal(row4.alternativeNotChosen, 50);
  assert.equal(row4.passedWhileLegal, 50);
  if (row3.aiCoverage !== 'generic') {
    assert.equal(row3.diagnostics.includes('possible_ai_bias'), false);
  }
  if (row4.aiCoverage !== 'generic') {
    assert.equal(row4.diagnostics.includes('possible_ai_bias'), false);
  }
});

test('15. Experimental baseAtk override alters engine rule eligibility (#131, #89, #25)', () => {
  // A) #131 Batedor dos Despertos: scry top 1 when controlling another allied Orun with baseAtk >= 5
  const lightOrun = CARDS.find(
    (c) => c.category === 'monster' && c.archetype === 'orun' && c.id !== 131 && (c.baseAtk ?? 0) === 4
  ) ?? CARDS.find(
    (c) => c.category === 'monster' && c.archetype === 'orun' && c.id !== 131 && (c.baseAtk ?? 0) <= 4
  )!;
  const heavyOrun = CARDS.find(
    (c) => c.category === 'monster' && c.archetype === 'orun' && c.id !== 131 && !c.isHero && (c.baseAtk ?? 0) >= 5
  )!;
  assert.ok(lightOrun && heavyOrun);

  const sc131Light = cloneScenario(PRESET_SCENARIOS[0]);
  sc131Light.turnNumber = 4;
  sc131Light.activePlayer = 'player';
  sc131Light.phase = 'action';
  sc131Light.player.hand = [131];
  sc131Light.player.monsters = [
    { cardId: lightOrun.id, isReady: true, attachedEquipmentCardIds: [] },
    null,
    null,
    null,
  ];
  sc131Light.player.deck = [28, 29];
  sc131Light.ai.hand = [];

  const s131Base = buildScenarioState(sc131Light, 601);
  const s131Buff = buildScenarioState(sc131Light, 601, { baseAtk: { [lightOrun.id]: 5 } });
  const r131Base = dispatchAction(s131Base, {
    type: 'NORMAL_SUMMON',
    player: 'player',
    handInstanceId: s131Base.players.player.hand[0].instanceId,
    col: 1,
  }).state;
  const r131Buff = dispatchAction(s131Buff, {
    type: 'NORMAL_SUMMON',
    player: 'player',
    handInstanceId: s131Buff.players.player.hand[0].instanceId,
    col: 1,
  }).state;
  assert.equal(r131Base.pending, null, 'Without override, light Orun must NOT trigger #131 scry');
  assert.equal(r131Buff.pending?.kind, 'choice');
  assert.equal(
    r131Buff.pending?.kind === 'choice' ? r131Buff.pending.effectKey : null,
    'scry_top_one',
    'With baseAtk overridden to 5, light Orun MUST trigger #131 scry'
  );

  // Inverse: nerfing a heavy Orun below 5 suppresses #131 scry
  const sc131Heavy = cloneScenario(sc131Light);
  sc131Heavy.player.monsters[0] = { cardId: heavyOrun.id, isReady: true, attachedEquipmentCardIds: [] };
  const s131HBase = buildScenarioState(sc131Heavy, 602);
  const s131HNerf = buildScenarioState(sc131Heavy, 602, { baseAtk: { [heavyOrun.id]: 4 } });
  const r131HBase = dispatchAction(s131HBase, {
    type: 'NORMAL_SUMMON',
    player: 'player',
    handInstanceId: s131HBase.players.player.hand[0].instanceId,
    col: 1,
  }).state;
  const r131HNerf = dispatchAction(s131HNerf, {
    type: 'NORMAL_SUMMON',
    player: 'player',
    handInstanceId: s131HNerf.players.player.hand[0].instanceId,
    col: 1,
  }).state;
  assert.equal(
    r131HBase.pending?.kind === 'choice' ? r131HBase.pending.effectKey : null,
    'scry_top_one'
  );
  assert.equal(r131HNerf.pending, null, 'Nerfing heavy Orun to 4 must suppress #131 scry');

  // B) #89 Assobio de Reunião: requires Companhia monster in hand with baseAtk <= 3
  const heavyComp = CARDS.find(
    (c) => c.category === 'monster' && c.archetype === 'companhia' && (c.baseAtk ?? 0) >= 4
  )!;
  assert.ok(heavyComp);
  const sc89 = cloneScenario(PRESET_SCENARIOS[0]);
  sc89.turnNumber = 4;
  sc89.activePlayer = 'player';
  sc89.phase = 'action';
  sc89.player.hand = [89, heavyComp.id];
  sc89.player.monsters = [null, null, null, null];
  const s89Base = buildScenarioState(sc89, 603);
  s89Base.players.player.companhiaLeftColsThisTurn = [0];
  const s89Ov = buildScenarioState(sc89, 603, { baseAtk: { [heavyComp.id]: 3 } });
  s89Ov.players.player.companhiaLeftColsThisTurn = [0];
  assert.equal(canSpellBeActivated(s89Base, 'player', 89).valid, false);
  assert.equal(canSpellBeActivated(s89Ov, 'player', 89).valid, true);

  // C) #25 Titã de Obsidiana: opponent may special summon monster with baseAtk <= 4 from hand
  const bigMonster = CARDS.find(
    (c) => c.category === 'monster' && !c.isHero && (c.baseAtk ?? 0) >= 5
  )!;
  const spellDraw = CARDS.find((c) => c.category === 'spell')!;
  assert.ok(bigMonster && spellDraw);
  const sc25 = cloneScenario(PRESET_SCENARIOS[0]);
  sc25.turnNumber = 4;
  sc25.activePlayer = 'player';
  sc25.phase = 'action';
  sc25.player.hand = [25];
  sc25.player.monsters = [null, null, null, null];
  sc25.ai.hand = [bigMonster.id];
  sc25.ai.monsters = [null, null, null, null];
  sc25.ai.deck = [spellDraw.id, spellDraw.id];

  const s25Base = buildScenarioState(sc25, 604);
  const s25Ov = buildScenarioState(sc25, 604, { baseAtk: { [bigMonster.id]: 4 } });
  const r25Base = dispatchAction(s25Base, {
    type: 'NORMAL_SUMMON',
    player: 'player',
    handInstanceId: s25Base.players.player.hand[0].instanceId,
    col: 0,
  }).state;
  const r25Ov = dispatchAction(s25Ov, {
    type: 'NORMAL_SUMMON',
    player: 'player',
    handInstanceId: s25Ov.players.player.hand[0].instanceId,
    col: 0,
  }).state;
  assert.equal(
    r25Base.pending?.kind === 'choice' ? r25Base.pending.effectKey : null,
    null,
    'Without override, opponent monster with baseAtk >= 5 must NOT be eligible for #25 free summon'
  );
  assert.equal(r25Ov.pending?.kind, 'choice');
  assert.equal(
    r25Ov.pending?.kind === 'choice' ? r25Ov.pending.effectKey : null,
    'tita_opponent_summon_card'
  );
  if (r25Ov.pending?.kind === 'choice') {
    assert.ok(r25Ov.pending.options[0].label.includes('(ATK 4)'));
  }
});

test('16. Experimental baseAtk override alters AI decisions (#112 cleanse target and scry_top_one)', () => {
  // A) #112 Pó das Escamas cleanses debuffed ally with highest effective baseAtk
  const weaker = CARDS.find((c) => c.category === 'monster' && !c.isHero && (c.baseAtk ?? 0) === 3)!;
  const stronger = CARDS.find(
    (c) => c.category === 'monster' && !c.isHero && c.id !== weaker.id && (c.baseAtk ?? 0) === 5
  )!;
  assert.ok(weaker && stronger);

  const sc112 = cloneScenario(PRESET_SCENARIOS[0]);
  sc112.turnNumber = 4;
  sc112.activePlayer = 'ai';
  sc112.phase = 'action';
  sc112.ai.hand = [112];
  sc112.ai.monsters = [
    { cardId: weaker.id, isReady: true, attachedEquipmentCardIds: [] },
    { cardId: stronger.id, isReady: true, attachedEquipmentCardIds: [] },
    null,
    null,
  ];
  sc112.player.hand = [];

  const testDebuff = (id: string) => ({
    id,
    sourceInstanceId: `src_${id}`,
    sourceCardId: 21,
    sourceOwnerId: 'player' as const,
    value: -2,
    scope: 'normal' as const,
    duration: 'permanent' as const,
    label: 'Teste -2',
  });
  const s112Base = buildScenarioState(sc112, 701);
  s112Base.players.ai.monsters[0]!.atkModifiers = [testDebuff('b0')];
  s112Base.players.ai.monsters[1]!.atkModifiers = [testDebuff('b1')];

  const s112Ov = buildScenarioState(sc112, 701, { baseAtk: { [weaker.id]: 10 } });
  s112Ov.players.ai.monsters[0]!.atkModifiers = [testDebuff('o0')];
  s112Ov.players.ai.monsters[1]!.atkModifiers = [testDebuff('o1')];

  const actBase = decideAiAction(s112Base, 'ai');
  const actOv = decideAiAction(s112Ov, 'ai');
  assert.equal(actBase?.type, 'ACTIVATE_SPELL');
  assert.equal(actOv?.type, 'ACTIVATE_SPELL');
  if (actBase?.type === 'ACTIVATE_SPELL' && actOv?.type === 'ACTIVATE_SPELL') {
    assert.equal(actBase.target?.col, 1, 'Without override, AI cleanses naturally stronger ally (col 1)');
    assert.equal(actOv.target?.col, 0, 'With override boosting col 0 to 10 ATK, AI switches to col 0');
  }

  // B) scry_top_one keeps monster iff effective baseAtk >= 4
  const scScry = cloneScenario(PRESET_SCENARIOS[0]);
  const sScryBase = buildScenarioState(scScry, 702);
  const sScryOv = buildScenarioState(scScry, 702, { baseAtk: { [weaker.id]: 5 } });
  const scryPrompt = {
    kind: 'choice' as const,
    promptId: 'ch_test_scry',
    player: 'ai' as const,
    sourceCardId: 131,
    title: 'Teste Scry',
    subtitle: 'Manter no topo ou enviar ao fundo',
    optional: false,
    effectKey: 'scry_top_one' as const,
    context: { cardId: weaker.id },
    options: [
      { id: 'keep', label: 'Manter no topo', cardId: weaker.id },
      { id: 'bottom', label: 'Enviar ao fundo', cardId: weaker.id },
    ],
  };
  sScryBase.pending = scryPrompt;
  sScryOv.pending = scryPrompt;

  const decBase = decideAiAction(sScryBase, 'ai');
  const decOv = decideAiAction(sScryOv, 'ai');
  assert.equal(decBase?.type === 'RESOLVE_CHOICE' ? decBase.optionId : null, 'bottom');
  assert.equal(decOv?.type === 'RESOLVE_CHOICE' ? decOv.optionId : null, 'keep');

  // C) Non-monster fallback in deck_peek_pick stays 3 (not 0) without override
  const spellCard = CARDS.find((c) => c.category === 'spell')!;
  const atk2Monster = CARDS.find(
    (c) =>
      c.category === 'monster' &&
      !c.isHero &&
      (c.baseAtk ?? 99) <= 2 &&
      c.transformTargetCardId === undefined &&
      c.archetype !== 'seiva'
  )!;
  assert.ok(spellCard && atk2Monster);
  const sPeek = buildScenarioState(scScry, 703);
  sPeek.pending = {
    kind: 'choice',
    promptId: 'ch_test_peek',
    player: 'ai',
    sourceCardId: 1,
    title: 'Teste Peek',
    subtitle: 'Escolha',
    optional: false,
    effectKey: 'deck_peek_pick',
    options: [
      { id: 'opt_mon', label: atk2Monster.name, cardId: atk2Monster.id },
      { id: 'opt_spell', label: spellCard.name, cardId: spellCard.id },
    ],
  };
  const decPeek = decideAiAction(sPeek, 'ai');
  assert.equal(
    decPeek?.type === 'RESOLVE_CHOICE' ? decPeek.optionId : null,
    'opt_spell',
    'Non-monster keeps fallback score 3 > monster ATK 2'
  );
});

test('17. Baseline matches remain identical without overrides and official 150-card catalog is unmutated', () => {
  const before = snapshotOfficialCatalog();
  const baseCfg = makeControlledConfigStub(4);
  const repBefore = runSimulationSync(baseCfg).report;

  // Run an aggressive override batch in between
  runSimulationSync({
    ...baseCfg,
    useOverrides: true,
    compareAB: true,
    overrides: {
      baseAtk: { 2: 12, 3: 11, 28: 1, 131: 9 },
      params: { c07_atk_bonus: 5, c20_pv_damage: 6 },
    },
  });

  const repAfter = runSimulationSync(baseCfg).report;
  assert.equal(snapshotOfficialCatalog(), before, 'Official CARDS catalog must remain completely unmutated');
  assert.deepEqual(repAfter.overall, repBefore.overall);
  assert.deepEqual(
    repAfter.cards.map((c) => [c.id, c.played, c.alternativeNotChosen, c.passedWhileLegal, c.aiSkippedOpportunities]),
    repBefore.cards.map((c) => [c.id, c.played, c.alternativeNotChosen, c.passedWhileLegal, c.aiSkippedOpportunities])
  );
});

