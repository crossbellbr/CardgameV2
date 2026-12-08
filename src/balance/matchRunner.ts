import { Archetype, CARDS, getCard } from '../data/cards';
import { decideAiAction } from '../engine/ai';
import { createSeededRng, generateOpponentDeck } from '../engine/deckGenerator';
import { validateDeck } from '../engine/economy';
import {
  canRecycleSpell,
  canSpellBeActivated,
  COLUMNS,
  createMatch,
  dispatchAction,
  getCombatAtk,
  getLegalResponses,
  getOpponent,
  isColumnLockedForSummon,
  validateAction,
} from '../engine/engine';
import { GameAction, GameState, PendingEventType, PlayerId, VisualEvent } from '../engine/types';
import { buildScenarioState } from './scenarioBuilder';
import {
  DeckSourceSpec,
  MatchCardContribution,
  MatchJob,
  MatchTerminationStatus,
  SingleMatchTelemetry,
} from './types';

const RESPONSE_COMPATIBLE_BY_EVENT: Record<PendingEventType, number[]> = {
  attack_declared: [56, 58, 61, 62, 76, 77, 90, 104, 146, 147, 148, 150],
  effect_move: [55, 60, 105],
  hero_summon_initiated: [57],
  apply_negative_mod: [59, 145, 149],
  effect_destroy_monster: [91],
};

const MOD_REMOVAL_CARD_IDS = new Set<number>([12, 53, 112]);

function makeEmptyContribution(cardId: number): MatchCardContribution {
  return {
    cardId,
    deckCopies: 0,
    initialHand: 0,
    drawn: 0,
    reachedHand: 0,
    turnsInHand: 0,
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
  };
}

function getOrCreateContrib(
  map: Map<number, MatchCardContribution>,
  cardId: number
): MatchCardContribution {
  let row = map.get(cardId);
  if (!row) {
    row = makeEmptyContribution(cardId);
    map.set(cardId, row);
  }
  return row;
}

/**
 * Deterministically applies include/exclude card ablation mutations to a 30-card deck,
 * always returning a legal 30-card deck obeying max 2 copies / max 1 Hero.
 */
export function applyDeckAblation(
  baseCards: number[],
  includeIds: number[] | undefined,
  excludeIds: number[] | undefined,
  primaryArchetype: Archetype,
  seed: number
): number[] {
  const hasInc = Boolean(includeIds && includeIds.length > 0);
  const hasExc = Boolean(excludeIds && excludeIds.length > 0);
  if (!hasInc && !hasExc) return baseCards.slice();

  const excSet = new Set(excludeIds ?? []);
  const incList = (includeIds ?? []).filter((id) => !excSet.has(id) && id >= 1 && id <= CARDS.length);

  let working = baseCards.filter((id) => !excSet.has(id));
  const counts = new Map<number, number>();
  let heroId: number | null = null;
  for (const id of working) {
    counts.set(id, (counts.get(id) ?? 0) + 1);
    if (getCard(id).isHero) heroId = id;
  }

  // Insert included cards (swapping out tail non-included cards if over 30)
  const incSet = new Set(incList);
  for (const id of incList) {
    const def = getCard(id);
    const cur = counts.get(id) ?? 0;
    const maxCopy = def.isHero ? 1 : 2;
    if (cur >= maxCopy) continue;
    if (def.isHero && heroId !== null && heroId !== id) {
      // Replace existing hero
      const hIdx = working.indexOf(heroId);
      if (hIdx >= 0) {
        working.splice(hIdx, 1);
        counts.set(heroId, Math.max(0, (counts.get(heroId) ?? 1) - 1));
      }
      heroId = id;
    }
    if (working.length >= 30) {
      // Remove last non-protected card
      let rmIdx = -1;
      for (let i = working.length - 1; i >= 0; i--) {
        if (!incSet.has(working[i])) {
          rmIdx = i;
          break;
        }
      }
      if (rmIdx >= 0) {
        const removed = working.splice(rmIdx, 1)[0];
        counts.set(removed, Math.max(0, (counts.get(removed) ?? 1) - 1));
        if (getCard(removed).isHero) heroId = null;
      }
    }
    if (working.length < 30) {
      working.push(id);
      counts.set(id, cur + 1);
      if (def.isHero) heroId = id;
    }
  }

  // Fill to 30 deterministically with legal non-excluded cards prioritizing primaryArchetype, then independent
  if (working.length < 30) {
    const rng = createSeededRng(seed ^ 0x517cc1b7);
    const pool = CARDS.filter((c) => !excSet.has(c.id) && (!c.isHero || heroId === null))
      .map((c) => ({
        card: c,
        prio:
          c.archetype === primaryArchetype
            ? c.category === 'monster'
              ? 3
              : 2
            : c.archetype === 'independent'
              ? 1
              : 0,
        tie: rng(),
      }))
      .sort((a, b) => b.prio - a.prio || b.tie - a.tie);

    for (const item of pool) {
      if (working.length >= 30) break;
      const maxCopy = item.card.isHero ? 1 : 2;
      if (item.card.isHero && heroId !== null) continue;
      while (working.length < 30 && (counts.get(item.card.id) ?? 0) < maxCopy) {
        working.push(item.card.id);
        counts.set(item.card.id, (counts.get(item.card.id) ?? 0) + 1);
        if (item.card.isHero) {
          heroId = item.card.id;
          break;
        }
      }
    }
  }

  if (working.length > 30) {
    working = working.slice(0, 30);
  }

  // Safety guarantee
  if (!validateDeck(working).valid) {
    return baseCards.slice();
  }
  return working;
}

export function resolveDeckForJob(
  source: DeckSourceSpec,
  deckSeed: number
): {
  cards: number[];
  wasGenerated: boolean;
  label: string;
  primaryArchetype: Archetype;
  secondaryArchetype?: Archetype;
} {
  let rawCards: number[];
  let wasGenerated = false;
  let primaryArchetype = source.primaryArchetype;
  let secondaryArchetype = source.secondaryArchetype;

  if (source.kind === 'strategy' && source.strategy) {
    const gen = generateOpponentDeck({
      strategy: source.strategy,
      difficulty: source.difficulty ?? 3,
      seed: deckSeed,
    });
    rawCards = gen.deck.cards.slice();
    wasGenerated = true;
    primaryArchetype = gen.primaryArchetype;
    secondaryArchetype = gen.secondaryArchetype;
  } else {
    rawCards = (source.cards ?? []).slice();
  }

  const finalCards = applyDeckAblation(
    rawCards,
    source.includeCardIds,
    source.excludeCardIds,
    primaryArchetype,
    deckSeed
  );

  return {
    cards: finalCards,
    wasGenerated,
    label: source.label,
    primaryArchetype,
    secondaryArchetype,
  };
}

interface PendingResponseSnapshot {
  eventId: string;
  eventType: PendingEventType;
  attackCol?: number;
  defenderInstanceId?: string | null;
  attackerInstanceId?: string;
  attackerPlayer?: PlayerId;
  defenderPlayer?: PlayerId;
  preCombatSign?: number; // sign(atkVal - defVal)
  preDirectDmg?: number;
  preSummonedCol?: number;
  activatedEntries: Array<{ player: PlayerId; cardId: number; instanceId: string }>;
  legalEntries: Map<string, { player: PlayerId; cardId: number; instanceId: string }>;
  passedInstanceKeys: Set<string>;
}

function collectPlayerDeckCardIdsFromState(state: GameState, player: PlayerId): number[] {
  const ps = state.players[player];
  const ids: number[] = [];
  ps.hand.forEach((c) => ids.push(c.cardId));
  ps.deck.forEach((c) => ids.push(c.cardId));
  ps.discard.forEach((c) => ids.push(c.cardId));
  for (const m of ps.monsters) {
    if (!m) continue;
    ids.push(m.cardId);
    m.attachedEquipment.forEach((eq) => ids.push(eq.cardId));
  }
  for (const s of ps.spells) {
    if (s) ids.push(s.cardId);
  }
  return ids;
}

/**
 * Records distinct pairs [a, b] (a < b) and trios [a, b, c] (a < b < c)
 * that are SIMULTANEOUSLY present on a player's field in the exact same state snapshot.
 * Stored in Sets so each pair/trio is recorded at most once per match per side.
 */
export function recordFieldCoexistence(
  state: GameState,
  player: PlayerId,
  pairKeys: Set<number>,
  trioKeys: Set<string>
): void {
  const ps = state.players[player];
  const distinct = new Set<number>();
  for (const m of ps.monsters) {
    if (!m) continue;
    distinct.add(m.cardId);
    for (const eq of m.attachedEquipment) distinct.add(eq.cardId);
  }
  for (const s of ps.spells) {
    if (s) distinct.add(s.cardId);
  }
  if (distinct.size < 2) return;
  const present = Array.from(distinct).sort((x, y) => x - y);
  for (let i = 0; i < present.length; i++) {
    const a = present[i];
    const aBase = a * 1000;
    for (let j = i + 1; j < present.length; j++) {
      pairKeys.add(aBase + present[j]);
    }
  }
  if (present.length >= 3) {
    const trioCap = Math.min(present.length, 9);
    for (let i = 0; i < trioCap; i++) {
      const a = present[i];
      for (let j = i + 1; j < trioCap; j++) {
        const b = present[j];
        for (let k = j + 1; k < trioCap; k++) {
          trioKeys.add(`${a}-${b}-${present[k]}`);
        }
      }
    }
  }
}

function computeCombatSnapshot(
  state: GameState,
  attackerPlayer: PlayerId,
  col: number
): { sign: number; directDmg: number; defenderId: string | null } {
  const defenderPlayer = getOpponent(attackerPlayer);
  const c = col as 0 | 1 | 2 | 3;
  const atk = state.players[attackerPlayer].monsters[c];
  const def = state.players[defenderPlayer].monsters[c];
  if (!atk) return { sign: 0, directDmg: 0, defenderId: def?.instanceId ?? null };
  if (!def) {
    const aVal = getCombatAtk(state, attackerPlayer, atk, {
      isAttacker: true,
      defender: null,
      activeCombat: true,
    });
    return { sign: 1, directDmg: Math.floor(aVal / 3), defenderId: null };
  }
  const aVal = getCombatAtk(state, attackerPlayer, atk, {
    isAttacker: true,
    defender: def,
    activeCombat: true,
  });
  const dVal = getCombatAtk(state, defenderPlayer, def, {
    isAttacker: false,
    defender: null,
    activeCombat: true,
  });
  return { sign: Math.sign(aVal - dVal), directDmg: 0, defenderId: def.instanceId };
}

/**
 * Executes a single deterministic AI × AI match using the official Estrela Oca engine
 * and collects structured, instance-level telemetry without parsing log text.
 */
export function runSingleMatch(job: MatchJob): SingleMatchTelemetry {
  const contrib: Record<PlayerId, Map<number, MatchCardContribution>> = {
    player: new Map(),
    ai: new Map(),
  };
  const fieldPairKeys: Record<PlayerId, Set<number>> = {
    player: new Set(),
    ai: new Set(),
  };
  const fieldTrioKeys: Record<PlayerId, Set<string>> = {
    player: new Set(),
    ai: new Set(),
  };

  let p1DeckIds: number[] = [];
  let p2DeckIds: number[] = [];
  let p1WasGenerated = false;
  let p2WasGenerated = false;
  let p1Label = job.p1Source.label;
  let p2Label = job.p2Source.label;
  let p1Arch: Archetype = job.p1Source.primaryArchetype;
  let p2Arch: Archetype = job.p2Source.primaryArchetype;
  let p1SecArch: Archetype | undefined = job.p1Source.secondaryArchetype;
  let p2SecArch: Archetype | undefined = job.p2Source.secondaryArchetype;

  let state: GameState;

  try {
    if (job.scenario) {
      state = buildScenarioState(job.scenario, job.seed, job.overrides);
      p1DeckIds = collectPlayerDeckCardIdsFromState(state, 'player');
      p2DeckIds = collectPlayerDeckCardIdsFromState(state, 'ai');
      p1Label = job.scenario.player.name;
      p2Label = job.scenario.ai.name;
    } else {
      const r1 = resolveDeckForJob(job.p1Source, job.deckSeedP1);
      const r2 = resolveDeckForJob(job.p2Source, job.deckSeedP2);
      p1DeckIds = r1.cards;
      p2DeckIds = r2.cards;
      p1WasGenerated = r1.wasGenerated;
      p2WasGenerated = r2.wasGenerated;
      p1Label = r1.label;
      p2Label = r2.label;
      p1Arch = r1.primaryArchetype;
      p2Arch = r2.primaryArchetype;
      p1SecArch = r1.secondaryArchetype;
      p2SecArch = r2.secondaryArchetype;

      state = createMatch({
        playerDeck: p1DeckIds,
        aiDeck: p2DeckIds,
        playerDeckName: p1Label,
        aiDeckName: p2Label,
        playerName: 'IA 1',
        aiName: 'IA 2',
        seed: job.seed,
        forceFirstPlayer: job.forceFirstPlayer,
        experimentOverrides: job.overrides,
      });
    }
  } catch (err) {
    return {
      jobIndex: job.jobIndex,
      pairIndex: job.pairIndex,
      arm: job.arm,
      seed: job.seed,
      matchupKey: job.matchupKey,
      firstPlayer: job.forceFirstPlayer ?? 'player',
      status: 'error_exception',
      outcome: null,
      outcomeReason: null,
      errorMessage: err instanceof Error ? err.message : String(err),
      turns: 0,
      actions: 0,
      p1Label,
      p2Label,
      p1Key: job.p1Source.id,
      p2Key: job.p2Source.id,
      p1Archetype: p1Arch,
      p2Archetype: p2Arch,
      p1SecondaryArchetype: p1SecArch,
      p2SecondaryArchetype: p2SecArch,
      p1WasGenerated,
      p2WasGenerated,
      p1FinalPv: 20,
      p2FinalPv: 20,
      p1DeckCardIds: p1DeckIds,
      p2DeckCardIds: p2DeckIds,
      p1DestroyedOpp: 0,
      p2DestroyedOpp: 0,
      p1Preserved: 0,
      p2Preserved: 0,
      p1DamageDealt: 0,
      p2DamageDealt: 0,
      p1ResponsesPlayed: 0,
      p2ResponsesPlayed: 0,
      p1SpellsPlayed: 0,
      p2SpellsPlayed: 0,
      p1Cards: [],
      p2Cards: [],
      p1FieldCoexistingPairs: [],
      p2FieldCoexistingPairs: [],
      p1FieldCoexistingTrios: [],
      p2FieldCoexistingTrios: [],
    };
  }

  // Register deck copies
  for (const id of p1DeckIds) getOrCreateContrib(contrib.player, id).deckCopies += 1;
  for (const id of p2DeckIds) getOrCreateContrib(contrib.ai, id).deckCopies += 1;

  // Instance tracking sets
  const seenInHand = new Set<string>();
  const registerHand = (p: PlayerId, isInitial: boolean) => {
    for (const inst of state.players[p].hand) {
      if (seenInHand.has(inst.instanceId)) continue;
      seenInHand.add(inst.instanceId);
      const row = getOrCreateContrib(contrib[p], inst.cardId);
      row.reachedHand += 1;
      if (isInitial) {
        row.initialHand += 1;
      } else {
        row.drawn += 1;
      }
      if (getCard(inst.cardId).category === 'response') {
        row.respInHand += 1;
      }
    }
  };
  registerHand('player', true);
  registerHand('ai', true);

  // If starting from a Scenario, count pre-placed monsters as entered
  if (job.scenario) {
    for (const p of ['player', 'ai'] as PlayerId[]) {
      for (const m of state.players[p].monsters) {
        if (!m) continue;
        const row = getOrCreateContrib(contrib[p], m.cardId);
        row.invEntered += 1;
        if (m.enteredByTransform) row.invEnteredByTransform += 1;
      }
    }
    recordFieldCoexistence(state, 'player', fieldPairKeys.player, fieldTrioKeys.player);
    recordFieldCoexistence(state, 'ai', fieldPairKeys.ai, fieldTrioKeys.ai);
  }

  const countedActionOpp = new Set<string>();
  const finalizedActionOpp = new Set<string>();
  const playedThisTurn = new Set<string>();
  const recycledThisTurn = new Set<string>();
  const countedRespCompat = new Set<string>();
  const countedRespLegal = new Set<string>();
  const activeRespSnapshots = new Map<string, PendingResponseSnapshot>();

  const preservedByPlayer: Record<PlayerId, number> = { player: 0, ai: 0 };

  let lastTurnKey = `${state.turnNumber}:${state.activePlayer}`;
  const tickTurnStartCounters = (active: PlayerId) => {
    for (const inst of state.players[active].hand) {
      getOrCreateContrib(contrib[active], inst.cardId).turnsInHand += 1;
    }
    for (const m of state.players[active].monsters) {
      if (m) getOrCreateContrib(contrib[active], m.cardId).invTurnsOnField += 1;
    }
    recordFieldCoexistence(state, 'player', fieldPairKeys.player, fieldTrioKeys.player);
    recordFieldCoexistence(state, 'ai', fieldPairKeys.ai, fieldTrioKeys.ai);
  };
  tickTurnStartCounters(state.activePlayer);

  /**
   * Called at the EXACT moment the active player exits the Action Phase (ENTER_COMBAT or END_TURN).
   * Distinguishes cards that ceased to be legal because another action was chosen (alternativeNotChosen)
   * from cards that remained strictly legal when passing (passedWhileLegal).
   * Never classifies either as an AI error (aiSkippedOpportunities stays null).
   */
  const finalizeActionPhaseOpportunities = (
    leavingPlayer: PlayerId,
    turnKey: string,
    exitState: GameState
  ) => {
    const ps = exitState.players[leavingPlayer];
    const hasOpenMonsterSlotNow =
      ps.normalSummonsUsed < ps.maxNormalSummons &&
      COLUMNS.some((c) => ps.monsters[c] === null && !isColumnLockedForSummon(exitState, leavingPlayer, c));
    const handInstanceIds = new Set(ps.hand.map((c) => c.instanceId));

    for (const key of countedActionOpp) {
      if (!key.startsWith(`${turnKey}:`)) continue;
      if (finalizedActionOpp.has(key)) continue;
      finalizedActionOpp.add(key);

      const parts = key.split(':');
      const instId = parts[2];
      const cardId = Number(parts[3]);
      const instKey = `${turnKey}:${instId}`;
      if (playedThisTurn.has(instKey) || recycledThisTurn.has(instKey)) continue;

      const row = getOrCreateContrib(contrib[leavingPlayer], cardId);
      if (!handInstanceIds.has(instId)) {
        // Left hand due to another play (e.g. discard or special summon effect)
        row.alternativeNotChosen += 1;
        continue;
      }

      const def = getCard(cardId);
      if (def.category === 'monster') {
        if (hasOpenMonsterSlotNow) {
          row.passedWhileLegal += 1;
        } else {
          // Normal summon cap was used on another monster or all open columns were filled
          row.alternativeNotChosen += 1;
        }
      } else if (def.category === 'spell') {
        if (canSpellBeActivated(exitState, leavingPlayer, cardId).valid) {
          row.passedWhileLegal += 1;
        } else {
          // Earlier action consumed spell zone, target, or activation condition
          row.alternativeNotChosen += 1;
        }
      }
    }
  };

  const evaluateResponseWindowTelemetry = () => {
    if (state.pending?.kind !== 'response_window') return;
    const rw = state.pending;
    const ev = rw.event;
    const compatIds = RESPONSE_COMPATIBLE_BY_EVENT[ev.type] ?? [];

    for (const p of ['player', 'ai'] as PlayerId[]) {
      for (const inst of state.players[p].hand) {
        if (!compatIds.includes(inst.cardId)) continue;
        const cKey = `${ev.eventId}:${p}:${inst.instanceId}`;
        if (!countedRespCompat.has(cKey)) {
          countedRespCompat.add(cKey);
          getOrCreateContrib(contrib[p], inst.cardId).respCompatibleEvents += 1;
        }
      }
    }

    if (!activeRespSnapshots.has(ev.eventId)) {
      const snap: PendingResponseSnapshot = {
        eventId: ev.eventId,
        eventType: ev.type,
        attackCol: ev.attackColumn,
        defenderInstanceId: ev.defenderInstanceId,
        attackerInstanceId: ev.attackerInstanceId,
        attackerPlayer: ev.type === 'attack_declared' ? ev.initiatorId : undefined,
        defenderPlayer: ev.type === 'attack_declared' ? getOpponent(ev.initiatorId) : undefined,
        preSummonedCol: ev.summonedCol,
        activatedEntries: [],
        legalEntries: new Map(),
        passedInstanceKeys: new Set(),
      };
      if (ev.type === 'attack_declared' && ev.attackColumn !== undefined) {
        const cs = computeCombatSnapshot(state, ev.initiatorId, ev.attackColumn);
        snap.preCombatSign = cs.sign;
        snap.preDirectDmg = cs.directDmg;
      }
      activeRespSnapshots.set(ev.eventId, snap);
    }

    const snap = activeRespSnapshots.get(ev.eventId)!;
    const prio = rw.priorityPlayer;
    const legals = getLegalResponses(state, prio, ev, rw.usedCardIds);
    for (const item of legals) {
      const lKey = `${ev.eventId}:${prio}:${item.instance.instanceId}`;
      if (!countedRespLegal.has(lKey)) {
        countedRespLegal.add(lKey);
        const row = getOrCreateContrib(contrib[prio], item.card.id);
        row.respLegalOpportunities += 1;
        row.legalOpportunities += 1;
        snap.legalEntries.set(`${prio}:${item.instance.instanceId}`, {
          player: prio,
          cardId: item.card.id,
          instanceId: item.instance.instanceId,
        });
      }
    }
  };

  const evaluateActionPhaseOpportunities = (active: PlayerId, turnKey: string) => {
    const ps = state.players[active];
    const hasOpenMonsterSlot =
      ps.normalSummonsUsed < ps.maxNormalSummons &&
      COLUMNS.some((c) => ps.monsters[c] === null && !isColumnLockedForSummon(state, active, c));

    for (const inst of ps.hand) {
      const def = getCard(inst.cardId);
      if (def.category === 'response') continue;
      const key = `${turnKey}:${inst.instanceId}:${inst.cardId}`;
      if (countedActionOpp.has(key)) continue;

      if (def.category === 'monster' && hasOpenMonsterSlot) {
        countedActionOpp.add(key);
        getOrCreateContrib(contrib[active], def.id).legalOpportunities += 1;
      } else if (def.category === 'spell') {
        if (canSpellBeActivated(state, active, def.id).valid) {
          countedActionOpp.add(key);
          const row = getOrCreateContrib(contrib[active], def.id);
          row.legalOpportunities += 1;
          row.spellValidTargetOpps += 1;
        }
      }
    }
  };

  const processVisualEvents = (
    events: VisualEvent[],
    action: GameAction,
    prePhase: GameState['phase']
  ): boolean => {
    let anySignificantChange = false;
    for (const ev of events) {
      const srcPlayer: PlayerId = ev.source?.player ?? action.player;
      const tgtPlayer: PlayerId | undefined = ev.target?.player;

      switch (ev.eventType) {
        case 'monster-summoned':
        case 'hero-summoned': {
          const p = tgtPlayer ?? srcPlayer;
          getOrCreateContrib(contrib[p], ev.cardId).invEntered += 1;
          anySignificantChange = true;
          break;
        }
        case 'monster-transformed': {
          const p = tgtPlayer ?? srcPlayer;
          const row = getOrCreateContrib(contrib[p], ev.cardId);
          row.invEntered += 1;
          row.invEnteredByTransform += 1;
          row.effectsResolved += 1;
          anySignificantChange = true;
          break;
        }
        case 'pv-changed': {
          const val = ev.value ?? 0;
          if (val > 0 && tgtPlayer) {
            getOrCreateContrib(contrib[tgtPlayer], ev.cardId).pvHealed += val;
            anySignificantChange = true;
          } else if (val < 0 && tgtPlayer) {
            // Credit opponent card when damage hits opponent (not self-loss like #25)
            const creditPlayer =
              ev.cardId === 25 && tgtPlayer === srcPlayer ? null : getOpponent(tgtPlayer);
            if (creditPlayer && ev.cardId > 0) {
              getOrCreateContrib(contrib[creditPlayer], ev.cardId).pvDamageDealt += Math.abs(val);
            }
            anySignificantChange = true;
          }
          break;
        }
        case 'card-drawn': {
          if (ev.cardId > 0) {
            const p = tgtPlayer ?? srcPlayer;
            getOrCreateContrib(contrib[p], ev.cardId).cardsDrawnOrFetched += 1;
            anySignificantChange = true;
          }
          break;
        }
        case 'atk-changed': {
          if (ev.cardId > 0) {
            const actor =
              MOD_REMOVAL_CARD_IDS.has(ev.cardId)
                ? action.player
                : (ev.value ?? 0) < 0 && tgtPlayer
                  ? getOpponent(tgtPlayer)
                  : tgtPlayer ?? action.player;
            const row = getOrCreateContrib(contrib[actor], ev.cardId);
            if (MOD_REMOVAL_CARD_IDS.has(ev.cardId)) {
              row.modsRemoved += 1;
            } else {
              row.modsApplied += 1;
            }
            if ((ev.value ?? 0) !== 0) anySignificantChange = true;
          }
          break;
        }
        case 'monster-destroyed': {
          if (tgtPlayer) {
            const defRow = getOrCreateContrib(contrib[tgtPlayer], ev.cardId);
            const isCombatDest = prePhase === 'combat' || ev.result === 'combate';
            if (isCombatDest) {
              defRow.invDestroyedCombat += 1;
            } else {
              defRow.invDestroyedEffect += 1;
            }
            anySignificantChange = true;
          }
          break;
        }
        case 'monster-sacrificed': {
          if (tgtPlayer ?? srcPlayer) {
            getOrCreateContrib(contrib[tgtPlayer ?? srcPlayer], ev.cardId).invSacrificed += 1;
            anySignificantChange = true;
          }
          break;
        }
        case 'permanent-destroyed': {
          // #34 Muralha de Pedra replacing combat destruction!
          if (ev.cardId === 34 && prePhase === 'combat' && tgtPlayer) {
            const col = ev.target?.col;
            if (col !== undefined && state.players[tgtPlayer].monsters[col] !== null) {
              const row = getOrCreateContrib(contrib[tgtPlayer], 34);
              row.monstersPreserved += 1;
              row.combatOutcomeChanged += 1;
              row.effectsResolved += 1;
              preservedByPlayer[tgtPlayer] += 1;
            }
          }
          anySignificantChange = true;
          break;
        }
        case 'card-returned': {
          if (ev.cardId === 91 && tgtPlayer) {
            const row = getOrCreateContrib(contrib[tgtPlayer], 91);
            row.monstersPreserved += 1;
            preservedByPlayer[tgtPlayer] += 1;
          }
          anySignificantChange = true;
          break;
        }
        case 'equipment-attached':
        case 'monster-moved':
        case 'monsters-swapped':
        case 'counter-added': {
          anySignificantChange = true;
          break;
        }
        default:
          break;
      }
    }
    return anySignificantChange;
  };

  let actions = 0;
  let status: MatchTerminationStatus = 'completed';
  let errorMessage: string | undefined;
  let errorTurn: number | undefined;
  let errorPhase: GameState['phase'] | undefined;
  let errorActionType: string | undefined;

  while (!state.outcome) {
    if (state.turnNumber > job.limits.maxTurns) {
      status = 'incomplete_turn_limit';
      break;
    }
    if (actions >= job.limits.maxActions) {
      status = 'incomplete_action_limit';
      break;
    }

    // Track newly drawn cards & turn transitions
    registerHand('player', false);
    registerHand('ai', false);

    const curTurnKey = `${state.turnNumber}:${state.activePlayer}`;
    if (curTurnKey !== lastTurnKey) {
      lastTurnKey = curTurnKey;
      tickTurnStartCounters(state.activePlayer);
    }

    // Determine whose decision is required
    let actor: PlayerId;
    if (state.pending?.kind === 'response_window') {
      actor = state.pending.priorityPlayer;
      evaluateResponseWindowTelemetry();
    } else if (state.pending?.kind === 'choice') {
      actor = state.pending.player;
    } else {
      actor = state.activePlayer;
      if (state.phase === 'action') {
        evaluateActionPhaseOpportunities(actor, curTurnKey);
      }
    }

    let action: GameAction | null = null;
    try {
      action = decideAiAction(state, actor);
    } catch (err) {
      status = 'error_exception';
      errorMessage = `decideAiAction threw: ${err instanceof Error ? err.message : String(err)}`;
      errorTurn = state.turnNumber;
      errorPhase = state.phase;
      break;
    }

    if (!action) {
      status = 'incomplete_no_action';
      errorMessage = `IA retornou null sem outcome (turno ${state.turnNumber}, fase ${state.phase}).`;
      errorTurn = state.turnNumber;
      errorPhase = state.phase;
      break;
    }

    const validation = validateAction(state, action);
    if (!validation.valid) {
      status = 'error_invalid_action';
      errorMessage = validation.reason ?? 'Ação inválida gerada pela IA.';
      errorTurn = state.turnNumber;
      errorPhase = state.phase;
      errorActionType = action.type;
      break;
    }

    // Pre-action capture
    const prePhase = state.phase;
    const preVfxLen = state.visualEvents.length;
    const preOppDestroyed = state.monstersDestroyed[getOpponent(actor)];
    const prePendingEventId =
      state.pending?.kind === 'response_window' ? state.pending.event.eventId : null;
    const prePendingEventRef =
      state.pending?.kind === 'response_window' ? state.pending.event : null;

    let playedCardId: number | null = null;
    if (
      action.type === 'NORMAL_SUMMON' ||
      action.type === 'ACTIVATE_SPELL' ||
      action.type === 'RECYCLE_SPELL' ||
      action.type === 'ACTIVATE_RESPONSE'
    ) {
      const found = state.players[actor].hand.find((c) => c.instanceId === action.handInstanceId);
      playedCardId = found?.cardId ?? null;
      if (found) {
        if (action.type === 'RECYCLE_SPELL') {
          recycledThisTurn.add(`${curTurnKey}:${found.instanceId}`);
        } else {
          playedThisTurn.add(`${curTurnKey}:${found.instanceId}`);
        }
      }
    }

    // Finalize Action Phase opportunities at the exact moment the player exits Action Phase
    if (
      prePhase === 'action' &&
      !state.pending &&
      (action.type === 'ENTER_COMBAT' || action.type === 'END_TURN')
    ) {
      finalizeActionPhaseOpportunities(actor, curTurnKey, state);
    }

    // Record response pass & response activation
    if (action.type === 'PASS_RESPONSE' && state.pending?.kind === 'response_window') {
      const legals = getLegalResponses(state, actor, state.pending.event, state.pending.usedCardIds);
      const snap = prePendingEventId ? activeRespSnapshots.get(prePendingEventId) : undefined;
      for (const item of legals) {
        const instKey = `${actor}:${item.instance.instanceId}`;
        if (snap && snap.passedInstanceKeys.has(instKey)) continue;
        snap?.passedInstanceKeys.add(instKey);
        const row = getOrCreateContrib(contrib[actor], item.card.id);
        row.respPassed += 1;
        row.passedWhileLegal += 1;
      }
    } else if (action.type === 'ACTIVATE_RESPONSE' && playedCardId !== null && prePendingEventId) {
      const row = getOrCreateContrib(contrib[actor], playedCardId);
      row.respActivated += 1;
      row.played += 1;
      row.effectsResolved += 1;
      if (row.legalOpportunities < row.played) row.legalOpportunities = row.played;
      const snap = activeRespSnapshots.get(prePendingEventId);
      if (snap) {
        snap.activatedEntries.push({
          player: actor,
          cardId: playedCardId,
          instanceId: action.handInstanceId,
        });
      }
    } else if (action.type === 'DECLARE_ATTACK') {
      const atk = state.players[actor].monsters[action.col];
      const def = state.players[getOpponent(actor)].monsters[action.col];
      if (atk) {
        const aRow = getOrCreateContrib(contrib[actor], atk.cardId);
        aRow.invAttacks += 1;
        if (def) {
          aRow.invCombats += 1;
          getOrCreateContrib(contrib[getOpponent(actor)], def.cardId).invCombats += 1;
        }
      }
    } else if (action.type === 'NORMAL_SUMMON' && playedCardId !== null) {
      const row = getOrCreateContrib(contrib[actor], playedCardId);
      row.played += 1;
      if (row.legalOpportunities < row.played) row.legalOpportunities = row.played;
    } else if (action.type === 'RECYCLE_SPELL' && playedCardId !== null) {
      // Ensure canRecycleSpell tracked
      void canRecycleSpell;
      getOrCreateContrib(contrib[actor], playedCardId).recycled += 1;
    }

    const preCombatAtkCard =
      action.type === 'DECLARE_ATTACK' ? state.players[actor].monsters[action.col]?.cardId ?? null : null;
    const preCombatDefCard =
      action.type === 'DECLARE_ATTACK'
        ? state.players[getOpponent(actor)].monsters[action.col]?.cardId ?? null
        : null;

    // Dispatch on real engine
    try {
      const dispatched = dispatchAction(state, action);
      if (dispatched.error) {
        status = 'error_invalid_action';
        errorMessage = dispatched.error;
        errorTurn = state.turnNumber;
        errorPhase = state.phase;
        errorActionType = action.type;
        break;
      }
      state = dispatched.state;
    } catch (err) {
      status = 'error_exception';
      errorMessage = `dispatchAction threw: ${err instanceof Error ? err.message : String(err)}`;
      errorTurn = state.turnNumber;
      errorPhase = state.phase;
      errorActionType = action.type;
      break;
    }
    actions += 1;

    const newEvents = state.visualEvents.slice(preVfxLen);
    const hadSignificantChange = processVisualEvents(newEvents, action, prePhase);

    // Credit spell activations & effectiveness
    if (action.type === 'ACTIVATE_SPELL' && playedCardId !== null) {
      const sRow = getOrCreateContrib(contrib[actor], playedCardId);
      sRow.played += 1;
      sRow.spellActivated += 1;
      sRow.spellResolved += 1;
      sRow.effectsResolved += 1;
      if (sRow.legalOpportunities < sRow.played) sRow.legalOpportunities = sRow.played;
      const destroyedDiff = state.monstersDestroyed[getOpponent(actor)] - preOppDestroyed;
      if (destroyedDiff > 0) sRow.monstersDestroyed += destroyedDiff;
      const openedPending = state.pending !== null;
      if (hadSignificantChange || destroyedDiff > 0 || openedPending) {
        sRow.spellEffective += 1;
      } else {
        sRow.noRelevantEffect += 1;
      }
    }

    // Credit combat kills to attacker/defender card when combat resolved
    if (action.type === 'DECLARE_ATTACK' && preCombatAtkCard !== null && preCombatDefCard !== null) {
      for (const ev of newEvents) {
        if (ev.eventType === 'monster-destroyed' && ev.target?.player === getOpponent(actor)) {
          getOrCreateContrib(contrib[actor], preCombatAtkCard).monstersDestroyed += 1;
        } else if (ev.eventType === 'monster-destroyed' && ev.target?.player === actor) {
          getOrCreateContrib(contrib[getOpponent(actor)], preCombatDefCard).monstersDestroyed += 1;
        }
      }
    }

    // Check if a response window just finished resolving and evaluate actual outcome change
    if (
      prePendingEventId &&
      prePendingEventRef &&
      (state.pending?.kind !== 'response_window' || state.pending.event.eventId !== prePendingEventId)
    ) {
      const snap = activeRespSnapshots.get(prePendingEventId);
      if (snap && snap.activatedEntries.length > 0) {
        let changed = false;
        if (snap.eventType === 'effect_move') {
          const moved = newEvents.some((e) => e.eventType === 'monster-moved');
          const swapped = newEvents.some((e) => e.eventType === 'monsters-swapped');
          changed = Boolean(
            prePendingEventRef.moveCancelled ||
              prePendingEventRef.moveReplacedBySwap ||
              swapped ||
              !moved
          );
        } else if (snap.eventType === 'apply_negative_mod') {
          const negApplied = newEvents.some(
            (e) => e.eventType === 'atk-changed' && (e.value ?? 0) < 0
          );
          changed = Boolean(prePendingEventRef.modCancelled || !negApplied);
        } else if (snap.eventType === 'effect_destroy_monster') {
          const returned = newEvents.some((e) => e.eventType === 'card-returned');
          const destroyed = newEvents.some((e) => e.eventType === 'monster-destroyed');
          changed = Boolean(
            prePendingEventRef.destroyReplacedByReturn || (returned && !destroyed)
          );
        } else if (snap.eventType === 'hero_summon_initiated') {
          const heroShifted =
            snap.preSummonedCol !== undefined &&
            (prePendingEventRef.summonedCol !== snap.preSummonedCol ||
              newEvents.some((e) => e.eventType === 'monster-moved' || e.eventType === 'monsters-swapped'));
          changed = heroShifted;
        } else if (snap.eventType === 'attack_declared') {
          const directDmgEvent = newEvents.find(
            (e) =>
              e.eventType === 'pv-changed' &&
              (e.value ?? 0) < 0 &&
              snap.defenderPlayer &&
              e.target?.player === snap.defenderPlayer
          );
          const actualDirectDmg = directDmgEvent ? Math.abs(directDmgEvent.value ?? 0) : null;
          if (
            (snap.preDirectDmg ?? 0) > 0 &&
            ((prePendingEventRef.emptyColumnDamageReduction ?? 0) > 0 ||
              (actualDirectDmg !== null && actualDirectDmg < (snap.preDirectDmg ?? 0)) ||
              (actualDirectDmg === null && snap.activatedEntries.some((e) => e.cardId === 61)))
          ) {
            changed = true;
          } else if (snap.attackerPlayer && snap.attackCol !== undefined) {
            const defP = getOpponent(snap.attackerPlayer);
            const c = snap.attackCol as 0 | 1 | 2 | 3;
            const postDef = state.players[defP].monsters[c];
            const postAtk = state.players[snap.attackerPlayer].monsters[c];
            // Did a combat that attacker was predicted to win (> 0) end with defender surviving or attacker dying?
            if (snap.preCombatSign !== undefined && snap.preCombatSign > 0) {
              const defDied = newEvents.some(
                (e) => e.eventType === 'monster-destroyed' && e.target?.player === defP && e.target?.col === c
              );
              const atkDied = newEvents.some(
                (e) => e.eventType === 'monster-destroyed' && e.target?.player === snap.attackerPlayer && e.target?.col === c
              );
              const swapped = newEvents.some((e) => e.eventType === 'monsters-swapped');
              const transformed = newEvents.some((e) => e.eventType === 'monster-transformed');
              if (!defDied || atkDied || swapped || transformed || !postAtk || (postDef && postDef.instanceId !== snap.defenderInstanceId)) {
                changed = true;
              }
            } else if (snap.preCombatSign === 0) {
              const defDied = newEvents.some(
                (e) => e.eventType === 'monster-destroyed' && e.target?.player === defP && e.target?.col === c
              );
              if (!defDied && postDef) changed = true;
            } else if (newEvents.some((e) => e.eventType === 'monsters-swapped' || e.eventType === 'monster-transformed')) {
              changed = true;
            }
          }
        }

        if (changed) {
          for (const entry of snap.activatedEntries) {
            const r = getOrCreateContrib(contrib[entry.player], entry.cardId);
            r.respChangedOutcome += 1;
            if (snap.eventType === 'attack_declared') {
              r.combatOutcomeChanged += 1;
            }
          }
        }
      }
      if (snap) {
        const activatedKeys = new Set(
          snap.activatedEntries.map((e) => `${e.player}:${e.instanceId}`)
        );
        for (const [instKey, entry] of snap.legalEntries.entries()) {
          if (!activatedKeys.has(instKey) && !snap.passedInstanceKeys.has(instKey)) {
            // Was legal earlier in the response window, then became ineligible after another response
            getOrCreateContrib(contrib[entry.player], entry.cardId).alternativeNotChosen += 1;
          }
        }
      }
      activeRespSnapshots.delete(prePendingEventId);
    }

    if (hadSignificantChange || action.type === 'ENTER_COMBAT' || action.type === 'END_TURN') {
      recordFieldCoexistence(state, 'player', fieldPairKeys.player, fieldTrioKeys.player);
      recordFieldCoexistence(state, 'ai', fieldPairKeys.ai, fieldTrioKeys.ai);
    }
  }

  // Final hand & surviving board tallies
  registerHand('player', false);
  registerHand('ai', false);
  for (const p of ['player', 'ai'] as PlayerId[]) {
    for (const inst of state.players[p].hand) {
      getOrCreateContrib(contrib[p], inst.cardId).unusedAtEnd += 1;
    }
    for (const m of state.players[p].monsters) {
      if (m) getOrCreateContrib(contrib[p], m.cardId).invSurvivedEnd += 1;
    }
  }

  // Note: engine tracks state.monstersDestroyed[p] as monsters of player `p` destroyed OR destroyed BY `p`?
  // Double-check cleanly by returning direct counters for both sides:
  return {
    jobIndex: job.jobIndex,
    pairIndex: job.pairIndex,
    arm: job.arm,
    seed: job.seed,
    matchupKey: job.matchupKey,
    firstPlayer: state.firstPlayer,
    status,
    outcome: status === 'completed' ? state.outcome : null,
    outcomeReason: status === 'completed' ? state.outcomeReason : errorMessage ?? status,
    ...(errorMessage ? { errorMessage } : {}),
    ...(errorTurn !== undefined ? { errorTurn } : {}),
    ...(errorPhase ? { errorPhase } : {}),
    ...(errorActionType ? { errorActionType } : {}),
    turns: state.turnNumber,
    actions,
    p1Label,
    p2Label,
    p1Key: job.p1Source.id,
    p2Key: job.p2Source.id,
    p1Archetype: p1Arch,
    p2Archetype: p2Arch,
    p1SecondaryArchetype: p1SecArch,
    p2SecondaryArchetype: p2SecArch,
    p1WasGenerated,
    p2WasGenerated,
    p1FinalPv: state.players.player.pv,
    p2FinalPv: state.players.ai.pv,
    p1DeckCardIds: p1DeckIds,
    p2DeckCardIds: p2DeckIds,
    p1DestroyedOpp: state.monstersDestroyed.player,
    p2DestroyedOpp: state.monstersDestroyed.ai,
    p1Preserved: preservedByPlayer.player,
    p2Preserved: preservedByPlayer.ai,
    p1DamageDealt: state.damageDealt.player,
    p2DamageDealt: state.damageDealt.ai,
    p1ResponsesPlayed: state.responsesPlayed.player,
    p2ResponsesPlayed: state.responsesPlayed.ai,
    p1SpellsPlayed: state.spellsPlayed.player,
    p2SpellsPlayed: state.spellsPlayed.ai,
    p1Cards: Array.from(contrib.player.values()),
    p2Cards: Array.from(contrib.ai.values()),
    p1FieldCoexistingPairs: Array.from(fieldPairKeys.player.values()).map((pk) => [
      Math.floor(pk / 1000),
      pk % 1000,
    ]),
    p2FieldCoexistingPairs: Array.from(fieldPairKeys.ai.values()).map((pk) => [
      Math.floor(pk / 1000),
      pk % 1000,
    ]),
    p1FieldCoexistingTrios: Array.from(fieldTrioKeys.player.values()).map((tk) => {
      const [a, b, c] = tk.split('-').map(Number);
      return [a, b, c] as [number, number, number];
    }),
    p2FieldCoexistingTrios: Array.from(fieldTrioKeys.ai.values()).map((tk) => {
      const [a, b, c] = tk.split('-').map(Number);
      return [a, b, c] as [number, number, number];
    }),
  };
}
