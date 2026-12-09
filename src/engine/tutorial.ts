import { CARDS } from '../data/cards';
import { createMatch, dispatchAction } from './engine';
import { CardInstance, GameAction, GameState, PlayerId } from './types';

export type TutorialTopicId =
  | 'objective_pv'
  | 'zones_diff'
  | 'permanent_spell'
  | 'summon_col'
  | 'prep_vs_ready'
  | 'equip_and_inspect'
  | 'combat_unit'
  | 'voluntary_move'
  | 'reposition_preserve'
  | 'direct_damage'
  | 'response_window'
  | 'stacking_and_counters';

export interface TutorialStepDefinition {
  id: TutorialTopicId;
  stepNumber: number;
  totalSteps: number;
  title: string;
  topicTag: string;
  instruction: string;
  detail: string;
  kind: 'checkpoint' | 'action';
  actionHint: string;
}

export const TUTORIAL_REWARDS = {
  points: 0,
  cards: 0,
} as const;

export const TUTORIAL_STEPS: readonly TutorialStepDefinition[] = [
  {
    id: 'objective_pv',
    stepNumber: 1,
    totalSteps: 12,
    title: 'Objetivo e Pontos de Vida (40 PV)',
    topicTag: 'Objetivo e PV',
    instruction: 'Cada duelista começa com 40 PV. Vença reduzindo os PV do adversário a 0.',
    detail:
      'Estrela Oca não usa mana: todas as cartas são jogadas diretamente nas 4 colunas de combate.',
    kind: 'checkpoint',
    actionHint: 'Clique em "Continuar" para avançar para a estrutura do tabuleiro.',
  },
  {
    id: 'zones_diff',
    stepNumber: 2,
    totalSteps: 12,
    title: 'Zona de Invocação vs. Zona de Magia',
    topicTag: 'Zonas do Campo',
    instruction:
      'A fileira da frente recebe Invocações (unidades). A fileira de trás recebe Magias Permanentes.',
    detail:
      'Invocações combatem sempre a coluna à frente. Magias Permanentes permanecem na Zona de Magia gerando efeitos contínuos ou marcadores.',
    kind: 'checkpoint',
    actionHint: 'Clique em "Continuar" para jogar sua primeira Magia Permanente.',
  },
  {
    id: 'permanent_spell',
    stepNumber: 3,
    totalSteps: 12,
    title: 'Ativar Magia Permanente',
    topicTag: 'Magia Permanente',
    instruction:
      'Jogue "Muda da Árvore-Mãe" (#102) na Zona de Magia da Coluna 2 (ou qualquer coluna vazia).',
    detail:
      'Clique ou arraste a Magia Permanente até uma Zona de Magia vazia. No próximo turno ela acumulará marcadores em pontos discretos ao lado da carta.',
    kind: 'action',
    actionHint: 'Selecione "Muda da Árvore-Mãe" (#102) na mão e clique em uma Zona de Magia.',
  },
  {
    id: 'summon_col',
    stepNumber: 4,
    totalSteps: 12,
    title: 'Invocar em Coluna',
    topicTag: 'Invocação em Coluna',
    instruction: 'Invoque "Operário Fundidor" (#06, ATK 3) na Zona de Invocação da Coluna 1.',
    detail:
      'Você tem 1 Invocação Normal por turno. Escolha a Coluna 1 (frente) para posicionar sua unidade.',
    kind: 'action',
    actionHint: 'Clique ou arraste "Operário Fundidor" (#06) para a Zona de Invocação da Coluna 1.',
  },
  {
    id: 'prep_vs_ready',
    stepNumber: 5,
    totalSteps: 12,
    title: 'Preparação (Prep) vs. Apto',
    topicTag: 'Prep vs. Apto',
    instruction:
      'Unidades recém-invocadas entram em Prep e não podem atacar ainda. Clique em "Encerrar Turno".',
    detail:
      'Uma Invocação precisa sobreviver a 1 turno completo do oponente para ficar Apta a atacar ou ser sacrificada.',
    kind: 'action',
    actionHint: 'Clique no botão "Encerrar Turno" à direita do tabuleiro.',
  },
  {
    id: 'equip_and_inspect',
    stepNumber: 6,
    totalSteps: 12,
    title: 'Equipamento e Inspeção',
    topicTag: 'Equipamento',
    instruction:
      'Anexe "Lâmina Rubra" (#07, +2 ATK) ao "Operário Fundidor" na Coluna 1. Clique em qualquer carta para inspecionar seus bônus.',
    detail:
      'Equipamentos ficam acoplados em escadinha atrás da unidade (sem ocupar Zona de Magia). Note também o ponto de Crescimento ao lado da "Muda da Árvore-Mãe"!',
    kind: 'action',
    actionHint: 'Jogue "Lâmina Rubra" (#07) sobre "Operário Fundidor" na Coluna 1.',
  },
  {
    id: 'combat_unit',
    stepNumber: 7,
    totalSteps: 12,
    title: 'Combate Invocação vs. Invocação',
    topicTag: 'Combate entre Unidades',
    instruction:
      'Entre em Combate e ataque na Coluna 1 (5 ATK vs. 2 ATK) para destruir o inimigo e causar 3 PV.',
    detail:
      'Quando duas Invocações se enfrentam, o maior ATK vence e causa a diferença aos PV do oponente. Empates destroem ambas com 0 dano.',
    kind: 'action',
    actionHint: 'Clique em "Combate" e depois em "Atacar" na Coluna 1.',
  },
  {
    id: 'voluntary_move',
    stepNumber: 8,
    totalSteps: 12,
    title: 'Mover (Coluna Vazia, Limpa Equipamentos e Bônus)',
    topicTag: 'Mover vs. Reposicionar',
    instruction:
      'Ative "Fornalha da Linha" (#09) na Coluna 4, invoque "Aprendiz da Bigorna" (#05) na Coluna 4 (+1 ATK → 3) e depois use Mover para a Coluna 3.',
    detail:
      'Mover leva uma Invocação para coluna adjacente vazia usando sua Ação Bônus — mas destrói Equipamentos e remove todos os bônus/penalidades.',
    kind: 'action',
    actionHint:
      'Jogue #09 na Magia C4, invoque #05 na Invocação C4 e depois clique em #05 → seta Mover para C3.',
  },
  {
    id: 'reposition_preserve',
    stepNumber: 9,
    totalSteps: 12,
    title: 'Reposicionar Preserva Equipamentos e Bônus',
    topicTag: 'Mover vs. Reposicionar',
    instruction:
      'Ative "Vento de Brasa" (#23) e troque de lugar "Operário Fundidor" (Col. 1) e "Aprendiz" (Col. 3).',
    detail:
      'Ao contrário de Mover, Reposicionar troca duas aliadas ocupadas e mantém todos os Equipamentos e modificadores intactos.',
    kind: 'action',
    actionHint:
      'Jogue "Vento de Brasa" (#23), clique na Invocação da Coluna 1 e depois na da Coluna 3.',
  },
  {
    id: 'direct_damage',
    stepNumber: 10,
    totalSteps: 12,
    title: 'Dano Direto em Coluna Vazia = ATK Total',
    topicTag: 'Dano Direto',
    instruction:
      'Entre em Combate e ataque a Coluna 3 vazia com "Operário Fundidor" (5 ATK) para causar 5 PV diretos!',
    detail:
      'Quando a coluna oposta está vazia, o ataque causa dano direto igual ao ATK total de combate da Invocação.',
    kind: 'action',
    actionHint: 'Clique em "Combate" e depois em "Atacar +5" na Coluna 3.',
  },
  {
    id: 'response_window',
    stepNumber: 11,
    totalSteps: 12,
    title: 'Janela de Carta Resposta',
    topicTag: 'Carta Resposta',
    instruction:
      'O oponente atacou sua Invocação equipada! Ative "Contrapeso da Forja" (#56) na janela de Resposta.',
    detail:
      'Cartas Resposta ativam da mão durante o turno adversário assim que seu gatilho ocorre, virando combates decisivos.',
    kind: 'action',
    actionHint: 'Clique em "Contrapeso da Forja" (#56) na janela de Resposta.',
  },
  {
    id: 'stacking_and_counters',
    stepNumber: 12,
    totalSteps: 12,
    title: 'Acúmulo de ATK, Marcadores e Domínio da Arena',
    topicTag: 'Acúmulo e Marcadores',
    instruction:
      'Você dominou todos os fundamentos! Bônus e penalidades de fontes diferentes se acumulam até ATK 10, e marcadores aparecem como pontos discretos ao lado das cartas.',
    detail:
      'Observe os pontos de Crescimento na Muda (#102) e os pontos de Cinza na Pira (#22). Clique em "Concluir Tutorial" ou continue experimentando livremente.',
    kind: 'checkpoint',
    actionHint: 'Clique em "Concluir Tutorial" para voltar ao menu ou "Reiniciar" para praticar novamente.',
  },
];

let tutSeq = 1;
function makeTutorialInst(cardId: number, owner: PlayerId): CardInstance {
  return {
    instanceId: `tut-${owner}-${cardId}-${tutSeq++}`,
    cardId,
    ownerId: owner,
    controllerId: owner,
  };
}

function buildFillerDeck(ids: number[]): number[] {
  const out: number[] = [];
  while (out.length < 30) {
    for (const id of ids) {
      if (out.length >= 30) break;
      out.push(id);
    }
  }
  return out;
}

/**
 * Creates a real, playable GameState on the official engine with real CARDS
 * tailored to demonstrate every core rule cleanly without RNG blockers.
 */
export function createTutorialMatch(): GameState {
  tutSeq = 1;
  const playerDeckIds = buildFillerDeck([5, 6, 7, 9, 23, 56, 102, 4, 20, 12, 19, 36, 42, 51, 53]);
  const aiDeckIds = buildFillerDeck([5, 4, 22, 23, 6, 15, 20, 21, 31, 40, 42, 52, 55, 61, 84]);

  const state = createMatch({
    playerDeck: playerDeckIds,
    aiDeck: aiDeckIds,
    playerDeckName: 'Tutorial — Fundamentos da Estrela Oca',
    aiDeckName: 'Instrutor da Arena',
    playerName: 'Aprendiz',
    aiName: 'Instrutor',
    seed: 202612,
    forceFirstPlayer: 'player',
  });

  // Deterministic opening hands & decks using real catalog cards
  const playerHandIds = [102, 6, 7, 56, 9, 5, 23];
  const playerDrawIds = [4, 20, 12, 51, 53, 6, 5, 7, 9, 23];
  const aiHandIds = [22, 5, 4, 23, 5, 6, 15];
  const aiDrawIds = [4, 5, 6, 20, 21, 31, 40, 42, 52, 55];

  const remainingCatalogFill = CARDS.filter((c) => !c.isHero && c.category === 'monster')
    .slice(0, 15)
    .map((c) => c.id);

  state.players.player.hand = playerHandIds.map((id) => makeTutorialInst(id, 'player'));
  state.players.player.deck = [...playerDrawIds, ...remainingCatalogFill]
    .slice(0, 23)
    .map((id) => makeTutorialInst(id, 'player'));

  state.players.ai.hand = aiHandIds.map((id) => makeTutorialInst(id, 'ai'));
  state.players.ai.deck = [...aiDrawIds, ...remainingCatalogFill]
    .slice(0, 23)
    .map((id) => makeTutorialInst(id, 'ai'));

  state.phase = 'action';
  return state;
}

export interface TutorialValidationResult {
  allowed: boolean;
  hint?: string;
}

/**
 * Guards player actions during active tutorial steps so the player learns each topic
 * cleanly without soft-locking the scripted opponent setup, providing friendly hints on mistakes.
 */
export function evaluateTutorialPlayerAction(
  state: GameState,
  action: GameAction,
  stepIndex: number
): TutorialValidationResult {
  const step = TUTORIAL_STEPS[stepIndex];
  if (!step || step.id === 'stacking_and_counters') {
    return { allowed: true };
  }

  if (action.type === 'FORFEIT') {
    return { allowed: true };
  }

  if (step.kind === 'checkpoint') {
    return {
      allowed: false,
      hint: step.actionHint,
    };
  }

  const getHandCardId = (instId?: string): number | null => {
    if (!instId) return null;
    return state.players.player.hand.find((h) => h.instanceId === instId)?.cardId ?? null;
  };

  switch (step.id) {
    case 'permanent_spell': {
      if (action.type === 'ACTIVATE_SPELL' && getHandCardId(action.handInstanceId) === 102) {
        return { allowed: true };
      }
      return {
        allowed: false,
        hint: 'Agora ative "Muda da Árvore-Mãe" (#102) em uma Zona de Magia vazia.',
      };
    }
    case 'summon_col': {
      if (
        action.type === 'NORMAL_SUMMON' &&
        getHandCardId(action.handInstanceId) === 6 &&
        action.col === 0
      ) {
        return { allowed: true };
      }
      return {
        allowed: false,
        hint: 'Invoque "Operário Fundidor" (#06) especificamente na Zona de Invocação da Coluna 1.',
      };
    }
    case 'prep_vs_ready': {
      if (action.type === 'END_TURN') {
        return { allowed: true };
      }
      return {
        allowed: false,
        hint: '"Operário Fundidor" está em Preparação (Prep). Clique em "Encerrar Turno" para vê-lo ficar Apto.',
      };
    }
    case 'equip_and_inspect': {
      if (
        action.type === 'ACTIVATE_SPELL' &&
        getHandCardId(action.handInstanceId) === 7 &&
        action.target?.col === 0
      ) {
        return { allowed: true };
      }
      return {
        allowed: false,
        hint: 'Anexe "Lâmina Rubra" (#07) ao "Operário Fundidor" na Coluna 1.',
      };
    }
    case 'combat_unit': {
      if (action.type === 'ENTER_COMBAT') return { allowed: true };
      if (action.type === 'DECLARE_ATTACK' && action.col === 0) return { allowed: true };
      return {
        allowed: false,
        hint: 'Entre em Combate e clique em "Atacar" na Coluna 1 para enfrentar o oponente.',
      };
    }
    case 'voluntary_move': {
      const p = state.players.player;
      const hasFurnace = p.spells.some((s) => s?.cardId === 9);
      const apprenticeAtC4 = p.monsters[3]?.cardId === 5;
      if (!hasFurnace) {
        if (
          action.type === 'ACTIVATE_SPELL' &&
          getHandCardId(action.handInstanceId) === 9 &&
          action.target?.col === 3
        ) {
          return { allowed: true };
        }
        return {
          allowed: false,
          hint: 'Primeiro jogue "Fornalha da Linha" (#09) na Zona de Magia da Coluna 4.',
        };
      }
      if (!apprenticeAtC4) {
        if (
          action.type === 'NORMAL_SUMMON' &&
          getHandCardId(action.handInstanceId) === 5 &&
          action.col === 3
        ) {
          return { allowed: true };
        }
        return {
          allowed: false,
          hint: 'Agora invoque "Aprendiz da Bigorna" (#05) na Coluna 4 para receber o bônus da Fornalha.',
        };
      }
      if (action.type === 'VOLUNTARY_MOVE' && action.fromCol === 3 && action.toCol === 2) {
        return { allowed: true };
      }
      return {
        allowed: false,
        hint: 'Agora clique no "Aprendiz" na Coluna 4 e use a seta Mover para a Coluna 3 (o bônus da Fornalha será removido).',
      };
    }
    case 'reposition_preserve': {
      if (
        action.type === 'ACTIVATE_SPELL' &&
        getHandCardId(action.handInstanceId) === 23 &&
        ((action.target?.col === 0 && action.target?.secondCol === 2) ||
          (action.target?.col === 2 && action.target?.secondCol === 0))
      ) {
        return { allowed: true };
      }
      return {
        allowed: false,
        hint: 'Ative "Vento de Brasa" (#23) e selecione a Coluna 1 e a Coluna 3 para Reposicionar.',
      };
    }
    case 'direct_damage': {
      if (action.type === 'ENTER_COMBAT') return { allowed: true };
      if (action.type === 'DECLARE_ATTACK' && action.col === 2) return { allowed: true };
      if (action.type === 'SKIP_ATTACK' && action.col === 2) {
        return {
          allowed: false,
          hint: 'Ataque a Coluna 3 vazia para observar o dano direto igual ao ATK total (5 PV).',
        };
      }
      return {
        allowed: false,
        hint: 'Entre em Combate e clique em "Atacar +5" na Coluna 3.',
      };
    }
    case 'response_window': {
      if (action.type === 'ACTIVATE_RESPONSE' && getHandCardId(action.handInstanceId) === 56) {
        return { allowed: true };
      }
      return {
        allowed: false,
        hint: 'Ative "Contrapeso da Forja" (#56) para conceder +2 ATK à defensora equipada e vencer o combate!',
      };
    }
    default:
      return { allowed: true };
  }
}

/**
 * Advances step index automatically when the real engine state satisfies a step's objective.
 */
export function resolveNextTutorialStepIndex(state: GameState, currentIndex: number): number {
  const step = TUTORIAL_STEPS[currentIndex];
  if (!step) return currentIndex;

  const p = state.players.player;
  const ai = state.players.ai;

  switch (step.id) {
    case 'permanent_spell':
      if (p.spells.some((s) => s?.cardId === 102)) return currentIndex + 1;
      break;
    case 'summon_col':
      if (p.monsters[0]?.cardId === 6) return currentIndex + 1;
      break;
    case 'prep_vs_ready':
      if (state.turnNumber >= 3 && state.activePlayer === 'player' && p.monsters[0]?.isReady) {
        return currentIndex + 1;
      }
      break;
    case 'equip_and_inspect':
      if (p.monsters[0]?.attachedEquipment.some((e) => e.cardId === 7)) {
        return currentIndex + 1;
      }
      break;
    case 'combat_unit':
      if (state.turnNumber >= 5 && state.activePlayer === 'player') {
        return currentIndex + 1;
      }
      break;
    case 'voluntary_move':
      if (p.monsters[2]?.cardId === 5 && p.movedAnyMonsterThisTurn) {
        return currentIndex + 1;
      }
      break;
    case 'reposition_preserve':
      if (p.monsters[2]?.cardId === 6 && p.monsters[2]?.attachedEquipment.some((e) => e.cardId === 7)) {
        return currentIndex + 1;
      }
      break;
    case 'direct_damage':
      if (
        state.pending?.kind === 'response_window' &&
        state.pending.priorityPlayer === 'player' &&
        p.hand.some((h) => h.cardId === 56)
      ) {
        return currentIndex + 1;
      }
      break;
    case 'response_window':
      if (
        !state.pending &&
        ai.monsters[2] === null &&
        p.monsters[2]?.cardId === 6 &&
        state.turnNumber >= 7 &&
        state.activePlayer === 'player'
      ) {
        return currentIndex + 1;
      }
      break;
    default:
      break;
  }
  return currentIndex;
}

/**
 * Deterministic scripted opponent action picker for the guided tutorial match.
 * Uses only real `dispatchAction`-compatible GameActions.
 */
export function decideTutorialOpponentAction(state: GameState): GameAction | null {
  if (state.outcome) return null;

  if (state.pending) {
    if (state.pending.kind === 'response_window' && state.pending.priorityPlayer === 'ai') {
      return { type: 'PASS_RESPONSE', player: 'ai' };
    }
    if (state.pending.kind === 'choice' && state.pending.player === 'ai') {
      return {
        type: 'RESOLVE_CHOICE',
        player: 'ai',
        optionId: state.pending.optional ? null : state.pending.options[0]?.id ?? null,
      };
    }
    return null;
  }

  if (state.activePlayer !== 'ai') return null;

  const ai = state.players.ai;
  const findAiHand = (cardId: number) => ai.hand.find((h) => h.cardId === cardId);

  // Turn 2 (AI Turn 1): play #22 Pira de Cinzas in Col 4 + summon #05 in Col 1 + end turn
  if (state.turnNumber === 2) {
    if (state.phase === 'action') {
      const h22 = findAiHand(22);
      if (h22 && !ai.spells[3]) {
        return {
          type: 'ACTIVATE_SPELL',
          player: 'ai',
          handInstanceId: h22.instanceId,
          target: { col: 3 },
        };
      }
      const h5 = findAiHand(5);
      if (h5 && !ai.monsters[0] && ai.normalSummonsUsed < ai.maxNormalSummons) {
        return {
          type: 'NORMAL_SUMMON',
          player: 'ai',
          handInstanceId: h5.instanceId,
          col: 0,
        };
      }
      return { type: 'END_TURN', player: 'ai' };
    }
    return { type: 'END_TURN', player: 'ai' };
  }

  // Turn 4 (AI Turn 2): summon #04 Sentinela de Aço (ATK 5) in Col 2 + end turn
  if (state.turnNumber === 4) {
    if (state.phase === 'action') {
      const h4 = findAiHand(4);
      if (h4 && !ai.monsters[1] && ai.normalSummonsUsed < ai.maxNormalSummons) {
        return {
          type: 'NORMAL_SUMMON',
          player: 'ai',
          handInstanceId: h4.instanceId,
          col: 1,
        };
      }
      return { type: 'END_TURN', player: 'ai' };
    }
    return { type: 'END_TURN', player: 'ai' };
  }

  // Turn 6 (AI Turn 3): summon #05 in Col 3, play #23 Vento de Brasa to swap Col 2 (#04) <-> Col 3 (#05), attack Col 3
  if (state.turnNumber === 6) {
    if (state.phase === 'action') {
      const h5 = findAiHand(5);
      if (h5 && !ai.monsters[2] && ai.normalSummonsUsed < ai.maxNormalSummons) {
        return {
          type: 'NORMAL_SUMMON',
          player: 'ai',
          handInstanceId: h5.instanceId,
          col: 2,
        };
      }
      const h23 = findAiHand(23);
      if (h23 && ai.monsters[1]?.cardId === 4 && ai.monsters[2]?.cardId === 5) {
        return {
          type: 'ACTIVATE_SPELL',
          player: 'ai',
          handInstanceId: h23.instanceId,
          target: { col: 1, secondCol: 2 },
        };
      }
      if (ai.monsters[2]?.cardId === 4 && ai.monsters[2].isReady) {
        return { type: 'ENTER_COMBAT', player: 'ai' };
      }
      return { type: 'END_TURN', player: 'ai' };
    }
    if (state.phase === 'combat') {
      if (state.combatAwaitingDecision && state.combatColumn === 2) {
        return { type: 'DECLARE_ATTACK', player: 'ai', col: 2 };
      }
      if (state.combatAwaitingDecision && state.combatColumn !== null) {
        return { type: 'SKIP_ATTACK', player: 'ai', col: state.combatColumn };
      }
      return { type: 'END_COMBAT', player: 'ai' };
    }
  }

  return { type: 'END_TURN', player: 'ai' };
}
