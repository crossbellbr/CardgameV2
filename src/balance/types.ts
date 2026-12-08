import { Archetype, CardCategory, CardClass, PlayableArchetype, Rarity } from '../data/cards';
import { OpponentDifficulty, OpponentStrategy } from '../engine/deckGenerator';
import { ColumnIndex, PlayerId, TurnPhase } from '../engine/types';
import { ExperimentDiffEntry, ExperimentOverrides } from './experimentRegistry';

export const BALANCE_LAB_VERSION = '1.1.0';
export const REPORT_SCHEMA_VERSION = '1.1.0';
export const GAME_VERSION_LABEL = 'Estrela Oca — Expansão 150/6 (GDD 1.0.3+)';

export type SimulationMode = 'audit' | 'controlled' | 'scenario';
export type AuditScope = 'archetypes' | 'strategies' | 'full';
export type AuditPreset = 'rapido' | 'padrao' | 'aprofundado' | 'manual';
export type FirstPlayerPolicy = 'alternate' | 'player' | 'ai' | 'random';
export type AiCoverageTier = 'specific' | 'partial' | 'generic';

export type DeckSourceKind = 'starter' | 'custom' | 'strategy' | 'experimental';

export interface DeckSourceSpec {
  kind: DeckSourceKind;
  id: string;
  label: string;
  /** Required for starter, custom, experimental. */
  cards?: number[];
  /** Required for strategy (generated deterministically per match seed). */
  strategy?: OpponentStrategy;
  difficulty?: OpponentDifficulty;
  primaryArchetype: Archetype;
  secondaryArchetype?: Archetype;
  /** Optional ablation test mutations (applied deterministically keeping deck 30 legal). */
  includeCardIds?: number[];
  excludeCardIds?: number[];
}

export interface ScenarioMonsterSlot {
  cardId: number;
  isReady: boolean;
  sawOpponentTurnStart?: boolean;
  hasAttackedThisTurn?: boolean;
  enteredByTransform?: boolean;
  transformedFromCardId?: number;
  transformConditionFulfilled?: boolean;
  attachedEquipmentCardIds?: number[];
  persistentModValue?: number;
  persistentModSourceCardId?: number;
  persistentModDuration?: 'permanent' | 'end_of_turn' | 'continuous' | 'equipment';
  combatModValue?: number;
  combatModSourceCardId?: number;
  suspendPositiveNextCombat?: boolean;
}

export interface ScenarioSpellSlot {
  cardId: number;
  counters?: number;
}

export interface ScenarioPlayerSpec {
  name: string;
  pv: number;
  hand: number[];
  deck: number[];
  discard: number[];
  monsters: [
    ScenarioMonsterSlot | null,
    ScenarioMonsterSlot | null,
    ScenarioMonsterSlot | null,
    ScenarioMonsterSlot | null,
  ];
  spells: [
    ScenarioSpellSlot | null,
    ScenarioSpellSlot | null,
    ScenarioSpellSlot | null,
    ScenarioSpellSlot | null,
  ];
  personalTurns?: number;
  normalSummonsUsed?: number;
  maxNormalSummons?: number;
  bonusActionUsed?: boolean;
  rockOfferingCharges?: number;
  movedAnyMonsterThisTurn?: boolean;
}

export interface ScenarioSpec {
  id: string;
  name: string;
  description: string;
  turnNumber: number;
  activePlayer: PlayerId;
  firstPlayer: PlayerId;
  phase: Extract<TurnPhase, 'action' | 'combat'>;
  player: ScenarioPlayerSpec;
  ai: ScenarioPlayerSpec;
  /** Optional focus card IDs highlighted in scenario results. */
  focusCardIds?: number[];
}

export interface ScenarioValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
  /** Non-blocking readiness tips (e.g., for testing a Response trigger). */
  notes: string[];
}

export interface MatchLimits {
  maxTurns: number;
  maxActions: number;
}

export interface AuditConfig {
  mode: 'audit';
  scope: AuditScope;
  preset: AuditPreset;
  matchesPerPair: number;
  includeStartersInFull: boolean;
  difficulty: OpponentDifficulty;
  baseSeed: number;
  limits: MatchLimits;
  useOverrides: boolean;
  compareAB: boolean;
  overrides?: ExperimentOverrides;
}

export interface ControlledConfig {
  mode: 'controlled';
  p1: DeckSourceSpec;
  p2: DeckSourceSpec;
  mirror: boolean;
  matchCount: number;
  firstPlayerPolicy: FirstPlayerPolicy;
  baseSeed: number;
  limits: MatchLimits;
  useOverrides: boolean;
  compareAB: boolean;
  overrides?: ExperimentOverrides;
}

export interface ScenarioRunConfig {
  mode: 'scenario';
  scenario: ScenarioSpec;
  matchCount: number;
  baseSeed: number;
  limits: MatchLimits;
  useOverrides: boolean;
  compareAB: boolean;
  overrides?: ExperimentOverrides;
}

export type SimulationConfig = AuditConfig | ControlledConfig | ScenarioRunConfig;

export type ArmVariant = 'baseline' | 'experimental';

export interface MatchJob {
  jobIndex: number;
  pairIndex: number;
  arm: ArmVariant;
  seed: number;
  deckSeedP1: number;
  deckSeedP2: number;
  forceFirstPlayer?: PlayerId;
  matchupKey: string;
  p1Source: DeckSourceSpec;
  p2Source: DeckSourceSpec;
  limits: MatchLimits;
  overrides?: ExperimentOverrides;
  scenario?: ScenarioSpec;
}

export type MatchTerminationStatus =
  | 'completed'
  | 'incomplete_turn_limit'
  | 'incomplete_action_limit'
  | 'incomplete_no_action'
  | 'error_invalid_action'
  | 'error_exception';

export interface MatchCardContribution {
  cardId: number;
  deckCopies: number;
  initialHand: number;
  drawn: number;
  reachedHand: number;
  turnsInHand: number;
  played: number;
  legalOpportunities: number;
  /** Times the card was legally playable in a turn/window, but another chosen action consumed the limit/target or ended eligibility. */
  alternativeNotChosen: number;
  /** Times the AI explicitly exited the Action Phase or passed a Response Window while this exact card remained strictly legal. */
  passedWhileLegal: number;
  /** Disabled (null) in v1.1.0: decideAiAction does not expose internal deliberation to distinguish tactical hold from AI oversight. */
  aiSkippedOpportunities: number | null;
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
  // Response-specific
  respInHand: number;
  respCompatibleEvents: number;
  respLegalOpportunities: number;
  respActivated: number;
  respPassed: number;
  respChangedOutcome: number;
  // Invocation-specific
  invEntered: number;
  invEnteredByTransform: number;
  invSurvivedEnd: number;
  invTurnsOnField: number;
  invAttacks: number;
  invCombats: number;
  invDestroyedCombat: number;
  invDestroyedEffect: number;
  invSacrificed: number;
  // Spell-specific
  spellActivated: number;
  spellResolved: number;
  spellValidTargetOpps: number;
  spellEffective: number;
}

export interface SingleMatchTelemetry {
  jobIndex: number;
  pairIndex: number;
  arm: ArmVariant;
  seed: number;
  matchupKey: string;
  firstPlayer: PlayerId;
  status: MatchTerminationStatus;
  outcome: 'player_win' | 'ai_win' | 'draw' | null;
  outcomeReason: string | null;
  errorMessage?: string;
  errorTurn?: number;
  errorPhase?: TurnPhase;
  errorActionType?: string;
  turns: number;
  actions: number;
  p1Label: string;
  p2Label: string;
  p1Key: string;
  p2Key: string;
  p1Archetype: Archetype;
  p2Archetype: Archetype;
  p1SecondaryArchetype?: Archetype;
  p2SecondaryArchetype?: Archetype;
  p1WasGenerated: boolean;
  p2WasGenerated: boolean;
  p1FinalPv: number;
  p2FinalPv: number;
  p1DeckCardIds: number[];
  p2DeckCardIds: number[];
  p1DestroyedOpp: number;
  p2DestroyedOpp: number;
  p1Preserved: number;
  p2Preserved: number;
  p1DamageDealt: number;
  p2DamageDealt: number;
  p1ResponsesPlayed: number;
  p2ResponsesPlayed: number;
  p1SpellsPlayed: number;
  p2SpellsPlayed: number;
  /** Compact list of non-zero per-card stats per side. */
  p1Cards: MatchCardContribution[];
  p2Cards: MatchCardContribution[];
  /** Distinct sorted card ID pairs [a, b] (a < b) that coexisted simultaneously on field at least once (max once per match per side). */
  p1FieldCoexistingPairs: Array<[number, number]>;
  p2FieldCoexistingPairs: Array<[number, number]>;
  /** Distinct sorted card ID trios [a, b, c] (a < b < c) that coexisted simultaneously on field at least once (max once per match per side). */
  p1FieldCoexistingTrios: Array<[number, number, number]>;
  p2FieldCoexistingTrios: Array<[number, number, number]>;
}

export interface ConfidenceInterval {
  rate: number;
  low: number;
  high: number;
  n: number;
}

export interface EntityPerformanceRow {
  key: string;
  label: string;
  kind: 'archetype' | 'strategy' | 'starter' | 'custom' | 'experimental';
  archetype: Archetype;
  secondaryArchetype?: Archetype;
  matchesCompleted: number;
  wins: number;
  losses: number;
  draws: number;
  incomplete: number;
  errors: number;
  winRate: number;
  winRateCI95: [number, number];
  avgTurns: number;
  avgRemainingPv: number;
  avgOppRemainingPv: number;
  firstPlayerWins: number;
  firstPlayerMatches: number;
  secondPlayerWins: number;
  secondPlayerMatches: number;
  /** Top-3 cards driving deck winrate concentration (for dependency alert). */
  topDependencyCards?: Array<{ cardId: number; name: string; playWinRateDelta: number; playedCount: number }>;
  concentrationAlert?: boolean;
}

export interface MatchupSummaryRow {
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
  p1WinRate: number;
  p1WinRateCI95: [number, number];
  avgTurns: number;
  unbalancedFlag: boolean;
}

export type DiagnosticKind =
  | 'possible_overpowered'
  | 'possible_underpowered'
  | 'low_utilization'
  | 'low_opportunity'
  | 'synergy_dependent'
  | 'insufficient_sample'
  | 'possible_ai_bias'
  | 'generator_underpicked'
  | 'generator_overpicked'
  | 'high_impact_low_deck_wr'
  | 'unbalanced_matchup'
  | 'first_player_skew'
  | 'incomplete_or_errors'
  | 'strategy_dependency';

export interface DiagnosticAlert {
  severity: 'high' | 'medium' | 'info';
  kind: DiagnosticKind;
  scope: 'global' | 'archetype' | 'strategy' | 'matchup' | 'card' | 'synergy';
  targetId: string;
  targetLabel: string;
  message: string;
  evidence: string;
}

export interface CardReportRow {
  id: number;
  name: string;
  archetype: Archetype;
  category: CardCategory;
  cardClass?: CardClass;
  rarity: Rarity;
  baseAtk: number | null;
  experimentalBaseAtk: number | null;
  isHero: boolean;
  isEquipment: boolean;
  // Separate generator selection metrics (NEVER conflate with card strength!)
  generatorDecksObserved: number;
  generatorDecksIncluded: number;
  generatorTotalCopies: number;
  generatorInclusionRate: number;
  // Presence across ALL deck appearances (completed matches)
  decksIncluded: number;
  totalDeckCopies: number;
  deckInclusionRate: number;
  deckWinRate: number | null;
  deckWinRateCI95: [number, number] | null;
  // Acquisition
  initialHand: number;
  drawn: number;
  reachedHand: number;
  avgTurnsInHand: number;
  handWinRate: number | null;
  // Utilization
  played: number;
  playRateWhenInHand: number | null;
  playedWinRate: number | null;
  playedWinRateDeltaVsDeck: number | null;
  legalOpportunities: number;
  /** Times legally available during a turn/window, then superseded by another chosen play (summon cap, occupied slot, consumed target). */
  alternativeNotChosen: number;
  /** Times still strictly legal when the AI exited Action Phase or passed a Response Window (may reflect tactical hold, NOT automatically an AI error). */
  passedWhileLegal: number;
  /** Unavailable (null) in schema 1.1.0: cannot reliably separate tactical hold from unconsidered cards in decideAiAction. */
  aiSkippedOpportunities: number | null;
  unusedAtEnd: number;
  effectsResolved: number;
  recycled: number;
  // Effectiveness
  pvHealed: number;
  pvDamageDealt: number;
  cardsDrawnOrFetched: number;
  modsApplied: number;
  modsRemoved: number;
  monstersDestroyed: number;
  monstersPreserved: number;
  noRelevantEffect: number;
  combatOutcomeChanged: number;
  // Dedicated category blocks
  responseMetrics?: {
    inHand: number;
    compatibleEvents: number;
    legalOpportunities: number;
    activated: number;
    passed: number;
    activationRateWhenLegal: number | null;
    changedOutcome: number;
    outcomeChangeRate: number | null;
  };
  invocationMetrics?: {
    entered: number;
    enteredByTransform: number;
    survivedEnd: number;
    survivalRate: number | null;
    avgTurnsOnField: number;
    attacks: number;
    combats: number;
    destroyedCombat: number;
    destroyedEffect: number;
    sacrificed: number;
  };
  spellMetrics?: {
    activated: number;
    resolved: number;
    validTargetOpps: number;
    effective: number;
    effectiveRate: number | null;
    recycled: number;
  };
  // AI Coverage diagnostics
  aiCoverage: AiCoverageTier;
  aiCoverageNote: string;
  // Explainable diagnostic tags (NOT an arbitrary power score!)
  diagnostics: DiagnosticKind[];
  diagnosticSummary: string[];
}

export interface SynergyPairRow {
  cardA: number;
  cardAName: string;
  cardB: number;
  cardBName: string;
  categories: string;
  involvesHero: boolean;
  coDeckMatches: number;
  coDeckWinRate: number;
  coDeckCI95: [number, number];
  /** Win rate of A+B minus average of individual deck win rates. */
  liftVsExpected: number;
  coFieldMatches: number;
  coFieldWinRate: number | null;
  sampleSufficient: boolean;
  note: string;
}

export interface SynergyGroupRow {
  cardIds: number[];
  cardNames: string[];
  matches: number;
  winRate: number;
  liftVsBaseline: number;
}

export interface ArchetypeComboRow {
  comboKey: string;
  label: string;
  matches: number;
  wins: number;
  winRate: number;
  winRateCI95: [number, number];
}

export interface ABDeltaRow {
  key: string;
  label: string;
  baselineN: number;
  experimentalN: number;
  baselineValue: number;
  experimentalValue: number;
  absDiff: number;
  pctDiff: number | null;
  sampleSufficient: boolean;
}

export interface ABCardDeltaRow {
  cardId: number;
  name: string;
  baselinePlayed: number;
  experimentalPlayed: number;
  playedDiff: number;
  baselineDeckWR: number | null;
  experimentalDeckWR: number | null;
  deckWRDiff: number | null;
  baselinePlayedWR: number | null;
  experimentalPlayedWR: number | null;
  playedWRDiff: number | null;
  baselineEffective: number;
  experimentalEffective: number;
  effectiveDiff: number;
}

export interface ABComparisonReport {
  pairedMatchesCompleted: number;
  baselineOnlyCompleted: number;
  experimentalOnlyCompleted: number;
  identicalOutcomePairs: number;
  flippedToP1Win: number;
  flippedToP2Win: number;
  flippedToDraw: number;
  overall: {
    p1WinRate: ABDeltaRow;
    p2WinRate: ABDeltaRow;
    drawRate: ABDeltaRow;
    avgTurns: ABDeltaRow;
    avgP1RemainingPv: ABDeltaRow;
    avgP2RemainingPv: ABDeltaRow;
    avgMonstersDestroyed: ABDeltaRow;
    avgMonstersPreserved: ABDeltaRow;
    avgResponsesPlayed: ABDeltaRow;
    avgSpellsPlayed: ABDeltaRow;
  };
  archetypeDeltas: ABDeltaRow[];
  matchupDeltas: ABDeltaRow[];
  modifiedCardsDeltas: ABCardDeltaRow[];
  topShiftedCards: ABCardDeltaRow[];
  synergyDeltas: Array<{
    pairLabel: string;
    cardA: number;
    cardB: number;
    baselineWR: number;
    experimentalWR: number;
    diff: number;
    minN: number;
  }>;
  causalityWarning: string;
}

export interface ScenarioResultSummary {
  scenarioId: string;
  scenarioName: string;
  description: string;
  runsCompleted: number;
  p1Wins: number;
  p2Wins: number;
  draws: number;
  incomplete: number;
  errors: number;
  avgTurnsElapsed: number;
  avgP1FinalPv: number;
  avgP2FinalPv: number;
  focusCards: Array<{
    cardId: number;
    name: string;
    played: number;
    resolved: number;
    respOpportunities: number;
    respActivated: number;
    respChangedOutcome: number;
    combatOutcomeChanged: number;
  }>;
}

export interface RepresentativeMatchSample {
  tag: 'fastest_win' | 'longest_match' | 'closest_pv' | 'incomplete' | 'error' | 'ab_flip' | 'high_response';
  arm: ArmVariant;
  seed: number;
  pairIndex: number;
  matchup: string;
  firstPlayer: PlayerId;
  status: MatchTerminationStatus;
  outcome: 'player_win' | 'ai_win' | 'draw' | null;
  reason: string | null;
  turns: number;
  actions: number;
  p1Pv: number;
  p2Pv: number;
  responsesPlayed: number;
  errorMessage?: string;
}

export interface BalanceLabReport {
  meta: {
    reportId: string;
    generatedAt: string;
    reportSchemaVersion: string;
    simulatorVersion: string;
    gameVersion: string;
    catalogCount: number;
    catalogFingerprint: string;
    playableArchetypes: PlayableArchetype[];
    offlineOnly: true;
    cancelled: boolean;
    durationMs: number;
  };
  config: SimulationConfig;
  seeds: {
    baseSeed: number;
    totalUniqueSeeds: number;
    firstSeed: number | null;
    lastSeed: number | null;
    sampleSeeds: number[];
  };
  decksAndConditions: Array<{
    key: string;
    label: string;
    kind: DeckSourceKind;
    archetype: Archetype;
    secondaryArchetype?: Archetype;
    strategy?: OpponentStrategy;
    fixedCardIds?: number[];
    includeCardIds?: number[];
    excludeCardIds?: number[];
  }>;
  execution: {
    plannedMatches: number;
    executedMatches: number;
    completedMatches: number;
    incompleteMatches: number;
    incompleteByTurnLimit: number;
    incompleteByActionLimit: number;
    incompleteByNoAction: number;
    errorMatches: number;
    invalidActionErrors: number;
    exceptionErrors: number;
    isPartial: boolean;
  };
  overall: {
    /** Primary view arm ('experimental' when useOverrides && !compareAB, else 'baseline'). */
    primaryArm: ArmVariant;
    completed: number;
    p1Wins: number;
    p2Wins: number;
    draws: number;
    p1WinRate: number;
    p1WinRateCI95: [number, number];
    avgTurns: number;
    avgActions: number;
    avgP1RemainingPv: number;
    avgP2RemainingPv: number;
    avgSpellsPerMatch: number;
    avgResponsesPerMatch: number;
    avgDestroyedPerMatch: number;
    avgPreservedPerMatch: number;
  };
  firstPlayerAdvantage: {
    decidedMatches: number;
    firstPlayerWins: number;
    secondPlayerWins: number;
    draws: number;
    firstPlayerWinRate: number;
    firstPlayerWinRateCI95: [number, number];
    secondPlayerWinRate: number;
    diffPercentagePoints: number;
    p1StartedCount: number;
    p2StartedCount: number;
  };
  archetypes: EntityPerformanceRow[];
  strategies: EntityPerformanceRow[];
  matchupMatrix: MatchupSummaryRow[];
  /** Always contains all 150 official catalog cards. */
  cards: CardReportRow[];
  aiBiasSummary: {
    specificCount: number;
    partialCount: number;
    genericCount: number;
    skipMetricStatus: 'unavailable';
    skipMetricNote: string;
    knownHeuristicsNotes: string[];
    highestSkipRateCards: Array<{
      cardId: number;
      name: string;
      legalOpportunities: number;
      aiSkipped: number;
      skipRate: number;
      aiCoverage: AiCoverageTier;
    }>;
  };
  synergies: {
    fieldCoexistenceMethod: 'simultaneous_state_once_per_match';
    minPairSample: number;
    correlationDisclaimer: string;
    topPairs: SynergyPairRow[];
    weakPairs: SynergyPairRow[];
    heroPairs: SynergyPairRow[];
    topTrios: SynergyGroupRow[];
    archetypeCombos: ArchetypeComboRow[];
  };
  experimentalModifications: {
    active: boolean;
    compareAB: boolean;
    count: number;
    diffs: ExperimentDiffEntry[];
    officialCatalogPreserved: true;
  };
  abComparison: ABComparisonReport | null;
  scenarioSummary: ScenarioResultSummary | null;
  warningsAndDiagnostics: {
    limitations: string[];
    alerts: DiagnosticAlert[];
  };
  representativeSamples: RepresentativeMatchSample[];
}

export interface SimulationProgress {
  running: boolean;
  cancelled: boolean;
  planned: number;
  completed: number;
  incomplete: number;
  errors: number;
  processed: number;
  percent: number;
  elapsedMs: number;
  etaMs: number | null;
}

export type WorkerInMessage =
  | { type: 'start'; runId: string; jobs: MatchJob[]; batchSize?: number }
  | { type: 'cancel'; runId: string };

export type WorkerOutMessage =
  | { type: 'batch'; runId: string; results: SingleMatchTelemetry[] }
  | { type: 'done'; runId: string; cancelled: boolean; durationMs: number }
  | { type: 'fatal'; runId: string; error: string };
