import { Archetype, PlayableArchetype, STARTER_DECKS } from '../data/cards';
import {
  ALL_OPPONENT_STRATEGIES,
  deriveSeed,
  generateOpponentDeck,
  OpponentDifficulty,
  OpponentStrategy,
} from '../engine/deckGenerator';
import { PlayerId } from '../engine/types';
import { sanitizeOverrides } from './experimentRegistry';
import {
  AuditConfig,
  AuditPreset,
  AuditScope,
  DeckSourceSpec,
  FirstPlayerPolicy,
  MatchJob,
  SimulationConfig,
} from './types';

export const PLAYABLE_ARCHETYPES: PlayableArchetype[] = [
  'ferruneos',
  'vigilia',
  'orun',
  'miriades',
  'companhia',
  'seiva',
];

export const ARCHETYPE_DISPLAY_LABELS: Record<Archetype, string> = {
  ferruneos: 'Os Ferrúneos',
  vigilia: 'A Vigília das Cinzas',
  orun: 'Guardiões de Orun',
  miriades: 'As Miríades',
  companhia: 'Companhia do Elo',
  seiva: 'Seiva Antiga',
  independent: 'Independentes',
};

export interface StrategyCatalogEntry {
  strategy: OpponentStrategy;
  label: string;
  summary: string;
  primaryArchetype: Archetype;
  secondaryArchetype?: Archetype;
  isPure: boolean;
}

let cachedStrategyCatalog: StrategyCatalogEntry[] | null = null;

/**
 * Lazily derives exact strategy metadata from the official deckGenerator profiles
 * so labels and archetypes stay 100% synced with the real game.
 */
export function getStrategyCatalog(): StrategyCatalogEntry[] {
  if (cachedStrategyCatalog) return cachedStrategyCatalog;
  cachedStrategyCatalog = ALL_OPPONENT_STRATEGIES.map((strategy, idx) => {
    const sample = generateOpponentDeck({ strategy, difficulty: 3, seed: 1000 + idx * 17 });
    return {
      strategy,
      label: sample.strategyLabel,
      summary: sample.strategySummary,
      primaryArchetype: sample.primaryArchetype,
      secondaryArchetype: sample.secondaryArchetype,
      isPure: strategy.startsWith('pure_'),
    };
  });
  return cachedStrategyCatalog;
}

export const PURE_ARCHETYPE_STRATEGIES: OpponentStrategy[] = [
  'pure_ferruneos',
  'pure_vigilia',
  'pure_orun',
  'pure_miriades',
  'pure_companhia',
  'pure_seiva',
];

export function strategyToDeckSource(
  strategy: OpponentStrategy,
  difficulty: OpponentDifficulty = 3
): DeckSourceSpec {
  const meta = getStrategyCatalog().find((s) => s.strategy === strategy);
  return {
    kind: 'strategy',
    id: `strat:${strategy}`,
    label: meta?.label ?? strategy,
    strategy,
    difficulty,
    primaryArchetype: meta?.primaryArchetype ?? 'independent',
    secondaryArchetype: meta?.secondaryArchetype,
  };
}

export function starterToDeckSource(starterId: string): DeckSourceSpec {
  const starter = STARTER_DECKS.find((d) => d.id === starterId) ?? STARTER_DECKS[0];
  return {
    kind: 'starter',
    id: `starter:${starter.id}`,
    label: starter.name,
    cards: starter.cards.slice(),
    primaryArchetype: starter.archetypeFocus,
  };
}

export const AUDIT_PRESET_TABLE: Record<
  Exclude<AuditPreset, 'manual'>,
  Record<AuditScope, number>
> = {
  rapido: {
    archetypes: 4, // 15 pairs * 4 = 60 matches (fast feedback!)
    strategies: 2, // 153 pairs * 2 = 306 matches
    full: 2, // 300 pairs (25 decks) * 2 = 600 matches
  },
  padrao: {
    archetypes: 12, // 15 * 12 = 180 matches
    strategies: 4, // 153 * 4 = 612 matches
    full: 4, // 300 * 4 = 1200 matches
  },
  aprofundado: {
    archetypes: 30, // 15 * 30 = 450 matches
    strategies: 10, // 153 * 10 = 1530 matches
    full: 8, // 300 * 8 = 2400 matches
  },
};

function getAuditParticipants(cfg: AuditConfig): DeckSourceSpec[] {
  if (cfg.scope === 'archetypes') {
    return PURE_ARCHETYPE_STRATEGIES.map((s) => strategyToDeckSource(s, cfg.difficulty));
  }
  const allStrats = ALL_OPPONENT_STRATEGIES.map((s) => strategyToDeckSource(s, cfg.difficulty));
  if (cfg.scope === 'strategies') {
    return allStrats;
  }
  if (cfg.includeStartersInFull) {
    const starters = STARTER_DECKS.map((d) => starterToDeckSource(d.id));
    return [...allStrats, ...starters];
  }
  return allStrats;
}

function pickFirstPlayer(
  policy: FirstPlayerPolicy,
  index: number,
  seed: number
): PlayerId | undefined {
  if (policy === 'player') return 'player';
  if (policy === 'ai') return 'ai';
  if (policy === 'alternate') return index % 2 === 0 ? 'player' : 'ai';
  // Deterministic random based on seed
  const mixed = deriveSeed(seed, index * 97 + 13);
  return mixed % 2 === 0 ? 'player' : 'ai';
}

export function estimateMatchCount(config: SimulationConfig): {
  logicalPairs: number;
  totalMatches: number;
  participants: number;
  pairings: number;
  arms: 1 | 2;
} {
  const cleanOv = config.useOverrides ? sanitizeOverrides(config.overrides) : undefined;
  const arms: 1 | 2 = config.compareAB && cleanOv ? 2 : 1;

  if (config.mode === 'audit') {
    const participants = getAuditParticipants(config).length;
    const pairings = (participants * (participants - 1)) / 2;
    const mpp = Math.max(1, Math.round(config.matchesPerPair));
    const logicalPairs = pairings * mpp;
    return {
      logicalPairs,
      totalMatches: logicalPairs * arms,
      participants,
      pairings,
      arms,
    };
  }
  if (config.mode === 'controlled') {
    const logicalPairs = Math.max(1, Math.round(config.matchCount));
    return {
      logicalPairs,
      totalMatches: logicalPairs * arms,
      participants: config.mirror ? 1 : 2,
      pairings: 1,
      arms,
    };
  }
  const logicalPairs = Math.max(1, Math.round(config.matchCount));
  return {
    logicalPairs,
    totalMatches: logicalPairs * arms,
    participants: 2,
    pairings: 1,
    arms,
  };
}

/**
 * Builds the exact, deterministic array of MatchJobs for any of the 3 modes.
 * When `compareAB` is enabled with active overrides, every logical pairIndex produces
 * identical paired baseline + experimental jobs (same seeds, decks, and firstPlayer).
 */
export function buildSimulationPlan(config: SimulationConfig): MatchJob[] {
  const cleanOverrides = config.useOverrides ? sanitizeOverrides(config.overrides) : undefined;
  const doAB = Boolean(config.compareAB && cleanOverrides);
  const jobs: MatchJob[] = [];
  let jobIndex = 0;
  let pairIndex = 0;

  const pushLogicalPair = (base: Omit<MatchJob, 'jobIndex' | 'pairIndex' | 'arm' | 'overrides'>) => {
    const currentPair = pairIndex++;
    if (doAB) {
      jobs.push({
        ...base,
        jobIndex: jobIndex++,
        pairIndex: currentPair,
        arm: 'baseline',
        overrides: undefined,
      });
      jobs.push({
        ...base,
        jobIndex: jobIndex++,
        pairIndex: currentPair,
        arm: 'experimental',
        overrides: cleanOverrides,
      });
    } else if (cleanOverrides) {
      jobs.push({
        ...base,
        jobIndex: jobIndex++,
        pairIndex: currentPair,
        arm: 'experimental',
        overrides: cleanOverrides,
      });
    } else {
      jobs.push({
        ...base,
        jobIndex: jobIndex++,
        pairIndex: currentPair,
        arm: 'baseline',
        overrides: undefined,
      });
    }
  };

  const baseSeed = Math.max(1, Math.floor(Math.abs(config.baseSeed)) || 42);

  if (config.mode === 'audit') {
    const participants = getAuditParticipants(config);
    const mpp = Math.max(1, Math.round(config.matchesPerPair));
    let pairingIdx = 0;
    for (let i = 0; i < participants.length; i++) {
      for (let j = i + 1; j < participants.length; j++) {
        const p1 = participants[i];
        const p2 = participants[j];
        const matchupKey = `${p1.id}__vs__${p2.id}`;
        for (let k = 0; k < mpp; k++) {
          const salt = pairingIdx * 10007 + k * 37 + 1;
          pushLogicalPair({
            seed: deriveSeed(baseSeed, salt),
            deckSeedP1: deriveSeed(baseSeed, salt * 3 + 11),
            deckSeedP2: deriveSeed(baseSeed, salt * 5 + 23),
            forceFirstPlayer: k % 2 === 0 ? 'player' : 'ai',
            matchupKey,
            p1Source: p1,
            p2Source: p2,
            limits: config.limits,
          });
        }
        pairingIdx += 1;
      }
    }
    return jobs;
  }

  if (config.mode === 'controlled') {
    const count = Math.max(1, Math.round(config.matchCount));
    const p1 = config.p1;
    const p2 = config.mirror ? { ...config.p1 } : config.p2;
    const matchupKey = `${p1.id}__vs__${p2.id}`;
    for (let k = 0; k < count; k++) {
      const salt = k * 79 + 7;
      const seed = deriveSeed(baseSeed, salt);
      const deckSeedP1 = deriveSeed(baseSeed, salt * 3 + 19);
      const deckSeedP2 = config.mirror ? deckSeedP1 : deriveSeed(baseSeed, salt * 5 + 31);
      pushLogicalPair({
        seed,
        deckSeedP1,
        deckSeedP2,
        forceFirstPlayer: pickFirstPlayer(config.firstPlayerPolicy, k, seed),
        matchupKey,
        p1Source: p1,
        p2Source: p2,
        limits: config.limits,
      });
    }
    return jobs;
  }

  // Mode C: Scenario
  const count = Math.max(1, Math.round(config.matchCount));
  const p1Source: DeckSourceSpec = {
    kind: 'experimental',
    id: `scenario:${config.scenario.id}:p1`,
    label: config.scenario.player.name,
    primaryArchetype: 'independent',
  };
  const p2Source: DeckSourceSpec = {
    kind: 'experimental',
    id: `scenario:${config.scenario.id}:p2`,
    label: config.scenario.ai.name,
    primaryArchetype: 'independent',
  };
  for (let k = 0; k < count; k++) {
    const seed = deriveSeed(baseSeed, k * 131 + 17);
    pushLogicalPair({
      seed,
      deckSeedP1: seed,
      deckSeedP2: seed,
      forceFirstPlayer: config.scenario.firstPlayer,
      matchupKey: `scenario:${config.scenario.id}`,
      p1Source,
      p2Source,
      limits: config.limits,
      scenario: config.scenario,
    });
  }
  return jobs;
}
