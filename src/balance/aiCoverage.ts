import { getCard } from '../data/cards';
import { AiCoverageTier } from './types';

/**
 * Source-audited static inventory of how src/engine/ai.ts handles each of the 150 cards.
 * Never invents coverage; reflects explicit branches present in decideAiResponse,
 * decideAiChoice, decideAiActionPhase, and summon/spell scoring.
 */
const SPECIFIC_AI_CARD_IDS = new Set<number>([
  // Explicit summon / choice / board heuristics
  1, 2, 3, 5, 6, 7, 8, 9, 10, 11, 12,
  14, 15, 17, 19, 20, 21, 22, 24,
  25, 26, 27, 29, 30, 32, 33, 34, 35, 36,
  37, 38, 39, 40, 41, 44, 46, 47, 49, 50, 51, 53, 54,
  // All Response cards have explicit decideAiResponse logic
  55, 56, 57, 58, 59, 60, 61, 62, 63,
  // Expansion 126 explicit spell / choice / response handlers
  70, 71, 74, 75, 76, 77,
  78, 80, 81, 82, 84, 85, 86, 88, 89, 90, 91,
  99, 100, 102, 103, 104, 105,
  108, 110, 111, 112, 114, 117, 118, 119, 124, 125, 126,
  // Expansion 150 explicit summon / choice / spell / response handlers
  127, 131, 133, 134, 135, 137,
  139, 140, 141, 142, 143, 144,
  145, 146, 147, 148, 149, 150,
]);

const PARTIAL_AI_CARD_IDS = new Set<number>([
  // Passive/trigger cards whose stats or transforms are read generically via getCombatAtk / transform_choice
  4, 13, 16, 18, 23, 28, 31, 42, 43, 45, 48, 52,
  64, 65, 66, 67, 68, 69, 72, 73,
  79, 83, 87,
  92, 93, 94, 95, 96, 97, 98, 101,
  106, 107, 109, 113, 115, 116, 120, 121, 122, 123,
  128, 129, 130, 132, 136, 138,
]);

const CARD_AI_NOTES: Record<number, string> = {
  1: 'Heurística específica no prompt colosso_equip e na escolha de invocação de Herói.',
  23: 'Reposicionamento de Vento de Brasa usa avaliação genérica quando não há ramo dedicado.',
  25: 'Prioriza com/sem #35 Oferenda de Rocha; oponente responde via prompts dedicados de invocação.',
  29: 'Avalia condição real (outro Orun base 6+ e mão ≤ 3 após invocar).',
  30: 'Consultado no motor para amortecer penalidades; nota: heurística de #59 na IA oficial checa ps.spells em vez de ps.monsters.',
  33: 'Escolhe a melhor coluna única com alvos elegíveis (ATK ≤ 3 sem mod persistente).',
  36: 'Seleciona inimigo com ATK base ≤ 4 e modificador positivo.',
  52: 'Troca de Trilha usa política genérica de movimento quando avaliada.',
  59: 'Nota de viés da IA oficial: checa #30 Baluarte em ps.spells em vez de ps.monsters, podendo superestimar penalidades -1.',
  75: 'Heurística dedicada para acelerar transformações elegíveis.',
  133: 'Bônus de posicionamento adjacente a Miríades e transformação #133→#134 via transform_choice.',
  134: 'Escolhe alvo inimigo adjacente via arqueiro_desperta_debuff.',
  135: 'Avalia troca opcional com Companhia adjacente via batedor_caravana_swap.',
  139: 'Recupera equipamento Ferrúneos do descarte via recover_ferruneos_equip.',
  140: 'Ativa quando PV está abaixo do teto de cura (2 ou 3 com Pira 2+).',
  145: 'Cancela penalidade persistente ou de combate em Ferrúneos equipado.',
  149: 'Cancela penalidade persistente ou de combate em Seiva perto de Árvore 2+.',
};

export const KNOWN_AI_BIAS_NOTES: string[] = [
  'A IA oficial é determinística e local, baseada em heurísticas manuais de 1 turno (sem busca em árvore/MCTS).',
  'O gerador de decks (deckGenerator.ts) aplica pesos programados manualmente por estratégia; baixa inclusão NÃO indica necessariamente carta fraca.',
  'Cartas de reposicionamento/movimento tático (#23 Vento de Brasa, #52 Troca de Trilha) e combos de vários turnos tendem a ser subaproveitadas por heurísticas gulosas.',
  'Achado real da IA oficial (preservada sem alteração): na decisão de #59 Lastro de Basalto, a IA consulta ps.spells em vez de ps.monsters para detectar #30 Baluarte de Basalto.',
  'Cartas de transformação (#64–#71, #92–#99, #133–#134) dependem de co-ocorrência de pares e sobrevivência por 1 turno completo do oponente.',
];

export function getCardAiCoverage(cardId: number): { tier: AiCoverageTier; note: string } {
  if (SPECIFIC_AI_CARD_IDS.has(cardId)) {
    return {
      tier: 'specific',
      note: CARD_AI_NOTES[cardId] ?? 'Possui decisão, prioridade ou prompt dedicado em ai.ts.',
    };
  }
  const card = getCard(cardId);
  if (PARTIAL_AI_CARD_IDS.has(cardId)) {
    if (card.transformTargetCardId) {
      return {
        tier: 'partial',
        note: 'Invocação avaliada por ATK/curva; transformação tratada pelo prompt genérico transform_choice.',
      };
    }
    if (card.category === 'monster') {
      return {
        tier: 'partial',
        note:
          CARD_AI_NOTES[cardId] ??
          'Efeito passivo/combate considerado via getCombatAtk, sem posicionamento dedicado por ID.',
      };
    }
    return {
      tier: 'partial',
      note: CARD_AI_NOTES[cardId] ?? 'Avaliada por heurística genérica de categoria/alvo.',
    };
  }
  return {
    tier: 'generic',
    note: 'Sem heurística específica por ID em ai.ts; sujeita a subutilização tática.',
  };
}
