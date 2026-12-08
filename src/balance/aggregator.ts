import { Archetype, CARDS, getCard } from '../data/cards';
import { getCardAiCoverage, KNOWN_AI_BIAS_NOTES } from './aiCoverage';
import { diffOverrides, getEffectiveBaseAtk, sanitizeOverrides } from './experimentRegistry';
import { ARCHETYPE_DISPLAY_LABELS, PLAYABLE_ARCHETYPES } from './planBuilder';
import {
  computeCatalogFingerprint,
  MIN_AB_PAIRED_SAMPLE,
  MIN_CARD_PLAY_SAMPLE,
  MIN_SAMPLE_MATCHES,
  MIN_SYNERGY_SAMPLE,
  pctChange,
  round2,
  round4,
  wilsonCI95,
} from './stats';
import {
  ABCardDeltaRow,
  ABComparisonReport,
  ABDeltaRow,
  ArchetypeComboRow,
  ArmVariant,
  BALANCE_LAB_VERSION,
  BalanceLabReport,
  CardReportRow,
  DiagnosticAlert,
  DiagnosticKind,
  EntityPerformanceRow,
  GAME_VERSION_LABEL,
  MatchCardContribution,
  MatchJob,
  MatchupSummaryRow,
  REPORT_SCHEMA_VERSION,
  RepresentativeMatchSample,
  ScenarioResultSummary,
  SimulationConfig,
  SingleMatchTelemetry,
  SynergyGroupRow,
  SynergyPairRow,
} from './types';

interface EntityAccum {
  key: string;
  label: string;
  kind: EntityPerformanceRow['kind'];
  archetype: Archetype;
  secondaryArchetype?: Archetype;
  completed: number;
  wins: number;
  losses: number;
  draws: number;
  incomplete: number;
  errors: number;
  turnsSum: number;
  pvSum: number;
  oppPvSum: number;
  firstWins: number;
  firstMatches: number;
  secondWins: number;
  secondMatches: number;
  cardPlayedWins: Map<number, { played: number; wins: number }>;
}

interface MatchupAccum {
  matchupKey: string;
  p1Key: string;
  p1Label: string;
  p2Key: string;
  p2Label: string;
  isMirror: boolean;
  completed: number;
  p1Wins: number;
  p2Wins: number;
  draws: number;
  incomplete: number;
  errors: number;
  turnsSum: number;
}

interface CardAccum {
  generatorDecksIncluded: number;
  generatorTotalCopies: number;
  decksIncluded: number;
  totalDeckCopies: number;
  deckWins: number;
  deckDraws: number;
  handAppearances: number;
  handWins: number;
  playedAppearances: number;
  playedWins: number;
  initialHand: number;
  drawn: number;
  reachedHand: number;
  turnsInHand: number;
  played: number;
  legalOpportunities: number;
  alternativeNotChosen: number;
  passedWhileLegal: number;
  unusedAtEnd: number;
  effectsResolved: number;
  recycled: number;
  pvHealed: number;
  pvDamageDealt: number;
  cardsDrawnOrFetched: number;
  modsApplied: number;
  modsRemoved: number;
  monstersDestroyed: number;
  monstersPreserved: number;
  noRelevantEffect: number;
  combatOutcomeChanged: number;
  respInHand: number;
  respCompatibleEvents: number;
  respLegalOpportunities: number;
  respActivated: number;
  respPassed: number;
  respChangedOutcome: number;
  invEntered: number;
  invEnteredByTransform: number;
  invSurvivedEnd: number;
  invTurnsOnField: number;
  invAttacks: number;
  invCombats: number;
  invDestroyedCombat: number;
  invDestroyedEffect: number;
  invSacrificed: number;
  spellActivated: number;
  spellResolved: number;
  spellValidTargetOpps: number;
  spellEffective: number;
}

interface PairAccum {
  coDeckMatches: number;
  coDeckWins: number;
  coFieldMatches: number;
  coFieldWins: number;
}

interface TrioAccum {
  cardIds: [number, number, number];
  matches: number;
  wins: number;
}

interface ComboAccum {
  comboKey: string;
  label: string;
  matches: number;
  wins: number;
}

function makeEmptyCardAccum(): CardAccum {
  return {
    generatorDecksIncluded: 0,
    generatorTotalCopies: 0,
    decksIncluded: 0,
    totalDeckCopies: 0,
    deckWins: 0,
    deckDraws: 0,
    handAppearances: 0,
    handWins: 0,
    playedAppearances: 0,
    playedWins: 0,
    initialHand: 0,
    drawn: 0,
    reachedHand: 0,
    turnsInHand: 0,
    played: 0,
    legalOpportunities: 0,
    alternativeNotChosen: 0,
    passedWhileLegal: 0,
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

class ArmAccumulator {
  completed = 0;
  p1Wins = 0;
  p2Wins = 0;
  draws = 0;
  turnsSum = 0;
  actionsSum = 0;
  p1PvSum = 0;
  p2PvSum = 0;
  spellsSum = 0;
  responsesSum = 0;
  destroyedSum = 0;
  preservedSum = 0;

  firstPlayerWins = 0;
  secondPlayerWins = 0;
  firstDraws = 0;
  p1StartedCount = 0;
  p2StartedCount = 0;

  totalCompletedSides = 0;
  totalGeneratorDecks = 0;

  archetypes = new Map<string, EntityAccum>();
  strategies = new Map<string, EntityAccum>();
  matchups = new Map<string, MatchupAccum>();
  cards = new Map<number, CardAccum>();
  pairs = new Map<number, PairAccum>();
  trios = new Map<string, TrioAccum>();
  combos = new Map<string, ComboAccum>();

  constructor() {
    for (const c of CARDS) {
      this.cards.set(c.id, makeEmptyCardAccum());
    }
  }

  private getEntity(
    map: Map<string, EntityAccum>,
    key: string,
    label: string,
    kind: EntityPerformanceRow['kind'],
    archetype: Archetype,
    secondaryArchetype?: Archetype
  ): EntityAccum {
    let e = map.get(key);
    if (!e) {
      e = {
        key,
        label,
        kind,
        archetype,
        secondaryArchetype,
        completed: 0,
        wins: 0,
        losses: 0,
        draws: 0,
        incomplete: 0,
        errors: 0,
        turnsSum: 0,
        pvSum: 0,
        oppPvSum: 0,
        firstWins: 0,
        firstMatches: 0,
        secondWins: 0,
        secondMatches: 0,
        cardPlayedWins: new Map(),
      };
      map.set(key, e);
    }
    return e;
  }

  add(m: SingleMatchTelemetry): void {
    const isErr = m.status === 'error_invalid_action' || m.status === 'error_exception';
    const isInc =
      m.status === 'incomplete_turn_limit' ||
      m.status === 'incomplete_action_limit' ||
      m.status === 'incomplete_no_action';

    let mu = this.matchups.get(m.matchupKey);
    if (!mu) {
      mu = {
        matchupKey: m.matchupKey,
        p1Key: m.p1Key,
        p1Label: m.p1Label,
        p2Key: m.p2Key,
        p2Label: m.p2Label,
        isMirror: m.p1Key === m.p2Key,
        completed: 0,
        p1Wins: 0,
        p2Wins: 0,
        draws: 0,
        incomplete: 0,
        errors: 0,
        turnsSum: 0,
      };
      this.matchups.set(m.matchupKey, mu);
    }

    const p1Kind = m.p1Key.startsWith('strat:')
      ? 'strategy'
      : m.p1Key.startsWith('starter:')
        ? 'starter'
        : m.p1Key.startsWith('custom:')
          ? 'custom'
          : 'experimental';
    const p2Kind = m.p2Key.startsWith('strat:')
      ? 'strategy'
      : m.p2Key.startsWith('starter:')
        ? 'starter'
        : m.p2Key.startsWith('custom:')
          ? 'custom'
          : 'experimental';

    const a1 = this.getEntity(
      this.archetypes,
      m.p1Archetype,
      ARCHETYPE_DISPLAY_LABELS[m.p1Archetype],
      'archetype',
      m.p1Archetype
    );
    const a2 = this.getEntity(
      this.archetypes,
      m.p2Archetype,
      ARCHETYPE_DISPLAY_LABELS[m.p2Archetype],
      'archetype',
      m.p2Archetype
    );
    const s1 = this.getEntity(
      this.strategies,
      m.p1Key,
      m.p1Label,
      p1Kind,
      m.p1Archetype,
      m.p1SecondaryArchetype
    );
    const s2 = this.getEntity(
      this.strategies,
      m.p2Key,
      m.p2Label,
      p2Kind,
      m.p2Archetype,
      m.p2SecondaryArchetype
    );

    if (isErr) {
      mu.errors += 1;
      a1.errors += 1;
      a2.errors += 1;
      s1.errors += 1;
      s2.errors += 1;
      return;
    }
    if (isInc || m.status !== 'completed') {
      mu.incomplete += 1;
      a1.incomplete += 1;
      a2.incomplete += 1;
      s1.incomplete += 1;
      s2.incomplete += 1;
      return;
    }

    this.completed += 1;
    this.turnsSum += m.turns;
    this.actionsSum += m.actions;
    this.p1PvSum += m.p1FinalPv;
    this.p2PvSum += m.p2FinalPv;
    this.spellsSum += m.p1SpellsPlayed + m.p2SpellsPlayed;
    this.responsesSum += m.p1ResponsesPlayed + m.p2ResponsesPlayed;
    this.destroyedSum += m.p1DestroyedOpp + m.p2DestroyedOpp;
    this.preservedSum += m.p1Preserved + m.p2Preserved;

    if (m.firstPlayer === 'player') this.p1StartedCount += 1;
    else this.p2StartedCount += 1;

    mu.completed += 1;
    mu.turnsSum += m.turns;

    const p1Win = m.outcome === 'player_win';
    const p2Win = m.outcome === 'ai_win';
    const isDraw = m.outcome === 'draw';

    if (p1Win) {
      this.p1Wins += 1;
      mu.p1Wins += 1;
      if (m.firstPlayer === 'player') this.firstPlayerWins += 1;
      else this.secondPlayerWins += 1;
    } else if (p2Win) {
      this.p2Wins += 1;
      mu.p2Wins += 1;
      if (m.firstPlayer === 'ai') this.firstPlayerWins += 1;
      else this.secondPlayerWins += 1;
    } else {
      this.draws += 1;
      mu.draws += 1;
      this.firstDraws += 1;
    }

    const recordSide = (
      archEnt: EntityAccum,
      stratEnt: EntityAccum,
      won: boolean,
      lost: boolean,
      draw: boolean,
      wentFirst: boolean,
      myPv: number,
      oppPv: number,
      wasGen: boolean,
      primaryArch: Archetype,
      secondaryArch: Archetype | undefined,
      cards: MatchCardContribution[],
      fieldCoexistingPairs: Array<[number, number]>,
      fieldCoexistingTrios: Array<[number, number, number]>
    ) => {
      this.totalCompletedSides += 1;
      for (const ent of [archEnt, stratEnt]) {
        ent.completed += 1;
        if (won) ent.wins += 1;
        else if (lost) ent.losses += 1;
        else ent.draws += 1;
        ent.turnsSum += m.turns;
        ent.pvSum += myPv;
        ent.oppPvSum += oppPv;
        if (wentFirst) {
          ent.firstMatches += 1;
          if (won) ent.firstWins += 1;
        } else {
          ent.secondMatches += 1;
          if (won) ent.secondWins += 1;
        }
      }

      // Archetype combo tracking
      const comboParts = secondaryArch && secondaryArch !== primaryArch
        ? [primaryArch, secondaryArch].sort()
        : [primaryArch];
      const comboKey = comboParts.join('+');
      let cb = this.combos.get(comboKey);
      if (!cb) {
        cb = {
          comboKey,
          label: comboParts.map((a) => ARCHETYPE_DISPLAY_LABELS[a]).join(' + '),
          matches: 0,
          wins: 0,
        };
        this.combos.set(comboKey, cb);
      }
      cb.matches += 1;
      if (won) cb.wins += 1;

      if (wasGen) this.totalGeneratorDecks += 1;

      const distinctDeckIds: number[] = [];
      for (const c of cards) {
        const acc = this.cards.get(c.cardId);
        if (!acc) continue;
        if (c.deckCopies > 0) {
          distinctDeckIds.push(c.cardId);
          acc.decksIncluded += 1;
          acc.totalDeckCopies += c.deckCopies;
          if (won) acc.deckWins += 1;
          if (draw) acc.deckDraws += 1;
          if (wasGen) {
            acc.generatorDecksIncluded += 1;
            acc.generatorTotalCopies += c.deckCopies;
          }
        }
        if (c.reachedHand > 0) {
          acc.handAppearances += 1;
          if (won) acc.handWins += 1;
        }
        if (c.played > 0) {
          acc.playedAppearances += 1;
          if (won) acc.playedWins += 1;
          const sp = stratEnt.cardPlayedWins.get(c.cardId) ?? { played: 0, wins: 0 };
          sp.played += 1;
          if (won) sp.wins += 1;
          stratEnt.cardPlayedWins.set(c.cardId, sp);
        }

        acc.initialHand += c.initialHand;
        acc.drawn += c.drawn;
        acc.reachedHand += c.reachedHand;
        acc.turnsInHand += c.turnsInHand;
        acc.played += c.played;
        acc.legalOpportunities += c.legalOpportunities;
        acc.alternativeNotChosen += c.alternativeNotChosen;
        acc.passedWhileLegal += c.passedWhileLegal;
        acc.unusedAtEnd += c.unusedAtEnd;
        acc.effectsResolved += c.effectsResolved;
        acc.recycled += c.recycled;
        acc.pvHealed += c.pvHealed;
        acc.pvDamageDealt += c.pvDamageDealt;
        acc.cardsDrawnOrFetched += c.cardsDrawnOrFetched;
        acc.modsApplied += c.modsApplied;
        acc.modsRemoved += c.modsRemoved;
        acc.monstersDestroyed += c.monstersDestroyed;
        acc.monstersPreserved += c.monstersPreserved;
        acc.noRelevantEffect += c.noRelevantEffect;
        acc.combatOutcomeChanged += c.combatOutcomeChanged;
        acc.respInHand += c.respInHand;
        acc.respCompatibleEvents += c.respCompatibleEvents;
        acc.respLegalOpportunities += c.respLegalOpportunities;
        acc.respActivated += c.respActivated;
        acc.respPassed += c.respPassed;
        acc.respChangedOutcome += c.respChangedOutcome;
        acc.invEntered += c.invEntered;
        acc.invEnteredByTransform += c.invEnteredByTransform;
        acc.invSurvivedEnd += c.invSurvivedEnd;
        acc.invTurnsOnField += c.invTurnsOnField;
        acc.invAttacks += c.invAttacks;
        acc.invCombats += c.invCombats;
        acc.invDestroyedCombat += c.invDestroyedCombat;
        acc.invDestroyedEffect += c.invDestroyedEffect;
        acc.invSacrificed += c.invSacrificed;
        acc.spellActivated += c.spellActivated;
        acc.spellResolved += c.spellResolved;
        acc.spellValidTargetOpps += c.spellValidTargetOpps;
        acc.spellEffective += c.spellEffective;
      }

      // Pair co-deck synergy (sorted unique IDs)
      distinctDeckIds.sort((x, y) => x - y);
      for (let i = 0; i < distinctDeckIds.length; i++) {
        const a = distinctDeckIds[i];
        const aBase = a * 1000;
        for (let j = i + 1; j < distinctDeckIds.length; j++) {
          const pk = aBase + distinctDeckIds[j];
          let p = this.pairs.get(pk);
          if (!p) {
            p = { coDeckMatches: 0, coDeckWins: 0, coFieldMatches: 0, coFieldWins: 0 };
            this.pairs.set(pk, p);
          }
          p.coDeckMatches += 1;
          if (won) p.coDeckWins += 1;
        }
      }

      // Simultaneous field coexistence pairs & trios (deduplicated once per match per side)
      const seenPairKeys = new Set<number>();
      for (const pair of fieldCoexistingPairs) {
        const a = Math.min(pair[0], pair[1]);
        const b = Math.max(pair[0], pair[1]);
        if (a === b) continue;
        const pk = a * 1000 + b;
        if (seenPairKeys.has(pk)) continue;
        seenPairKeys.add(pk);
        let p = this.pairs.get(pk);
        if (!p) {
          p = { coDeckMatches: 0, coDeckWins: 0, coFieldMatches: 0, coFieldWins: 0 };
          this.pairs.set(pk, p);
        }
        p.coFieldMatches += 1;
        if (won) p.coFieldWins += 1;
      }

      const seenTrioKeys = new Set<string>();
      for (const trio of fieldCoexistingTrios) {
        const sorted = [trio[0], trio[1], trio[2]].sort((x, y) => x - y);
        if (sorted[0] === sorted[1] || sorted[1] === sorted[2]) continue;
        const tk = `${sorted[0]}-${sorted[1]}-${sorted[2]}`;
        if (seenTrioKeys.has(tk)) continue;
        seenTrioKeys.add(tk);
        let t = this.trios.get(tk);
        if (!t) {
          t = { cardIds: [sorted[0], sorted[1], sorted[2]], matches: 0, wins: 0 };
          this.trios.set(tk, t);
        }
        t.matches += 1;
        if (won) t.wins += 1;
      }
    };

    recordSide(
      a1,
      s1,
      p1Win,
      p2Win,
      isDraw,
      m.firstPlayer === 'player',
      m.p1FinalPv,
      m.p2FinalPv,
      m.p1WasGenerated,
      m.p1Archetype,
      m.p1SecondaryArchetype,
      m.p1Cards,
      m.p1FieldCoexistingPairs,
      m.p1FieldCoexistingTrios
    );
    recordSide(
      a2,
      s2,
      p2Win,
      p1Win,
      isDraw,
      m.firstPlayer === 'ai',
      m.p2FinalPv,
      m.p1FinalPv,
      m.p2WasGenerated,
      m.p2Archetype,
      m.p2SecondaryArchetype,
      m.p2Cards,
      m.p2FieldCoexistingPairs,
      m.p2FieldCoexistingTrios
    );
  }
}

function finalizeEntities(map: Map<string, EntityAccum>): EntityPerformanceRow[] {
  return Array.from(map.values())
    .map((e) => {
      const ci = wilsonCI95(e.wins, e.completed);
      const baseWr = e.completed > 0 ? e.wins / e.completed : 0;
      const topDeps = Array.from(e.cardPlayedWins.entries())
        .filter(([, v]) => v.played >= Math.max(4, Math.floor(e.completed * 0.2)))
        .map(([cardId, v]) => ({
          cardId,
          name: getCard(cardId).name,
          playWinRateDelta: round4(v.wins / v.played - baseWr),
          playedCount: v.played,
        }))
        .sort((a, b) => b.playWinRateDelta - a.playWinRateDelta)
        .slice(0, 3);

      const concentrationAlert =
        e.completed >= MIN_SAMPLE_MATCHES &&
        topDeps.length > 0 &&
        topDeps[0].playWinRateDelta >= 0.18;

      return {
        key: e.key,
        label: e.label,
        kind: e.kind,
        archetype: e.archetype,
        ...(e.secondaryArchetype ? { secondaryArchetype: e.secondaryArchetype } : {}),
        matchesCompleted: e.completed,
        wins: e.wins,
        losses: e.losses,
        draws: e.draws,
        incomplete: e.incomplete,
        errors: e.errors,
        winRate: ci.rate,
        winRateCI95: [ci.low, ci.high] as [number, number],
        avgTurns: e.completed > 0 ? round2(e.turnsSum / e.completed) : 0,
        avgRemainingPv: e.completed > 0 ? round2(e.pvSum / e.completed) : 0,
        avgOppRemainingPv: e.completed > 0 ? round2(e.oppPvSum / e.completed) : 0,
        firstPlayerWins: e.firstWins,
        firstPlayerMatches: e.firstMatches,
        secondPlayerWins: e.secondWins,
        secondPlayerMatches: e.secondMatches,
        ...(e.kind !== 'archetype' && topDeps.length > 0 ? { topDependencyCards: topDeps } : {}),
        ...(concentrationAlert ? { concentrationAlert: true } : {}),
      };
    })
    .sort((a, b) => b.winRate - a.winRate || b.matchesCompleted - a.matchesCompleted);
}

function finalizeCardRows(
  arm: ArmAccumulator,
  overrides?: SimulationConfig['overrides'],
  isExperimentalArm = false
): CardReportRow[] {
  const cleanOv = isExperimentalArm ? sanitizeOverrides(overrides) : undefined;
  const totalSides = arm.totalCompletedSides;
  const totalGen = arm.totalGeneratorDecks;

  return CARDS.map((card) => {
    const a = arm.cards.get(card.id) ?? makeEmptyCardAccum();
    const deckCI = a.decksIncluded > 0 ? wilsonCI95(a.deckWins, a.decksIncluded) : null;
    const deckWR = deckCI ? deckCI.rate : null;
    const handWR = a.handAppearances > 0 ? round4(a.handWins / a.handAppearances) : null;
    const playedWR = a.playedAppearances > 0 ? round4(a.playedWins / a.playedAppearances) : null;
    const playedDelta =
      playedWR !== null && deckWR !== null ? round4(playedWR - deckWR) : null;
    const playRateHand = a.reachedHand > 0 ? round4(a.played / a.reachedHand) : null;
    const genRate = totalGen > 0 ? round4(a.generatorDecksIncluded / totalGen) : 0;
    const deckRate = totalSides > 0 ? round4(a.decksIncluded / totalSides) : 0;
    const avgTurnsHand = a.reachedHand > 0 ? round2(a.turnsInHand / a.reachedHand) : 0;

    const aiCov = getCardAiCoverage(card.id);
    const diagnostics: DiagnosticKind[] = [];
    const diagnosticSummary: string[] = [];

    if (a.decksIncluded < MIN_SAMPLE_MATCHES) {
      diagnostics.push('insufficient_sample');
      diagnosticSummary.push(
        `Amostra reduzida (${a.decksIncluded} aparições em deck; recomendado >= ${MIN_SAMPLE_MATCHES}).`
      );
    } else if (deckWR !== null) {
      if (deckWR >= 0.60 && (playedWR === null || playedWR >= 0.58)) {
        diagnostics.push('possible_overpowered');
        diagnosticSummary.push(`WR em deck elevada (${(deckWR * 100).toFixed(1)}% em n=${a.decksIncluded}).`);
      } else if (deckWR <= 0.40 && (playedWR === null || playedWR <= 0.43)) {
        diagnostics.push('possible_underpowered');
        diagnosticSummary.push(`WR em deck baixa (${(deckWR * 100).toFixed(1)}% em n=${a.decksIncluded}).`);
      }
    }

    if (
      a.decksIncluded >= MIN_SAMPLE_MATCHES &&
      a.playedAppearances >= MIN_CARD_PLAY_SAMPLE &&
      deckWR !== null &&
      playedDelta !== null &&
      deckWR < 0.46 &&
      playedDelta >= 0.12
    ) {
      diagnostics.push('high_impact_low_deck_wr');
      diagnosticSummary.push(
        `Carta forte quando jogada (+${(playedDelta * 100).toFixed(1)} pp) dentro de decks com WR baixa (${(deckWR * 100).toFixed(1)}%).`
      );
    }

    if (a.reachedHand >= MIN_CARD_PLAY_SAMPLE && playRateHand !== null && playRateHand < 0.25) {
      diagnostics.push('low_utilization');
      diagnosticSummary.push(
        `Baixa taxa de uso quando chega à mão (${(playRateHand * 100).toFixed(0)}%, média ${avgTurnsHand}t retida).`
      );
    }

    if (
      card.category === 'response' &&
      a.respInHand >= MIN_CARD_PLAY_SAMPLE &&
      a.respLegalOpportunities < a.respInHand * 0.25
    ) {
      diagnostics.push('low_opportunity');
      diagnosticSummary.push(
        `Raramente encontra janela legal (${a.respLegalOpportunities} oportunidades para ${a.respInHand} cópias na mão).`
      );
    }

    if (aiCov.tier === 'generic' && a.decksIncluded >= MIN_SAMPLE_MATCHES) {
      diagnostics.push('possible_ai_bias');
      diagnosticSummary.push('Heurística genérica em ai.ts — pode sofrer subutilização.');
    }

    if (totalGen >= 40) {
      if (genRate <= 0.02) {
        diagnostics.push('generator_underpicked');
        diagnosticSummary.push(
          `Raramente selecionada pelo gerador (${(genRate * 100).toFixed(1)}% de ${totalGen} decks gerados — separado de força em jogo).`
        );
      } else if (genRate >= 0.55) {
        diagnostics.push('generator_overpicked');
        diagnosticSummary.push(
          `Altamente selecionada pelo gerador (${(genRate * 100).toFixed(1)}% de ${totalGen} decks gerados).`
        );
      }
    }

    const expAtk =
      card.category === 'monster' && typeof card.baseAtk === 'number' && cleanOv?.baseAtk?.[card.id] !== undefined
        ? getEffectiveBaseAtk({ experimentOverrides: cleanOv }, card.id)
        : null;

    const row: CardReportRow = {
      id: card.id,
      name: card.name,
      archetype: card.archetype,
      category: card.category,
      ...(card.cardClass ? { cardClass: card.cardClass } : {}),
      rarity: card.rarity,
      baseAtk: card.baseAtk ?? null,
      experimentalBaseAtk: expAtk,
      isHero: Boolean(card.isHero),
      isEquipment: Boolean(card.isEquipment),
      generatorDecksObserved: totalGen,
      generatorDecksIncluded: a.generatorDecksIncluded,
      generatorTotalCopies: a.generatorTotalCopies,
      generatorInclusionRate: genRate,
      decksIncluded: a.decksIncluded,
      totalDeckCopies: a.totalDeckCopies,
      deckInclusionRate: deckRate,
      deckWinRate: deckWR,
      deckWinRateCI95: deckCI ? [deckCI.low, deckCI.high] : null,
      initialHand: a.initialHand,
      drawn: a.drawn,
      reachedHand: a.reachedHand,
      avgTurnsInHand: avgTurnsHand,
      handWinRate: handWR,
      played: a.played,
      playRateWhenInHand: playRateHand,
      playedWinRate: playedWR,
      playedWinRateDeltaVsDeck: playedDelta,
      legalOpportunities: a.legalOpportunities,
      alternativeNotChosen: a.alternativeNotChosen,
      passedWhileLegal: a.passedWhileLegal,
      aiSkippedOpportunities: null,
      unusedAtEnd: a.unusedAtEnd,
      effectsResolved: a.effectsResolved,
      recycled: a.recycled,
      pvHealed: a.pvHealed,
      pvDamageDealt: a.pvDamageDealt,
      cardsDrawnOrFetched: a.cardsDrawnOrFetched,
      modsApplied: a.modsApplied,
      modsRemoved: a.modsRemoved,
      monstersDestroyed: a.monstersDestroyed,
      monstersPreserved: a.monstersPreserved,
      noRelevantEffect: a.noRelevantEffect,
      combatOutcomeChanged: a.combatOutcomeChanged,
      aiCoverage: aiCov.tier,
      aiCoverageNote: aiCov.note,
      diagnostics,
      diagnosticSummary,
    };

    if (card.category === 'response') {
      row.responseMetrics = {
        inHand: a.respInHand,
        compatibleEvents: a.respCompatibleEvents,
        legalOpportunities: a.respLegalOpportunities,
        activated: a.respActivated,
        passed: a.respPassed,
        activationRateWhenLegal:
          a.respLegalOpportunities > 0 ? round4(a.respActivated / a.respLegalOpportunities) : null,
        changedOutcome: a.respChangedOutcome,
        outcomeChangeRate:
          a.respActivated > 0 ? round4(a.respChangedOutcome / a.respActivated) : null,
      };
    } else if (card.category === 'monster') {
      row.invocationMetrics = {
        entered: a.invEntered,
        enteredByTransform: a.invEnteredByTransform,
        survivedEnd: a.invSurvivedEnd,
        survivalRate: a.invEntered > 0 ? round4(a.invSurvivedEnd / a.invEntered) : null,
        avgTurnsOnField: a.invEntered > 0 ? round2(a.invTurnsOnField / a.invEntered) : 0,
        attacks: a.invAttacks,
        combats: a.invCombats,
        destroyedCombat: a.invDestroyedCombat,
        destroyedEffect: a.invDestroyedEffect,
        sacrificed: a.invSacrificed,
      };
    } else {
      row.spellMetrics = {
        activated: a.spellActivated,
        resolved: a.spellResolved,
        validTargetOpps: a.spellValidTargetOpps,
        effective: a.spellEffective,
        effectiveRate: a.spellActivated > 0 ? round4(a.spellEffective / a.spellActivated) : null,
        recycled: a.recycled,
      };
    }

    return row;
  });
}

function makeDeltaRow(
  key: string,
  label: string,
  baseN: number,
  expN: number,
  baseVal: number,
  expVal: number,
  minN = MIN_AB_PAIRED_SAMPLE
): ABDeltaRow {
  return {
    key,
    label,
    baselineN: baseN,
    experimentalN: expN,
    baselineValue: round4(baseVal),
    experimentalValue: round4(expVal),
    absDiff: round4(expVal - baseVal),
    pctDiff: pctChange(baseVal, expVal),
    sampleSufficient: Math.min(baseN, expN) >= minN,
  };
}

/**
 * Incremental accumulator consuming SingleMatchTelemetry batches from the Web Worker.
 * Preserves complete partial results whenever a run is cancelled mid-way.
 */
export class BalanceAggregator {
  private baseline = new ArmAccumulator();
  private experimental = new ArmAccumulator();

  executed = 0;
  completed = 0;
  incompleteByTurnLimit = 0;
  incompleteByActionLimit = 0;
  incompleteByNoAction = 0;
  invalidActionErrors = 0;
  exceptionErrors = 0;

  private seedsSeen = new Set<number>();
  private firstSeed: number | null = null;
  private lastSeed: number | null = null;
  private sampleSeeds: number[] = [];

  // Paired outcome tracking for A/B flips (compact)
  private pairBaselineOutcome = new Map<number, SingleMatchTelemetry['outcome']>();
  private pairExperimentalOutcome = new Map<number, SingleMatchTelemetry['outcome']>();
  private pairMeta = new Map<
    number,
    { seed: number; matchup: string; firstPlayer: SingleMatchTelemetry['firstPlayer'] }
  >();

  // Representative match samples (bounded!)
  private fastestWin: RepresentativeMatchSample | null = null;
  private longestMatch: RepresentativeMatchSample | null = null;
  private closestPv: { diff: number; sample: RepresentativeMatchSample } | null = null;
  private highestResp: RepresentativeMatchSample | null = null;
  private incompleteSamples: RepresentativeMatchSample[] = [];
  private errorSamples: RepresentativeMatchSample[] = [];
  private abFlipSamples: RepresentativeMatchSample[] = [];

  addBatch(results: SingleMatchTelemetry[]): void {
    for (const m of results) {
      this.executed += 1;
      if (this.firstSeed === null) this.firstSeed = m.seed;
      this.lastSeed = m.seed;
      if (!this.seedsSeen.has(m.seed)) {
        this.seedsSeen.add(m.seed);
        if (this.sampleSeeds.length < 16) this.sampleSeeds.push(m.seed);
      }

      if (m.status === 'completed') this.completed += 1;
      else if (m.status === 'incomplete_turn_limit') this.incompleteByTurnLimit += 1;
      else if (m.status === 'incomplete_action_limit') this.incompleteByActionLimit += 1;
      else if (m.status === 'incomplete_no_action') this.incompleteByNoAction += 1;
      else if (m.status === 'error_invalid_action') this.invalidActionErrors += 1;
      else if (m.status === 'error_exception') this.exceptionErrors += 1;

      const targetArm = m.arm === 'experimental' ? this.experimental : this.baseline;
      targetArm.add(m);

      // Pair tracking for A/B comparison
      if (m.status === 'completed') {
        if (m.arm === 'baseline') this.pairBaselineOutcome.set(m.pairIndex, m.outcome);
        else this.pairExperimentalOutcome.set(m.pairIndex, m.outcome);
        if (!this.pairMeta.has(m.pairIndex)) {
          this.pairMeta.set(m.pairIndex, {
            seed: m.seed,
            matchup: `${m.p1Label} vs ${m.p2Label}`,
            firstPlayer: m.firstPlayer,
          });
        }
        const bOut = this.pairBaselineOutcome.get(m.pairIndex);
        const eOut = this.pairExperimentalOutcome.get(m.pairIndex);
        if (bOut !== undefined && eOut !== undefined && bOut !== eOut && this.abFlipSamples.length < 3) {
          this.abFlipSamples.push({
            tag: 'ab_flip',
            arm: m.arm,
            seed: m.seed,
            pairIndex: m.pairIndex,
            matchup: `${m.p1Label} vs ${m.p2Label}`,
            firstPlayer: m.firstPlayer,
            status: m.status,
            outcome: eOut,
            reason: `Baseline: ${bOut} → Experimental: ${eOut}`,
            turns: m.turns,
            actions: m.actions,
            p1Pv: m.p1FinalPv,
            p2Pv: m.p2FinalPv,
            responsesPlayed: m.p1ResponsesPlayed + m.p2ResponsesPlayed,
          });
        }
      }

      const toSample = (tag: RepresentativeMatchSample['tag']): RepresentativeMatchSample => ({
        tag,
        arm: m.arm,
        seed: m.seed,
        pairIndex: m.pairIndex,
        matchup: `${m.p1Label} vs ${m.p2Label}`,
        firstPlayer: m.firstPlayer,
        status: m.status,
        outcome: m.outcome,
        reason: m.outcomeReason,
        turns: m.turns,
        actions: m.actions,
        p1Pv: m.p1FinalPv,
        p2Pv: m.p2FinalPv,
        responsesPlayed: m.p1ResponsesPlayed + m.p2ResponsesPlayed,
        ...(m.errorMessage ? { errorMessage: m.errorMessage } : {}),
      });

      if (m.status === 'error_invalid_action' || m.status === 'error_exception') {
        if (this.errorSamples.length < 3) this.errorSamples.push(toSample('error'));
      } else if (m.status !== 'completed') {
        if (this.incompleteSamples.length < 2) this.incompleteSamples.push(toSample('incomplete'));
      } else {
        if (
          (m.outcome === 'player_win' || m.outcome === 'ai_win') &&
          (!this.fastestWin || m.turns < this.fastestWin.turns)
        ) {
          this.fastestWin = toSample('fastest_win');
        }
        if (!this.longestMatch || m.turns > this.longestMatch.turns) {
          this.longestMatch = toSample('longest_match');
        }
        const pvDiff = Math.abs(m.p1FinalPv - m.p2FinalPv);
        if (
          m.outcome !== 'draw' &&
          (!this.closestPv || pvDiff < this.closestPv.diff)
        ) {
          this.closestPv = { diff: pvDiff, sample: toSample('closest_pv') };
        }
        const totalResp = m.p1ResponsesPlayed + m.p2ResponsesPlayed;
        if (totalResp > 0 && (!this.highestResp || totalResp > this.highestResp.responsesPlayed)) {
          this.highestResp = toSample('high_response');
        }
      }
    }
  }

  finalizeReport(params: {
    config: SimulationConfig;
    jobs: MatchJob[];
    cancelled: boolean;
    durationMs: number;
  }): BalanceLabReport {
    const { config, jobs, cancelled, durationMs } = params;
    const cleanOv = config.useOverrides ? sanitizeOverrides(config.overrides) : undefined;
    const isAB = Boolean(config.compareAB && cleanOv);
    const primaryArmKind: ArmVariant =
      !isAB && cleanOv ? 'experimental' : 'baseline';
    const primary = primaryArmKind === 'experimental' ? this.experimental : this.baseline;

    const incompleteTotal =
      this.incompleteByTurnLimit + this.incompleteByActionLimit + this.incompleteByNoAction;
    const errorTotal = this.invalidActionErrors + this.exceptionErrors;

    // Distinct deck sources metadata
    const deckMap = new Map<string, BalanceLabReport['decksAndConditions'][number]>();
    for (const j of jobs) {
      for (const src of [j.p1Source, j.p2Source]) {
        if (deckMap.has(src.id)) continue;
        deckMap.set(src.id, {
          key: src.id,
          label: src.label,
          kind: src.kind,
          archetype: src.primaryArchetype,
          ...(src.secondaryArchetype ? { secondaryArchetype: src.secondaryArchetype } : {}),
          ...(src.strategy ? { strategy: src.strategy } : {}),
          ...(src.cards ? { fixedCardIds: src.cards.slice() } : {}),
          ...(src.includeCardIds?.length ? { includeCardIds: src.includeCardIds.slice() } : {}),
          ...(src.excludeCardIds?.length ? { excludeCardIds: src.excludeCardIds.slice() } : {}),
        });
      }
    }

    const overallCI = wilsonCI95(primary.p1Wins, primary.completed);
    const decidedFirst = primary.firstPlayerWins + primary.secondPlayerWins;
    const firstCI = wilsonCI95(primary.firstPlayerWins, decidedFirst);

    const archetypes = finalizeEntities(primary.archetypes);
    const strategies = finalizeEntities(primary.strategies);
    const matchupMatrix: MatchupSummaryRow[] = Array.from(primary.matchups.values())
      .map((mu) => {
        const ci = wilsonCI95(mu.p1Wins, mu.completed);
        const unbalancedFlag =
          !mu.isMirror && mu.completed >= 10 && Math.abs(ci.rate - 0.5) >= 0.2;
        return {
          matchupKey: mu.matchupKey,
          p1Key: mu.p1Key,
          p1Label: mu.p1Label,
          p2Key: mu.p2Key,
          p2Label: mu.p2Label,
          isMirror: mu.isMirror,
          completed: mu.completed,
          p1Wins: mu.p1Wins,
          p2Wins: mu.p2Wins,
          draws: mu.draws,
          incomplete: mu.incomplete,
          errors: mu.errors,
          p1WinRate: ci.rate,
          p1WinRateCI95: [ci.low, ci.high] as [number, number],
          avgTurns: mu.completed > 0 ? round2(mu.turnsSum / mu.completed) : 0,
          unbalancedFlag,
        };
      })
      .sort((a, b) => Math.abs(b.p1WinRate - 0.5) - Math.abs(a.p1WinRate - 0.5));

    const cardRows = finalizeCardRows(primary, cleanOv, primaryArmKind === 'experimental');
    const cardWrMap = new Map<number, number>();
    for (const r of cardRows) {
      if (r.deckWinRate !== null) cardWrMap.set(r.id, r.deckWinRate);
    }

    // Synergies
    const allPairs: SynergyPairRow[] = [];
    for (const [pk, p] of primary.pairs.entries()) {
      if (p.coDeckMatches < MIN_SYNERGY_SAMPLE) continue;
      const cardA = Math.floor(pk / 1000);
      const cardB = pk % 1000;
      const defA = getCard(cardA);
      const defB = getCard(cardB);
      const ci = wilsonCI95(p.coDeckWins, p.coDeckMatches);
      const wrA = cardWrMap.get(cardA) ?? 0.5;
      const wrB = cardWrMap.get(cardB) ?? 0.5;
      const expected = (wrA + wrB) / 2;
      const lift = round4(ci.rate - expected);
      const involvesHero = Boolean(defA.isHero || defB.isHero);
      allPairs.push({
        cardA,
        cardAName: defA.name,
        cardB,
        cardBName: defB.name,
        categories: `${defA.category}+${defB.category}`,
        involvesHero,
        coDeckMatches: p.coDeckMatches,
        coDeckWinRate: ci.rate,
        coDeckCI95: [ci.low, ci.high],
        liftVsExpected: lift,
        coFieldMatches: p.coFieldMatches,
        coFieldWinRate: p.coFieldMatches > 0 ? round4(p.coFieldWins / p.coFieldMatches) : null,
        sampleSufficient: p.coDeckMatches >= MIN_SAMPLE_MATCHES,
        note:
          p.coFieldMatches >= 4
            ? `Coexistiram simultaneamente em campo em ${p.coFieldMatches} partida(s).`
            : 'Correlação principalmente de co-presença no deck.',
      });
    }

    const topPairs = allPairs
      .slice()
      .sort((a, b) => b.liftVsExpected - a.liftVsExpected || b.coDeckWinRate - a.coDeckWinRate)
      .slice(0, 15);
    const weakPairs = allPairs
      .slice()
      .sort((a, b) => a.liftVsExpected - b.liftVsExpected || a.coDeckWinRate - b.coDeckWinRate)
      .slice(0, 10);
    const heroPairs = allPairs
      .filter((p) => p.involvesHero)
      .sort((a, b) => b.liftVsExpected - a.liftVsExpected || b.coDeckWinRate - a.coDeckWinRate)
      .slice(0, 12);

    // Tag synergy-dependent cards when strong lift pair exists with modest solo deck WR
    const synergyTagged = new Set<number>();
    for (const pair of topPairs) {
      if (pair.liftVsExpected >= 0.08 && pair.sampleSufficient) {
        synergyTagged.add(pair.cardA);
        synergyTagged.add(pair.cardB);
      }
    }
    for (const row of cardRows) {
      if (
        synergyTagged.has(row.id) &&
        row.deckWinRate !== null &&
        row.deckWinRate < 0.54 &&
        !row.diagnostics.includes('synergy_dependent')
      ) {
        row.diagnostics.push('synergy_dependent');
        row.diagnosticSummary.push('Apresenta lift elevado em par de sinergia observado (validar por ablação no Modo B).');
      }
    }

    const topTrios: SynergyGroupRow[] = Array.from(primary.trios.values())
      .filter((t) => t.matches >= Math.max(4, Math.floor(MIN_SYNERGY_SAMPLE * 0.75)))
      .map((t) => {
        const wr = round4(t.wins / t.matches);
        return {
          cardIds: [...t.cardIds],
          cardNames: t.cardIds.map((id) => getCard(id).name),
          matches: t.matches,
          winRate: wr,
          liftVsBaseline: round4(wr - 0.5),
        };
      })
      .sort((a, b) => b.winRate - a.winRate || b.matches - a.matches)
      .slice(0, 10);

    const archetypeCombos: ArchetypeComboRow[] = Array.from(primary.combos.values())
      .map((cb) => {
        const ci = wilsonCI95(cb.wins, cb.matches);
        return {
          comboKey: cb.comboKey,
          label: cb.label,
          matches: cb.matches,
          wins: cb.wins,
          winRate: ci.rate,
          winRateCI95: [ci.low, ci.high] as [number, number],
        };
      })
      .sort((a, b) => b.winRate - a.winRate || b.matches - a.matches);

    // AI bias summary
    let specificCount = 0;
    let partialCount = 0;
    let genericCount = 0;
    for (const r of cardRows) {
      if (r.aiCoverage === 'specific') specificCount += 1;
      else if (r.aiCoverage === 'partial') partialCount += 1;
      else genericCount += 1;
    }
    const skipMetricNote =
      'Classificação de "oportunidades ignoradas pela IA" desativada (indisponível) na versão 1.1.0: decideAiAction não expõe quais cartas foram efetivamente avaliadas nem distingue retenção tática de omissão heurística. Use as contagens factuais jogada, reciclada, alternativeNotChosen e passedWhileLegal.';
    const highestSkipRateCards: BalanceLabReport['aiBiasSummary']['highestSkipRateCards'] = [];

    // Paired A/B comparison
    const diffs = diffOverrides(cleanOv);
    let abComparison: ABComparisonReport | null = null;
    if (isAB) {
      let pairedCompleted = 0;
      let baseOnly = 0;
      let expOnly = 0;
      let identical = 0;
      let toP1 = 0;
      let toP2 = 0;
      let toDraw = 0;

      const allPairIndices = new Set<number>([
        ...this.pairBaselineOutcome.keys(),
        ...this.pairExperimentalOutcome.keys(),
      ]);
      for (const pi of allPairIndices) {
        const b = this.pairBaselineOutcome.get(pi);
        const e = this.pairExperimentalOutcome.get(pi);
        if (b !== undefined && e !== undefined) {
          pairedCompleted += 1;
          if (b === e) identical += 1;
          else if (e === 'player_win') toP1 += 1;
          else if (e === 'ai_win') toP2 += 1;
          else toDraw += 1;
        } else if (b !== undefined) {
          baseOnly += 1;
        } else if (e !== undefined) {
          expOnly += 1;
        }
      }

      const bArm = this.baseline;
      const eArm = this.experimental;
      const bN = bArm.completed;
      const eN = eArm.completed;

      const expCards = finalizeCardRows(eArm, cleanOv, true);
      const baseCardMap = new Map(cardRows.map((r) => [r.id, r]));
      const expCardMap = new Map(expCards.map((r) => [r.id, r]));
      const modifiedCardIds = new Set(diffs.map((d) => d.cardId));

      const toCardDelta = (id: number): ABCardDeltaRow => {
        const bc = baseCardMap.get(id)!;
        const ec = expCardMap.get(id)!;
        const bEff = bc.effectsResolved + bc.combatOutcomeChanged + bc.monstersPreserved;
        const eEff = ec.effectsResolved + ec.combatOutcomeChanged + ec.monstersPreserved;
        return {
          cardId: id,
          name: bc.name,
          baselinePlayed: bc.played,
          experimentalPlayed: ec.played,
          playedDiff: ec.played - bc.played,
          baselineDeckWR: bc.deckWinRate,
          experimentalDeckWR: ec.deckWinRate,
          deckWRDiff:
            bc.deckWinRate !== null && ec.deckWinRate !== null
              ? round4(ec.deckWinRate - bc.deckWinRate)
              : null,
          baselinePlayedWR: bc.playedWinRate,
          experimentalPlayedWR: ec.playedWinRate,
          playedWRDiff:
            bc.playedWinRate !== null && ec.playedWinRate !== null
              ? round4(ec.playedWinRate - bc.playedWinRate)
              : null,
          baselineEffective: bEff,
          experimentalEffective: eEff,
          effectiveDiff: eEff - bEff,
        };
      };

      const modifiedCardsDeltas = Array.from(modifiedCardIds)
        .sort((a, b) => a - b)
        .map(toCardDelta);

      const topShiftedCards = CARDS.map((c) => toCardDelta(c.id))
        .filter((d) => d.baselinePlayed + d.experimentalPlayed >= 4)
        .sort(
          (a, b) =>
            Math.abs(b.playedWRDiff ?? b.deckWRDiff ?? 0) -
              Math.abs(a.playedWRDiff ?? a.deckWRDiff ?? 0) ||
            Math.abs(b.playedDiff) - Math.abs(a.playedDiff)
        )
        .slice(0, 12);

      const archKeys = new Set([...bArm.archetypes.keys(), ...eArm.archetypes.keys()]);
      const archetypeDeltas: ABDeltaRow[] = Array.from(archKeys).map((k) => {
        const ba = bArm.archetypes.get(k);
        const ea = eArm.archetypes.get(k);
        const bn = ba?.completed ?? 0;
        const en = ea?.completed ?? 0;
        return makeDeltaRow(
          k,
          ARCHETYPE_DISPLAY_LABELS[k as Archetype] ?? k,
          bn,
          en,
          bn > 0 ? ba!.wins / bn : 0,
          en > 0 ? ea!.wins / en : 0
        );
      });

      const muKeys = new Set([...bArm.matchups.keys(), ...eArm.matchups.keys()]);
      const matchupDeltas: ABDeltaRow[] = Array.from(muKeys)
        .map((k) => {
          const bm = bArm.matchups.get(k);
          const em = eArm.matchups.get(k);
          const bn = bm?.completed ?? 0;
          const en = em?.completed ?? 0;
          const lbl = bm ? `${bm.p1Label} vs ${bm.p2Label}` : em ? `${em.p1Label} vs ${em.p2Label}` : k;
          return makeDeltaRow(
            k,
            lbl,
            bn,
            en,
            bn > 0 ? bm!.p1Wins / bn : 0,
            en > 0 ? em!.p1Wins / en : 0,
            10
          );
        })
        .sort((a, b) => Math.abs(b.absDiff) - Math.abs(a.absDiff))
        .slice(0, 20);

      const synergyDeltas: ABComparisonReport['synergyDeltas'] = [];
      for (const [pk, bp] of bArm.pairs.entries()) {
        const ep = eArm.pairs.get(pk);
        if (!ep) continue;
        const minN = Math.min(bp.coDeckMatches, ep.coDeckMatches);
        if (minN < MIN_SYNERGY_SAMPLE) continue;
        const bWr = bp.coDeckWins / bp.coDeckMatches;
        const eWr = ep.coDeckWins / ep.coDeckMatches;
        const diff = round4(eWr - bWr);
        if (Math.abs(diff) < 0.02) continue;
        const cardA = Math.floor(pk / 1000);
        const cardB = pk % 1000;
        synergyDeltas.push({
          pairLabel: `#${cardA} ${getCard(cardA).name} + #${cardB} ${getCard(cardB).name}`,
          cardA,
          cardB,
          baselineWR: round4(bWr),
          experimentalWR: round4(eWr),
          diff,
          minN,
        });
      }
      synergyDeltas.sort((a, b) => Math.abs(b.diff) - Math.abs(a.diff));

      abComparison = {
        pairedMatchesCompleted: pairedCompleted,
        baselineOnlyCompleted: baseOnly,
        experimentalOnlyCompleted: expOnly,
        identicalOutcomePairs: identical,
        flippedToP1Win: toP1,
        flippedToP2Win: toP2,
        flippedToDraw: toDraw,
        overall: {
          p1WinRate: makeDeltaRow('p1WinRate', 'Win rate P1', bN, eN, bN > 0 ? bArm.p1Wins / bN : 0, eN > 0 ? eArm.p1Wins / eN : 0),
          p2WinRate: makeDeltaRow('p2WinRate', 'Win rate P2', bN, eN, bN > 0 ? bArm.p2Wins / bN : 0, eN > 0 ? eArm.p2Wins / eN : 0),
          drawRate: makeDeltaRow('drawRate', 'Taxa de empate', bN, eN, bN > 0 ? bArm.draws / bN : 0, eN > 0 ? eArm.draws / eN : 0),
          avgTurns: makeDeltaRow('avgTurns', 'Média de turnos', bN, eN, bN > 0 ? bArm.turnsSum / bN : 0, eN > 0 ? eArm.turnsSum / eN : 0),
          avgP1RemainingPv: makeDeltaRow('avgP1Pv', 'PV final médio P1', bN, eN, bN > 0 ? bArm.p1PvSum / bN : 0, eN > 0 ? eArm.p1PvSum / eN : 0),
          avgP2RemainingPv: makeDeltaRow('avgP2Pv', 'PV final médio P2', bN, eN, bN > 0 ? bArm.p2PvSum / bN : 0, eN > 0 ? eArm.p2PvSum / eN : 0),
          avgMonstersDestroyed: makeDeltaRow('avgDestroyed', 'Invocações destruídas / partida', bN, eN, bN > 0 ? bArm.destroyedSum / bN : 0, eN > 0 ? eArm.destroyedSum / eN : 0),
          avgMonstersPreserved: makeDeltaRow('avgPreserved', 'Invocações preservadas / partida', bN, eN, bN > 0 ? bArm.preservedSum / bN : 0, eN > 0 ? eArm.preservedSum / eN : 0),
          avgResponsesPlayed: makeDeltaRow('avgResponses', 'Respostas ativadas / partida', bN, eN, bN > 0 ? bArm.responsesSum / bN : 0, eN > 0 ? eArm.responsesSum / eN : 0),
          avgSpellsPlayed: makeDeltaRow('avgSpells', 'Magias ativadas / partida', bN, eN, bN > 0 ? bArm.spellsSum / bN : 0, eN > 0 ? eArm.spellsSum / eN : 0),
        },
        archetypeDeltas,
        matchupDeltas,
        modifiedCardsDeltas,
        topShiftedCards,
        synergyDeltas: synergyDeltas.slice(0, 10),
        causalityWarning:
          pairedCompleted < MIN_AB_PAIRED_SAMPLE
            ? `Atenção: apenas ${pairedCompleted} par(es) concluído(s) (mínimo recomendado: ${MIN_AB_PAIRED_SAMPLE}). Mudanças pequenas podem refletir divergência de seed ou heurística da IA.`
            : 'Mesmo com pareamento de seeds idêntico, uma alteração pode desviar decisões da IA e a ordem de compras subsequentes; interprete diferenças considerando o viés da IA local e intervalos de confiança.',
      };
    }

    // Scenario summary (Mode C)
    let scenarioSummary: ScenarioResultSummary | null = null;
    if (config.mode === 'scenario') {
      const sc = config.scenario;
      const focusIds = sc.focusCardIds ?? [];
      scenarioSummary = {
        scenarioId: sc.id,
        scenarioName: sc.name,
        description: sc.description,
        runsCompleted: primary.completed,
        p1Wins: primary.p1Wins,
        p2Wins: primary.p2Wins,
        draws: primary.draws,
        incomplete: incompleteTotal,
        errors: errorTotal,
        avgTurnsElapsed:
          primary.completed > 0
            ? round2(Math.max(0, primary.turnsSum / primary.completed - sc.turnNumber))
            : 0,
        avgP1FinalPv: primary.completed > 0 ? round2(primary.p1PvSum / primary.completed) : sc.player.pv,
        avgP2FinalPv: primary.completed > 0 ? round2(primary.p2PvSum / primary.completed) : sc.ai.pv,
        focusCards: focusIds.map((id) => {
          const r = cardRows.find((cr) => cr.id === id);
          return {
            cardId: id,
            name: getCard(id).name,
            played: r?.played ?? 0,
            resolved: r?.effectsResolved ?? 0,
            respOpportunities: r?.responseMetrics?.legalOpportunities ?? 0,
            respActivated: r?.responseMetrics?.activated ?? 0,
            respChangedOutcome: r?.responseMetrics?.changedOutcome ?? 0,
            combatOutcomeChanged: r?.combatOutcomeChanged ?? 0,
          };
        }),
      };
    }

    // Structured alerts
    const alerts: DiagnosticAlert[] = [];
    if (errorTotal > 0 || incompleteTotal > 0) {
      alerts.push({
        severity: errorTotal > 0 ? 'high' : 'medium',
        kind: 'incomplete_or_errors',
        scope: 'global',
        targetId: 'execution',
        targetLabel: 'Execução da simulação',
        message: `${incompleteTotal} partida(s) incompleta(s) e ${errorTotal} erro(s) — excluídas dos empates e das taxas de vitória.`,
        evidence: `turnLimit=${this.incompleteByTurnLimit}, actionLimit=${this.incompleteByActionLimit}, noAction=${this.incompleteByNoAction}, invalidAction=${this.invalidActionErrors}, exception=${this.exceptionErrors}`,
      });
    }
    if (decidedFirst >= MIN_SAMPLE_MATCHES && Math.abs(firstCI.rate - 0.5) >= 0.08) {
      const pp = ((firstCI.rate - 0.5) * 100).toFixed(1);
      alerts.push({
        severity: Math.abs(firstCI.rate - 0.5) >= 0.14 ? 'high' : 'medium',
        kind: 'first_player_skew',
        scope: 'global',
        targetId: 'first_player',
        targetLabel: '1º vs 2º jogador',
        message: `Desequilíbrio detectado de ${Number(pp) > 0 ? '+' : ''}${pp} pp para quem começa (${(firstCI.rate * 100).toFixed(1)}%).`,
        evidence: `1º venceu ${primary.firstPlayerWins}/${decidedFirst} (IC95% ${(firstCI.low * 100).toFixed(1)}%–${(firstCI.high * 100).toFixed(1)}%).`,
      });
    }
    for (const ar of archetypes) {
      if (ar.matchesCompleted >= MIN_SAMPLE_MATCHES && (ar.winRate >= 0.58 || ar.winRate <= 0.42)) {
        alerts.push({
          severity: Math.abs(ar.winRate - 0.5) >= 0.14 ? 'high' : 'medium',
          kind: ar.winRate >= 0.58 ? 'possible_overpowered' : 'possible_underpowered',
          scope: 'archetype',
          targetId: ar.key,
          targetLabel: ar.label,
          message: `${ar.label} ${ar.winRate >= 0.58 ? 'acima' : 'abaixo'} da faixa esperada (${(ar.winRate * 100).toFixed(1)}%).`,
          evidence: `${ar.wins}V/${ar.losses}D/${ar.draws}E (n=${ar.matchesCompleted}, IC95% ${(ar.winRateCI95[0] * 100).toFixed(1)}%–${(ar.winRateCI95[1] * 100).toFixed(1)}%).`,
        });
      }
    }
    for (const st of strategies) {
      if (st.concentrationAlert && st.topDependencyCards?.[0]) {
        const top = st.topDependencyCards[0];
        alerts.push({
          severity: 'info',
          kind: 'strategy_dependency',
          scope: 'strategy',
          targetId: st.key,
          targetLabel: st.label,
          message: `Dependência concentrada em #${top.cardId} ${top.name} (+${(top.playWinRateDelta * 100).toFixed(1)} pp ao ser jogada).`,
          evidence: `Jogada em ${top.playedCount} de ${st.matchesCompleted} partidas.`,
        });
      }
    }
    for (const mu of matchupMatrix.filter((x) => x.unbalancedFlag).slice(0, 8)) {
      alerts.push({
        severity: Math.abs(mu.p1WinRate - 0.5) >= 0.3 ? 'high' : 'medium',
        kind: 'unbalanced_matchup',
        scope: 'matchup',
        targetId: mu.matchupKey,
        targetLabel: `${mu.p1Label} vs ${mu.p2Label}`,
        message: `Confronto muito assimétrico: ${mu.p1Label} com ${(mu.p1WinRate * 100).toFixed(1)}%.`,
        evidence: `${mu.p1Wins}–${mu.p2Wins}–${mu.draws} (n=${mu.completed}).`,
      });
    }
    for (const cr of cardRows) {
      if (cr.diagnostics.includes('possible_overpowered') || cr.diagnostics.includes('possible_underpowered')) {
        alerts.push({
          severity: 'medium',
          kind: cr.diagnostics.includes('possible_overpowered') ? 'possible_overpowered' : 'possible_underpowered',
          scope: 'card',
          targetId: String(cr.id),
          targetLabel: `#${cr.id} ${cr.name}`,
          message: cr.diagnosticSummary[0] ?? 'Desvio relevante de win rate em deck.',
          evidence: `n=${cr.decksIncluded}, jogada=${cr.played}, IA=${cr.aiCoverage}.`,
        });
      } else if (cr.diagnostics.includes('high_impact_low_deck_wr')) {
        alerts.push({
          severity: 'info',
          kind: 'high_impact_low_deck_wr',
          scope: 'card',
          targetId: String(cr.id),
          targetLabel: `#${cr.id} ${cr.name}`,
          message: `Alto impacto individual (+${((cr.playedWinRateDeltaVsDeck ?? 0) * 100).toFixed(1)} pp) em deck de baixa WR (${((cr.deckWinRate ?? 0) * 100).toFixed(1)}%).`,
          evidence: `nDeck=${cr.decksIncluded}, nJogada=${cr.played}.`,
        });
      }
    }

    const representativeSamples: RepresentativeMatchSample[] = [];
    if (this.fastestWin) representativeSamples.push(this.fastestWin);
    if (this.longestMatch) representativeSamples.push(this.longestMatch);
    if (this.closestPv) representativeSamples.push(this.closestPv.sample);
    if (this.highestResp) representativeSamples.push(this.highestResp);
    representativeSamples.push(...this.abFlipSamples.slice(0, 3));
    representativeSamples.push(...this.incompleteSamples.slice(0, 2));
    representativeSamples.push(...this.errorSamples.slice(0, 3));

    const limitations: string[] = [
      'Simulação executada 100% offline com a IA heurística local oficial (IA × IA), sem jogadores humanos.',
      'Inclusão no gerador de decks reflete os pesos de deckGenerator.ts e é reportada separadamente da força em partida.',
      'Sinergias em campo (v1.1.0) contabilizam apenas pares/trios presentes simultaneamente no mesmo estado de campo (no máx. 1× por partida/lado), não compatível com relatórios v1.0.0; representam correlação observada, utilize ablação no Modo B ou A/B para validar causalidade.',
      'Métrica de "oportunidades ignoradas pela IA" indisponível na v1.1.0 (aiSkippedOpportunities: null): alternativas não escolhidas são separadas em alternativeNotChosen e passadas legais em passedWhileLegal.',
      'Nenhum dado oficial (catálogo CARDS, starters, SaveData, pontos ou coleção) foi modificado.',
    ];
    if (cancelled) {
      limitations.unshift(
        `Relatório PARCIAL: execução cancelada pelo usuário após ${this.executed} de ${jobs.length} partidas planejadas.`
      );
    }

    return {
      meta: {
        reportId: `eo-bal-${config.mode}-${config.baseSeed}-${Date.now().toString(36)}`,
        generatedAt: new Date().toISOString(),
        reportSchemaVersion: REPORT_SCHEMA_VERSION,
        simulatorVersion: BALANCE_LAB_VERSION,
        gameVersion: GAME_VERSION_LABEL,
        catalogCount: CARDS.length,
        catalogFingerprint: computeCatalogFingerprint(),
        playableArchetypes: PLAYABLE_ARCHETYPES,
        offlineOnly: true,
        cancelled,
        durationMs: Math.round(durationMs),
      },
      config,
      seeds: {
        baseSeed: config.baseSeed,
        totalUniqueSeeds: this.seedsSeen.size,
        firstSeed: this.firstSeed,
        lastSeed: this.lastSeed,
        sampleSeeds: this.sampleSeeds,
      },
      decksAndConditions: Array.from(deckMap.values()),
      execution: {
        plannedMatches: jobs.length,
        executedMatches: this.executed,
        completedMatches: this.completed,
        incompleteMatches: incompleteTotal,
        incompleteByTurnLimit: this.incompleteByTurnLimit,
        incompleteByActionLimit: this.incompleteByActionLimit,
        incompleteByNoAction: this.incompleteByNoAction,
        errorMatches: errorTotal,
        invalidActionErrors: this.invalidActionErrors,
        exceptionErrors: this.exceptionErrors,
        isPartial: cancelled || this.executed < jobs.length,
      },
      overall: {
        primaryArm: primaryArmKind,
        completed: primary.completed,
        p1Wins: primary.p1Wins,
        p2Wins: primary.p2Wins,
        draws: primary.draws,
        p1WinRate: overallCI.rate,
        p1WinRateCI95: [overallCI.low, overallCI.high],
        avgTurns: primary.completed > 0 ? round2(primary.turnsSum / primary.completed) : 0,
        avgActions: primary.completed > 0 ? round2(primary.actionsSum / primary.completed) : 0,
        avgP1RemainingPv: primary.completed > 0 ? round2(primary.p1PvSum / primary.completed) : 0,
        avgP2RemainingPv: primary.completed > 0 ? round2(primary.p2PvSum / primary.completed) : 0,
        avgSpellsPerMatch: primary.completed > 0 ? round2(primary.spellsSum / primary.completed) : 0,
        avgResponsesPerMatch:
          primary.completed > 0 ? round2(primary.responsesSum / primary.completed) : 0,
        avgDestroyedPerMatch:
          primary.completed > 0 ? round2(primary.destroyedSum / primary.completed) : 0,
        avgPreservedPerMatch:
          primary.completed > 0 ? round2(primary.preservedSum / primary.completed) : 0,
      },
      firstPlayerAdvantage: {
        decidedMatches: decidedFirst,
        firstPlayerWins: primary.firstPlayerWins,
        secondPlayerWins: primary.secondPlayerWins,
        draws: primary.firstDraws,
        firstPlayerWinRate: firstCI.rate,
        firstPlayerWinRateCI95: [firstCI.low, firstCI.high],
        secondPlayerWinRate: decidedFirst > 0 ? round4(primary.secondPlayerWins / decidedFirst) : 0,
        diffPercentagePoints:
          decidedFirst > 0 ? round2((primary.firstPlayerWins / decidedFirst - 0.5) * 100) : 0,
        p1StartedCount: primary.p1StartedCount,
        p2StartedCount: primary.p2StartedCount,
      },
      archetypes,
      strategies,
      matchupMatrix,
      cards: cardRows,
      aiBiasSummary: {
        specificCount,
        partialCount,
        genericCount,
        skipMetricStatus: 'unavailable',
        skipMetricNote,
        knownHeuristicsNotes: KNOWN_AI_BIAS_NOTES,
        highestSkipRateCards,
      },
      synergies: {
        fieldCoexistenceMethod: 'simultaneous_state_once_per_match',
        minPairSample: MIN_SYNERGY_SAMPLE,
        correlationDisclaimer:
          'Sinergia observada indica correlação estatística entre co-presença/vitória, NÃO causalidade comprovada. Coexistência em campo (v1.1.0) exige presença simultânea no mesmo estado de campo (máx. 1× por partida).',
        topPairs,
        weakPairs,
        heroPairs,
        topTrios,
        archetypeCombos,
      },
      experimentalModifications: {
        active: Boolean(cleanOv),
        compareAB: isAB,
        count: diffs.length,
        diffs,
        officialCatalogPreserved: true,
      },
      abComparison,
      scenarioSummary,
      warningsAndDiagnostics: {
        limitations,
        alerts: alerts.slice(0, 40),
      },
      representativeSamples: representativeSamples.slice(0, 12),
    };
  }
}

/**
 * Single authoritative serializer used by BOTH "Baixar relatório JSON"
 * and "Copiar relatório completo" so both outputs are byte-for-byte identical UTF-8 JSON.
 */
export function serializeBalanceReport(report: BalanceLabReport): string {
  return JSON.stringify(report, null, 2);
}
