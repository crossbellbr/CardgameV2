import { getEffectiveBaseAtk, getExperimentParam } from '../balance/experimentRegistry';
import { getCard, getMonsterClass } from '../data/cards';
import {
  canControllerMoveAllies,
  canSpellBeActivated,
  clampAtk,
  columnHasAnyPermanent,
  COLUMNS,
  computeEmptyColumnDamage,
  countAlliedMonsters,
  findTransformCandidates,
  getAllPermanentTargets,
  getCombatAtk,
  getCounterCount,
  getCounterLimit,
  getCurrentAtk,
  getLegalResponses,
  getNormalAtkModifiers,
  getOpponent,
  hasNegativeAtkModifier,
  hasNormalAtkModifier,
  hasPositiveAtkModifier,
  isAdjacent,
  isColumnLockedForSummon,
  isProtectedFromEnemyMove,
  isSpellZoneLocked,
  isTransformConditionMet,
  isTreeSpell,
  MAX_PV,
  validateAction,
} from './engine';
import {
  ChoicePromptState,
  ColumnIndex,
  FieldMonster,
  GameAction,
  GameState,
  PlayerId,
  ResponseWindowState,
} from './types';

function sumNormalModValue(monster: FieldMonster): number {
  return getNormalAtkModifiers(monster).reduce((sum, m) => sum + m.value, 0);
}

/**
 * Deterministic local heuristic AI (Manual §6).
 * Uses ONLY public board information + AI's own hand. Never peeks at opponent hand or deck.
 */
export function decideAiAction(state: GameState, aiId: PlayerId = 'ai'): GameAction | null {
  if (state.outcome) return null;

  // 1. Handle Response Window if AI holds priority
  if (state.pending?.kind === 'response_window') {
    if (state.pending.priorityPlayer !== aiId) return null;
    return decideAiResponse(state, state.pending, aiId);
  }

  // 2. Handle Choice Prompt if AI must choose
  if (state.pending?.kind === 'choice') {
    if (state.pending.player !== aiId) return null;
    return decideAiChoice(state, state.pending, aiId);
  }

  // 3. Only act on AI's own turn
  if (state.activePlayer !== aiId) return null;

  if (state.phase === 'action') {
    const action = decideAiActionPhase(state, aiId);
    if (validateAction(state, action).valid) return action;
    // Deterministic safe fallback if an edge-case heuristic action was blocked
    const hasReady = state.players[aiId].monsters.some((m) => m && m.isReady && !m.hasAttackedThisTurn);
    return hasReady ? { type: 'ENTER_COMBAT', player: aiId } : { type: 'END_TURN', player: aiId };
  }

  if (state.phase === 'combat' && state.combatAwaitingDecision) {
    return decideAiCombatDecision(state, aiId);
  }

  return null;
}

function decideAiResponse(
  state: GameState,
  rw: ResponseWindowState,
  aiId: PlayerId
): GameAction {
  const legals = getLegalResponses(state, aiId, rw.event, rw.usedCardIds);
  if (legals.length === 0) return { type: 'PASS_RESPONSE', player: aiId };

  const oppId = getOpponent(aiId);
  const ps = state.players[aiId];
  const opp = state.players[oppId];

  for (const item of legals) {
    const id = item.card.id;
    // #56 Contrapeso da Forja (+2 defender combat ATK): use if it saves or flips the battle
    if (id === 56 && rw.event.attackColumn !== undefined) {
      const col = rw.event.attackColumn;
      const def = ps.monsters[col];
      const atk = opp.monsters[col];
      if (def && atk) {
        const dAtk = getCombatAtk(state, aiId, def, { activeCombat: true });
        const aAtk = getCombatAtk(state, oppId, atk, { isAttacker: true, defender: def, activeCombat: true });
        const bonus56 = getExperimentParam(state, 'c56_combat_bonus', 2);
        if (aAtk >= dAtk && dAtk + bonus56 >= aAtk) {
          return { type: 'ACTIVATE_RESPONSE', player: aiId, handInstanceId: item.instance.instanceId };
        }
      }
    }
    // #58 Véu de Cinzas (-3 attacker combat ATK on 6+): strong defensive swing
    if (id === 58 && rw.event.attackColumn !== undefined) {
      const col = rw.event.attackColumn;
      const def = ps.monsters[col];
      const atk = opp.monsters[col];
      if (def && atk) {
        const dAtk = getCombatAtk(state, aiId, def, { activeCombat: true });
        const aAtk = getCombatAtk(state, oppId, atk, { isAttacker: true, defender: def, activeCombat: true });
        const pen58 = getExperimentParam(state, 'c58_atk_penalty', 3);
        if (aAtk >= dAtk && aAtk - pen58 <= dAtk + 1) {
          return { type: 'ACTIVATE_RESPONSE', player: aiId, handInstanceId: item.instance.instanceId };
        }
      }
    }
    // #61 Instinto de Sobrevivência: save PV on empty column attack when damage >= 1
    if (id === 61 && rw.event.attackColumn !== undefined) {
      const atk = opp.monsters[rw.event.attackColumn];
      if (atk) {
        const directDmg = computeEmptyColumnDamage(
          getCombatAtk(state, oppId, atk, { isAttacker: true, defender: null, activeCombat: true })
        );
        if (directDmg >= 2) {
          return { type: 'ACTIVATE_RESPONSE', player: aiId, handInstanceId: item.instance.instanceId };
        }
        if (directDmg >= 1 && ps.pv <= 6) {
          return { type: 'ACTIVATE_RESPONSE', player: aiId, handInstanceId: item.instance.instanceId };
        }
      }
    }
    // #62 Esquiva Instintiva: use combat ATK; swap if adjacent ally wins/ties or saves high-value Hero/equipped defender
    if (id === 62 && rw.event.attackColumn !== undefined && item.swapCols?.length) {
      const col = rw.event.attackColumn;
      const def = ps.monsters[col];
      const atk = opp.monsters[col];
      if (def && atk) {
        const aAtk = getCombatAtk(state, oppId, atk, { isAttacker: true, defender: def, activeCombat: true });
        const dAtk = getCombatAtk(state, aiId, def, { isAttacker: false, activeCombat: true });
        if (aAtk > dAtk) {
          const defValue = (getCard(def.cardId).isHero ? 5 : 0) + def.attachedEquipment.length * 3 + dAtk;
          const ranked = item.swapCols
            .map((sc) => {
              const cand = ps.monsters[sc]!;
              const cAtk = getCombatAtk(state, aiId, cand, { isAttacker: false, activeCombat: true });
              const cVal = (getCard(cand.cardId).isHero ? 5 : 0) + cand.attachedEquipment.length * 3 + cAtk;
              const beatsOrTies = cAtk >= aAtk;
              const chumpSave = defValue >= cVal + 4 && cAtk >= dAtk - 1;
              const score = (beatsOrTies ? 20 + (cAtk - aAtk) : chumpSave ? 6 + (defValue - cVal) : -10);
              return { sc, score };
            })
            .sort((a, b) => b.score - a.score);
          if (ranked[0] && ranked[0].score > 0) {
            return {
              type: 'ACTIVATE_RESPONSE',
              player: aiId,
              handInstanceId: item.instance.instanceId,
              chosenSwapCol: ranked[0].sc,
            };
          }
        }
      }
    }
    // #55 Rebitagem de Emergência: block enemy move if monster has equipment or ATK >= 4
    if (id === 55 && rw.event.moveFromCol !== undefined) {
      const m = ps.monsters[rw.event.moveFromCol];
      if (m && (m.attachedEquipment.length > 0 || hasNormalAtkModifier(m) || getCurrentAtk(m, state) >= 4)) {
        return { type: 'ACTIVATE_RESPONSE', player: aiId, handInstanceId: item.instance.instanceId };
      }
    }
    // #57 Passo de Fuligem: displace enemy Hero to column facing AI's strongest monster (or away from low-ATK ally / into Terreno Instável)
    if (id === 57 && item.destCols?.length) {
      const heroAtk = rw.event.summonedCardId ? getEffectiveBaseAtk(state, rw.event.summonedCardId) : 6;
      const bestDest = item.destCols
        .slice()
        .sort((a, b) => {
          const scoreCol = (c: ColumnIndex) => {
            const ally = ps.monsters[c];
            const trap = ps.spells[c]?.cardId === 49 ? 3.5 : 0;
            if (!ally) return 2 + trap;
            const atk = getCurrentAtk(ally, state);
            if (atk >= heroAtk) return 10 + (atk - heroAtk) + trap;
            return -2 + atk * 0.25 + trap;
          };
          return scoreCol(b) - scoreCol(a);
        })[0];
      return {
        type: 'ACTIVATE_RESPONSE',
        player: aiId,
        handInstanceId: item.instance.instanceId,
        chosenDestCol: bestDest,
      };
    }
    // #59 Lastro de Basalto: cancel -2 or worse on Orun 6+, or -1 ATK when it flips combat outcome (accounting for #30 Baluarte reduction)
    if (id === 59) {
      const rawModVal = rw.event.modValue ?? 0;
      const hasBaluarte = ps.monsters.some((m) => m?.cardId === 30);
      const effModVal = hasBaluarte ? Math.min(0, rawModVal + 1) : rawModVal;
      if (effModVal === 0) continue;
      if (effModVal <= -2) {
        return { type: 'ACTIVATE_RESPONSE', player: aiId, handInstanceId: item.instance.instanceId };
      }
      if (effModVal === -1 && rw.event.modTargetInstanceId) {
        const targetCol = COLUMNS.find(
          (c) => ps.monsters[c]?.instanceId === rw.event.modTargetInstanceId
        );
        if (targetCol !== undefined) {
          const ally = ps.monsters[targetCol];
          const enemy = opp.monsters[targetCol];
          if (ally && enemy) {
            const allyIsAttacker = state.activePlayer === aiId;
            const curAllyAtk = getCombatAtk(state, aiId, ally, {
              isAttacker: allyIsAttacker,
              defender: enemy,
              activeCombat: true,
            });
            const enemyAtk = getCombatAtk(state, oppId, enemy, {
              isAttacker: !allyIsAttacker,
              defender: ally,
              activeCombat: true,
            });
            const beforeOutcome = Math.sign(curAllyAtk - enemyAtk);
            const afterOutcome = Math.sign(Math.max(0, curAllyAtk + effModVal) - enemyAtk);
            if (afterOutcome < beforeOutcome) {
              return { type: 'ACTIVATE_RESPONSE', player: aiId, handInstanceId: item.instance.instanceId };
            }
          }
        }
      }
    }
    // #60 Juramento do Monólito: preserve equipment/mods on Orun 6+, choosing the best adjacent swap matchup
    if (id === 60 && item.swapCols?.length) {
      const fromCol = rw.event.moveFromCol;
      const bestSwap =
        fromCol !== undefined
          ? item.swapCols
              .slice()
              .sort((a, b) => {
                const scoreSwap = (sc: ColumnIndex) =>
                  matchupScore(ps.monsters[sc], opp.monsters[fromCol], state) +
                  matchupScore(ps.monsters[fromCol], opp.monsters[sc], state);
                return scoreSwap(b) - scoreSwap(a);
              })[0]
          : item.swapCols[0];
      return {
        type: 'ACTIVATE_RESPONSE',
        player: aiId,
        handInstanceId: item.instance.instanceId,
        chosenSwapCol: bestSwap,
      };
    }
    // #76 Reflexo da Ninhada / #90 Interposição Leal: swap adjacent ally into unfavorable attack
    if ((id === 76 || id === 90) && rw.event.attackColumn !== undefined && item.swapCols?.length) {
      const col = rw.event.attackColumn;
      const def = ps.monsters[col];
      const atk = opp.monsters[col];
      if (def && atk) {
        const aAtk = getCombatAtk(state, oppId, atk, { isAttacker: true, defender: def, activeCombat: true });
        const dAtk = getCombatAtk(state, aiId, def, { isAttacker: false, activeCombat: true });
        if (aAtk > dAtk) {
          const ranked = item.swapCols
            .map((sc) => {
              const cand = ps.monsters[sc]!;
              const cAtk = getCombatAtk(state, aiId, cand, { isAttacker: false, activeCombat: true });
              const score = cAtk >= aAtk ? 20 + (cAtk - aAtk) : (id === 76 && getCard(def.cardId).transformTargetCardId ? cAtk - dAtk + 2 : cAtk - dAtk - 1);
              return { sc, score };
            })
            .sort((a, b) => b.score - a.score);
          if (ranked[0] && ranked[0].score > 0) {
            return {
              type: 'ACTIVATE_RESPONSE',
              player: aiId,
              handInstanceId: item.instance.instanceId,
              chosenSwapCol: ranked[0].sc,
            };
          }
        }
      }
    }
    // #77 Metamorfose Repentina: transform attacked Miríades ally (with -1 combat ATK) if it saves or upgrades decisively
    if (id === 77 && rw.event.attackColumn !== undefined) {
      const col = rw.event.attackColumn;
      const def = ps.monsters[col];
      const atk = opp.monsters[col];
      if (def && atk) {
        const targetId = getCard(def.cardId).transformTargetCardId;
        if (targetId !== undefined) {
          const bigBase = getEffectiveBaseAtk(state, targetId);
          const aAtk = getCombatAtk(state, oppId, atk, { isAttacker: true, defender: def, activeCombat: true });
          const dAtk = getCombatAtk(state, aiId, def, { isAttacker: false, activeCombat: true });
          const approxBigAtk = clampAtk(bigBase + sumNormalModValue(def) - 1);
          if (aAtk >= dAtk && approxBigAtk >= aAtk) {
            return { type: 'ACTIVATE_RESPONSE', player: aiId, handInstanceId: item.instance.instanceId };
          }
        }
      }
    }
    // #91 Chamado de Volta: always save an allied Companhia monster from enemy effect destruction
    if (id === 91) {
      return { type: 'ACTIVATE_RESPONSE', player: aiId, handInstanceId: item.instance.instanceId };
    }
    // #104 Pétalas de Proteção: boost Seiva defender near Tree (+2 combat ATK / reduce loss)
    if (id === 104 && rw.event.attackColumn !== undefined) {
      const col = rw.event.attackColumn;
      const def = ps.monsters[col];
      const atk = opp.monsters[col];
      if (def && atk) {
        const dAtk = getCombatAtk(state, aiId, def, { isAttacker: false, activeCombat: true });
        const aAtk = getCombatAtk(state, oppId, atk, { isAttacker: true, defender: def, activeCombat: true });
        if (aAtk >= dAtk && dAtk + 2 >= aAtk) {
          return { type: 'ACTIVATE_RESPONSE', player: aiId, handInstanceId: item.instance.instanceId };
        }
      }
    }
    // #105 Raiz Inabalável: cancel enemy forced Move on Seiva ally near grown Tree
    if (id === 105) {
      return { type: 'ACTIVATE_RESPONSE', player: aiId, handInstanceId: item.instance.instanceId };
    }
    // #145 Trava de Rebites / #149 Casca Ancestral: cancel enemy negative ATK mod on equipped Ferrúneos / Seiva near Tree 2+
    if (id === 145 || id === 149) {
      const modVal = rw.event.modValue ?? 0;
      if (modVal <= -2) {
        return { type: 'ACTIVATE_RESPONSE', player: aiId, handInstanceId: item.instance.instanceId };
      }
      if (modVal === -1 && rw.event.modTargetInstanceId) {
        const targetCol = COLUMNS.find(
          (c) => ps.monsters[c]?.instanceId === rw.event.modTargetInstanceId
        );
        if (targetCol !== undefined) {
          const ally = ps.monsters[targetCol];
          const enemy = opp.monsters[targetCol];
          if (ally && enemy) {
            const allyIsAttacker = state.activePlayer === aiId;
            const curAllyAtk = getCombatAtk(state, aiId, ally, {
              isAttacker: allyIsAttacker,
              defender: enemy,
              activeCombat: true,
            });
            const enemyAtk = getCombatAtk(state, oppId, enemy, {
              isAttacker: !allyIsAttacker,
              defender: ally,
              activeCombat: true,
            });
            const beforeOutcome = Math.sign(curAllyAtk - enemyAtk);
            const afterOutcome = Math.sign(Math.max(0, curAllyAtk + modVal) - enemyAtk);
            if (afterOutcome < beforeOutcome) {
              return { type: 'ACTIVATE_RESPONSE', player: aiId, handInstanceId: item.instance.instanceId };
            }
          }
        }
      }
    }
    // #146 Cinza que Amortece / #147 Reflexo da Forma Plena / #148 Guarda da Retaguarda (+2 def combat ATK)
    if ((id === 146 || id === 147 || id === 148) && rw.event.attackColumn !== undefined) {
      const col = rw.event.attackColumn;
      const def = ps.monsters[col];
      const atk = opp.monsters[col];
      if (def && atk) {
        const dAtk = getCombatAtk(state, aiId, def, { isAttacker: false, activeCombat: true });
        const aAtk = getCombatAtk(state, oppId, atk, { isAttacker: true, defender: def, activeCombat: true });
        const bonusKey = id === 146 ? 'c146_combat_bonus' : id === 147 ? 'c147_combat_bonus' : 'c148_combat_bonus';
        const bonus = getExperimentParam(state, bonusKey, 2);
        if (aAtk >= dAtk && dAtk + bonus >= aAtk) {
          return { type: 'ACTIVATE_RESPONSE', player: aiId, handInstanceId: item.instance.instanceId };
        }
      }
    }
    // #150 Guarda de Basalto (+1 def combat ATK on Orun baseAtk <= 4)
    if (id === 150 && rw.event.attackColumn !== undefined) {
      const col = rw.event.attackColumn;
      const def = ps.monsters[col];
      const atk = opp.monsters[col];
      if (def && atk) {
        const dAtk = getCombatAtk(state, aiId, def, { isAttacker: false, activeCombat: true });
        const aAtk = getCombatAtk(state, oppId, atk, { isAttacker: true, defender: def, activeCombat: true });
        const bonus150 = getExperimentParam(state, 'c150_combat_bonus', 1);
        if (aAtk >= dAtk && dAtk + bonus150 >= aAtk) {
          return { type: 'ACTIVATE_RESPONSE', player: aiId, handInstanceId: item.instance.instanceId };
        }
      }
    }
  }

  return { type: 'PASS_RESPONSE', player: aiId };
}

function decideAiChoice(
  state: GameState,
  ch: ChoicePromptState,
  aiId: PlayerId
): GameAction {
  if (ch.options.length === 0) {
    return { type: 'RESOLVE_CHOICE', player: aiId, optionId: null };
  }

  const oppId = getOpponent(aiId);
  const ps = state.players[aiId];
  const opp = state.players[oppId];

  switch (ch.effectKey) {
    case 'colosso_equip': {
      // Prefer Lâmina Rubra (#07) for +2 ATK if available, else Placa de Têmpera (#08)
      const lamina = ch.options.find((o) => o.cardId === 7);
      return { type: 'RESOLVE_CHOICE', player: aiId, optionId: (lamina ?? ch.options[0]).id };
    }
    case 'aprendiz_damage':
    case 'vibora_debuff':
    case 'falcao_column':
    case 'devorador_destroy_perm': {
      // Strictly positive optional triggers: always accept first best
      return { type: 'RESOLVE_CHOICE', player: aiId, optionId: ch.options[0].id };
    }
    case 'tita_opponent_summon_card': {
      // Pick highest base ATK eligible monster
      const best = ch.options
        .slice()
        .sort((a, b) => getEffectiveBaseAtk(state, b.cardId!) - getEffectiveBaseAtk(state, a.cardId!))[0];
      return { type: 'RESOLVE_CHOICE', player: aiId, optionId: best.id };
    }
    case 'tita_opponent_summon_col': {
      const bestCol = ch.options
        .slice()
        .sort((a, b) => {
          const ea = opp.monsters[a.col!] ? getCurrentAtk(opp.monsters[a.col!]!, state) : 0;
          const eb = opp.monsters[b.col!] ? getCurrentAtk(opp.monsters[b.col!]!, state) : 0;
          return ea - eb; // Prefer empty/weaker opposing column
        })[0];
      return { type: 'RESOLVE_CHOICE', player: aiId, optionId: bestCol.id };
    }
    case 'cao_move_target': {
      // Prioritize moving an enemy monster that has equipment or positive modifier
      const ranked = ch.options.slice().sort((a, b) => {
        const ma = opp.monsters[a.col!]!;
        const mb = opp.monsters[b.col!]!;
        const sa = ma.attachedEquipment.length * 4 + sumNormalModValue(ma) * 2;
        const sb = mb.attachedEquipment.length * 4 + sumNormalModValue(mb) * 2;
        return sb - sa;
      });
      return { type: 'RESOLVE_CHOICE', player: aiId, optionId: ranked[0].id };
    }
    case 'arauto_destroy_perm': {
      // Destroy lowest-value permanent (prefer spell without counters over Muralha/Lâmina)
      const ranked = ch.options.slice().sort((a, b) => {
        const va = a.cardId === 34 ? 10 : a.cardId === 7 ? 8 : 3;
        const vb = b.cardId === 34 ? 10 : b.cardId === 7 ? 8 : 3;
        return va - vb;
      });
      return { type: 'RESOLVE_CHOICE', player: aiId, optionId: ranked[0].id };
    }
    case 'arauto_sismico_swap':
    case 'batedor_caravana_swap': {
      // Only swap if it improves matchup score
      let bestOpt: string | null = null;
      let bestGain = 0;
      for (const o of ch.options) {
        const cA = o.col!;
        const cB = o.secondaryCol!;
        const cur = matchupScore(ps.monsters[cA], opp.monsters[cA], state) + matchupScore(ps.monsters[cB], opp.monsters[cB], state);
        const nxt = matchupScore(ps.monsters[cB], opp.monsters[cA], state) + matchupScore(ps.monsters[cA], opp.monsters[cB], state);
        if (nxt - cur > bestGain) {
          bestGain = nxt - cur;
          bestOpt = o.id;
        }
      }
      return { type: 'RESOLVE_CHOICE', player: aiId, optionId: bestOpt };
    }
    case 'rastreador_move_dest': {
      const fromCol = ch.context?.fromCol as ColumnIndex;
      const m = ps.monsters[fromCol];
      if (m && m.attachedEquipment.length > 0) {
        return { type: 'RESOLVE_CHOICE', player: aiId, optionId: null };
      }
      const oppFacing = opp.monsters[fromCol];
      if (!oppFacing) return { type: 'RESOLVE_CHOICE', player: aiId, optionId: null };
      return { type: 'RESOLVE_CHOICE', player: aiId, optionId: ch.options[0].id };
    }
    case 'coruja_order':
    case 'gralha_order': {
      // Prefer picking a monster if AI has fewer than 2 monsters on field, else higher rarity/ATK
      const needMonster = countAlliedMonsters(state, aiId) < 2;
      const score = (id: number) => {
        const c = getCard(id);
        return (
          (needMonster && c.category === 'monster' ? 6 : 0) +
          (c.category === 'monster' ? getEffectiveBaseAtk(state, id) : 3) +
          (c.isHero ? 5 : 0)
        );
      };
      const best = ch.options.slice().sort((a, b) => score(b.cardId!) - score(a.cardId!))[0];
      return { type: 'RESOLVE_CHOICE', player: aiId, optionId: best.id };
    }
    case 'transform_choice': {
      // Always prefer transforming — prefer pulling from deck to preserve hand advantage
      const fromDeck = ch.options.find((o) => o.id.includes('deck'));
      return { type: 'RESOLVE_CHOICE', player: aiId, optionId: (fromDeck ?? ch.options[0]).id };
    }
    case 'deck_peek_pick': {
      const score = (id?: number) => {
        if (!id) return 0;
        const c = getCard(id);
        return (
          (c.isHero ? 12 : 0) +
          (c.category === 'monster' ? getEffectiveBaseAtk(state, id) : 3) +
          (c.transformTargetCardId ? 4 : 0) +
          (getCounterLimit(c.id, 'growth') !== undefined ? 6 : 0)
        );
      };
      const best = ch.options.slice().sort((a, b) => score(b.cardId) - score(a.cardId))[0];
      return { type: 'RESOLVE_CHOICE', player: aiId, optionId: best.id };
    }
    case 'scry_top_one': {
      // Keep Heroes, strong monsters (ATK >= 4), or trees on top; otherwise send to bottom
      const topCardId = (ch.context?.cardId as number | undefined) ?? ch.options[0]?.cardId;
      const topCard = topCardId ? getCard(topCardId) : undefined;
      const keep =
        !topCard ||
        topCard.isHero ||
        (topCard.category === 'monster' && getEffectiveBaseAtk(state, topCard.id) >= 4) ||
        getCounterLimit(topCard.id, 'growth') !== undefined ||
        topCard.category === 'response';
      const preferred = ch.options.find((o) =>
        keep ? (o.id === 'keep' || o.id.includes('top')) : o.id.includes('bottom')
      );
      return { type: 'RESOLVE_CHOICE', player: aiId, optionId: (preferred ?? ch.options[0]).id };
    }
    case 'quimera_debuff_1':
    case 'quimera_debuff_2':
    case 'dama_lua_debuff':
    case 'arqueiro_desperta_debuff':
    case 'grifo_correntes_lock': {
      // Target strongest opposing monster
      const ranked = ch.options.slice().sort((a, b) => {
        const ma = a.col !== undefined ? opp.monsters[a.col] : null;
        const mb = b.col !== undefined ? opp.monsters[b.col] : null;
        return (mb ? getCurrentAtk(mb, state) : 0) - (ma ? getCurrentAtk(ma, state) : 0);
      });
      return { type: 'RESOLVE_CHOICE', player: aiId, optionId: ranked[0].id };
    }
    case 'quimera_swap':
    case 'grifo_carga_swap':
    case 'cavalo_bruma_swap': {
      // Swap only if it improves matchup score (or mandatory)
      let bestOpt: string | null = ch.optional ? null : ch.options[0].id;
      let bestGain = ch.optional ? 0 : -Infinity;
      for (const o of ch.options) {
        const cA = o.col;
        const cB = o.secondaryCol ?? (ch.context?.sourceCol as ColumnIndex | undefined);
        if (cA === undefined || cB === undefined) continue;
        const cur = matchupScore(ps.monsters[cA], opp.monsters[cA], state) + matchupScore(ps.monsters[cB], opp.monsters[cB], state);
        const nxt = matchupScore(ps.monsters[cB], opp.monsters[cA], state) + matchupScore(ps.monsters[cA], opp.monsters[cB], state);
        if (nxt - cur > bestGain) {
          bestGain = nxt - cur;
          bestOpt = o.id;
        }
      }
      return { type: 'RESOLVE_CHOICE', player: aiId, optionId: bestOpt };
    }
    case 'raposa_sela_move': {
      const fromCol = ch.context?.fromCol as ColumnIndex | undefined;
      if (fromCol === undefined) return { type: 'RESOLVE_CHOICE', player: aiId, optionId: ch.optional ? null : ch.options[0].id };
      const ally = ps.monsters[fromCol];
      if (!ally) return { type: 'RESOLVE_CHOICE', player: aiId, optionId: ch.optional ? null : ch.options[0].id };
      const cur = matchupScore(ally, opp.monsters[fromCol], state);
      let bestOpt: string | null = ch.optional ? null : ch.options[0].id;
      let bestGain = ch.optional ? 0.5 : -Infinity;
      for (const o of ch.options) {
        if (o.col === undefined) continue;
        const gain = matchupScore(ally, opp.monsters[o.col], state) - cur;
        if (gain > bestGain) {
          bestGain = gain;
          bestOpt = o.id;
        }
      }
      return { type: 'RESOLVE_CHOICE', player: aiId, optionId: bestOpt };
    }
    case 'domadora_buff':
    case 'patio_buff':
    case 'move_protect_ally':
    case 'combat_death_buff':
    case 'remove_neg_mod': {
      // Target strongest/most valuable allied monster
      const ranked = ch.options.slice().sort((a, b) => {
        const ma = a.col !== undefined ? ps.monsters[a.col] : null;
        const mb = b.col !== undefined ? ps.monsters[b.col] : null;
        const sa = ma ? getCurrentAtk(ma, state) + (ma.isReady ? 2 : 0) + (getCard(ma.cardId).isHero ? 4 : 0) : 0;
        const sb = mb ? getCurrentAtk(mb, state) + (mb.isReady ? 2 : 0) + (getCard(mb.cardId).isHero ? 4 : 0) : 0;
        return sb - sa;
      });
      return { type: 'RESOLVE_CHOICE', player: aiId, optionId: ranked[0].id };
    }
    case 'mestre_lacos_choice': {
      // Prefer draw when hand <= 4 and deck >= 4, otherwise buff
      const preferDraw = ps.hand.length <= 4 && ps.deck.length >= 4;
      const picked = ch.options.find((o) => (preferDraw ? o.id.includes('draw') : o.id.includes('buff')));
      return { type: 'RESOLVE_CHOICE', player: aiId, optionId: (picked ?? ch.options[0]).id };
    }
    case 'cao_rastro_take':
    case 'asobio_summon_card':
    case 'estabulo_summon':
    case 'texugo_recover': {
      const ranked = ch.options.slice().sort((a, b) => {
        const ca = a.cardId ? getCard(a.cardId) : null;
        const cb = b.cardId ? getCard(b.cardId) : null;
        const atkB = cb && cb.category === 'monster' ? getEffectiveBaseAtk(state, cb.id) : 0;
        const atkA = ca && ca.category === 'monster' ? getEffectiveBaseAtk(state, ca.id) : 0;
        return (atkB + (cb?.isHero ? 6 : 0)) - (atkA + (ca?.isHero ? 6 : 0));
      });
      return { type: 'RESOLVE_CHOICE', player: aiId, optionId: ranked[0].id };
    }
    case 'salamandra_return_eq': {
      // #85 Salamandra optionally returns an allied Equipment to hand for +1 next combat ATK; prefer keeping equipment unless weak/mandatory
      const enemyOpt = ch.options.find((o) => o.player === oppId);
      if (enemyOpt) return { type: 'RESOLVE_CHOICE', player: aiId, optionId: enemyOpt.id };
      return { type: 'RESOLVE_CHOICE', player: aiId, optionId: ch.optional ? null : ch.options[0].id };
    }
    case 'tree_growth_pick': {
      // Pick tree closest to stage 2 or 3 (below max 3)
      const ranked = ch.options.slice().sort((a, b) => {
        const sa = a.col !== undefined && ps.spells[a.col] ? getCounterCount(ps.spells[a.col]!, 'growth') : 0;
        const sb = b.col !== undefined && ps.spells[b.col] ? getCounterCount(ps.spells[b.col]!, 'growth') : 0;
        return sb - sa;
      });
      return { type: 'RESOLVE_CHOICE', player: aiId, optionId: ranked[0].id };
    }
    case 'coracao_column': {
      // Pick column with strongest ready Seiva/allied monster
      const ranked = ch.options.slice().sort((a, b) => {
        const ma = a.col !== undefined ? ps.monsters[a.col] : null;
        const mb = b.col !== undefined ? ps.monsters[b.col] : null;
        const sa = ma ? getCurrentAtk(ma, state) + (ma.isReady ? 4 : 0) : 0;
        const sb = mb ? getCurrentAtk(mb, state) + (mb.isReady ? 4 : 0) : 0;
        return sb - sa;
      });
      return { type: 'RESOLVE_CHOICE', player: aiId, optionId: ranked[0].id };
    }
    case 'recover_ferruneos_equip': {
      // Prefer #07 Lâmina Rubra for +2 ATK when allied monsters exist, else #08 Placa de Têmpera
      const lamina = ch.options.find((o) => o.cardId === 7);
      const placa = ch.options.find((o) => o.cardId === 8);
      const picked = lamina ?? placa ?? ch.options[0];
      return { type: 'RESOLVE_CHOICE', player: aiId, optionId: picked.id };
    }
    default:
      return { type: 'RESOLVE_CHOICE', player: aiId, optionId: ch.options[0].id };
  }
}

function matchupScore(
  ally: FieldMonster | null,
  enemy: FieldMonster | null,
  state?: GameState
): number {
  if (!ally && !enemy) return 0;
  if (ally && !enemy) {
    const direct = computeEmptyColumnDamage(getCurrentAtk(ally, state));
    return 1.2 + direct * 0.55;
  }
  if (!ally && enemy) {
    const risk = computeEmptyColumnDamage(getCurrentAtk(enemy, state));
    return -1.0 - risk * 0.5;
  }
  const a = getCurrentAtk(ally!, state);
  const e = getCurrentAtk(enemy!, state);
  if (a > e) return 4 + (a - e) * 0.5;
  if (a === e) return 0.5;
  return -3 - (e - a) * 0.6;
}

function decideAiActionPhase(state: GameState, aiId: PlayerId): GameAction {
  const ps = state.players[aiId];
  const oppId = getOpponent(aiId);
  const opp = state.players[oppId];

  // A. Play Oferenda de Rocha (#35) right before summoning Titã de Obsidiana (#25)
  const offering = ps.hand.find((c) => c.cardId === 35);
  if (
    offering &&
    ps.rockOfferingCharges === 0 &&
    ps.normalSummonsUsed < ps.maxNormalSummons &&
    canSpellBeActivated(state, aiId, 35).valid
  ) {
    return { type: 'ACTIVATE_SPELL', player: aiId, handInstanceId: offering.instanceId };
  }

  // B. Play Fornalha da Linha (#09) before summoning if AI plans to summon
  const furnace = ps.hand.find((c) => c.cardId === 9);
  if (furnace && canSpellBeActivated(state, aiId, 9).valid) {
    const emptyMonsterAndSpell = COLUMNS.find(
      (c) => ps.monsters[c] === null && ps.spells[c] === null && !isSpellZoneLocked(state, aiId, c)
    );
    if (emptyMonsterAndSpell !== undefined) {
      return {
        type: 'ACTIVATE_SPELL',
        player: aiId,
        handInstanceId: furnace.instanceId,
        target: { col: emptyMonsterAndSpell },
      };
    }
  }

  // C. Normal Summon if available
  if (ps.normalSummonsUsed < ps.maxNormalSummons) {
    const emptyCols = COLUMNS.filter(
      (c) => ps.monsters[c] === null && !isColumnLockedForSummon(state, aiId, c)
    );
    const monstersInHand = ps.hand.filter((c) => getCard(c.cardId).category === 'monster');

    if (emptyCols.length > 0 && monstersInHand.length > 0) {
      let bestMove: { instId: string; col: ColumnIndex; score: number } | null = null;
      for (const inst of monstersInHand) {
        const def = getCard(inst.cardId);
        // Avoid killing self with Titã de Obsidiana (#25)
        const selfPvLoss25 = getExperimentParam(state, 'c25_self_pv_loss', 2);
        if (def.id === 25 && ps.pv <= selfPvLoss25 && ps.rockOfferingCharges === 0) continue;

        const effBaseAtk = getEffectiveBaseAtk(state, def.id);
        for (const col of emptyCols) {
          let score = effBaseAtk * 2.2;
          if (def.isHero) score += 3.5;
          if (def.id === 25 && ps.rockOfferingCharges > 0) score += 6;
          if (def.id === 25 && opp.pv > 12 && countAlliedMonsters(state, aiId) === 0) score -= 1;
          if (def.id === 2 && ps.deck.length > 0) score += 2.5;
          if (def.id === 41 && ps.deck.length >= 2) score += 3;
          if (def.id === 6) {
            const hasGG = ps.monsters.some((m) => {
              if (!m) return false;
              const cls = getMonsterClass(getCard(m.cardId));
              return cls === 'Guerreiro' || cls === 'Guardião';
            });
            if (hasGG) score += 4;
          }
          if (def.id === 29) {
            const minAtk29 = getExperimentParam(state, 'c29_orun_min_base_atk', 6);
            const maxHand29 = getExperimentParam(state, 'c29_max_hand_size', 3);
            const hasOrun6 = ps.monsters.some(
              (m) => m && getCard(m.cardId).archetype === 'orun' && getEffectiveBaseAtk(state, m.cardId) >= minAtk29
            );
            if (hasOrun6 && ps.hand.length - 1 <= maxHand29) score += 4.5;
          }
          if (def.id === 127) {
            const hasFerrPerm =
              ps.spells.some((s) => s && getCard(s.cardId).archetype === 'ferruneos' && getCard(s.cardId).countsAsPermanent) ||
              ps.monsters.some((m) =>
                m?.attachedEquipment.some(
                  (eq) => getCard(eq.cardId).archetype === 'ferruneos' && getCard(eq.cardId).countsAsPermanent
                )
              );
            if (hasFerrPerm) score += 2.2;
          }
          if (def.id === 131) {
            const hasOrun5 = ps.monsters.some(
              (m) => m && getCard(m.cardId).archetype === 'orun' && getEffectiveBaseAtk(state, m.cardId) >= 5
            );
            if (hasOrun5) score += 2.0;
          }
          if (def.id === 133) {
            const adjMiriades = COLUMNS.some(
              (ac) => isAdjacent(col, ac) && ps.monsters[ac] && getCard(ps.monsters[ac]!.cardId).archetype === 'miriades'
            );
            if (adjMiriades) score += 2.8;
          }
          if (def.id === 137) {
            const hasGrowingTree = ps.spells.some((s) => {
              if (!s || !isTreeSpell(s.cardId)) return false;
              const max = getCounterLimit(s.cardId, 'growth') ?? 3;
              return getCounterCount(s, 'growth') < max;
            });
            if (hasGrowingTree) score += 3.0;
          }
          if (def.id === 38 && (col === 0 || col === 3)) score += 2;
          if (def.id === 26 && col === 3) score += 1.5; // Occupy col 4 itself before locking it
          if (ps.spells[col]?.cardId === 9) score += 2;
          if (opp.spells[col]?.cardId === 49) score -= 1.8;

          const enemy = opp.monsters[col];
          if (enemy) {
            const eAtk = getCurrentAtk(enemy, state);
            const expectedAtk = effBaseAtk + (def.id === 38 && (col === 0 || col === 3) ? 1 : 0);
            if (expectedAtk > eAtk) score += 4;
            else if (expectedAtk === eAtk) score += 0.8;
            else score -= 3.5 + (eAtk - expectedAtk) * 0.5;
          } else {
            score += 1.2;
          }

          if (!bestMove || score > bestMove.score) {
            bestMove = { instId: inst.instanceId, col, score };
          }
        }
      }

      if (bestMove) {
        return {
          type: 'NORMAL_SUMMON',
          player: aiId,
          handInstanceId: bestMove.instId,
          col: bestMove.col,
        };
      }
    }
  }

  // D. Play beneficial spells & equipment
  for (const inst of ps.hand) {
    const def = getCard(inst.cardId);
    if (def.category !== 'spell') continue;
    if (!canSpellBeActivated(state, aiId, def.id).valid) continue;

    switch (def.id) {
      case 63: {
        // Quebra-Rocha: destroy strongest enemy 6+
        const minAtk63 = getExperimentParam(state, 'c63_min_target_atk', 6);
        const targets = COLUMNS.filter((c) => opp.monsters[c] && getCurrentAtk(opp.monsters[c]!, state) >= minAtk63)
          .sort((a, b) => getCurrentAtk(opp.monsters[b]!, state) - getCurrentAtk(opp.monsters[a]!, state));
        if (targets.length > 0) {
          return { type: 'ACTIVATE_SPELL', player: aiId, handInstanceId: inst.instanceId, target: { col: targets[0] } };
        }
        break;
      }
      case 20: {
        // Fagulha de Ruptura: always deal 2
        return { type: 'ACTIVATE_SPELL', player: aiId, handInstanceId: inst.instanceId };
      }
      case 11: {
        // Reparo de Campo: use when missing >= 2 PV
        if (ps.pv <= MAX_PV - 2) {
          return { type: 'ACTIVATE_SPELL', player: aiId, handInstanceId: inst.instanceId };
        }
        break;
      }
      case 54: {
        // Fôlego do Caçador: use when missing >= heal PV
        const heal54 = getExperimentParam(state, 'c54_pv_heal', 2);
        if (ps.pv <= MAX_PV - heal54) {
          return { type: 'ACTIVATE_SPELL', player: aiId, handInstanceId: inst.instanceId };
        }
        break;
      }
      case 10: {
        // Desmontar Peça: destroy enemy perm or draw 1
        const perms = getAllPermanentTargets(state, oppId);
        if (perms.length > 0) {
          return {
            type: 'ACTIVATE_SPELL',
            player: aiId,
            handInstanceId: inst.instanceId,
            target: { col: perms[0].col, targetInstanceId: perms[0].instanceId },
          };
        }
        if (ps.deck.length >= 2) {
          return { type: 'ACTIVATE_SPELL', player: aiId, handInstanceId: inst.instanceId };
        }
        break;
      }
      case 7: {
        // Lâmina Rubra: attach to strongest ally
        const targets = COLUMNS.filter((c) => ps.monsters[c] !== null)
          .sort((a, b) => getCurrentAtk(ps.monsters[b]!, state) - getCurrentAtk(ps.monsters[a]!, state));
        if (targets.length > 0) {
          return { type: 'ACTIVATE_SPELL', player: aiId, handInstanceId: inst.instanceId, target: { col: targets[0] } };
        }
        break;
      }
      case 8:
      case 34: {
        // Placa de Têmpera / Muralha de Pedra: attach to most valuable ally
        const targets = COLUMNS.filter((c) => ps.monsters[c] !== null)
          .sort((a, b) => getCurrentAtk(ps.monsters[b]!, state) - getCurrentAtk(ps.monsters[a]!, state));
        if (targets.length > 0) {
          return { type: 'ACTIVATE_SPELL', player: aiId, handInstanceId: inst.instanceId, target: { col: targets[0] } };
        }
        break;
      }
      case 22: {
        // #22 Pira de Cinzas: avoid placing if #14 Arauto da Cinza is on board with no other disposable permanent (would be destroyed at End Phase with 0 value)
        const hasArauto = ps.monsters.some((m) => m !== null && m.cardId === 14);
        const otherPermanentCount =
          ps.spells.filter((s) => s !== null && getCard(s.cardId).countsAsPermanent).length +
          ps.monsters.reduce(
            (sum, m) =>
              sum +
              (m ? m.attachedEquipment.filter((eq) => getCard(eq.cardId).countsAsPermanent).length : 0),
            0
          );
        if (hasArauto && otherPermanentCount === 0) {
          break;
        }
        const freeCol = COLUMNS.find((c) => ps.spells[c] === null && !isSpellZoneLocked(state, aiId, c));
        if (freeCol !== undefined) {
          return { type: 'ACTIVATE_SPELL', player: aiId, handInstanceId: inst.instanceId, target: { col: freeCol } };
        }
        break;
      }
      case 49:
      case 50: {
        // Terreno Instável / Fosso de Espinhos
        const freeCol = COLUMNS.find((c) => ps.spells[c] === null && !isSpellZoneLocked(state, aiId, c));
        if (freeCol !== undefined) {
          return { type: 'ACTIVATE_SPELL', player: aiId, handInstanceId: inst.instanceId, target: { col: freeCol } };
        }
        break;
      }
      case 12: {
        // Falha de Têmpera: target enemy with positive normal ATK modifier
        const pos = COLUMNS.find((c) => {
          const m = opp.monsters[c];
          return Boolean(m && getNormalAtkModifiers(m).some((mod) => mod.value > 0));
        });
        if (pos !== undefined) {
          return { type: 'ACTIVATE_SPELL', player: aiId, handInstanceId: inst.instanceId, target: { col: pos } };
        }
        break;
      }
      case 21: {
        // Fumaça Cegante: weaken enemy facing a ready AI monster
        const col = COLUMNS.find(
          (c) => opp.monsters[c] !== null && ps.monsters[c]?.isReady
        );
        if (col !== undefined) {
          return { type: 'ACTIVATE_SPELL', player: aiId, handInstanceId: inst.instanceId, target: { col } };
        }
        break;
      }
      case 36: {
        // Fratura Tectônica: target enemy with baseAtk <= 4 and positive ATK modifier facing ready AI monster
        const maxBase36 = getExperimentParam(state, 'c36_max_base_atk', 4);
        const col = COLUMNS.find((c) => {
          const m = opp.monsters[c];
          if (!m || !ps.monsters[c]?.isReady) return false;
          if (getEffectiveBaseAtk(state, m.cardId) > maxBase36) return false;
          return hasPositiveAtkModifier(m);
        });
        if (col !== undefined) {
          return { type: 'ACTIVATE_SPELL', player: aiId, handInstanceId: inst.instanceId, target: { col } };
        }
        break;
      }
      case 51: {
        // Instinto de Matilha: buff ready Monstro ally
        const col = COLUMNS.find(
          (c) =>
            ps.monsters[c] &&
            ps.monsters[c]!.isReady &&
            getMonsterClass(getCard(ps.monsters[c]!.cardId)) === 'Monstro'
        );
        if (col !== undefined) {
          return { type: 'ACTIVATE_SPELL', player: aiId, handInstanceId: inst.instanceId, target: { col } };
        }
        break;
      }
      case 19: {
        // Rajada Repulsora: move equipped/buffed enemy monster
        const fromCol = COLUMNS.find((c) => {
          const m = opp.monsters[c];
          return (
            m &&
            !isProtectedFromEnemyMove(state, oppId, m) &&
            (m.attachedEquipment.length > 0 || sumNormalModValue(m) > 0)
          );
        });
        const destCol = COLUMNS.find((c) => opp.monsters[c] === null);
        if (fromCol !== undefined && destCol !== undefined) {
          return {
            type: 'ACTIVATE_SPELL',
            player: aiId,
            handInstanceId: inst.instanceId,
            target: { col: fromCol, destCol },
          };
        }
        break;
      }
      case 23: {
        // Vento de Brasa: Reposicionar (Swap Position) 2 allied monsters — preserves equipment & modifiers, does not trigger #49
        const occupied = COLUMNS.filter((c) => ps.monsters[c] !== null);
        if (occupied.length < 2) break;
        const scoreSwapLane = (
          ally: NonNullable<(typeof ps.monsters)[number]>,
          laneCol: ColumnIndex,
          otherCol: ColumnIndex,
          otherAlly: NonNullable<(typeof ps.monsters)[number]>
        ): number => {
          const enemy = opp.monsters[laneCol];
          let atk = ally.isReady
            ? getCombatAtk(state, aiId, ally, { isAttacker: true, defender: enemy, activeCombat: false })
            : getCurrentAtk(ally, state);
          // Account for column-positional bonuses that shift on reposition
          if (ally.cardId === 38) {
            const wasEdge = ally.column === 0 || ally.column === 3;
            const nowEdge = laneCol === 0 || laneCol === 3;
            if (nowEdge && !wasEdge) atk += 1;
            else if (!nowEdge && wasEdge) atk -= 1;
          }
          // Column aura synergies (#09 Fornalha, #102 Muda da Árvore-Mãe, #110 Ninho, #109 Serpe)
          let synergy = 0;
          if (ps.spells[laneCol]?.cardId === 9 && ally.attachedEquipment.length > 0) synergy += 0.9;
          const mudaHere =
            ps.spells[laneCol]?.cardId === 102 && getCounterCount(ps.spells[laneCol]!, 'growth') >= 1;
          if (mudaHere) synergy += 0.7;
          if (ally.cardId === 109) {
            const adjEmptyEnemy = COLUMNS.every((c) => !isAdjacent(c, laneCol) || opp.monsters[c] === null);
            if (adjEmptyEnemy) synergy += 0.8;
          }
          if (ps.spells[laneCol]?.cardId === 22 && getCard(ally.cardId).archetype === 'vigilia') synergy += 0.4;
          if (ally.cardId === 84 && getCard(otherAlly.cardId).archetype === 'companhia' && isAdjacent(laneCol, otherCol)) {
            synergy += 0.3;
          }
          const spikesLimit = 5;
          if (!enemy) {
            const direct = ally.isReady ? computeEmptyColumnDamage(atk) : 0;
            const lethal = direct > 0 && direct >= opp.pv ? 24 : 0;
            const spikesPen =
              ally.isReady && opp.spells[laneCol]?.cardId === 50 && getCurrentAtk(ally, state) <= spikesLimit ? -1.4 : 0;
            return 1.1 + direct * 1.15 + lethal + spikesPen + synergy;
          }
          const eAtk = getCurrentAtk(enemy, state);
          const readyWeight = ally.isReady ? 1.25 : 0.75;
          const heroBonus = getCard(enemy.cardId).isHero ? 2.0 : 0;
          const equipValue = ally.attachedEquipment.length * 1.35 + (getCard(ally.cardId).isHero ? 1.6 : 0);
          const wallBonus = ally.attachedEquipment.some((eq) => eq.cardId === 34) ? 2.0 : 0;
          const spikesPen =
            ally.isReady && opp.spells[laneCol]?.cardId === 50 && getCurrentAtk(ally, state) <= spikesLimit ? -1.0 : 0;
          if (atk > eAtk) return (4.8 + (atk - eAtk) * 0.65 + heroBonus) * readyWeight + spikesPen + synergy;
          if (atk === eAtk) return (0.4 + wallBonus + (getCard(enemy.cardId).isHero ? 2.6 : 0) - equipValue * 0.45) * readyWeight + spikesPen + synergy;
          return -3.4 - (eAtk - atk) * 0.8 - equipValue + wallBonus * 0.5 + synergy;
        };

        let bestSwap: { cA: ColumnIndex; cB: ColumnIndex; gain: number } | null = null;
        for (let i = 0; i < occupied.length; i++) {
          for (let j = i + 1; j < occupied.length; j++) {
            const cA = occupied[i];
            const cB = occupied[j];
            const mA = ps.monsters[cA]!;
            const mB = ps.monsters[cB]!;
            const cur = scoreSwapLane(mA, cA, cB, mB) + scoreSwapLane(mB, cB, cA, mA);
            const nxt = scoreSwapLane(mB, cA, cB, mA) + scoreSwapLane(mA, cB, cA, mB);
            const gain = nxt - cur;
            if (gain >= 2.2 && (!bestSwap || gain > bestSwap.gain)) {
              bestSwap = { cA, cB, gain };
            }
          }
        }
        if (bestSwap) {
          return {
            type: 'ACTIVATE_SPELL',
            player: aiId,
            handInstanceId: inst.instanceId,
            target: { col: bestSwap.cA, secondCol: bestSwap.cB },
          };
        }
        break;
      }
      case 52: {
        // Troca de Trilha: Move allied monster to any empty allied column (detaches equipment & persistent mods)
        const emptyCols = COLUMNS.filter((c) => ps.monsters[c] === null);
        if (emptyCols.length === 0) break;
        const spikesLimit = 5;
        let bestMove52: { fromCol: ColumnIndex; destCol: ColumnIndex; gain: number } | null = null;
        for (const fromCol of COLUMNS) {
          const ally = ps.monsters[fromCol];
          if (!ally) continue;
          const enemyFrom = opp.monsters[fromCol];
          const curAtk = getCurrentAtk(ally, state);
          const baseAfterMove = getEffectiveBaseAtk(state, ally.cardId);
          // Moving strips attached equipment and normal ATK modifiers, cleansing penalties
          const equipLoss = ally.attachedEquipment.length * 3.8;
          const modVal = sumNormalModValue(ally);
          const modDelta = modVal < 0 ? Math.abs(modVal) * 1.4 : -modVal * 1.9;
          const curCombatAtk = ally.isReady
            ? getCombatAtk(state, aiId, ally, { isAttacker: true, defender: enemyFrom, activeCombat: false })
            : curAtk;
          const curLaneScore = enemyFrom
            ? curCombatAtk > getCurrentAtk(enemyFrom, state)
              ? 4.8 + (curCombatAtk - getCurrentAtk(enemyFrom, state)) * 0.6
              : curCombatAtk === getCurrentAtk(enemyFrom, state)
                ? 0.4 + (getCard(enemyFrom.cardId).isHero ? 2.2 : 0)
                : -3.5 - (getCurrentAtk(enemyFrom, state) - curCombatAtk) * 0.85 - (getCard(ally.cardId).isHero ? 1.8 : 0)
            : 1.0 + (ally.isReady ? computeEmptyColumnDamage(curCombatAtk) * 1.15 : 0);

          const piscoUnlock =
            ally.cardId === 66 && findTransformCandidates(state, aiId, 70).length > 0 ? 5.0 : 0;

          for (const destCol of emptyCols) {
            const enemyDest = opp.monsters[destCol];
            const enemyTerrainPen = opp.spells[destCol]?.cardId === 49 ? 1 : 0;
            const loboEdge = ally.cardId === 38 && (destCol === 0 || destCol === 3) ? 1 : 0;
            const mudaBonus = COLUMNS.some((c) => {
              const sp = ps.spells[c];
              if (!sp || sp.cardId !== 102) return false;
              const gc = getCounterCount(sp, 'growth');
              return (c === destCol && gc >= 1) || (isAdjacent(c, destCol) && gc >= 3);
            })
              ? 1
              : 0;
            const projAtk = clampAtk(baseAfterMove + loboEdge - enemyTerrainPen);
            const projCombatAtk = clampAtk(projAtk + mudaBonus);
            let destScore = 0;
            if (!enemyDest) {
              const direct = ally.isReady ? computeEmptyColumnDamage(projCombatAtk) : 0;
              const lethal = direct > 0 && direct >= opp.pv ? 26 : 0;
              const spikesPen =
                ally.isReady && opp.spells[destCol]?.cardId === 50 && projAtk <= spikesLimit ? -1.4 : 0;
              // Leaving an enemy monster unblocked carries direct-damage risk
              const exposedRisk = enemyFrom ? -computeEmptyColumnDamage(getCurrentAtk(enemyFrom, state)) * 0.95 : 0;
              destScore = 1.0 + direct * 1.15 + lethal + spikesPen + exposedRisk;
            } else {
              const eDestAtk = getCurrentAtk(enemyDest, state);
              const readyW = ally.isReady ? 1.25 : 0.75;
              const heroKill = getCard(enemyDest.cardId).isHero ? 2.0 : 0;
              const spikesPen =
                ally.isReady && opp.spells[destCol]?.cardId === 50 && projAtk <= spikesLimit ? -1.0 : 0;
              if (projCombatAtk > eDestAtk) destScore = (4.8 + (projCombatAtk - eDestAtk) * 0.65 + heroKill) * readyW + spikesPen;
              else if (projCombatAtk === eDestAtk) destScore = (0.4 + heroKill) * readyW + spikesPen;
              else destScore = -3.5 - (eDestAtk - projCombatAtk) * 0.85;
            }
            const synergyDest =
              (enemyTerrainPen ? -0.9 : 0) +
              (ally.cardId === 109 && COLUMNS.every((c) => !isAdjacent(c, destCol) || opp.monsters[c] === null) ? 0.8 : 0) +
              (ps.spells[destCol]?.cardId === 22 && getCard(ally.cardId).archetype === 'vigilia' ? 0.4 : 0);
            const gain = destScore + synergyDest + modDelta + piscoUnlock - equipLoss - curLaneScore;
            if (gain >= 2.4 && (!bestMove52 || gain > bestMove52.gain)) {
              bestMove52 = { fromCol, destCol, gain };
            }
          }
        }
        if (bestMove52) {
          return {
            type: 'ACTIVATE_SPELL',
            player: aiId,
            handInstanceId: inst.instanceId,
            target: { col: bestMove52.fromCol, destCol: bestMove52.destCol },
          };
        }
        break;
      }
      case 24: {
        // Extinção de Chamas: target column where opponent has more permanents than AI
        const goodCol = COLUMNS.find((c) => {
          if (!columnHasAnyPermanent(state, c)) return false;
          const oppCnt = (opp.spells[c] ? 1 : 0) + (opp.monsters[c]?.attachedEquipment.length ?? 0);
          const aiCnt = (ps.spells[c] ? 1 : 0) + (ps.monsters[c]?.attachedEquipment.length ?? 0);
          return oppCnt > aiCnt;
        });
        if (goodCol !== undefined) {
          return { type: 'ACTIVATE_SPELL', player: aiId, handInstanceId: inst.instanceId, target: { col: goodCol } };
        }
        break;
      }
      case 33: {
        // Tremor de Terra: choose 1 column where enemy eligible (ATK <= 3, no persistent mod) outnumbers AI eligible
        const maxAtk33 = getExperimentParam(state, 'c33_max_target_atk', 3);
        let bestCol: ColumnIndex | undefined;
        let bestScore = 0;
        for (const c of COLUMNS) {
          const oppElig = opp.monsters[c] && getCurrentAtk(opp.monsters[c]!, state) <= maxAtk33 ? 1 : 0;
          const aiElig = ps.monsters[c] && getCurrentAtk(ps.monsters[c]!, state) <= maxAtk33 ? 1 : 0;
          const diff = oppElig - aiElig;
          if (diff > 0) {
            const bonus = ps.monsters[c]?.isReady ? 0.5 : 0;
            if (diff + bonus > bestScore) {
              bestScore = diff + bonus;
              bestCol = c;
            }
          }
        }
        if (bestCol !== undefined) {
          return { type: 'ACTIVATE_SPELL', player: aiId, handInstanceId: inst.instanceId, target: { col: bestCol } };
        }
        break;
      }
      case 53: {
        // Dissipar Encanto: strip positive enemy normal ATK mod
        const pos = COLUMNS.find((c) => {
          const m = opp.monsters[c];
          return Boolean(m && getNormalAtkModifiers(m).some((mod) => mod.value > 0));
        });
        if (pos !== undefined) {
          return {
            type: 'ACTIVATE_SPELL',
            player: aiId,
            handInstanceId: inst.instanceId,
            target: { targetPlayer: oppId, col: pos },
          };
        }
        break;
      }
      // --- Expansão 126: Magias & Equipamento ---
      case 74:
      case 88:
      case 102:
      case 103:
      case 110:
      case 111:
      case 119:
      case 124:
      case 125: {
        // Place permanent spells in open spell zone (for Trees #102/#103 prefer middle cols 1/2 to cover more adjacent allies)
        const prefOrder: ColumnIndex[] = def.id === 102 || def.id === 103 || def.id === 124 ? [1, 2, 0, 3] : [0, 1, 2, 3];
        const freeCol = prefOrder.find((c) => ps.spells[c] === null && !isSpellZoneLocked(state, aiId, c));
        if (freeCol !== undefined) {
          return { type: 'ACTIVATE_SPELL', player: aiId, handInstanceId: inst.instanceId, target: { col: freeCol } };
        }
        break;
      }
      case 117:
      case 126: {
        // Sela de Couro Lunar (#117) & Pólen Revigorante (#126): target strongest ally
        const targets = COLUMNS.filter((c) => ps.monsters[c] !== null)
          .sort((a, b) => getCurrentAtk(ps.monsters[b]!, state) - getCurrentAtk(ps.monsters[a]!, state));
        if (targets.length > 0) {
          return { type: 'ACTIVATE_SPELL', player: aiId, handInstanceId: inst.instanceId, target: { col: targets[0] } };
        }
        break;
      }
      case 75: {
        // Chamado da Forma: transform eligible Miríades monster immediately
        const col = COLUMNS.find((c) => {
          const m = ps.monsters[c];
          if (!m) return false;
          const d = getCard(m.cardId);
          return (
            d.archetype === 'miriades' &&
            d.transformTargetCardId !== undefined &&
            isTransformConditionMet(state, aiId, m) &&
            findTransformCandidates(state, aiId, d.transformTargetCardId).length > 0
          );
        });
        if (col !== undefined) {
          return { type: 'ACTIVATE_SPELL', player: aiId, handInstanceId: inst.instanceId, target: { col } };
        }
        break;
      }
      case 89: {
        // Assobio de Reunião: refill column vacated by Companhia ally this turn
        const col = (ps.companhiaLeftColsThisTurn ?? []).find(
          (c) => ps.monsters[c] === null && !isColumnLockedForSummon(state, aiId, c)
        );
        if (col !== undefined) {
          return { type: 'ACTIVATE_SPELL', player: aiId, handInstanceId: inst.instanceId, target: { col } };
        }
        break;
      }
      case 112: {
        // Pó das Escamas: cleanse negative ATK modifier on strongest debuffed ally
        const targets = COLUMNS.filter((c) => ps.monsters[c] && hasNegativeAtkModifier(ps.monsters[c]!))
          .sort(
            (a, b) =>
              getEffectiveBaseAtk(state, ps.monsters[b]!.cardId) -
              getEffectiveBaseAtk(state, ps.monsters[a]!.cardId)
          );
        if (targets.length > 0) {
          return { type: 'ACTIVATE_SPELL', player: aiId, handInstanceId: inst.instanceId, target: { col: targets[0] } };
        }
        break;
      }
      case 118: {
        // Laço de Amparo: place leave-field heal on ally likely to trade/die
        if (ps.pv <= MAX_PV - 2) {
          const targetCol =
            COLUMNS.find((c) => ps.monsters[c] && opp.monsters[c] && getCurrentAtk(opp.monsters[c]!, state) >= getCurrentAtk(ps.monsters[c]!, state)) ??
            COLUMNS.find((c) => ps.monsters[c] !== null);
          if (targetCol !== undefined) {
            return { type: 'ACTIVATE_SPELL', player: aiId, handInstanceId: inst.instanceId, target: { col: targetCol } };
          }
        }
        break;
      }
      // --- Expansão 150: Magias Instantâneas de Arqueiro (#139–#144) ---
      case 139:
      case 141:
      case 143: {
        return { type: 'ACTIVATE_SPELL', player: aiId, handInstanceId: inst.instanceId };
      }
      case 140: {
        // Fôlego da Última Brasa: restaura 2 PV (3 PV se Pira 2+)
        const piraMin140 = getExperimentParam(state, 'c140_pira_min_counters', 2);
        const healBase140 = getExperimentParam(state, 'c140_pv_heal_base', 2);
        const healPira140 = getExperimentParam(state, 'c140_pv_heal_pira', 3);
        const hasPira2 = ps.spells.some((s) => s?.cardId === 22 && getCounterCount(s, 'ash') >= piraMin140);
        if (ps.pv <= MAX_PV - (hasPira2 ? healPira140 : healBase140)) {
          return { type: 'ACTIVATE_SPELL', player: aiId, handInstanceId: inst.instanceId };
        }
        break;
      }
      case 142: {
        // Instinto de Adaptação: +2 ATK no próximo combate em Miríades aliada com ATK base <= 3
        const maxBase142 = getExperimentParam(state, 'c142_max_base_atk', 3);
        const bonus142 = getExperimentParam(state, 'c142_combat_bonus', 2);
        let bestCol: ColumnIndex | undefined;
        let bestGain = 0;
        for (const c of COLUMNS) {
          const ally = ps.monsters[c];
          if (!ally || !ally.isReady) continue;
          const d = getCard(ally.cardId);
          if (d.archetype !== 'miriades' || getEffectiveBaseAtk(state, ally.cardId) > maxBase142) continue;
          const enemy = opp.monsters[c];
          const curAtk = getCombatAtk(state, aiId, ally, { isAttacker: true, defender: enemy, activeCombat: false });
          let gain = 0;
          if (enemy) {
            const eAtk = getCurrentAtk(enemy, state);
            if (curAtk <= eAtk && curAtk + bonus142 > eAtk) gain = 10 + (curAtk + bonus142 - eAtk);
            else if (curAtk < eAtk && curAtk + bonus142 === eAtk) gain = 5;
            else if (curAtk > eAtk) gain = 2;
          } else {
            const dmgBefore = computeEmptyColumnDamage(curAtk);
            const dmgAfter = computeEmptyColumnDamage(clampAtk(curAtk + bonus142));
            if (dmgAfter >= opp.pv) gain = 20;
            else if (dmgAfter > dmgBefore) gain = 4;
          }
          if (gain > bestGain) {
            bestGain = gain;
            bestCol = c;
          }
        }
        if (bestCol !== undefined) {
          return { type: 'ACTIVATE_SPELL', player: aiId, handInstanceId: inst.instanceId, target: { col: bestCol } };
        }
        break;
      }
      case 144: {
        // Pulso do Dossel: -1 Crescimento de Árvore 2+ → +2 ATK no próximo combate em Seiva na mesma coluna ou adjacente
        const minTree144 = getExperimentParam(state, 'c144_tree_min_counters', 2);
        const bonus144 = getExperimentParam(state, 'c144_combat_bonus', 2);
        let bestPair: { treeCol: ColumnIndex; allyCol: ColumnIndex; gain: number } | null = null;
        for (const tc of COLUMNS) {
          const tree = ps.spells[tc];
          if (!tree || !isTreeSpell(tree.cardId)) continue;
          const treeCount = getCounterCount(tree, 'growth');
          if (treeCount < minTree144) continue;
          for (const ac of COLUMNS) {
            if (ac !== tc && !isAdjacent(tc, ac)) continue;
            const ally = ps.monsters[ac];
            if (!ally || !ally.isReady || getCard(ally.cardId).archetype !== 'seiva') continue;
            const enemy = opp.monsters[ac];
            const curAtk = getCombatAtk(state, aiId, ally, { isAttacker: true, defender: enemy, activeCombat: false });
            let gain = 0;
            if (enemy) {
              const eAtk = getCurrentAtk(enemy, state);
              const flips = curAtk <= eAtk && curAtk + bonus144 > eAtk;
              const tiesHero = curAtk < eAtk && curAtk + bonus144 === eAtk && getCard(enemy.cardId).isHero;
              if (flips) gain = 12 + (treeCount > minTree144 ? 2 : 0);
              else if (tiesHero) gain = 7;
              else if (curAtk > eAtk && treeCount >= 3) gain = 2;
            } else {
              const dmgAfter = computeEmptyColumnDamage(clampAtk(curAtk + bonus144));
              const dmgBefore = computeEmptyColumnDamage(curAtk);
              if (dmgAfter >= opp.pv && dmgAfter > dmgBefore) gain = 25;
              else if (dmgAfter > dmgBefore && treeCount >= 3) gain = 3;
            }
            if (gain > 0 && (!bestPair || gain > bestPair.gain)) {
              bestPair = { treeCol: tc, allyCol: ac, gain };
            }
          }
        }
        if (bestPair) {
          return {
            type: 'ACTIVATE_SPELL',
            player: aiId,
            handInstanceId: inst.instanceId,
            target: { col: bestPair.treeCol, secondCol: bestPair.allyCol },
          };
        }
        break;
      }
    }
  }

  // D2. #46 Raposa Astuta & #108 Cervo de Espelho: 1/turn adjacent Swap Position when it clearly improves combat matchups or unlocks lethal
  for (const col of COLUMNS) {
    const fox = ps.monsters[col];
    if (!fox || (fox.cardId !== 46 && fox.cardId !== 108) || fox.usedOncePerTurn) continue;
    let bestAdj: { targetCol: ColumnIndex; gain: number } | null = null;
    for (const adj of COLUMNS) {
      if (!isAdjacent(col, adj)) continue;
      const partner = ps.monsters[adj];
      if (!partner) continue;

      const laneValue = (ally: typeof fox, enemy: (typeof opp.monsters)[number], laneCol: ColumnIndex) => {
        const atk = ally.isReady
          ? getCombatAtk(state, aiId, ally, { isAttacker: true, defender: enemy, activeCombat: false })
          : getCurrentAtk(ally, state);
        if (!enemy) {
          const direct = ally.isReady ? computeEmptyColumnDamage(atk) : 0;
          const lethal = direct > 0 && direct >= opp.pv ? 25 : 0;
          const spikesPenalty =
            ally.isReady && opp.spells[laneCol]?.cardId === 50 && getCurrentAtk(ally, state) <= 5 ? -1.5 : 0;
          return 1.2 + direct * 1.4 + lethal + spikesPenalty;
        }
        const eAtk = getCurrentAtk(enemy, state);
        const readyWeight = ally.isReady ? 1.2 : 0.7;
        const heroBonus = getCard(enemy.cardId).isHero ? 1.5 : 0;
        const touroBonus = ally.cardId === 47 && eAtk <= 3 ? 1.2 : 0;
        const wallBonus = ally.attachedEquipment.some((eq) => eq.cardId === 34) ? 2.0 : 0;
        if (atk > eAtk) return (4.5 + (atk - eAtk) * 0.6 + heroBonus + touroBonus) * readyWeight;
        if (atk === eAtk) return (0.4 + wallBonus + (getCard(enemy.cardId).isHero ? 2.5 : 0)) * readyWeight;
        return -3.2 - (eAtk - atk) * 0.75 - ally.attachedEquipment.length * 1.2 + wallBonus * 0.5;
      };

      const cur = laneValue(fox, opp.monsters[col], col) + laneValue(partner, opp.monsters[adj], adj);
      const nxt = laneValue(partner, opp.monsters[col], col) + laneValue(fox, opp.monsters[adj], adj);
      const gain = nxt - cur;
      if (gain > 1.2 && (!bestAdj || gain > bestAdj.gain)) {
        bestAdj = { targetCol: adj, gain };
      }
    }
    if (bestAdj) {
      return {
        type: 'USE_MONSTER_ABILITY',
        player: aiId,
        col,
        targetCol: bestAdj.targetCol,
      };
    }
  }

  // E. Voluntary bonus action: sacrifice Corvo Carniceiro (#37) or Aprendiz da Bigorna (#05) when ready & safe
  if (!ps.bonusActionUsed && ps.deck.length >= 4) {
    const sacCol = COLUMNS.find((c) => {
      const m = ps.monsters[c];
      return m && m.isReady && (m.cardId === 37 || m.cardId === 5) && m.attachedEquipment.length === 0;
    });
    if (sacCol !== undefined) {
      return { type: 'VOLUNTARY_SACRIFICE', player: aiId, col: sacCol };
    }
  }

  // F. Voluntary Move: trigger #66 Pisco transform, check lethal empty-lane shift, then dodge unfavourable matchup
  if (!ps.bonusActionUsed && canControllerMoveAllies(state, aiId)) {
    // Priority 0: #66 Pisco das Fendas voluntary move to unlock transformation into #70 Grifo das Correntes
    if (findTransformCandidates(state, aiId, 70).length > 0) {
      for (const c of COLUMNS) {
        const m = ps.monsters[c];
        if (!m || m.cardId !== 66 || m.cannotVoluntaryMoveThisTurn || m.attachedEquipment.length > 0) continue;
        const adjEmpty = COLUMNS.find((d) => isAdjacent(c, d) && ps.monsters[d] === null);
        if (adjEmpty !== undefined) {
          return { type: 'VOLUNTARY_MOVE', player: aiId, fromCol: c, toCol: adjEmpty };
        }
      }
    }
    for (const c of COLUMNS) {
      const m = ps.monsters[c];
      if (!m || !m.isReady || m.cannotVoluntaryMoveThisTurn || m.attachedEquipment.length > 0 || sumNormalModValue(m) > 0) continue;
      if (!opp.monsters[c]) continue;
      const baseDirect = computeEmptyColumnDamage(getEffectiveBaseAtk(state, m.cardId));
      if (baseDirect >= opp.pv && baseDirect >= 1) {
        const openLane = COLUMNS.find((d) => isAdjacent(c, d) && ps.monsters[d] === null && !opp.monsters[d]);
        if (openLane !== undefined) {
          return { type: 'VOLUNTARY_MOVE', player: aiId, fromCol: c, toCol: openLane };
        }
      }
    }
    for (const c of COLUMNS) {
      const m = ps.monsters[c];
      const e = opp.monsters[c];
      if (!m || !e || m.cannotVoluntaryMoveThisTurn || m.attachedEquipment.length > 0 || sumNormalModValue(m) > 0) continue;
      if (getCurrentAtk(e, state) > getCurrentAtk(m, state) + 1) {
        const safer = COLUMNS.find((d) => isAdjacent(c, d) && ps.monsters[d] === null && !opp.monsters[d]);
        if (safer !== undefined) {
          return { type: 'VOLUNTARY_MOVE', player: aiId, fromCol: c, toCol: safer };
        }
      }
    }
  }

  // G. Enter Combat if any monster is ready, otherwise End Turn directly
  const hasReady = ps.monsters.some((m) => m && m.isReady && !m.hasAttackedThisTurn);
  if (hasReady) {
    return { type: 'ENTER_COMBAT', player: aiId };
  }
  return { type: 'END_TURN', player: aiId };
}

function decideAiCombatDecision(state: GameState, aiId: PlayerId): GameAction {
  const col = state.combatColumn;
  const oppId = getOpponent(aiId);
  const attacker = state.players[aiId].monsters[col];
  if (!attacker) return { type: 'SKIP_ATTACK', player: aiId, col };

  const defender = state.players[oppId].monsters[col];
  if (!defender) {
    const atkVal = getCombatAtk(state, aiId, attacker, {
      isAttacker: true,
      defender: null,
      activeCombat: true,
    });
    const dmg = computeEmptyColumnDamage(atkVal);
    // Avoid taking 1 PV from Fosso de Espinhos (#50) for 0 damage
    const hasSpikes = state.players[oppId].spells[col]?.cardId === 50 && getCurrentAtk(attacker, state) <= 5;
    if (dmg >= 1 && (!hasSpikes || dmg >= 2 || state.players[oppId].pv <= dmg)) {
      return { type: 'DECLARE_ATTACK', player: aiId, col };
    }
    return { type: 'SKIP_ATTACK', player: aiId, col };
  }

  const atkVal = getCombatAtk(state, aiId, attacker, {
    isAttacker: true,
    defender,
    activeCombat: true,
  });
  const defVal = getCombatAtk(state, oppId, defender, {
    isAttacker: false,
    activeCombat: true,
  });

  // Always attack if strictly stronger
  if (atkVal > defVal) return { type: 'DECLARE_ATTACK', player: aiId, col };
  // Trade on tie if enemy is Hero or equipped or AI is ahead in monsters
  if (atkVal === defVal) {
    const hasWall = attacker.attachedEquipment.some((e) => e.cardId === 34);
    if (
      hasWall ||
      getCard(defender.cardId).isHero ||
      defender.attachedEquipment.length > attacker.attachedEquipment.length ||
      attacker.cardId === 39
    ) {
      return { type: 'DECLARE_ATTACK', player: aiId, col };
    }
  }
  // Attack with Urso de Pedra if lethal 1 PV
  if (attacker.cardId === 39 && state.players[oppId].pv === 1 && state.players[aiId].pv > defVal - atkVal) {
    return { type: 'DECLARE_ATTACK', player: aiId, col };
  }

  return { type: 'SKIP_ATTACK', player: aiId, col };
}
