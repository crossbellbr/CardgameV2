import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CARDS,
  getCard,
  getCardFullTypeLine,
  getCardTypeLabel,
  getMonsterClass,
} from './cards';
import {
  COMPLEMENTARY_CONCEPTS,
  extractCardKeywords,
  GLOSSARY_BY_ID,
  GLOSSARY_KEYWORDS,
  KeywordId,
  normalizeLogNomenclature,
  tokenizeKeywordText,
} from './glossary';
import {
  createMatch,
  dispatchAction,
  getCombatAtk,
  getCurrentAtk,
  getLegalResponses,
  validateAction,
} from '../engine/engine';
import {
  AttachedEquipment,
  CardInstance,
  ColumnIndex,
  FieldMonster,
  FieldSpell,
  GameAction,
  GameState,
  PlayerId,
} from '../engine/types';
import { getCounterCount, setCounterCount } from '../engine/counters';

let seq = 1;
function mkInst(cardId: number, owner: PlayerId): CardInstance {
  return {
    instanceId: `f3-t-${seq++}-${cardId}`,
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
    instanceId: `f3-m-${seq++}-${cardId}`,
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
    instanceId: `f3-s-${seq++}-${cardId}`,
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

function mkEquip(cardId: number, owner: PlayerId, hostInstanceId: string): AttachedEquipment {
  return {
    instanceId: `f3-e-${seq++}-${cardId}`,
    cardId,
    ownerId: owner,
    controllerId: owner,
    attachedToInstanceId: hostInstanceId,
    occupiesSpellZone: false,
  };
}

function makeBaseMatch(seed = 9001, firstPlayer: PlayerId = 'player'): GameState {
  const filler = Array.from({ length: 30 }, () => 5);
  const state = createMatch({
    playerDeck: filler,
    aiDeck: filler,
    playerDeckName: 'F3-P',
    aiDeckName: 'F3-AI',
    seed,
    forceFirstPlayer: firstPlayer,
  });
  state.phase = 'action';
  return state;
}

function act(state: GameState, action: GameAction): GameState {
  const res = dispatchAction(state, action);
  assert.equal(
    res.error,
    undefined,
    `Expected action ${action.type} to succeed, got: ${res.error ?? 'unknown'}`
  );
  return res.state;
}

function passAllResponses(state: GameState): GameState {
  let cur = state;
  let guard = 0;
  while (cur.pending?.kind === 'response_window' && guard++ < 20) {
    cur = act(cur, { type: 'PASS_RESPONSE', player: cur.pending.priorityPlayer });
  }
  return cur;
}

function passTurnTo(state: GameState, target: PlayerId): GameState {
  let cur = state;
  let guard = 0;
  while (cur.activePlayer !== target && guard++ < 10) {
    cur = passAllResponses(cur);
    if (cur.pending?.kind === 'choice') {
      cur = act(cur, {
        type: 'RESOLVE_CHOICE',
        player: cur.pending.player,
        optionId: cur.pending.optional ? null : cur.pending.options[0].id,
      });
      continue;
    }
    cur = act(cur, { type: 'END_TURN', player: cur.activePlayer });
  }
  return passAllResponses(cur);
}

// ============================================================================
// A. GLOSSARY STRUCTURE & TOKENIZER
// ============================================================================

test('Glossary defines exactly 10 official keywords and 8 complementary concepts with full fields', () => {
  const expectedIds: KeywordId[] = [
    'mover',
    'reposicionar',
    'convocar',
    'equipar',
    'sacrificar',
    'destruir',
    'transformar',
    'crescimento',
    'retornar',
    'vasculhar',
  ];
  assert.equal(GLOSSARY_KEYWORDS.length, 10);
  assert.deepEqual(
    GLOSSARY_KEYWORDS.map((k) => k.id),
    expectedIds
  );

  for (const id of expectedIds) {
    const entry = GLOSSARY_BY_ID[id];
    assert.ok(entry, `Missing GLOSSARY_BY_ID[${id}]`);
    assert.ok(entry.term.length > 0);
    assert.ok(entry.shortDef.length > 20, `shortDef too short for ${id}`);
    assert.ok(entry.fullDef.length > 40, `fullDef too short for ${id}`);
    assert.ok(entry.examples.length >= 2, `examples missing for ${id}`);
    assert.ok(entry.interactions.length >= 1, `interactions missing for ${id}`);
    assert.ok(entry.exceptions.length >= 1, `exceptions missing for ${id}`);
  }

  assert.equal(COMPLEMENTARY_CONCEPTS.length, 8);
  for (const c of COMPLEMENTARY_CONCEPTS) {
    assert.ok(c.term.length > 0 && c.shortDef.length > 10 && c.fullDef.length > 20);
  }
});

test('tokenizeKeywordText matches official Portuguese inflections accurately', () => {
  const sample =
    'Mover, Mova, movida. Reposicionar e Reposicione. Convocar ou Convoque. ' +
    'Equipar, Equipe, equipada. Sacrificar, sacrificada, sacrifício. ' +
    'Destruir, Destrua, destrói, destruída. Transformar, Transforme, transformada. ' +
    'Crescimento. Retornar, Retorne. Vasculhe 3 e Vasculhe 4.';

  const hits = tokenizeKeywordText(sample).filter((t) => t.type === 'keyword');
  const byId = new Map<KeywordId, string[]>();
  for (const h of hits) {
    if (h.type === 'keyword') {
      const list = byId.get(h.entry.id) ?? [];
      list.push(h.value);
      byId.set(h.entry.id, list);
    }
  }

  assert.deepEqual(byId.get('mover'), ['Mover', 'Mova', 'movida']);
  assert.deepEqual(byId.get('reposicionar'), ['Reposicionar', 'Reposicione']);
  assert.deepEqual(byId.get('convocar'), ['Convocar', 'Convoque']);
  assert.deepEqual(byId.get('equipar'), ['Equipar', 'Equipe', 'equipada']);
  assert.deepEqual(byId.get('sacrificar'), ['Sacrificar', 'sacrificada', 'sacrifício']);
  assert.deepEqual(byId.get('destruir'), ['Destruir', 'Destrua', 'destrói', 'destruída']);
  assert.deepEqual(byId.get('transformar'), ['Transformar', 'Transforme', 'transformada']);
  assert.deepEqual(byId.get('crescimento'), ['Crescimento']);
  assert.deepEqual(byId.get('retornar'), ['Retornar', 'Retorne']);
  assert.deepEqual(byId.get('vasculhar'), ['Vasculhe 3', 'Vasculhe 4']);
});

test('tokenizeKeywordText produces zero false positives on substrings and non-keywords', () => {
  const safeSentence =
    'Ao remover ou remova um marcador, Sino de Retorno, movimento lento, automóvel, ' +
    'um Equipamento aliado e recuperar do descarte não disparam palavras-chave indevidas.';
  const hits = tokenizeKeywordText(safeSentence).filter((t) => t.type === 'keyword');
  assert.deepEqual(
    hits.map((h) => (h.type === 'keyword' ? `${h.entry.id}:${h.value}` : '')),
    []
  );
});

test('extractCardKeywords deduplicates, preserves order, and distinguishes Retornar vs Recuperar', () => {
  const k72 = extractCardKeywords(getCard(72)).map((k) => k.id);
  const k95 = extractCardKeywords(getCard(95)).map((k) => k.id);
  const k116 = extractCardKeywords(getCard(116)).map((k) => k.id);
  assert.ok(k72.includes('vasculhar'), '#72 should include vasculhar');
  assert.ok(k95.includes('vasculhar'), '#95 should include vasculhar');
  assert.ok(k116.includes('vasculhar'), '#116 should include vasculhar');

  const k85 = extractCardKeywords(getCard(85)).map((k) => k.id);
  const k91 = extractCardKeywords(getCard(91)).map((k) => k.id);
  const k114 = extractCardKeywords(getCard(114)).map((k) => k.id);
  assert.ok(k85.includes('retornar'), '#85 should include retornar');
  assert.ok(k91.includes('retornar'), '#91 should include retornar');
  assert.ok(!k114.includes('retornar'), '#114 recovers from discard and must NOT include retornar');

  const k23 = extractCardKeywords(getCard(23)).map((k) => k.id);
  const k46 = extractCardKeywords(getCard(46)).map((k) => k.id);
  assert.ok(k23.includes('reposicionar'), '#23 should include reposicionar');
  assert.ok(k46.includes('reposicionar'), '#46 should include reposicionar');

  const k01 = extractCardKeywords(getCard(1)).map((k) => k.id);
  assert.equal(new Set(k01).size, k01.length, 'No duplicate keyword ids');
  assert.ok(k01.includes('mover'), '#01 mentions Mover');

  const k68 = extractCardKeywords(getCard(68)).map((k) => k.id);
  assert.ok(k68.includes('transformar'), '#68 mentions Transformar');
});

test('normalizeLogNomenclature converts legacy engine strings without modifying engine.ts', () => {
  assert.equal(
    normalizeLogNomenclature('Usou Trocar de Posição na Zona de Monstro via invocação especial.'),
    'Usou Reposicionar na Zona de Invocação via Convocar.'
  );
  assert.equal(
    normalizeLogNomenclature('Monstro trocou de posição com aliado.'),
    'Monstro reposicionou com aliado.'
  );
});

// ============================================================================
// B. §11 MANDATORY REGRESSION CHECKS (1..12)
// ============================================================================

test('§11.1 Mover destroys attached equipment and clears persistent ATK modifiers', () => {
  let state = makeBaseMatch(9101, 'player');
  const inst5 = mkInst(5, 'player');
  const inst7 = mkInst(7, 'player');
  state.players.player.hand = [inst5, inst7];

  state = act(state, { type: 'NORMAL_SUMMON', player: 'player', handInstanceId: inst5.instanceId, col: 0 });
  state = act(state, { type: 'ACTIVATE_SPELL', player: 'player', handInstanceId: inst7.instanceId, target: { col: 0 } });
  assert.equal(state.players.player.monsters[0]!.attachedEquipment.length, 1);
  assert.equal(state.players.player.monsters[0]!.atkModifiers[0]?.value, 2);

  state = act(state, { type: 'VOLUNTARY_MOVE', player: 'player', fromCol: 0, toCol: 1 });
  const moved = state.players.player.monsters[1]!;
  assert.equal(moved.cardId, 5);
  assert.equal(moved.attachedEquipment.length, 0, 'Mover must destroy attached equipment');
  assert.equal(moved.atkModifiers.length, 0, 'Mover must clear ATK modifiers');
  assert.ok(state.players.player.discard.some((c) => c.cardId === 7));
});

test('§11.2 Reposicionar (#23 Vento de Brasa) preserves equipment & modifier without spending bonus action', () => {
  let state = makeBaseMatch(9102, 'player');
  const m0 = mkMonster(5, 'player', 0);
  const eq = mkEquip(7, 'player', m0.instanceId);
  m0.attachedEquipment = [eq];
  m0.atkModifiers = [
    {
      id: 'pm-7',
      sourceInstanceId: eq.instanceId,
      sourceCardId: 7,
      sourceOwnerId: 'player',
      value: 2,
      scope: 'normal',
      duration: 'equipment',
      label: '+2 ATK',
    },
  ];
  state.players.player.monsters[0] = m0;
  state.players.player.monsters[2] = mkMonster(6, 'player', 2);
  const s23 = mkInst(23, 'player');
  state.players.player.hand = [s23];

  const bonusBefore = state.players.player.bonusActionUsed;
  state = act(state, {
    type: 'ACTIVATE_SPELL',
    player: 'player',
    handInstanceId: s23.instanceId,
    target: { col: 0, secondCol: 2 },
  });
  state = passAllResponses(state);

  assert.equal(state.players.player.bonusActionUsed, bonusBefore, 'Reposicionar must NOT spend bonus action');
  assert.equal(state.players.player.monsters[2]?.cardId, 5);
  assert.equal(state.players.player.monsters[0]?.cardId, 6);
  assert.equal(state.players.player.monsters[2]?.attachedEquipment.length, 1);
  assert.equal(state.players.player.monsters[2]?.atkModifiers.find((m) => m.sourceCardId === 7)?.value, 2);
});

test('§11.3 Columns 1 and 4 (indices 0 and 3) are NEVER adjacent', () => {
  const state = makeBaseMatch(9103, 'player');
  state.players.player.monsters[0] = mkMonster(5, 'player', 0);
  const check = validateAction(state, {
    type: 'VOLUNTARY_MOVE',
    player: 'player',
    fromCol: 0,
    toCol: 3,
  });
  assert.equal(check.valid, false, 'Col 0 and Col 3 must not be adjacent');
});

test('§11.4 Convocar (#119 Estábulo de Pedra) does NOT consume Normal Summon', () => {
  let state = makeBaseMatch(9104, 'player');
  const stable = mkInst(119, 'player');
  const small1 = mkInst(5, 'player'); // ATK base 2 <= 3
  const small2 = mkInst(6, 'player');
  state.players.player.hand = [stable, small1, small2];
  state.players.player.normalSummonsUsed = 0;

  state = act(state, {
    type: 'ACTIVATE_SPELL',
    player: 'player',
    handInstanceId: stable.instanceId,
    target: { col: 0, targetInstanceId: small1.instanceId },
  });
  state = passAllResponses(state);
  if (state.pending?.kind === 'choice') {
    const opt = state.pending.options.find((o) => o.cardId === 5) ?? state.pending.options[0];
    state = act(state, { type: 'RESOLVE_CHOICE', player: 'player', optionId: opt.id });
  }

  assert.equal(state.players.player.normalSummonsUsed, 0, 'Convocar must leave normalSummonsUsed at 0');
  state = act(state, {
    type: 'NORMAL_SUMMON',
    player: 'player',
    handInstanceId: small2.instanceId,
    col: 1,
  });
  assert.equal(state.players.player.monsters[1]?.cardId, 6);
});

test('§11.5 Transformar (#64 -> #68) inherits state/equip/mod and skips destruction, sacrifice, #22 Pira, and leave-field', () => {
  let state = makeBaseMatch(9105, 'player');
  const base64 = mkMonster(64, 'player', 0, {
    isReady: true,
    hasAttackedThisTurn: true,
    sawOpponentTurnStart: true,
  });
  const eq = mkEquip(117, 'player', base64.instanceId);
  base64.attachedEquipment = [eq];
  base64.atkModifiers = [
    {
      id: 'pm-117',
      sourceInstanceId: eq.instanceId,
      sourceCardId: 117,
      sourceOwnerId: 'player',
      value: 1,
      scope: 'normal',
      duration: 'equipment',
      label: '+1 ATK',
    },
  ];
  state.players.player.monsters[0] = base64;
  state.players.player.spells[0] = mkSpell(22, 'player', 0, 0);
  const s75 = mkInst(75, 'player');
  const form68 = mkInst(68, 'player');
  state.players.player.hand = [s75, form68];

  state = act(state, {
    type: 'ACTIVATE_SPELL',
    player: 'player',
    handInstanceId: s75.instanceId,
    target: { col: 0 },
  });
  if (state.pending?.kind === 'choice') {
    const opt = state.pending.options.find((o) => o.zone === 'hand') ?? state.pending.options[0];
    state = act(state, { type: 'RESOLVE_CHOICE', player: 'player', optionId: opt.id });
  }

  const m = state.players.player.monsters[0]!;
  assert.equal(m.cardId, 68);
  assert.equal(m.isReady, true);
  assert.equal(m.hasAttackedThisTurn, true);
  assert.equal(m.attachedEquipment.length, 1);
  assert.equal(m.atkModifiers.find((mod) => mod.sourceCardId === 117)?.value, 1);
  assert.equal(getCounterCount(state.players.player.spells[0]!, 'ash'), 0, '#22 Pira must stay at 0');
  assert.deepEqual(state.players.player.companhiaLeftColsThisTurn ?? [], []);
});

test('§11.6 & §11.7 Crescimento caps at 3 (#102) and stays strictly isolated from Cinza (#22)', () => {
  let state = makeBaseMatch(9106, 'player');
  state.players.player.spells[0] = mkSpell(22, 'player', 0, 0);
  state.players.player.spells[1] = mkSpell(102, 'player', 1, 2);
  const s121 = mkInst(121, 'player');
  state.players.player.hand = [s121];

  state = act(state, { type: 'NORMAL_SUMMON', player: 'player', handInstanceId: s121.instanceId, col: 0 });
  if (state.pending?.kind === 'choice') {
    state = act(state, { type: 'RESOLVE_CHOICE', player: 'player', optionId: state.pending.options[0].id });
  }
  assert.equal(getCounterCount(state.players.player.spells[0]!, 'ash'), 0, '#22 Cinza must never receive Crescimento');
  assert.equal(getCounterCount(state.players.player.spells[1]!, 'growth'), 3, '#102 caps at 3');

  state = passTurnTo(state, 'ai');
  state = passTurnTo(state, 'player');
  assert.equal(getCounterCount(state.players.player.spells[1]!, 'growth'), 3, '#102 must remain capped at 3');
});

test('§11.8 Normal atkModifiers affect getCurrentAtk while combat atkModifiers affect only getCombatAtk', () => {
  const state = makeBaseMatch(9108, 'player');
  const m = mkMonster(5, 'player', 0); // baseAtk 2
  const base = getCard(5).baseAtk!;
  m.atkModifiers = [
    {
      id: 'pm-test',
      sourceInstanceId: 'src-p',
      sourceCardId: 7,
      sourceOwnerId: 'player',
      value: 2,
      scope: 'normal',
      duration: 'equipment',
      label: '+2 ATK',
    },
    {
      id: 'cm-test',
      sourceInstanceId: 'src-c',
      sourceCardId: 58,
      sourceOwnerId: 'player',
      value: 2,
      scope: 'combat',
      duration: 'end_of_turn',
      label: '+2 combate',
    },
  ];
  state.players.player.monsters[0] = m;

  assert.equal(getCurrentAtk(m), base + 2, 'getCurrentAtk counts only normal modifiers');
  assert.equal(
    getCombatAtk(state, 'player', m, { isAttacker: true }),
    base + 4,
    'getCombatAtk adds combat modifier on top of normal modifier'
  );
});

test('§11.9 Sacrificar != Destruir: sacrificing #37 draws extra card and never increments #22 Pira', () => {
  let state = makeBaseMatch(9109, 'player');
  state.players.player.monsters[0] = mkMonster(37, 'player', 0, {
    sawOpponentTurnStart: true,
    isReady: true,
  });
  state.players.player.spells[0] = mkSpell(22, 'player', 0, 0);
  const handBefore = state.players.player.hand.length;

  state = act(state, { type: 'VOLUNTARY_SACRIFICE', player: 'player', col: 0 });
  assert.equal(getCounterCount(state.players.player.spells[0]!, 'ash'), 0, 'Sacrifice must NOT increment #22 Pira');
  assert.equal(
    state.players.player.hand.length,
    handBefore + 2,
    'Voluntary sacrifice of #37 draws 1 base + 1 extra card'
  );
});

test('§11.10 & §11.11 Retornar (#91) sends equip to discard and skips leave-field/#22 Pira, while sacrifice marks leave-field', () => {
  let state = makeBaseMatch(9110, 'ai');
  const s63 = mkInst(63, 'ai');
  const r91 = mkInst(91, 'player');
  state.players.ai.hand = [s63];
  state.players.player.hand = [r91];

  const ally = mkMonster(78, 'player', 0);
  const eq = mkEquip(7, 'player', ally.instanceId);
  ally.attachedEquipment = [eq];
  state.players.player.monsters[0] = ally;
  state.players.player.spells[0] = mkSpell(22, 'player', 0, 0);

  state = act(state, { type: 'ACTIVATE_SPELL', player: 'ai', handInstanceId: s63.instanceId, target: { col: 0 } });
  assert.equal(state.pending?.kind, 'response_window');
  const legal = getLegalResponses(state, 'player', state.pending.event, state.pending.usedCardIds);
  assert.ok(legal.some((l) => l.instance.cardId === 91));
  state = act(state, { type: 'ACTIVATE_RESPONSE', player: 'player', handInstanceId: r91.instanceId });
  state = passAllResponses(state);

  assert.equal(state.players.player.monsters[0], null);
  assert.ok(state.players.player.hand.some((c) => c.cardId === 78));
  assert.ok(state.players.player.discard.some((c) => c.cardId === 7));
  assert.equal(getCounterCount(state.players.player.spells[0]!, 'ash'), 0);
  assert.deepEqual(
    state.players.player.companhiaLeftColsThisTurn ?? [],
    [],
    'Retornar must NOT mark companhiaLeftColsThisTurn'
  );

  // Switch to player turn and verify sacrifice DOES mark leave-field
  state = passTurnTo(state, 'player');
  state.players.player.monsters[2] = mkMonster(80, 'player', 2);
  state = act(state, { type: 'VOLUNTARY_SACRIFICE', player: 'player', col: 2 });
  assert.ok((state.players.player.companhiaLeftColsThisTurn ?? []).includes(2));
});

test('§11.12 All 150 cards have unique IDs, non-empty rules, zero forbidden legacy terms, and canonical Invocação type lines', () => {
  assert.equal(CARDS.length, 150);
  const ids = new Set(CARDS.map((c) => c.id));
  assert.equal(ids.size, 150);

  const forbiddenPatterns: Array<[string, RegExp]> = [
    ['Trocar de Posição', /trocar de posição/i],
    ['Trocar Posição', /trocar posição/i],
    ['Zona de Monstro', /zona de monstro/i],
    ['invocação especial', /invocação especial/i],
    ['defensoraa typo', /defensoraa/i],
    ['um Invocação agreement', /\bum invocação\b/i],
    ['ambiguous Crescimento N', /\bcrescimento\s+\d+\b/i],
  ];

  for (let id = 1; id <= 150; id++) {
    const card = getCard(id);
    assert.ok(card, `Missing card #${id}`);
    const combined = [card.triggerText, card.effectText, card.downsideText].filter(Boolean).join(' ');
    assert.ok(card.effectText.trim().length > 0, `Card #${id} has empty effectText`);

    for (const [label, rx] of forbiddenPatterns) {
      assert.equal(
        rx.test(combined),
        false,
        `Card #${id} (${card.name}) contains forbidden legacy term "${label}": ${combined}`
      );
    }

    if (card.category === 'monster') {
      const cls = getMonsterClass(card);
      assert.ok(cls, `Invocação #${id} must have a valid class`);
      assert.equal(getCardFullTypeLine(card, false), `Invocação — ${cls}`);
      if (card.isHero) {
        assert.equal(getCardTypeLabel(card), 'Invocação · Herói');
        assert.equal(getCardFullTypeLine(card, true), `Invocação — ${cls} · Herói`);
      } else {
        assert.equal(getCardTypeLabel(card), 'Invocação');
      }
    } else {
      assert.equal(getMonsterClass(card), undefined, `Non-unit #${id} must not have a class`);
      assert.ok(!getCardFullTypeLine(card, false).includes('—'), `Non-unit #${id} must not display class dash`);
    }
  }
});

test('Editorial conciseness: total normative words remain concise across all 150 cards and zero cards exceed 60 words', () => {
  const countWords = (s?: string) => (s ? s.trim().split(/\s+/).filter(Boolean).length : 0);
  let total = 0;
  let over60 = 0;
  for (const card of CARDS) {
    const words =
      countWords(card.triggerText) +
      countWords(card.effectText) +
      countWords(card.downsideText);
    total += words;
    if (words > 60) over60++;
  }
  assert.ok(total <= 3700, `Expected <= 3700 total normative words across 150 cards, got ${total}`);
  assert.equal(over60, 0, `Expected 0 cards over 60 words, got ${over60}`);
});
