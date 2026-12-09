import test from 'node:test';
import assert from 'node:assert/strict';
import { STARTER_DECKS } from '../data/cards';
import {
  createMatch,
  dispatchAction,
  getCurrentAtk,
  MAX_PV,
  recalculateContinuousModifiers,
  validateAction,
} from './engine';
import { decideAiAction } from './ai';
import { setCounterCount } from './counters';
import { GameState } from './types';

function makeCustomDeck(ids: number[]): number[] {
  const out = [...ids];
  while (out.length < 30) out.push(47); // filler Touro de Campo (5 ATK)
  return out;
}

function forceHand(state: GameState, player: 'player' | 'ai', cardIds: number[]): void {
  state.players[player].hand = cardIds.map((id, i) => ({
    instanceId: `test-${player}-${i}-${id}`,
    cardId: id,
    ownerId: player,
    controllerId: player,
  }));
}

test('setup: 40 PV (MAX_PV), 7 initial + 1 first-turn draw = 8 for first player, 2nd player gets 2 normal summons', () => {
  const state = createMatch({
    playerDeck: STARTER_DECKS[0].cards,
    aiDeck: STARTER_DECKS[1].cards,
    playerDeckName: 'Ferrúneos',
    aiDeckName: 'Vigília',
    seed: 123,
    forceFirstPlayer: 'player',
  });
  assert.equal(MAX_PV, 40);
  assert.equal(state.players.player.pv, 40);
  assert.equal(state.players.ai.pv, 40);
  assert.equal(state.players.player.hand.length, 8); // 7 initial + 1 turn-1 draw
  assert.equal(state.players.ai.hand.length, 7);
  assert.equal(state.players.player.maxNormalSummons, 1);

  const afterPass = dispatchAction(state, { type: 'END_TURN', player: 'player' }).state;
  assert.equal(afterPass.activePlayer, 'ai');
  assert.equal(afterPass.players.ai.hand.length, 8); // 7 + 1 draw
  assert.equal(afterPass.players.ai.maxNormalSummons, 2); // 2nd player universal compensation!

  const backToPlayer = dispatchAction(afterPass, { type: 'END_TURN', player: 'ai' }).state;
  assert.equal(backToPlayer.players.player.maxNormalSummons, 1);

  const aiTurn2 = dispatchAction(backToPlayer, { type: 'END_TURN', player: 'player' }).state;
  assert.equal(aiTurn2.players.ai.maxNormalSummons, 1); // returns to 1 on 2nd personal turn
});

test('combat prep, empty column full ATK, occupied diff damage, and tie dual destruction', () => {
  let state = createMatch({
    playerDeck: makeCustomDeck([47, 39, 5]),
    aiDeck: makeCustomDeck([47, 5]),
    playerDeckName: 'P',
    aiDeckName: 'A',
    seed: 10,
    forceFirstPlayer: 'player',
  });
  forceHand(state, 'player', [47, 39]); // Touro (5), Urso (5)
  forceHand(state, 'ai', [5]); // Aprendiz (2)

  // Player summons Touro (5) on Col 1 — cannot attack turn 1!
  state = dispatchAction(state, {
    type: 'NORMAL_SUMMON',
    player: 'player',
    handInstanceId: state.players.player.hand[0].instanceId,
    col: 0,
  }).state;
  assert.equal(state.players.player.monsters[0]?.isReady, false);

  // End turn -> AI summons Aprendiz (2) on Col 2, ends turn -> Touro becomes ready!
  state = dispatchAction(state, { type: 'END_TURN', player: 'player' }).state;
  state = dispatchAction(state, {
    type: 'NORMAL_SUMMON',
    player: 'ai',
    handInstanceId: state.players.ai.hand.find((c) => c.cardId === 5)!.instanceId,
    col: 1,
  }).state;
  state = dispatchAction(state, { type: 'END_TURN', player: 'ai' }).state;
  assert.equal(state.players.player.monsters[0]?.isReady, true);

  // Touro (5) attacks empty Col 1 -> full 5 direct damage (even though AI has monster in Col 2!)
  state = dispatchAction(state, { type: 'ENTER_COMBAT', player: 'player' }).state;
  state = dispatchAction(state, { type: 'DECLARE_ATTACK', player: 'player', col: 0 }).state;
  assert.equal(state.players.ai.pv, 35);
  assert.equal(state.activePlayer, 'ai'); // Turn finishes automatically after last combat column

  // Tie test: summon Touro (5) on Col 1 for AI, survive player turn, attack Touro (5) -> both destroyed, 0 diff PV
  forceHand(state, 'ai', [47]);
  state = dispatchAction(state, {
    type: 'NORMAL_SUMMON',
    player: 'ai',
    handInstanceId: state.players.ai.hand[0].instanceId,
    col: 0,
  }).state;
  state = dispatchAction(state, { type: 'END_TURN', player: 'ai' }).state;
  const pvPBefore = state.players.player.pv;
  const pvABefore = state.players.ai.pv;
  state = dispatchAction(state, { type: 'ENTER_COMBAT', player: 'player' }).state;
  state = dispatchAction(state, { type: 'DECLARE_ATTACK', player: 'player', col: 0 }).state;
  assert.equal(state.players.player.monsters[0], null);
  assert.equal(state.players.ai.monsters[0], null);
  assert.equal(state.players.player.pv, pvPBefore);
  assert.equal(state.players.ai.pv, pvABefore);
});

test('Move destroys equipment & clears modifiers; Swap Position preserves both; Col 1 and 4 are not adjacent', () => {
  let state = createMatch({
    playerDeck: STARTER_DECKS[0].cards,
    aiDeck: STARTER_DECKS[1].cards,
    playerDeckName: 'P',
    aiDeckName: 'A',
    seed: 7,
    forceFirstPlayer: 'player',
  });
  forceHand(state, 'player', [5, 7, 23]); // Aprendiz (2), Lâmina Rubra (+2), Vento de Brasa (swap)

  state = dispatchAction(state, {
    type: 'NORMAL_SUMMON',
    player: 'player',
    handInstanceId: state.players.player.hand[0].instanceId,
    col: 0,
  }).state;
  state = dispatchAction(state, {
    type: 'ACTIVATE_SPELL',
    player: 'player',
    handInstanceId: state.players.player.hand.find((c) => c.cardId === 7)!.instanceId,
    target: { col: 0 },
  }).state;
  assert.equal(getCurrentAtk(state.players.player.monsters[0]!), 4);
  assert.equal(state.players.player.monsters[0]!.attachedEquipment.length, 1);

  // Col 0 -> Col 3 voluntary Move must be rejected (non-adjacent)
  const badMove = dispatchAction(state, {
    type: 'VOLUNTARY_MOVE',
    player: 'player',
    fromCol: 0,
    toCol: 3,
  });
  assert.ok(badMove.error);

  // Next turn summon second monster and Swap Position with Vento de Brasa (#23)
  state = dispatchAction(state, { type: 'END_TURN', player: 'player' }).state;
  state = dispatchAction(state, { type: 'END_TURN', player: 'ai' }).state;
  forceHand(state, 'player', [38, 23]);
  state = dispatchAction(state, {
    type: 'NORMAL_SUMMON',
    player: 'player',
    handInstanceId: state.players.player.hand[0].instanceId,
    col: 1,
  }).state;
  state = dispatchAction(state, {
    type: 'ACTIVATE_SPELL',
    player: 'player',
    handInstanceId: state.players.player.hand.find((c) => c.cardId === 23)!.instanceId,
    target: { col: 0, secondCol: 1 },
  }).state;
  // Aprendiz is now in col 1 and STILL has Lâmina Rubra (+2 -> ATK 4)!
  assert.equal(state.players.player.monsters[1]?.cardId, 5);
  assert.equal(state.players.player.monsters[1]?.attachedEquipment.length, 1);
  assert.equal(getCurrentAtk(state.players.player.monsters[1]!), 4);

  // Now Voluntary Move Aprendiz col 1 -> col 2: destroys equipment & removes modifier!
  state = dispatchAction(state, {
    type: 'VOLUNTARY_MOVE',
    player: 'player',
    fromCol: 1,
    toCol: 2,
  }).state;
  assert.equal(state.players.player.monsters[2]?.attachedEquipment.length, 0);
  assert.equal(state.players.player.monsters[2]?.atkModifiers.length, 0);
  assert.equal(getCurrentAtk(state.players.player.monsters[2]!), 2);
});

test('cumulative damage reduction: Tartaruga Couraçada (#45) + Placa de Têmpera (#08)', () => {
  let state = createMatch({
    playerDeck: STARTER_DECKS[0].cards,
    aiDeck: STARTER_DECKS[2].cards,
    playerDeckName: 'P',
    aiDeckName: 'A',
    seed: 19,
    forceFirstPlayer: 'player',
  });
  forceHand(state, 'player', [45, 8]); // Tartaruga (3) + Placa de Têmpera (-1)
  forceHand(state, 'ai', [70]); // Grifo das Correntes (6)

  state = dispatchAction(state, {
    type: 'NORMAL_SUMMON',
    player: 'player',
    handInstanceId: state.players.player.hand[0].instanceId,
    col: 0,
  }).state;
  state = dispatchAction(state, {
    type: 'ACTIVATE_SPELL',
    player: 'player',
    handInstanceId: state.players.player.hand.find((c) => c.cardId === 8)!.instanceId,
    target: { col: 0 },
  }).state;
  state = dispatchAction(state, { type: 'END_TURN', player: 'player' }).state;
  state = dispatchAction(state, {
    type: 'NORMAL_SUMMON',
    player: 'ai',
    handInstanceId: state.players.ai.hand.find((c) => c.cardId === 70)!.instanceId,
    col: 0,
  }).state;
  state = dispatchAction(state, { type: 'END_TURN', player: 'ai' }).state;

  // Player attacks Grifo (6) with Tartaruga (3): raw diff = 3, minus 1 (Tartaruga) minus 1 (Placa) = 1 PV lost!
  state = dispatchAction(state, { type: 'ENTER_COMBAT', player: 'player' }).state;
  state = dispatchAction(state, { type: 'DECLARE_ATTACK', player: 'player', col: 0 }).state;
  assert.equal(state.players.player.monsters[0], null); // still destroyed
  assert.equal(state.players.player.pv, 39); // 40 - 1 = 39!
});

test('Response Card LIFO window: Contrapeso da Forja (#56) flips battle', () => {
  let state = createMatch({
    playerDeck: STARTER_DECKS[0].cards,
    aiDeck: STARTER_DECKS[0].cards,
    playerDeckName: 'P',
    aiDeckName: 'A',
    seed: 22,
    forceFirstPlayer: 'player',
  });
  forceHand(state, 'player', [47]); // Touro (5)
  forceHand(state, 'ai', [38, 8, 56]); // Lobo (4), Placa (equip), Contrapeso (+2 combat ATK)

  state = dispatchAction(state, {
    type: 'NORMAL_SUMMON',
    player: 'player',
    handInstanceId: state.players.player.hand[0].instanceId,
    col: 1,
  }).state;
  state = dispatchAction(state, { type: 'END_TURN', player: 'player' }).state;
  state = dispatchAction(state, {
    type: 'NORMAL_SUMMON',
    player: 'ai',
    handInstanceId: state.players.ai.hand.find((c) => c.cardId === 38)!.instanceId,
    col: 1,
  }).state;
  state = dispatchAction(state, {
    type: 'ACTIVATE_SPELL',
    player: 'ai',
    handInstanceId: state.players.ai.hand.find((c) => c.cardId === 8)!.instanceId,
    target: { col: 1 },
  }).state;
  state = dispatchAction(state, { type: 'END_TURN', player: 'ai' }).state;

  // Player attacks Lobo (4) with Touro (5) -> opens Response Window for AI!
  state = dispatchAction(state, { type: 'ENTER_COMBAT', player: 'player' }).state;
  state = dispatchAction(state, { type: 'DECLARE_ATTACK', player: 'player', col: 1 }).state;
  assert.equal(state.pending?.kind, 'response_window');
  assert.equal(state.pending.priorityPlayer, 'ai');

  const contrapeso = state.players.ai.hand.find((c) => c.cardId === 56)!;
  state = dispatchAction(state, {
    type: 'ACTIVATE_RESPONSE',
    player: 'ai',
    handInstanceId: contrapeso.instanceId,
  }).state;
  // Lobo becomes 6 combat ATK vs Touro 5 -> Touro destroyed, player loses 1 PV!
  assert.equal(state.players.player.monsters[1], null);
  assert.equal(state.players.ai.monsters[1]?.cardId, 38);
  assert.equal(state.players.player.pv, 39);
});

test('Generic spell recycling (RECYCLE_SPELL) is permanently removed from state and validation', () => {
  const state = createMatch({
    playerDeck: STARTER_DECKS[2].cards,
    aiDeck: STARTER_DECKS[0].cards,
    playerDeckName: 'P',
    aiDeckName: 'A',
    seed: 31,
    forceFirstPlayer: 'player',
  });
  forceHand(state, 'player', [63]); // Quebra-Rocha (no enemy 6+ on board)
  assert.equal('recycledThisTurn' in state.players.player, false);
  const instId = state.players.player.hand[0].instanceId;
  const check = validateAction(
    state,
    { type: 'RECYCLE_SPELL', player: 'player', handInstanceId: instId } as never,
  );
  assert.equal(check.valid, false);
});

test('Titã de Obsidiana (#25) + Oferenda de Rocha (#35) cancels 2 PV loss only', () => {
  let state = createMatch({
    playerDeck: STARTER_DECKS[2].cards,
    aiDeck: STARTER_DECKS[0].cards,
    playerDeckName: 'P',
    aiDeckName: 'A',
    seed: 44,
    forceFirstPlayer: 'player',
  });
  forceHand(state, 'player', [35, 25]);
  forceHand(state, 'ai', [47]); // 5 ATK (>4) so no special summon choice blocks assertion
  const aiHandBefore = state.players.ai.hand.length;

  state = dispatchAction(state, {
    type: 'ACTIVATE_SPELL',
    player: 'player',
    handInstanceId: state.players.player.hand.find((c) => c.cardId === 35)!.instanceId,
  }).state;
  state = dispatchAction(state, {
    type: 'NORMAL_SUMMON',
    player: 'player',
    handInstanceId: state.players.player.hand.find((c) => c.cardId === 25)!.instanceId,
    col: 0,
  }).state;
  // Player did NOT lose 2 PV, but AI STILL drew 1 card!
  assert.equal(state.players.player.pv, 40);
  assert.equal(state.players.ai.hand.length, aiHandBefore + 1);
});

test('Falha de Têmpera (#12) suspends continuous source until end of turn; Corvo Carniceiro (#37) draws 2 on sacrifice', () => {
  let state = createMatch({
    playerDeck: STARTER_DECKS[0].cards,
    aiDeck: STARTER_DECKS[1].cards,
    playerDeckName: 'P',
    aiDeckName: 'A',
    seed: 55,
    forceFirstPlayer: 'player',
  });
  forceHand(state, 'player', [37, 12]);
  forceHand(state, 'ai', [13]); // Espectro da Brasa (3 base +3 continuous from empty slots = 6)

  state = dispatchAction(state, {
    type: 'NORMAL_SUMMON',
    player: 'player',
    handInstanceId: state.players.player.hand[0].instanceId,
    col: 0,
  }).state;
  state = dispatchAction(state, { type: 'END_TURN', player: 'player' }).state;
  state = dispatchAction(state, {
    type: 'NORMAL_SUMMON',
    player: 'ai',
    handInstanceId: state.players.ai.hand.find((c) => c.cardId === 13)!.instanceId,
    col: 1,
  }).state;
  assert.equal(getCurrentAtk(state.players.ai.monsters[1]!), 6);
  state = dispatchAction(state, { type: 'END_TURN', player: 'ai' }).state;

  // Player uses Falha de Têmpera on Espectro -> drops to 3 and stays 3 on recalculation!
  state = dispatchAction(state, {
    type: 'ACTIVATE_SPELL',
    player: 'player',
    handInstanceId: state.players.player.hand.find((c) => c.cardId === 12)!.instanceId,
    target: { col: 1 },
  }).state;
  recalculateContinuousModifiers(state);
  assert.equal(getCurrentAtk(state.players.ai.monsters[1]!), 3);

  // Player voluntarily sacrifices Corvo Carniceiro (#37) -> draws 2 cards total!
  const handBefore = state.players.player.hand.length;
  state = dispatchAction(state, { type: 'VOLUNTARY_SACRIFICE', player: 'player', col: 0 }).state;
  assert.equal(state.players.player.hand.length, handBefore + 2);
});

test('Pira de Cinzas (#22) counts simultaneous tie destruction as 2 and triggers once at 3+', () => {
  let state = createMatch({
    playerDeck: STARTER_DECKS[1].cards,
    aiDeck: STARTER_DECKS[0].cards,
    playerDeckName: 'P',
    aiDeckName: 'A',
    seed: 77,
    forceFirstPlayer: 'player',
  });
  forceHand(state, 'player', [22, 47]);
  forceHand(state, 'ai', [47]);

  state = dispatchAction(state, {
    type: 'ACTIVATE_SPELL',
    player: 'player',
    handInstanceId: state.players.player.hand.find((c) => c.cardId === 22)!.instanceId,
    target: { col: 0 },
  }).state;
  // Seed 1 existing ash counter so simultaneous tie (+2, capped at 2) triggers ONCE for -2 PV
  setCounterCount(state.players.player.spells[0]!, 'ash', 1);

  state = dispatchAction(state, {
    type: 'NORMAL_SUMMON',
    player: 'player',
    handInstanceId: state.players.player.hand.find((c) => c.cardId === 47)!.instanceId,
    col: 0,
  }).state;
  state = dispatchAction(state, { type: 'END_TURN', player: 'player' }).state;
  state = dispatchAction(state, {
    type: 'NORMAL_SUMMON',
    player: 'ai',
    handInstanceId: state.players.ai.hand.find((c) => c.cardId === 47)!.instanceId,
    col: 0,
  }).state;
  state = dispatchAction(state, { type: 'END_TURN', player: 'ai' }).state;

  state = dispatchAction(state, { type: 'ENTER_COMBAT', player: 'player' }).state;
  state = dispatchAction(state, { type: 'DECLARE_ATTACK', player: 'player', col: 0 }).state;
  assert.equal(state.players.player.spells[0], null);
  assert.equal(state.players.ai.pv, 38); // exactly -2 PV once!
});

test('full deterministic AI-vs-AI match completes cleanly without deadlocks or errors', () => {
  let state = createMatch({
    playerDeck: STARTER_DECKS[0].cards,
    aiDeck: STARTER_DECKS[2].cards,
    playerDeckName: STARTER_DECKS[0].name,
    aiDeckName: STARTER_DECKS[2].name,
    seed: 2026,
  });
  let steps = 0;
  while (!state.outcome && steps < 400) {
    const actor =
      state.pending?.kind === 'response_window'
        ? state.pending.priorityPlayer
        : state.pending?.kind === 'choice'
        ? state.pending.player
        : state.activePlayer;
    const action = decideAiAction(state, actor);
    assert.ok(action, `AI returned null action at step ${steps} phase ${state.phase}`);
    const res = dispatchAction(state, action);
    assert.equal(res.error, undefined, `Illegal AI action ${action.type}: ${res.error}`);
    state = res.state;
    steps++;
  }
  assert.ok(state.outcome !== null, 'Match did not conclude within 400 steps');
  assert.ok(['player_win', 'ai_win', 'draw'].includes(state.outcome));
});

test('healing effects cap strictly at MAX_PV (40) and do not overflow above 40', () => {
  let state = createMatch({
    playerDeck: STARTER_DECKS[3].cards,
    aiDeck: STARTER_DECKS[0].cards,
    playerDeckName: 'Seiva',
    aiDeckName: 'Ferrúneos',
    seed: 901,
    forceFirstPlayer: 'player',
  });
  state.players.player.pv = 39;
  forceHand(state, 'player', [54]); // Fôlego do Caçador (+2 PV, máx. 40, sem Herói aliado)
  const res = dispatchAction(state, {
    type: 'ACTIVATE_SPELL',
    player: 'player',
    handInstanceId: state.players.player.hand[0].instanceId,
  });
  assert.equal(res.error, undefined);
  assert.equal(res.state.players.player.pv, 40);
});
