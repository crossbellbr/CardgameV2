import { getCard } from '../data/cards';
import {
  canControllerMoveAllies,
  canRecycleSpell,
  canSpellBeActivated,
  columnHasAnyPermanent,
  COLUMNS,
  countAlliedMonsters,
  getAllPermanentTargets,
  getCombatAtk,
  getCurrentAtk,
  getLegalResponses,
  getOpponent,
  isAdjacent,
  isColumnLockedForSummon,
  isProtectedFromEnemyMove,
  isSpellZoneLocked,
} from './engine';
import {
  ChoicePromptState,
  ColumnIndex,
  GameAction,
  GameState,
  PlayerId,
  ResponseWindowState,
} from './types';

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
    return decideAiActionPhase(state, aiId);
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
        if (aAtk >= dAtk && dAtk + 2 >= aAtk) {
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
        if (aAtk >= dAtk && aAtk - 3 <= dAtk + 1) {
          return { type: 'ACTIVATE_RESPONSE', player: aiId, handInstanceId: item.instance.instanceId };
        }
      }
    }
    // #61 Instinto de Sobrevivência: save PV on empty column attack when damage >= 1
    if (id === 61 && rw.event.attackColumn !== undefined) {
      const atk = opp.monsters[rw.event.attackColumn];
      if (atk && Math.floor(getCurrentAtk(atk) / 3) >= 2) {
        return { type: 'ACTIVATE_RESPONSE', player: aiId, handInstanceId: item.instance.instanceId };
      }
      if (atk && Math.floor(getCurrentAtk(atk) / 3) >= 1 && ps.pv <= 6) {
        return { type: 'ACTIVATE_RESPONSE', player: aiId, handInstanceId: item.instance.instanceId };
      }
    }
    // #62 Esquiva Instintiva: swap if an adjacent ally beats or ties the attacker while current loses
    if (id === 62 && rw.event.attackColumn !== undefined && item.swapCols?.length) {
      const col = rw.event.attackColumn;
      const def = ps.monsters[col];
      const atk = opp.monsters[col];
      if (def && atk && getCurrentAtk(atk) > getCurrentAtk(def)) {
        const bestSwap = item.swapCols
          .slice()
          .sort((a, b) => getCurrentAtk(ps.monsters[b]!) - getCurrentAtk(ps.monsters[a]!))[0];
        if (getCurrentAtk(ps.monsters[bestSwap]!) >= getCurrentAtk(atk)) {
          return {
            type: 'ACTIVATE_RESPONSE',
            player: aiId,
            handInstanceId: item.instance.instanceId,
            chosenSwapCol: bestSwap,
          };
        }
      }
    }
    // #55 Rebitagem de Emergência: block enemy move if monster has equipment or ATK >= 4
    if (id === 55 && rw.event.moveFromCol !== undefined) {
      const m = ps.monsters[rw.event.moveFromCol];
      if (m && (m.attachedEquipment.length > 0 || m.persistentModifier !== null || getCurrentAtk(m) >= 4)) {
        return { type: 'ACTIVATE_RESPONSE', player: aiId, handInstanceId: item.instance.instanceId };
      }
    }
    // #57 Passo de Fuligem: displace enemy Hero to a column facing AI's strongest monster or empty
    if (id === 57 && item.destCols?.length) {
      const bestDest = item.destCols[0];
      return {
        type: 'ACTIVATE_RESPONSE',
        player: aiId,
        handInstanceId: item.instance.instanceId,
        chosenDestCol: bestDest,
      };
    }
    // #59 Lastro de Basalto: cancel -2 or worse on Orun 6+
    if (id === 59 && (rw.event.modValue ?? 0) <= -2) {
      return { type: 'ACTIVATE_RESPONSE', player: aiId, handInstanceId: item.instance.instanceId };
    }
    // #60 Juramento do Monólito: preserve equipment/mods on Orun 6+
    if (id === 60 && item.swapCols?.length) {
      return {
        type: 'ACTIVATE_RESPONSE',
        player: aiId,
        handInstanceId: item.instance.instanceId,
        chosenSwapCol: item.swapCols[0],
      };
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
        .sort((a, b) => (getCard(b.cardId!).baseAtk ?? 0) - (getCard(a.cardId!).baseAtk ?? 0))[0];
      return { type: 'RESOLVE_CHOICE', player: aiId, optionId: best.id };
    }
    case 'tita_opponent_summon_col': {
      const bestCol = ch.options
        .slice()
        .sort((a, b) => {
          const ea = opp.monsters[a.col!] ? getCurrentAtk(opp.monsters[a.col!]!) : 0;
          const eb = opp.monsters[b.col!] ? getCurrentAtk(opp.monsters[b.col!]!) : 0;
          return ea - eb; // Prefer empty/weaker opposing column
        })[0];
      return { type: 'RESOLVE_CHOICE', player: aiId, optionId: bestCol.id };
    }
    case 'cao_move_target': {
      // Prioritize moving an enemy monster that has equipment or positive modifier
      const ranked = ch.options.slice().sort((a, b) => {
        const ma = opp.monsters[a.col!]!;
        const mb = opp.monsters[b.col!]!;
        const sa = ma.attachedEquipment.length * 4 + (ma.persistentModifier?.value ?? 0) * 2;
        const sb = mb.attachedEquipment.length * 4 + (mb.persistentModifier?.value ?? 0) * 2;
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
    case 'arauto_sismico_swap': {
      // Only swap if it improves matchup score
      let bestOpt: string | null = null;
      let bestGain = 0;
      for (const o of ch.options) {
        const cA = o.col!;
        const cB = o.secondaryCol!;
        const cur = matchupScore(ps.monsters[cA], opp.monsters[cA]) + matchupScore(ps.monsters[cB], opp.monsters[cB]);
        const nxt = matchupScore(ps.monsters[cB], opp.monsters[cA]) + matchupScore(ps.monsters[cA], opp.monsters[cB]);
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
    case 'coruja_order': {
      // Prefer picking a monster if AI has fewer than 2 monsters on field, else higher rarity/ATK
      const needMonster = countAlliedMonsters(state, aiId) < 2;
      const score = (id: number) => {
        const c = getCard(id);
        return (needMonster && c.category === 'monster' ? 6 : 0) + (c.baseAtk ?? 3) + (c.isHero ? 5 : 0);
      };
      const best = ch.options.slice().sort((a, b) => score(b.cardId!) - score(a.cardId!))[0];
      return { type: 'RESOLVE_CHOICE', player: aiId, optionId: best.id };
    }
    default:
      return { type: 'RESOLVE_CHOICE', player: aiId, optionId: ch.options[0].id };
  }
}

function matchupScore(
  ally: { cardId: number; persistentModifier: { value: number } | null } | null,
  enemy: { cardId: number; persistentModifier: { value: number } | null } | null
): number {
  if (!ally && !enemy) return 0;
  if (ally && !enemy) return 1.5;
  if (!ally && enemy) return -1;
  const a = Math.max(0, (getCard(ally!.cardId).baseAtk ?? 0) + (ally!.persistentModifier?.value ?? 0));
  const e = Math.max(0, (getCard(enemy!.cardId).baseAtk ?? 0) + (enemy!.persistentModifier?.value ?? 0));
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
        if (def.id === 25 && ps.pv <= 2 && ps.rockOfferingCharges === 0) continue;

        for (const col of emptyCols) {
          let score = (def.baseAtk ?? 0) * 2.2;
          if (def.isHero) score += 3.5;
          if (def.id === 25 && ps.rockOfferingCharges > 0) score += 6;
          if (def.id === 25 && opp.pv > 12 && countAlliedMonsters(state, aiId) === 0) score -= 1;
          if (def.id === 2 && ps.deck.length > 0) score += 2.5;
          if (def.id === 41 && ps.deck.length >= 2) score += 3;
          if (def.id === 6) {
            const hasGG = ps.monsters.some((m) => m && ['Guerreiro', 'Guardião'].includes(getCard(m.cardId).cardClass));
            if (hasGG) score += 4;
          }
          if (def.id === 29) {
            const hasOrun5 = ps.monsters.some((m) => m && getCard(m.cardId).archetype === 'orun' && (getCard(m.cardId).baseAtk ?? 0) >= 5);
            if (hasOrun5) score += 4.5;
          }
          if (def.id === 38 && (col === 0 || col === 3)) score += 2;
          if (def.id === 26 && col === 3) score += 1.5; // Occupy col 4 itself before locking it
          if (ps.spells[col]?.cardId === 9) score += 2;
          if (ps.spells[col]?.cardId === 49 || opp.spells[col]?.cardId === 49) score -= 1.8;

          const enemy = opp.monsters[col];
          if (enemy) {
            const eAtk = getCurrentAtk(enemy);
            const expectedAtk = (def.baseAtk ?? 0) + (def.id === 38 && (col === 0 || col === 3) ? 1 : 0);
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
        const targets = COLUMNS.filter((c) => opp.monsters[c] && getCurrentAtk(opp.monsters[c]!) >= 6)
          .sort((a, b) => getCurrentAtk(opp.monsters[b]!) - getCurrentAtk(opp.monsters[a]!));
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
        if (ps.pv <= 18) {
          return { type: 'ACTIVATE_SPELL', player: aiId, handInstanceId: inst.instanceId };
        }
        break;
      }
      case 54: {
        // Fôlego do Caçador: use when missing >= 2 PV
        if (ps.pv <= 18) {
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
        // Lâmina Rubra: attach to strongest ready/unmodified ally (skip if Vigia das Cinzas is alone? still +2 > +1)
        const targets = COLUMNS.filter((c) => ps.monsters[c] && ps.monsters[c]!.persistentModifier === null)
          .sort((a, b) => getCurrentAtk(ps.monsters[b]!) - getCurrentAtk(ps.monsters[a]!));
        if (targets.length > 0) {
          return { type: 'ACTIVATE_SPELL', player: aiId, handInstanceId: inst.instanceId, target: { col: targets[0] } };
        }
        break;
      }
      case 8:
      case 34: {
        // Placa de Têmpera / Muralha de Pedra: attach to most valuable ally
        const targets = COLUMNS.filter((c) => ps.monsters[c] !== null)
          .sort((a, b) => getCurrentAtk(ps.monsters[b]!) - getCurrentAtk(ps.monsters[a]!));
        if (targets.length > 0) {
          return { type: 'ACTIVATE_SPELL', player: aiId, handInstanceId: inst.instanceId, target: { col: targets[0] } };
        }
        break;
      }
      case 22:
      case 49:
      case 50: {
        // Pira de Cinzas / Terreno Instável / Fosso de Espinhos (avoid placing if Arauto is about to eat it immediately with 0 value unless no choice)
        const freeCol = COLUMNS.find((c) => ps.spells[c] === null && !isSpellZoneLocked(state, aiId, c));
        if (freeCol !== undefined) {
          return { type: 'ACTIVATE_SPELL', player: aiId, handInstanceId: inst.instanceId, target: { col: freeCol } };
        }
        break;
      }
      case 12: {
        // Falha de Têmpera: target enemy with positive persistent mod
        const pos = COLUMNS.find(
          (c) => opp.monsters[c]?.persistentModifier && opp.monsters[c]!.persistentModifier!.value > 0
        );
        if (pos !== undefined) {
          return { type: 'ACTIVATE_SPELL', player: aiId, handInstanceId: inst.instanceId, target: { col: pos } };
        }
        break;
      }
      case 21: {
        // Fumaça Cegante: weaken enemy facing a ready AI monster
        const col = COLUMNS.find(
          (c) =>
            opp.monsters[c] &&
            opp.monsters[c]!.persistentModifier === null &&
            ps.monsters[c]?.isReady
        );
        if (col !== undefined) {
          return { type: 'ACTIVATE_SPELL', player: aiId, handInstanceId: inst.instanceId, target: { col } };
        }
        break;
      }
      case 36: {
        // Fratura Tectônica: target enemy facing ready AI monster
        const col = COLUMNS.find(
          (c) =>
            opp.monsters[c] &&
            opp.monsters[c]!.persistentModifier &&
            opp.monsters[c]!.persistentModifier!.value > 0 &&
            ps.monsters[c]?.isReady
        );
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
            getCard(ps.monsters[c]!.cardId).cardClass === 'Monstro' &&
            ps.monsters[c]!.persistentModifier === null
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
            (m.attachedEquipment.length > 0 || (m.persistentModifier?.value ?? 0) > 0)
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
        // Tremor de Terra: only if affects more enemy monsters than allied ones
        const enemyHit = COLUMNS.filter(
          (c) => opp.monsters[c] && getCurrentAtk(opp.monsters[c]!) <= 3 && !opp.monsters[c]!.persistentModifier
        ).length;
        const aiHit = COLUMNS.filter(
          (c) => ps.monsters[c] && getCurrentAtk(ps.monsters[c]!) <= 3 && !ps.monsters[c]!.persistentModifier
        ).length;
        if (enemyHit > aiHit) {
          return { type: 'ACTIVATE_SPELL', player: aiId, handInstanceId: inst.instanceId };
        }
        break;
      }
      case 53: {
        // Dissipar Encanto: strip positive enemy mod
        const pos = COLUMNS.find(
          (c) => opp.monsters[c]?.persistentModifier && opp.monsters[c]!.persistentModifier!.value > 0
        );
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

  // F. Voluntary Move to dodge a lethal counter-matchup (only if unequipped)
  if (!ps.bonusActionUsed && canControllerMoveAllies(state, aiId)) {
    for (const c of COLUMNS) {
      const m = ps.monsters[c];
      const e = opp.monsters[c];
      if (!m || !e || m.attachedEquipment.length > 0 || (m.persistentModifier?.value ?? 0) > 0) continue;
      if (getCurrentAtk(e) > getCurrentAtk(m) + 1) {
        const safer = COLUMNS.find((d) => isAdjacent(c, d) && ps.monsters[d] === null && !opp.monsters[d]);
        if (safer !== undefined) {
          return { type: 'VOLUNTARY_MOVE', player: aiId, fromCol: c, toCol: safer };
        }
      }
    }
  }

  // G. Reciclagem on dead instant spell if hand has room and deck > 5
  if (!ps.recycledThisTurn && ps.deck.length > 8) {
    const recyclable = ps.hand.find((c) => canRecycleSpell(state, aiId, c.instanceId).valid);
    if (recyclable) {
      return { type: 'RECYCLE_SPELL', player: aiId, handInstanceId: recyclable.instanceId };
    }
  }

  // H. Enter Combat if any monster is ready, otherwise End Turn directly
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
    const dmg = Math.floor(atkVal / 3);
    // Avoid taking 1 PV from Fosso de Espinhos (#50) for 0 damage
    const hasSpikes = state.players[oppId].spells[col]?.cardId === 50 && getCurrentAtk(attacker) <= 4;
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
