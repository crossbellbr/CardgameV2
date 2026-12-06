import { Archetype } from '../data/cards';
import {
  ALL_OPPONENT_STRATEGIES,
  createSeededRng,
  deriveSeed,
  GeneratedOpponent,
  generateOpponentDeck,
  OpponentDifficulty,
  OpponentStrategy,
} from './deckGenerator';
import { validateDeck } from './economy';

export const ROGUELIKE_TOTAL_STAGES = 5;
export const ROGUELIKE_COMPLETION_BONUS = 100;

export type RoguelikeNodeStatus =
  | 'locked'
  | 'available'
  | 'active'
  | 'completed'
  | 'skipped'
  | 'failed';

export interface RoguelikeNode {
  id: string;
  stage: 1 | 2 | 3 | 4 | 5;
  lane: number; // Vertical lane 0..2 within stage for clean branching layout
  totalLanes: number;
  isBoss: boolean;
  label: string;
  nextIds: string[];
  status: RoguelikeNodeStatus;
  opponent: GeneratedOpponent;
  completedMatchId?: string;
}

export type RoguelikeRunStatus = 'in_progress' | 'completed' | 'failed';

export interface RoguelikeRunState {
  runId: string;
  seed: number;
  startedAt: string;
  updatedAt: string;
  finishedAt?: string;
  status: RoguelikeRunStatus;
  playerDeckId: string;
  playerDeckName: string;
  currentStage: number; // 1..5
  activeNodeId: string | null;
  completedNodeIds: string[];
  failedNodeId: string | null;
  lastOutcome?: 'win' | 'loss' | 'draw' | 'forfeit';
  rewardClaimed: boolean;
  bonusPointsAwarded: number;
  nodes: RoguelikeNode[];
}

export interface RoguelikeRunSummary {
  runId: string;
  finishedAt: string;
  status: 'completed' | 'failed';
  stagesCleared: number;
  playerDeckName: string;
  bonusPointsAwarded: number;
  lastOpponentName?: string;
}

export interface RoguelikeBattleResolution {
  nextRun: RoguelikeRunState;
  bonusAwarded: number;
  newlyClaimedRunId: string | null;
  alreadyResolved: boolean;
}

const STAGE_LABELS: Record<1 | 2 | 3 | 4 | 5, string[]> = {
  1: ['Portão das Cinzas'],
  2: ['Corredor de Ferro', 'Fenda Fumegante', 'Senda da Névoa'],
  3: ['Forja Abandonada', 'Clareira da Seiva', 'Arco de Basalto'],
  4: ['Câmara dos Selos', 'Bastião do Elo'],
  5: ['Coração da Estrela Oca'],
};

const VALID_STRATEGIES = new Set<string>(ALL_OPPONENT_STRATEGIES);
const VALID_ARCHETYPES = new Set<string>([
  'ferruneos',
  'vigilia',
  'orun',
  'miriades',
  'companhia',
  'seiva',
  'independent',
]);

/**
 * Creates a fresh finite 5-stage branching Roguelike run ("Jornada da Estrela Oca").
 * Structure: 1 -> (2 or 3) -> 3 -> 2 -> 1 Boss. Every node is reachable and leads to the Boss.
 */
export function createRoguelikeRun(
  playerDeckId: string,
  playerDeckName: string,
  seed?: number
): RoguelikeRunState {
  const baseSeed =
    seed !== undefined
      ? seed >>> 0
      : ((Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0) || 42071;
  const rng = createSeededRng(baseSeed);
  const now = new Date().toISOString();

  const stage2Count = rng() < 0.35 ? 2 : 3;
  const layout: Array<{ stage: 1 | 2 | 3 | 4 | 5; count: number; diff: OpponentDifficulty }> = [
    { stage: 1, count: 1, diff: 1 },
    { stage: 2, count: stage2Count, diff: 2 },
    { stage: 3, count: 3, diff: 3 },
    { stage: 4, count: 2, diff: 4 },
    { stage: 5, count: 1, diff: 5 },
  ];

  const usedNames = new Set<string>();
  const stageNodeIds: Record<number, string[]> = {};
  const nodes: RoguelikeNode[] = [];
  let salt = 1;

  for (const row of layout) {
    const ids: string[] = [];
    const stageUsedStrategies = new Set<OpponentStrategy>();

    for (let lane = 0; lane < row.count; lane++) {
      const id = `s${row.stage}-n${lane}`;
      ids.push(id);

      // Prefer distinct strategies within the same stage so branching choices feel genuinely tactical
      const candidateStrategies = ALL_OPPONENT_STRATEGIES.filter(
        (s) => !stageUsedStrategies.has(s) && (row.stage >= 3 || s !== 'tri_risk')
      );
      const chosenStrategy =
        candidateStrategies[Math.floor(rng() * candidateStrategies.length) % candidateStrategies.length];
      stageUsedStrategies.add(chosenStrategy);

      const oppSeed = deriveSeed(baseSeed, salt++);
      const opponent = generateOpponentDeck({
        seed: oppSeed,
        difficulty: row.diff,
        strategy: chosenStrategy,
        isBoss: row.stage === 5,
        excludeNames: usedNames,
      });
      usedNames.add(opponent.name);

      const labelPool = STAGE_LABELS[row.stage];
      const label = labelPool[lane % labelPool.length];

      nodes.push({
        id,
        stage: row.stage,
        lane,
        totalLanes: row.count,
        isBoss: row.stage === 5,
        label,
        nextIds: [],
        status: row.stage === 1 ? 'available' : 'locked',
        opponent,
      });
    }
    stageNodeIds[row.stage] = ids;
  }

  const byId = new Map(nodes.map((n) => [n.id, n]));

  // Wire clean forward branching edges (guaranteed reachability & convergence to Boss)
  // Stage 1 -> all Stage 2 nodes
  byId.get('s1-n0')!.nextIds = [...stageNodeIds[2]];

  // Stage 2 -> Stage 3
  if (stage2Count === 2) {
    byId.get('s2-n0')!.nextIds = ['s3-n0', 's3-n1'];
    byId.get('s2-n1')!.nextIds = ['s3-n1', 's3-n2'];
  } else {
    byId.get('s2-n0')!.nextIds = rng() < 0.5 ? ['s3-n0', 's3-n1'] : ['s3-n0'];
    byId.get('s2-n1')!.nextIds = ['s3-n0', 's3-n1', 's3-n2'].filter(
      (id, idx) => idx === 1 || rng() < 0.65
    );
    if (byId.get('s2-n1')!.nextIds.length < 2) {
      byId.get('s2-n1')!.nextIds = ['s3-n1', rng() < 0.5 ? 's3-n0' : 's3-n2'];
    }
    byId.get('s2-n2')!.nextIds = rng() < 0.5 ? ['s3-n1', 's3-n2'] : ['s3-n2'];
  }
  // Ensure every Stage 3 node has >= 1 incoming edge
  for (let i = 0; i < 3; i++) {
    const target = `s3-n${i}`;
    const hasIncoming = stageNodeIds[2].some((src) => byId.get(src)!.nextIds.includes(target));
    if (!hasIncoming) {
      const src = stageNodeIds[2][Math.min(i, stage2Count - 1)];
      byId.get(src)!.nextIds.push(target);
    }
  }

  // Stage 3 -> Stage 4
  byId.get('s3-n0')!.nextIds = ['s4-n0'];
  byId.get('s3-n1')!.nextIds = ['s4-n0', 's4-n1'];
  byId.get('s3-n2')!.nextIds = ['s4-n1'];

  // Stage 4 -> Stage 5 Boss
  byId.get('s4-n0')!.nextIds = ['s5-n0'];
  byId.get('s4-n1')!.nextIds = ['s5-n0'];

  // Sort nextIds deterministically
  for (const n of nodes) {
    n.nextIds = Array.from(new Set(n.nextIds)).sort();
  }

  return {
    runId: `run-${baseSeed.toString(36)}-${Math.floor(rng() * 1e6).toString(36)}`,
    seed: baseSeed,
    startedAt: now,
    updatedAt: now,
    status: 'in_progress',
    playerDeckId,
    playerDeckName,
    currentStage: 1,
    activeNodeId: null,
    completedNodeIds: [],
    failedNodeId: null,
    rewardClaimed: false,
    bonusPointsAwarded: 0,
    nodes,
  };
}

export function getAvailableNodeIds(run: RoguelikeRunState): string[] {
  if (run.status !== 'in_progress') return [];
  return run.nodes
    .filter((n) => n.status === 'available' || n.status === 'active')
    .map((n) => n.id);
}

export function canStartRoguelikeNode(run: RoguelikeRunState, nodeId: string): boolean {
  if (run.status !== 'in_progress') return false;
  const node = run.nodes.find((n) => n.id === nodeId);
  if (!node) return false;
  return node.status === 'available' || node.status === 'active';
}

export function markRoguelikeNodeActive(
  run: RoguelikeRunState,
  nodeId: string
): RoguelikeRunState {
  if (!canStartRoguelikeNode(run, nodeId)) return run;
  const now = new Date().toISOString();
  return {
    ...run,
    updatedAt: now,
    activeNodeId: nodeId,
    nodes: run.nodes.map((n) => {
      if (n.id === nodeId) return { ...n, status: 'active' };
      if (n.status === 'active') return { ...n, status: 'available' };
      return n;
    }),
  };
}

/**
 * Resolves a completed Roguelike encounter strictly idempotently.
 * - Victory unlocks connected next-stage nodes; clearing Stage 5 ends the run as 'completed'
 *   and awards +100 Pontos bonus ONCE (guarded by both run.rewardClaimed and claimedRunIds).
 * - Loss, draw, or forfeit immediately terminates the run as 'failed' with 0 bonus.
 */
export function resolveRoguelikeBattle(
  run: RoguelikeRunState,
  nodeId: string,
  outcome: 'win' | 'loss' | 'draw' | 'forfeit',
  matchId: string,
  claimedRunIds: ReadonlyArray<string> = []
): RoguelikeBattleResolution {
  // Idempotency guard: finished run or already resolved node/match cannot grant bonus or reopen
  if (run.status !== 'in_progress') {
    return { nextRun: run, bonusAwarded: 0, newlyClaimedRunId: null, alreadyResolved: true };
  }
  const target = run.nodes.find((n) => n.id === nodeId);
  if (
    !target ||
    run.completedNodeIds.includes(nodeId) ||
    target.status === 'completed' ||
    target.status === 'failed' ||
    target.status === 'locked' ||
    target.status === 'skipped' ||
    (target.completedMatchId && target.completedMatchId === matchId)
  ) {
    return { nextRun: run, bonusAwarded: 0, newlyClaimedRunId: null, alreadyResolved: true };
  }

  const now = new Date().toISOString();

  if (outcome !== 'win') {
    const failedNodes = run.nodes.map((n): RoguelikeNode => {
      if (n.id === nodeId) {
        return { ...n, status: 'failed', completedMatchId: matchId };
      }
      if (n.status === 'available' || n.status === 'active') {
        return { ...n, status: 'locked' };
      }
      return n;
    });

    return {
      nextRun: {
        ...run,
        updatedAt: now,
        finishedAt: now,
        status: 'failed',
        activeNodeId: null,
        failedNodeId: nodeId,
        lastOutcome: outcome,
        nodes: failedNodes,
      },
      bonusAwarded: 0,
      newlyClaimedRunId: null,
      alreadyResolved: false,
    };
  }

  // Victory!
  const completedNodeIds = [...run.completedNodeIds, nodeId];
  const isFinalClear = target.stage === ROGUELIKE_TOTAL_STAGES;

  if (isFinalClear) {
    const alreadyClaimed = run.rewardClaimed || claimedRunIds.includes(run.runId);
    const bonusAwarded = alreadyClaimed ? 0 : ROGUELIKE_COMPLETION_BONUS;

    const doneNodes = run.nodes.map((n): RoguelikeNode => {
      if (n.id === nodeId) {
        return { ...n, status: 'completed', completedMatchId: matchId };
      }
      if (n.stage === target.stage && n.status === 'available') {
        return { ...n, status: 'skipped' };
      }
      return n;
    });

    return {
      nextRun: {
        ...run,
        updatedAt: now,
        finishedAt: now,
        status: 'completed',
        currentStage: ROGUELIKE_TOTAL_STAGES,
        activeNodeId: null,
        completedNodeIds,
        lastOutcome: 'win',
        rewardClaimed: true,
        bonusPointsAwarded: run.bonusPointsAwarded + bonusAwarded,
        nodes: doneNodes,
      },
      bonusAwarded,
      newlyClaimedRunId: bonusAwarded > 0 ? run.runId : null,
      alreadyResolved: false,
    };
  }

  const unlockedSet = new Set(target.nextIds);
  const nextNodes = run.nodes.map((n): RoguelikeNode => {
    if (n.id === nodeId) {
      return { ...n, status: 'completed', completedMatchId: matchId };
    }
    if (n.stage === target.stage && (n.status === 'available' || n.status === 'active')) {
      return { ...n, status: 'skipped' };
    }
    if (unlockedSet.has(n.id) && n.status === 'locked') {
      return { ...n, status: 'available' };
    }
    return n;
  });

  return {
    nextRun: {
      ...run,
      updatedAt: now,
      currentStage: Math.min(ROGUELIKE_TOTAL_STAGES, target.stage + 1),
      activeNodeId: null,
      completedNodeIds,
      lastOutcome: 'win',
      nodes: nextNodes,
    },
    bonusAwarded: 0,
    newlyClaimedRunId: null,
    alreadyResolved: false,
  };
}

/** Checks that every node in the generated DAG is reachable from s1-n0 and can reach s5-n0. */
export function verifyRoguelikeDag(run: RoguelikeRunState): boolean {
  const byId = new Map(run.nodes.map((n) => [n.id, n]));
  const start = byId.get('s1-n0');
  const boss = byId.get('s5-n0');
  if (!start || !boss) return false;

  // Forward BFS
  const forward = new Set<string>();
  const q = [start.id];
  while (q.length > 0) {
    const cur = q.shift()!;
    if (forward.has(cur)) continue;
    forward.add(cur);
    const node = byId.get(cur);
    if (!node) return false;
    for (const nxt of node.nextIds) {
      const nxtNode = byId.get(nxt);
      if (!nxtNode || nxtNode.stage !== node.stage + 1) return false;
      q.push(nxt);
    }
  }
  if (forward.size !== run.nodes.length) return false;

  // Backward reachability to boss
  const canReachBoss = new Set<string>([boss.id]);
  for (let stage = 4; stage >= 1; stage--) {
    for (const n of run.nodes.filter((x) => x.stage === stage)) {
      if (n.nextIds.some((id) => canReachBoss.has(id))) {
        canReachBoss.add(n.id);
      }
    }
  }
  return canReachBoss.size === run.nodes.length;
}

/** Validates and sanitizes a persisted or imported Roguelike run safely. */
export function sanitizeRoguelikeRun(raw: unknown): RoguelikeRunState | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  if (
    typeof r.runId !== 'string' ||
    !r.runId.trim() ||
    typeof r.seed !== 'number' ||
    !Number.isFinite(r.seed) ||
    !Array.isArray(r.nodes) ||
    r.nodes.length < 5
  ) {
    return null;
  }
  const status: RoguelikeRunStatus =
    r.status === 'completed' || r.status === 'failed' || r.status === 'in_progress'
      ? r.status
      : 'in_progress';

  const validStatuses = new Set<RoguelikeNodeStatus>([
    'locked',
    'available',
    'active',
    'completed',
    'skipped',
    'failed',
  ]);

  const cleanNodes: RoguelikeNode[] = [];
  for (const rawNode of r.nodes) {
    if (!rawNode || typeof rawNode !== 'object' || Array.isArray(rawNode)) return null;
    const n = rawNode as Record<string, unknown>;
    if (
      typeof n.id !== 'string' ||
      typeof n.stage !== 'number' ||
      n.stage < 1 ||
      n.stage > 5 ||
      typeof n.lane !== 'number' ||
      typeof n.totalLanes !== 'number' ||
      !Array.isArray(n.nextIds) ||
      typeof n.status !== 'string' ||
      !validStatuses.has(n.status as RoguelikeNodeStatus)
    ) {
      return null;
    }
    const rawOpp = n.opponent as Record<string, unknown> | undefined;
    if (!rawOpp || typeof rawOpp !== 'object' || !rawOpp.deck || typeof rawOpp.deck !== 'object') {
      return null;
    }
    const rawDeck = rawOpp.deck as Record<string, unknown>;
    if (!Array.isArray(rawDeck.cards)) return null;
    const check = validateDeck(rawDeck.cards);
    if (!check.valid) return null;

    const primaryArchetype: Archetype =
      typeof rawOpp.primaryArchetype === 'string' && VALID_ARCHETYPES.has(rawOpp.primaryArchetype)
        ? (rawOpp.primaryArchetype as Archetype)
        : 'independent';
    const strategy: OpponentStrategy =
      typeof rawOpp.strategy === 'string' && VALID_STRATEGIES.has(rawOpp.strategy)
        ? (rawOpp.strategy as OpponentStrategy)
        : 'pure_ferruneos';
    const diff = Math.max(1, Math.min(5, Math.floor(Number(rawOpp.difficulty) || n.stage))) as OpponentDifficulty;

    cleanNodes.push({
      id: n.id,
      stage: n.stage as 1 | 2 | 3 | 4 | 5,
      lane: n.lane,
      totalLanes: n.totalLanes,
      isBoss: Boolean(n.isBoss || n.stage === 5),
      label: typeof n.label === 'string' ? n.label.slice(0, 60) : `Etapa ${n.stage}`,
      nextIds: (n.nextIds as unknown[]).filter((x): x is string => typeof x === 'string'),
      status: n.status as RoguelikeNodeStatus,
      completedMatchId: typeof n.completedMatchId === 'string' ? n.completedMatchId : undefined,
      opponent: {
        seed: Number(rawOpp.seed) || 1,
        name: typeof rawOpp.name === 'string' ? rawOpp.name.slice(0, 60) : 'Adversário',
        title: typeof rawOpp.title === 'string' ? rawOpp.title.slice(0, 60) : 'Duelista',
        strategy,
        strategyLabel:
          typeof rawOpp.strategyLabel === 'string' ? rawOpp.strategyLabel.slice(0, 40) : 'Tático',
        strategySummary:
          typeof rawOpp.strategySummary === 'string' ? rawOpp.strategySummary.slice(0, 180) : '',
        difficulty: diff,
        primaryArchetype,
        secondaryArchetype:
          typeof rawOpp.secondaryArchetype === 'string' &&
          VALID_ARCHETYPES.has(rawOpp.secondaryArchetype)
            ? (rawOpp.secondaryArchetype as Archetype)
            : undefined,
        deck: {
          id: typeof rawDeck.id === 'string' ? rawDeck.id : `rl-${n.id}`,
          name: typeof rawDeck.name === 'string' ? rawDeck.name.slice(0, 60) : 'Deck Adversário',
          description:
            typeof rawDeck.description === 'string' ? rawDeck.description.slice(0, 180) : '',
          archetypeFocus: primaryArchetype,
          cards: (rawDeck.cards as number[]).map((x) => Math.floor(x)),
          isStarter: false,
        },
      },
    });
  }

  const parsed: RoguelikeRunState = {
    runId: r.runId.slice(0, 80),
    seed: Math.floor(r.seed) >>> 0,
    startedAt: typeof r.startedAt === 'string' ? r.startedAt : new Date().toISOString(),
    updatedAt: typeof r.updatedAt === 'string' ? r.updatedAt : new Date().toISOString(),
    finishedAt: typeof r.finishedAt === 'string' ? r.finishedAt : undefined,
    status,
    playerDeckId: typeof r.playerDeckId === 'string' ? r.playerDeckId : 'starter-ferruneos',
    playerDeckName:
      typeof r.playerDeckName === 'string' ? r.playerDeckName.slice(0, 60) : 'Deck Inicial',
    currentStage: Math.max(1, Math.min(5, Math.floor(Number(r.currentStage) || 1))),
    activeNodeId: typeof r.activeNodeId === 'string' ? r.activeNodeId : null,
    completedNodeIds: Array.isArray(r.completedNodeIds)
      ? (r.completedNodeIds as unknown[]).filter((x): x is string => typeof x === 'string')
      : [],
    failedNodeId: typeof r.failedNodeId === 'string' ? r.failedNodeId : null,
    lastOutcome:
      r.lastOutcome === 'win' ||
      r.lastOutcome === 'loss' ||
      r.lastOutcome === 'draw' ||
      r.lastOutcome === 'forfeit'
        ? r.lastOutcome
        : undefined,
    rewardClaimed: Boolean(r.rewardClaimed),
    bonusPointsAwarded:
      typeof r.bonusPointsAwarded === 'number' && Number.isFinite(r.bonusPointsAwarded)
        ? Math.max(0, Math.min(ROGUELIKE_COMPLETION_BONUS, Math.floor(r.bonusPointsAwarded)))
        : 0,
    nodes: cleanNodes,
  };

  return verifyRoguelikeDag(parsed) ? parsed : null;
}
