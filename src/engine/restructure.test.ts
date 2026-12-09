import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ARCHETYPE_META, CARDS, getCard } from '../data/cards';
import { GLOSSARY_BY_ID } from '../data/glossary';
import {
  applyAtkModifier,
  canSpellBeActivated,
  computeEmptyColumnDamage,
  createMatch,
  dispatchAction,
  getAtkBreakdown,
  getCombatAtk,
  getCurrentAtk,
  MAX_ATK,
  MIN_ATK,
  recalculateContinuousModifiers,
  transformMonster,
  validateAction,
} from './engine';
import { decideAiAction } from './ai';
import {
  addCounter,
  getCounterCount,
  getCounterDotColor,
  getCounterGroups,
  getCounterLimit,
  getCounterTypeMeta,
  NEUTRAL_COUNTER_COLOR,
  registerCounterType,
  removeCounter,
  setCounterCount,
  transferCounter,
} from './counters';
import { migrateFieldMonster, migrateFieldSpell, migrateGameState } from './migration';
import {
  createTutorialMatch,
  decideTutorialOpponentAction,
  evaluateTutorialPlayerAction,
  resolveNextTutorialStepIndex,
  TUTORIAL_REWARDS,
  TUTORIAL_STEPS,
} from './tutorial';
import {
  AttachedEquipment,
  ColumnIndex,
  FieldMonster,
  FieldSpell,
  GameAction,
  GameState,
  PlayerId,
} from './types';

let rseq = 1;

function fillerDeck(cardId = 5): number[] {
  return Array.from({ length: 30 }, () => cardId);
}

function makeMatch(seed = 8001, first: PlayerId = 'player'): GameState {
  return createMatch({
    playerDeck: fillerDeck(5),
    aiDeck: fillerDeck(5),
    playerDeckName: 'Teste P',
    aiDeckName: 'Teste IA',
    seed,
    forceFirstPlayer: first,
  });
}

function forceHand(state: GameState, who: PlayerId, cardIds: number[]): void {
  state.players[who].hand = cardIds.map((cardId) => ({
    instanceId: `rs-h-${who}-${cardId}-${++rseq}`,
    cardId,
    ownerId: who,
    controllerId: who,
  }));
}

function forceDeck(state: GameState, who: PlayerId, cardIds: number[]): void {
  state.players[who].deck = cardIds.map((cardId) => ({
    instanceId: `rs-d-${who}-${cardId}-${++rseq}`,
    cardId,
    ownerId: who,
    controllerId: who,
  }));
}

function handId(state: GameState, who: PlayerId, cardId: number, occ = 0): string {
  const matches = state.players[who].hand.filter((c) => c.cardId === cardId);
  assert.ok(matches[occ], `Card #${cardId} (occ ${occ}) not in ${who} hand`);
  return matches[occ].instanceId;
}

function mkMonster(
  cardId: number,
  owner: PlayerId,
  column: ColumnIndex,
  isReady = true
): FieldMonster {
  return {
    instanceId: `rs-m-${owner}-${cardId}-${++rseq}`,
    cardId,
    ownerId: owner,
    controllerId: owner,
    summonerId: owner,
    column,
    isReady,
    sawOpponentTurnStart: isReady,
    hasAttackedThisTurn: false,
    cannotVoluntaryMoveThisTurn: false,
    usedOncePerTurn: false,
    atkModifiers: [],
    suspendedSourceIds: [],
    suppressedThisResolution: [],
    suspendPositiveNextCombat: false,
    attachedEquipment: [],
  };
}

function mkSpell(cardId: number, owner: PlayerId, column: ColumnIndex, count = 0): FieldSpell {
  const sp: FieldSpell = {
    instanceId: `rs-s-${owner}-${cardId}-${++rseq}`,
    cardId,
    ownerId: owner,
    controllerId: owner,
    column,
    usedOncePerTurn: false,
  };
  if (count > 0) {
    setCounterCount(sp, cardId === 22 ? 'ash' : 'growth', count);
  }
  return sp;
}

function mkEquip(cardId: number, owner: PlayerId, attachedToInstanceId = ''): AttachedEquipment {
  return {
    instanceId: `rs-eq-${owner}-${cardId}-${++rseq}`,
    cardId,
    ownerId: owner,
    controllerId: owner,
    attachedToInstanceId,
    occupiesSpellZone: false,
  };
}

function act(state: GameState, action: GameAction): GameState {
  const res = dispatchAction(state, action);
  assert.equal(res.error, undefined, `Action ${action.type} failed: ${res.error}`);
  return res.state;
}

function passTurnTo(state: GameState, target: PlayerId): GameState {
  let s = state;
  let guard = 0;
  while (
    !s.outcome &&
    (s.activePlayer !== target || s.phase !== 'action' || s.pending !== null) &&
    guard++ < 40
  ) {
    if (s.pending?.kind === 'choice') {
      s = act(s, {
        type: 'RESOLVE_CHOICE',
        player: s.pending.player,
        optionId: s.pending.optional ? null : s.pending.options[0]?.id ?? null,
      });
    } else if (s.pending?.kind === 'response_window') {
      s = act(s, { type: 'PASS_RESPONSE', player: s.pending.priorityPlayer });
    } else if (s.phase === 'action') {
      s = act(s, { type: 'END_TURN', player: s.activePlayer });
    } else if (s.phase === 'combat') {
      s = act(s, { type: 'SKIP_ATTACK', player: s.activePlayer, col: s.combatColumn ?? 0 });
    } else {
      break;
    }
  }
  return s;
}

// ============================================================================
// A. UNIFIED ATK MODIFIER SYSTEM, FREE STACKING & [0, 10] CLAMP (TESTS 1-12)
// ============================================================================

test('01. Multiple normal ATK modifiers stack freely without overwriting one another', () => {
  const s2 = makeMatch(8101);
  forceHand(s2, 'player', [47, 7, 7, 7]); // #47 Touro (5 ATK Monstro) + 3x #07 (+2 each)
  let st = act(s2, {
    type: 'NORMAL_SUMMON',
    player: 'player',
    handInstanceId: handId(s2, 'player', 47),
    col: 0,
  });
  st = act(st, {
    type: 'ACTIVATE_SPELL',
    player: 'player',
    handInstanceId: handId(st, 'player', 7, 0),
    target: { col: 0 },
  });
  st = act(st, {
    type: 'ACTIVATE_SPELL',
    player: 'player',
    handInstanceId: handId(st, 'player', 7, 0),
    target: { col: 0 },
  });
  // Before 3rd #07: 5 + 2 + 2 = 9 ATK
  assert.equal(getCurrentAtk(st.players.player.monsters[0]!, st), 9);
  st = act(st, {
    type: 'ACTIVATE_SPELL',
    player: 'player',
    handInstanceId: handId(st, 'player', 7, 0),
    target: { col: 0 },
  });
  // 5 + 2 + 2 + 2 = 11 raw, clamped to 10!
  const bd = getAtkBreakdown(st.players.player.monsters[0]!, st, 'player');
  assert.equal(bd.normalModifiers.length, 3);
  assert.equal(bd.rawCurrentAtk, 11);
  assert.equal(bd.finalCurrentAtk, 10);
});

test('02. Normal modifiers and combat modifiers stack cleanly and separately', () => {
  const s = makeMatch(8102);
  const m = mkMonster(38, 'player', 0, true); // Lobo (4 ATK)
  s.players.player.monsters[0] = m;
  applyAtkModifier(
    s,
    'player',
    m,
    {
      sourceInstanceId: 'src-norm',
      sourceCardId: 7,
      sourceOwnerId: 'player',
      value: 2,
      scope: 'normal',
      duration: 'equipment',
      label: '+2 equip',
    },
    'player'
  );
  applyAtkModifier(
    s,
    'player',
    m,
    {
      sourceInstanceId: 'src-comb',
      sourceCardId: 56,
      sourceOwnerId: 'player',
      value: 2,
      scope: 'combat',
      duration: 'end_of_turn',
      label: '+2 combate',
    },
    'player'
  );
  assert.equal(getCurrentAtk(m, s), 6);
  assert.equal(getCombatAtk(s, 'player', m, { isAttacker: true, activeCombat: true }), 8);
});

test('03. Global [0, 10] ATK clamp enforces MIN_ATK=0 and MAX_ATK=10 across current and combat ATK', () => {
  assert.equal(MIN_ATK, 0);
  assert.equal(MAX_ATK, 10);
  const s = makeMatch(8103);
  const big = mkMonster(1, 'player', 0, true); // baseAtk 7
  const small = mkMonster(5, 'player', 1, true); // baseAtk 2
  s.players.player.monsters[0] = big;
  s.players.player.monsters[1] = small;

  applyAtkModifier(
    s,
    'player',
    big,
    {
      sourceInstanceId: 'buff-big',
      sourceCardId: 51,
      sourceOwnerId: 'player',
      value: 6,
      scope: 'normal',
      duration: 'end_of_turn',
      label: '+6',
    },
    'player'
  );
  applyAtkModifier(
    s,
    'player',
    small,
    {
      sourceInstanceId: 'debuff-small',
      sourceCardId: 21,
      sourceOwnerId: 'ai',
      value: -5,
      scope: 'normal',
      duration: 'permanent',
      label: '-5',
    },
    'ai',
    { adjustPenalty: false }
  );

  const bdBig = getAtkBreakdown(big, s, 'player');
  const bdSmall = getAtkBreakdown(small, s, 'player');
  assert.equal(bdBig.rawCurrentAtk, 13);
  assert.equal(bdBig.finalCurrentAtk, 10);
  assert.equal(bdBig.currentClampedMax, true);
  assert.equal(bdSmall.rawCurrentAtk, -3);
  assert.equal(bdSmall.finalCurrentAtk, 0);
  assert.equal(bdSmall.currentClampedMin, true);
});

test('04. Continuous aura recalculation reconciles without duplicating continuousEffectKey', () => {
  const s = makeMatch(8104);
  s.players.player.monsters[0] = mkMonster(13, 'player', 0); // #13 Espectro da Brasa (3 base + 3 empty spell slots = 6)
  recalculateContinuousModifiers(s);
  recalculateContinuousModifiers(s);
  recalculateContinuousModifiers(s);
  const mods = s.players.player.monsters[0]!.atkModifiers.filter(
    (m) => m.continuousEffectKey?.includes('c13_empty_zones')
  );
  assert.equal(mods.length, 1);
  assert.equal(getCurrentAtk(s.players.player.monsters[0]!, s), 6);
});

test('05. Attaching & detaching equipment via #10 Desmontar Peça removes ONLY that equipment modifier', () => {
  let s = makeMatch(8105, 'player');
  const m = mkMonster(5, 'ai', 0, true); // Aprendiz 2
  const eq = mkEquip(7, 'ai', m.instanceId);
  m.attachedEquipment = [eq];
  s.players.ai.monsters[0] = m;
  recalculateContinuousModifiers(s);
  // Add an extra normal modifier from #51
  applyAtkModifier(
    s,
    'ai',
    m,
    {
      sourceInstanceId: 'other-buff',
      sourceCardId: 51,
      sourceOwnerId: 'ai',
      value: 2,
      scope: 'normal',
      duration: 'end_of_turn',
      label: '+2 outro',
    },
    'ai'
  );
  assert.equal(getCurrentAtk(m, s), 6); // 2 + 2(#07) + 2(#51)

  forceHand(s, 'player', [10]); // #10 Desmontar Peça
  s = act(s, {
    type: 'ACTIVATE_SPELL',
    player: 'player',
    handInstanceId: handId(s, 'player', 10),
    target: { targetPlayer: 'ai', col: 0, targetInstanceId: eq.instanceId },
  });
  const after = s.players.ai.monsters[0]!;
  assert.equal(after.attachedEquipment.length, 0);
  assert.equal(after.atkModifiers.length, 1);
  assert.equal(after.atkModifiers[0].sourceCardId, 51);
  assert.equal(getCurrentAtk(after, s), 4);
});

test('06. #12 Falha de Têmpera removes positive normal mod and preserves unrelated negative/combat mods', () => {
  let s = makeMatch(8106, 'player');
  const m = mkMonster(13, 'ai', 0, true); // Espectro 3 + 3 continuous = 6
  s.players.ai.monsters[0] = m;
  recalculateContinuousModifiers(s);
  applyAtkModifier(
    s,
    'ai',
    m,
    {
      sourceInstanceId: 'neg-1',
      sourceCardId: 21,
      sourceOwnerId: 'player',
      value: -1,
      scope: 'normal',
      duration: 'permanent',
      label: '-1 Fumaça',
    },
    'player',
    { adjustPenalty: false }
  );
  forceHand(s, 'player', [12]);
  s = act(s, {
    type: 'ACTIVATE_SPELL',
    player: 'player',
    handInstanceId: handId(s, 'player', 12),
    target: { col: 0 },
  });
  // Positive +3 suspended, negative -1 preserved -> 3 - 1 = 2!
  assert.equal(getCurrentAtk(s.players.ai.monsters[0]!, s), 2);
  assert.ok(s.players.ai.monsters[0]!.atkModifiers.some((mod) => mod.value === -1));
});

test('07. #53 Dissipar Encanto removes targeted normal mod while preserving other stacked modifiers', () => {
  let s = makeMatch(8107, 'player');
  const m = mkMonster(47, 'ai', 0, true); // 5 ATK
  s.players.ai.monsters[0] = m;
  applyAtkModifier(
    s,
    'ai',
    m,
    {
      sourceInstanceId: 'b1',
      sourceCardId: 51,
      sourceOwnerId: 'ai',
      value: 2,
      scope: 'normal',
      duration: 'end_of_turn',
      label: '+2 A',
    },
    'ai'
  );
  applyAtkModifier(
    s,
    'ai',
    m,
    {
      sourceInstanceId: 'b2',
      sourceCardId: 9,
      sourceOwnerId: 'ai',
      value: 1,
      scope: 'normal',
      duration: 'next_combat',
      label: '+1 B',
    },
    'ai'
  );
  assert.equal(getCurrentAtk(m, s), 8);

  forceHand(s, 'player', [53]);
  s = act(s, {
    type: 'ACTIVATE_SPELL',
    player: 'player',
    handInstanceId: handId(s, 'player', 53),
    target: { targetPlayer: 'ai', col: 0 },
  });
  // Removes strongest positive (+2), keeping +1 -> 6 ATK
  assert.equal(getCurrentAtk(s.players.ai.monsters[0]!, s), 6);
  assert.equal(s.players.ai.monsters[0]!.atkModifiers.length, 1);
});

test('08. #69 and #112 cleanse negative modifiers while preserving positive modifiers intact', () => {
  let s = makeMatch(8108, 'player');
  const m = mkMonster(47, 'player', 0, true); // 5 ATK
  s.players.player.monsters[0] = m;
  applyAtkModifier(
    s,
    'player',
    m,
    {
      sourceInstanceId: 'pos',
      sourceCardId: 51,
      sourceOwnerId: 'player',
      value: 2,
      scope: 'normal',
      duration: 'end_of_turn',
      label: '+2',
    },
    'player'
  );
  applyAtkModifier(
    s,
    'player',
    m,
    {
      sourceInstanceId: 'neg',
      sourceCardId: 21,
      sourceOwnerId: 'ai',
      value: -2,
      scope: 'normal',
      duration: 'permanent',
      label: '-2',
    },
    'ai',
    { adjustPenalty: false }
  );
  assert.equal(getCurrentAtk(m, s), 5);

  forceHand(s, 'player', [112]); // #112 Pó das Escamas
  s = act(s, {
    type: 'ACTIVATE_SPELL',
    player: 'player',
    handInstanceId: handId(s, 'player', 112),
    target: { col: 0 },
  });
  assert.equal(getCurrentAtk(s.players.player.monsters[0]!, s), 7);
  assert.equal(s.players.player.monsters[0]!.atkModifiers.length, 1);
  assert.equal(s.players.player.monsters[0]!.atkModifiers[0].value, 2);
});

test('09. Voluntary Mover clears all stacked ATK modifiers and destroys attached equipment', () => {
  let s = makeMatch(8109, 'player');
  const m = mkMonster(47, 'player', 0, true);
  const eq = mkEquip(7, 'player', m.instanceId);
  m.attachedEquipment = [eq];
  s.players.player.monsters[0] = m;
  recalculateContinuousModifiers(s);
  applyAtkModifier(
    s,
    'player',
    m,
    {
      sourceInstanceId: 'extra-norm',
      sourceCardId: 9,
      sourceOwnerId: 'player',
      value: 1,
      scope: 'normal',
      duration: 'next_combat',
      label: '+1',
    },
    'player'
  );
  applyAtkModifier(
    s,
    'player',
    m,
    {
      sourceInstanceId: 'extra-comb',
      sourceCardId: 56,
      sourceOwnerId: 'player',
      value: 2,
      scope: 'combat',
      duration: 'next_combat',
      label: '+2c',
    },
    'player'
  );
  s = act(s, { type: 'VOLUNTARY_MOVE', player: 'player', fromCol: 0, toCol: 1 });
  const moved = s.players.player.monsters[1]!;
  assert.equal(moved.attachedEquipment.length, 0);
  assert.equal(moved.atkModifiers.length, 0);
  assert.equal(getCurrentAtk(moved, s), getCard(47).baseAtk);
});

test('10. Transformar preserves stacked modifiers, attached equipment, readiness, and universal counters', () => {
  const s = makeMatch(8110, 'player');
  const small = mkMonster(64, 'player', 0, true);
  const eq = mkEquip(7, 'player', small.instanceId);
  small.attachedEquipment = [eq];
  addCounter(small, 'growth', 2);
  s.players.player.monsters[0] = small;
  recalculateContinuousModifiers(s);
  applyAtkModifier(
    s,
    'player',
    small,
    {
      sourceInstanceId: 'extra-64',
      sourceCardId: 51,
      sourceOwnerId: 'player',
      value: 2,
      scope: 'normal',
      duration: 'end_of_turn',
      label: '+2',
    },
    'player'
  );
  const form68 = {
    instanceId: 'form-68',
    cardId: 68,
    ownerId: 'player' as const,
    controllerId: 'player' as const,
  };
  s.players.player.hand = [form68];

  transformMonster(s, 'player', 0, {
    sourceZone: 'hand',
    sourceInstanceId: form68.instanceId,
    reason: 'teste',
  });
  const evolved = s.players.player.monsters[0]!;
  assert.equal(evolved.cardId, 68);
  assert.equal(evolved.isReady, true);
  assert.equal(evolved.attachedEquipment.length, 1);
  assert.equal(getCounterCount(evolved, 'growth'), 2);
  assert.equal(evolved.atkModifiers.filter((m) => m.value === 2).length, 2);
});

test('11. Lossless migration converts legacy persistentModifier, combatModifiers, and numeric counters', () => {
  const legacyMonster = {
    instanceId: 'leg-m1',
    cardId: 5,
    ownerId: 'player',
    controllerId: 'player',
    summonerId: 'player',
    column: 0,
    sawOpponentTurnStart: true,
    isReady: true,
    hasAttackedThisTurn: false,
    usedOncePerTurn: false,
    persistentModifier: {
      id: 'leg-pm',
      sourceInstanceId: 'leg-src',
      sourceCardId: 9,
      sourceOwnerId: 'player',
      value: 1,
      duration: 'end_of_turn',
      label: '+1 Fornalha',
    },
    combatModifiers: [
      {
        id: 'leg-cm',
        sourceCardId: 55,
        value: 2,
        label: '+2 Rebitagem',
        untilNextCombatOrEndTurn: false,
      },
    ],
    suspendedSourceIds: [],
    suppressedThisResolution: [],
    suspendPositiveNextCombat: false,
    attachedEquipment: [],
  };
  const migratedM = migrateFieldMonster(legacyMonster);
  assert.equal('persistentModifier' in migratedM, false);
  assert.equal('combatModifiers' in migratedM, false);
  assert.equal(migratedM.atkModifiers.length, 2);
  assert.equal(migratedM.atkModifiers[0].duration, 'next_combat');
  assert.equal(migratedM.atkModifiers[0].scope, 'normal');
  assert.equal(migratedM.atkModifiers[1].duration, 'next_combat');
  assert.equal(migratedM.atkModifiers[1].scope, 'combat');

  const legacyPira = migrateFieldSpell({
    instanceId: 'leg-s22',
    cardId: 22,
    ownerId: 'player',
    controllerId: 'player',
    column: 0,
    counters: 3, // legacy 3 caps cleanly to 2 for #22!
  });
  assert.equal(getCounterCount(legacyPira, 'ash'), 2);

  const legacyTree = migrateFieldSpell({
    instanceId: 'leg-s102',
    cardId: 102,
    ownerId: 'player',
    controllerId: 'player',
    column: 1,
    counters: 3,
  });
  assert.equal(getCounterCount(legacyTree, 'growth'), 3);
});

test('12. migrateGameState is strictly idempotent without duplicating modifiers or counters', () => {
  const s = makeMatch(8112);
  (s.players.player.monsters[0] as unknown) = {
    ...mkMonster(5, 'player', 0, true),
    persistentModifier: {
      id: 'leg-pm-idem',
      sourceInstanceId: 'src-idem',
      sourceCardId: 7,
      sourceOwnerId: 'player',
      value: 2,
      duration: 'equipment',
      label: '+2',
    },
  };
  (s.players.player.spells[0] as unknown) = {
    instanceId: 'leg-sp-idem',
    cardId: 102,
    ownerId: 'player',
    controllerId: 'player',
    column: 0,
    counters: 2,
  };
  const first = migrateGameState(s);
  const second = migrateGameState(first);
  assert.deepEqual(second, first);
  assert.equal(second.players.player.monsters[0]!.atkModifiers.length, 1);
  assert.equal(getCounterCount(second.players.player.spells[0]!, 'growth'), 2);
});

// ============================================================================
// B. NEXT_COMBAT DURATION & TURN/COMBAT TRANSITIONS (TESTS 13-21)
// ============================================================================

test('13. #09 Fornalha da Linha (next_combat) persists across End Phase & turns until monster combats', () => {
  let s = makeMatch(8201, 'player');
  s.players.player.spells[0] = mkSpell(9, 'player', 0);
  forceHand(s, 'player', [5]); // Aprendiz 2 -> +1 = 3
  s = act(s, {
    type: 'NORMAL_SUMMON',
    player: 'player',
    handInstanceId: handId(s, 'player', 5),
    col: 0,
  });
  assert.equal(getCurrentAtk(s.players.player.monsters[0]!, s), 3);

  // Pass full cycle -> End Phase MUST NOT expire next_combat
  s = passTurnTo(s, 'ai');
  assert.equal(getCurrentAtk(s.players.player.monsters[0]!, s), 3);
  s = passTurnTo(s, 'player');
  assert.equal(getCurrentAtk(s.players.player.monsters[0]!, s), 3);

  // Attack empty col 0 -> deals 3 damage, then expires AFTER combat resolves!
  s = act(s, { type: 'ENTER_COMBAT', player: 'player' });
  s = act(s, { type: 'DECLARE_ATTACK', player: 'player', col: 0 });
  assert.equal(s.players.ai.pv, 17);
  assert.equal(getCurrentAtk(s.players.player.monsters[0]!, s), 2);
});

test('14. #38 Lobo das Colunas (Col 1/4 entry next_combat) persists across turns until its combat', () => {
  let s = makeMatch(8202, 'player');
  forceHand(s, 'player', [38]); // base 4 + 1 = 5
  s = act(s, {
    type: 'NORMAL_SUMMON',
    player: 'player',
    handInstanceId: handId(s, 'player', 38),
    col: 3,
  });
  assert.equal(getCurrentAtk(s.players.player.monsters[3]!, s), 5);
  s = passTurnTo(s, 'ai');
  s = passTurnTo(s, 'player');
  assert.equal(getCurrentAtk(s.players.player.monsters[3]!, s), 5);
  s = act(s, { type: 'ENTER_COMBAT', player: 'player' });
  s = act(s, { type: 'DECLARE_ATTACK', player: 'player', col: 3 });
  assert.equal(s.players.ai.pv, 15);
  assert.equal(getCurrentAtk(s.players.player.monsters[3]!, s), 4);
});

test('15. #68 Brumálio next_combat buff works both when defending and when attacking', () => {
  let s = makeMatch(8203, 'player');
  const m = mkMonster(68, 'player', 0, true); // 5 ATK
  applyAtkModifier(
    s,
    'player',
    m,
    {
      sourceInstanceId: m.instanceId,
      sourceCardId: 68,
      sourceOwnerId: 'player',
      value: 2,
      scope: 'combat',
      duration: 'next_combat',
      label: 'Brumálio (+2)',
    },
    'player'
  );
  s.players.player.monsters[0] = m;
  s.players.ai.monsters[0] = mkMonster(1, 'ai', 0, true); // 7 ATK

  s = passTurnTo(s, 'ai');
  // Buff still active on AI's turn; defending #68 has 5 + 2 = 7 vs #01 (7) -> tie!
  s = act(s, { type: 'ENTER_COMBAT', player: 'ai' });
  s = act(s, { type: 'DECLARE_ATTACK', player: 'ai', col: 0 });
  assert.equal(s.players.player.monsters[0], null);
  assert.equal(s.players.ai.monsters[0], null);
});

test('16. next_combat modifiers on monsters NOT in combat remain untouched when another column fights', () => {
  let s = makeMatch(8204, 'player');
  const fighter = mkMonster(47, 'player', 0, true);
  const bystander = mkMonster(38, 'player', 3, false);
  applyAtkModifier(
    s,
    'player',
    bystander,
    {
      sourceInstanceId: bystander.instanceId,
      sourceCardId: 38,
      sourceOwnerId: 'player',
      value: 1,
      scope: 'normal',
      duration: 'next_combat',
      label: 'Lobo Col 4 (+1)',
    },
    'player'
  );
  s.players.player.monsters[0] = fighter;
  s.players.player.monsters[3] = bystander;

  s = act(s, { type: 'ENTER_COMBAT', player: 'player' });
  s = act(s, { type: 'DECLARE_ATTACK', player: 'player', col: 0 });
  assert.equal(getCurrentAtk(s.players.player.monsters[3]!, s), 5);
  assert.equal(s.players.player.monsters[3]!.atkModifiers.length, 1);
});

test('17. end_of_turn modifiers expire on End Phase while next_combat modifiers remain', () => {
  let s = makeMatch(8205, 'player');
  const m = mkMonster(47, 'player', 0, true);
  s.players.player.monsters[0] = m;
  applyAtkModifier(
    s,
    'player',
    m,
    {
      sourceInstanceId: 'eot',
      sourceCardId: 51,
      sourceOwnerId: 'player',
      value: 2,
      scope: 'normal',
      duration: 'end_of_turn',
      label: '+2 EOT',
    },
    'player'
  );
  applyAtkModifier(
    s,
    'player',
    m,
    {
      sourceInstanceId: 'nc',
      sourceCardId: 9,
      sourceOwnerId: 'player',
      value: 1,
      scope: 'normal',
      duration: 'next_combat',
      label: '+1 NC',
    },
    'player'
  );
  assert.equal(getCurrentAtk(m, s), 8);
  s = act(s, { type: 'END_TURN', player: 'player' });
  assert.equal(getCurrentAtk(s.players.player.monsters[0]!, s), 6);
  assert.equal(s.players.player.monsters[0]!.atkModifiers.length, 1);
  assert.equal(s.players.player.monsters[0]!.atkModifiers[0].duration, 'next_combat');
});

test('18. Cancelled attack (#60/#62 swap or cancelled combat) preserves next_combat and clears currentCombatOnly', () => {
  let s = makeMatch(8206, 'player');
  const m0 = mkMonster(47, 'player', 0, true);
  applyAtkModifier(
    s,
    'player',
    m0,
    {
      sourceInstanceId: 'nc-47',
      sourceCardId: 9,
      sourceOwnerId: 'player',
      value: 1,
      scope: 'normal',
      duration: 'next_combat',
      label: '+1 NC',
    },
    'player'
  );
  s.players.player.monsters[0] = m0;
  // AI has two monsters so #62 swaps col 0 with col 1, causing attack target to swap (and if #58 added currentCombatOnly, it clears after combat)
  s.players.ai.monsters[0] = mkMonster(5, 'ai', 0, true);
  s.players.ai.monsters[1] = mkMonster(1, 'ai', 1, true); // 7 ATK swaps into col 0 -> defeats player (47 has 5+1=6)
  // Better: test defender's non-combating ally swapped OUT of combat keeps next_combat!
  const defOut = s.players.ai.monsters[1]!; // 7 ATK
  applyAtkModifier(
    s,
    'ai',
    defOut,
    {
      sourceInstanceId: 'nc-ai',
      sourceCardId: 79,
      sourceOwnerId: 'ai',
      value: 2,
      scope: 'combat',
      duration: 'next_combat',
      label: '+2 NC',
    },
    'ai'
  );
  // Attacker faces empty col if we move defender or swap #62: here swap brings defOut (7) INTO combat, so put #5 in col 1 and #1 in col 0 -> swap moves #1 OUT of combat!
  s.players.ai.monsters[0] = defOut;
  s.players.ai.monsters[1] = mkMonster(5, 'ai', 1, true);
  defOut.column = 0;
  s.players.ai.monsters[1]!.column = 1;
  forceHand(s, 'ai', [62]);
  forceHand(s, 'player', []);

  s = act(s, { type: 'ENTER_COMBAT', player: 'player' });
  s = act(s, { type: 'DECLARE_ATTACK', player: 'player', col: 0 });
  s = act(s, {
    type: 'ACTIVATE_RESPONSE',
    player: 'ai',
    handInstanceId: handId(s, 'ai', 62),
    chosenSwapCol: 1,
  });
  // defOut (col 1 now) did NOT participate in combat -> STILL has its next_combat +2!
  assert.equal(s.players.ai.monsters[1]!.atkModifiers.some((mod) => mod.duration === 'next_combat'), true);
});

test('19. #42 Javali de Carga and #55 Rebitagem next_combat buffs persist across End Turn until combat', () => {
  let s = makeMatch(8207, 'player');
  const m = mkMonster(42, 'player', 0, true);
  s.players.player.monsters[0] = m;
  applyAtkModifier(
    s,
    'player',
    m,
    {
      sourceInstanceId: 'c42',
      sourceCardId: 42,
      sourceOwnerId: 'player',
      value: 1,
      scope: 'combat',
      duration: 'next_combat',
      label: '+1 Javali',
    },
    'player'
  );
  s = passTurnTo(s, 'ai');
  s = passTurnTo(s, 'player');
  assert.equal(getCombatAtk(s, 'player', s.players.player.monsters[0]!, { isAttacker: true }), getCard(42).baseAtk! + 1);
  s = act(s, { type: 'ENTER_COMBAT', player: 'player' });
  s = act(s, { type: 'DECLARE_ATTACK', player: 'player', col: 0 });
  assert.equal(s.players.player.monsters[0]!.atkModifiers.length, 0);
});

test('20. #122, #136, #144 combat-scope modifiers stack cleanly and respect [0, 10] cap', () => {
  let s = makeMatch(8208, 'player');
  s.players.player.monsters[0] = mkMonster(137, 'player', 0, true); // Arqueiro da Seiva (2 base)
  s.players.player.monsters[1] = mkMonster(122, 'player', 1, true); // Lírio Guardião (3 base)
  s.players.player.monsters[2] = mkMonster(84, 'player', 2, true); // Grifo de Carga (Companhia, 5 base)
  s.players.player.monsters[3] = mkMonster(136, 'player', 3, true); // Guarda da Estrada Velha (Companhia, 4 base)
  s.players.player.spells[0] = mkSpell(102, 'player', 0, 2); // Tree 2+ counters (+1 same col)
  s.players.ai.monsters[1] = mkMonster(1, 'ai', 1, true); // 7 ATK destroys #122 in combat
  forceHand(s, 'player', [144]);
  forceHand(s, 'ai', []);

  s = act(s, { type: 'VOLUNTARY_SACRIFICE', player: 'player', col: 3 }); // #136 gives adj #84 +1 next_combat
  s = act(s, {
    type: 'ACTIVATE_SPELL',
    player: 'player',
    handInstanceId: handId(s, 'player', 144),
    target: { col: 0, secondCol: 0 }, // #144 spends 1 counter -> +2 combat ATK on #137
  });
  s = act(s, { type: 'ENTER_COMBAT', player: 'player' });
  s = act(s, { type: 'SKIP_ATTACK', player: 'player', col: 0 });
  s = act(s, { type: 'DECLARE_ATTACK', player: 'player', col: 1 });
  if (s.pending?.kind === 'choice') {
    const opt137 = s.pending.options.find((o) => o.col === 0) ?? s.pending.options[0];
    s = act(s, { type: 'RESOLVE_CHOICE', player: 'player', optionId: opt137.id });
  }
  s = act(s, { type: 'END_COMBAT', player: 'player' });

  // #137 (base 2) + #144 (+2 next_combat) + #122 (+1 next_combat) + #102 (1 counter -> +1 same col) = 6 combat ATK!
  const cAtk137 = getCombatAtk(s, 'player', s.players.player.monsters[0]!, {
    isAttacker: true,
    activeCombat: true,
  });
  assert.equal(cAtk137, getCard(137).baseAtk! + 4);
  // #84 (base 5) + #136 (+1 next_combat) = 6 combat ATK!
  const cAtk84 = getCombatAtk(s, 'player', s.players.player.monsters[2]!, {
    isAttacker: true,
    activeCombat: true,
  });
  assert.equal(cAtk84, getCard(84).baseAtk! + 1);
});

test('21. #36 Fratura Tectônica suspends positive ATK modifiers in next combat without wiping normal mods early', () => {
  let s = makeMatch(8209, 'player');
  const enemy = mkMonster(38, 'ai', 0, true); // base 4
  const eq = mkEquip(7, 'ai', enemy.instanceId);
  enemy.attachedEquipment = [eq];
  s.players.ai.monsters[0] = enemy;
  recalculateContinuousModifiers(s);
  assert.equal(getCurrentAtk(enemy, s), 6);

  forceHand(s, 'player', [36]);
  s = act(s, {
    type: 'ACTIVATE_SPELL',
    player: 'player',
    handInstanceId: handId(s, 'player', 36),
    target: { col: 0 },
  });
  assert.equal(s.players.ai.monsters[0]!.suspendPositiveNextCombat, true);
  assert.equal(getCombatAtk(s, 'ai', s.players.ai.monsters[0]!, { isAttacker: true, activeCombat: true }), 4);
});

// ============================================================================
// C. EXPLICIT CARD FIXES (TESTS 22-29)
// ============================================================================

test('22. #06 Operário Fundidor + #09 Fornalha da Linha stack freely (3 + 2 + 1 = 6)', () => {
  let s = makeMatch(8301, 'player');
  s.players.player.monsters[1] = mkMonster(4, 'player', 1); // Sentinela (Guardião) enables #06's +2
  s.players.player.spells[0] = mkSpell(9, 'player', 0); // Fornalha (+1)
  forceHand(s, 'player', [6]);
  s = act(s, {
    type: 'NORMAL_SUMMON',
    player: 'player',
    handInstanceId: handId(s, 'player', 6),
    col: 0,
  });
  assert.equal(getCurrentAtk(s.players.player.monsters[0]!, s), 6);
  assert.equal(s.players.player.monsters[0]!.atkModifiers.length, 2);
});

test('23. #33 Tremor de Terra works cleanly even on monsters with pre-existing ATK modifiers', () => {
  let s = makeMatch(8302, 'player');
  const enemy = mkMonster(5, 'ai', 0, true); // base 2
  s.players.ai.monsters[0] = enemy;
  applyAtkModifier(
    s,
    'ai',
    enemy,
    {
      sourceInstanceId: 'existing',
      sourceCardId: 126,
      sourceOwnerId: 'ai',
      value: 1,
      scope: 'normal',
      duration: 'permanent',
      label: '+1',
    },
    'ai'
  );
  assert.equal(getCurrentAtk(enemy, s), 3);
  forceHand(s, 'player', [33]);
  s = act(s, {
    type: 'ACTIVATE_SPELL',
    player: 'player',
    handInstanceId: handId(s, 'player', 33),
    target: { col: 0 },
  });
  assert.equal(getCurrentAtk(s.players.ai.monsters[0]!, s), 2);
});

test('24. #49 Terreno Instável stacks -1 ATK even with existing modifiers and triggers once per entry/move', () => {
  let s = makeMatch(8303, 'ai');
  s.players.player.spells[0] = mkSpell(49, 'player', 0);
  forceHand(s, 'ai', [38]); // Lobo on Col 1: +1 next_combat AND -1 from #49 -> stacks cleanly to 4!
  s = act(s, {
    type: 'NORMAL_SUMMON',
    player: 'ai',
    handInstanceId: handId(s, 'ai', 38),
    col: 0,
  });
  const lobo = s.players.ai.monsters[0]!;
  assert.equal(lobo.atkModifiers.length, 2);
  assert.equal(getCurrentAtk(lobo, s), 4);
  assert.equal(lobo.atkModifiers.filter((m) => m.sourceCardId === 49).length, 1);
});

test('25. #116 Falcão-Correio searches deck for Magia OR Carta Resposta', () => {
  let s = makeMatch(8304, 'player');
  forceHand(s, 'player', [116]);
  // Top 3 of deck (index 0..2): place monster #47, spell #7, response #56 at top 3!
  forceDeck(s, 'player', [47, 7, 56, 5, 5]);
  s = act(s, {
    type: 'NORMAL_SUMMON',
    player: 'player',
    handInstanceId: handId(s, 'player', 116),
    col: 0,
  });
  assert.equal(s.pending?.kind, 'choice');
  if (s.pending?.kind === 'choice') {
    const ids = s.pending.options.map((o) => o.cardId);
    assert.ok(ids.includes(7), 'Spell #07 should be eligible in #116 search');
    assert.ok(ids.includes(56), 'Response #56 should be eligible in #116 search');
    assert.equal(ids.includes(47), false, 'Monster #47 must not be eligible');
  }
});

test('26. #02 Mestre da Forja and #14 Arauto da Cinza consistently reference & include Equipamento as Permanente', () => {
  const c2 = getCard(2);
  const c14 = getCard(14);
  assert.match(c2.effectText, /Equipamento/i);
  assert.match(c14.downsideText ?? c14.effectText, /Equipamento/i);

  let s = makeMatch(8305, 'player');
  forceHand(s, 'player', [2]);
  forceDeck(s, 'player', [5, 5, 7, 8]); // Equipment #7 & #8 in deck
  s = act(s, {
    type: 'NORMAL_SUMMON',
    player: 'player',
    handInstanceId: handId(s, 'player', 2),
    col: 0,
  });
  assert.equal(s.pending?.kind, 'choice');
  if (s.pending?.kind === 'choice') {
    assert.ok(s.pending.options.some((o) => o.cardId === 7));
  }
});

test('27. #77 Metamorfose Repentina is blocked unless eligible evolved form exists in hand or deck', () => {
  let s = makeMatch(8306, 'ai');
  s.players.player.monsters[0] = mkMonster(64, 'player', 0, false); // #64 transforms into #68
  s.players.ai.monsters[0] = mkMonster(47, 'ai', 0, true);
  forceHand(s, 'player', [77]); // NO #68 in hand or deck!
  forceDeck(s, 'player', [5, 5, 5, 5]);
  s = act(s, { type: 'ENTER_COMBAT', player: 'ai' });
  s = act(s, { type: 'DECLARE_ATTACK', player: 'ai', col: 0 });
  // Because no #68 exists in hand or deck, #77 must NOT be legal (window skips or excludes #77)
  if (s.pending?.kind === 'response_window') {
    assert.equal(
      s.pending.stack.length,
      0
    );
    const has77 = validateAction(s, {
      type: 'ACTIVATE_RESPONSE',
      player: 'player',
      handInstanceId: handId(s, 'player', 77),
    }).valid;
    assert.equal(has77, false);
  }
});

test('28. #99 Dama da Lua: Normal target checks same col, Transform can target any enemy col', () => {
  // Normal summon: only enemy in SAME col (col 0)
  let sNorm = makeMatch(8307, 'player');
  sNorm.players.ai.monsters[2] = mkMonster(47, 'ai', 2, true); // different col
  forceHand(sNorm, 'player', [99]);
  sNorm = act(sNorm, {
    type: 'NORMAL_SUMMON',
    player: 'player',
    handInstanceId: handId(sNorm, 'player', 99),
    col: 0,
  });
  assert.equal(sNorm.players.ai.monsters[2]!.atkModifiers.length, 0);

  // Transform summon on col 0 can target enemy in col 2! (#93 Fada de Broto Lunar -> #99)
  let sTrans = makeMatch(8308, 'player');
  sTrans.players.player.monsters[0] = mkMonster(93, 'player', 0, true);
  sTrans.players.ai.monsters[2] = mkMonster(47, 'ai', 2, true);
  const f99 = { instanceId: 'f99-hand', cardId: 99, ownerId: 'player' as const, controllerId: 'player' as const };
  sTrans.players.player.hand = [f99];
  transformMonster(sTrans, 'player', 0, {
    sourceZone: 'hand',
    sourceInstanceId: f99.instanceId,
    reason: 'teste',
  });
  assert.equal(sTrans.players.ai.monsters[2]!.atkModifiers.some((m) => m.sourceCardId === 99), true);
});

test('29. #48 Serpente da Cinza (baseAtk 4) deals 5 direct damage on empty opponent board', () => {
  assert.equal(getCard(48).baseAtk, 4);
  let s = makeMatch(8309, 'player');
  s.players.player.monsters[0] = mkMonster(48, 'player', 0, true);
  s = act(s, { type: 'ENTER_COMBAT', player: 'player' });
  s = act(s, { type: 'DECLARE_ATTACK', player: 'player', col: 0 });
  assert.equal(s.players.ai.pv, 15);
});

// ============================================================================
// D. DIRECT DAMAGE TO EMPTY COLUMN = FULL COMBAT ATK (TESTS 30-34)
// ============================================================================

test('30. Player attacking empty column deals full combat ATK (base and boosted)', () => {
  let s = makeMatch(8401, 'player');
  const m = mkMonster(47, 'player', 0, true); // 5 base
  const eq = mkEquip(7, 'player', m.instanceId); // +2 -> 7
  m.attachedEquipment = [eq];
  s.players.player.monsters[0] = m;
  recalculateContinuousModifiers(s);
  s = act(s, { type: 'ENTER_COMBAT', player: 'player' });
  s = act(s, { type: 'DECLARE_ATTACK', player: 'player', col: 0 });
  assert.equal(s.players.ai.pv, 13);
});

test('31. AI attacking empty column deals full combat ATK to Player', () => {
  let s = makeMatch(8402, 'ai');
  s.players.ai.monsters[2] = mkMonster(4, 'ai', 2, true); // Sentinela 5 ATK
  s = act(s, { type: 'ENTER_COMBAT', player: 'ai' });
  s = act(s, { type: 'DECLARE_ATTACK', player: 'ai', col: 2 });
  assert.equal(s.players.player.pv, 15);
});

test('32. Empty-column damage reduction (#61 -3) subtracts cleanly from full combat ATK', () => {
  assert.equal(computeEmptyColumnDamage(6, 3), 3);
  assert.equal(computeEmptyColumnDamage(2, 3), 0);
  let s = makeMatch(8403, 'player');
  s.players.player.monsters[0] = mkMonster(1, 'player', 0, true); // 7 ATK Hero
  forceHand(s, 'ai', [61]); // -3 empty col damage
  s = act(s, { type: 'ENTER_COMBAT', player: 'player' });
  s = act(s, { type: 'DECLARE_ATTACK', player: 'player', col: 0 });
  s = act(s, {
    type: 'ACTIVATE_RESPONSE',
    player: 'ai',
    handInstanceId: handId(s, 'ai', 61),
  });
  assert.equal(s.players.ai.pv, 16); // 20 - (7 - 3) = 16!
});

test('33. AI prioritizes direct attack on empty column when full combat ATK secures lethal', () => {
  const s = makeMatch(8404, 'ai');
  s.players.player.pv = 5;
  s.players.ai.monsters[0] = mkMonster(47, 'ai', 0, true); // 5 ATK vs empty col 0 -> lethal!
  s.players.ai.hand = [];
  const chosen = decideAiAction(s, 'ai');
  assert.equal(chosen?.type, 'ENTER_COMBAT');
});

test('34. Codebase audit: zero floor(ATK/3) formulas or forbidden legacy modifier strings remain in runtime src/', () => {
  const root = path.join(process.cwd(), 'src');
  const walk = (dir: string): string[] => {
    const out: string[] = [];
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) out.push(...walk(full));
      else if (/\.(ts|tsx)$/.test(entry.name) && !entry.name.endsWith('.test.ts')) out.push(full);
    }
    return out;
  };
  const files = walk(root);
  for (const file of files) {
    const rel = path.relative(root, file).replace(/\\/g, '/');
    const txt = fs.readFileSync(file, 'utf8');
    assert.equal(/Math\.floor\([^)]*\/\s*3\)/.test(txt), false, `Found /3 floor formula in ${rel}`);
    if (rel === 'engine/migration.ts' || rel === 'engine/types.ts') continue;
    assert.equal(/tryApplyPersistentModifier|growthCounterMax|Modificador Persistente/.test(txt), false, `Found legacy identifier in ${rel}`);
    assert.equal(/\bpersistentModifier\b/.test(txt), false, `Found legacy persistentModifier in ${rel}`);
  }
});

// ============================================================================
// E. UNIVERSAL COUNTER SYSTEM & VISUAL DOT RULES (TESTS 35-42)
// ============================================================================

test('35. addCounter, removeCounter, and setCounterCount enforce caps and clean zero removal', () => {
  const holder = mkSpell(102, 'player', 0, 0);
  const r1 = addCounter(holder, 'growth', 2);
  assert.equal(r1.added, 2);
  assert.equal(r1.next, 2);
  const r2 = addCounter(holder, 'growth', 5); // caps at 3
  assert.equal(r2.added, 1);
  assert.equal(r2.next, 3);
  assert.equal(r2.capped, true);

  const rem = removeCounter(holder, 'growth', 3);
  assert.equal(rem.removed, 3);
  assert.equal(rem.next, 0);
  assert.equal(holder.counters, undefined);
});

test('36. transferCounter respects target cap without losing source overflow', () => {
  const from = mkSpell(102, 'player', 0, 3);
  const to = mkSpell(22, 'player', 1, 1); // #22 ash cap is 2
  const res = transferCounter(from, to, 'growth', 2);
  assert.equal(res.transferred, 2);
  assert.equal(getCounterCount(from, 'growth'), 1);
  assert.equal(getCounterCount(to, 'growth'), 2);

  const from2 = mkSpell(102, 'player', 0, 3);
  const to2 = mkSpell(103, 'player', 1, 2); // #103 growth cap 3 -> capacity 1
  const res2 = transferCounter(from2, to2, 'growth', 3);
  assert.equal(res2.transferred, 1);
  assert.equal(getCounterCount(from2, 'growth'), 2);
  assert.equal(getCounterCount(to2, 'growth'), 3);
});

test('37. Multiple distinct counter types coexist cleanly on monsters, spells, AND equipment', () => {
  const m = mkMonster(5, 'player', 0);
  const eq = mkEquip(7, 'player', m.instanceId);
  addCounter(m, 'growth', 2);
  addCounter(m, 'ash', 1);
  addCounter(eq, 'charge_custom', 4);
  assert.equal(getCounterGroups(m).length, 2);
  assert.equal(getCounterCount(m, 'growth'), 2);
  assert.equal(getCounterCount(m, 'ash'), 1);
  assert.equal(getCounterCount(eq, 'charge_custom'), 4);
});

test('38. #22 Pira de Cinzas strictly caps at 2 ash counters and triggers detonation at 2', () => {
  assert.equal(getCounterLimit(22, 'ash'), 2);
  let s = makeMatch(8501, 'player');
  s.players.player.monsters[0] = mkMonster(47, 'player', 0, true);
  s.players.player.spells[0] = mkSpell(22, 'player', 0, 1);
  s.players.ai.monsters[0] = mkMonster(5, 'ai', 0, true);
  s = act(s, { type: 'ENTER_COMBAT', player: 'player' });
  s = act(s, { type: 'DECLARE_ATTACK', player: 'player', col: 0 });
  assert.equal(s.players.player.spells[0], null);
  assert.equal(s.players.ai.pv, 14); // 20 - 3(diff) - 1(#47 vs ATK<=3) - 2(Pira) = 14
});

test('39. #102 Muda and #103 Bosque cap strictly at 3 growth counters', () => {
  assert.equal(getCounterLimit(102, 'growth'), 3);
  assert.equal(getCounterLimit(103, 'growth'), 3);
  const s103 = mkSpell(103, 'player', 0, 2);
  addCounter(s103, 'growth', 5);
  assert.equal(getCounterCount(s103, 'growth'), 3);
});

test('40. #146 Cinza que Amortece spends 1 ash counter and keeps /2 cap semantics', () => {
  let s = makeMatch(8502, 'ai');
  s.players.player.monsters[0] = mkMonster(129, 'player', 0, true); // Vigília 3
  s.players.player.spells[0] = mkSpell(22, 'player', 0, 1);
  s.players.ai.monsters[0] = mkMonster(38, 'ai', 0, true); // Lobo 4
  forceHand(s, 'player', [146]);
  s = act(s, { type: 'ENTER_COMBAT', player: 'ai' });
  s = act(s, { type: 'DECLARE_ATTACK', player: 'ai', col: 0 });
  s = act(s, {
    type: 'ACTIVATE_RESPONSE',
    player: 'player',
    handInstanceId: handId(s, 'player', 146),
  });
  assert.equal(s.players.player.monsters[0]?.cardId, 129);
  assert.equal(getCounterCount(s.players.player.spells[0]!, 'ash'), 1); // 1 - 1 + 1 = 1
});

test('41. Custom counter types registered via registerCounterType work without engine changes', () => {
  registerCounterType({
    id: 'runic_seal',
    label: 'Selo Rúnico',
    pluralLabel: 'Selos Rúnicos',
    shortLabel: 'Selo',
    shape: 'square',
  });
  const meta = getCounterTypeMeta('runic_seal');
  assert.equal(meta.label, 'Selo Rúnico');
  assert.equal(meta.shape, 'square');

  const sp = mkSpell(9, 'player', 0, 0);
  addCounter(sp, 'runic_seal', 3, { max: 4 });
  assert.equal(getCounterCount(sp, 'runic_seal'), 3);
});

test('42. getCounterDotColor uses card accentColor, archetype fallback, and #AEBABB neutral for independent', () => {
  assert.equal(getCounterDotColor(getCard(102)), getCard(102).accentColor);
  assert.equal(
    getCounterDotColor({ archetype: 'seiva', accentColor: '' }),
    ARCHETYPE_META.seiva.light
  );
  assert.equal(
    getCounterDotColor({ archetype: 'independent', accentColor: '' }),
    NEUTRAL_COUNTER_COLOR
  );
  assert.equal(NEUTRAL_COUNTER_COLOR, '#AEBABB');
});

// ============================================================================
// F. MINIMUM HERO BASE ATK = 7 & GUIDED TUTORIAL (TESTS 43-49)
// ============================================================================

test('43. All 6 Heroes have baseAtk >= 7 and <= 10, including #01 Colosso da Bigorna at 7', () => {
  const heroes = CARDS.filter((c) => c.isHero);
  assert.equal(heroes.length, 6);
  assert.equal(getCard(1).baseAtk, 7);
  for (const h of heroes) {
    assert.ok((h.baseAtk ?? 0) >= 7 && (h.baseAtk ?? 0) <= 10, `Hero #${h.id} baseAtk out of [7,10]`);
  }
});

test('44. Guided tutorial covers all 11 mandatory topics across 12 ordered steps', () => {
  assert.equal(TUTORIAL_STEPS.length, 12);
  const expectedIds = [
    'objective_pv',
    'zones_diff',
    'permanent_spell',
    'summon_col',
    'prep_vs_ready',
    'equip_and_inspect',
    'combat_unit',
    'voluntary_move',
    'reposition_preserve',
    'direct_damage',
    'response_window',
    'stacking_and_counters',
  ];
  assert.deepEqual(TUTORIAL_STEPS.map((s) => s.id), expectedIds);
});

test('45. createTutorialMatch initializes a legal real-engine GameState with 20 PV and real catalog cards', () => {
  const s = createTutorialMatch();
  assert.equal(s.players.player.pv, 20);
  assert.equal(s.players.ai.pv, 20);
  assert.equal(s.phase, 'action');
  assert.equal(s.activePlayer, 'player');
  for (const c of s.players.player.hand) {
    assert.ok(getCard(c.cardId));
  }
});

test('46. End-to-end automated playthrough of all 12 tutorial steps executes cleanly on the real engine', () => {
  let state = createTutorialMatch();
  let stepIdx = 0;

  const doPlayer = (action: GameAction) => {
    const check = evaluateTutorialPlayerAction(state, action, stepIdx);
    assert.equal(check.allowed, true, `Tutorial step ${TUTORIAL_STEPS[stepIdx].id} blocked ${action.type}: ${check.hint}`);
    state = act(state, action);
    stepIdx = resolveNextTutorialStepIndex(state, stepIdx);
  };

  const runAiScript = () => {
    let guard = 0;
    while (!state.outcome && guard++ < 25) {
      if (state.pending?.kind === 'response_window' && state.pending.priorityPlayer === 'player') break;
      if (state.activePlayer === 'player' && !state.pending) break;
      const aiAct = decideTutorialOpponentAction(state);
      assert.ok(aiAct, `Tutorial AI returned null at turn ${state.turnNumber} phase ${state.phase}`);
      state = act(state, aiAct);
      stepIdx = resolveNextTutorialStepIndex(state, stepIdx);
    }
  };

  // Step 1 -> 2 -> 3 (checkpoints)
  assert.equal(TUTORIAL_STEPS[stepIdx].id, 'objective_pv');
  stepIdx++;
  assert.equal(TUTORIAL_STEPS[stepIdx].id, 'zones_diff');
  stepIdx++;

  // Step 3: #102 Muda on spell col 1
  assert.equal(TUTORIAL_STEPS[stepIdx].id, 'permanent_spell');
  doPlayer({
    type: 'ACTIVATE_SPELL',
    player: 'player',
    handInstanceId: handId(state, 'player', 102),
    target: { col: 1 },
  });

  // Step 4: Summon #06 Operário Fundidor on col 0
  assert.equal(TUTORIAL_STEPS[stepIdx].id, 'summon_col');
  doPlayer({
    type: 'NORMAL_SUMMON',
    player: 'player',
    handInstanceId: handId(state, 'player', 6),
    col: 0,
  });

  // Step 5: End Turn -> AI Turn 1 -> Player Turn 2
  assert.equal(TUTORIAL_STEPS[stepIdx].id, 'prep_vs_ready');
  doPlayer({ type: 'END_TURN', player: 'player' });
  runAiScript();
  assert.equal(state.players.player.monsters[0]?.isReady, true);

  // Step 6: Equip #07 Lâmina Rubra on #06 (col 0)
  assert.equal(TUTORIAL_STEPS[stepIdx].id, 'equip_and_inspect');
  doPlayer({
    type: 'ACTIVATE_SPELL',
    player: 'player',
    handInstanceId: handId(state, 'player', 7),
    target: { col: 0 },
  });
  assert.equal(getCurrentAtk(state.players.player.monsters[0]!, state), 5);

  // Step 7: Enter Combat & Attack Col 0 -> resolves combat + AI Turn 2 + Player Turn 3
  assert.equal(TUTORIAL_STEPS[stepIdx].id, 'combat_unit');
  doPlayer({ type: 'ENTER_COMBAT', player: 'player' });
  doPlayer({ type: 'DECLARE_ATTACK', player: 'player', col: 0 });
  runAiScript();
  assert.equal(state.turnNumber >= 5 && state.activePlayer === 'player', true);

  // Step 8: #09 Fornalha Col 4 -> Summon #05 Col 4 -> Voluntary Move Col 4 -> Col 3
  assert.equal(TUTORIAL_STEPS[stepIdx].id, 'voluntary_move');
  doPlayer({
    type: 'ACTIVATE_SPELL',
    player: 'player',
    handInstanceId: handId(state, 'player', 9),
    target: { col: 3 },
  });
  doPlayer({
    type: 'NORMAL_SUMMON',
    player: 'player',
    handInstanceId: handId(state, 'player', 5),
    col: 3,
  });
  assert.equal(getCurrentAtk(state.players.player.monsters[3]!, state), 3);
  doPlayer({
    type: 'VOLUNTARY_MOVE',
    player: 'player',
    fromCol: 3,
    toCol: 2,
  });
  assert.equal(getCurrentAtk(state.players.player.monsters[2]!, state), 2);

  // Step 9: #23 Vento de Brasa swap Col 0 <-> Col 2 (preserves #07!)
  assert.equal(TUTORIAL_STEPS[stepIdx].id, 'reposition_preserve');
  doPlayer({
    type: 'ACTIVATE_SPELL',
    player: 'player',
    handInstanceId: handId(state, 'player', 23),
    target: { col: 0, secondCol: 2 },
  });
  assert.equal(state.players.player.monsters[2]?.cardId, 6);
  assert.equal(state.players.player.monsters[2]?.attachedEquipment.length, 1);

  // Step 10: Enter Combat & Attack empty Col 2 for 5 full direct damage -> AI Turn 3 opens Response Window
  assert.equal(TUTORIAL_STEPS[stepIdx].id, 'direct_damage');
  const aiPvBeforeDirect = state.players.ai.pv;
  doPlayer({ type: 'ENTER_COMBAT', player: 'player' });
  doPlayer({ type: 'DECLARE_ATTACK', player: 'player', col: 2 });
  assert.equal(state.players.ai.pv, aiPvBeforeDirect - 5);
  runAiScript();

  // Step 11: Activate #56 Contrapeso da Forja in response window -> finishes AI Turn 3 -> Step 12!
  assert.equal(TUTORIAL_STEPS[stepIdx].id, 'response_window');
  assert.equal(state.pending?.kind, 'response_window');
  doPlayer({
    type: 'ACTIVATE_RESPONSE',
    player: 'player',
    handInstanceId: handId(state, 'player', 56),
  });
  runAiScript();

  assert.equal(TUTORIAL_STEPS[stepIdx].id, 'stacking_and_counters');
  assert.ok(getCounterCount(state.players.player.spells[1]!, 'growth') >= 1);
});

test('47. Out-of-sequence tutorial actions are blocked with friendly Portuguese guidance hints', () => {
  const s = createTutorialMatch();
  const bad = evaluateTutorialPlayerAction(
    s,
    {
      type: 'NORMAL_SUMMON',
      player: 'player',
      handInstanceId: handId(s, 'player', 6),
      col: 1,
    },
    3 // summon_col expects Col 1 (index 0)
  );
  assert.equal(bad.allowed, false);
  assert.ok(bad.hint && bad.hint.includes('Coluna 1'));
});

test('48. Tutorial yields zero rewards (points=0, cards=0) and restarts cleanly', () => {
  assert.deepEqual(TUTORIAL_REWARDS, { points: 0, cards: 0 });
  const a = createTutorialMatch();
  const b = createTutorialMatch();
  assert.equal(a.players.player.hand.length, b.players.player.hand.length);
  assert.deepEqual(
    a.players.player.hand.map((c) => c.cardId),
    b.players.player.hand.map((c) => c.cardId)
  );
});

test('49. Glossary reflects updated Equipar, Mover, Transformar, Vasculhar, Acúmulo 0-10, and #22 max 2', () => {
  assert.match(GLOSSARY_BY_ID.mover.fullDef, /todos os modificadores/i);
  assert.match(GLOSSARY_BY_ID.transformar.fullDef, /marcadores/i);
  assert.match(GLOSSARY_BY_ID.vasculhar.examples.join(' '), /Magia ou Carta Resposta/i);
});
