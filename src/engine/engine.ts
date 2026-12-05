import { getCard, getMonsterClass, CardDefinition } from '../data/cards';
import {
  ActionValidation,
  AttachedEquipment,
  CardInstance,
  ChoiceOption,
  ChoicePromptState,
  ColumnIndex,
  FieldMonster,
  FieldSpell,
  GameAction,
  GameState,
  LogEntry,
  PendingEvent,
  PersistentModifier,
  PlayerId,
  PlayerState,
  ResponseWindowState,
  SpellTargetPayload,
  VisualEvent,
} from './types';

export const COLUMNS: ColumnIndex[] = [0, 1, 2, 3];
const MAX_PV = 20;
const INITIAL_HAND_SIZE = 7;
const MAX_EVENT_BUDGET = 60;

export function getOpponent(player: PlayerId): PlayerId {
  return player === 'player' ? 'ai' : 'player';
}

export function isAdjacent(a: ColumnIndex, b: ColumnIndex): boolean {
  return Math.abs(a - b) === 1;
}

export function colLabel(col: ColumnIndex): string {
  return `Coluna ${col + 1}`;
}

function nextRandom(state: GameState): number {
  let t = (state.rngState += 0x6d2b79f5);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

function allocId(state: GameState, prefix: string): string {
  state.nextId += 1;
  return `${prefix}-${state.nextId}`;
}

function shuffleInPlace<T>(state: GameState, arr: T[]): void {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(nextRandom(state) * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
}

function addLog(
  state: GameState,
  text: string,
  tone: LogEntry['tone'] = 'neutral',
  cardId?: number
): void {
  state.log.push({
    id: allocId(state, 'log'),
    turn: state.turnNumber,
    phase: state.phase,
    text,
    tone,
    cardId,
  });
  if (state.log.length > 160) {
    state.log.shift();
  }
}

function emitVisual(
  state: GameState,
  partial: Omit<VisualEvent, 'eventId' | 'timestamp' | 'cardCategory' | 'rarity' | 'archetype' | 'heroAnimation'>
): void {
  const card = getCard(partial.cardId);
  state.visualEvents.push({
    eventId: allocId(state, 'vfx'),
    cardCategory: card.category,
    rarity: card.rarity,
    archetype: card.archetype,
    heroAnimation: card.heroAnimation,
    timestamp: state.nextId,
    ...partial,
  });
}

function cloneState(state: GameState): GameState {
  return structuredClone(state);
}

// ============================================================================
// QUERY HELPERS (Pure — safe for UI, AI, and Engine)
// ============================================================================

export function countEmptyMonsterZones(state: GameState): number {
  let count = 0;
  for (const p of ['player', 'ai'] as PlayerId[]) {
    for (const col of COLUMNS) {
      if (!state.players[p].monsters[col]) count++;
    }
  }
  return count;
}

export function countAlliedMonsters(state: GameState, player: PlayerId): number {
  return state.players[player].monsters.filter(Boolean).length;
}

export function controllerHasAnyPermanent(state: GameState, player: PlayerId): boolean {
  const ps = state.players[player];
  if (ps.spells.some(Boolean)) return true;
  return ps.monsters.some((m) => m && m.attachedEquipment.length > 0);
}

export function columnHasAlliedPermanent(
  state: GameState,
  player: PlayerId,
  col: ColumnIndex
): boolean {
  const ps = state.players[player];
  if (ps.spells[col]) return true;
  const m = ps.monsters[col];
  return Boolean(m && m.attachedEquipment.length > 0);
}

export function columnHasAnyPermanent(state: GameState, col: ColumnIndex): boolean {
  return (
    columnHasAlliedPermanent(state, 'player', col) ||
    columnHasAlliedPermanent(state, 'ai', col)
  );
}

export function controllerHasHero(state: GameState, player: PlayerId): boolean {
  return state.players[player].monsters.some((m) => m && getCard(m.cardId).isHero);
}

export function countEquippedMonsters(state: GameState, player: PlayerId): number {
  return state.players[player].monsters.filter((m) => m && m.attachedEquipment.length > 0).length;
}

export function canControllerMoveAllies(state: GameState, player: PlayerId): boolean {
  // #01 Colosso da Bigorna locks allied Move (both voluntary and effect)
  return !state.players[player].monsters.some((m) => m && m.cardId === 1);
}

export function isColumnLockedForSummon(
  state: GameState,
  player: PlayerId,
  col: ColumnIndex
): boolean {
  if (col !== 3) return false;
  // #26 Golias Rúnico prevents summons into controller's Coluna 4
  return state.players[player].monsters.some((m) => m && m.cardId === 26);
}

export function isSpellZoneLocked(
  state: GameState,
  player: PlayerId,
  col: ColumnIndex
): boolean {
  // #28 Guardião do Monólito prevents occupying Spell Zone of its own column
  const m = state.players[player].monsters[col];
  return Boolean(m && m.cardId === 28);
}

export function isProtectedFromEnemyMove(
  state: GameState,
  targetPlayer: PlayerId,
  monster: FieldMonster
): boolean {
  const def = getCard(monster.cardId);
  // #04 Sentinela de Aço: protected while allied Permanent in same column
  if (monster.cardId === 4 && columnHasAlliedPermanent(state, targetPlayer, monster.column)) {
    return true;
  }
  // #28 Guardião do Monólito: protects adjacent allied Orun monsters
  if (def.archetype === 'orun') {
    for (const c of COLUMNS) {
      if (isAdjacent(c, monster.column)) {
        const ally = state.players[targetPlayer].monsters[c];
        if (ally && ally.cardId === 28) return true;
      }
    }
  }
  return false;
}

export function isProtectedFromEnemyAtkReduction(
  state: GameState,
  targetPlayer: PlayerId,
  monster: FieldMonster
): boolean {
  const def = getCard(monster.cardId);
  if (def.archetype !== 'orun' || (def.baseAtk ?? 0) < 6) return false;
  // #30 Baluarte de Basalto: shields allied Orun base ATK 6+
  return state.players[targetPlayer].monsters.some((m) => m && m.cardId === 30);
}

export function getCurrentAtk(monster: FieldMonster): number {
  const base = getCard(monster.cardId).baseAtk ?? 0;
  const mod = monster.persistentModifier ? monster.persistentModifier.value : 0;
  return Math.max(0, base + mod);
}

export function getCombatAtk(
  state: GameState,
  player: PlayerId,
  monster: FieldMonster,
  context?: { isAttacker?: boolean; defender?: FieldMonster | null; activeCombat?: boolean }
): number {
  const def = getCard(monster.cardId);
  const base = def.baseAtk ?? 0;
  const suppressPos = monster.suspendPositiveNextCombat;

  let persistent = monster.persistentModifier ? monster.persistentModifier.value : 0;
  if (suppressPos && persistent > 0) persistent = 0;

  let combatSum = 0;
  for (const cm of monster.combatModifiers) {
    if (suppressPos && cm.value > 0) continue;
    combatSum += cm.value;
  }

  // #42 Javali de Carga: +1 combat ATK during controller's combat phase if no Move happened this turn
  if (
    monster.cardId === 42 &&
    state.activePlayer === player &&
    (state.phase === 'combat' || context?.activeCombat) &&
    !state.players[player].movedAnyMonsterThisTurn
  ) {
    if (!suppressPos) combatSum += 1;
  }

  // #31 Demolidor de Colunas: +2 combat ATK when attacking a monster with current ATK >= 5
  if (
    monster.cardId === 31 &&
    context?.isAttacker &&
    context.defender &&
    getCurrentAtk(context.defender) >= 5
  ) {
    if (!suppressPos) combatSum += 2;
  }

  // #48 Serpente da Cinza: +1 combat ATK when declaring attack against empty opponent field
  if (
    monster.cardId === 48 &&
    context?.isAttacker &&
    countAlliedMonsters(state, getOpponent(player)) === 0
  ) {
    if (!suppressPos) combatSum += 1;
  }

  return Math.max(0, base + persistent + combatSum);
}

export function findMonsterById(
  state: GameState,
  instanceId: string
): { player: PlayerId; col: ColumnIndex; monster: FieldMonster } | null {
  for (const p of ['player', 'ai'] as PlayerId[]) {
    for (const col of COLUMNS) {
      const m = state.players[p].monsters[col];
      if (m && m.instanceId === instanceId) {
        return { player: p, col, monster: m };
      }
    }
  }
  return null;
}

export function getAllPermanentTargets(
  state: GameState,
  player: PlayerId
): Array<{
  zone: 'spell' | 'equipment';
  col: ColumnIndex;
  instanceId: string;
  cardId: number;
  hostMonsterId?: string;
}> {
  const results: Array<{
    zone: 'spell' | 'equipment';
    col: ColumnIndex;
    instanceId: string;
    cardId: number;
    hostMonsterId?: string;
  }> = [];
  const ps = state.players[player];
  for (const col of COLUMNS) {
    const sp = ps.spells[col];
    if (sp) {
      results.push({ zone: 'spell', col, instanceId: sp.instanceId, cardId: sp.cardId });
    }
    const m = ps.monsters[col];
    if (m) {
      for (const eq of m.attachedEquipment) {
        results.push({
          zone: 'equipment',
          col,
          instanceId: eq.instanceId,
          cardId: eq.cardId,
          hostMonsterId: m.instanceId,
        });
      }
    }
  }
  return results;
}

// ============================================================================
// CONTINUOUS MODIFIER ENGINE (GDD §9.2)
// ============================================================================

export function recalculateContinuousModifiers(state: GameState): void {
  const emptyZones = countEmptyMonsterZones(state);
  const order: PlayerId[] = [state.activePlayer, getOpponent(state.activePlayer)];

  for (const p of order) {
    const hasPerm = controllerHasAnyPermanent(state, p);
    for (const col of COLUMNS) {
      const m = state.players[p].monsters[col];
      if (!m) continue;

      const prevAtk = getCurrentAtk(m);

      // Re-evaluate existing continuous/equipment modifier
      if (m.persistentModifier) {
        const pm = m.persistentModifier;
        if (
          m.suspendedSourceIds.includes(pm.sourceInstanceId) ||
          m.suppressedThisResolution.includes(pm.sourceInstanceId)
        ) {
          m.persistentModifier = null;
        } else if (pm.duration === 'continuous') {
          if (pm.sourceCardId === 13) {
            const val = Math.min(3, emptyZones);
            if (val <= 0) m.persistentModifier = null;
            else pm.value = val;
          } else if (pm.sourceCardId === 18) {
            if (hasPerm) m.persistentModifier = null;
            else pm.value = 1;
          }
        } else if (pm.duration === 'equipment') {
          const stillAttached = m.attachedEquipment.some(
            (eq) => eq.instanceId === pm.sourceInstanceId
          );
          if (!stillAttached) m.persistentModifier = null;
        }
      }

      // If persistent modifier slot is empty, check continuous sources in priority order (Magias > Monstros, GDD §8.3)
      if (!m.persistentModifier) {
        // #07 Lâmina Rubra equipment continuous source
        const lamina = m.attachedEquipment.find(
          (eq) =>
            eq.cardId === 7 &&
            !m.suspendedSourceIds.includes(eq.instanceId) &&
            !m.suppressedThisResolution.includes(eq.instanceId)
        );
        if (lamina) {
          m.persistentModifier = {
            id: allocId(state, 'mod'),
            sourceInstanceId: lamina.instanceId,
            sourceCardId: 7,
            sourceOwnerId: lamina.controllerId,
            value: 2,
            duration: 'equipment',
            label: 'Lâmina Rubra (+2)',
          };
        }
      }

      if (!m.persistentModifier) {
        // #13 Espectro da Brasa
        if (
          m.cardId === 13 &&
          !m.suspendedSourceIds.includes(m.instanceId) &&
          !m.suppressedThisResolution.includes(m.instanceId)
        ) {
          const val = Math.min(3, emptyZones);
          if (val > 0) {
            m.persistentModifier = {
              id: allocId(state, 'mod'),
              sourceInstanceId: m.instanceId,
              sourceCardId: 13,
              sourceOwnerId: p,
              value: val,
              duration: 'continuous',
              label: `Espectro da Brasa (+${val})`,
            };
          }
        } else if (
          m.cardId === 18 &&
          !hasPerm &&
          !m.suspendedSourceIds.includes(m.instanceId) &&
          !m.suppressedThisResolution.includes(m.instanceId)
        ) {
          m.persistentModifier = {
            id: allocId(state, 'mod'),
            sourceInstanceId: m.instanceId,
            sourceCardId: 18,
            sourceOwnerId: p,
            value: 1,
            duration: 'continuous',
            label: 'Vigia das Cinzas (+1)',
          };
        }
      }

      const nextAtk = getCurrentAtk(m);
      if (nextAtk !== prevAtk) {
        emitVisual(state, {
          eventType: 'atk-changed',
          cardId: m.cardId,
          target: { player: p, zone: 'monster', col, instanceId: m.instanceId },
          value: nextAtk - prevAtk,
          result: `${prevAtk} → ${nextAtk}`,
        });
      }
    }
  }
}

function clearResolutionSuppressions(state: GameState): void {
  for (const p of ['player', 'ai'] as PlayerId[]) {
    for (const col of COLUMNS) {
      const m = state.players[p].monsters[col];
      if (m && m.suppressedThisResolution.length > 0) {
        m.suppressedThisResolution = [];
      }
    }
  }
}

function tryApplyPersistentModifier(
  state: GameState,
  targetPlayer: PlayerId,
  monster: FieldMonster,
  mod: Omit<PersistentModifier, 'id'>,
  initiatorId: PlayerId
): boolean {
  if (monster.persistentModifier !== null) return false;
  if (monster.suspendedSourceIds.includes(mod.sourceInstanceId)) return false;
  if (
    mod.value < 0 &&
    initiatorId !== targetPlayer &&
    isProtectedFromEnemyAtkReduction(state, targetPlayer, monster)
  ) {
    addLog(
      state,
      `Baluarte de Basalto protege ${getCard(monster.cardId).name} contra redução de ATK.`,
      'neutral',
      30
    );
    return false;
  }
  const prev = getCurrentAtk(monster);
  monster.persistentModifier = {
    ...mod,
    id: allocId(state, 'mod'),
  };
  const next = getCurrentAtk(monster);
  emitVisual(state, {
    eventType: 'atk-changed',
    cardId: mod.sourceCardId,
    target: { player: targetPlayer, zone: 'monster', col: monster.column, instanceId: monster.instanceId },
    value: next - prev,
    result: mod.label,
  });
  return true;
}

// ============================================================================
// SETUP & TURN LIFECYCLE
// ============================================================================

export function createMatch(params: {
  playerDeck: number[];
  aiDeck: number[];
  playerDeckName: string;
  aiDeckName: string;
  playerName?: string;
  aiName?: string;
  seed?: number;
  forceFirstPlayer?: PlayerId;
}): GameState {
  const seed = params.seed ?? Math.floor(Date.now() % 2147483647);
  const state: GameState = {
    seed,
    rngState: seed || 1,
    nextId: 1,
    turnNumber: 0,
    firstPlayer: 'player',
    activePlayer: 'player',
    phase: 'draw',
    combatColumn: 0,
    combatAwaitingDecision: false,
    players: {
      player: makeEmptyPlayer('player', params.playerName ?? 'Você', params.playerDeckName),
      ai: makeEmptyPlayer('ai', params.aiName ?? 'Guardião Local', params.aiDeckName),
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
    eventBudget: MAX_EVENT_BUDGET,
  };

  for (const cardId of params.playerDeck) {
    state.players.player.deck.push({
      instanceId: allocId(state, 'p'),
      cardId,
      ownerId: 'player',
      controllerId: 'player',
    });
  }
  for (const cardId of params.aiDeck) {
    state.players.ai.deck.push({
      instanceId: allocId(state, 'a'),
      cardId,
      ownerId: 'ai',
      controllerId: 'ai',
    });
  }

  shuffleInPlace(state, state.players.player.deck);
  shuffleInPlace(state, state.players.ai.deck);

  // Coin flip (GDD §2.1)
  state.firstPlayer = params.forceFirstPlayer ?? (nextRandom(state) < 0.5 ? 'player' : 'ai');
  state.activePlayer = state.firstPlayer;

  // Initial 7 cards (no mulligan)
  for (let i = 0; i < INITIAL_HAND_SIZE; i++) {
    const pc = state.players.player.deck.shift();
    if (pc) state.players.player.hand.push(pc);
    const ac = state.players.ai.deck.shift();
    if (ac) state.players.ai.hand.push(ac);
  }

  addLog(
    state,
    `Sorteio: ${state.players[state.firstPlayer].name} começa a partida. ${state.players[getOpponent(state.firstPlayer)].name} terá até 2 Invocações Normais em seu primeiro turno.`,
    'system'
  );

  // Start Turn 1 (includes personal Turn 1 draw per GDD §3.1!)
  beginTurn(state, state.firstPlayer);
  return state;
}

function makeEmptyPlayer(id: PlayerId, name: string, deckName: string): PlayerState {
  return {
    id,
    name,
    deckName,
    pv: MAX_PV,
    deck: [],
    hand: [],
    discard: [],
    monsters: [null, null, null, null],
    spells: [null, null, null, null],
    personalTurns: 0,
    normalSummonsUsed: 0,
    maxNormalSummons: 1,
    bonusActionUsed: false,
    recycledThisTurn: false,
    movedAnyMonsterThisTurn: false,
    rockOfferingCharges: 0,
  };
}

function sendToOwnerDiscard(state: GameState, card: CardInstance): void {
  const owner = state.players[card.ownerId];
  owner.discard.push({
    instanceId: card.instanceId,
    cardId: card.cardId,
    ownerId: card.ownerId,
    controllerId: card.ownerId,
  });
}

function changePv(
  state: GameState,
  targetPlayer: PlayerId,
  delta: number,
  sourceCardId: number,
  reason: string
): number {
  if (delta === 0) return 0;
  const ps = state.players[targetPlayer];
  const prev = ps.pv;
  let next = prev + delta;
  if (delta > 0) {
    next = Math.min(MAX_PV, next);
  }
  ps.pv = next;
  const actual = next - prev;
  if (actual < 0) {
    state.damageDealt[getOpponent(targetPlayer)] += Math.abs(actual);
    addLog(state, `${ps.name} perdeu ${Math.abs(actual)} PV (${reason}). [PV: ${ps.pv}]`, 'damage', sourceCardId);
  } else if (actual > 0) {
    addLog(state, `${ps.name} restaurou ${actual} PV (${reason}). [PV: ${ps.pv}]`, 'heal', sourceCardId);
  }
  emitVisual(state, {
    eventType: 'pv-changed',
    cardId: sourceCardId,
    target: { player: targetPlayer, zone: 'board' },
    value: actual,
    result: reason,
  });
  return actual;
}

/** Atomic batch defeat check (GDD §10) */
export function checkMatchEnd(state: GameState): boolean {
  if (state.outcome) return true;
  const pPv = state.players.player.pv;
  const aPv = state.players.ai.pv;
  if (pPv <= 0 && aPv <= 0) {
    state.outcome = 'draw';
    state.outcomeReason = 'Ambos os jogadores chegaram a 0 PV ou menos no mesmo lote de resolução.';
    state.phase = 'finished';
    state.pending = null;
    state.promptQueue = [];
    addLog(state, `EMPATE! ${state.outcomeReason}`, 'system');
    return true;
  }
  if (pPv <= 0) {
    state.outcome = 'ai_win';
    state.outcomeReason = `${state.players.player.name} chegou a ${pPv} PV.`;
    state.phase = 'finished';
    state.pending = null;
    state.promptQueue = [];
    addLog(state, `DERROTA! ${state.outcomeReason}`, 'system');
    return true;
  }
  if (aPv <= 0) {
    state.outcome = 'player_win';
    state.outcomeReason = `${state.players.ai.name} chegou a ${aPv} PV.`;
    state.phase = 'finished';
    state.pending = null;
    state.promptQueue = [];
    addLog(state, `VITÓRIA! ${state.outcomeReason}`, 'system');
    return true;
  }
  return false;
}

function drawCard(state: GameState, player: PlayerId, reason = 'Compra'): boolean {
  if (state.outcome) return false;
  const ps = state.players[player];
  if (ps.deck.length === 0) {
    state.outcome = player === 'player' ? 'ai_win' : 'player_win';
    state.outcomeReason = `${ps.name} tentou comprar com o deck vazio (${reason}).`;
    state.phase = 'finished';
    state.pending = null;
    state.promptQueue = [];
    addLog(state, `${state.outcomeReason}`, 'system');
    return false;
  }
  const card = ps.deck.shift()!;
  card.controllerId = player;
  ps.hand.push(card);
  emitVisual(state, {
    eventType: 'card-drawn',
    cardId: card.cardId,
    source: { player, zone: 'deck' },
    target: { player, zone: 'hand', instanceId: card.instanceId },
    result: reason,
  });
  if (player === 'player') {
    addLog(state, `${ps.name} comprou ${getCard(card.cardId).name} (${reason}).`, 'neutral', card.cardId);
  } else {
    addLog(state, `${ps.name} comprou uma carta (${reason}).`, 'neutral');
  }
  return true;
}

function beginTurn(state: GameState, player: PlayerId): void {
  state.turnNumber += 1;
  state.activePlayer = player;
  state.phase = 'draw';
  state.combatColumn = 0;
  state.combatAwaitingDecision = false;
  state.combatResumeAfterPending = false;
  state.endPhaseAfterPending = false;

  const ps = state.players[player];
  const opp = state.players[getOpponent(player)];

  ps.personalTurns += 1;
  ps.normalSummonsUsed = 0;
  // Universal 2nd player compensation: up to 2 Normal Summons on first personal turn (GDD §4.1)
  ps.maxNormalSummons = ps.personalTurns === 1 && player !== state.firstPlayer ? 2 : 1;
  ps.bonusActionUsed = false;
  ps.recycledThisTurn = false;
  ps.movedAnyMonsterThisTurn = false;
  ps.rockOfferingCharges = 0;

  // Reset active player's once-per-turn & attack flags
  for (const col of COLUMNS) {
    const m = ps.monsters[col];
    if (m) {
      m.hasAttackedThisTurn = false;
      m.usedOncePerTurn = false;
    }
    // Mark all opponent monsters present at START of this turn (for full opponent turn prep, GDD §5.1)
    const om = opp.monsters[col];
    if (om && !om.isReady) {
      om.sawOpponentTurnStart = true;
    }
  }

  addLog(
    state,
    `--- Turno ${state.turnNumber}: ${ps.name}${ps.maxNormalSummons === 2 ? ' (2 Invocações Normais disponíveis)' : ''} ---`,
    'system'
  );

  // Step 1: Mandatory draw on start of EVERY personal turn (GDD §3.1)
  if (!drawCard(state, player, 'início de turno')) return;

  // Step 2: Maintenance
  state.phase = 'maintenance';
  recalculateContinuousModifiers(state);

  // Step 3: Enter Action Phase & resolve "início da Fase de Ação" effects (GDD §3.3, Col 1 -> 4)
  state.phase = 'action';
  for (const col of COLUMNS) {
    const m = ps.monsters[col];
    if (!m) continue;
    // #03 Martelo de Escória: mandatory +2 ATK until end of turn if no persistent modifier
    if (m.cardId === 3 && !m.persistentModifier) {
      if (
        tryApplyPersistentModifier(
          state,
          player,
          m,
          {
            sourceInstanceId: m.instanceId,
            sourceCardId: 3,
            sourceOwnerId: player,
            value: 2,
            duration: 'end_of_turn',
            label: 'Martelo de Escória (+2)',
          },
          player
        )
      ) {
        addLog(state, `Martelo de Escória (${colLabel(col)}) recebeu +2 ATK até o fim do turno.`, 'neutral', 3);
      }
    }
    // #16 Piromante da Fenda: if opponent has 3+ cards in hand, opponent loses 1 PV
    if (m.cardId === 16 && opp.hand.length >= 3) {
      changePv(state, opp.id, -1, 16, 'Piromante da Fenda');
    }
  }

  recalculateContinuousModifiers(state);
  checkMatchEnd(state);
}

function finishTurn(state: GameState): void {
  if (state.outcome) return;
  const active = state.activePlayer;
  const ps = state.players[active];
  const opp = state.players[getOpponent(active)];

  state.phase = 'end';

  // #14 Arauto da Cinza downside: at start of controller's End Phase, destroy 1 Permanent controlled by controller, if any
  const hasArauto = ps.monsters.some((m) => m && m.cardId === 14);
  if (hasArauto && controllerHasAnyPermanent(state, active) && !state.endPhaseAfterPending) {
    const perms = getAllPermanentTargets(state, active);
    if (perms.length === 1) {
      destroyPermanent(state, active, perms[0].zone, perms[0].col, perms[0].instanceId, 'Arauto da Cinza (contrapartida)');
      recalculateContinuousModifiers(state);
    } else if (perms.length > 1) {
      state.endPhaseAfterPending = true;
      enqueueChoice(state, {
        kind: 'choice',
        promptId: allocId(state, 'ch'),
        player: active,
        sourceCardId: 14,
        title: 'Arauto da Cinza — Contrapartida',
        subtitle: 'Escolha uma Magia Permanente ou equipamento aliado para destruir na Fase Final.',
        optional: false,
        effectKey: 'arauto_destroy_perm',
        options: perms.map((pm) => ({
          id: `${pm.zone}:${pm.col}:${pm.instanceId}`,
          label: `${getCard(pm.cardId).name} (${colLabel(pm.col)})`,
          description: pm.zone === 'equipment' ? 'Equipamento anexado' : 'Zona de Magia',
          cardId: pm.cardId,
          instanceId: pm.instanceId,
          player: active,
          col: pm.col,
          zone: pm.zone,
        })),
      });
      pumpPromptQueue(state);
      return;
    }
  }

  state.endPhaseAfterPending = false;

  // Expire "até o fim do turno" effects & combat mods & suspensions on BOTH sides (GDD §3.1)
  for (const p of ['player', 'ai'] as PlayerId[]) {
    for (const col of COLUMNS) {
      const m = state.players[p].monsters[col];
      if (!m) continue;
      if (m.persistentModifier && m.persistentModifier.duration === 'end_of_turn') {
        m.persistentModifier = null;
      }
      m.combatModifiers = [];
      m.suspendedSourceIds = [];
      m.suppressedThisResolution = [];
      m.suspendPositiveNextCombat = false;
    }
  }

  // Opponent monsters that saw the start of this full turn are now READY (GDD §5.1)
  for (const col of COLUMNS) {
    const om = opp.monsters[col];
    if (om && !om.isReady && om.sawOpponentTurnStart) {
      om.isReady = true;
    }
  }

  recalculateContinuousModifiers(state);
  if (checkMatchEnd(state)) return;

  beginTurn(state, getOpponent(active));
}

// ============================================================================
// DESTRUCTION, SACRIFICE, PIRA DE CINZAS BATCHING
// ============================================================================

function destroyPermanent(
  state: GameState,
  controller: PlayerId,
  zone: 'spell' | 'equipment',
  col: ColumnIndex,
  instanceId: string,
  reason: string
): boolean {
  const ps = state.players[controller];
  if (zone === 'spell') {
    const sp = ps.spells[col];
    if (!sp || sp.instanceId !== instanceId) return false;
    ps.spells[col] = null;
    sendToOwnerDiscard(state, sp);
    emitVisual(state, {
      eventType: 'permanent-destroyed',
      cardId: sp.cardId,
      target: { player: controller, zone: 'spell', col, instanceId: sp.instanceId },
      result: reason,
    });
    addLog(state, `${getCard(sp.cardId).name} (${colLabel(col)}) foi destruída (${reason}).`, 'spell', sp.cardId);
    return true;
  } else {
    const m = ps.monsters[col];
    if (!m) return false;
    const idx = m.attachedEquipment.findIndex((e) => e.instanceId === instanceId);
    if (idx === -1) return false;
    const [eq] = m.attachedEquipment.splice(idx, 1);
    if (eq.occupiesSpellZone && ps.spells[col]?.instanceId === eq.instanceId) {
      ps.spells[col] = null;
    }
    if (m.persistentModifier && m.persistentModifier.sourceInstanceId === eq.instanceId) {
      m.persistentModifier = null;
    }
    sendToOwnerDiscard(state, eq);
    emitVisual(state, {
      eventType: 'permanent-destroyed',
      cardId: eq.cardId,
      target: { player: controller, zone: 'monster', col, instanceId: eq.instanceId },
      result: reason,
    });
    addLog(state, `Equipamento ${getCard(eq.cardId).name} (${colLabel(col)}) foi destruído (${reason}).`, 'spell', eq.cardId);
    return true;
  }
}

/** Handles #22 Pira de Cinzas batch destruction counters (GDD §11.2 #22 & §12.5). */
function notifyMonsterDestructionsBatch(state: GameState, count: number): void {
  if (count <= 0) return;
  const order: PlayerId[] = [state.activePlayer, getOpponent(state.activePlayer)];
  for (const p of order) {
    const ps = state.players[p];
    for (const col of COLUMNS) {
      const sp = ps.spells[col];
      if (!sp || sp.cardId !== 22) continue;
      sp.counters += count;
      emitVisual(state, {
        eventType: 'counter-added',
        cardId: 22,
        target: { player: p, zone: 'spell', col, instanceId: sp.instanceId },
        value: Math.min(3, sp.counters),
        result: `Cinzas: ${Math.min(3, sp.counters)}/3`,
      });
      addLog(
        state,
        `Pira de Cinzas (${ps.name}, ${colLabel(col)}) recebeu +${count} marcador${count > 1 ? 'es' : ''} (${Math.min(3, sp.counters)}/3).`,
        'spell',
        22
      );
      if (sp.counters >= 3) {
        ps.spells[col] = null;
        sendToOwnerDiscard(state, sp);
        emitVisual(state, {
          eventType: 'permanent-destroyed',
          cardId: 22,
          target: { player: p, zone: 'spell', col, instanceId: sp.instanceId },
          result: 'Pira consumida (3/3)',
        });
        changePv(state, getOpponent(p), -2, 22, 'Pira de Cinzas');
      }
    }
  }
}

function removeMonsterToDiscard(
  state: GameState,
  controller: PlayerId,
  col: ColumnIndex,
  mode: 'destroy' | 'sacrifice',
  reason: string,
  simultaneousGroup?: string
): FieldMonster | null {
  const ps = state.players[controller];
  const m = ps.monsters[col];
  if (!m) return null;
  ps.monsters[col] = null;

  // Send attached equipment to owner discard (GDD §7.2)
  for (const eq of m.attachedEquipment) {
    if (eq.occupiesSpellZone && ps.spells[col]?.instanceId === eq.instanceId) {
      ps.spells[col] = null;
    }
    sendToOwnerDiscard(state, eq);
  }
  sendToOwnerDiscard(state, m);

  if (mode === 'destroy') {
    state.monstersDestroyed[getOpponent(controller)] += 1;
    emitVisual(state, {
      eventType: simultaneousGroup ? 'combat-tie' : 'monster-destroyed',
      cardId: m.cardId,
      target: { player: controller, zone: 'monster', col, instanceId: m.instanceId },
      result: reason,
      simultaneousGroup,
    });
    addLog(state, `${getCard(m.cardId).name} (${ps.name}, ${colLabel(col)}) foi destruído (${reason}).`, 'combat', m.cardId);
  } else {
    emitVisual(state, {
      eventType: 'monster-sacrificed',
      cardId: m.cardId,
      target: { player: controller, zone: 'monster', col, instanceId: m.instanceId },
      result: reason,
    });
    addLog(state, `${getCard(m.cardId).name} (${ps.name}, ${colLabel(col)}) foi sacrificado (${reason}).`, 'neutral', m.cardId);
  }
  return m;
}

// ============================================================================
// MOVEMENT & SWAP OPERATIONS (GDD §6)
// ============================================================================

function executeRawMove(
  state: GameState,
  targetPlayer: PlayerId,
  fromCol: ColumnIndex,
  toCol: ColumnIndex,
  moverPlayer: PlayerId,
  reason: string
): boolean {
  const ps = state.players[targetPlayer];
  const m = ps.monsters[fromCol];
  if (!m || ps.monsters[toCol] !== null) return false;

  // Track Move for Javali de Carga (#42) for the player performing the move
  state.players[moverPlayer].movedAnyMonsterThisTurn = true;
  if (moverPlayer !== targetPlayer) {
    // Also mark if targetPlayer didn't perform it? GDD §11.4 #42: "se seu controlador não realizou nenhuma operação Mover durante o turno atual"
    // Only moverPlayer performed it!
  }

  // Destroy ALL attached equipment (GDD §6.1)
  if (m.attachedEquipment.length > 0) {
    for (const eq of [...m.attachedEquipment]) {
      destroyPermanent(state, targetPlayer, 'equipment', fromCol, eq.instanceId, 'Mover');
    }
  }

  // Clear ALL ATK modifiers (positive and negative)
  m.persistentModifier = null;
  m.combatModifiers = [];
  m.column = toCol;
  ps.monsters[fromCol] = null;
  ps.monsters[toCol] = m;

  emitVisual(state, {
    eventType: 'monster-moved',
    cardId: m.cardId,
    source: { player: targetPlayer, zone: 'monster', col: fromCol, instanceId: m.instanceId },
    target: { player: targetPlayer, zone: 'monster', col: toCol, instanceId: m.instanceId },
    result: reason,
  });
  addLog(
    state,
    `${getCard(m.cardId).name} (${ps.name}) moveu de ${colLabel(fromCol)} para ${colLabel(toCol)} (${reason}).`,
    'neutral',
    m.cardId
  );

  // #49 Terreno Instável trigger on Move into column
  triggerTerrenoInstavel(state, targetPlayer, m, toCol);
  recalculateContinuousModifiers(state);
  return true;
}

function executeSwapPosition(
  state: GameState,
  player: PlayerId,
  colA: ColumnIndex,
  colB: ColumnIndex,
  reason: string
): boolean {
  if (colA === colB) return false;
  const ps = state.players[player];
  const a = ps.monsters[colA];
  const b = ps.monsters[colB];
  if (!a || !b) return false;

  // Trocar de Posição preserves ALL equipment and modifiers (GDD §6.2)!
  a.column = colB;
  b.column = colA;
  ps.monsters[colA] = b;
  ps.monsters[colB] = a;

  emitVisual(state, {
    eventType: 'monsters-swapped',
    cardId: a.cardId,
    source: { player, zone: 'monster', col: colA, instanceId: a.instanceId },
    target: { player, zone: 'monster', col: colB, instanceId: b.instanceId },
    result: reason,
  });
  addLog(
    state,
    `${getCard(a.cardId).name} e ${getCard(b.cardId).name} trocaram de posição (${colLabel(colA)} ↔ ${colLabel(colB)}, ${reason}).`,
    'neutral',
    a.cardId
  );
  recalculateContinuousModifiers(state);
  return true;
}

function triggerTerrenoInstavel(
  state: GameState,
  targetPlayer: PlayerId,
  monster: FieldMonster,
  col: ColumnIndex
): void {
  const pendingEnemyTriggers: Array<{ owner: PlayerId; sourceInstanceId: string }> = [];

  for (const owner of ['player', 'ai'] as PlayerId[]) {
    const sp = state.players[owner].spells[col];
    if (!sp || sp.cardId !== 49) continue;

    if (owner !== targetPlayer) {
      // Opponent's #49 applies a negative ATK modifier -> must open Response window for #59 Lastro de Basalto (GDD §11.5 #59).
      if (monster.persistentModifier === null) {
        pendingEnemyTriggers.push({ owner, sourceInstanceId: sp.instanceId });
      }
      continue;
    }

    if (
      tryApplyPersistentModifier(
        state,
        targetPlayer,
        monster,
        {
          sourceInstanceId: sp.instanceId,
          sourceCardId: 49,
          sourceOwnerId: owner,
          value: -1,
          duration: 'end_of_turn',
          label: 'Terreno Instável (-1)',
        },
        owner
      )
    ) {
      addLog(
        state,
        `Terreno Instável (${colLabel(col)}) aplicou -1 ATK em ${getCard(monster.cardId).name}.`,
        'spell',
        49
      );
    }
  }

  for (const trig of pendingEnemyTriggers) {
    const live = findMonsterById(state, monster.instanceId);
    if (!live || live.monster.persistentModifier !== null) break;
    initiateNegativeModifier(
      state,
      trig.owner,
      targetPlayer,
      live.monster,
      trig.sourceInstanceId,
      49,
      -1,
      'end_of_turn',
      'Terreno Instável (-1)'
    );
  }
}

function initiateEffectMove(
  state: GameState,
  initiatorId: PlayerId,
  targetPlayer: PlayerId,
  fromCol: ColumnIndex,
  toCol: ColumnIndex,
  sourceCardId: number
): void {
  const ps = state.players[targetPlayer];
  const m = ps.monsters[fromCol];
  if (!m || ps.monsters[toCol] !== null) return;

  if (initiatorId === targetPlayer && !canControllerMoveAllies(state, initiatorId)) {
    addLog(state, `Colosso da Bigorna impede Mover aliado.`, 'neutral', 1);
    return;
  }
  if (initiatorId !== targetPlayer && isProtectedFromEnemyMove(state, targetPlayer, m)) {
    addLog(state, `${getCard(m.cardId).name} está protegido contra Mover inimigo.`, 'neutral', m.cardId);
    return;
  }

  const event: PendingEvent = {
    eventId: allocId(state, 'evt'),
    type: 'effect_move',
    initiatorId,
    moveTargetPlayer: targetPlayer,
    moveTargetInstanceId: m.instanceId,
    moveFromCol: fromCol,
    moveToCol: toCol,
  };
  openResponseWindowOrResolve(state, event, sourceCardId);
}

function initiateNegativeModifier(
  state: GameState,
  initiatorId: PlayerId,
  targetPlayer: PlayerId,
  monster: FieldMonster,
  sourceInstanceId: string,
  sourceCardId: number,
  value: number,
  duration: PersistentModifier['duration'],
  label: string,
  remainingTargets?: Array<{ player: PlayerId; instanceId: string }>
): void {
  const event: PendingEvent = {
    eventId: allocId(state, 'evt'),
    type: 'apply_negative_mod',
    initiatorId,
    modTargetPlayer: targetPlayer,
    modTargetInstanceId: monster.instanceId,
    modSourceInstanceId: sourceInstanceId,
    modSourceCardId: sourceCardId,
    modValue: value,
    modDuration: duration,
    modLabel: label,
    remainingModTargets: remainingTargets,
  };
  openResponseWindowOrResolve(state, event, sourceCardId);
}

// ============================================================================
// PROMPT QUEUE & RESPONSE WINDOWS (GDD §8.2)
// ============================================================================

function enqueueChoice(state: GameState, prompt: ChoicePromptState): void {
  state.promptQueue.push(prompt);
}

function pumpPromptQueue(state: GameState): void {
  if (state.outcome) return;
  if (state.pending) return;

  if (state.promptQueue.length > 0) {
    const next = state.promptQueue.shift()!;
    state.pending = next;
    return;
  }

  if (state.combatResumeAfterPending && state.phase === 'combat') {
    state.combatResumeAfterPending = false;
    advanceCombatWindow(state);
    return;
  }

  if (state.endPhaseAfterPending && state.phase === 'end') {
    finishTurn(state);
  }
}

export function getLegalResponses(
  state: GameState,
  responderId: PlayerId,
  event: PendingEvent,
  usedCardIds: number[] = []
): Array<{
  instance: CardInstance;
  card: CardDefinition;
  destCols?: ColumnIndex[];
  swapCols?: ColumnIndex[];
}> {
  const hand = state.players[responderId].hand;
  const opp = getOpponent(responderId);
  const results: Array<{
    instance: CardInstance;
    card: CardDefinition;
    destCols?: ColumnIndex[];
    swapCols?: ColumnIndex[];
  }> = [];

  for (const inst of hand) {
    const card = getCard(inst.cardId);
    if (card.category !== 'response') continue;
    // Max 1 copy of each Response name per event (GDD §8.2)
    if (usedCardIds.includes(card.id)) continue;

    switch (card.id) {
      case 55: {
        // Rebitagem de Emergência: enemy effect Mover sobre monstro aliado
        if (
          event.type === 'effect_move' &&
          event.initiatorId === opp &&
          event.moveTargetPlayer === responderId &&
          !event.moveCancelled &&
          !event.moveReplacedBySwap &&
          event.moveTargetInstanceId &&
          findMonsterById(state, event.moveTargetInstanceId)
        ) {
          results.push({ instance: inst, card });
        }
        break;
      }
      case 56: {
        // Contrapeso da Forja: enemy attacks allied monster with >=1 attached equipment
        if (event.type === 'attack_declared' && event.initiatorId === opp && event.attackColumn !== undefined) {
          const def = state.players[responderId].monsters[event.attackColumn];
          if (def && def.attachedEquipment.length > 0) {
            results.push({ instance: inst, card });
          }
        }
        break;
      }
      case 57: {
        // Passo de Fuligem: enemy initiates summon of Hero with adjacent empty zone on enemy side
        if (
          event.type === 'hero_summon_initiated' &&
          event.initiatorId === opp &&
          event.summonedPlayer !== undefined &&
          event.summonedCol !== undefined
        ) {
          const side = state.players[event.summonedPlayer];
          const adjEmpty = COLUMNS.filter(
            (c) => isAdjacent(c, event.summonedCol!) && side.monsters[c] === null
          );
          if (adjEmpty.length > 0) {
            results.push({ instance: inst, card, destCols: adjEmpty });
          }
        }
        break;
      }
      case 58: {
        // Véu de Cinzas: enemy monster with current ATK >= 6 attacks your monster in that column
        if (
          event.type === 'attack_declared' &&
          event.initiatorId === opp &&
          event.attackColumn !== undefined &&
          event.attackerInstanceId
        ) {
          const atkFound = findMonsterById(state, event.attackerInstanceId);
          const def = state.players[responderId].monsters[event.attackColumn];
          if (atkFound && def && getCurrentAtk(atkFound.monster) >= 6) {
            results.push({ instance: inst, card });
          }
        }
        break;
      }
      case 59: {
        // Lastro de Basalto: enemy effect applies negative ATK mod to allied Orun base ATK >= 6
        if (
          event.type === 'apply_negative_mod' &&
          event.initiatorId === opp &&
          event.modTargetPlayer === responderId &&
          event.modTargetInstanceId &&
          !event.modCancelled &&
          (event.modValue ?? 0) < 0
        ) {
          const found = findMonsterById(state, event.modTargetInstanceId);
          if (found) {
            const def = getCard(found.monster.cardId);
            if (def.archetype === 'orun' && (def.baseAtk ?? 0) >= 6 && found.monster.persistentModifier === null) {
              results.push({ instance: inst, card });
            }
          }
        }
        break;
      }
      case 60: {
        // Juramento do Monólito: enemy effect Mover on allied Orun base ATK >= 6, with adjacent ally
        if (
          event.type === 'effect_move' &&
          event.initiatorId === opp &&
          event.moveTargetPlayer === responderId &&
          event.moveTargetInstanceId &&
          !event.moveCancelled &&
          !event.moveReplacedBySwap
        ) {
          const found = findMonsterById(state, event.moveTargetInstanceId);
          if (found) {
            const def = getCard(found.monster.cardId);
            if (def.archetype === 'orun' && (def.baseAtk ?? 0) >= 6) {
              const adjAllies = COLUMNS.filter(
                (c) => isAdjacent(c, found.col) && state.players[responderId].monsters[c] !== null
              );
              if (adjAllies.length > 0) {
                results.push({ instance: inst, card, swapCols: adjAllies });
              }
            }
          }
        }
        break;
      }
      case 61: {
        // Instinto de Sobrevivência: enemy attacks empty column while you control NO monsters
        if (event.type === 'attack_declared' && event.initiatorId === opp && event.attackColumn !== undefined) {
          if (
            state.players[responderId].monsters[event.attackColumn] === null &&
            countAlliedMonsters(state, responderId) === 0
          ) {
            results.push({ instance: inst, card });
          }
        }
        break;
      }
      case 62: {
        // Esquiva Instintiva: enemy attacks your monster and you control an adjacent allied monster
        if (event.type === 'attack_declared' && event.initiatorId === opp && event.attackColumn !== undefined) {
          const def = state.players[responderId].monsters[event.attackColumn];
          if (def) {
            const adjAllies = COLUMNS.filter(
              (c) => isAdjacent(c, event.attackColumn!) && state.players[responderId].monsters[c] !== null
            );
            if (adjAllies.length > 0) {
              results.push({ instance: inst, card, swapCols: adjAllies });
            }
          }
        }
        break;
      }
    }
  }
  return results;
}

function openResponseWindowOrResolve(
  state: GameState,
  event: PendingEvent,
  _triggerCardId?: number
): void {
  if (state.eventBudget <= 0) {
    resolvePendingEvent(state, event);
    return;
  }
  state.eventBudget -= 1;

  const nonInit = getOpponent(event.initiatorId);
  const nonInitCan = getLegalResponses(state, nonInit, event, []).length > 0;
  const initCan = getLegalResponses(state, event.initiatorId, event, []).length > 0;

  if (!nonInitCan && !initCan) {
    resolvePendingEvent(state, event);
    return;
  }

  state.pending = {
    kind: 'response_window',
    event,
    priorityPlayer: nonInitCan ? nonInit : event.initiatorId,
    consecutivePasses: nonInitCan ? 0 : 1,
    stack: [],
    usedCardIds: [],
  };
}

function resolveResponseStack(state: GameState, rw: ResponseWindowState): void {
  // LIFO resolution (GDD §8.2 step 5)
  const event = rw.event;
  while (rw.stack.length > 0) {
    const entry = rw.stack.pop()!;
    const card = getCard(entry.instance.cardId);
    const p = entry.responderId;
    const opp = getOpponent(p);

    let resolvedText = 'sem efeito (condição inválida)';
    let targetCol: ColumnIndex | undefined = event.attackColumn ?? event.moveFromCol ?? event.summonedCol;
    let targetPlayer: PlayerId = event.moveTargetPlayer ?? event.summonedPlayer ?? opp;

    switch (card.id) {
      case 55: {
        // Rebitagem de Emergência
        if (event.type === 'effect_move' && !event.moveCancelled && !event.moveReplacedBySwap && event.moveTargetInstanceId) {
          const found = findMonsterById(state, event.moveTargetInstanceId);
          if (found && found.player === p) {
            event.moveCancelled = true;
            found.monster.combatModifiers.push({
              id: allocId(state, 'cmod'),
              sourceCardId: 55,
              value: 2,
              label: 'Rebitagem (+2)',
              untilNextCombatOrEndTurn: true,
            });
            resolvedText = `Mover cancelado; ${getCard(found.monster.cardId).name} recebeu +2 ATK no próximo combate`;
            targetPlayer = p;
            targetCol = found.col;
          }
        }
        break;
      }
      case 56: {
        // Contrapeso da Forja
        if (event.type === 'attack_declared' && event.attackColumn !== undefined) {
          const def = state.players[p].monsters[event.attackColumn];
          if (def && def.attachedEquipment.length > 0) {
            def.combatModifiers.push({
              id: allocId(state, 'cmod'),
              sourceCardId: 56,
              value: 2,
              label: 'Contrapeso (+2)',
            });
            resolvedText = `${getCard(def.cardId).name} recebeu +2 ATK de combate`;
            targetPlayer = p;
            targetCol = event.attackColumn;
          }
        }
        break;
      }
      case 57: {
        // Passo de Fuligem: strictly validate the player's chosen destination column (no auto-fallback)
        if (event.type === 'hero_summon_initiated' && event.summonedInstanceId && event.summonedPlayer) {
          const found = findMonsterById(state, event.summonedInstanceId);
          if (
            found &&
            entry.chosenDestCol !== undefined &&
            isAdjacent(entry.chosenDestCol, found.col) &&
            state.players[found.player].monsters[entry.chosenDestCol] === null
          ) {
            const dest = entry.chosenDestCol;
            executeRawMove(state, found.player, found.col, dest, p, 'Passo de Fuligem');
            event.summonedCol = dest;
            resolvedText = `Herói deslocado para ${colLabel(dest)}`;
            targetPlayer = found.player;
            targetCol = dest;
          } else {
            resolvedText = 'sem efeito (coluna escolhida tornou-se inválida)';
          }
        }
        break;
      }
      case 58: {
        // Véu de Cinzas
        if (event.type === 'attack_declared' && event.attackerInstanceId && event.attackColumn !== undefined) {
          const atkFound = findMonsterById(state, event.attackerInstanceId);
          const def = state.players[p].monsters[event.attackColumn];
          if (atkFound && def && getCurrentAtk(atkFound.monster) >= 6) {
            atkFound.monster.combatModifiers.push({
              id: allocId(state, 'cmod'),
              sourceCardId: 58,
              value: -3,
              label: 'Véu de Cinzas (-3)',
            });
            resolvedText = `${getCard(atkFound.monster.cardId).name} recebeu -3 ATK de combate`;
            targetPlayer = atkFound.player;
            targetCol = atkFound.col;
          }
        }
        break;
      }
      case 59: {
        // Lastro de Basalto
        if (event.type === 'apply_negative_mod' && !event.modCancelled && event.modTargetInstanceId) {
          const found = findMonsterById(state, event.modTargetInstanceId);
          if (found && found.player === p && found.monster.persistentModifier === null) {
            const def = getCard(found.monster.cardId);
            if (def.archetype === 'orun' && (def.baseAtk ?? 0) >= 6) {
              event.modCancelled = true;
              changePv(state, opp, 2, 59, 'Lastro de Basalto (contrapartida)');
              resolvedText = `Modificador negativo anulado; ${state.players[opp].name} ganhou 2 PV`;
              targetPlayer = p;
              targetCol = found.col;
            }
          }
        }
        break;
      }
      case 60: {
        // Juramento do Monólito: strictly validate chosen adjacent swap column (no auto-fallback)
        if (event.type === 'effect_move' && !event.moveCancelled && !event.moveReplacedBySwap && event.moveTargetInstanceId) {
          const found = findMonsterById(state, event.moveTargetInstanceId);
          if (
            found &&
            found.player === p &&
            entry.chosenSwapCol !== undefined &&
            isAdjacent(entry.chosenSwapCol, found.col) &&
            state.players[p].monsters[entry.chosenSwapCol] !== null
          ) {
            const swapCol = entry.chosenSwapCol;
            event.moveReplacedBySwap = true;
            executeSwapPosition(state, p, found.col, swapCol, 'Juramento do Monólito');
            resolvedText = `Mover substituído por Troca (${colLabel(found.col)} ↔ ${colLabel(swapCol)})`;
            targetPlayer = p;
            targetCol = found.col;
          } else {
            resolvedText = 'sem efeito (coluna escolhida tornou-se inválida)';
          }
        }
        break;
      }
      case 61: {
        // Instinto de Sobrevivência
        if (
          event.type === 'attack_declared' &&
          event.attackColumn !== undefined &&
          state.players[p].monsters[event.attackColumn] === null &&
          countAlliedMonsters(state, p) === 0
        ) {
          event.emptyColumnDamageReduction = (event.emptyColumnDamageReduction ?? 0) + 3;
          resolvedText = 'Dano de coluna vazia reduzido em 3';
          targetPlayer = p;
          targetCol = event.attackColumn;
        }
        break;
      }
      case 62: {
        // Esquiva Instintiva: strictly validate chosen adjacent swap column (no auto-fallback)
        if (event.type === 'attack_declared' && event.attackColumn !== undefined) {
          const def = state.players[p].monsters[event.attackColumn];
          if (
            def &&
            entry.chosenSwapCol !== undefined &&
            isAdjacent(entry.chosenSwapCol, event.attackColumn) &&
            state.players[p].monsters[entry.chosenSwapCol] !== null
          ) {
            const swapCol = entry.chosenSwapCol;
            executeSwapPosition(state, p, event.attackColumn, swapCol, 'Esquiva Instintiva');
            resolvedText = `Defensor trocado (${colLabel(event.attackColumn)} ↔ ${colLabel(swapCol)})`;
            targetPlayer = p;
            targetCol = event.attackColumn;
          } else {
            resolvedText = 'sem efeito (coluna escolhida tornou-se inválida)';
          }
        }
        break;
      }
    }

    sendToOwnerDiscard(state, entry.instance);
    emitVisual(state, {
      eventType: 'response-activated',
      cardId: card.id,
      source: { player: p, zone: 'hand', instanceId: entry.instance.instanceId },
      target: { player: targetPlayer, zone: 'monster', col: targetCol },
      result: resolvedText,
      responseVisual: card.responseVisual ?? 'block',
    });
    addLog(state, `Resposta ${card.name} resolveu: ${resolvedText}.`, 'response', card.id);
  }

  state.pending = null;
  resolvePendingEvent(state, event);
}

function resolvePendingEvent(state: GameState, event: PendingEvent): void {
  if (state.outcome) return;

  switch (event.type) {
    case 'effect_move': {
      if (!event.moveCancelled && !event.moveReplacedBySwap && event.moveTargetInstanceId && event.moveToCol !== undefined) {
        const found = findMonsterById(state, event.moveTargetInstanceId);
        if (found && state.players[found.player].monsters[event.moveToCol] === null) {
          executeRawMove(state, found.player, found.col, event.moveToCol, event.initiatorId, 'efeito');
        }
      }
      recalculateContinuousModifiers(state);
      checkMatchEnd(state);
      pumpPromptQueue(state);
      break;
    }

    case 'hero_summon_initiated': {
      if (event.summonedInstanceId && event.summonedPlayer) {
        const found = findMonsterById(state, event.summonedInstanceId);
        if (found) {
          resolveMonsterEntrance(state, found.player, found.monster, found.col);
        }
      }
      recalculateContinuousModifiers(state);
      checkMatchEnd(state);
      pumpPromptQueue(state);
      break;
    }

    case 'apply_negative_mod': {
      if (!event.modCancelled && event.modTargetInstanceId && event.modTargetPlayer) {
        const found = findMonsterById(state, event.modTargetInstanceId);
        if (found) {
          if (
            tryApplyPersistentModifier(
              state,
              found.player,
              found.monster,
              {
                sourceInstanceId: event.modSourceInstanceId!,
                sourceCardId: event.modSourceCardId!,
                sourceOwnerId: event.initiatorId,
                value: event.modValue!,
                duration: event.modDuration ?? 'end_of_turn',
                label: event.modLabel ?? `${getCard(event.modSourceCardId!).name} (${event.modValue})`,
              },
              event.initiatorId
            )
          ) {
            addLog(
              state,
              `${getCard(found.monster.cardId).name} (${colLabel(found.col)}) recebeu ${event.modValue} ATK.`,
              'spell',
              event.modSourceCardId
            );
          }
        }
      }
      // Continue multi-target negative mod batch (e.g. Tremor de Terra #33), skipping any target that left the field
      if (event.remainingModTargets && event.remainingModTargets.length > 0) {
        const queue = [...event.remainingModTargets];
        while (queue.length > 0) {
          const next = queue.shift()!;
          const foundNext = findMonsterById(state, next.instanceId);
          if (foundNext) {
            initiateNegativeModifier(
              state,
              event.initiatorId,
              foundNext.player,
              foundNext.monster,
              event.modSourceInstanceId!,
              event.modSourceCardId!,
              event.modValue!,
              event.modDuration ?? 'end_of_turn',
              event.modLabel ?? '',
              queue
            );
            return;
          }
        }
      }
      recalculateContinuousModifiers(state);
      checkMatchEnd(state);
      pumpPromptQueue(state);
      break;
    }

    case 'attack_declared': {
      resolveDeclaredAttack(state, event);
      break;
    }
  }
}

// ============================================================================
// MONSTER SUMMON & ENTRANCE TRIGGERS
// ============================================================================

function placeMonsterOnField(
  state: GameState,
  cardInst: CardInstance,
  targetPlayer: PlayerId,
  summonerId: PlayerId,
  col: ColumnIndex,
  isSpecial: boolean
): FieldMonster {
  const def = getCard(cardInst.cardId);
  const fm: FieldMonster = {
    instanceId: cardInst.instanceId,
    cardId: cardInst.cardId,
    ownerId: cardInst.ownerId,
    controllerId: targetPlayer,
    summonerId,
    column: col,
    sawOpponentTurnStart: false,
    isReady: false, // Always requires full opponent turn (GDD §5.1)
    hasAttackedThisTurn: false,
    usedOncePerTurn: false,
    persistentModifier: null,
    suspendedSourceIds: [],
    suppressedThisResolution: [],
    combatModifiers: [],
    suspendPositiveNextCombat: false,
    attachedEquipment: [],
  };
  state.players[targetPlayer].monsters[col] = fm;

  emitVisual(state, {
    eventType: def.isHero ? 'hero-summoned' : 'monster-summoned',
    cardId: def.id,
    source: { player: summonerId, zone: 'hand', instanceId: fm.instanceId },
    target: { player: targetPlayer, zone: 'monster', col, instanceId: fm.instanceId },
    result: isSpecial ? 'Invocação Especial' : 'Invocação Normal',
  });
  addLog(
    state,
    `${state.players[summonerId].name} invocou${isSpecial ? ' especialmente' : ''} ${def.name} (ATK ${def.baseAtk}) na ${colLabel(col)}.`,
    'summon',
    def.id
  );

  // If Hero, open hero_summon_initiated response window (for Passo de Fuligem #57) BEFORE entrance effects (GDD §12.3)!
  if (def.isHero) {
    const evt: PendingEvent = {
      eventId: allocId(state, 'evt'),
      type: 'hero_summon_initiated',
      initiatorId: summonerId,
      summonedInstanceId: fm.instanceId,
      summonedCardId: def.id,
      summonedCol: col,
      summonedPlayer: targetPlayer,
      afterSummonContinuation: true,
    };
    openResponseWindowOrResolve(state, evt, def.id);
  } else {
    resolveMonsterEntrance(state, targetPlayer, fm, col);
    recalculateContinuousModifiers(state);
    checkMatchEnd(state);
    pumpPromptQueue(state);
  }
  return fm;
}

function resolveMonsterEntrance(
  state: GameState,
  controller: PlayerId,
  monster: FieldMonster,
  col: ColumnIndex
): void {
  const ps = state.players[controller];
  const oppId = getOpponent(controller);
  const opp = state.players[oppId];
  const summoner = state.players[monster.summonerId];

  // Field spells triggered by monster entering a column (Magias have priority over Monster effects in same col, GDD §8.3!)
  // #09 Fornalha da Linha
  const ownSpell = ps.spells[col];
  if (ownSpell && ownSpell.cardId === 9) {
    if (
      tryApplyPersistentModifier(
        state,
        controller,
        monster,
        {
          sourceInstanceId: ownSpell.instanceId,
          sourceCardId: 9,
          sourceOwnerId: controller,
          value: 1,
          duration: 'end_of_turn',
          label: 'Fornalha da Linha (+1)',
        },
        controller
      )
    ) {
      addLog(state, `Fornalha da Linha concedeu +1 ATK a ${getCard(monster.cardId).name}.`, 'spell', 9);
    }
  }

  // #49 Terreno Instável
  triggerTerrenoInstavel(state, controller, monster, col);

  switch (monster.cardId) {
    case 1: {
      // Colosso da Bigorna: optional search deck for common Ferrúneos equipment (07 Lâmina Rubra or 08 Placa de Têmpera) & attach
      const validEquips = summoner.deck.filter((c) => {
        if (c.cardId === 8) return true;
        if (c.cardId === 7 && monster.persistentModifier === null) return true;
        return false;
      });
      if (validEquips.length > 0) {
        const seen = new Set<number>();
        const opts: ChoiceOption[] = [];
        for (const c of validEquips) {
          if (seen.has(c.cardId)) continue;
          seen.add(c.cardId);
          opts.push({
            id: c.instanceId,
            label: getCard(c.cardId).name,
            description: getCard(c.cardId).roleSummary,
            cardId: c.cardId,
            instanceId: c.instanceId,
            zone: 'deck',
          });
        }
        enqueueChoice(state, {
          kind: 'choice',
          promptId: allocId(state, 'ch'),
          player: monster.summonerId,
          sourceCardId: 1,
          title: 'Colosso da Bigorna — Equipar do Deck',
          subtitle: 'Você pode procurar Lâmina Rubra ou Placa de Têmpera no seu deck e anexá-la diretamente.',
          optional: true,
          effectKey: 'colosso_equip',
          options: opts,
          context: { hostInstanceId: monster.instanceId },
        });
      }
      break;
    }

    case 2: {
      // Mestre da Forja: mandatory add 1 Ferrúneos Permanent Spell from deck to hand, shuffle
      const perms = ps.deck.filter((c) => {
        const d = getCard(c.cardId);
        return d.archetype === 'ferruneos' && d.countsAsPermanent;
      });
      if (perms.length === 1) {
        const found = perms[0];
        ps.deck = ps.deck.filter((c) => c.instanceId !== found.instanceId);
        ps.hand.push(found);
        shuffleInPlace(state, ps.deck);
        addLog(state, `Mestre da Forja buscou ${getCard(found.cardId).name} do deck.`, 'spell', 2);
      } else if (perms.length > 1) {
        const seen = new Set<number>();
        const opts: ChoiceOption[] = [];
        for (const c of perms) {
          if (seen.has(c.cardId)) continue;
          seen.add(c.cardId);
          opts.push({
            id: c.instanceId,
            label: getCard(c.cardId).name,
            description: getCard(c.cardId).roleSummary,
            cardId: c.cardId,
            instanceId: c.instanceId,
            zone: 'deck',
          });
        }
        enqueueChoice(state, {
          kind: 'choice',
          promptId: allocId(state, 'ch'),
          player: controller,
          sourceCardId: 2,
          title: 'Mestre da Forja — Buscar Permanente',
          subtitle: 'Escolha uma Magia Permanente de Ferrúneos do seu deck para adicionar à mão.',
          optional: false,
          effectKey: 'mestre_search',
          options: opts,
        });
      }
      break;
    }

    case 6: {
      // Operário Fundidor: if controller has OTHER allied Guerreiro or Guardião, +2 ATK unique permanent mod
      const hasOther = ps.monsters.some((m) => {
        if (!m || m.instanceId === monster.instanceId) return false;
        const cls = getMonsterClass(getCard(m.cardId));
        return cls === 'Guerreiro' || cls === 'Guardião';
      });
      if (hasOther) {
        if (
          tryApplyPersistentModifier(
            state,
            controller,
            monster,
            {
              sourceInstanceId: monster.instanceId,
              sourceCardId: 6,
              sourceOwnerId: controller,
              value: 2,
              duration: 'permanent',
              label: 'Operário Fundidor (+2)',
            },
            controller
          )
        ) {
          addLog(state, `Operário Fundidor recebeu +2 ATK permanente.`, 'neutral', 6);
        }
      }
      break;
    }

    case 15: {
      // Cão de Fuligem: optional Move 1 opponent monster to adjacent empty column
      const moveTargets: ChoiceOption[] = [];
      for (const c of COLUMNS) {
        const em = opp.monsters[c];
        if (!em || isProtectedFromEnemyMove(state, oppId, em)) continue;
        const hasAdj = COLUMNS.some((d) => isAdjacent(c, d) && opp.monsters[d] === null);
        if (hasAdj) {
          moveTargets.push({
            id: `${c}`,
            label: `${getCard(em.cardId).name} (${colLabel(c)})`,
            description: `ATK ${getCurrentAtk(em)} · Mover para coluna adjacente vazia`,
            cardId: em.cardId,
            instanceId: em.instanceId,
            player: oppId,
            col: c,
            zone: 'monster',
          });
        }
      }
      if (moveTargets.length > 0) {
        enqueueChoice(state, {
          kind: 'choice',
          promptId: allocId(state, 'ch'),
          player: controller,
          sourceCardId: 15,
          title: 'Cão de Fuligem — Mover Inimigo',
          subtitle: 'Você pode escolher um monstro adversário para mover para uma coluna adjacente vazia.',
          optional: true,
          effectKey: 'cao_move_target',
          options: moveTargets,
        });
      }
      break;
    }

    case 25: {
      // Titã de Obsidiana: summoner loses 2 PV (unless Oferenda de Rocha #35), opponent of summoner draws 1 & may special summon base ATK <= 4
      const summonerId = monster.summonerId;
      const summonerOpp = getOpponent(summonerId);
      if (state.players[summonerId].rockOfferingCharges > 0) {
        state.players[summonerId].rockOfferingCharges -= 1;
        addLog(
          state,
          `Oferenda de Rocha cancelou a perda de 2 PV do Titã de Obsidiana.`,
          'spell',
          35
        );
      } else {
        changePv(state, summonerId, -2, 25, 'Titã de Obsidiana (contrapartida)');
      }

      // Opponent draws 1 card
      if (!drawCard(state, summonerOpp, 'Titã de Obsidiana')) return;

      // Opponent may special summon monster base ATK <= 4 from hand to empty slot
      const oppState = state.players[summonerOpp];
      const emptyCols = COLUMNS.filter(
        (c) => oppState.monsters[c] === null && !isColumnLockedForSummon(state, summonerOpp, c)
      );
      const eligibleCards = oppState.hand.filter((c) => {
        const d = getCard(c.cardId);
        return d.category === 'monster' && (d.baseAtk ?? 99) <= 4;
      });
      if (emptyCols.length > 0 && eligibleCards.length > 0) {
        enqueueChoice(state, {
          kind: 'choice',
          promptId: allocId(state, 'ch'),
          player: summonerOpp,
          sourceCardId: 25,
          title: 'Titã de Obsidiana — Invocação Especial',
          subtitle: 'Você pode invocar especialmente um monstro da sua mão com ATK base até 4.',
          optional: true,
          effectKey: 'tita_opponent_summon_card',
          options: eligibleCards.map((c) => ({
            id: c.instanceId,
            label: `${getCard(c.cardId).name} (ATK ${getCard(c.cardId).baseAtk})`,
            description: getCard(c.cardId).roleSummary,
            cardId: c.cardId,
            instanceId: c.instanceId,
            zone: 'hand',
          })),
        });
      }
      break;
    }

    case 29: {
      // Escavador de Rocha: if controls another allied Orun with base ATK >= 5, draw 1
      const hasHeavyOrun = ps.monsters.some((m) => {
        if (!m || m.instanceId === monster.instanceId) return false;
        const d = getCard(m.cardId);
        return d.archetype === 'orun' && (d.baseAtk ?? 0) >= 5;
      });
      if (hasHeavyOrun) {
        drawCard(state, controller, 'Escavador de Rocha');
      }
      break;
    }

    case 32: {
      // Arauto Sísmico: optional Swap Position between 2 allied monsters
      const occupied = COLUMNS.filter((c) => ps.monsters[c] !== null);
      if (occupied.length >= 2) {
        const pairs: ChoiceOption[] = [];
        for (let i = 0; i < occupied.length; i++) {
          for (let j = i + 1; j < occupied.length; j++) {
            const cA = occupied[i];
            const cB = occupied[j];
            pairs.push({
              id: `${cA}:${cB}`,
              label: `${getCard(ps.monsters[cA]!.cardId).name} (${colLabel(cA)}) ↔ ${getCard(ps.monsters[cB]!.cardId).name} (${colLabel(cB)})`,
              description: 'Preserva equipamentos e modificadores',
              col: cA,
              secondaryCol: cB,
            });
          }
        }
        enqueueChoice(state, {
          kind: 'choice',
          promptId: allocId(state, 'ch'),
          player: controller,
          sourceCardId: 32,
          title: 'Arauto Sísmico — Trocar de Posição',
          subtitle: 'Você pode trocar dois monstros aliados de coluna (preserva equipamentos e modificadores).',
          optional: true,
          effectKey: 'arauto_sismico_swap',
          options: pairs,
        });
      }
      break;
    }

    case 38: {
      // Lobo das Colunas: if summoned on Col 1 (0) or Col 4 (3), +1 ATK until end of turn
      if (col === 0 || col === 3) {
        if (
          tryApplyPersistentModifier(
            state,
            controller,
            monster,
            {
              sourceInstanceId: monster.instanceId,
              sourceCardId: 38,
              sourceOwnerId: controller,
              value: 1,
              duration: 'end_of_turn',
              label: 'Lobo das Colunas (+1)',
            },
            controller
          )
        ) {
          addLog(state, `Lobo das Colunas recebeu +1 ATK na ${colLabel(col)}.`, 'neutral', 38);
        }
      }
      break;
    }

    case 40: {
      // Víbora da Fenda: optional -1 ATK until end of turn on enemy monster in same column without persistent mod
      const enemy = opp.monsters[col];
      if (enemy && enemy.persistentModifier === null) {
        enqueueChoice(state, {
          kind: 'choice',
          promptId: allocId(state, 'ch'),
          player: controller,
          sourceCardId: 40,
          title: 'Víbora da Fenda — Peçonha',
          subtitle: `Aplicar -1 ATK até o fim do turno em ${getCard(enemy.cardId).name} (${colLabel(col)})?`,
          optional: true,
          effectKey: 'vibora_debuff',
          options: [
            {
              id: enemy.instanceId,
              label: `Aplicar -1 ATK em ${getCard(enemy.cardId).name}`,
              cardId: enemy.cardId,
              instanceId: enemy.instanceId,
              player: oppId,
              col,
            },
          ],
          context: { sourceInstanceId: monster.instanceId },
        });
      }
      break;
    }

    case 41: {
      // Coruja Vigia: look at up to 2 top cards of deck, return in chosen order, then draw 1
      if (ps.deck.length === 0) {
        drawCard(state, controller, 'Coruja Vigia');
      } else if (ps.deck.length === 1) {
        drawCard(state, controller, 'Coruja Vigia');
      } else {
        const first = ps.deck[0];
        const second = ps.deck[1];
        enqueueChoice(state, {
          kind: 'choice',
          promptId: allocId(state, 'ch'),
          player: controller,
          sourceCardId: 41,
          title: 'Coruja Vigia — Ordenar Topo do Deck',
          subtitle: 'A carta escolhida para o topo será comprada imediatamente.',
          optional: false,
          effectKey: 'coruja_order',
          options: [
            {
              id: 'keep',
              label: `Comprar ${getCard(first.cardId).name}`,
              description: `Deixar ${getCard(second.cardId).name} como próxima do deck`,
              cardId: first.cardId,
              order: [first.instanceId, second.instanceId],
            },
            {
              id: 'swap',
              label: `Comprar ${getCard(second.cardId).name}`,
              description: `Deixar ${getCard(first.cardId).name} como próxima do deck`,
              cardId: second.cardId,
              order: [second.instanceId, first.instanceId],
            },
          ],
        });
      }
      break;
    }

    case 43: {
      // Falcão Batedor: optional pick 1 column where opponent has Permanent Spell or attached equipment -> draw 1
      const validCols = COLUMNS.filter((c) => columnHasAlliedPermanent(state, oppId, c));
      if (validCols.length > 0) {
        enqueueChoice(state, {
          kind: 'choice',
          promptId: allocId(state, 'ch'),
          player: controller,
          sourceCardId: 43,
          title: 'Falcão Batedor — Reconhecimento',
          subtitle: 'Escolha uma coluna com Magia Permanente adversária para comprar 1 carta.',
          optional: true,
          effectKey: 'falcao_column',
          options: validCols.map((c) => ({
            id: `${c}`,
            label: `${colLabel(c)} (comprar 1 carta)`,
            col: c,
          })),
        });
      }
      break;
    }
  }
}

// ============================================================================
// COMBAT PHASE (GDD §5 — Coluna 1 -> 2 -> 3 -> 4)
// ============================================================================

function enterCombatPhase(state: GameState): void {
  const active = state.activePlayer;
  const ps = state.players[active];

  // End-of-Action-Phase triggers (GDD §3.3): #44 Javali Escavador
  for (const col of COLUMNS) {
    const m = ps.monsters[col];
    if (m && m.cardId === 44 && ps.hand.length <= 2) {
      addLog(state, `Javali Escavador (${colLabel(col)}) disparou ao fim da Fase de Ação.`, 'neutral', 44);
      if (!drawCard(state, active, 'Javali Escavador')) return;
    }
  }

  state.phase = 'combat';
  state.combatColumn = 0;
  state.combatAwaitingDecision = false;
  addLog(state, `Fase de Combate de ${ps.name}.`, 'combat');
  advanceCombatWindow(state, true);
}

function advanceCombatWindow(state: GameState, starting = false): void {
  if (state.outcome || state.phase !== 'combat') return;
  const ps = state.players[state.activePlayer];
  let col: number = starting ? 0 : state.combatColumn + 1;

  while (col <= 3) {
    const c = col as ColumnIndex;
    const m = ps.monsters[c];
    if (m && m.isReady && !m.hasAttackedThisTurn) {
      state.combatColumn = c;
      state.combatAwaitingDecision = true;
      return;
    }
    col++;
  }

  // All 4 column windows completed
  state.combatAwaitingDecision = false;
  finishTurn(state);
}

function resolveDeclaredAttack(state: GameState, event: PendingEvent): void {
  const attackerPlayer = event.initiatorId;
  const defenderPlayer = getOpponent(attackerPlayer);
  const col = event.attackColumn!;

  // Revalidate attacker (GDD §5.4 / §12.4)
  const atkFound = event.attackerInstanceId ? findMonsterById(state, event.attackerInstanceId) : null;
  if (!atkFound || atkFound.player !== attackerPlayer || atkFound.col !== col) {
    addLog(state, `Ataque na ${colLabel(col)} foi cancelado (atacante deixou a coluna).`, 'combat');
    state.combatResumeAfterPending = true;
    pumpPromptQueue(state);
    return;
  }

  const attacker = atkFound.monster;
  const defender = state.players[defenderPlayer].monsters[col];

  // #50 Fosso de Espinhos: when enemy declares attack in this column with current ATK <= 4, attacker loses 1 PV
  const defSpell = state.players[defenderPlayer].spells[col];
  if (defSpell && defSpell.cardId === 50 && getCurrentAtk(attacker) <= 4) {
    changePv(state, attackerPlayer, -1, 50, 'Fosso de Espinhos');
  }

  if (!defender) {
    // Empty column attack (GDD §5.3): floor(combatAtk / 3) ALWAYS regardless of other columns!
    const atkVal = getCombatAtk(state, attackerPlayer, attacker, {
      isAttacker: true,
      defender: null,
      activeCombat: true,
    });
    const rawDamage = Math.floor(atkVal / 3);
    const reduction = event.emptyColumnDamageReduction ?? 0;
    const finalDamage = Math.max(0, rawDamage - reduction);

    emitVisual(state, {
      eventType: 'impact',
      cardId: attacker.cardId,
      source: { player: attackerPlayer, zone: 'monster', col, instanceId: attacker.instanceId },
      target: { player: defenderPlayer, zone: 'monster', col },
      value: finalDamage,
      result: `Coluna vazia: floor(${atkVal}/3) = ${rawDamage}${reduction > 0 ? ` (-${reduction})` : ''}`,
    });

    if (finalDamage > 0) {
      changePv(
        state,
        defenderPlayer,
        -finalDamage,
        attacker.cardId,
        `ataque a coluna vazia (${getCard(attacker.cardId).name}, ATK ${atkVal})`
      );
    } else {
      addLog(
        state,
        `${getCard(attacker.cardId).name} atacou ${colLabel(col)} vazia (ATK ${atkVal}) — 0 de dano aos PV.`,
        'combat',
        attacker.cardId
      );
    }

    cleanupAfterCombat(attacker, null);
    recalculateContinuousModifiers(state);
    if (checkMatchEnd(state)) return;
    state.combatResumeAfterPending = true;
    pumpPromptQueue(state);
    return;
  }

  // Occupied column: compare combat ATK (GDD §5.2)
  const atkVal = getCombatAtk(state, attackerPlayer, attacker, {
    isAttacker: true,
    defender,
    activeCombat: true,
  });
  const defVal = getCombatAtk(state, defenderPlayer, defender, {
    isAttacker: false,
    defender: null,
    activeCombat: true,
  });

  const atkCard = getCard(attacker.cardId);
  const defCard = getCard(defender.cardId);
  const defCurrentBeforeCombat = getCurrentAtk(defender);

  emitVisual(state, {
    eventType: 'impact',
    cardId: attacker.cardId,
    source: { player: attackerPlayer, zone: 'monster', col, instanceId: attacker.instanceId },
    target: { player: defenderPlayer, zone: 'monster', col, instanceId: defender.instanceId },
    value: Math.abs(atkVal - defVal),
    result: `${atkVal} vs ${defVal}`,
  });

  addLog(
    state,
    `Combate na ${colLabel(col)}: ${atkCard.name} (${atkVal}) vs ${defCard.name} (${defVal}).`,
    'combat',
    attacker.cardId
  );

  let destroyedCount = 0;

  if (atkVal > defVal) {
    // Defender loses
    const wall = defender.attachedEquipment.find((eq) => eq.cardId === 34);
    if (wall) {
      // #34 Muralha de Pedra replaces destruction and cancels PV damage from diff & linked attack damage
      destroyPermanent(state, defenderPlayer, 'equipment', col, wall.instanceId, 'substituiu destruição em combate');
      addLog(state, `Muralha de Pedra protegeu ${defCard.name} e anulou a perda de PV!`, 'spell', 34);
    } else {
      const diff = atkVal - defVal;
      let extraDamageToDef = 0;
      // #47 Touro de Campo: when destroys monster with current ATK <= 3, +1 PV loss
      if (attacker.cardId === 47 && defCurrentBeforeCombat <= 3) {
        extraDamageToDef += 1;
      }
      const reductions = computeCombatLossReduction(defender);
      const totalLoss = Math.max(0, diff + extraDamageToDef - reductions);

      removeMonsterToDiscard(state, defenderPlayer, col, 'destroy', 'combate');
      destroyedCount += 1;

      if (totalLoss > 0) {
        changePv(
          state,
          defenderPlayer,
          -totalLoss,
          attacker.cardId,
          `combate na ${colLabel(col)}${reductions > 0 ? ` (reduzido em ${reductions})` : ''}`
        );
      } else {
        addLog(state, `Dano de combate a ${state.players[defenderPlayer].name} foi totalmente reduzido a 0.`, 'combat');
      }

      // #39 Urso de Pedra (defender destroyed in combat): attacker controller loses 1 PV
      if (defender.cardId === 39) {
        changePv(state, attackerPlayer, -1, 39, 'Urso de Pedra (destruído em combate)');
      }

      // #27 Devorador de Pedra: Mandíbula de Ruína (optional destroy opponent permanent in same column)
      if (attacker.cardId === 27 && state.players[attackerPlayer].monsters[col]?.instanceId === attacker.instanceId) {
        queueDevoradorPrompt(state, attackerPlayer, defenderPlayer, col);
      }

      // #17 Rastreador de Brasas: optional Move to empty allied slot
      if (
        attacker.cardId === 17 &&
        canControllerMoveAllies(state, attackerPlayer) &&
        state.players[attackerPlayer].monsters[col]?.instanceId === attacker.instanceId
      ) {
        queueRastreadorPrompt(state, attackerPlayer, attacker, col);
      }
    }
  } else if (defVal > atkVal) {
    // Attacker loses
    const wall = attacker.attachedEquipment.find((eq) => eq.cardId === 34);
    if (wall) {
      destroyPermanent(state, attackerPlayer, 'equipment', col, wall.instanceId, 'substituiu destruição em combate');
      addLog(state, `Muralha de Pedra protegeu ${atkCard.name} e anulou a perda de PV!`, 'spell', 34);
    } else {
      const diff = defVal - atkVal;
      let extraDamageToAtk = 0;
      const atkCurrentBeforeCombat = getCurrentAtk(attacker);
      if (defender.cardId === 47 && atkCurrentBeforeCombat <= 3) {
        extraDamageToAtk += 1;
      }
      const reductions = computeCombatLossReduction(attacker);
      const totalLoss = Math.max(0, diff + extraDamageToAtk - reductions);

      removeMonsterToDiscard(state, attackerPlayer, col, 'destroy', 'combate');
      destroyedCount += 1;

      if (totalLoss > 0) {
        changePv(
          state,
          attackerPlayer,
          -totalLoss,
          defender.cardId,
          `contra-combate na ${colLabel(col)}${reductions > 0 ? ` (reduzido em ${reductions})` : ''}`
        );
      } else {
        addLog(state, `Dano de combate a ${state.players[attackerPlayer].name} foi totalmente reduzido a 0.`, 'combat');
      }

      if (attacker.cardId === 39) {
        changePv(state, defenderPlayer, -1, 39, 'Urso de Pedra (destruído em combate)');
      }

      if (defender.cardId === 27 && state.players[defenderPlayer].monsters[col]?.instanceId === defender.instanceId) {
        queueDevoradorPrompt(state, defenderPlayer, attackerPlayer, col);
      }

      if (
        defender.cardId === 17 &&
        canControllerMoveAllies(state, defenderPlayer) &&
        state.players[defenderPlayer].monsters[col]?.instanceId === defender.instanceId
      ) {
        queueRastreadorPrompt(state, defenderPlayer, defender, col);
      }
    }
  } else {
    // TIE: both destroyed simultaneously, NO difference PV damage (GDD §5.2)
    const tieGroup = allocId(state, 'tie');
    const atkWall = attacker.attachedEquipment.find((eq) => eq.cardId === 34);
    const defWall = defender.attachedEquipment.find((eq) => eq.cardId === 34);

    let atkDestroyed = false;
    let defDestroyed = false;

    if (atkWall) {
      destroyPermanent(state, attackerPlayer, 'equipment', col, atkWall.instanceId, 'substituiu empate em combate');
    } else {
      removeMonsterToDiscard(state, attackerPlayer, col, 'destroy', 'empate de combate', tieGroup);
      destroyedCount += 1;
      atkDestroyed = true;
    }

    if (defWall) {
      destroyPermanent(state, defenderPlayer, 'equipment', col, defWall.instanceId, 'substituiu empate em combate');
    } else {
      removeMonsterToDiscard(state, defenderPlayer, col, 'destroy', 'empate de combate', tieGroup);
      destroyedCount += 1;
      defDestroyed = true;
    }

    addLog(state, `Empate na ${colLabel(col)} — sem dano por diferença.`, 'combat');

    // Urso de Pedra (#39) still fires on tie destruction (GDD §11.4 #39)!
    if (atkDestroyed && attacker.cardId === 39) {
      changePv(state, defenderPlayer, -1, 39, 'Urso de Pedra (empate em combate)');
    }
    if (defDestroyed && defender.cardId === 39) {
      changePv(state, attackerPlayer, -1, 39, 'Urso de Pedra (empate em combate)');
    }
    // Devorador de Pedra (#27) only fires if it REMAINS on field (e.g. saved by Muralha de Pedra)
    if (!atkDestroyed && defDestroyed && attacker.cardId === 27) {
      queueDevoradorPrompt(state, attackerPlayer, defenderPlayer, col);
    }
    if (!defDestroyed && atkDestroyed && defender.cardId === 27) {
      queueDevoradorPrompt(state, defenderPlayer, attackerPlayer, col);
    }
    // Rastreador de Brasas (#17) also fires on tie if saved by Muralha de Pedra (#34) while opponent was destroyed
    if (
      !atkDestroyed &&
      defDestroyed &&
      attacker.cardId === 17 &&
      canControllerMoveAllies(state, attackerPlayer) &&
      state.players[attackerPlayer].monsters[col]?.instanceId === attacker.instanceId
    ) {
      queueRastreadorPrompt(state, attackerPlayer, attacker, col);
    }
    if (
      !defDestroyed &&
      atkDestroyed &&
      defender.cardId === 17 &&
      canControllerMoveAllies(state, defenderPlayer) &&
      state.players[defenderPlayer].monsters[col]?.instanceId === defender.instanceId
    ) {
      queueRastreadorPrompt(state, defenderPlayer, defender, col);
    }
  }

  // Cleanup combat-only modifiers & Fratura Tectônica suspension
  cleanupAfterCombat(attacker, defender);

  // Batch Pira de Cinzas counters (simultaneous destructions counted before 3-limit check!)
  if (destroyedCount > 0) {
    notifyMonsterDestructionsBatch(state, destroyedCount);
  }

  recalculateContinuousModifiers(state);
  if (checkMatchEnd(state)) return;

  state.combatResumeAfterPending = true;
  pumpPromptQueue(state);
}

function computeCombatLossReduction(loser: FieldMonster): number {
  let reduction = 0;
  // #08 Placa de Têmpera (cumulative for each copy attached!)
  for (const eq of loser.attachedEquipment) {
    if (eq.cardId === 8) reduction += 1;
  }
  // #45 Tartaruga Couraçada
  if (loser.cardId === 45) reduction += 1;
  return reduction;
}

function cleanupAfterCombat(attacker: FieldMonster | null, defender: FieldMonster | null): void {
  for (const m of [attacker, defender]) {
    if (!m) continue;
    m.combatModifiers = [];
    m.suspendPositiveNextCombat = false;
  }
}

function queueDevoradorPrompt(
  state: GameState,
  controller: PlayerId,
  oppId: PlayerId,
  col: ColumnIndex
): void {
  const perms = getAllPermanentTargets(state, oppId).filter((t) => t.col === col);
  if (perms.length === 0) return;
  enqueueChoice(state, {
    kind: 'choice',
    promptId: allocId(state, 'ch'),
    player: controller,
    sourceCardId: 27,
    title: 'Devorador de Pedra — Mandíbula de Ruína',
    subtitle: `Você pode destruir uma Magia Permanente adversária na ${colLabel(col)}.`,
    optional: true,
    effectKey: 'devorador_destroy_perm',
    options: perms.map((pm) => ({
      id: `${pm.zone}:${pm.col}:${pm.instanceId}`,
      label: getCard(pm.cardId).name,
      description: pm.zone === 'equipment' ? 'Equipamento anexado' : 'Zona de Magia',
      cardId: pm.cardId,
      instanceId: pm.instanceId,
      player: oppId,
      col: pm.col,
      zone: pm.zone,
    })),
  });
}

function queueRastreadorPrompt(
  state: GameState,
  controller: PlayerId,
  monster: FieldMonster,
  col: ColumnIndex
): void {
  const empties = COLUMNS.filter((c) => state.players[controller].monsters[c] === null);
  if (empties.length === 0) return;
  enqueueChoice(state, {
    kind: 'choice',
    promptId: allocId(state, 'ch'),
    player: controller,
    sourceCardId: 17,
    title: 'Rastreador de Brasas — Mover',
    subtitle:
      'Você pode mover Rastreador de Brasas para uma coluna aliada vazia (remove equipamentos/modificadores).',
    optional: true,
    effectKey: 'rastreador_move_dest',
    options: empties.map((c) => ({
      id: `${c}`,
      label: `Mover para ${colLabel(c)}`,
      col: c,
    })),
    context: { fromCol: col, instanceId: monster.instanceId },
  });
}

/**
 * Unified sacrifice resolver (GDD §4.4, §11.1 #05, §11.4 #37).
 * - Voluntary sacrifice draws the normal bonus card FIRST, then #37 Corvo Carniceiro draws its extra card.
 * - Effect sacrifice triggers #37 Corvo Carniceiro automatically regardless of sacrifice method.
 * - #05 Aprendiz da Bigorna triggers ONLY on voluntary sacrifice per GDD §11.1 #05 literal text.
 */
export function sacrificeMonster(
  state: GameState,
  controller: PlayerId,
  col: ColumnIndex,
  reason: string,
  opts: { isVoluntary: boolean }
): FieldMonster | null {
  const sacrificed = removeMonsterToDiscard(state, controller, col, 'sacrifice', reason);
  if (!sacrificed) return null;

  if (opts.isVoluntary) {
    if (!drawCard(state, controller, 'sacrifício voluntário')) {
      return sacrificed;
    }
  }

  // #37 Corvo Carniceiro: extra draw on ANY sacrifice method (after normal draw when voluntary)
  if (sacrificed.cardId === 37) {
    if (!drawCard(state, controller, 'Corvo Carniceiro')) {
      return sacrificed;
    }
  }

  // #05 Aprendiz da Bigorna: optional 1 direct PV damage to opponent on voluntary sacrifice
  if (opts.isVoluntary && sacrificed.cardId === 5) {
    enqueueChoice(state, {
      kind: 'choice',
      promptId: allocId(state, 'ch'),
      player: controller,
      sourceCardId: 5,
      title: 'Aprendiz da Bigorna',
      subtitle: 'Você pode causar 1 PV de dano direto ao oponente.',
      optional: true,
      effectKey: 'aprendiz_damage',
      options: [{ id: 'deal-1', label: 'Causar 1 PV de dano ao oponente', cardId: 5 }],
    });
  }

  return sacrificed;
}

// ============================================================================
// SPELL VALIDATION & TARGETING (ALL SPELLS 07-12, 19-24, 33-36, 49-54, 63)
// ============================================================================

export function canSpellBeActivated(
  state: GameState,
  player: PlayerId,
  cardId: number
): ActionValidation {
  if (state.outcome) return { valid: false, reason: 'A partida já terminou.' };
  if (state.pending) return { valid: false, reason: 'Resolva a escolha ou resposta pendente primeiro.' };
  if (state.activePlayer !== player || state.phase !== 'action') {
    return { valid: false, reason: 'Só pode ser ativada na sua Fase de Ação.' };
  }

  const card = getCard(cardId);
  if (card.category === 'monster') return { valid: false, reason: 'Monstros entram por Invocação.' };
  if (card.category === 'response') {
    return { valid: false, reason: 'Cartas Resposta só ativam quando seu gatilho ocorrer.' };
  }

  const ps = state.players[player];
  const oppId = getOpponent(player);
  const opp = state.players[oppId];

  switch (cardId) {
    case 7: {
      // Lâmina Rubra: allied monster without persistent mod
      const ok = ps.monsters.some((m) => m && m.persistentModifier === null);
      return ok
        ? { valid: true }
        : { valid: false, reason: 'Exige um monstro aliado sem modificador persistente de ATK.' };
    }
    case 8:
    case 34: {
      // Placa de Têmpera / Muralha de Pedra: any allied monster
      const ok = ps.monsters.some(Boolean);
      return ok ? { valid: true } : { valid: false, reason: 'Exige um monstro aliado em campo.' };
    }
    case 9:
    case 22:
    case 49:
    case 50: {
      // Permanent Spells occupying Spell Zone
      const ok = COLUMNS.some(
        (c) => ps.spells[c] === null && !isSpellZoneLocked(state, player, c)
      );
      return ok
        ? { valid: true }
        : { valid: false, reason: 'Nenhuma Zona de Magia livre e desbloqueada.' };
    }
    case 10: {
      // Desmontar Peça: always activatable (destroys enemy permanent, OR draws 1 if none!)
      return { valid: true };
    }
    case 11: {
      // Reparo de Campo: requires >= 1 equipped allied monster
      const ok = countEquippedMonsters(state, player) >= 1;
      return ok
        ? { valid: true }
        : { valid: false, reason: 'Exige pelo menos um monstro aliado equipado.' };
    }
    case 12: {
      // Falha de Têmpera: enemy monster with active persistent ATK modifier
      const ok = opp.monsters.some((m) => m && m.persistentModifier !== null);
      return ok
        ? { valid: true }
        : { valid: false, reason: 'Nenhum monstro adversário tem modificador persistente de ATK.' };
    }
    case 19: {
      // Rajada Repulsora: enemy movable monster + empty enemy column
      const hasEmpty = opp.monsters.some((m) => m === null);
      const hasMovable = opp.monsters.some(
        (m) => m && !isProtectedFromEnemyMove(state, oppId, m)
      );
      if (!hasEmpty) return { valid: false, reason: 'Não há coluna vazia no lado adversário.' };
      if (!hasMovable) return { valid: false, reason: 'Nenhum monstro adversário pode sofrer Mover.' };
      return { valid: true };
    }
    case 20: {
      // Fagulha de Ruptura: requires allied Mago or Ladino
      const ok = ps.monsters.some((m) => {
        if (!m) return false;
        const cls = getMonsterClass(getCard(m.cardId));
        return cls === 'Mago' || cls === 'Ladino';
      });
      return ok
        ? { valid: true }
        : { valid: false, reason: 'Exige controlar um monstro Mago ou Ladino.' };
    }
    case 21: {
      // Fumaça Cegante: enemy monster without persistent modifier
      const ok = opp.monsters.some((m) => m && m.persistentModifier === null);
      return ok
        ? { valid: true }
        : { valid: false, reason: 'Todos os monstros inimigos já têm modificador persistente.' };
    }
    case 23: {
      // Vento de Brasa: 2 occupied allied monster zones
      const ok = countAlliedMonsters(state, player) >= 2;
      return ok
        ? { valid: true }
        : { valid: false, reason: 'Exige pelo menos dois monstros aliados em campo.' };
    }
    case 24: {
      // Extinção de Chamas: at least 1 permanent or equipment in ANY column on either side
      const ok = COLUMNS.some((c) => columnHasAnyPermanent(state, c));
      return ok
        ? { valid: true }
        : { valid: false, reason: 'Não há Magias Permanentes nem equipamentos em campo.' };
    }
    case 33: {
      // Tremor de Terra (GDD §7.1, §11.3 #33, §12.2): global effect with no target clause — always activatable.
      return { valid: true };
    }
    case 35: {
      // Oferenda de Rocha: requires Titã de Obsidiana (#25) in hand + legal empty monster zone
      const hasTitan = ps.hand.some((c) => c.cardId === 25);
      const hasSlot = COLUMNS.some(
        (c) => ps.monsters[c] === null && !isColumnLockedForSummon(state, player, c)
      );
      if (!hasTitan) return { valid: false, reason: 'Exige Titã de Obsidiana na sua mão.' };
      if (!hasSlot) return { valid: false, reason: 'Exige uma Zona de Monstro vazia e legal.' };
      return { valid: true };
    }
    case 36: {
      // Fratura Tectônica: enemy monster with positive ATK modifier active
      const ok = opp.monsters.some(
        (m) =>
          m &&
          ((m.persistentModifier && m.persistentModifier.value > 0) ||
            m.combatModifiers.some((cm) => cm.value > 0))
      );
      return ok
        ? { valid: true }
        : { valid: false, reason: 'Nenhum monstro inimigo possui modificador positivo de ATK.' };
    }
    case 51: {
      // Instinto de Matilha: allied Monstro class without persistent mod
      const ok = ps.monsters.some(
        (m) => m && getMonsterClass(getCard(m.cardId)) === 'Monstro' && m.persistentModifier === null
      );
      return ok
        ? { valid: true }
        : { valid: false, reason: 'Exige aliado da classe Monstro sem modificador persistente.' };
    }
    case 52: {
      // Troca de Trilha: Move allied monster to empty allied slot
      if (!canControllerMoveAllies(state, player)) {
        return { valid: false, reason: 'Colosso da Bigorna impede Mover aliados.' };
      }
      const hasAlly = countAlliedMonsters(state, player) >= 1;
      const hasEmpty = ps.monsters.some((m) => m === null);
      if (!hasAlly || !hasEmpty) {
        return { valid: false, reason: 'Exige um monstro aliado e uma coluna aliada vazia.' };
      }
      return { valid: true };
    }
    case 53: {
      // Dissipar Encanto: any monster on either side with persistent mod
      const ok = (['player', 'ai'] as PlayerId[]).some((p) =>
        state.players[p].monsters.some((m) => m && m.persistentModifier !== null)
      );
      return ok
        ? { valid: true }
        : { valid: false, reason: 'Nenhum monstro em campo tem modificador persistente.' };
    }
    case 54: {
      // Fôlego do Caçador: no allied Hero in play
      const ok = !controllerHasHero(state, player);
      return ok
        ? { valid: true }
        : { valid: false, reason: 'Não pode ser ativada enquanto você controlar um Herói.' };
    }
    case 63: {
      // Quebra-Rocha: enemy monster with current ATK >= 6
      const ok = opp.monsters.some((m) => m && getCurrentAtk(m) >= 6);
      return ok
        ? { valid: true }
        : { valid: false, reason: 'Nenhum monstro inimigo possui ATK atual 6 ou mais.' };
    }
  }
  return { valid: false, reason: 'Carta inválida.' };
}

export function canRecycleSpell(
  state: GameState,
  player: PlayerId,
  handInstanceId: string
): ActionValidation {
  if (state.outcome) return { valid: false, reason: 'A partida já terminou.' };
  if (state.pending) return { valid: false, reason: 'Resolva a ação pendente primeiro.' };
  if (state.activePlayer !== player || state.phase !== 'action') {
    return { valid: false, reason: 'Reciclagem só pode ser usada na sua Fase de Ação.' };
  }
  const ps = state.players[player];
  if (ps.recycledThisTurn) {
    return { valid: false, reason: 'Reciclagem já foi usada neste turno (máx. 1× por turno).' };
  }
  if (ps.deck.length <= 5) {
    return { valid: false, reason: 'Reciclagem bloqueada: o deck precisa ter mais de 5 cartas.' };
  }
  const inst = ps.hand.find((c) => c.instanceId === handInstanceId);
  if (!inst) return { valid: false, reason: 'Carta não está na mão.' };
  const card = getCard(inst.cardId);
  if (card.subType !== 'instant_spell') {
    return { valid: false, reason: 'Apenas Magias Instantâneas (não Resposta) podem ser recicladas.' };
  }
  const actCheck = canSpellBeActivated(state, player, card.id);
  if (actCheck.valid) {
    return { valid: false, reason: 'Só é possível reciclar uma Magia Instantânea sem alvo/condição legal.' };
  }
  return { valid: true };
}

export function validateAction(state: GameState, action: GameAction): ActionValidation {
  if (action.type === 'FORFEIT') {
    return state.outcome ? { valid: false, reason: 'Partida encerrada.' } : { valid: true };
  }
  if (state.outcome) return { valid: false, reason: 'A partida já terminou.' };

  if (state.pending) {
    if (state.pending.kind === 'response_window') {
      if (action.type !== 'ACTIVATE_RESPONSE' && action.type !== 'PASS_RESPONSE') {
        return { valid: false, reason: 'Aguardando decisão na janela de Carta Resposta.' };
      }
      if (action.player !== state.pending.priorityPlayer) {
        return { valid: false, reason: 'Não é sua vez de responder.' };
      }
      if (action.type === 'ACTIVATE_RESPONSE') {
        const legals = getLegalResponses(
          state,
          action.player,
          state.pending.event,
          state.pending.usedCardIds
        );
        const match = legals.find((l) => l.instance.instanceId === action.handInstanceId);
        if (!match) return { valid: false, reason: 'Carta Resposta inválida para este evento.' };
        if (match.card.id === 57) {
          if (action.chosenDestCol === undefined || !match.destCols?.includes(action.chosenDestCol)) {
            return {
              valid: false,
              reason: 'Escolha uma coluna adjacente vazia válida para Passo de Fuligem.',
            };
          }
        }
        if (match.card.id === 60 || match.card.id === 62) {
          if (action.chosenSwapCol === undefined || !match.swapCols?.includes(action.chosenSwapCol)) {
            return {
              valid: false,
              reason: `Escolha uma coluna adjacente ocupada válida para ${match.card.name}.`,
            };
          }
        }
      }
      return { valid: true };
    }
    if (state.pending.kind === 'choice') {
      if (action.type !== 'RESOLVE_CHOICE') {
        return { valid: false, reason: 'Resolva a escolha pendente primeiro.' };
      }
      if (action.player !== state.pending.player) {
        return { valid: false, reason: 'Aguardando escolha do adversário.' };
      }
      if (action.optionId === null && !state.pending.optional) {
        return { valid: false, reason: 'Esta escolha é obrigatória.' };
      }
      if (
        action.optionId !== null &&
        !state.pending.options.some((o) => o.id === action.optionId)
      ) {
        return { valid: false, reason: 'Opção inválida.' };
      }
      return { valid: true };
    }
  }

  if (action.player !== state.activePlayer) {
    return { valid: false, reason: 'Aguarde o seu turno.' };
  }

  const ps = state.players[action.player];

  switch (action.type) {
    case 'NORMAL_SUMMON': {
      if (state.phase !== 'action') return { valid: false, reason: 'Só é possível invocar na Fase de Ação.' };
      if (ps.normalSummonsUsed >= ps.maxNormalSummons) {
        return { valid: false, reason: `Limite de Invocação Normal atingido (${ps.maxNormalSummons}/turno).` };
      }
      const inst = ps.hand.find((c) => c.instanceId === action.handInstanceId);
      if (!inst) return { valid: false, reason: 'Carta não encontrada na mão.' };
      if (getCard(inst.cardId).category !== 'monster') {
        return { valid: false, reason: 'Apenas monstros podem ser invocados.' };
      }
      if (ps.monsters[action.col] !== null) {
        return { valid: false, reason: `${colLabel(action.col)} já está ocupada.` };
      }
      if (isColumnLockedForSummon(state, action.player, action.col)) {
        return { valid: false, reason: 'Golias Rúnico bloqueia invocações na Coluna 4.' };
      }
      return { valid: true };
    }

    case 'VOLUNTARY_MOVE': {
      if (state.phase !== 'action') return { valid: false, reason: 'Só na Fase de Ação.' };
      if (ps.bonusActionUsed) return { valid: false, reason: 'Ação bônus voluntária já utilizada neste turno.' };
      if (!canControllerMoveAllies(state, action.player)) {
        return { valid: false, reason: 'Colosso da Bigorna impede Mover voluntário.' };
      }
      if (!ps.monsters[action.fromCol]) return { valid: false, reason: 'Não há monstro nessa coluna.' };
      if (!isAdjacent(action.fromCol, action.toCol)) {
        return { valid: false, reason: 'Mover voluntário exige coluna adjacente (Col. 1 e 4 não são adjacentes).' };
      }
      if (ps.monsters[action.toCol] !== null) {
        return { valid: false, reason: 'Coluna de destino não está vazia.' };
      }
      return { valid: true };
    }

    case 'VOLUNTARY_SACRIFICE': {
      if (state.phase !== 'action') return { valid: false, reason: 'Só na Fase de Ação.' };
      if (ps.bonusActionUsed) return { valid: false, reason: 'Ação bônus voluntária já utilizada neste turno.' };
      const m = ps.monsters[action.col];
      if (!m) return { valid: false, reason: 'Não há monstro nessa coluna.' };
      if (!m.isReady) {
        return { valid: false, reason: 'O monstro precisa sobreviver a um turno completo do oponente antes de ser sacrificado.' };
      }
      return { valid: true };
    }

    case 'ACTIVATE_SPELL': {
      const inst = ps.hand.find((c) => c.instanceId === action.handInstanceId);
      if (!inst) return { valid: false, reason: 'Carta não encontrada na mão.' };
      const baseCheck = canSpellBeActivated(state, action.player, inst.cardId);
      if (!baseCheck.valid) return baseCheck;
      if (action.target) {
        return validateExplicitSpellTarget(state, action.player, inst.cardId, action.target);
      }
      return { valid: true };
    }

    case 'RECYCLE_SPELL': {
      return canRecycleSpell(state, action.player, action.handInstanceId);
    }

    case 'USE_MONSTER_ABILITY': {
      if (state.phase !== 'action') return { valid: false, reason: 'Só na Fase de Ação.' };
      const m = ps.monsters[action.col];
      if (!m || m.cardId !== 46) return { valid: false, reason: 'Este monstro não possui habilidade ativável.' };
      if (m.usedOncePerTurn) return { valid: false, reason: 'Habilidade já usada neste turno.' };
      if (!isAdjacent(action.col, action.targetCol) || !ps.monsters[action.targetCol]) {
        return { valid: false, reason: 'Escolha um monstro aliado ocupado em coluna adjacente.' };
      }
      return { valid: true };
    }

    case 'ENTER_COMBAT':
    case 'END_TURN': {
      if (state.phase !== 'action') return { valid: false, reason: 'Disponível apenas na Fase de Ação.' };
      return { valid: true };
    }

    case 'DECLARE_ATTACK':
    case 'SKIP_ATTACK': {
      if (state.phase !== 'combat' || !state.combatAwaitingDecision) {
        return { valid: false, reason: 'Nenhuma janela de combate aberta.' };
      }
      if (action.col !== state.combatColumn) {
        return { valid: false, reason: `Resolva a ${colLabel(state.combatColumn)} primeiro.` };
      }
      const m = ps.monsters[action.col];
      if (!m || !m.isReady || m.hasAttackedThisTurn) {
        return { valid: false, reason: 'Monstro não pode atacar agora.' };
      }
      return { valid: true };
    }

    case 'END_COMBAT': {
      if (state.phase !== 'combat') return { valid: false, reason: 'Não está na Fase de Combate.' };
      return { valid: true };
    }

    default:
      return { valid: false, reason: 'Ação não reconhecida.' };
  }
}

function isValidCol(col: unknown): col is ColumnIndex {
  return typeof col === 'number' && Number.isInteger(col) && col >= 0 && col <= 3;
}

function validateExplicitSpellTarget(
  state: GameState,
  player: PlayerId,
  cardId: number,
  target: NonNullable<Extract<GameAction, { type: 'ACTIVATE_SPELL' }>['target']>
): ActionValidation {
  if (target.col !== undefined && !isValidCol(target.col)) {
    return { valid: false, reason: 'Coluna alvo fora do intervalo (1–4).' };
  }
  if (target.destCol !== undefined && !isValidCol(target.destCol)) {
    return { valid: false, reason: 'Coluna de destino fora do intervalo (1–4).' };
  }
  if (target.secondCol !== undefined && !isValidCol(target.secondCol)) {
    return { valid: false, reason: 'Segunda coluna alvo fora do intervalo (1–4).' };
  }

  const ps = state.players[player];
  const oppId = getOpponent(player);
  const opp = state.players[oppId];

  switch (cardId) {
    case 7:
      if (target.col !== undefined) {
        const m = ps.monsters[target.col];
        if (!m || m.persistentModifier !== null) {
          return { valid: false, reason: 'Lâmina Rubra exige aliado sem modificador persistente nessa coluna.' };
        }
      }
      break;
    case 8:
    case 34:
      if (target.col !== undefined && !ps.monsters[target.col]) {
        return { valid: false, reason: 'Escolha uma coluna ocupada por um monstro aliado.' };
      }
      break;
    case 9:
    case 22:
    case 49:
    case 50:
      if (
        target.col !== undefined &&
        (ps.spells[target.col] !== null || isSpellZoneLocked(state, player, target.col))
      ) {
        return { valid: false, reason: 'Zona de Magia selecionada está ocupada ou bloqueada.' };
      }
      break;
    case 10: {
      const perms = getAllPermanentTargets(state, oppId);
      if (perms.length > 0) {
        if (target.equipmentInstanceId || target.targetInstanceId) {
          const id = target.equipmentInstanceId ?? target.targetInstanceId;
          if (!perms.some((p) => p.instanceId === id)) {
            return { valid: false, reason: 'Permanente alvo inválida para Desmontar Peça.' };
          }
        } else if (target.col !== undefined && !perms.some((p) => p.col === target.col)) {
          return { valid: false, reason: 'Não há permanente adversária nessa coluna.' };
        }
      }
      break;
    }
    case 12:
      if (target.col !== undefined && !opp.monsters[target.col]?.persistentModifier) {
        return { valid: false, reason: 'Alvo não possui modificador persistente de ATK.' };
      }
      break;
    case 19:
      if (target.col !== undefined) {
        const em = opp.monsters[target.col];
        if (!em || isProtectedFromEnemyMove(state, oppId, em)) {
          return { valid: false, reason: 'Monstro inimigo selecionado não pode sofrer Mover.' };
        }
      }
      if (target.destCol !== undefined && opp.monsters[target.destCol] !== null) {
        return { valid: false, reason: 'Coluna de destino inimiga não está vazia.' };
      }
      break;
    case 21:
      if (target.col !== undefined) {
        const em = opp.monsters[target.col];
        if (!em || em.persistentModifier !== null) {
          return { valid: false, reason: 'Fumaça Cegante exige inimigo sem modificador persistente.' };
        }
      }
      break;
    case 23:
      if (target.col !== undefined && !ps.monsters[target.col]) {
        return { valid: false, reason: 'Primeira coluna de Vento de Brasa está vazia.' };
      }
      if (target.secondCol !== undefined && !ps.monsters[target.secondCol]) {
        return { valid: false, reason: 'Segunda coluna de Vento de Brasa está vazia.' };
      }
      if (target.col !== undefined && target.secondCol !== undefined && target.col === target.secondCol) {
        return { valid: false, reason: 'Selecione duas colunas aliadas distintas.' };
      }
      break;
    case 24:
      if (target.col !== undefined && !columnHasAnyPermanent(state, target.col)) {
        return { valid: false, reason: 'A coluna escolhida não contém permanentes ou equipamentos.' };
      }
      break;
    case 36:
      if (target.col !== undefined) {
        const em = opp.monsters[target.col];
        const hasPos =
          Boolean(em?.persistentModifier && em.persistentModifier.value > 0) ||
          Boolean(em?.combatModifiers.some((cm) => cm.value > 0));
        if (!em || !hasPos) {
          return { valid: false, reason: 'Alvo não possui modificador positivo de ATK.' };
        }
      }
      break;
    case 51:
      if (target.col !== undefined) {
        const m = ps.monsters[target.col];
        if (!m || getMonsterClass(getCard(m.cardId)) !== 'Monstro' || m.persistentModifier !== null) {
          return {
            valid: false,
            reason: 'Instinto de Matilha exige aliado da classe Monstro sem modificador persistente.',
          };
        }
      }
      break;
    case 52:
      if (target.col !== undefined && !ps.monsters[target.col]) {
        return { valid: false, reason: 'Não há monstro aliado nessa coluna.' };
      }
      if (target.destCol !== undefined && ps.monsters[target.destCol] !== null) {
        return { valid: false, reason: 'Coluna de destino aliada não está vazia.' };
      }
      break;
    case 53:
      if (target.col !== undefined) {
        const side: PlayerId = target.targetPlayer ?? oppId;
        if (!state.players[side].monsters[target.col]?.persistentModifier) {
          return { valid: false, reason: 'O monstro selecionado não possui modificador persistente.' };
        }
      }
      break;
    case 63:
      if (target.col !== undefined) {
        const em = opp.monsters[target.col];
        if (!em || getCurrentAtk(em) < 6) {
          return { valid: false, reason: 'Quebra-Rocha exige monstro inimigo com ATK atual 6 ou mais.' };
        }
      }
      break;
  }
  return { valid: true };
}

// ============================================================================
// MAIN DISPATCHER
// ============================================================================

export function dispatchAction(
  prevState: GameState,
  action: GameAction
): { state: GameState; error?: string } {
  const check = validateAction(prevState, action);
  if (!check.valid) {
    return { state: prevState, error: check.reason };
  }

  const state = cloneState(prevState);
  state.eventBudget = MAX_EVENT_BUDGET;
  clearResolutionSuppressions(state);

  if (action.type === 'FORFEIT') {
    state.forfeitedBy = action.player;
    state.outcome = action.player === 'player' ? 'ai_win' : 'player_win';
    state.outcomeReason = `${state.players[action.player].name} abandonou a partida (sem recompensa de Pontos).`;
    state.phase = 'finished';
    state.pending = null;
    state.promptQueue = [];
    addLog(state, state.outcomeReason, 'system');
    return { state };
  }

  switch (action.type) {
    case 'NORMAL_SUMMON': {
      const ps = state.players[action.player];
      const idx = ps.hand.findIndex((c) => c.instanceId === action.handInstanceId);
      const [inst] = ps.hand.splice(idx, 1);
      ps.normalSummonsUsed += 1;
      placeMonsterOnField(state, inst, action.player, action.player, action.col, false);
      break;
    }

    case 'VOLUNTARY_MOVE': {
      const ps = state.players[action.player];
      ps.bonusActionUsed = true;
      executeRawMove(state, action.player, action.fromCol, action.toCol, action.player, 'ação bônus voluntária');
      checkMatchEnd(state);
      break;
    }

    case 'VOLUNTARY_SACRIFICE': {
      const ps = state.players[action.player];
      ps.bonusActionUsed = true;
      const sacrificed = sacrificeMonster(state, action.player, action.col, 'compra voluntária', {
        isVoluntary: true,
      });
      if (!sacrificed || state.outcome) break;
      recalculateContinuousModifiers(state);
      checkMatchEnd(state);
      pumpPromptQueue(state);
      break;
    }

    case 'RECYCLE_SPELL': {
      const ps = state.players[action.player];
      const idx = ps.hand.findIndex((c) => c.instanceId === action.handInstanceId);
      const [inst] = ps.hand.splice(idx, 1);
      ps.recycledThisTurn = true;
      sendToOwnerDiscard(state, inst);
      emitVisual(state, {
        eventType: 'card-discarded',
        cardId: inst.cardId,
        source: { player: action.player, zone: 'hand', instanceId: inst.instanceId },
        target: { player: action.player, zone: 'discard' },
        result: 'Reciclagem',
      });
      addLog(state, `${ps.name} reciclou ${getCard(inst.cardId).name} e comprou 1 carta.`, 'spell', inst.cardId);
      drawCard(state, action.player, 'Reciclagem');
      break;
    }

    case 'USE_MONSTER_ABILITY': {
      const ps = state.players[action.player];
      const m = ps.monsters[action.col]!;
      m.usedOncePerTurn = true;
      executeSwapPosition(state, action.player, action.col, action.targetCol, 'Raposa Astuta');
      break;
    }

    case 'ACTIVATE_SPELL': {
      resolveSpellActivation(state, action.player, action.handInstanceId, action.target ?? {});
      break;
    }

    case 'ENTER_COMBAT': {
      enterCombatPhase(state);
      break;
    }

    case 'DECLARE_ATTACK': {
      const ps = state.players[action.player];
      const oppId = getOpponent(action.player);
      const attacker = ps.monsters[action.col]!;
      const defender = state.players[oppId].monsters[action.col];
      attacker.hasAttackedThisTurn = true;
      state.combatAwaitingDecision = false;

      emitVisual(state, {
        eventType: 'attack-declared',
        cardId: attacker.cardId,
        source: { player: action.player, zone: 'monster', col: action.col, instanceId: attacker.instanceId },
        target: {
          player: oppId,
          zone: 'monster',
          col: action.col,
          instanceId: defender?.instanceId,
        },
        result: defender ? 'Combate' : 'Coluna vazia',
      });
      addLog(
        state,
        `${getCard(attacker.cardId).name} declarou ataque na ${colLabel(action.col)}${defender ? ` contra ${getCard(defender.cardId).name}` : ' (coluna vazia)'}.`,
        'combat',
        attacker.cardId
      );

      const evt: PendingEvent = {
        eventId: allocId(state, 'evt'),
        type: 'attack_declared',
        initiatorId: action.player,
        attackColumn: action.col,
        attackerInstanceId: attacker.instanceId,
        defenderInstanceId: defender?.instanceId ?? null,
      };
      openResponseWindowOrResolve(state, evt, attacker.cardId);
      break;
    }

    case 'SKIP_ATTACK': {
      state.combatAwaitingDecision = false;
      addLog(state, `${state.players[action.player].name} pulou o ataque da ${colLabel(action.col)}.`, 'neutral');
      advanceCombatWindow(state);
      break;
    }

    case 'END_COMBAT': {
      state.combatAwaitingDecision = false;
      finishTurn(state);
      break;
    }

    case 'END_TURN': {
      const ps = state.players[action.player];
      // Run end-of-action-phase trigger (#44 Javali Escavador) before passing to End Phase
      for (const col of COLUMNS) {
        const m = ps.monsters[col];
        if (m && m.cardId === 44 && ps.hand.length <= 2) {
          addLog(state, `Javali Escavador (${colLabel(col)}) disparou ao fim da Fase de Ação.`, 'neutral', 44);
          if (!drawCard(state, action.player, 'Javali Escavador')) return { state };
        }
      }
      finishTurn(state);
      break;
    }

    case 'ACTIVATE_RESPONSE': {
      const rw = state.pending as ResponseWindowState;
      const ps = state.players[action.player];
      const idx = ps.hand.findIndex((c) => c.instanceId === action.handInstanceId);
      const [inst] = ps.hand.splice(idx, 1);
      state.responsesPlayed[action.player] += 1;
      rw.usedCardIds.push(inst.cardId);
      rw.stack.push({
        instance: inst,
        responderId: action.player,
        chosenDestCol: action.chosenDestCol,
        chosenSwapCol: action.chosenSwapCol,
      });
      rw.consecutivePasses = 0;
      addLog(state, `${ps.name} ativou Carta Resposta: ${getCard(inst.cardId).name}!`, 'response', inst.cardId);

      // Alternate priority; auto-skip player who has no legal responses
      const other = getOpponent(action.player);
      const otherCan = getLegalResponses(state, other, rw.event, rw.usedCardIds).length > 0;
      const selfCan = getLegalResponses(state, action.player, rw.event, rw.usedCardIds).length > 0;
      if (otherCan) {
        rw.priorityPlayer = other;
      } else if (selfCan) {
        rw.priorityPlayer = action.player;
        rw.consecutivePasses = 1;
      } else {
        resolveResponseStack(state, rw);
      }
      break;
    }

    case 'PASS_RESPONSE': {
      const rw = state.pending as ResponseWindowState;
      rw.consecutivePasses += 1;
      const other = getOpponent(action.player);
      const otherCan = getLegalResponses(state, other, rw.event, rw.usedCardIds).length > 0;
      if (rw.consecutivePasses >= 2 || !otherCan) {
        resolveResponseStack(state, rw);
      } else {
        rw.priorityPlayer = other;
      }
      break;
    }

    case 'RESOLVE_CHOICE': {
      const ch = state.pending as ChoicePromptState;
      state.pending = null;
      if (action.optionId !== null) {
        const opt = ch.options.find((o) => o.id === action.optionId)!;
        resolveChoiceOption(state, ch, opt);
      } else {
        addLog(state, `${state.players[ch.player].name} recusou o efeito opcional de ${getCard(ch.sourceCardId).name}.`, 'neutral', ch.sourceCardId);
      }
      recalculateContinuousModifiers(state);
      checkMatchEnd(state);
      pumpPromptQueue(state);
      break;
    }
  }

  return { state };
}

function resolveSpellActivation(
  state: GameState,
  player: PlayerId,
  handInstanceId: string,
  target: SpellTargetPayload
): void {
  const ps = state.players[player];
  const oppId = getOpponent(player);
  const opp = state.players[oppId];
  const idx = ps.hand.findIndex((c) => c.instanceId === handInstanceId);
  const [inst] = ps.hand.splice(idx, 1);
  const card = getCard(inst.cardId);
  state.spellsPlayed[player] += 1;

  // Equipment attachment (#07, #08, #34)
  if (card.isEquipment) {
    const col = target.col ?? COLUMNS.find((c) => {
      const m = ps.monsters[c];
      if (!m) return false;
      if (card.id === 7) return m.persistentModifier === null;
      return true;
    })!;
    const host = ps.monsters[col];
    if (!host || (card.id === 7 && host.persistentModifier !== null)) {
      sendToOwnerDiscard(state, inst);
      return;
    }
    const eq: AttachedEquipment = {
      ...inst,
      controllerId: player,
      attachedToInstanceId: host.instanceId,
      occupiesSpellZone: card.hasPermanentSeal,
    };
    host.attachedEquipment.push(eq);
    if (card.id === 7) {
      tryApplyPersistentModifier(
        state,
        player,
        host,
        {
          sourceInstanceId: eq.instanceId,
          sourceCardId: 7,
          sourceOwnerId: player,
          value: 2,
          duration: 'equipment',
          label: 'Lâmina Rubra (+2)',
        },
        player
      );
    }
    emitVisual(state, {
      eventType: 'equipment-attached',
      cardId: card.id,
      source: { player, zone: 'hand', instanceId: inst.instanceId },
      target: { player, zone: 'monster', col, instanceId: host.instanceId },
      result: `Anexado a ${getCard(host.cardId).name}`,
    });
    addLog(state, `${ps.name} equipou ${card.name} em ${getCard(host.cardId).name} (${colLabel(col)}).`, 'spell', card.id);
    recalculateContinuousModifiers(state);
    return;
  }

  // Permanent Spell occupying Spell Zone (#09, #22, #49, #50)
  if (card.subType === 'permanent_spell') {
    const col =
      target.col !== undefined && ps.spells[target.col] === null && !isSpellZoneLocked(state, player, target.col)
        ? target.col
        : COLUMNS.find((c) => ps.spells[c] === null && !isSpellZoneLocked(state, player, c))!;
    const sp: FieldSpell = {
      ...inst,
      controllerId: player,
      column: col,
      counters: 0,
    };
    ps.spells[col] = sp;
    emitVisual(state, {
      eventType: 'spell-activated',
      cardId: card.id,
      source: { player, zone: 'hand', instanceId: inst.instanceId },
      target: { player, zone: 'spell', col, instanceId: sp.instanceId },
      result: `Permanente na ${colLabel(col)}`,
    });
    addLog(state, `${ps.name} ativou ${card.name} na Zona de Magia (${colLabel(col)}).`, 'spell', card.id);
    recalculateContinuousModifiers(state);
    return;
  }

  // Instant Spells (go to discard after resolving, GDD §7.1)
  switch (card.id) {
    case 10: {
      // Desmontar Peça
      const perms = getAllPermanentTargets(state, oppId);
      if (perms.length === 0) {
        emitVisual(state, {
          eventType: 'spell-activated',
          cardId: 10,
          source: { player, zone: 'hand', instanceId: inst.instanceId },
          target: { player, zone: 'deck' },
          result: 'Sem alvo inimigo → compra 1 carta',
        });
        sendToOwnerDiscard(state, inst);
        addLog(state, `${ps.name} ativou Desmontar Peça (sem permanentes inimigas) e comprou 1 carta.`, 'spell', 10);
        drawCard(state, player, 'Desmontar Peça');
      } else {
        const chosen =
          perms.find((p) => p.instanceId === target.equipmentInstanceId || p.instanceId === target.targetInstanceId) ??
          (target.col !== undefined ? perms.find((p) => p.col === target.col) : undefined) ??
          perms[0];
        emitVisual(state, {
          eventType: 'spell-activated',
          cardId: 10,
          source: { player, zone: 'hand', instanceId: inst.instanceId },
          target: { player: oppId, zone: chosen.zone === 'spell' ? 'spell' : 'monster', col: chosen.col },
          result: `Destruiu ${getCard(chosen.cardId).name}`,
        });
        destroyPermanent(state, oppId, chosen.zone, chosen.col, chosen.instanceId, 'Desmontar Peça');
        sendToOwnerDiscard(state, inst);
      }
      break;
    }

    case 11: {
      // Reparo de Campo
      const eqCount = countEquippedMonsters(state, player);
      const heal = eqCount >= 2 ? 3 : 2;
      emitVisual(state, {
        eventType: 'spell-activated',
        cardId: 11,
        source: { player, zone: 'hand', instanceId: inst.instanceId },
        target: { player, zone: 'board' },
        value: heal,
        result: `+${heal} PV`,
      });
      changePv(state, player, heal, 11, 'Reparo de Campo');
      sendToOwnerDiscard(state, inst);
      break;
    }

    case 12: {
      // Falha de Têmpera: remove persistent mod + suspend source until end of turn
      const col = target.col ?? COLUMNS.find((c) => opp.monsters[c]?.persistentModifier !== null)!;
      const em = opp.monsters[col];
      emitVisual(state, {
        eventType: 'spell-activated',
        cardId: 12,
        source: { player, zone: 'hand', instanceId: inst.instanceId },
        target: { player: oppId, zone: 'monster', col },
        result: 'Modificador removido e fonte silenciada',
      });
      if (em && em.persistentModifier) {
        if (em.persistentModifier.value > 0 && isProtectedFromEnemyAtkReduction(state, oppId, em)) {
          addLog(state, `Baluarte de Basalto impediu Falha de Têmpera em ${getCard(em.cardId).name}.`, 'neutral', 30);
        } else {
          const srcId = em.persistentModifier.sourceInstanceId;
          em.persistentModifier = null;
          if (!em.suspendedSourceIds.includes(srcId)) {
            em.suspendedSourceIds.push(srcId);
          }
          addLog(
            state,
            `Falha de Têmpera removeu o modificador de ${getCard(em.cardId).name} e suspendeu a fonte até o fim do turno.`,
            'spell',
            12
          );
        }
      }
      sendToOwnerDiscard(state, inst);
      break;
    }

    case 19: {
      // Rajada Repulsora: Move opponent monster to any empty enemy column
      const fromCol =
        target.col ??
        COLUMNS.find((c) => {
          const m = opp.monsters[c];
          return m && !isProtectedFromEnemyMove(state, oppId, m);
        })!;
      const destCol = target.destCol ?? COLUMNS.find((c) => opp.monsters[c] === null)!;
      emitVisual(state, {
        eventType: 'spell-activated',
        cardId: 19,
        source: { player, zone: 'hand', instanceId: inst.instanceId },
        target: { player: oppId, zone: 'monster', col: fromCol },
        secondaryTarget: { player: oppId, zone: 'monster', col: destCol },
        result: `Mover ${colLabel(fromCol)} → ${colLabel(destCol)}`,
      });
      addLog(state, `${ps.name} ativou Rajada Repulsora.`, 'spell', 19);
      sendToOwnerDiscard(state, inst);
      initiateEffectMove(state, player, oppId, fromCol, destCol, 19);
      return;
    }

    case 20: {
      // Fagulha de Ruptura
      emitVisual(state, {
        eventType: 'spell-activated',
        cardId: 20,
        source: { player, zone: 'hand', instanceId: inst.instanceId },
        target: { player: oppId, zone: 'board' },
        value: -2,
        result: '-2 PV',
      });
      changePv(state, oppId, -2, 20, 'Fagulha de Ruptura');
      sendToOwnerDiscard(state, inst);
      break;
    }

    case 21: {
      // Fumaça Cegante: -2 ATK until end of turn on enemy monster without persistent mod
      const col = target.col ?? COLUMNS.find((c) => opp.monsters[c] && opp.monsters[c]!.persistentModifier === null)!;
      const em = opp.monsters[col];
      emitVisual(state, {
        eventType: 'spell-activated',
        cardId: 21,
        source: { player, zone: 'hand', instanceId: inst.instanceId },
        target: { player: oppId, zone: 'monster', col },
        value: -2,
        result: '-2 ATK até o fim do turno',
      });
      addLog(state, `${ps.name} ativou Fumaça Cegante na ${colLabel(col)}.`, 'spell', 21);
      sendToOwnerDiscard(state, inst);
      if (em && em.persistentModifier === null) {
        initiateNegativeModifier(
          state,
          player,
          oppId,
          em,
          inst.instanceId,
          21,
          -2,
          'end_of_turn',
          'Fumaça Cegante (-2)'
        );
        return;
      }
      break;
    }

    case 23: {
      // Vento de Brasa: Swap Position between 2 occupied allied monsters
      const occupied = COLUMNS.filter((c) => ps.monsters[c] !== null);
      const cA = target.col ?? occupied[0];
      const cB = target.secondCol ?? occupied.find((c) => c !== cA)!;
      emitVisual(state, {
        eventType: 'spell-activated',
        cardId: 23,
        source: { player, zone: 'hand', instanceId: inst.instanceId },
        target: { player, zone: 'monster', col: cA },
        secondaryTarget: { player, zone: 'monster', col: cB },
        result: `Troca ${colLabel(cA)} ↔ ${colLabel(cB)}`,
      });
      executeSwapPosition(state, player, cA, cB, 'Vento de Brasa');
      sendToOwnerDiscard(state, inst);
      break;
    }

    case 24: {
      // Extinção de Chamas: destroy all Permanents & Equipment in chosen column on BOTH sides
      const col = target.col ?? COLUMNS.find((c) => columnHasAnyPermanent(state, c))!;
      emitVisual(state, {
        eventType: 'spell-activated',
        cardId: 24,
        source: { player, zone: 'hand', instanceId: inst.instanceId },
        target: { player: oppId, zone: 'spell', col },
        result: `Limpeza bilateral da ${colLabel(col)}`,
      });
      addLog(state, `${ps.name} ativou Extinção de Chamas na ${colLabel(col)}.`, 'spell', 24);
      for (const side of ['player', 'ai'] as PlayerId[]) {
        const sp = state.players[side].spells[col];
        if (sp) destroyPermanent(state, side, 'spell', col, sp.instanceId, 'Extinção de Chamas');
        const m = state.players[side].monsters[col];
        if (m) {
          for (const eq of [...m.attachedEquipment]) {
            destroyPermanent(state, side, 'equipment', col, eq.instanceId, 'Extinção de Chamas');
          }
        }
      }
      sendToOwnerDiscard(state, inst);
      break;
    }

    case 33: {
      // Tremor de Terra: all monsters with current ATK <= 3 get -1 ATK until end of turn (respecting unique mod)
      emitVisual(state, {
        eventType: 'spell-activated',
        cardId: 33,
        source: { player, zone: 'hand', instanceId: inst.instanceId },
        target: { player: oppId, zone: 'board' },
        value: -1,
        result: '-1 ATK em monstros com ATK ≤ 3',
      });
      addLog(state, `${ps.name} ativou Tremor de Terra.`, 'spell', 33);
      sendToOwnerDiscard(state, inst);
      const targets: Array<{ player: PlayerId; instanceId: string }> = [];
      for (const side of [state.activePlayer, getOpponent(state.activePlayer)]) {
        for (const c of COLUMNS) {
          const m = state.players[side].monsters[c];
          if (m && getCurrentAtk(m) <= 3 && m.persistentModifier === null) {
            targets.push({ player: side, instanceId: m.instanceId });
          }
        }
      }
      if (targets.length > 0) {
        const [first, ...rest] = targets;
        const fm = findMonsterById(state, first.instanceId);
        if (fm) {
          initiateNegativeModifier(
            state,
            player,
            fm.player,
            fm.monster,
            inst.instanceId,
            33,
            -1,
            'end_of_turn',
            'Tremor de Terra (-1)',
            rest
          );
          return;
        }
      }
      break;
    }

    case 35: {
      // Oferenda de Rocha
      ps.rockOfferingCharges += 1;
      emitVisual(state, {
        eventType: 'spell-activated',
        cardId: 35,
        source: { player, zone: 'hand', instanceId: inst.instanceId },
        target: { player, zone: 'board' },
        result: 'Perda de 2 PV do próximo Titã cancelada',
      });
      addLog(state, `${ps.name} ativou Oferenda de Rocha (próximo Titã de Obsidiana não custará 2 PV).`, 'spell', 35);
      sendToOwnerDiscard(state, inst);
      break;
    }

    case 36: {
      // Fratura Tectônica: suspend all positive ATK mods of enemy monster for its next combat this turn
      const col =
        target.col ??
        COLUMNS.find((c) => {
          const m = opp.monsters[c];
          return m && ((m.persistentModifier && m.persistentModifier.value > 0) || m.combatModifiers.some((cm) => cm.value > 0));
        })!;
      const em = opp.monsters[col];
      emitVisual(state, {
        eventType: 'spell-activated',
        cardId: 36,
        source: { player, zone: 'hand', instanceId: inst.instanceId },
        target: { player: oppId, zone: 'monster', col },
        result: 'Bônus de ATK suspensos no próximo combate',
      });
      if (em) {
        em.suspendPositiveNextCombat = true;
        addLog(
          state,
          `Fratura Tectônica suspendeu os bônus de ATK de ${getCard(em.cardId).name} no próximo combate deste turno.`,
          'spell',
          36
        );
      }
      sendToOwnerDiscard(state, inst);
      break;
    }

    case 51: {
      // Instinto de Matilha
      const col =
        target.col ??
        COLUMNS.find((c) => {
          const m = ps.monsters[c];
          return m && getMonsterClass(getCard(m.cardId)) === 'Monstro' && m.persistentModifier === null;
        })!;
      const am = ps.monsters[col];
      emitVisual(state, {
        eventType: 'spell-activated',
        cardId: 51,
        source: { player, zone: 'hand', instanceId: inst.instanceId },
        target: { player, zone: 'monster', col },
        value: 1,
        result: '+1 ATK até o fim do turno',
      });
      if (am) {
        tryApplyPersistentModifier(
          state,
          player,
          am,
          {
            sourceInstanceId: inst.instanceId,
            sourceCardId: 51,
            sourceOwnerId: player,
            value: 1,
            duration: 'end_of_turn',
            label: 'Instinto de Matilha (+1)',
          },
          player
        );
        addLog(state, `Instinto de Matilha deu +1 ATK a ${getCard(am.cardId).name}.`, 'spell', 51);
      }
      sendToOwnerDiscard(state, inst);
      break;
    }

    case 52: {
      // Troca de Trilha: Move allied monster to empty allied column (does NOT consume bonus action)
      const fromCol = target.col ?? COLUMNS.find((c) => ps.monsters[c] !== null)!;
      const destCol = target.destCol ?? COLUMNS.find((c) => ps.monsters[c] === null)!;
      emitVisual(state, {
        eventType: 'spell-activated',
        cardId: 52,
        source: { player, zone: 'hand', instanceId: inst.instanceId },
        target: { player, zone: 'monster', col: fromCol },
        secondaryTarget: { player, zone: 'monster', col: destCol },
        result: `Mover ${colLabel(fromCol)} → ${colLabel(destCol)}`,
      });
      sendToOwnerDiscard(state, inst);
      initiateEffectMove(state, player, player, fromCol, destCol, 52);
      return;
    }

    case 53: {
      // Dissipar Encanto: remove persistent mod (continuous source NOT silenced beyond same resolution, GDD §9.2 & §11.4 #53)
      const tp = target.targetPlayer ?? (opp.monsters.some((m) => m?.persistentModifier) ? oppId : player);
      const col =
        target.col ?? COLUMNS.find((c) => state.players[tp].monsters[c]?.persistentModifier !== null)!;
      const tm = state.players[tp].monsters[col];
      emitVisual(state, {
        eventType: 'spell-activated',
        cardId: 53,
        source: { player, zone: 'hand', instanceId: inst.instanceId },
        target: { player: tp, zone: 'monster', col },
        result: 'Modificador dissipado',
      });
      if (tm && tm.persistentModifier) {
        if (tp !== player && tm.persistentModifier.value > 0 && isProtectedFromEnemyAtkReduction(state, tp, tm)) {
          addLog(state, `Baluarte de Basalto impediu Dissipar Encanto em ${getCard(tm.cardId).name}.`, 'neutral', 30);
        } else {
          const srcId = tm.persistentModifier.sourceInstanceId;
          tm.persistentModifier = null;
          tm.suppressedThisResolution.push(srcId);
          addLog(state, `Dissipar Encanto removeu o modificador de ${getCard(tm.cardId).name}.`, 'spell', 53);
        }
      }
      sendToOwnerDiscard(state, inst);
      // Do NOT clear suppressedThisResolution yet so continuous doesn't reapply inside same resolution!
      recalculateContinuousModifiers(state);
      checkMatchEnd(state);
      return;
    }

    case 54: {
      // Fôlego do Caçador: +2 PV if no allied Hero
      emitVisual(state, {
        eventType: 'spell-activated',
        cardId: 54,
        source: { player, zone: 'hand', instanceId: inst.instanceId },
        target: { player, zone: 'board' },
        value: 2,
        result: '+2 PV',
      });
      changePv(state, player, 2, 54, 'Fôlego do Caçador');
      sendToOwnerDiscard(state, inst);
      break;
    }

    case 63: {
      // Quebra-Rocha: destroy opponent monster with current ATK >= 6
      const col =
        target.col ?? COLUMNS.find((c) => opp.monsters[c] && getCurrentAtk(opp.monsters[c]!) >= 6)!;
      const em = opp.monsters[col];
      emitVisual(state, {
        eventType: 'spell-activated',
        cardId: 63,
        source: { player, zone: 'hand', instanceId: inst.instanceId },
        target: { player: oppId, zone: 'monster', col },
        result: em ? `Destruiu ${getCard(em.cardId).name}` : 'Sem alvo',
      });
      if (em && getCurrentAtk(em) >= 6) {
        removeMonsterToDiscard(state, oppId, col, 'destroy', 'Quebra-Rocha');
        notifyMonsterDestructionsBatch(state, 1);
      }
      sendToOwnerDiscard(state, inst);
      break;
    }
  }

  recalculateContinuousModifiers(state);
  checkMatchEnd(state);
  pumpPromptQueue(state);
}

function resolveChoiceOption(
  state: GameState,
  ch: ChoicePromptState,
  opt: ChoiceOption
): void {
  const ps = state.players[ch.player];
  const oppId = getOpponent(ch.player);
  const opp = state.players[oppId];

  switch (ch.effectKey) {
    case 'colosso_equip': {
      const hostId = ch.context?.hostInstanceId as string;
      const found = findMonsterById(state, hostId);
      const deckIdx = ps.deck.findIndex((c) => c.instanceId === opt.instanceId);
      if (found && deckIdx !== -1) {
        const [eqInst] = ps.deck.splice(deckIdx, 1);
        shuffleInPlace(state, ps.deck);
        const eq: AttachedEquipment = {
          ...eqInst,
          controllerId: found.player,
          attachedToInstanceId: found.monster.instanceId,
          occupiesSpellZone: false,
        };
        found.monster.attachedEquipment.push(eq);
        if (eq.cardId === 7 && found.monster.persistentModifier === null) {
          tryApplyPersistentModifier(
            state,
            found.player,
            found.monster,
            {
              sourceInstanceId: eq.instanceId,
              sourceCardId: 7,
              sourceOwnerId: found.player,
              value: 2,
              duration: 'equipment',
              label: 'Lâmina Rubra (+2)',
            },
            ch.player
          );
        }
        emitVisual(state, {
          eventType: 'equipment-attached',
          cardId: eq.cardId,
          source: { player: ch.player, zone: 'deck' },
          target: { player: found.player, zone: 'monster', col: found.col, instanceId: found.monster.instanceId },
          result: `Anexado via Colosso da Bigorna`,
        });
        addLog(state, `Colosso da Bigorna equipou ${getCard(eq.cardId).name} diretamente do deck.`, 'spell', 1);
      }
      break;
    }

    case 'mestre_search': {
      const idx = ps.deck.findIndex((c) => c.instanceId === opt.instanceId);
      if (idx !== -1) {
        const [found] = ps.deck.splice(idx, 1);
        ps.hand.push(found);
        shuffleInPlace(state, ps.deck);
        addLog(state, `Mestre da Forja adicionou ${getCard(found.cardId).name} à mão e embaralhou o deck.`, 'spell', 2);
      }
      break;
    }

    case 'aprendiz_damage': {
      changePv(state, oppId, -1, 5, 'Aprendiz da Bigorna');
      break;
    }

    case 'cao_move_target': {
      const fromCol = opt.col!;
      const adjEmpty = COLUMNS.filter((c) => isAdjacent(c, fromCol) && opp.monsters[c] === null);
      if (adjEmpty.length === 1) {
        initiateEffectMove(state, ch.player, oppId, fromCol, adjEmpty[0], 15);
      } else if (adjEmpty.length > 1) {
        enqueueChoice(state, {
          kind: 'choice',
          promptId: allocId(state, 'ch'),
          player: ch.player,
          sourceCardId: 15,
          title: 'Cão de Fuligem — Escolher Destino',
          subtitle: `Para qual coluna adjacente mover ${opt.label}?`,
          optional: false,
          effectKey: 'cao_move_dest',
          options: adjEmpty.map((c) => ({
            id: `${c}`,
            label: colLabel(c),
            col: c,
          })),
          context: { fromCol },
        });
      }
      break;
    }

    case 'cao_move_dest': {
      const fromCol = ch.context?.fromCol as ColumnIndex;
      initiateEffectMove(state, ch.player, oppId, fromCol, opt.col!, 15);
      break;
    }

    case 'rastreador_move_dest': {
      const fromCol = ch.context?.fromCol as ColumnIndex;
      initiateEffectMove(state, ch.player, ch.player, fromCol, opt.col!, 17);
      break;
    }

    case 'arauto_destroy_perm': {
      destroyPermanent(state, ch.player, opt.zone as 'spell' | 'equipment', opt.col!, opt.instanceId!, 'Arauto da Cinza');
      break;
    }

    case 'tita_opponent_summon_card': {
      const emptyCols = COLUMNS.filter(
        (c) => ps.monsters[c] === null && !isColumnLockedForSummon(state, ch.player, c)
      );
      if (emptyCols.length === 1) {
        const idx = ps.hand.findIndex((c) => c.instanceId === opt.instanceId);
        if (idx !== -1) {
          const [inst] = ps.hand.splice(idx, 1);
          placeMonsterOnField(state, inst, ch.player, ch.player, emptyCols[0], true);
        }
      } else if (emptyCols.length > 1) {
        enqueueChoice(state, {
          kind: 'choice',
          promptId: allocId(state, 'ch'),
          player: ch.player,
          sourceCardId: 25,
          title: 'Escolher Coluna da Invocação Especial',
          subtitle: `Onde invocar ${getCard(opt.cardId!).name}?`,
          optional: false,
          effectKey: 'tita_opponent_summon_col',
          options: emptyCols.map((c) => ({ id: `${c}`, label: colLabel(c), col: c })),
          context: { handInstanceId: opt.instanceId },
        });
      }
      break;
    }

    case 'tita_opponent_summon_col': {
      const handId = ch.context?.handInstanceId as string;
      const idx = ps.hand.findIndex((c) => c.instanceId === handId);
      if (idx !== -1 && ps.monsters[opt.col!] === null) {
        const [inst] = ps.hand.splice(idx, 1);
        placeMonsterOnField(state, inst, ch.player, ch.player, opt.col!, true);
      }
      break;
    }

    case 'devorador_destroy_perm': {
      destroyPermanent(state, oppId, opt.zone as 'spell' | 'equipment', opt.col!, opt.instanceId!, 'Devorador de Pedra');
      break;
    }

    case 'arauto_sismico_swap': {
      executeSwapPosition(state, ch.player, opt.col!, opt.secondaryCol!, 'Arauto Sísmico');
      break;
    }

    case 'vibora_debuff': {
      const found = findMonsterById(state, opt.instanceId!);
      const sourceInstanceId = ch.context?.sourceInstanceId as string;
      if (found && found.monster.persistentModifier === null) {
        initiateNegativeModifier(
          state,
          ch.player,
          found.player,
          found.monster,
          sourceInstanceId,
          40,
          -1,
          'end_of_turn',
          'Víbora da Fenda (-1)'
        );
      }
      break;
    }

    case 'coruja_order': {
      if (opt.id === 'swap' && ps.deck.length >= 2) {
        const tmp = ps.deck[0];
        ps.deck[0] = ps.deck[1];
        ps.deck[1] = tmp;
      }
      drawCard(state, ch.player, 'Coruja Vigia');
      break;
    }

    case 'falcao_column': {
      if (columnHasAlliedPermanent(state, oppId, opt.col!)) {
        drawCard(state, ch.player, 'Falcão Batedor');
      }
      break;
    }
  }
}
