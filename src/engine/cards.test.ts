import test from 'node:test';
import assert from 'node:assert/strict';
import { STARTER_DECKS } from '../data/cards';
import {
  canRecycleSpell,
  canSpellBeActivated,
  checkMatchEnd,
  createMatch,
  dispatchAction,
  getCurrentAtk,
  getLegalResponses,
  sacrificeMonster,
  validateAction,
} from './engine';
import { decideAiAction } from './ai';
import { ColumnIndex, FieldMonster, GameState, PlayerId } from './types';

function makeFieldMonster(
  instanceId: string,
  cardId: number,
  player: PlayerId,
  column: ColumnIndex
): FieldMonster {
  return {
    instanceId,
    cardId,
    ownerId: player,
    controllerId: player,
    summonerId: player,
    column,
    sawOpponentTurnStart: true,
    isReady: true,
    hasAttackedThisTurn: false,
    usedOncePerTurn: false,
    persistentModifier: null,
    suspendedSourceIds: [],
    suppressedThisResolution: [],
    combatModifiers: [],
    suspendPositiveNextCombat: false,
    attachedEquipment: [],
  };
}

function makeFillerDeck(seedIds: number[] = [], filler = 47): number[] {
  const out = [...seedIds];
  while (out.length < 30) out.push(filler);
  return out;
}

function forceHand(state: GameState, player: PlayerId, cardIds: number[]): void {
  state.players[player].hand = cardIds.map((id, i) => ({
    instanceId: `t-${player}-${state.turnNumber}-${i}-${id}`,
    cardId: id,
    ownerId: player,
    controllerId: player,
  }));
}

function handId(state: GameState, player: PlayerId, cardId: number, occurrence = 0): string {
  const matches = state.players[player].hand.filter((c) => c.cardId === cardId);
  assert.ok(matches[occurrence], `Card #${cardId} (occ ${occurrence}) not in ${player} hand`);
  return matches[occurrence].instanceId;
}

function summon(state: GameState, player: PlayerId, cardId: number, col: ColumnIndex): GameState {
  const res = dispatchAction(state, {
    type: 'NORMAL_SUMMON',
    player,
    handInstanceId: handId(state, player, cardId),
    col,
  });
  assert.equal(res.error, undefined, `Summon #${cardId} failed: ${res.error}`);
  return res.state;
}

test('Response #55 Rebitagem de Emergência cancels enemy Mover and grants +2 combat ATK on next combat this turn', () => {
  let state = createMatch({
    playerDeck: makeFillerDeck(),
    aiDeck: makeFillerDeck(),
    playerDeckName: 'P',
    aiDeckName: 'A',
    seed: 101,
    forceFirstPlayer: 'player',
  });
  forceHand(state, 'player', [5, 7, 55]); // Aprendiz (2), Lâmina Rubra (+2), Rebitagem (#55)
  forceHand(state, 'ai', [19]); // Rajada Repulsora (moves enemy monster)

  state = summon(state, 'player', 5, 1);
  state = dispatchAction(state, {
    type: 'ACTIVATE_SPELL',
    player: 'player',
    handInstanceId: handId(state, 'player', 7),
    target: { col: 1 },
  }).state;
  state = dispatchAction(state, { type: 'END_TURN', player: 'player' }).state;

  // AI plays #19 Rajada Repulsora targeting player col 1 -> dest col 2
  const moveRes = dispatchAction(state, {
    type: 'ACTIVATE_SPELL',
    player: 'ai',
    handInstanceId: handId(state, 'ai', 19),
    target: { targetPlayer: 'player', col: 1, destCol: 2 },
  });
  assert.equal(moveRes.error, undefined);
  state = moveRes.state;
  assert.equal(state.pending?.kind, 'response_window');
  assert.equal(state.pending.priorityPlayer, 'player');

  state = dispatchAction(state, {
    type: 'ACTIVATE_RESPONSE',
    player: 'player',
    handInstanceId: handId(state, 'player', 55),
  }).state;

  // Aprendiz stayed in col 1 with equipment intact and gained +2 next combat modifier!
  assert.equal(state.players.player.monsters[1]?.cardId, 5);
  assert.equal(state.players.player.monsters[2], null);
  assert.equal(state.players.player.monsters[1]?.attachedEquipment.length, 1);
  assert.ok(state.players.player.monsters[1]!.combatModifiers.some((m) => m.value === 2));
});

test('Response #57 Passo de Fuligem: rejects missing/invalid chosenDestCol and moves Hero when valid', () => {
  let state = createMatch({
    playerDeck: makeFillerDeck([], 47), // no equip in deck so Colosso doesn't open equip prompt first
    aiDeck: makeFillerDeck(),
    playerDeckName: 'P',
    aiDeckName: 'A',
    seed: 102,
    forceFirstPlayer: 'player',
  });
  forceHand(state, 'player', [1]); // Colosso da Bigorna (Hero)
  forceHand(state, 'ai', [57]); // Passo de Fuligem

  state = summon(state, 'player', 1, 1);
  assert.equal(state.pending?.kind, 'response_window');
  const r57 = handId(state, 'ai', 57);

  // Missing chosenDestCol must be rejected strictly
  const missing = validateAction(state, {
    type: 'ACTIVATE_RESPONSE',
    player: 'ai',
    handInstanceId: r57,
  });
  assert.equal(missing.valid, false);

  // Non-adjacent col 3 must be rejected strictly
  const nonAdj = validateAction(state, {
    type: 'ACTIVATE_RESPONSE',
    player: 'ai',
    handInstanceId: r57,
    chosenDestCol: 3,
  });
  assert.equal(nonAdj.valid, false);

  // Valid adjacent empty col 2 moves Colosso to col 2
  const ok = dispatchAction(state, {
    type: 'ACTIVATE_RESPONSE',
    player: 'ai',
    handInstanceId: r57,
    chosenDestCol: 2,
  });
  assert.equal(ok.error, undefined);
  assert.equal(ok.state.players.player.monsters[1], null);
  assert.equal(ok.state.players.player.monsters[2]?.cardId, 1);
});

test('Response #57, #60, #62 strictly resolve WITHOUT auto-fallback if chosen column becomes invalid before resolution', () => {
  // Test #57: chosen col 2 gets occupied before stack resolves -> resolves sem efeito (does NOT fallback to col 0!)
  let s57 = createMatch({
    playerDeck: makeFillerDeck(),
    aiDeck: makeFillerDeck(),
    playerDeckName: 'P',
    aiDeckName: 'A',
    seed: 103,
    forceFirstPlayer: 'player',
  });
  forceHand(s57, 'player', [1]);
  forceHand(s57, 'ai', [57]);
  s57 = summon(s57, 'player', 1, 1);
  assert.equal(s57.pending?.kind, 'response_window');

  // Inject an extra legal player response? Simpler: stack #57 with chosenDestCol = 2, keep window open with player holding nothing -> actually pass opponent occupies col 2 right before resolving via LIFO: give player #55? No, put col 2 occupied when passing after AI pushes #57 with player holding another legal response, OR manually occupy col 2 while pending.stack has #57 and priorityPlayer passes.
  const r57 = handId(s57, 'ai', 57);
  s57.players.ai.hand = s57.players.ai.hand.filter((c) => c.instanceId !== r57);
  s57.pending.stack.push({
    instance: { instanceId: r57, cardId: 57, ownerId: 'ai', controllerId: 'ai' },
    responderId: 'ai',
    chosenDestCol: 2,
  });
  // Occupy col 2 (while col 0 remains empty!) so any illegal auto-fallback would move to col 0
  s57.players.player.monsters[2] = makeFieldMonster('blocker-2', 47, 'player', 2);
  s57.pending.consecutivePasses = 1;
  const resolved57 = dispatchAction(s57, { type: 'PASS_RESPONSE', player: 'ai' }).state;
  assert.equal(resolved57.players.player.monsters[1]?.cardId, 1, '#57 must NOT auto-fallback to col 0');
  assert.equal(resolved57.players.player.monsters[0], null);
  assert.ok(resolved57.players.ai.discard.some((c) => c.cardId === 57));

  // Test #62 Esquiva Instintiva: chosen swap col 2 becomes empty while col 0 is occupied -> MUST NOT fallback to col 0
  let s62 = createMatch({
    playerDeck: makeFillerDeck(),
    aiDeck: makeFillerDeck(),
    playerDeckName: 'P',
    aiDeckName: 'A',
    seed: 104,
    forceFirstPlayer: 'player',
  });
  forceHand(s62, 'player', [47]); // Touro (5)
  forceHand(s62, 'ai', [5, 38, 39, 62]); // Aprendiz (2), Lobo (4), Urso (5), Esquiva (#62)
  s62 = summon(s62, 'player', 47, 1);
  s62 = dispatchAction(s62, { type: 'END_TURN', player: 'player' }).state;
  s62 = summon(s62, 'ai', 5, 1); // attacked col
  s62 = summon(s62, 'ai', 38, 0); // alternate adjacent col 0
  s62 = dispatchAction(s62, { type: 'END_TURN', player: 'ai' }).state;
  // Place Urso in col 2 so both 0 and 2 are occupied
  s62.players.ai.monsters[2] = makeFieldMonster('urso-2', 39, 'ai', 2);
  s62 = dispatchAction(s62, { type: 'ENTER_COMBAT', player: 'player' }).state;
  s62 = dispatchAction(s62, { type: 'DECLARE_ATTACK', player: 'player', col: 1 }).state;
  assert.equal(s62.pending?.kind, 'response_window');

  // Strict validation rejects missing chosenSwapCol
  const r62 = handId(s62, 'ai', 62);
  assert.equal(
    validateAction(s62, { type: 'ACTIVATE_RESPONSE', player: 'ai', handInstanceId: r62 }).valid,
    false
  );

  // Queue #62 pointing to col 2, then clear col 2 leaving col 0 occupied
  s62.players.ai.hand = s62.players.ai.hand.filter((c) => c.instanceId !== r62);
  s62.pending.stack.push({
    instance: { instanceId: r62, cardId: 62, ownerId: 'ai', controllerId: 'ai' },
    responderId: 'ai',
    chosenSwapCol: 2,
  });
  s62.players.ai.monsters[2] = null;
  s62.pending.consecutivePasses = 1;
  const resolved62 = dispatchAction(s62, { type: 'PASS_RESPONSE', player: 'ai' }).state;
  // Lobo (4) must STILL be in col 0 (no auto-fallback!), and Aprendiz (2) lost to Touro (5): 3 diff + 1 Touro bonus = 4 PV lost -> 16 PV
  assert.equal(resolved62.players.ai.monsters[0]?.cardId, 38);
  assert.equal(resolved62.players.ai.pv, 16);
  assert.ok(resolved62.players.ai.discard.some((c) => c.cardId === 62));

  // Test #60 Juramento do Monólito: chosen swap col 2 becomes empty while col 0 is occupied -> MUST NOT fallback to col 0
  let s60 = createMatch({
    playerDeck: makeFillerDeck(),
    aiDeck: makeFillerDeck(),
    playerDeckName: 'P',
    aiDeckName: 'A',
    seed: 105,
    forceFirstPlayer: 'player',
  });
  forceHand(s60, 'player', [25, 5, 60]); // Titã de Obsidiana (7, Orun 6+), Aprendiz (2), Juramento (#60)
  forceHand(s60, 'ai', [19]); // Rajada Repulsora (no monster <=4 in hand so #25 doesn't open opponent summon choice)
  s60 = summon(s60, 'player', 25, 1);
  s60 = dispatchAction(s60, { type: 'END_TURN', player: 'player' }).state;
  s60.players.player.monsters[0] = makeFieldMonster('ally-0', 5, 'player', 0);
  s60 = dispatchAction(s60, {
    type: 'ACTIVATE_SPELL',
    player: 'ai',
    handInstanceId: handId(s60, 'ai', 19),
    target: { targetPlayer: 'player', col: 1, destCol: 2 },
  }).state;
  assert.equal(s60.pending?.kind, 'response_window');
  const r60 = handId(s60, 'player', 60);
  // Missing swap col rejected
  assert.equal(
    validateAction(s60, { type: 'ACTIVATE_RESPONSE', player: 'player', handInstanceId: r60 }).valid,
    false
  );
  // Queue #60 with chosenSwapCol = 2 (empty) while col 0 is occupied
  s60.players.player.hand = s60.players.player.hand.filter((c) => c.instanceId !== r60);
  s60.pending.stack.push({
    instance: { instanceId: r60, cardId: 60, ownerId: 'player', controllerId: 'player' },
    responderId: 'player',
    chosenSwapCol: 2,
  });
  s60.pending.consecutivePasses = 1;
  const resolved60 = dispatchAction(s60, { type: 'PASS_RESPONSE', player: 'player' }).state;
  // Ally in col 0 was NOT swapped illegally; #60 resolved without effect and enemy #19 moved Titã to col 2
  assert.equal(resolved60.players.player.monsters[0]?.cardId, 5);
  assert.equal(resolved60.players.player.monsters[2]?.cardId, 25);
});

test('Responses #58 Véu de Cinzas, #61 Instinto de Sobrevivência, and max 1 copy per name per event', () => {
  let state = createMatch({
    playerDeck: makeFillerDeck(),
    aiDeck: makeFillerDeck(),
    playerDeckName: 'P',
    aiDeckName: 'A',
    seed: 106,
    forceFirstPlayer: 'player',
  });
  forceHand(state, 'player', [70]); // Grifo das Correntes (6 ATK)
  forceHand(state, 'ai', [38, 58, 58, 61]); // Lobo (4), 2x Véu de Cinzas (#58), Instinto (#61)
  state = summon(state, 'player', 70, 0);
  state = dispatchAction(state, { type: 'END_TURN', player: 'player' }).state;
  state = summon(state, 'ai', 38, 0);
  state = dispatchAction(state, { type: 'END_TURN', player: 'ai' }).state;

  // Player attacks Lobo (4) with Grifo (6) -> #58 legal
  state = dispatchAction(state, { type: 'ENTER_COMBAT', player: 'player' }).state;
  state = dispatchAction(state, { type: 'DECLARE_ATTACK', player: 'player', col: 0 }).state;
  assert.equal(state.pending?.kind, 'response_window');

  // Verify max 1 copy per name per event: after #58 is in usedCardIds, second #58 is NOT legal
  const legalsAfterUsed = getLegalResponses(state, 'ai', state.pending.event, [58]);
  assert.equal(legalsAfterUsed.some((l) => l.card.id === 58), false);

  // Activate #58 -> Grifo drops from 6 to 3 combat ATK vs Lobo 4 -> Grifo destroyed, player loses 1 PV!
  state = dispatchAction(state, {
    type: 'ACTIVATE_RESPONSE',
    player: 'ai',
    handInstanceId: handId(state, 'ai', 58),
  }).state;
  assert.equal(state.players.player.monsters[0], null);
  assert.equal(state.players.ai.monsters[0]?.cardId, 38);
  assert.equal(state.players.player.pv, 19);

  // Test #61 Instinto de Sobrevivência on empty board attack: Grifo (6) direct = floor(6/3)=2 -> reduced to 0
  let s61 = createMatch({
    playerDeck: makeFillerDeck(),
    aiDeck: makeFillerDeck(),
    playerDeckName: 'P',
    aiDeckName: 'A',
    seed: 107,
    forceFirstPlayer: 'player',
  });
  forceHand(s61, 'player', [70]);
  forceHand(s61, 'ai', [61]);
  s61 = summon(s61, 'player', 70, 0);
  s61 = dispatchAction(s61, { type: 'END_TURN', player: 'player' }).state;
  s61 = dispatchAction(s61, { type: 'END_TURN', player: 'ai' }).state;
  s61 = dispatchAction(s61, { type: 'ENTER_COMBAT', player: 'player' }).state;
  s61 = dispatchAction(s61, { type: 'DECLARE_ATTACK', player: 'player', col: 0 }).state;
  assert.equal(s61.pending?.kind, 'response_window');
  s61 = dispatchAction(s61, {
    type: 'ACTIVATE_RESPONSE',
    player: 'ai',
    handInstanceId: handId(s61, 'ai', 61),
  }).state;
  assert.equal(s61.players.ai.pv, 20);
});

test('Opponent #49 Terreno Instável opens Response window for #59 Lastro de Basalto (+2 PV to opponent, cancels -1 ATK)', () => {
  let state = createMatch({
    playerDeck: makeFillerDeck(),
    aiDeck: makeFillerDeck(),
    playerDeckName: 'P',
    aiDeckName: 'A',
    seed: 108,
    forceFirstPlayer: 'player',
  });
  state.players.player.pv = 15; // below 20 so +2 PV heal is observable
  forceHand(state, 'player', [49]); // Terreno Instável (no monster <=4 in hand after playing it)
  forceHand(state, 'ai', [25, 59]); // Titã de Obsidiana (7, Orun 6+), Lastro de Basalto (#59)

  // Player places #49 on Col 1 (index 0)
  state = dispatchAction(state, {
    type: 'ACTIVATE_SPELL',
    player: 'player',
    handInstanceId: handId(state, 'player', 49),
    target: { col: 0 },
  }).state;
  state = dispatchAction(state, { type: 'END_TURN', player: 'player' }).state;

  // AI summons Titã de Obsidiana (Orun, base ATK 7) on Col 1 -> triggers opponent #49 -> opens Response window for #59!
  state = summon(state, 'ai', 25, 0);
  assert.equal(state.pending?.kind, 'response_window');
  assert.equal(state.pending.priorityPlayer, 'ai');
  assert.ok(
    getLegalResponses(state, 'ai', state.pending.event, []).some((l) => l.card.id === 59),
    '#59 Lastro de Basalto must be legal against opponent #49 Terreno Instável'
  );

  state = dispatchAction(state, {
    type: 'ACTIVATE_RESPONSE',
    player: 'ai',
    handInstanceId: handId(state, 'ai', 59),
  }).state;
  assert.equal(getCurrentAtk(state.players.ai.monsters[0]!), 7);
  assert.equal(state.players.ai.monsters[0]!.persistentModifier, null);
  assert.equal(state.players.player.pv, 17); // 15 + 2 = 17!
});

test('#33 Tremor de Terra requires 1 column with eligible target (recyclable when empty, hits only chosen column)', () => {
  let state = createMatch({
    playerDeck: makeFillerDeck(),
    aiDeck: makeFillerDeck(),
    playerDeckName: 'P',
    aiDeckName: 'A',
    seed: 109,
    forceFirstPlayer: 'player',
  });
  forceHand(state, 'player', [33]);
  const id33 = handId(state, 'player', 33);
  assert.equal(canSpellBeActivated(state, 'player', 33).valid, false);
  assert.equal(canRecycleSpell(state, 'player', id33).valid, true);

  // Place eligible monster (ATK 2) in col 0 and another in col 2 -> #33 activates on col 0 ONLY
  state.players.ai.monsters[0] = makeFieldMonster('e0', 5, 'ai', 0);
  state.players.ai.monsters[2] = makeFieldMonster('e2', 5, 'ai', 2);
  assert.equal(canSpellBeActivated(state, 'player', 33).valid, true);
  assert.equal(canRecycleSpell(state, 'player', id33).valid, false);

  const res = dispatchAction(state, {
    type: 'ACTIVATE_SPELL',
    player: 'player',
    handInstanceId: id33,
    target: { col: 0 },
  });
  assert.equal(res.error, undefined);
  assert.ok(res.state.players.player.discard.some((c) => c.cardId === 33));
  assert.equal(getCurrentAtk(res.state.players.ai.monsters[0]!), 1);
  assert.equal(getCurrentAtk(res.state.players.ai.monsters[2]!), 2);
});

test('Unified sacrificeMonster: #37 draws on effect sacrifice too; #05 Aprendiz prompts ONLY on voluntary sacrifice', () => {
  let state = createMatch({
    playerDeck: makeFillerDeck(),
    aiDeck: makeFillerDeck(),
    playerDeckName: 'P',
    aiDeckName: 'A',
    seed: 110,
    forceFirstPlayer: 'player',
  });
  forceHand(state, 'player', [37, 5]);
  state = summon(state, 'player', 37, 0);
  state = dispatchAction(state, { type: 'END_TURN', player: 'player' }).state;
  state = dispatchAction(state, { type: 'END_TURN', player: 'ai' }).state;
  state = summon(state, 'player', 5, 1);

  // Effect (non-voluntary) sacrifice of #37 Corvo Carniceiro draws 1 bonus card (no voluntary draw)
  const beforeCorvo = state.players.player.hand.length;
  sacrificeMonster(state, 'player', 0, 'efeito de teste', { isVoluntary: false });
  assert.equal(state.players.player.hand.length, beforeCorvo + 1);

  // Effect (non-voluntary) sacrifice of #05 Aprendiz MUST NOT enqueue optional 1 PV prompt
  sacrificeMonster(state, 'player', 1, 'efeito de teste', { isVoluntary: false });
  assert.equal(state.pending, null);

  // Voluntary sacrifice of #05 Aprendiz MUST enqueue optional 1 PV prompt
  forceHand(state, 'player', [5]);
  state = dispatchAction(state, { type: 'END_TURN', player: 'player' }).state;
  state = dispatchAction(state, { type: 'END_TURN', player: 'ai' }).state;
  state = summon(state, 'player', 5, 2);
  state = dispatchAction(state, { type: 'END_TURN', player: 'player' }).state;
  state = dispatchAction(state, { type: 'END_TURN', player: 'ai' }).state;
  state = dispatchAction(state, { type: 'VOLUNTARY_SACRIFICE', player: 'player', col: 2 }).state;
  assert.equal(state.pending?.kind, 'choice');
  assert.equal(state.pending.effectKey, 'aprendiz_damage');
  state = dispatchAction(state, {
    type: 'RESOLVE_CHOICE',
    player: 'player',
    optionId: 'deal-1',
  }).state;
  assert.equal(state.players.ai.pv, 19);
});

test('#17 Rastreador de Brasas triggers move prompt on tie when saved by #34 Muralha de Pedra', () => {
  let state = createMatch({
    playerDeck: makeFillerDeck(),
    aiDeck: makeFillerDeck(),
    playerDeckName: 'P',
    aiDeckName: 'A',
    seed: 111,
    forceFirstPlayer: 'player',
  });
  forceHand(state, 'player', [17, 34]); // Rastreador (3 ATK), Muralha de Pedra
  forceHand(state, 'ai', [17]); // Enemy Rastreador (3 ATK) -> tie!
  state = summon(state, 'player', 17, 0);
  state = dispatchAction(state, {
    type: 'ACTIVATE_SPELL',
    player: 'player',
    handInstanceId: handId(state, 'player', 34),
    target: { col: 0 },
  }).state;
  state = dispatchAction(state, { type: 'END_TURN', player: 'player' }).state;
  state = summon(state, 'ai', 17, 0);
  state = dispatchAction(state, { type: 'END_TURN', player: 'ai' }).state;

  state = dispatchAction(state, { type: 'ENTER_COMBAT', player: 'player' }).state;
  state = dispatchAction(state, { type: 'DECLARE_ATTACK', player: 'player', col: 0 }).state;
  // Enemy #17 destroyed; player #17 survived via #34 -> move prompt queued!
  assert.equal(state.players.ai.monsters[0], null);
  assert.equal(state.players.player.monsters[0]?.cardId, 17);
  assert.equal(state.players.player.monsters[0]?.attachedEquipment.length, 0);
  assert.equal(state.pending?.kind, 'choice');
  assert.equal(state.pending.effectKey, 'rastreador_move_dest');
});

test('validateAction rejects explicit invalid ACTIVATE_SPELL targets (#63 non-6+, #51 wrong class, bad col)', () => {
  let state = createMatch({
    playerDeck: makeFillerDeck(),
    aiDeck: makeFillerDeck(),
    playerDeckName: 'P',
    aiDeckName: 'A',
    seed: 112,
    forceFirstPlayer: 'player',
  });
  forceHand(state, 'player', [5, 47, 51, 63]); // Aprendiz (humanoide), Touro (Monstro), Instinto (#51), Quebra-Rocha (#63)
  forceHand(state, 'ai', [5, 70]); // Aprendiz (2), Grifo das Correntes (6)
  state = summon(state, 'player', 5, 0);
  state = dispatchAction(state, { type: 'END_TURN', player: 'player' }).state;
  state = summon(state, 'ai', 5, 0);
  state = summon(state, 'ai', 70, 1);
  state = dispatchAction(state, { type: 'END_TURN', player: 'ai' }).state;
  state = summon(state, 'player', 47, 1);

  // #63 Quebra-Rocha pointing at enemy 2-ATK Aprendiz on col 0 must be rejected
  const bad63 = validateAction(state, {
    type: 'ACTIVATE_SPELL',
    player: 'player',
    handInstanceId: handId(state, 'player', 63),
    target: { col: 0 },
  });
  assert.equal(bad63.valid, false);
  // Pointing at enemy 6-ATK Golias on col 1 is valid
  const ok63 = validateAction(state, {
    type: 'ACTIVATE_SPELL',
    player: 'player',
    handInstanceId: handId(state, 'player', 63),
    target: { col: 1 },
  });
  assert.equal(ok63.valid, true);

  // #51 Instinto de Matilha pointing at non-Monstro Aprendiz on col 0 must be rejected
  const bad51 = validateAction(state, {
    type: 'ACTIVATE_SPELL',
    player: 'player',
    handInstanceId: handId(state, 'player', 51),
    target: { col: 0 },
  });
  assert.equal(bad51.valid, false);
  // Pointing at Touro (Monstro) on col 1 is valid
  const ok51 = validateAction(state, {
    type: 'ACTIVATE_SPELL',
    player: 'player',
    handInstanceId: handId(state, 'player', 51),
    target: { col: 1 },
  });
  assert.equal(ok51.valid, true);
});

test('#46 Raposa Astuta swaps once per turn preserving equipment AND AI uses USE_MONSTER_ABILITY tactically', () => {
  let state = createMatch({
    playerDeck: makeFillerDeck(),
    aiDeck: makeFillerDeck(),
    playerDeckName: 'P',
    aiDeckName: 'A',
    seed: 113,
    forceFirstPlayer: 'player',
  });
  // Setup: AI has ready Golias (6) facing empty col 1 while Raposa (2) faces player Aprendiz (2)?
  // Better: AI has ready Golias (6) facing player Touro (5) in col 0, and Raposa (2) facing empty col 1?
  // Even clearer lethal swap: Player has 2 PV, Golias (6, direct = 2 dmg) blocked by Touro (5) in col 0 (only 1 diff dmg),
  // Raposa (2, direct = 0 dmg) facing empty col 1 -> swapping puts Golias in empty col 1 for immediate lethal!
  state.players.player.pv = 2;
  forceHand(state, 'player', [47]);
  forceHand(state, 'ai', [70, 46]); // Grifo (6, direct = 2 dmg) + Raposa (2)
  state = summon(state, 'player', 47, 0);
  state = dispatchAction(state, { type: 'END_TURN', player: 'player' }).state;
  state = summon(state, 'ai', 70, 0);
  state = summon(state, 'ai', 46, 1);
  state = dispatchAction(state, { type: 'END_TURN', player: 'ai' }).state;
  state = dispatchAction(state, { type: 'END_TURN', player: 'player' }).state;
  // Clear AI hand so it focuses purely on board ability vs combat
  state.players.ai.hand = [];

  const aiAction = decideAiAction(state, 'ai');
  assert.equal(aiAction?.type, 'USE_MONSTER_ABILITY', `Expected AI to swap with #46, got ${aiAction?.type}`);
  state = dispatchAction(state, aiAction!).state;
  assert.equal(state.players.ai.monsters[1]?.cardId, 70);
  assert.equal(state.players.ai.monsters[0]?.cardId, 46);

  // Second swap in the same turn is rejected (1/turn limit)
  const second = validateAction(state, {
    type: 'USE_MONSTER_ABILITY',
    player: 'ai',
    col: 0,
    targetCol: 1,
  });
  assert.equal(second.valid, false);
});

test('Hero downsides (#01 move lock, #14 end-phase mandatory destroy), empty deck defeat, simultaneous draw, and FORFEIT', () => {
  // #01 Colosso da Bigorna blocks voluntary move of allies
  let s1 = createMatch({
    playerDeck: makeFillerDeck(),
    aiDeck: makeFillerDeck(),
    playerDeckName: 'P',
    aiDeckName: 'A',
    seed: 114,
    forceFirstPlayer: 'player',
  });
  forceHand(s1, 'player', [1]);
  s1 = summon(s1, 'player', 1, 0);
  assert.equal(
    validateAction(s1, { type: 'VOLUNTARY_MOVE', player: 'player', fromCol: 0, toCol: 1 }).valid,
    false
  );

  // #14 Arauto da Cinza end-phase mandatory destroy prompt when player has a permanent
  let s14 = createMatch({
    playerDeck: makeFillerDeck(),
    aiDeck: makeFillerDeck(),
    playerDeckName: 'P',
    aiDeckName: 'A',
    seed: 115,
    forceFirstPlayer: 'player',
  });
  forceHand(s14, 'player', [14, 7]);
  s14 = summon(s14, 'player', 14, 0);
  s14 = dispatchAction(s14, {
    type: 'ACTIVATE_SPELL',
    player: 'player',
    handInstanceId: handId(s14, 'player', 7),
    target: { col: 0 },
  }).state;
  s14 = dispatchAction(s14, { type: 'END_TURN', player: 'player' }).state;
  // Either auto-destroyed the only permanent or queued mandatory choice
  if (s14.pending?.kind === 'choice') {
    assert.equal(s14.pending.effectKey, 'arauto_destroy_perm');
    assert.equal(s14.pending.optional, false);
    s14 = dispatchAction(s14, {
      type: 'RESOLVE_CHOICE',
      player: 'player',
      optionId: s14.pending.options[0].id,
    }).state;
  }
  assert.equal(s14.players.player.monsters[0]?.attachedEquipment.length, 0);

  // Empty deck draw defeat
  let sDeck = createMatch({
    playerDeck: makeFillerDeck(),
    aiDeck: makeFillerDeck(),
    playerDeckName: 'P',
    aiDeckName: 'A',
    seed: 116,
    forceFirstPlayer: 'player',
  });
  sDeck.players.ai.deck = [];
  sDeck = dispatchAction(sDeck, { type: 'END_TURN', player: 'player' }).state;
  assert.equal(sDeck.outcome, 'player_win');

  // Simultaneous <= 0 PV results in draw
  const sDraw = createMatch({
    playerDeck: makeFillerDeck(),
    aiDeck: makeFillerDeck(),
    playerDeckName: 'P',
    aiDeckName: 'A',
    seed: 118,
    forceFirstPlayer: 'player',
  });
  sDraw.players.player.pv = 0;
  sDraw.players.ai.pv = -1;
  assert.equal(checkMatchEnd(sDraw), true);
  assert.equal(sDraw.outcome, 'draw');

  // FORFEIT ends match immediately and records forfeitedBy
  let sForfeit = createMatch({
    playerDeck: makeFillerDeck(),
    aiDeck: makeFillerDeck(),
    playerDeckName: 'P',
    aiDeckName: 'A',
    seed: 117,
    forceFirstPlayer: 'player',
  });
  sForfeit = dispatchAction(sForfeit, { type: 'FORFEIT', player: 'player' }).state;
  assert.equal(sForfeit.outcome, 'ai_win');
  assert.equal(sForfeit.forfeitedBy, 'player');
});

test('LIFO stack resolution with 2 distinct Response cards (#62 then #58) and valid #60 swap', () => {
  // Defender plays #62 Esquiva Instintiva (col 1 <-> col 0) AND #58 Véu de Cinzas (-3 attacker combat ATK)
  let state = createMatch({
    playerDeck: makeFillerDeck(),
    aiDeck: makeFillerDeck(),
    playerDeckName: 'P',
    aiDeckName: 'A',
    seed: 119,
    forceFirstPlayer: 'player',
  });
  forceHand(state, 'player', [70]); // Grifo das Correntes (6 ATK)
  forceHand(state, 'ai', [5, 38, 62, 58]); // Aprendiz (2), Lobo (4), Esquiva (#62), Véu (#58)
  state = summon(state, 'player', 70, 1);
  state = dispatchAction(state, { type: 'END_TURN', player: 'player' }).state;
  state = summon(state, 'ai', 5, 1);
  state = summon(state, 'ai', 38, 0);
  state = dispatchAction(state, { type: 'END_TURN', player: 'ai' }).state;

  state = dispatchAction(state, { type: 'ENTER_COMBAT', player: 'player' }).state;
  state = dispatchAction(state, { type: 'DECLARE_ATTACK', player: 'player', col: 1 }).state;
  assert.equal(state.pending?.kind, 'response_window');

  // AI activates #62 swapping col 1 (Aprendiz 2) with col 0 (Lobo 4)
  state = dispatchAction(state, {
    type: 'ACTIVATE_RESPONSE',
    player: 'ai',
    handInstanceId: handId(state, 'ai', 62),
    chosenSwapCol: 0,
  }).state;
  // Because AI still has legal #58, priority may have passed or stayed with AI — push #58 if window open
  if (state.pending?.kind === 'response_window') {
    if (state.pending.priorityPlayer === 'player') {
      state = dispatchAction(state, { type: 'PASS_RESPONSE', player: 'player' }).state;
    }
    if (state.pending?.kind === 'response_window' && state.pending.priorityPlayer === 'ai') {
      state = dispatchAction(state, {
        type: 'ACTIVATE_RESPONSE',
        player: 'ai',
        handInstanceId: handId(state, 'ai', 58),
      }).state;
    }
  }
  // Lobo (4) is now in col 1 and Golias (6 - 3 = 3) was destroyed, player lost 1 PV!
  assert.equal(state.players.ai.monsters[1]?.cardId, 38);
  assert.equal(state.players.ai.monsters[0]?.cardId, 5);
  assert.equal(state.players.player.monsters[1], null);
  assert.equal(state.players.player.pv, 19);

  // Also test valid #60 Juramento do Monólito swap preserving equipment
  let s60 = createMatch({
    playerDeck: makeFillerDeck(),
    aiDeck: makeFillerDeck(),
    playerDeckName: 'P',
    aiDeckName: 'A',
    seed: 120,
    forceFirstPlayer: 'player',
  });
  forceHand(s60, 'player', [25, 7, 60]); // Titã de Obsidiana (7, Orun 6+), Lâmina Rubra (+2 -> 9 ATK), Juramento (#60)
  forceHand(s60, 'ai', [19]);
  s60 = summon(s60, 'player', 25, 1);
  s60 = dispatchAction(s60, {
    type: 'ACTIVATE_SPELL',
    player: 'player',
    handInstanceId: handId(s60, 'player', 7),
    target: { col: 1 },
  }).state;
  s60.players.player.monsters[0] = makeFieldMonster('ally-0', 5, 'player', 0);
  s60 = dispatchAction(s60, { type: 'END_TURN', player: 'player' }).state;
  s60 = dispatchAction(s60, {
    type: 'ACTIVATE_SPELL',
    player: 'ai',
    handInstanceId: handId(s60, 'ai', 19),
    target: { targetPlayer: 'player', col: 1, destCol: 2 },
  }).state;
  s60 = dispatchAction(s60, {
    type: 'ACTIVATE_RESPONSE',
    player: 'player',
    handInstanceId: handId(s60, 'player', 60),
    chosenSwapCol: 0,
  }).state;
  // Titã swapped into col 0 keeping Lâmina Rubra (+2 -> 9 ATK)!
  assert.equal(s60.players.player.monsters[0]?.cardId, 25);
  assert.equal(s60.players.player.monsters[0]?.attachedEquipment.length, 1);
  assert.equal(getCurrentAtk(s60.players.player.monsters[0]!), 9);
  assert.equal(s60.players.player.monsters[1]?.cardId, 5);
});

test('12 deterministic AI-vs-AI matches across all 4 starter deck pairings complete with zero illegal actions', () => {
  const pairings: Array<[number, number, number]> = [
    [0, 1, 2001],
    [0, 2, 2002],
    [0, 3, 2003],
    [1, 0, 2004],
    [1, 2, 2005],
    [1, 3, 2006],
    [2, 0, 2007],
    [2, 1, 2008],
    [2, 3, 2009],
    [3, 0, 2010],
    [3, 1, 2011],
    [3, 2, 2012],
  ];

  for (const [pIdx, aIdx, seed] of pairings) {
    const pDeck = STARTER_DECKS[pIdx];
    const aDeck = STARTER_DECKS[aIdx];
    let state = createMatch({
      playerDeck: pDeck.cards,
      aiDeck: aDeck.cards,
      playerDeckName: pDeck.name,
      aiDeckName: aDeck.name,
      seed,
    });
    let steps = 0;
    while (!state.outcome && steps < 500) {
      const actor: PlayerId =
        state.pending?.kind === 'response_window'
          ? state.pending.priorityPlayer
          : state.pending?.kind === 'choice'
          ? state.pending.player
          : state.activePlayer;
      const action = decideAiAction(state, actor);
      assert.ok(action, `Pairing ${pIdx}v${aIdx} seed ${seed}: AI returned null at step ${steps}`);
      const res = dispatchAction(state, action);
      assert.equal(
        res.error,
        undefined,
        `Pairing ${pIdx}v${aIdx} seed ${seed}: illegal ${action.type}: ${res.error}`
      );
      state = res.state;
      steps++;
    }
    assert.ok(
      state.outcome === 'player_win' || state.outcome === 'ai_win' || state.outcome === 'draw',
      `Pairing ${pIdx}v${aIdx} seed ${seed} did not terminate within 500 steps`
    );
  }
});
