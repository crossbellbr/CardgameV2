import { CARDS, getCard } from '../data/cards';
import {
  COLUMNS,
  getCounterLimit,
  recalculateContinuousModifiers,
  setCounterCount,
} from '../engine/engine';
import {
  AtkModifier,
  AttachedEquipment,
  CardInstance,
  ColumnIndex,
  FieldMonster,
  FieldSpell,
  GameState,
  PlayerId,
  PlayerState,
} from '../engine/types';
import { ExperimentOverrides, sanitizeOverrides } from './experimentRegistry';
import {
  ScenarioMonsterSlot,
  ScenarioPlayerSpec,
  ScenarioSpec,
  ScenarioSpellSlot,
  ScenarioValidationResult,
} from './types';

function collectPlayerCardCounts(ps: ScenarioPlayerSpec): {
  counts: Map<number, number>;
  heroCount: number;
  invalidIds: number[];
} {
  const counts = new Map<number, number>();
  const invalidIds: number[] = [];
  let heroCount = 0;

  const pushId = (id: number) => {
    if (!Number.isInteger(id) || id < 1 || id > CARDS.length) {
      invalidIds.push(id);
      return;
    }
    counts.set(id, (counts.get(id) ?? 0) + 1);
    if (getCard(id).isHero) heroCount += 1;
  };

  ps.hand.forEach(pushId);
  ps.deck.forEach(pushId);
  ps.discard.forEach(pushId);
  for (const m of ps.monsters) {
    if (!m) continue;
    pushId(m.cardId);
    m.attachedEquipmentCardIds?.forEach(pushId);
  }
  for (const s of ps.spells) {
    if (!s) continue;
    pushId(s.cardId);
  }
  return { counts, heroCount, invalidIds };
}

function validatePlayerSpec(
  label: string,
  ps: ScenarioPlayerSpec,
  errors: string[],
  warnings: string[]
): void {
  if (!Number.isFinite(ps.pv) || ps.pv <= 0) {
    errors.push(`${label}: PV inicial deve ser maior que 0 (atual: ${ps.pv}).`);
  } else if (ps.pv > 20) {
    warnings.push(`${label}: PV acima do teto oficial de 20 (${ps.pv}); efeitos de cura podem se comportar de forma atípica.`);
  }

  const { counts, heroCount, invalidIds } = collectPlayerCardCounts(ps);
  if (invalidIds.length > 0) {
    errors.push(`${label}: IDs de carta inválidos (${invalidIds.join(', ')}).`);
  }
  if (heroCount > 1) {
    errors.push(`${label}: mais de 1 Herói no cenário (${heroCount}; limite oficial é 1 por deck).`);
  }
  for (const [id, qty] of counts.entries()) {
    const def = getCard(id);
    const maxAllowed = def.isHero ? 1 : 2;
    if (qty > maxAllowed) {
      errors.push(`${label}: #${id} ${def.name} possui ${qty} cópias (máximo oficial: ${maxAllowed}).`);
    }
  }

  const totalCards =
    ps.hand.length +
    ps.deck.length +
    ps.discard.length +
    ps.monsters.reduce((acc, m) => acc + (m ? 1 + (m.attachedEquipmentCardIds?.length ?? 0) : 0), 0) +
    ps.spells.reduce((acc, s) => acc + (s ? 1 : 0), 0);
  if (totalCards > 30) {
    errors.push(`${label}: total de cartas (${totalCards}) excede o tamanho oficial de 30 cartas.`);
  } else if (ps.deck.length < 3) {
    warnings.push(`${label}: deck com apenas ${ps.deck.length} carta(s) — partida pode encerrar rapidamente por deck-out.`);
  }

  ps.monsters.forEach((m, idx) => {
    if (!m) return;
    const colLabel = `Coluna ${idx + 1}`;
    if (!Number.isInteger(m.cardId) || m.cardId < 1 || m.cardId > CARDS.length) return;
    const def = getCard(m.cardId);
    if (def.category !== 'monster') {
      errors.push(`${label} ${colLabel}: #${def.id} ${def.name} não é uma Invocação.`);
    }
    if (m.attachedEquipmentCardIds?.length) {
      for (const eqId of m.attachedEquipmentCardIds) {
        if (!Number.isInteger(eqId) || eqId < 1 || eqId > CARDS.length) continue;
        const eqDef = getCard(eqId);
        if (!eqDef.isEquipment) {
          errors.push(`${label} ${colLabel}: #${eqDef.id} ${eqDef.name} não é um Equipamento válido.`);
        }
      }
    }
    if (m.persistentModValue !== undefined && !Number.isFinite(m.persistentModValue)) {
      errors.push(`${label} ${colLabel}: modificador de ATK inválido.`);
    }
  });

  ps.spells.forEach((sp, idx) => {
    if (!sp) return;
    const colLabel = `Zona de Magia ${idx + 1}`;
    if (!Number.isInteger(sp.cardId) || sp.cardId < 1 || sp.cardId > CARDS.length) return;
    const def = getCard(sp.cardId);
    if (def.category !== 'spell') {
      errors.push(`${label} ${colLabel}: #${def.id} ${def.name} não é uma Magia.`);
    } else if (def.isEquipment) {
      errors.push(`${label} ${colLabel}: #${def.id} ${def.name} é Equipamento — deve estar anexado a uma Invocação.`);
    } else if (!def.countsAsPermanent) {
      errors.push(`${label} ${colLabel}: #${def.id} ${def.name} não é Magia Permanente e não pode permanecer em campo.`);
    }
    const cnt = sp.counters ?? 0;
    const counterType = def.id === 22 ? 'ash' : 'growth';
    const maxCnt = getCounterLimit(def.id, counterType) ?? 0;
    if (cnt < 0 || !Number.isInteger(cnt)) {
      errors.push(`${label} ${colLabel}: contador deve ser inteiro >= 0.`);
    } else if (maxCnt > 0 && cnt > maxCnt) {
      errors.push(`${label} ${colLabel}: #${def.id} ${def.name} suporta no máximo ${maxCnt} marcador(es) (atual: ${cnt}).`);
    } else if (maxCnt === 0 && cnt > 0) {
      warnings.push(`${label} ${colLabel}: #${def.id} ${def.name} não usa marcadores públicos (valor ${cnt} será ignorado).`);
    }
  });
}

export function validateScenario(spec: ScenarioSpec): ScenarioValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const notes: string[] = [];

  if (!spec.name.trim()) {
    errors.push('O cenário precisa de um nome.');
  }
  if (!Number.isInteger(spec.turnNumber) || spec.turnNumber < 1) {
    errors.push(`Turno inicial inválido (${spec.turnNumber}; deve ser inteiro >= 1).`);
  }
  if (spec.phase !== 'action' && spec.phase !== 'combat') {
    errors.push(`Fase inicial deve ser 'action' ou 'combat' (atual: ${spec.phase}).`);
  }

  validatePlayerSpec('Lado P1', spec.player, errors, warnings);
  validatePlayerSpec('Lado P2', spec.ai, errors, warnings);

  if (spec.turnNumber === 1) {
    const anyReady = [...spec.player.monsters, ...spec.ai.monsters].some((m) => m?.isReady);
    if (anyReady) {
      warnings.push('No Turno 1 oficial nenhuma Invocação está pronta para atacar; recomenda-se Turno >= 3 para cenários com criaturas prontas.');
    }
  }

  if (spec.phase === 'combat') {
    const active = spec.activePlayer === 'player' ? spec.player : spec.ai;
    const hasReady = active.monsters.some((m) => m && m.isReady && !m.hasAttackedThisTurn);
    if (!hasReady) {
      warnings.push('Cenário inicia na Fase de Combate sem nenhuma Invocação pronta do jogador ativo — o turno encerrará imediatamente.');
    }
  }

  const p1Resp = spec.player.hand.filter((id) => id >= 1 && id <= CARDS.length && getCard(id).category === 'response');
  const p2Resp = spec.ai.hand.filter((id) => id >= 1 && id <= CARDS.length && getCard(id).category === 'response');
  if (p1Resp.length > 0) {
    notes.push(`P1 inicia com Resposta(s) na mão: ${p1Resp.map((id) => `#${id} ${getCard(id).name}`).join(', ')}.`);
  }
  if (p2Resp.length > 0) {
    notes.push(`P2 inicia com Resposta(s) na mão: ${p2Resp.map((id) => `#${id} ${getCard(id).name}`).join(', ')}.`);
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    notes,
  };
}

function makeInstance(nextId: () => string, cardId: number, owner: PlayerId): CardInstance {
  return {
    instanceId: nextId(),
    cardId,
    ownerId: owner,
    controllerId: owner,
  };
}

function buildPlayerState(
  id: PlayerId,
  spec: ScenarioPlayerSpec,
  nextId: () => string,
  turnNumber: number
): PlayerState {
  const monsters: [FieldMonster | null, FieldMonster | null, FieldMonster | null, FieldMonster | null] = [
    null,
    null,
    null,
    null,
  ];
  const spells: [FieldSpell | null, FieldSpell | null, FieldSpell | null, FieldSpell | null] = [
    null,
    null,
    null,
    null,
  ];

  COLUMNS.forEach((col) => {
    const ms: ScenarioMonsterSlot | null = spec.monsters[col];
    if (ms) {
      const mInstId = nextId();
      const attachedEquipment: AttachedEquipment[] = (ms.attachedEquipmentCardIds ?? []).map((eqId) => ({
        instanceId: nextId(),
        cardId: eqId,
        ownerId: id,
        controllerId: id,
        attachedToInstanceId: mInstId,
        occupiesSpellZone: false,
      }));

      const atkModifiers: AtkModifier[] = [];
      if (ms.persistentModValue !== undefined && ms.persistentModValue !== 0) {
        atkModifiers.push({
          id: nextId(),
          sourceInstanceId: nextId(),
          sourceCardId: ms.persistentModSourceCardId ?? ms.cardId,
          sourceOwnerId: ms.persistentModValue >= 0 ? id : id === 'player' ? 'ai' : 'player',
          value: ms.persistentModValue,
          scope: 'normal',
          duration: (ms.persistentModDuration === 'continuous' ? 'while_source_exists' : ms.persistentModDuration) ?? 'permanent',
          label: `Cenário (${ms.persistentModValue > 0 ? '+' : ''}${ms.persistentModValue})`,
        });
      }
      if (ms.combatModValue !== undefined && ms.combatModValue !== 0) {
        atkModifiers.push({
          id: nextId(),
          sourceInstanceId: nextId(),
          sourceCardId: ms.combatModSourceCardId ?? ms.cardId,
          sourceOwnerId: ms.combatModValue >= 0 ? id : id === 'player' ? 'ai' : 'player',
          value: ms.combatModValue,
          scope: 'combat',
          duration: 'next_combat',
          label: `Cenário combate (${ms.combatModValue > 0 ? '+' : ''}${ms.combatModValue})`,
        });
      }

      const fm: FieldMonster = {
        instanceId: mInstId,
        cardId: ms.cardId,
        ownerId: id,
        controllerId: id,
        summonerId: id,
        column: col,
        sawOpponentTurnStart: ms.sawOpponentTurnStart ?? ms.isReady,
        isReady: ms.isReady,
        hasAttackedThisTurn: ms.hasAttackedThisTurn ?? false,
        usedOncePerTurn: false,
        atkModifiers,
        suspendedSourceIds: [],
        suppressedThisResolution: [],
        suspendPositiveNextCombat: ms.suspendPositiveNextCombat ?? false,
        attachedEquipment,
        ...(ms.enteredByTransform ? { enteredByTransform: true } : {}),
        ...(ms.transformedFromCardId ? { transformedFromCardId: ms.transformedFromCardId } : {}),
        ...(ms.transformConditionFulfilled ? { transformConditionFulfilled: true } : {}),
      };
      monsters[col] = fm;
    }

    const ss: ScenarioSpellSlot | null = spec.spells[col];
    if (ss) {
      const def = getCard(ss.cardId);
      const counterType = def.id === 22 ? 'ash' : 'growth';
      const maxCnt = getCounterLimit(def.id, counterType) ?? 0;
      const spInst: FieldSpell = {
        instanceId: nextId(),
        cardId: ss.cardId,
        ownerId: id,
        controllerId: id,
        column: col,
      };
      if (maxCnt > 0 && (ss.counters ?? 0) > 0) {
        setCounterCount(spInst, counterType, Math.max(0, Math.min(maxCnt, ss.counters ?? 0)));
      }
      spells[col] = spInst;
    }
  });

  return {
    id,
    name: spec.name,
    deckName: `Cenário (${spec.name})`,
    pv: Math.max(1, Math.round(spec.pv)),
    deck: spec.deck.map((cid) => makeInstance(nextId, cid, id)),
    hand: spec.hand.map((cid) => makeInstance(nextId, cid, id)),
    discard: spec.discard.map((cid) => makeInstance(nextId, cid, id)),
    monsters,
    spells,
    personalTurns: spec.personalTurns ?? Math.max(1, Math.ceil(turnNumber / 2)),
    normalSummonsUsed: spec.normalSummonsUsed ?? 0,
    maxNormalSummons: spec.maxNormalSummons ?? 1,
    bonusActionUsed: spec.bonusActionUsed ?? false,
    movedAnyMonsterThisTurn: spec.movedAnyMonsterThisTurn ?? false,
    rockOfferingCharges: spec.rockOfferingCharges ?? 0,
  };
}

/**
 * Builds a legal, deterministic GameState directly from a ScenarioSpec,
 * optionally applying state-scoped experimental overrides.
 */
export function buildScenarioState(
  spec: ScenarioSpec,
  seed: number,
  overrides?: ExperimentOverrides
): GameState {
  let idCounter = 1;
  const alloc = (prefix: string) => `${prefix}_sc_${idCounter++}`;
  const cleanOverrides = sanitizeOverrides(overrides);

  const playerState = buildPlayerState('player', spec.player, () => alloc('p'), spec.turnNumber);
  const aiState = buildPlayerState('ai', spec.ai, () => alloc('a'), spec.turnNumber);

  // Shuffle decks deterministically if seed varies across a multi-seed scenario series
  let rng = (seed || 1) >>> 0;
  const nextRand = () => {
    rng = (Math.imul(1664525, rng) + 1013904223) >>> 0;
    return rng / 4294967296;
  };
  const shuffleDeck = (arr: CardInstance[]) => {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(nextRand() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
  };
  shuffleDeck(playerState.deck);
  shuffleDeck(aiState.deck);

  let combatColumn: ColumnIndex = 0;
  let combatAwaitingDecision = false;
  if (spec.phase === 'combat') {
    const active = spec.activePlayer === 'player' ? playerState : aiState;
    const firstReady = COLUMNS.find((c) => active.monsters[c]?.isReady && !active.monsters[c]?.hasAttackedThisTurn);
    if (firstReady !== undefined) {
      combatColumn = firstReady;
      combatAwaitingDecision = true;
    }
  }

  const state: GameState = {
    seed,
    rngState: rng || 1,
    nextId: idCounter + 10,
    turnNumber: spec.turnNumber,
    firstPlayer: spec.firstPlayer,
    activePlayer: spec.activePlayer,
    phase: spec.phase,
    combatColumn,
    combatAwaitingDecision,
    players: {
      player: playerState,
      ai: aiState,
    },
    pending: null,
    promptQueue: [],
    combatResumeAfterPending: false,
    endPhaseAfterPending: false,
    outcome: null,
    outcomeReason: null,
    forfeitedBy: null,
    monstersDestroyed: { player: 0, ai: 0 },
    damageDealt: { player: 0, ai: 0 },
    spellsPlayed: { player: 0, ai: 0 },
    responsesPlayed: { player: 0, ai: 0 },
    log: [],
    visualEvents: [],
    eventBudget: 120,
    ...(cleanOverrides ? { experimentOverrides: cleanOverrides } : {}),
  };

  recalculateContinuousModifiers(state);
  return state;
}

// Shared legal filler decks (distinct IDs to stay <= 2 copies across curated scenarios)
const FILLER_FERR = [2, 3, 4, 5, 6, 8, 9, 10, 11, 38, 40, 42, 43, 45, 48, 54, 127, 128];
const FILLER_VIG = [15, 16, 17, 18, 19, 20, 23, 24, 38, 39, 41, 44, 46, 47, 48, 129, 130, 140];
const FILLER_ORUN = [26, 27, 28, 29, 31, 32, 33, 35, 36, 38, 39, 40, 42, 43, 47, 54, 131, 132];
const FILLER_MIR = [64, 65, 66, 68, 69, 72, 73, 74, 75, 106, 107, 109, 110, 112, 40, 42, 45, 142];
const FILLER_SEIVA = [92, 93, 94, 96, 97, 101, 103, 104, 105, 120, 121, 122, 124, 126, 40, 42, 137, 149];

export const PRESET_SCENARIOS: ScenarioSpec[] = [
  {
    id: 'preset_145_vs_debuff',
    name: 'Trava de Rebites (#145) vs Fumaça Cegante (#21)',
    description:
      'P1 (Vigília) tem #21 Fumaça Cegante pronta para enfraquecer um Ferrúneos equipado com #8 Placa de Têmpera; P2 segura #145 Trava de Rebites na mão.',
    turnNumber: 4,
    activePlayer: 'player',
    firstPlayer: 'ai',
    phase: 'action',
    focusCardIds: [145, 21, 8, 128],
    player: {
      name: 'Vigília (Atacante)',
      pv: 16,
      hand: [21, 20],
      deck: FILLER_VIG,
      discard: [],
      monsters: [
        { cardId: 15, isReady: true },
        { cardId: 129, isReady: true },
        null,
        null,
      ],
      spells: [null, null, null, null],
    },
    ai: {
      name: 'Ferrúneos (Defensor)',
      pv: 16,
      hand: [145, 56, 3],
      deck: FILLER_FERR,
      discard: [],
      monsters: [
        { cardId: 128, isReady: true, attachedEquipmentCardIds: [8] },
        null,
        null,
        null,
      ],
      spells: [null, null, null, null],
    },
  },
  {
    id: 'preset_34_muralha_nerf',
    name: 'Muralha de Pedra (#34) — Sobrevivência com perda de PV',
    description:
      'Valida a regra ajustada de #34: o portador sobrevive ao combate perdedor destruindo a Muralha, mas o controlador ainda sofre a diferença de PV.',
    turnNumber: 5,
    activePlayer: 'player',
    firstPlayer: 'player',
    phase: 'combat',
    focusCardIds: [34, 1, 28],
    player: {
      name: 'Ferrúneos (Herói)',
      pv: 14,
      hand: [3, 11],
      deck: FILLER_FERR,
      discard: [],
      monsters: [
        { cardId: 1, isReady: true, attachedEquipmentCardIds: [7] },
        { cardId: 4, isReady: true },
        null,
        null,
      ],
      spells: [null, null, null, null],
    },
    ai: {
      name: 'Orun (Muralha)',
      pv: 12,
      hand: [32, 33],
      deck: FILLER_ORUN,
      discard: [],
      monsters: [
        { cardId: 28, isReady: true, attachedEquipmentCardIds: [34] },
        { cardId: 31, isReady: true },
        null,
        null,
      ],
      spells: [null, null, null, null],
    },
  },
  {
    id: 'preset_30_vs_58_veu',
    name: 'Baluarte (#30) + Titã (#25) vs Véu de Cinzas (#58)',
    description:
      'Orun ataca com #25 Titã de Obsidiana sob proteção de #30 Baluarte de Basalto (reduz -3 de #58 para -2). Permite testar parâmetros de #30 e #58.',
    turnNumber: 5,
    activePlayer: 'player',
    firstPlayer: 'player',
    phase: 'combat',
    focusCardIds: [30, 25, 58, 59],
    player: {
      name: 'Orun (Monólito)',
      pv: 14,
      hand: [59, 32],
      deck: FILLER_ORUN,
      discard: [],
      monsters: [
        { cardId: 25, isReady: true },
        { cardId: 30, isReady: true },
        null,
        null,
      ],
      spells: [null, null, null, null],
    },
    ai: {
      name: 'Vigília (Véu)',
      pv: 15,
      hand: [58, 21],
      deck: FILLER_VIG,
      discard: [],
      monsters: [
        { cardId: 14, isReady: true },
        { cardId: 15, isReady: true },
        null,
        null,
      ],
      spells: [null, null, null, null],
    },
  },
  {
    id: 'preset_133_transform',
    name: 'Transformação Miríades (#133 → #134)',
    description:
      'Batedora da Muda (#133) adjacente a aliado Miríades pronta para transformar-se em #134 Arqueira da Muda Desperta via #75 Chamado da Forma.',
    turnNumber: 4,
    activePlayer: 'player',
    firstPlayer: 'ai',
    phase: 'action',
    focusCardIds: [133, 134, 75, 147],
    player: {
      name: 'Miríades',
      pv: 16,
      hand: [75, 147, 142],
      deck: [134, ...FILLER_MIR.filter((id) => id !== 75 && id !== 142)],
      discard: [],
      monsters: [
        { cardId: 133, isReady: true, transformConditionFulfilled: true },
        { cardId: 64, isReady: true },
        null,
        null,
      ],
      spells: [null, null, null, null],
    },
    ai: {
      name: 'Ferrúneos',
      pv: 16,
      hand: [56, 4],
      deck: FILLER_FERR,
      discard: [],
      monsters: [
        { cardId: 2, isReady: true },
        { cardId: 6, isReady: true },
        null,
        null,
      ],
      spells: [null, null, null, null],
    },
  },
  {
    id: 'preset_144_pulso_dossel',
    name: 'Pulso do Dossel (#144) com Árvore 2+',
    description:
      'Seiva com #102 Árvore em 2 marcadores de Crescimento e #144 Pulso do Dossel para virar o combate de #138 Atiradora do Dossel.',
    turnNumber: 5,
    activePlayer: 'player',
    firstPlayer: 'player',
    phase: 'action',
    focusCardIds: [144, 102, 138, 149],
    player: {
      name: 'Seiva',
      pv: 15,
      hand: [144, 149, 104],
      deck: FILLER_SEIVA.filter((id) => id !== 104 && id !== 149),
      discard: [],
      monsters: [
        { cardId: 138, isReady: true },
        { cardId: 96, isReady: true },
        null,
        null,
      ],
      spells: [{ cardId: 102, counters: 2 }, null, null, null],
    },
    ai: {
      name: 'Orun',
      pv: 15,
      hand: [33, 150],
      deck: FILLER_ORUN.filter((id) => id !== 33),
      discard: [],
      monsters: [
        { cardId: 27, isReady: true },
        { cardId: 131, isReady: true },
        null,
        null,
      ],
      spells: [null, null, null, null],
    },
  },
  {
    id: 'preset_146_cinza_amortece',
    name: 'Cinza que Amortece (#146) + Pira (#22)',
    description:
      'Vigília defende coluna com #22 Pira de Cinzas (2 marcadores) e #146 Cinza que Amortece contra ataque mais forte de Ferrúneos.',
    turnNumber: 4,
    activePlayer: 'player',
    firstPlayer: 'player',
    phase: 'combat',
    focusCardIds: [146, 22, 130, 140],
    player: {
      name: 'Ferrúneos (Atacante)',
      pv: 15,
      hand: [12, 11],
      deck: FILLER_FERR.filter((id) => id !== 11),
      discard: [],
      monsters: [
        { cardId: 3, isReady: true, attachedEquipmentCardIds: [7] },
        { cardId: 127, isReady: true },
        null,
        null,
      ],
      spells: [null, null, null, null],
    },
    ai: {
      name: 'Vigília (Pira)',
      pv: 14,
      hand: [146, 140],
      deck: FILLER_VIG.filter((id) => id !== 140),
      discard: [],
      monsters: [
        { cardId: 130, isReady: true },
        { cardId: 16, isReady: true },
        null,
        null,
      ],
      spells: [{ cardId: 22, counters: 2 }, null, null, null],
    },
  },
];

export function cloneScenario(spec: ScenarioSpec): ScenarioSpec {
  return JSON.parse(JSON.stringify(spec)) as ScenarioSpec;
}
