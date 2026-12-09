import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { getCard } from '../data/cards';
import { BUILTIN_CARD_ART_COUNT, DUELIST_PORTRAITS } from '../data/assets';
import * as engine from './engine';
import {
  createMatch,
  dispatchAction,
  getCombatAtk,
  getCurrentAtk,
  validateAction,
} from './engine';
import { decideAiAction } from './ai';
import { setCounterCount } from './counters';
import type { ColumnIndex, FieldMonster, FieldSpell, GameAction, GameState, PlayerId } from './types';
import {
  BATTLEFIELD_ROWS,
  ZONE_COLUMN_ORDER,
  ZONE_SLIDE_DISTANCE_PX,
  ZONE_STAGGER_MS,
  computeHandArcTransform,
  getBattleIntroTimings,
  getDeckStackLayerCount,
  getPvChangeTier,
  getZoneAssemblySlotMeta,
  resolveActiveSide,
} from '../components/duel/arenaMotion';
import {
  AppScreen,
  SCREEN_TRANSITION_LABELS,
  getScreenTransitionDurations,
} from '../components/ScreenTransitionOverlay';

const ROOT = process.cwd();

let seq = 0;

function makeMatch(seed = 9101, first: PlayerId = 'player'): GameState {
  const filler = Array.from({ length: 30 }, () => 5);
  return createMatch({
    playerDeck: filler,
    aiDeck: filler,
    playerDeckName: 'Teste Jogador',
    aiDeckName: 'Teste Oponente',
    seed,
    forceFirstPlayer: first,
  });
}

function forceHand(state: GameState, who: PlayerId, cardIds: number[]): void {
  state.players[who].hand = cardIds.map((cardId) => ({
    instanceId: `rux-${who}-${cardId}-${++seq}`,
    cardId,
    ownerId: who,
    controllerId: who,
  }));
}

function handId(state: GameState, who: PlayerId, cardId: number): string {
  const found = state.players[who].hand.find((c) => c.cardId === cardId);
  assert.ok(found, `Card #${cardId} not found in ${who} hand`);
  return found.instanceId;
}

function mkMonster(cardId: number, owner: PlayerId, column: ColumnIndex, isReady = false): FieldMonster {
  return {
    instanceId: `rux-m-${owner}-${cardId}-${++seq}`,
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
    instanceId: `rux-s-${owner}-${cardId}-${++seq}`,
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

function act(state: GameState, action: GameAction): GameState {
  const v = validateAction(state, action);
  assert.equal(v.valid, true, `Expected valid action ${action.type}, got: ${v.reason}`);
  return dispatchAction(state, action).state;
}

// ---------------------------------------------------------------------------
// 1. Balanceamento direcionado (9 cartas) + preservação das cartas fora do escopo
// ---------------------------------------------------------------------------

test('balance patch baseAtk updates (#84, #16, #17, #40), Hero min 7 (#1), and untouched controls', () => {
  assert.equal(getCard(1).baseAtk, 7, '#1 Colosso da Bigorna preserves minimum Hero baseAtk 7');
  assert.equal(getCard(84).baseAtk, 5, '#84 Grifo de Carga: 6 -> 5');
  assert.equal(getCard(16).baseAtk, 4, '#16 Piromante da Fenda: 3 -> 4');
  assert.equal(getCard(17).baseAtk, 4, '#17 Rastreador de Brasas: 3 -> 4');
  assert.equal(getCard(40).baseAtk, 4, '#40 Víbora da Fenda: 3 -> 4');
  // Untouched hero sanity check
  assert.equal(getCard(14).baseAtk, 7, '#14 Arauto da Cinza stays untouched');
});

test('#22 Pira de Cinzas consumes itself at 2 counters and deals 2 PV damage', () => {
  let s = makeMatch(9201, 'player');
  s.players.player.monsters[0] = mkMonster(47, 'player', 0, true); // 5 ATK
  s.players.player.spells[0] = mkSpell(22, 'player', 0, 1); // 1 counter already
  s.players.ai.monsters[0] = mkMonster(5, 'ai', 0, true); // 2 ATK
  forceHand(s, 'player', []);
  forceHand(s, 'ai', []);

  s = act(s, { type: 'ENTER_COMBAT', player: 'player' });
  s = act(s, { type: 'DECLARE_ATTACK', player: 'player', col: 0 });

  // Combat diff 5 - 2 = 3 PV; #47 Touro adds 1 PV vs ATK <= 3; Pira reaches 2 counters -> discard & +2 PV = 6 total
  assert.equal(s.players.player.spells[0], null, 'Pira consumed upon reaching 2 counters');
  assert.ok(
    s.players.player.discard.some((c) => c.cardId === 22),
    'Pira sent to controller discard'
  );
  assert.equal(s.players.ai.pv, 34, '40 - 3 combat diff - 1 Touro bonus - 2 Pira detonation = 34');
});

test('#49 Terreno Instável penalizes ONLY enemy Invocations entering/moving into column', () => {
  let s = makeMatch(9202, 'player');
  s.players.player.spells[1] = mkSpell(49, 'player', 1);
  // Friendly summon into column 1: NO penalty
  forceHand(s, 'player', [38]); // Lobo 4 ATK
  s = act(s, { type: 'NORMAL_SUMMON', player: 'player', handInstanceId: handId(s, 'player', 38), col: 1 });
  assert.equal(getCurrentAtk(s.players.player.monsters[1]!), 4, 'Allied monster entering own #49 takes NO penalty');

  // Friendly move into column 1: NO penalty
  s.players.player.monsters[1] = null;
  s.players.player.monsters[0] = mkMonster(38, 'player', 0, true);
  s = act(s, { type: 'VOLUNTARY_MOVE', player: 'player', fromCol: 0, toCol: 1 });
  assert.equal(getCurrentAtk(s.players.player.monsters[1]!), 4, 'Allied monster moving into own #49 takes NO penalty');

  // Enemy summon into column 1: penalized (-1 ATK)
  s = act(s, { type: 'END_TURN', player: 'player' });
  forceHand(s, 'ai', [38]); // 4 ATK
  s = act(s, { type: 'NORMAL_SUMMON', player: 'ai', handInstanceId: handId(s, 'ai', 38), col: 1 });
  assert.equal(getCurrentAtk(s.players.ai.monsters[1]!), 3, 'Enemy monster entering #49 loses 1 ATK');

  // Enemy move into column 1: penalized (-1 ATK)
  s.players.ai.monsters[1] = null;
  s.players.ai.monsters[2] = mkMonster(38, 'ai', 2, true);
  s = act(s, { type: 'VOLUNTARY_MOVE', player: 'ai', fromCol: 2, toCol: 1 });
  assert.equal(getCurrentAtk(s.players.ai.monsters[1]!), 3, 'Enemy monster moving into #49 loses 1 ATK');
});

test('#50 Fosso de Espinhos deals 1 PV to enemy attacker with ATK <= 5 and NOT ATK 6', () => {
  // ATK 5 attacker into empty column with #50 Fosso -> AI loses 1 PV
  let s5 = makeMatch(9203, 'ai');
  s5.players.player.spells[0] = mkSpell(50, 'player', 0);
  s5.players.ai.monsters[0] = mkMonster(47, 'ai', 0, true); // Touro 5 ATK
  forceHand(s5, 'player', []);
  forceHand(s5, 'ai', []);
  s5 = act(s5, { type: 'ENTER_COMBAT', player: 'ai' });
  s5 = act(s5, { type: 'DECLARE_ATTACK', player: 'ai', col: 0 });
  assert.equal(s5.players.ai.pv, 39, '#50 penalizes ATK 5 attacker controller by 1 PV');

  // ATK 6 attacker into empty column with #50 Fosso -> AI loses 0 PV
  let s6 = makeMatch(9204, 'ai');
  s6.players.player.spells[0] = mkSpell(50, 'player', 0);
  s6.players.ai.monsters[0] = mkMonster(1, 'ai', 0, true); // Colosso 6 ATK
  forceHand(s6, 'player', []);
  forceHand(s6, 'ai', []);
  s6 = act(s6, { type: 'ENTER_COMBAT', player: 'ai' });
  s6 = act(s6, { type: 'DECLARE_ATTACK', player: 'ai', col: 0 });
  assert.equal(s6.players.ai.pv, 40, '#50 does NOT penalize ATK 6 attacker controller');
});

test('#102 Muda da Árvore-Mãe grants +1 same column at 1+ and adjacent ONLY at 3+ counters', () => {
  const s = makeMatch(9205, 'player');
  s.players.player.monsters[1] = mkMonster(5, 'player', 1, true); // same col, base 2
  s.players.player.monsters[0] = mkMonster(5, 'player', 0, true); // adjacent col, base 2
  s.players.player.monsters[3] = mkMonster(5, 'player', 3, true); // non-adjacent col, base 2
  const combatCtx = { activeCombat: true, isAttacker: true };

  s.players.player.spells[1] = mkSpell(102, 'player', 1, 1);
  assert.equal(getCombatAtk(s, 'player', s.players.player.monsters[1]!, combatCtx), 3, '1 counter: +1 same col');
  assert.equal(getCombatAtk(s, 'player', s.players.player.monsters[0]!, combatCtx), 2, '1 counter: +0 adjacent');

  s.players.player.spells[1] = mkSpell(102, 'player', 1, 2);
  assert.equal(getCombatAtk(s, 'player', s.players.player.monsters[1]!, combatCtx), 3, '2 counters: +1 same col');
  assert.equal(getCombatAtk(s, 'player', s.players.player.monsters[0]!, combatCtx), 2, '2 counters: still +0 adjacent (moved to 3)');

  s.players.player.spells[1] = mkSpell(102, 'player', 1, 3);
  assert.equal(getCombatAtk(s, 'player', s.players.player.monsters[1]!, combatCtx), 3, '3 counters: +1 same col');
  assert.equal(getCombatAtk(s, 'player', s.players.player.monsters[0]!, combatCtx), 3, '3 counters: +1 adjacent');
  assert.equal(getCombatAtk(s, 'player', s.players.player.monsters[3]!, combatCtx), 2, '3 counters: +0 non-adjacent');
});

// ---------------------------------------------------------------------------
// 2. Correções de IA (#59, #23, #52)
// ---------------------------------------------------------------------------

test('AI fixes: #59 Lastro checks #30 Baluarte in ps.monsters; #23 and #52 execute tactical moves', () => {
  // #59 Lastro de Basalto when #30 Baluarte is on AI monster zone defending against enemy
  const s59 = makeMatch(9210, 'ai');
  s59.players.ai.monsters[0] = mkMonster(30, 'ai', 0, true); // Baluarte in monsters (NOT spells)
  s59.players.player.monsters[0] = mkMonster(47, 'player', 0, true);
  forceHand(s59, 'ai', [59]);
  const a59 = decideAiAction(s59, 'ai');
  assert.ok(a59 !== null, 'AI produces an action with #59 + #30 on monster row');
  assert.ok(validateAction(s59, a59).valid, 'AI chooses valid action with #59 + #30 on monster row');

  // #23 Vento de Brasa: reposition two allied monsters to turn losing matchups into winning ones
  const s23 = makeMatch(9211, 'ai');
  s23.players.ai.monsters[0] = mkMonster(38, 'ai', 0, true); // 4 ATK facing 5 ATK (losing)
  s23.players.ai.monsters[1] = mkMonster(1, 'ai', 1, true); // 6 ATK facing 2 ATK (overkill)
  s23.players.player.monsters[0] = mkMonster(47, 'player', 0, true); // 5 ATK
  s23.players.player.monsters[1] = mkMonster(5, 'player', 1, true); // 2 ATK
  s23.players.ai.normalSummonsUsed = s23.players.ai.maxNormalSummons;
  s23.players.ai.bonusActionUsed = true;
  forceHand(s23, 'ai', [23]);
  const a23 = decideAiAction(s23, 'ai');
  assert.ok(a23 !== null, 'AI returns non-null action for #23');
  assert.equal(a23.type, 'ACTIVATE_SPELL', 'AI activates #23 Vento de Brasa to swap allied monsters favorably');
  assert.equal(validateAction(s23, a23).valid, true);

  // #52 Troca de Trilha: move allied monster from losing lane to empty winning lane
  const s52 = makeMatch(9212, 'ai');
  s52.players.ai.monsters[0] = mkMonster(38, 'ai', 0, true); // 4 ATK facing 6 ATK (losing)
  s52.players.player.monsters[0] = mkMonster(1, 'player', 0, true); // 6 ATK
  s52.players.player.monsters[3] = mkMonster(5, 'player', 3, true); // 2 ATK across empty col 3
  s52.players.ai.normalSummonsUsed = s52.players.ai.maxNormalSummons;
  s52.players.ai.bonusActionUsed = true;
  forceHand(s52, 'ai', [52]);
  const a52 = decideAiAction(s52, 'ai');
  assert.ok(a52 !== null, 'AI returns non-null action for #52');
  assert.equal(a52.type, 'ACTIVATE_SPELL', 'AI activates #52 Troca de Trilha to move into favorable empty lane');
  assert.equal(validateAction(s52, a52).valid, true);
});

// ---------------------------------------------------------------------------
// 3. Remoção completa da reciclagem genérica (§15)
// ---------------------------------------------------------------------------

test('generic RECYCLE_SPELL is completely removed from engine exports, state, and validator', () => {
  assert.equal('canRecycleSpell' in engine, false, 'canRecycleSpell export must not exist');
  const s = makeMatch(9220, 'player');
  assert.equal('recycledThisTurn' in s.players.player, false, 'player.recycledThisTurn removed');
  assert.equal('recycledThisTurn' in s.players.ai, false, 'ai.recycledThisTurn removed');

  s.players.player.spells[0] = mkSpell(9, 'player', 0);
  const badAction = { type: 'RECYCLE_SPELL', player: 'player', col: 0 } as unknown as GameAction;
  const v = validateAction(s, badAction);
  assert.equal(v.valid, false, 'RECYCLE_SPELL must be rejected by validateAction');
});

// ---------------------------------------------------------------------------
// 4. Transições globais de tela (§3)
// ---------------------------------------------------------------------------

test('screen transitions cover all 12 AppScreen labels, timings, and App.tsx navigation', () => {
  const expectedLabels: Record<AppScreen, string> = {
    prologue: 'Crônicas da Estrela Oca',
    title: 'Santuário da Estrela Oca',
    duel: 'Preparando o Duelo',
    roguelike: 'Iniciando Jornada',
    collection: 'Abrindo Coleção',
    packs: 'Preparando Pacotes',
    art_studio: 'Oficina de Artes',
    tutorial: 'Consultando o Tomo',
    history: 'Abrindo Crônicas',
    settings: 'Configurações',
    fx_lab: 'Laboratório Visual',
    balance_lab: 'Laboratório de Balanceamento',
  };

  assert.deepEqual(SCREEN_TRANSITION_LABELS, expectedLabels);
  assert.equal(Object.keys(SCREEN_TRANSITION_LABELS).length, 12);

  const normal = getScreenTransitionDurations(false);
  assert.ok(normal.holdMs >= 1300, `holdMs ${normal.holdMs} should be >= 1300ms`);
  assert.ok(normal.totalMs >= 1600, `totalMs ${normal.totalMs} should be >= 1600ms`);
  assert.equal(normal.exitMs + normal.holdMs + normal.enterMs, normal.totalMs);

  const reduced = getScreenTransitionDurations(true);
  assert.ok(reduced.totalMs < normal.totalMs, 'reducedMotion transition must be shorter');

  const appSource = fs.readFileSync(path.join(ROOT, 'src/App.tsx'), 'utf8');
  assert.ok(appSource.includes('navigateToScreen'), 'App.tsx defines/uses navigateToScreen');
  assert.ok(appSource.includes('ScreenTransitionOverlay'), 'App.tsx mounts ScreenTransitionOverlay');
  assert.ok(appSource.includes('globalTransitionActive'), 'App.tsx passes globalTransitionActive to DuelArena');
});

// ---------------------------------------------------------------------------
// 5. Intro de batalha & helpers de movimento (§5, §7, §8, §9, §10)
// ---------------------------------------------------------------------------

test('battle intro zone assembly follows 4x4 outer-to-inner order with exact stagger & offsets', () => {
  assert.deepEqual(ZONE_COLUMN_ORDER, [0, 3, 1, 2]);
  assert.equal(ZONE_STAGGER_MS, 85);
  assert.equal(ZONE_SLIDE_DISTANCE_PX, 45);

  const seen = new Set<number>();
  for (const row of BATTLEFIELD_ROWS) {
    for (const col of [0, 1, 2, 3] as ColumnIndex[]) {
      const meta = getZoneAssemblySlotMeta(row, col);
      seen.add(meta.stepIndex);
      assert.equal(meta.delayMs, meta.stepIndex * 85);
      assert.equal(meta.offsetX, col <= 1 ? -45 : 45);
    }
  }
  assert.equal(seen.size, 16);
  for (let i = 0; i < 16; i++) {
    assert.ok(seen.has(i), `Missing stepIndex ${i}`);
  }

  const timings = getBattleIntroTimings(false);
  assert.equal(timings.labelDelayMs, 300);
  assert.ok(timings.versusHoldMs >= 2200, `versusHoldMs ${timings.versusHoldMs} should be >= 2200ms`);
  const reducedTimings = getBattleIntroTimings(true);
  assert.ok(reducedTimings.assemblingMs < timings.assemblingMs);
});

test('hand arc clamp <= 20px across 1..14 cards for both sides, PV tiers, stack layers, active side', () => {
  for (const side of ['player', 'ai'] as PlayerId[]) {
    for (let total = 1; total <= 14; total++) {
      for (let i = 0; i < total; i++) {
        const t = computeHandArcTransform(i, total, side);
        assert.ok(
          Math.abs(t.baseArcY) <= 20,
          `${side} hand total=${total} idx=${i} baseArcY=${t.baseArcY} exceeds 20px`
        );
      }
    }
  }
  // Selected / hovered / AI telegraphed lifts
  assert.equal(computeHandArcTransform(2, 6, 'player', { isSelected: true }).offsetY, -22);
  assert.ok(computeHandArcTransform(2, 6, 'player', { isHovered: true }).offsetY <= -10);
  assert.equal(computeHandArcTransform(2, 6, 'ai', { isAiTelegraphed: true }).offsetY, 22);

  // PV change tiers
  assert.equal(getPvChangeTier(2), 'heal');
  assert.equal(getPvChangeTier(-1), 'light');
  assert.equal(getPvChangeTier(-2), 'light');
  assert.equal(getPvChangeTier(-3), 'medium');
  assert.equal(getPvChangeTier(-5), 'medium');
  assert.equal(getPvChangeTier(-6), 'heavy');
  assert.equal(getPvChangeTier(-9), 'heavy');

  // Physical stack layers
  assert.equal(getDeckStackLayerCount(0), 0);
  assert.equal(getDeckStackLayerCount(1), 1);
  assert.equal(getDeckStackLayerCount(30), 6);

  // resolveActiveSide across active turn, response_window, choice
  const s = makeMatch(9230, 'player');
  assert.equal(resolveActiveSide(s), 'player');
  s.pending = {
    kind: 'response_window',
    priorityPlayer: 'ai',
  } as GameState['pending'];
  assert.equal(resolveActiveSide(s), 'ai');
  s.pending = {
    kind: 'choice',
    player: 'ai',
  } as GameState['pending'];
  assert.equal(resolveActiveSide(s), 'ai');
});

// ---------------------------------------------------------------------------
// 6. Retratos transparentes RGBA PNG dos duelistas (§4)
// ---------------------------------------------------------------------------

test('duelist portraits are genuine RGBA PNGs kept strictly separate from 150 painted cards', () => {
  assert.equal(BUILTIN_CARD_ART_COUNT, 150, 'Official painted card count covers all 150 cards');
  assert.equal(DUELIST_PORTRAITS.player, '/src/assets/images/duelist_player_portrait.png');
  assert.equal(DUELIST_PORTRAITS.ai, '/src/assets/images/duelist_opponent_portrait.png');

  const pngSig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  for (const rel of [
    'src/assets/images/duelist_player_portrait.png',
    'src/assets/images/duelist_opponent_portrait.png',
  ]) {
    const abs = path.join(ROOT, rel);
    assert.ok(fs.existsSync(abs), `Portrait missing: ${rel}`);
    const buf = fs.readFileSync(abs);
    assert.ok(buf.length > 10_000, `Portrait unexpectedly small: ${rel}`);
    assert.equal(buf.subarray(0, 8).equals(pngSig), true, `Valid PNG signature for ${rel}`);
    const ihdrType = buf.subarray(12, 16).toString('ascii');
    assert.equal(ihdrType, 'IHDR', `IHDR chunk first for ${rel}`);
    const colorType = buf[25];
    assert.equal(colorType, 6, `IHDR color type must be 6 (RGBA with alpha) for ${rel}, got ${colorType}`);
  }
});
