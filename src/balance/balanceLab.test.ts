import test from 'node:test';
import assert from 'node:assert/strict';
import { CARDS, getCard, STARTER_DECKS } from '../data/cards';
import { validateDeck } from '../engine/economy';
import { createMatch, dispatchAction, getCurrentAtk } from '../engine/engine';
import { BalanceAggregator, serializeBalanceReport } from './aggregator';
import {
  diffOverrides,
  EXPERIMENTAL_PARAM_REGISTRY,
  ExperimentOverrides,
  isCardExperimentallyEditable,
  sanitizeOverrides,
} from './experimentRegistry';
import { applyDeckAblation, runSingleMatch } from './matchRunner';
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
import { AuditConfig, ControlledConfig, ScenarioRunConfig } from './types';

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
  assert.equal(getCurrentAtk(expState.players.player.monsters[0]!, expState), baseCard2Atk + 3 + 5);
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
  assert.equal(bNorm.players.player.monsters[0]!.persistentModifier?.value, -1);
  assert.equal(bExp.players.player.monsters[0]!.persistentModifier, null);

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
  assert.equal(parsed.experimentalModifications.officialCatalogPreserved, true);
});
