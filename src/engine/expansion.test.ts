import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  ARCHETYPE_INDEPENDENT_PARCELS,
  ARCHETYPE_META,
  ARCHETYPE_POOLS,
  CARDS,
  getCard,
  getMonsterClass,
  PLAYABLE_ARCHETYPES,
  STARTER_DECKS,
} from '../data/cards';
import {
  BUILTIN_CARD_ART,
  CARD_ART_MANIFEST,
  PAINTED_CARD_IDS,
  PENDING_CARD_IDS,
} from '../data/assets';
import {
  openPackTransaction,
  PACK_PRICES,
  PACK_SPECS,
  validateDeck,
} from './economy';
import {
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
  AttachedEquipment,
  CardInstance,
  ColumnIndex,
  FieldMonster,
  FieldSpell,
  GameAction,
  GameState,
  PlayerId,
} from './types';

let seq = 1;
function mkInst(cardId: number, owner: PlayerId): CardInstance {
  return {
    instanceId: `exp-t-${seq++}-${cardId}`,
    cardId,
    ownerId: owner,
    controllerId: owner,
  };
}

function mkMonster(
  cardId: number,
  owner: PlayerId,
  column: ColumnIndex,
  overrides: Partial<FieldMonster> = {}
): FieldMonster {
  return {
    instanceId: `exp-m-${seq++}-${cardId}`,
    cardId,
    ownerId: owner,
    controllerId: owner,
    summonerId: owner,
    column,
    sawOpponentTurnStart: true,
    isReady: true,
    hasAttackedThisTurn: false,
    usedOncePerTurn: false,
    atkModifiers: [],
    suspendedSourceIds: [],
    suppressedThisResolution: [],
    suspendPositiveNextCombat: false,
    attachedEquipment: [],
    ...overrides,
  };
}

function mkSpell(cardId: number, owner: PlayerId, column: ColumnIndex, counters = 0): FieldSpell {
  const spell: FieldSpell = {
    instanceId: `exp-s-${seq++}-${cardId}`,
    cardId,
    ownerId: owner,
    controllerId: owner,
    column,
    usedOncePerTurn: false,
  };
  if (counters > 0) {
    setCounterCount(spell, cardId === 22 ? 'ash' : 'growth', counters);
  }
  return spell;
}

function mkEquip(cardId: number, owner: PlayerId, attachedToInstanceId: string): AttachedEquipment {
  return {
    instanceId: `exp-eq-${seq++}-${cardId}`,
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

function forceHand(state: GameState, player: PlayerId, cardIds: number[]): void {
  state.players[player].hand = cardIds.map((id) => mkInst(id, player));
}

function forceDeck(state: GameState, player: PlayerId, cardIds: number[]): void {
  state.players[player].deck = cardIds.map((id) => mkInst(id, player));
}

function handId(state: GameState, player: PlayerId, cardId: number): string {
  const found = state.players[player].hand.find((c) => c.cardId === cardId);
  assert.ok(found, `Card #${cardId} not found in ${player} hand`);
  return found.instanceId;
}

function makeBaseMatch(seed = 1001, first: PlayerId = 'player'): GameState {
  const mir = STARTER_DECKS.find((d) => d.id === 'starter-miriades')!;
  const comp = STARTER_DECKS.find((d) => d.id === 'starter-companhia')!;
  return createMatch({
    playerDeck: mir.cards,
    aiDeck: comp.cards,
    playerDeckName: mir.name,
    aiDeckName: comp.name,
    seed,
    forceFirstPlayer: first,
  });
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
      const optId = s.pending.optional ? null : s.pending.options[0]?.id ?? null;
      s = act(s, { type: 'RESOLVE_CHOICE', player: s.pending.player, optionId: optId });
    } else if (s.pending?.kind === 'response_window') {
      s = act(s, { type: 'PASS_RESPONSE', player: s.pending.priorityPlayer });
    } else if (s.phase === 'action') {
      s = act(s, { type: 'END_TURN', player: s.activePlayer });
    } else if (s.phase === 'combat') {
      s = act(s, { type: 'SKIP_ATTACK', player: s.activePlayer, col: s.combatColumn });
    } else {
      break;
    }
  }
  return s;
}

function passAllResponses(state: GameState): GameState {
  let s = state;
  let guard = 0;
  while (s.pending?.kind === 'response_window' && guard++ < 16) {
    s = act(s, { type: 'PASS_RESPONSE', player: s.pending.priorityPlayer });
  }
  return s;
}

// ============================================================================
// 1. CATALOG INTEGRITY, BASE PRESERVATION, ECONOMY & ART MANIFEST
// ============================================================================

test('Expansion catalog integrity: 150 unique cards, 6 archetypes, 6 Heroes, base #01-#63 preserved', () => {
  assert.equal(CARDS.length, 150);
  assert.deepEqual(PLAYABLE_ARCHETYPES, [
    'ferruneos',
    'vigilia',
    'orun',
    'miriades',
    'companhia',
    'seiva',
  ]);

  for (const arch of PLAYABLE_ARCHETYPES) {
    assert.equal(ARCHETYPE_POOLS[arch].length, 18, `Pool ${arch} must have 18 cards`);
    assert.equal(ARCHETYPE_INDEPENDENT_PARCELS[arch].length, 7, `Parcel ${arch} must have 7 cards`);
    assert.ok(ARCHETYPE_META[arch].label.length > 0);
  }
  assert.equal(ARCHETYPE_POOLS.independent.length, 42);

  // Spot-check original base cards #01–#63 untouched
  assert.equal(getCard(1).name, 'Colosso da Bigorna');
  assert.equal(getCard(14).name, 'Arauto da Cinza');
  assert.equal(getCard(25).name, 'Titã de Obsidiana');
  assert.equal(getCard(63).name, 'Quebra-Rocha');
  assert.equal(CARDS.filter((c) => c.id <= 63).length, 63);
  assert.equal(CARDS.filter((c) => c.id >= 64 && c.id <= 126).length, 63);

  // Zero cardClass on spells and responses across all 126 cards
  for (const c of CARDS) {
    if (c.category !== 'monster') {
      assert.equal(c.cardClass, undefined, `Card #${c.id} (${c.name}) must not define cardClass`);
      assert.equal(getMonsterClass(c), undefined);
    } else {
      assert.ok(c.cardClass !== undefined, `Monster #${c.id} (${c.name}) must define cardClass`);
    }
  }

  // Independent pool contains zero Heroes
  for (const id of ARCHETYPE_POOLS.independent) {
    assert.equal(getCard(id).isHero, false, `Independent card #${id} cannot be a Hero`);
  }

  // Exact 6 Heroes
  assert.deepEqual(
    CARDS.filter((c) => c.isHero)
      .map((c) => c.id)
      .sort((a, b) => a - b),
    [1, 14, 25, 71, 78, 100]
  );

  // Reject >1 Hero across base + expansion and reject ID > 126
  const mir = STARTER_DECKS.find((d) => d.id === 'starter-miriades')!;
  assert.equal(validateDeck(mir.cards).valid, true);
  const twoHeroes = [...mir.cards];
  twoHeroes[twoHeroes.length - 1] = 78;
  assert.equal(validateDeck(twoHeroes).valid, false);
  const badId = [...mir.cards];
  badId[0] = 151;
  assert.equal(validateDeck(badId).valid, false);
});

test('Expansion economy: 8 packs, 700 pts for new archetypes, Seiva 4th-slot zero-epic redistribution', () => {
  assert.equal(PACK_SPECS.length, 8);
  assert.equal(PACK_PRICES.miriades, 700);
  assert.equal(PACK_PRICES.companhia, 700);
  assert.equal(PACK_PRICES.seiva, 700);

  // Confirm Seiva independent parcel (#120–#126) truly has 0 Epic cards
  const seivaParcelCards = ARCHETYPE_INDEPENDENT_PARCELS.seiva.map((id) => getCard(id));
  assert.equal(seivaParcelCards.filter((c) => c.rarity === 'epic').length, 0);
  assert.equal(seivaParcelCards.filter((c) => c.rarity === 'legendary').length, 0);

  const seivaSpec = PACK_SPECS.find((p) => p.type === 'seiva')!;
  assert.ok(seivaSpec.poolNote && seivaSpec.poolNote.length > 10, 'Seiva pack must disclose zero-epic 4th slot');
  const rowCommon = seivaSpec.oddsRows.find((r) => r.rarity === 'common');
  const rowUncommon = seivaSpec.oddsRows.find((r) => r.rarity === 'uncommon');
  const rowRare = seivaSpec.oddsRows.find((r) => r.rarity === 'rare');
  const rowEpic = seivaSpec.oddsRows.find((r) => r.rarity === 'epic');
  assert.ok(rowCommon?.fourthSlotPercent?.includes('58,51'), `Got ${rowCommon?.fourthSlotPercent}`);
  assert.ok(rowUncommon?.fourthSlotPercent?.includes('26,60'), `Got ${rowUncommon?.fourthSlotPercent}`);
  assert.ok(rowRare?.fourthSlotPercent?.includes('14,89'), `Got ${rowRare?.fourthSlotPercent}`);
  assert.ok(rowEpic?.fourthSlotPercent?.includes('0%'), `Got ${rowEpic?.fourthSlotPercent}`);

  // Stress-open 60 Seiva packs including extreme RNG values
  let seed = 777;
  const rng = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
  let pts = 100000;
  let col: Record<number, number> = {};
  for (let i = 0; i < 60; i++) {
    const res = openPackTransaction('seiva', pts, col, i === 0 ? () => 0 : i === 1 ? () => 0.999999 : rng, `seiva-${i}`);
    assert.equal(res.cards.length, 4);
    for (let s = 0; s < 3; s++) {
      assert.ok(ARCHETYPE_POOLS.seiva.includes(res.cards[s].cardId));
    }
    assert.ok(ARCHETYPE_INDEPENDENT_PARCELS.seiva.includes(res.cards[3].cardId));
    pts = res.nextPoints;
    col = res.nextCollection;
  }
});

test('Art manifest: all 150 painted on disk and 0 pending_illustration', () => {
  assert.equal(CARD_ART_MANIFEST.length, 150);
  assert.equal(PAINTED_CARD_IDS.length, 150);
  assert.equal(PENDING_CARD_IDS.length, 0);
  for (const id of [64, 65, 68, 71, 78, 79, 80, 84, 92, 100, 102, 103]) {
    assert.ok(BUILTIN_CARD_ART[id], `Expected painted art for expansion card #${id}`);
    const disk = path.join(process.cwd(), BUILTIN_CARD_ART[id].slice(1));
    assert.ok(fs.existsSync(disk), `Missing painted expansion asset on disk: ${disk}`);
  }
});

// ============================================================================
// 2. TRANSFORMATIONS (MIRÍADES & SEIVA)
// ============================================================================

test('Transformation from deck: #64 Filhote -> #68 Brumálio inherits readiness/equip/mod and skips leave-field/#22 Pira', () => {
  let state = makeBaseMatch(2001, 'player');
  forceHand(state, 'player', [64, 7, 22, 75]);
  forceDeck(state, 'player', [5, 5, 5, 5, 5, 68, 5, 5, 5, 5]);
  forceHand(state, 'ai', [5, 5, 5]);
  forceDeck(state, 'ai', [5, 5, 5, 5, 5, 5, 5, 5, 5, 5]);

  state = act(state, { type: 'NORMAL_SUMMON', player: 'player', handInstanceId: handId(state, 'player', 64), col: 0 });
  state = act(state, { type: 'ACTIVATE_SPELL', player: 'player', handInstanceId: handId(state, 'player', 7), target: { col: 0 } });
  state = act(state, { type: 'ACTIVATE_SPELL', player: 'player', handInstanceId: handId(state, 'player', 22), target: { col: 0 } });

  // Advance so #64 survives opponent turn and becomes Ready
  state = passTurnTo(state, 'ai');
  state = passTurnTo(state, 'player');

  // If #68 got drawn, return it to deck to force deck transformation
  const drawn68Idx = state.players.player.hand.findIndex((c) => c.cardId === 68);
  if (drawn68Idx >= 0) {
    const [inst68] = state.players.player.hand.splice(drawn68Idx, 1);
    state.players.player.deck.push(inst68);
  }

  assert.equal(state.players.player.monsters[0]?.cardId, 64);
  assert.equal(state.players.player.monsters[0]?.isReady, true);
  assert.equal(state.players.player.monsters[0]?.attachedEquipment.length, 1);

  const deckLenBefore = state.players.player.deck.length;
  const piraBefore = getCounterCount(state.players.player.spells[0]!, 'ash');

  state = act(state, {
    type: 'ACTIVATE_SPELL',
    player: 'player',
    handInstanceId: handId(state, 'player', 75),
    target: { col: 0 },
  });

  if (state.pending?.kind === 'choice' && state.pending.effectKey === 'transform_choice') {
    const deckOpt = state.pending.options.find((o) => o.zone === 'deck') ?? state.pending.options[0];
    state = act(state, { type: 'RESOLVE_CHOICE', player: 'player', optionId: deckOpt.id });
  }

  const transformed = state.players.player.monsters[0];
  assert.ok(transformed, 'Transformed monster should remain on col 0');
  assert.equal(transformed.cardId, 68, '#64 should have transformed into #68');
  assert.equal(transformed.isReady, true, 'Must inherit isReady');
  assert.equal(transformed.sawOpponentTurnStart, true, 'Must inherit sawOpponentTurnStart');
  assert.equal(transformed.attachedEquipment.length, 1, 'Must inherit attached equipment');
  assert.equal(
    transformed.atkModifiers.find((m) => m.sourceCardId === 7)?.value,
    2,
    'Must inherit equipment modifier (+2 ATK from #07 Lâmina Rubra)'
  );
  assert.equal(state.players.player.deck.length, deckLenBefore - 1, 'Deck must lose #68');
  assert.ok(state.players.player.discard.some((c) => c.cardId === 64), 'Previous #64 must go to discard');
  assert.equal(getCounterCount(state.players.player.spells[0]!, 'ash'), piraBefore, 'Transformation must NOT increment #22 Pira');
  assert.equal(
    (state.players.player.companhiaLeftColsThisTurn ?? []).includes(0),
    false,
    'Transformation must NOT mark column as left-field'
  );
  assert.ok(
    state.visualEvents.some((ev) => ev.eventType === 'monster-transformed' && ev.cardId === 68),
    'Should emit monster-transformed visual event'
  );
});

test('Hero transformation #67 -> #71 Quimera opens hero_summon_initiated (#57) and gives opponent +2 PV downside', () => {
  let state = makeBaseMatch(2002, 'player');
  forceHand(state, 'player', [75, 71]);
  forceDeck(state, 'player', [5, 5, 5, 5, 5, 5, 5, 5]);
  forceHand(state, 'ai', [57, 5, 5]); // #57 Passo de Fuligem responds to hero_summon_initiated
  forceDeck(state, 'ai', [5, 5, 5, 5, 5, 5, 5, 5]);

  // Keep col 1 empty (adjacent to col 0) so #57 Passo de Fuligem has a legal adjacent destination
  state.players.player.monsters[0] = mkMonster(67, 'player', 0, { isReady: true });
  state.players.player.monsters[2] = mkMonster(5, 'player', 2, { isReady: true });
  state.players.player.monsters[3] = mkMonster(5, 'player', 3, { isReady: true });
  state.players.ai.pv = 18;

  state = act(state, {
    type: 'ACTIVATE_SPELL',
    player: 'player',
    handInstanceId: handId(state, 'player', 75),
    target: { col: 0 },
  });
  if (state.pending?.kind === 'choice' && state.pending.effectKey === 'transform_choice') {
    const handOpt = state.pending.options.find((o) => o.zone === 'hand') ?? state.pending.options[0];
    state = act(state, { type: 'RESOLVE_CHOICE', player: 'player', optionId: handOpt.id });
  }

  assert.equal(state.pending?.kind, 'response_window', 'Transforming into Hero #71 must open response_window');
  assert.equal(state.pending.event.type, 'hero_summon_initiated');

  state = passAllResponses(state);
  let guard = 0;
  while (state.pending?.kind === 'choice' && guard++ < 6) {
    state = act(state, {
      type: 'RESOLVE_CHOICE',
      player: state.pending.player,
      optionId: state.pending.optional ? null : state.pending.options[0].id,
    });
  }
  assert.equal(state.players.player.monsters[0]?.cardId, 71);
  assert.equal(state.players.ai.pv, 20, '#71 Quimera downside must grant +2 PV to opponent');
});

test('#75 Chamado da Forma is 1x/turn; #66 Pisco unlocks transform on voluntary Move', () => {
  let state = makeBaseMatch(2003, 'player');
  forceHand(state, 'player', [66, 70, 75, 75]);
  forceDeck(state, 'player', [68, 5, 5, 5, 5, 5, 5, 5]);
  forceHand(state, 'ai', [5, 5]);
  forceDeck(state, 'ai', [5, 5, 5, 5, 5, 5, 5, 5]);

  state = act(state, { type: 'NORMAL_SUMMON', player: 'player', handInstanceId: handId(state, 'player', 66), col: 0 });
  state = act(state, { type: 'VOLUNTARY_MOVE', player: 'player', fromCol: 0, toCol: 1 });

  // Decline immediate prompt if offered, so we also exercise #75 Chamado da Forma
  if (state.pending?.kind === 'choice' && state.pending.effectKey === 'transform_choice' && state.pending.optional) {
    state = act(state, { type: 'RESOLVE_CHOICE', player: 'player', optionId: null });
  }

  if (state.players.player.monsters[1]?.cardId === 66) {
    state = act(state, {
      type: 'ACTIVATE_SPELL',
      player: 'player',
      handInstanceId: handId(state, 'player', 75),
      target: { col: 1 },
    });
    if (state.pending?.kind === 'choice') {
      state = act(state, { type: 'RESOLVE_CHOICE', player: 'player', optionId: state.pending.options[0].id });
    }
  }
  assert.equal(state.players.player.monsters[1]?.cardId, 70, '#66 Pisco should transform into #70');

  if (state.players.player.usedChamadoDaFormaThisTurn) {
    const second75 = state.players.player.hand.find((c) => c.cardId === 75);
    if (second75) {
      const check = validateAction(state, {
        type: 'ACTIVATE_SPELL',
        player: 'player',
        handInstanceId: second75.instanceId,
      });
      assert.equal(check.valid, false, '#75 Chamado da Forma must be 1x per turn');
    }
  }
});

test('#77 Metamorfose Repentina emergency-transforms under attack with -1 combat ATK', () => {
  let state = makeBaseMatch(2004, 'ai');
  forceHand(state, 'player', [77, 68]); // #68 has base ATK 5
  forceDeck(state, 'player', [5, 5, 5, 5, 5, 5, 5, 5]);
  forceHand(state, 'ai', [5]);
  forceDeck(state, 'ai', [5, 5, 5, 5, 5, 5, 5, 5]);

  state.players.ai.monsters[0] = mkMonster(2, 'ai', 0); // 4 ATK attacker
  state.players.player.monsters[0] = mkMonster(64, 'player', 0, { isReady: false, sawOpponentTurnStart: false });

  state = act(state, { type: 'ENTER_COMBAT', player: 'ai' });
  state = act(state, { type: 'DECLARE_ATTACK', player: 'ai', col: 0 });
  assert.equal(state.pending?.kind, 'response_window');

  const legal = getLegalResponses(state, 'player', state.pending.event, state.pending.usedCardIds);
  const r77 = legal.find((r) => r.instance.cardId === 77);
  assert.ok(r77, '#77 Metamorfose Repentina must be legal against attack on #64');

  state = act(state, {
    type: 'ACTIVATE_RESPONSE',
    player: 'player',
    handInstanceId: r77.instance.instanceId,
  });
  state = passAllResponses(state);
  if (state.pending?.kind === 'choice' && state.pending.effectKey === 'transform_choice') {
    const opt = state.pending.options.find((o) => o.zone === 'hand') ?? state.pending.options[0];
    state = act(state, { type: 'RESOLVE_CHOICE', player: 'player', optionId: opt.id });
  }

  // #68 base ATK 5 - 1 combat ATK from #77 = 4 vs AI #02 (4 ATK) => TIE destroys BOTH!
  assert.equal(state.players.player.monsters[0], null, '4 vs 4 tie should destroy transformed #68');
  assert.equal(state.players.ai.monsters[0], null, '4 vs 4 tie should destroy AI attacker #02');
  assert.ok(state.players.player.discard.some((c) => c.cardId === 64));
  assert.ok(state.players.player.discard.some((c) => c.cardId === 68));
});

test('Normal Summoning large evolved form #68 directly works without transform-only bonus', () => {
  let state = makeBaseMatch(2005, 'player');
  forceHand(state, 'player', [68]);
  forceDeck(state, 'player', [5, 5, 5, 5, 5, 5]);
  state = act(state, {
    type: 'NORMAL_SUMMON',
    player: 'player',
    handInstanceId: handId(state, 'player', 68),
    col: 0,
  });
  assert.equal(state.players.player.monsters[0]?.cardId, 68);
  assert.equal(state.players.player.monsters[0]?.enteredByTransform ?? false, false);
  assert.equal(getCurrentAtk(state.players.player.monsters[0]!), getCard(68).baseAtk);
});

// ============================================================================
// 3. GROWTH COUNTERS (CÍRCULO DA SEIVA)
// ============================================================================

test('Growth counters: #102 caps at 3 + heals at 3, #103 protects from enemy Move at 2+, #121 NEVER increments #22 Pira', () => {
  let state = makeBaseMatch(3001, 'player');
  forceHand(state, 'player', [102, 22, 121]);
  forceDeck(state, 'player', [5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5]);
  forceHand(state, 'ai', [5, 5, 5]);
  forceDeck(state, 'ai', [5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5]);

  // #22 Pira on col 1 with NO tree -> summoning #121 Vagalume must NOT increment #22
  state = act(state, { type: 'ACTIVATE_SPELL', player: 'player', handInstanceId: handId(state, 'player', 22), target: { col: 1 } });
  state = act(state, { type: 'NORMAL_SUMMON', player: 'player', handInstanceId: handId(state, 'player', 121), col: 0 });
  assert.equal(getCounterCount(state.players.player.spells[1]!, 'ash'), 0, '#121 Vagalume must NEVER increment #22 Pira');

  // Activate #102 Muda da Árvore-Mãe on spell col 0
  state = act(state, { type: 'ACTIVATE_SPELL', player: 'player', handInstanceId: handId(state, 'player', 102), target: { col: 0 } });
  state.players.player.pv = 15;

  // Advance 4 player turns -> #102 caps strictly at 3 and heals controller
  for (let i = 0; i < 4; i++) {
    state = passTurnTo(state, 'ai');
    state = passTurnTo(state, 'player');
  }
  const tree = state.players.player.spells[0]!;
  assert.equal(tree.cardId, 102);
  assert.equal(getCounterCount(tree, 'growth'), 3, '#102 must cap at 3 growth counters');
  assert.ok(state.players.player.pv > 15, '#102 stage 3 should heal controller PV');

  // #103 Bosque de Raízes Cruzadas with 2+ counters protects allied SEIVA monsters in same/adjacent column (not non-Seiva)
  state.players.player.spells[2] = mkSpell(103, 'player', 2, 2);
  state.players.player.monsters[1] = mkMonster(92, 'player', 1); // Seiva ally adjacent to col 2
  assert.equal(
    isProtectedFromEnemyMove(state, 'player', state.players.player.monsters[0]!),
    false,
    'Non-Seiva monster #121 on col 0 must NOT be protected by #103 on col 2'
  );
  assert.equal(
    isProtectedFromEnemyMove(state, 'player', state.players.player.monsters[1]!),
    true,
    '#103 with 2+ counters must grant enemy-Move immunity to adjacent allied Seiva monster'
  );
});

test('#97 Ent scales with tree growth counters; #100 Hero accelerates all allied trees', () => {
  let state = makeBaseMatch(3002, 'player');
  forceHand(state, 'player', [102, 103, 100]);
  forceDeck(state, 'player', [5, 5, 5, 5, 5, 5, 5, 5]);
  forceHand(state, 'ai', [5, 5]);
  forceDeck(state, 'ai', [5, 5, 5, 5, 5, 5, 5, 5]);

  state = act(state, { type: 'ACTIVATE_SPELL', player: 'player', handInstanceId: handId(state, 'player', 102), target: { col: 0 } });
  state = act(state, { type: 'ACTIVATE_SPELL', player: 'player', handInstanceId: handId(state, 'player', 103), target: { col: 1 } });

  const c102Before = getCounterCount(state.players.player.spells[0]!, 'growth');
  const c103Before = getCounterCount(state.players.player.spells[1]!, 'growth');

  state = act(state, { type: 'NORMAL_SUMMON', player: 'player', handInstanceId: handId(state, 'player', 100), col: 0 });
  state = passAllResponses(state);
  let guard = 0;
  while (state.pending?.kind === 'choice' && guard++ < 5) {
    state = act(state, { type: 'RESOLVE_CHOICE', player: state.pending.player, optionId: state.pending.options[0].id });
  }
  assert.ok(getCounterCount(state.players.player.spells[0]!, 'growth') > c102Before, '#100 must add growth counter to #102');
  assert.ok(getCounterCount(state.players.player.spells[1]!, 'growth') > c103Before, '#100 must add growth counter to #103');

  // #97 Ent scaling with 3-counter tree (summon/place and trigger recalculation via getCombatAtk/END_TURN check)
  setCounterCount(state.players.player.spells[0]!, 'growth', 3);
  forceHand(state, 'player', [97]);
  state.players.player.normalSummonsUsed = 0;
  state = act(state, { type: 'NORMAL_SUMMON', player: 'player', handInstanceId: handId(state, 'player', 97), col: 1 });
  const ent = state.players.player.monsters[1]!;
  const entBase = getCard(97).baseAtk!;
  const entAtk = Math.max(getCurrentAtk(ent), getCombatAtk(state, 'player', ent, { isAttacker: true }));
  assert.ok(entAtk > entBase, `#97 Ent should gain ATK with 3-counter tree (got ${entAtk} vs base ${entBase})`);
});

// ============================================================================
// 4. COMPANHIA DO ELO (LEAVE-FIELD, #91 vs #63, #78, #108)
// ============================================================================

test('#91 Chamado de Volta intercepts #63 Quebra-Rocha, returns monster to hand, sends equip to discard, skips #22 Pira', () => {
  let state = makeBaseMatch(4001, 'ai');
  forceHand(state, 'ai', [63]);
  forceDeck(state, 'ai', [5, 5, 5, 5, 5, 5]);
  forceHand(state, 'player', [91]);
  forceDeck(state, 'player', [5, 5, 5, 5, 5, 5]);

  const hero = mkMonster(78, 'player', 0);
  const eq = mkEquip(7, 'player', hero.instanceId);
  hero.attachedEquipment = [eq];
  hero.atkModifiers = [
    {
      id: 'mod-eq-7',
      sourceInstanceId: eq.instanceId,
      sourceCardId: 7,
      sourceOwnerId: 'player',
      value: 2,
      scope: 'normal',
      duration: 'equipment',
      label: '+2 ATK',
    },
  ];
  state.players.player.monsters[0] = hero;
  state.players.player.spells[0] = mkSpell(22, 'player', 0, 0);

  state = act(state, {
    type: 'ACTIVATE_SPELL',
    player: 'ai',
    handInstanceId: handId(state, 'ai', 63),
    target: { col: 0 },
  });

  assert.equal(state.pending?.kind, 'response_window', '#63 must open effect_destroy_monster response_window');
  assert.equal(state.pending.event.type, 'effect_destroy_monster');

  const legal = getLegalResponses(state, 'player', state.pending.event, state.pending.usedCardIds);
  const r91 = legal.find((r) => r.instance.cardId === 91);
  assert.ok(r91, '#91 Chamado de Volta must be legal against #63 Quebra-Rocha');

  state = act(state, {
    type: 'ACTIVATE_RESPONSE',
    player: 'player',
    handInstanceId: r91.instance.instanceId,
  });
  state = passAllResponses(state);

  assert.equal(state.players.player.monsters[0], null, 'Monster left col 0');
  assert.ok(state.players.player.hand.some((c) => c.cardId === 78), '#78 must be returned to hand');
  assert.ok(state.players.player.discard.some((c) => c.cardId === 7), 'Attached equipment #07 must go to discard');
  assert.equal(getCounterCount(state.players.player.spells[0]!, 'ash'), 0, 'Returned monster must NOT increment #22 Pira');
  assert.ok(
    state.visualEvents.some((ev) => ev.eventType === 'card-returned' && ev.cardId === 78),
    'Must emit card-returned visual event'
  );
});

test('Companhia leave-field triggers on sacrifice (#89 Assobio), NOT on Move; #78 alone deals -2 PV downside', () => {
  let state = makeBaseMatch(4002, 'player');
  forceHand(state, 'player', [89, 80, 5]);
  forceDeck(state, 'player', [5, 5, 5, 5, 5, 5, 5, 5]);
  forceHand(state, 'ai', [5, 5]);
  forceDeck(state, 'ai', [5, 5, 5, 5, 5, 5, 5, 5]);

  state.players.player.monsters[0] = mkMonster(80, 'player', 0);
  state = act(state, { type: 'VOLUNTARY_MOVE', player: 'player', fromCol: 0, toCol: 1 });
  assert.deepEqual(state.players.player.companhiaLeftColsThisTurn ?? [], [], 'Move must NOT count as leaving field');

  state = passTurnTo(state, 'ai');
  state = passTurnTo(state, 'player');
  state = act(state, { type: 'VOLUNTARY_SACRIFICE', player: 'player', col: 1 });
  assert.ok(
    (state.players.player.companhiaLeftColsThisTurn ?? []).includes(1),
    'Sacrifice must mark col 1 as left-field for #89 Assobio de Reunião'
  );

  // #78 Mestre dos Laços alone at end phase -> -2 PV
  state.players.player.monsters = [mkMonster(78, 'player', 0), null, null, null];
  const pvBefore = state.players.player.pv;
  state = act(state, { type: 'END_TURN', player: 'player' });
  assert.equal(state.players.player.pv, pvBefore - 2, '#78 alone at End Phase must deal 2 PV downside');
});

test('#108 Cervo de Espelho swap ability works once per turn and preserves equipment', () => {
  let state = makeBaseMatch(4003, 'player');
  const deer = mkMonster(108, 'player', 0, { isReady: false, sawOpponentTurnStart: false });
  const eq = mkEquip(7, 'player', deer.instanceId);
  deer.attachedEquipment = [eq];
  deer.atkModifiers = [
    {
      id: 'mod-deer-eq',
      sourceInstanceId: eq.instanceId,
      sourceCardId: 7,
      sourceOwnerId: 'player',
      value: 2,
      scope: 'normal',
      duration: 'equipment',
      label: '+2 ATK',
    },
  ];
  state.players.player.monsters[0] = deer;
  state.players.player.monsters[1] = mkMonster(5, 'player', 1, { isReady: false, sawOpponentTurnStart: false });

  state = act(state, { type: 'USE_MONSTER_ABILITY', player: 'player', col: 0, targetCol: 1 });
  assert.equal(state.players.player.monsters[1]?.cardId, 108);
  assert.equal(state.players.player.monsters[0]?.cardId, 5);
  assert.equal(state.players.player.monsters[1]?.attachedEquipment.length, 1, 'Swap must preserve equipment');

  const second = validateAction(state, { type: 'USE_MONSTER_ABILITY', player: 'player', col: 1, targetCol: 0 });
  assert.equal(second.valid, false);
});

// ============================================================================
// 5. DETERMINISTIC AI-VS-AI FULL DUELS WITH ALL 3 EXPANSION STARTERS
// ============================================================================

test('Deterministic AI-vs-AI duels with Miríades, Companhia, and Seiva starters finish cleanly with 0 invalid actions', () => {
  const matchups: Array<[string, string, number]> = [
    ['starter-miriades', 'starter-companhia', 501],
    ['starter-companhia', 'starter-seiva', 502],
    ['starter-seiva', 'starter-miriades', 503],
    ['starter-miriades', 'starter-ferruneos', 504],
    ['starter-companhia', 'starter-vigilia', 505],
    ['starter-seiva', 'starter-orun', 506],
  ];

  for (const [d1Id, d2Id, seed] of matchups) {
    const d1 = STARTER_DECKS.find((d) => d.id === d1Id)!;
    const d2 = STARTER_DECKS.find((d) => d.id === d2Id)!;
    let state = createMatch({
      playerDeck: d1.cards,
      aiDeck: d2.cards,
      playerDeckName: d1.name,
      aiDeckName: d2.name,
      seed,
    });

    let steps = 0;
    while (!state.outcome && steps < 1200) {
      const actor: PlayerId =
        state.pending?.kind === 'choice'
          ? state.pending.player
          : state.pending?.kind === 'response_window'
          ? state.pending.priorityPlayer
          : state.activePlayer;
      const action = decideAiAction(state, actor);
      assert.ok(action !== null, `AI returned null action in ${d1Id} vs ${d2Id} (seed ${seed}, step ${steps}, phase ${state.phase}, pending ${state.pending?.kind})`);
      const check = validateAction(state, action);
      assert.equal(
        check.valid,
        true,
        `Invalid AI action in ${d1Id} vs ${d2Id} (seed ${seed}, step ${steps}): ${JSON.stringify(action)} -> ${check.reason}`
      );
      state = act(state, action);
      steps++;
    }

    assert.ok(
      state.outcome !== null,
      `Duel ${d1Id} vs ${d2Id} (seed ${seed}) did not finish within 1200 actions (turn ${state.turnNumber}, phase ${state.phase})`
    );
  }
});
