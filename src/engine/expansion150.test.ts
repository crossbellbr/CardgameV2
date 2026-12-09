import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ARCHETYPE_INDEPENDENT_PARCELS,
  ARCHETYPE_POOLS,
  CARDS,
  getCard,
  getMonsterClass,
  PLAYABLE_ARCHETYPES,
} from '../data/cards';
import { CARD_ART_MANIFEST, PAINTED_CARD_IDS, PENDING_CARD_IDS } from '../data/assets';
import { CARD_ART_PROMPTS } from '../data/cardArtPrompts';
import { openPackTransaction, PACK_SPECS, validateDeck } from './economy';
import {
  canSpellBeActivated,
  createMatch,
  dispatchAction,
  getCombatAtk,
  getCurrentAtk,
  getLegalResponses,
  isProtectedFromEnemyMove,
  validateAction,
} from './engine';
import { getCounterCount, setCounterCount } from './counters';
import { decideAiAction } from './ai';
import {
  ALL_OPPONENT_STRATEGIES,
  generateOpponentDeck,
  OpponentStrategy,
} from './deckGenerator';
import {
  AttachedEquipment,
  ColumnIndex,
  FieldMonster,
  FieldSpell,
  GameAction,
  GameState,
  PlayerId,
} from './types';

function fillerDeck(cardId = 5): number[] {
  return Array.from({ length: 30 }, () => cardId);
}

function makeMatch(seed = 4001, first: PlayerId = 'player'): GameState {
  return createMatch({
    playerDeck: fillerDeck(5),
    aiDeck: fillerDeck(5),
    playerDeckName: 'Teste P',
    aiDeckName: 'Teste IA',
    seed,
    forceFirstPlayer: first,
  });
}

let seq = 0;
function forceHand(state: GameState, who: PlayerId, cardIds: number[]) {
  state.players[who].hand = cardIds.map((cardId) => ({
    instanceId: `fh-${who}-${cardId}-${++seq}`,
    cardId,
    ownerId: who,
    controllerId: who,
  }));
}

function forceDeck(state: GameState, who: PlayerId, cardIds: number[]) {
  state.players[who].deck = cardIds.map((cardId) => ({
    instanceId: `fd-${who}-${cardId}-${++seq}`,
    cardId,
    ownerId: who,
    controllerId: who,
  }));
}

function mkMonster(cardId: number, owner: PlayerId, column: ColumnIndex, isReady = true): FieldMonster {
  return {
    instanceId: `fm-${owner}-${cardId}-${++seq}`,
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

function mkSpell(cardId: number, owner: PlayerId, column: ColumnIndex, counters = 0): FieldSpell {
  const spell: FieldSpell = {
    instanceId: `fs-${owner}-${cardId}-${++seq}`,
    cardId,
    ownerId: owner,
    controllerId: owner,
    column,
  };
  if (counters > 0) {
    setCounterCount(spell, cardId === 22 ? 'ash' : 'growth', counters);
  }
  return spell;
}

function mkEquip(cardId: number, owner: PlayerId, attachedToInstanceId = ''): AttachedEquipment {
  return {
    instanceId: `eq-${owner}-${cardId}-${++seq}`,
    cardId,
    ownerId: owner,
    controllerId: owner,
    attachedToInstanceId,
    occupiesSpellZone: false,
  };
}

function handId(state: GameState, who: PlayerId, cardId: number): string {
  const inst = state.players[who].hand.find((c) => c.cardId === cardId);
  assert.ok(inst, `Card #${cardId} not found in ${who}'s hand`);
  return inst.instanceId;
}

function act(state: GameState, action: GameAction): GameState {
  const res = dispatchAction(state, action);
  assert.equal(res.error, undefined, `Unexpected error for ${action.type}: ${res.error}`);
  return res.state;
}

// ============================================================================
// 1. CATALOG INVARIANTS (150 CARDS, ARQUEIRO CLASS, ART MANIFEST, PROMPTS)
// ============================================================================

test('150-card catalog invariants: totals, rarities, 6x18 pools, Arqueiro class only on #127-#138, 75/75 art manifest', () => {
  assert.equal(CARDS.length, 150);
  const maxCopies = CARDS.reduce((sum, c) => sum + (c.isHero ? 1 : 2), 0);
  assert.equal(maxCopies, 294);

  const rarities: Record<string, number> = {};
  for (const c of CARDS) rarities[c.rarity] = (rarities[c.rarity] ?? 0) + 1;
  assert.deepEqual(rarities, {
    common: 30,
    uncommon: 44,
    rare: 45,
    epic: 25,
    legendary: 6,
  });

  // 6 playable archetypes × 18 = 108 + 42 independent = 150
  const poolUnion = new Set<number>();
  for (const arch of PLAYABLE_ARCHETYPES) {
    assert.equal(ARCHETYPE_POOLS[arch].length, 18, `Pool ${arch} expected 18`);
    for (const id of ARCHETYPE_POOLS[arch]) {
      assert.equal(getCard(id).archetype, arch);
      poolUnion.add(id);
    }
    assert.equal(ARCHETYPE_INDEPENDENT_PARCELS[arch].length, 7);
  }
  assert.equal(ARCHETYPE_POOLS.independent.length, 42);
  for (const id of ARCHETYPE_POOLS.independent) {
    assert.ok(id <= 126, `New card #${id} must not be placed in independent pool`);
    poolUnion.add(id);
  }
  assert.equal(poolUnion.size, 150);

  // Arqueiro class strictly on #127-#138 (12 monsters); zero cardClass on spells/responses
  const archers = CARDS.filter((c) => c.cardClass === 'Arqueiro');
  assert.deepEqual(
    archers.map((c) => c.id),
    [127, 128, 129, 130, 131, 132, 133, 134, 135, 136, 137, 138]
  );
  for (let id = 127; id <= 138; id++) {
    const c = getCard(id);
    assert.equal(c.category, 'monster');
    assert.equal(getMonsterClass(c), 'Arqueiro');
  }
  for (let id = 139; id <= 144; id++) {
    const c = getCard(id);
    assert.equal(c.category, 'spell');
    assert.equal(c.subType, 'instant_spell');
    assert.equal(c.rarity, 'uncommon');
    assert.equal(c.cardClass, undefined);
  }
  for (let id = 145; id <= 150; id++) {
    const c = getCard(id);
    assert.equal(c.category, 'response');
    assert.equal(c.rarity, 'rare');
    assert.equal(c.cardClass, undefined);
  }

  // Manifest: all 150 painted, 0 pending_illustration; all 24 new prompts present
  assert.equal(CARD_ART_MANIFEST.length, 150);
  assert.equal(PAINTED_CARD_IDS.length, 150);
  assert.equal(PENDING_CARD_IDS.length, 0);
  for (let id = 127; id <= 150; id++) {
    assert.ok(PAINTED_CARD_IDS.includes(id), `Card #${id} must be painted`);
    assert.ok(CARD_ART_PROMPTS[id]?.prompt.length > 50, `Missing art prompt for #${id}`);
  }
});

// ============================================================================
// 2. ALL 11 MANDATORY ORUN NERFS (#25-#34, #36) + #35/#59/#60 PRESERVED
// ============================================================================

test('Orun nerfs #25, #26, #27 baseAtk and #28/#31/#32/#36 restrictions', () => {
  assert.equal(getCard(25).baseAtk, 7);
  assert.equal(getCard(26).baseAtk, 5);
  assert.equal(getCard(27).baseAtk, 5);
  // Untouched Orun cards
  assert.equal(getCard(35).rarity, 'epic');
  assert.equal(getCard(59).category, 'response');
  assert.equal(getCard(60).category, 'response');

  // #28 Guardião do Monólito protects ONLY adjacent allied Orun with baseAtk <= 4
  const s28 = makeMatch(4002);
  s28.players.player.monsters[1] = mkMonster(28, 'player', 1); // Guardião
  s28.players.player.monsters[0] = mkMonster(29, 'player', 0); // Escavador (Orun, baseAtk 3 <= 4)
  s28.players.player.monsters[2] = mkMonster(26, 'player', 2); // Golias (Orun, baseAtk 5 > 4)
  assert.equal(isProtectedFromEnemyMove(s28, 'player', s28.players.player.monsters[0]!), true);
  assert.equal(isProtectedFromEnemyMove(s28, 'player', s28.players.player.monsters[2]!), false);
  // Non-Orun baseAtk <= 4 is NOT protected by #28
  s28.players.player.monsters[0] = mkMonster(5, 'player', 0);
  assert.equal(isProtectedFromEnemyMove(s28, 'player', s28.players.player.monsters[0]!), false);

  // #31 Demolidor de Colunas: combat bonus vs enemy current ATK 5+ is +1 (not +2)
  const s31 = makeMatch(4003);
  const demo = mkMonster(31, 'player', 0);
  const foe5 = mkMonster(47, 'ai', 0); // Touro (5)
  s31.players.player.monsters[0] = demo;
  s31.players.ai.monsters[0] = foe5;
  const base31 = getCard(31).baseAtk!;
  assert.equal(
    getCombatAtk(s31, 'player', demo, { isAttacker: true, defender: foe5, activeCombat: true }),
    base31 + 1
  );

  // #32 Arauto Sísmico: optional Reposicionar ONLY self with 1 adjacent allied Orun
  let s32 = makeMatch(4004);
  s32.players.player.monsters[0] = mkMonster(5, 'player', 0); // Ferrúneos (non-Orun)
  s32.players.player.monsters[2] = mkMonster(29, 'player', 2); // Orun adjacent
  s32.players.player.monsters[3] = mkMonster(26, 'player', 3); // Orun NOT adjacent to col 1
  forceHand(s32, 'player', [32]);
  s32 = act(s32, { type: 'NORMAL_SUMMON', player: 'player', handInstanceId: handId(s32, 'player', 32), col: 1 });
  assert.equal(s32.pending?.kind, 'choice');
  assert.equal(s32.pending.effectKey, 'arauto_sismico_swap');
  assert.equal(s32.pending.optional, true);
  assert.equal(s32.pending.options.length, 1);
  assert.equal(s32.pending.options[0].col, 1);
  assert.equal(s32.pending.options[0].secondaryCol, 2);

  // #36 Fratura Tectônica: target ONLY enemy monster with baseAtk <= 4 AND positive modifier
  const s36 = makeMatch(4005);
  const eBig = mkMonster(47, 'ai', 0); // baseAtk 5 > 4
  eBig.atkModifiers = [{ id: 'pm-1', sourceCardId: 7, sourceInstanceId: 'e7a', sourceOwnerId: 'ai', value: 2, scope: 'normal', duration: 'equipment', label: '+2' }];
  const eSmall = mkMonster(38, 'ai', 1); // baseAtk 4 <= 4
  eSmall.atkModifiers = [{ id: 'pm-2', sourceCardId: 7, sourceInstanceId: 'e7b', sourceOwnerId: 'ai', value: 2, scope: 'normal', duration: 'equipment', label: '+2' }];
  s36.players.ai.monsters[0] = eBig;
  s36.players.ai.monsters[1] = eSmall;
  forceHand(s36, 'player', [36]);
  const id36 = handId(s36, 'player', 36);
  assert.equal(validateAction(s36, { type: 'ACTIVATE_SPELL', player: 'player', handInstanceId: id36, target: { col: 0 } }).valid, false);
  assert.equal(validateAction(s36, { type: 'ACTIVATE_SPELL', player: 'player', handInstanceId: id36, target: { col: 1 } }).valid, true);
});

test('Orun nerf #29 Escavador de Rocha: draws ONLY with another Orun baseAtk >= 6 AND hand <= 3', () => {
  // With Orun baseAtk 5 (#26) -> NO draw
  let s1 = makeMatch(4006);
  s1.players.player.monsters[0] = mkMonster(26, 'player', 0);
  forceHand(s1, 'player', [29, 5]); // hand becomes 1 (<= 3) after summon
  s1 = act(s1, { type: 'NORMAL_SUMMON', player: 'player', handInstanceId: handId(s1, 'player', 29), col: 1 });
  assert.equal(s1.players.player.hand.length, 1);

  // With Orun baseAtk 7 (#25) but hand > 3 after summon (4 cards left) -> NO draw
  let s2 = makeMatch(4007);
  s2.players.player.monsters[0] = mkMonster(25, 'player', 0);
  forceHand(s2, 'player', [29, 5, 5, 5, 5]); // 4 left after summon
  s2 = act(s2, { type: 'NORMAL_SUMMON', player: 'player', handInstanceId: handId(s2, 'player', 29), col: 1 });
  assert.equal(s2.players.player.hand.length, 4);

  // With Orun baseAtk 7 (#25) and hand === 3 after summon -> DRAWS 1 (becomes 4)
  let s3 = makeMatch(4008);
  s3.players.player.monsters[0] = mkMonster(25, 'player', 0);
  forceHand(s3, 'player', [29, 5, 5, 5]); // 3 left after summon
  s3 = act(s3, { type: 'NORMAL_SUMMON', player: 'player', handInstanceId: handId(s3, 'player', 29), col: 1 });
  assert.equal(s3.players.player.hand.length, 4);
});

test('Orun nerf #30 Baluarte de Basalto: reduces enemy ATK penalties by 1 (-3->-2, -2->-1, -1->0) and does NOT block #12/#53', () => {
  // -2 -> -1 via #21 Fumaça Cegante on #25 Titã (7 -> 6)
  let s = makeMatch(4009, 'player');
  s.players.ai.monsters[0] = mkMonster(25, 'ai', 0); // 7 ATK
  s.players.ai.monsters[1] = mkMonster(30, 'ai', 1); // #30 is a Monster
  forceHand(s, 'player', [21]);
  s = act(s, { type: 'ACTIVATE_SPELL', player: 'player', handInstanceId: handId(s, 'player', 21), target: { col: 0 } });
  assert.equal(s.players.ai.monsters[0]!.atkModifiers[0]?.value, -1);
  assert.equal(getCurrentAtk(s.players.ai.monsters[0]!), 6);

  // -1 -> 0 (annulled!) via #49 Terreno Instável
  let s49 = makeMatch(4010, 'ai');
  s49.players.player.spells[0] = mkSpell(49, 'player', 0);
  s49.players.ai.monsters[1] = mkMonster(30, 'ai', 1);
  forceHand(s49, 'player', []);
  forceHand(s49, 'ai', [25]);
  s49 = act(s49, { type: 'NORMAL_SUMMON', player: 'ai', handInstanceId: handId(s49, 'ai', 25), col: 0 });
  assert.equal(s49.players.ai.monsters[0]!.atkModifiers.length, 0);
  assert.equal(getCurrentAtk(s49.players.ai.monsters[0]!), 7);

  // -3 -> -2 via #58 Véu de Cinzas in combat (#25 Titã 7 -> 5 vs Lobo 4 -> wins by 1)
  let s58 = makeMatch(4011, 'player');
  s58.players.player.monsters[0] = mkMonster(25, 'player', 0, true);
  s58.players.player.monsters[1] = mkMonster(30, 'player', 1, true);
  s58.players.ai.monsters[0] = mkMonster(38, 'ai', 0, true); // Lobo 4
  forceHand(s58, 'player', []);
  forceHand(s58, 'ai', [58]);
  s58 = act(s58, { type: 'ENTER_COMBAT', player: 'player' });
  s58 = act(s58, { type: 'DECLARE_ATTACK', player: 'player', col: 0 });
  assert.equal(s58.pending?.kind, 'response_window');
  s58 = act(s58, { type: 'ACTIVATE_RESPONSE', player: 'ai', handInstanceId: handId(s58, 'ai', 58) });
  // 7 - 2 = 5 vs 4 -> Lobo destroyed, AI loses 1 PV (20 -> 19), Titã survives!
  assert.equal(s58.players.player.monsters[0]?.cardId, 25);
  assert.equal(s58.players.ai.monsters[0], null);
  assert.equal(s58.players.ai.pv, 19);

  // Does NOT block #53 Dissipar Encanto removing positive mod
  let s53 = makeMatch(4012, 'player');
  const tita = mkMonster(25, 'ai', 0);
  tita.atkModifiers = [{ id: 'pm-3', sourceCardId: 51, sourceInstanceId: 'm51', sourceOwnerId: 'ai', value: 2, scope: 'normal', duration: 'end_of_turn', label: '+2' }];
  s53.players.ai.monsters[0] = tita;
  s53.players.ai.monsters[1] = mkMonster(30, 'ai', 1);
  forceHand(s53, 'player', [53]);
  s53 = act(s53, {
    type: 'ACTIVATE_SPELL',
    player: 'player',
    handInstanceId: handId(s53, 'player', 53),
    target: { targetPlayer: 'ai', col: 0 },
  });
  assert.equal(s53.players.ai.monsters[0]!.atkModifiers.length, 0);

  // Does NOT block #12 Falha de Têmpera suspending continuous positive mod
  let s12 = makeMatch(40120, 'player');
  const tita12 = mkMonster(25, 'ai', 0);
  const eq7 = mkEquip(7, 'ai', tita12.instanceId);
  tita12.attachedEquipment.push(eq7);
  tita12.atkModifiers = [{ id: 'pm-4', sourceCardId: 7, sourceInstanceId: eq7.instanceId, sourceOwnerId: 'ai', value: 2, scope: 'normal', duration: 'equipment', label: '+2' }];
  s12.players.ai.monsters[0] = tita12;
  s12.players.ai.monsters[1] = mkMonster(30, 'ai', 1);
  forceHand(s12, 'player', [12]);
  s12 = act(s12, {
    type: 'ACTIVATE_SPELL',
    player: 'player',
    handInstanceId: handId(s12, 'player', 12),
    target: { col: 0 },
  });
  assert.equal(getCurrentAtk(s12.players.ai.monsters[0]!), 7);
});

test('Orun nerf #34 Muralha de Pedra: prevents destruction & death triggers, STILL deals normal PV diff loss (#08/#45 apply, NOT #83/#107)', () => {
  // Case A: #45 Tartaruga (3) + #34 Muralha + #08 Placa vs #70 Grifo (6) -> survives, diff 3 - 1 (#45) - 1 (#08) = 1 PV lost, #22 Pira stays 0!
  let sA = makeMatch(4013, 'ai');
  const t = mkMonster(45, 'player', 0, true);
  t.attachedEquipment.push(mkEquip(34, 'player'), mkEquip(8, 'player'));
  sA.players.player.monsters[0] = t;
  sA.players.ai.monsters[0] = mkMonster(70, 'ai', 0, true); // 6 ATK
  sA.players.ai.spells[0] = mkSpell(22, 'ai', 0, 0);
  forceHand(sA, 'player', []);
  forceHand(sA, 'ai', []);
  sA = act(sA, { type: 'ENTER_COMBAT', player: 'ai' });
  sA = act(sA, { type: 'DECLARE_ATTACK', player: 'ai', col: 0 });
  assert.equal(sA.players.player.monsters[0]?.cardId, 45, 'Bearer survives via #34');
  assert.equal(sA.players.player.pv, 19, 'Still takes 3 - 1 - 1 = 1 PV loss');
  assert.equal(getCounterCount(sA.players.ai.spells[0]!, 'ash'), 0, 'No destruction trigger on #22 Pira');

  // Case B: #83 (reduces PV loss ONLY when destroyed) + #34 vs #130 (deals -1 PV ONLY on combat kill)
  let sB = makeMatch(4014, 'ai');
  const c83 = mkMonster(83, 'player', 0, true);
  const atk83 = getCard(83).baseAtk!;
  c83.attachedEquipment.push(mkEquip(34, 'player'));
  sB.players.player.monsters[0] = c83;
  sB.players.ai.monsters[0] = mkMonster(130, 'ai', 0, true); // 4 ATK
  forceHand(sB, 'player', []);
  forceHand(sB, 'ai', []);
  sB = act(sB, { type: 'ENTER_COMBAT', player: 'ai' });
  sB = act(sB, { type: 'DECLARE_ATTACK', player: 'ai', col: 0 });
  assert.equal(sB.players.player.monsters[0]?.cardId, 83);
  const expectedDiff = Math.max(0, 4 - atk83);
  assert.equal(sB.players.player.pv, 20 - expectedDiff, 'No #83 destroy reduction and no #130 kill ping when #34 prevents destruction');

  // Case C: Tie with #34 -> 0 diff PV loss, bearer survives, enemy destroyed, AND #130 triggers its -1 PV!
  let sC = makeMatch(4015, 'player');
  const s130 = mkMonster(130, 'player', 0, true); // 4 ATK
  s130.attachedEquipment.push(mkEquip(34, 'player'));
  sC.players.player.monsters[0] = s130;
  sC.players.ai.monsters[0] = mkMonster(38, 'ai', 0, true); // Lobo 4 ATK
  forceHand(sC, 'player', []);
  forceHand(sC, 'ai', []);
  sC = act(sC, { type: 'ENTER_COMBAT', player: 'player' });
  sC = act(sC, { type: 'DECLARE_ATTACK', player: 'player', col: 0 });
  assert.equal(sC.players.player.monsters[0]?.cardId, 130);
  assert.equal(sC.players.ai.monsters[0], null);
  assert.equal(sC.players.player.pv, 20, 'Tie deals 0 PV diff loss');
  assert.equal(sC.players.ai.pv, 19, '#130 pings -1 PV on killing enemy and surviving tie via #34');
});

// ============================================================================
// 3. ALL 12 NEW ARQUEIROS (#127-#138) + #133 -> #134 TRANSFORMATION
// ============================================================================

test('Arqueiros #127-#138 core abilities and #133 -> #134 transformation pair', () => {
  // #127 Batedor da Forja: draws 1 on entry with Ferrúneos permanent
  let s127 = makeMatch(4020);
  s127.players.player.spells[0] = mkSpell(9, 'player', 0);
  forceHand(s127, 'player', [127]);
  s127 = act(s127, { type: 'NORMAL_SUMMON', player: 'player', handInstanceId: handId(s127, 'player', 127), col: 1 });
  assert.equal(s127.players.player.hand.length, 1);

  // #128 Vigia da Muralha Rubra: +1 ATK defending while equipped
  const s128 = makeMatch(4021);
  const m128 = mkMonster(128, 'player', 0);
  s128.players.player.monsters[0] = m128;
  assert.equal(getCombatAtk(s128, 'player', m128, { isAttacker: false, activeCombat: true }), 4);
  m128.attachedEquipment.push(mkEquip(8, 'player'));
  assert.equal(getCombatAtk(s128, 'player', m128, { isAttacker: false, activeCombat: true }), 5);
  assert.equal(getCombatAtk(s128, 'player', m128, { isAttacker: true, activeCombat: true }), 4);

  // #129 Arqueiro das Brasas Mortas: +1 persistent until end_of_turn if opp hand <= 3 at start of Action Phase
  let s129 = makeMatch(4022, 'ai');
  s129.players.player.monsters[0] = mkMonster(129, 'player', 0, true);
  forceHand(s129, 'ai', [5, 5, 5]); // 3 cards
  s129 = act(s129, { type: 'END_TURN', player: 'ai' });
  assert.equal(getCurrentAtk(s129.players.player.monsters[0]!), 4);

  // #131 Batedor dos Despertos: scry 1 with another Orun baseAtk 5+
  let s131 = makeMatch(4023);
  s131.players.player.monsters[0] = mkMonster(26, 'player', 0); // nerfed baseAtk 5 STILL qualifies for 5+!
  forceDeck(s131, 'player', [5, 5, 5, 47]);
  forceHand(s131, 'player', [131]);
  s131 = act(s131, { type: 'NORMAL_SUMMON', player: 'player', handInstanceId: handId(s131, 'player', 131), col: 1 });
  assert.equal(s131.pending?.kind, 'choice');
  assert.equal(s131.pending.effectKey, 'scry_top_one');

  // #132 Arqueiro das Fendas: +1 ATK defending adjacent to Orun 5+
  const s132 = makeMatch(4024);
  const m132 = mkMonster(132, 'player', 1);
  s132.players.player.monsters[1] = m132;
  assert.equal(getCombatAtk(s132, 'player', m132, { isAttacker: false, activeCombat: true }), 3);
  s132.players.player.monsters[2] = mkMonster(26, 'player', 2);
  assert.equal(getCombatAtk(s132, 'player', m132, { isAttacker: false, activeCombat: true }), 4);

  // #133 -> #134: immune to enemy Move w/ adj Miríades, transforms into #134 at start of Action Phase, applies -1 combat ATK to adj enemy
  assert.equal(getCard(133).transformTargetCardId, 134);
  let s133 = makeMatch(4025, 'ai');
  const m133 = mkMonster(133, 'player', 1, false);
  m133.sawOpponentTurnStart = true; // already saw start of AI turn so finishing AI turn makes it Ready
  s133.players.player.monsters[1] = m133;
  s133.players.player.monsters[0] = mkMonster(64, 'player', 0, true); // Miríades adjacent
  s133.players.ai.monsters[2] = mkMonster(47, 'ai', 2, true); // Enemy adjacent to col 1
  assert.equal(isProtectedFromEnemyMove(s133, 'player', s133.players.player.monsters[1]!), true);
  forceHand(s133, 'player', [134]);
  forceHand(s133, 'ai', []);
  s133 = act(s133, { type: 'END_TURN', player: 'ai' });
  assert.equal(s133.pending?.kind, 'choice');
  assert.equal(s133.pending.effectKey, 'transform_choice');
  s133 = act(s133, { type: 'RESOLVE_CHOICE', player: 'player', optionId: s133.pending.options[0].id });
  assert.equal(s133.players.player.monsters[1]?.cardId, 134);
  if (s133.pending?.kind === 'choice' && s133.pending.effectKey === 'arqueiro_desperta_debuff') {
    s133 = act(s133, { type: 'RESOLVE_CHOICE', player: 'player', optionId: s133.pending.options[0].id });
  }
  assert.equal((s133.players.ai.monsters[2]!.atkModifiers ?? []).some((cm: any) => cm.value === -1), true);

  // #135 Batedor da Caravana: optional swap with adjacent Companhia
  let s135 = makeMatch(4026);
  s135.players.player.monsters[0] = mkMonster(79, 'player', 0); // Companhia
  forceHand(s135, 'player', [135]);
  s135 = act(s135, { type: 'NORMAL_SUMMON', player: 'player', handInstanceId: handId(s135, 'player', 135), col: 1 });
  assert.equal(s135.pending?.kind, 'choice');
  assert.equal(s135.pending.effectKey, 'batedor_caravana_swap');
  s135 = act(s135, { type: 'RESOLVE_CHOICE', player: 'player', optionId: s135.pending.options[0].id });
  assert.equal(s135.players.player.monsters[0]?.cardId, 135);
  assert.equal(s135.players.player.monsters[1]?.cardId, 79);

  // #136 Guarda da Estrada Velha: +1 next combat ATK to adj Companhia on sacrifice/destroy, NOT Move
  let s136 = makeMatch(4027);
  s136.players.player.monsters[0] = mkMonster(79, 'player', 0, true);
  s136.players.player.monsters[1] = mkMonster(136, 'player', 1, true);
  const s136Move = act(structuredClone(s136), { type: 'VOLUNTARY_MOVE', player: 'player', fromCol: 1, toCol: 2 });
  assert.equal((s136Move.players.player.monsters[0]!.atkModifiers ?? []).length, 0);
  s136 = act(s136, { type: 'VOLUNTARY_SACRIFICE', player: 'player', col: 1 });
  assert.equal((s136.players.player.monsters[0]!.atkModifiers ?? []).some((cm: any) => cm.value === 1), true);

  // #137 Arqueiro do Primeiro Broto: +1 Crescimento on allied Tree
  let s137 = makeMatch(4028);
  s137.players.player.spells[0] = mkSpell(102, 'player', 0, 1);
  forceHand(s137, 'player', [137]);
  s137 = act(s137, { type: 'NORMAL_SUMMON', player: 'player', handInstanceId: handId(s137, 'player', 137), col: 1 });
  assert.equal(getCounterCount(s137.players.player.spells[0]!, 'growth'), 2);

  // #138 Guardião do Dossel: +1 ATK defending near Tree 2+; #102 Muda adjacent aura now triggers at 3 counters
  const s138 = makeMatch(4029);
  const m138 = mkMonster(138, 'player', 1);
  s138.players.player.monsters[1] = m138;
  s138.players.player.spells[0] = mkSpell(102, 'player', 0, 1);
  assert.equal(getCombatAtk(s138, 'player', m138, { isAttacker: false, activeCombat: true }), 4);
  setCounterCount(s138.players.player.spells[0]!, 'growth', 2);
  assert.equal(getCombatAtk(s138, 'player', m138, { isAttacker: true, activeCombat: true }), 4); // #102 adjacent requires 3
  assert.equal(getCombatAtk(s138, 'player', m138, { isAttacker: false, activeCombat: true }), 5); // 4 + 1 (#138 defending near Tree 2+)
  setCounterCount(s138.players.player.spells[0]!, 'growth', 3);
  assert.equal(getCombatAtk(s138, 'player', m138, { isAttacker: true, activeCombat: true }), 5); // 4 + 1 (#102 stage 3 adjacent)
  assert.equal(getCombatAtk(s138, 'player', m138, { isAttacker: false, activeCombat: true }), 6); // 4 + 1 (#102) + 1 (#138 defending)
});

// ============================================================================
// 4. ALL 6 ARQUEIRO INSTANT SPELLS (#139-#144) WITHOUT GENERIC RECYCLING
// ============================================================================

test('Instant Spells #139-#144 require matching-archetype Arqueiro, stay blocked without one, and resolve cleanly', () => {
  // #139 Recuperação da Bigorna
  let s139 = makeMatch(4030);
  forceHand(s139, 'player', [139]);
  s139.players.player.discard.push({ instanceId: 'd7', cardId: 7, ownerId: 'player', controllerId: 'player' });
  assert.equal(canSpellBeActivated(s139, 'player', 139).valid, false);
  // Wrong archetype Arqueiro (#129 Vigília) still blocked!
  s139.players.player.monsters[0] = mkMonster(129, 'player', 0);
  assert.equal(canSpellBeActivated(s139, 'player', 139).valid, false);
  // Ferrúneos Arqueiro (#127) unlocks!
  s139.players.player.monsters[0] = mkMonster(127, 'player', 0);
  s139 = act(s139, { type: 'ACTIVATE_SPELL', player: 'player', handInstanceId: handId(s139, 'player', 139) });
  if (s139.pending?.kind === 'choice') {
    s139 = act(s139, { type: 'RESOLVE_CHOICE', player: 'player', optionId: s139.pending.options[0].id });
  }
  assert.ok(s139.players.player.hand.some((c) => c.cardId === 7));

  // #140 Fôlego da Última Brasa: +2 PV (+3 PV with Pira 2+, cap 20)
  let s140 = makeMatch(4031);
  s140.players.player.pv = 14;
  forceHand(s140, 'player', [140]);
  assert.equal(canSpellBeActivated(s140, 'player', 140).valid, false);
  s140.players.player.monsters[0] = mkMonster(129, 'player', 0);
  s140.players.player.spells[0] = mkSpell(22, 'player', 0, 2);
  s140 = act(s140, { type: 'ACTIVATE_SPELL', player: 'player', handInstanceId: handId(s140, 'player', 140) });
  assert.equal(s140.players.player.pv, 17);

  // #141 Ressonância das Fendas: look top 2 (1 top, 1 bottom)
  let s141 = makeMatch(4032);
  forceHand(s141, 'player', [141]);
  assert.equal(canSpellBeActivated(s141, 'player', 141).valid, false);
  s141.players.player.monsters[0] = mkMonster(131, 'player', 0);
  s141 = act(s141, { type: 'ACTIVATE_SPELL', player: 'player', handInstanceId: handId(s141, 'player', 141) });
  assert.equal(s141.pending?.kind, 'choice');

  // #142 Instinto de Adaptação: +2 combat ATK on allied Miríades baseAtk <= 3
  let s142 = makeMatch(4033);
  forceHand(s142, 'player', [142]);
  s142.players.player.monsters[0] = mkMonster(134, 'player', 0); // Arqueiro Miríades baseAtk 4 (not target itself!)
  assert.equal(canSpellBeActivated(s142, 'player', 142).valid, false);
  s142.players.player.monsters[1] = mkMonster(133, 'player', 1); // baseAtk 2 <= 3
  s142 = act(s142, { type: 'ACTIVATE_SPELL', player: 'player', handInstanceId: handId(s142, 'player', 142), target: { col: 1 } });
  assert.equal((s142.players.player.monsters[1]!.atkModifiers ?? []).some((cm: any) => cm.value === 2), true);

  // #143 Chamado da Caravana: Vasculhe 3 for Companhia monster
  let s143 = makeMatch(4034);
  forceHand(s143, 'player', [143]);
  forceDeck(s143, 'player', [79, 5, 5, 5, 5, 5]);
  assert.equal(canSpellBeActivated(s143, 'player', 143).valid, false);
  s143.players.player.monsters[0] = mkMonster(135, 'player', 0);
  s143 = act(s143, { type: 'ACTIVATE_SPELL', player: 'player', handInstanceId: handId(s143, 'player', 143) });
  if (s143.pending?.kind === 'choice') {
    s143 = act(s143, { type: 'RESOLVE_CHOICE', player: 'player', optionId: s143.pending.options[0].id });
  }
  assert.ok(s143.players.player.discard.some((c) => c.cardId === 143));

  // #144 Pulso do Dossel: -1 Crescimento from Tree 2+ -> +2 combat ATK on Seiva same/adj col
  let s144 = makeMatch(4035);
  forceHand(s144, 'player', [144]);
  s144.players.player.monsters[0] = mkMonster(137, 'player', 0);
  s144.players.player.spells[1] = mkSpell(103, 'player', 1, 2);
  s144 = act(s144, {
    type: 'ACTIVATE_SPELL',
    player: 'player',
    handInstanceId: handId(s144, 'player', 144),
    target: { col: 1, secondCol: 0 },
  });
  assert.equal(getCounterCount(s144.players.player.spells[1]!, 'growth'), 1);
  assert.equal((s144.players.player.monsters[0]!.atkModifiers ?? []).some((cm: any) => cm.value === 2), true);
});

// ============================================================================
// 5. ALL 6 NEW RESPONSE CARDS (#145-#150) + COMBAT DEBUFF INTERCEPTION
// ============================================================================

test('Response cards #145-#150 including #145 vs combat debuff (#134) and single-target cancel in #33 batch', () => {
  // #145 Trava de Rebites blocks #134 combat debuff on Ferrúneos equipped with #07 Lâmina Rubra
  let s145 = makeMatch(4040, 'ai');
  const allyFerr = mkMonster(2, 'player', 2, true); // Ferrúneos
  const eq7 = mkEquip(7, 'player', allyFerr.instanceId);
  allyFerr.attachedEquipment.push(eq7);
  allyFerr.atkModifiers = [{ id: 'pm-5', sourceCardId: 7, sourceInstanceId: eq7.instanceId, sourceOwnerId: 'player', value: 2, scope: 'normal', duration: 'equipment', label: '+2' }];
  s145.players.player.monsters[2] = allyFerr;
  s145.players.ai.monsters[1] = mkMonster(133, 'ai', 1, true);
  s145.players.ai.monsters[0] = mkMonster(64, 'ai', 0, true);
  forceHand(s145, 'ai', [75, 134]);
  forceHand(s145, 'player', [145]);
  // AI triggers #75 Chamado da Forma on #133 -> transforms into #134 -> debuffs col 2 allyFerr (-1 combat)
  s145 = act(s145, { type: 'ACTIVATE_SPELL', player: 'ai', handInstanceId: handId(s145, 'ai', 75), target: { col: 1 } });
  if (s145.pending?.kind === 'choice') {
    s145 = act(s145, { type: 'RESOLVE_CHOICE', player: 'ai', optionId: s145.pending.options[0].id });
  }
  assert.equal(s145.pending?.kind, 'response_window');
  assert.ok(getLegalResponses(s145, 'player', s145.pending.event, []).some((r) => r.card.id === 145));
  s145 = act(s145, { type: 'ACTIVATE_RESPONSE', player: 'player', handInstanceId: handId(s145, 'player', 145) });
  assert.equal(s145.players.player.monsters[2]!.atkModifiers.filter((m) => m.value < 0).length, 0);

  // #149 Casca Ancestral cancels ONLY the allied Seiva target in #33 column batch; caster's own monster still gets -1
  let s149 = makeMatch(4041, 'ai');
  s149.players.player.monsters[0] = mkMonster(137, 'player', 0); // Seiva ATK 2
  s149.players.player.spells[1] = mkSpell(102, 'player', 1, 2);
  s149.players.ai.monsters[0] = mkMonster(5, 'ai', 0); // AI own ATK 2 in same col 0
  forceHand(s149, 'ai', [33]);
  forceHand(s149, 'player', [149]);
  s149 = act(s149, { type: 'ACTIVATE_SPELL', player: 'ai', handInstanceId: handId(s149, 'ai', 33), target: { col: 0 } });
  assert.equal(s149.pending?.kind, 'response_window');
  s149 = act(s149, { type: 'ACTIVATE_RESPONSE', player: 'player', handInstanceId: handId(s149, 'player', 149) });
  assert.equal(getCurrentAtk(s149.players.player.monsters[0]!), 2, '#149 cancelled penalty on Seiva');
  assert.equal(getCurrentAtk(s149.players.ai.monsters[0]!), 1, 'Other monster in col 0 still got -1');

  // #146 Cinza que Amortece: removes 1 counter from Pira in same col for +2 combat ATK defending
  // (With #22 threshold lowered to 2 counters, an active Pira sits at 0-1 counters before detonating.)
  let s146 = makeMatch(4042, 'ai');
  s146.players.player.monsters[0] = mkMonster(129, 'player', 0, true); // Vigília 3 ATK
  s146.players.player.spells[0] = mkSpell(22, 'player', 0, 1);
  s146.players.ai.monsters[0] = mkMonster(38, 'ai', 0, true); // Lobo 4 ATK
  forceHand(s146, 'player', [146]);
  forceHand(s146, 'ai', []);
  s146 = act(s146, { type: 'ENTER_COMBAT', player: 'ai' });
  s146 = act(s146, { type: 'DECLARE_ATTACK', player: 'ai', col: 0 });
  s146 = act(s146, { type: 'ACTIVATE_RESPONSE', player: 'player', handInstanceId: handId(s146, 'player', 146) });
  assert.equal(s146.players.player.monsters[0]?.cardId, 129); // 3+2=5 beats 4
  assert.equal(getCounterCount(s146.players.player.spells[0]!, 'ash'), 1, '1 - 1 cost + 1 from destroying Lobo in combat = 1');

  // #147 Reflexo da Forma Plena: +2 def ATK on transformed Miríades only
  let s147 = makeMatch(4043, 'ai');
  const m134 = mkMonster(134, 'player', 0, true);
  m134.enteredByTransform = true;
  s147.players.player.monsters[0] = m134; // 4 ATK
  s147.players.ai.monsters[0] = mkMonster(47, 'ai', 0, true); // 5 ATK
  forceHand(s147, 'player', [147]);
  forceHand(s147, 'ai', []);
  s147 = act(s147, { type: 'ENTER_COMBAT', player: 'ai' });
  s147 = act(s147, { type: 'DECLARE_ATTACK', player: 'ai', col: 0 });
  s147 = act(s147, { type: 'ACTIVATE_RESPONSE', player: 'player', handInstanceId: handId(s147, 'player', 147) });
  assert.equal(s147.players.player.monsters[0]?.cardId, 134); // 4+2=6 beats 5

  // #148 Guarda da Retaguarda: +2 def ATK on isolated Companhia
  let s148 = makeMatch(4044, 'ai');
  s148.players.player.monsters[0] = mkMonster(135, 'player', 0, true); // Companhia 3 ATK, isolated
  s148.players.ai.monsters[0] = mkMonster(38, 'ai', 0, true); // 4 ATK
  forceHand(s148, 'player', [148]);
  forceHand(s148, 'ai', []);
  s148 = act(s148, { type: 'ENTER_COMBAT', player: 'ai' });
  s148 = act(s148, { type: 'DECLARE_ATTACK', player: 'ai', col: 0 });
  s148 = act(s148, { type: 'ACTIVATE_RESPONSE', player: 'player', handInstanceId: handId(s148, 'player', 148) });
  assert.equal(s148.players.player.monsters[0]?.cardId, 135); // 3+2=5 beats 4

  // #150 Guarda de Basalto: +1 def ATK on Orun baseAtk <= 4
  let s150 = makeMatch(4045, 'ai');
  s150.players.player.monsters[0] = mkMonster(131, 'player', 0, true); // Orun 3 ATK
  s150.players.ai.monsters[0] = mkMonster(38, 'ai', 0, true); // 4 ATK
  forceHand(s150, 'player', [150]);
  forceHand(s150, 'ai', []);
  s150 = act(s150, { type: 'ENTER_COMBAT', player: 'ai' });
  s150 = act(s150, { type: 'DECLARE_ATTACK', player: 'ai', col: 0 });
  s150 = act(s150, { type: 'ACTIVATE_RESPONSE', player: 'player', handInstanceId: handId(s150, 'player', 150) });
  // 3+1=4 ties 4 -> both destroyed, 0 PV diff
  assert.equal(s150.players.player.monsters[0], null);
  assert.equal(s150.players.ai.monsters[0], null);
  assert.equal(s150.players.player.pv, 20);
});

// ============================================================================
// 6. ORUN PACK STANDARD ODDS + ALL 18 DECK STRATEGIES + AI-VS-AI SMOKE TEST
// ============================================================================

test('Orun pack restored to standard 55/25/14/5/1% odds and pulls #131 Common cleanly', () => {
  const orunSpec = PACK_SPECS.find((p) => p.type === 'orun')!;
  assert.equal(orunSpec.poolNote, undefined);
  assert.equal(orunSpec.oddsRows.find((r) => r.rarity === 'common')?.primaryPercent, '55%');
  assert.equal(orunSpec.oddsRows.find((r) => r.rarity === 'uncommon')?.primaryPercent, '25%');
  assert.equal(orunSpec.oddsRows.find((r) => r.rarity === 'rare')?.primaryPercent, '14%');
  assert.equal(orunSpec.oddsRows.find((r) => r.rarity === 'epic')?.primaryPercent, '5%');
  assert.equal(orunSpec.oddsRows.find((r) => r.rarity === 'legendary')?.primaryPercent, '1%');

  // rng() -> 0 always rolls Common in primary slots -> must yield #131 Batedor dos Despertos!
  const res = openPackTransaction('orun', 1000, {}, () => 0, 'orun-common-check');
  assert.equal(res.cards[0].cardId, 131);
  assert.equal(res.cards[1].cardId, 131);
  assert.equal(res.cards[2].cardId, 131);
});

test('All 18 AI deck generator strategies remain strictly legal and include new cards #127-#150', () => {
  assert.equal(ALL_OPPONENT_STRATEGIES.length, 18);
  const seenNew = new Set<number>();
  for (let i = 0; i < ALL_OPPONENT_STRATEGIES.length; i++) {
    const strat = ALL_OPPONENT_STRATEGIES[i];
    for (let s = 0; s < 3; s++) {
      const gen = generateOpponentDeck({ strategy: strat, difficulty: 3, seed: 9000 + i * 31 + s });
      const check = validateDeck(gen.deck.cards);
      assert.equal(check.valid, true, `Strategy ${strat} seed ${s} invalid: ${check.errors.join('; ')}`);
      for (const id of gen.deck.cards) {
        if (id >= 127 && id <= 150) seenNew.add(id);
      }
    }
  }
  assert.ok(seenNew.size >= 18, `Expected broad inclusion of #127-#150 across strategies, got ${seenNew.size}`);
});

test('AI-vs-AI duel smoke tests with decks containing #127-#150 finish cleanly without stuck states', () => {
  const pairs: Array<[OpponentStrategy, OpponentStrategy, number]> = [
    ['pure_ferruneos', 'pure_vigilia', 5101],
    ['pure_orun', 'pure_miriades', 5102],
    ['pure_companhia', 'pure_seiva', 5103],
  ];
  for (const [stratA, stratB, seed] of pairs) {
    const genA = generateOpponentDeck({ strategy: stratA, difficulty: 4, seed });
    const genB = generateOpponentDeck({ strategy: stratB, difficulty: 4, seed: seed + 1 });
    let state = createMatch({
      playerDeck: genA.deck.cards,
      aiDeck: genB.deck.cards,
      playerDeckName: stratA,
      aiDeckName: stratB,
      seed: seed + 2,
      forceFirstPlayer: 'player',
    });
    let steps = 0;
    while (!state.outcome && steps < 600) {
      const actor: PlayerId =
        state.pending?.kind === 'response_window'
          ? state.pending.priorityPlayer
          : state.pending?.kind === 'choice'
          ? state.pending.player
          : state.activePlayer;
      const action = decideAiAction(state, actor);
      assert.ok(action, `AI returned null at step ${steps} in ${stratA} vs ${stratB}`);
      const res = dispatchAction(state, action);
      assert.equal(res.error, undefined, `Illegal AI action ${action.type} in ${stratA} vs ${stratB}: ${res.error}`);
      state = res.state;
      steps++;
    }
    assert.ok(state.outcome !== null, `Match ${stratA} vs ${stratB} did not finish within 600 steps`);
  }
});
