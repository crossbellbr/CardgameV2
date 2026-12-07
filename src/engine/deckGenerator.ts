import { Archetype, CardDefinition, CARDS, DeckDefinition } from '../data/cards';
import { validateDeck } from './economy';

export type OpponentStrategy =
  | 'pure_ferruneos'
  | 'pure_vigilia'
  | 'pure_orun'
  | 'pure_miriades'
  | 'pure_companhia'
  | 'pure_seiva'
  | 'dual_ferr_vig'
  | 'dual_ferr_orun'
  | 'dual_vig_orun'
  | 'dual_mir_comp'
  | 'dual_mir_seiva'
  | 'dual_comp_seiva'
  | 'dual_fer_comp'
  | 'dual_orun_seiva'
  | 'dual_vig_mir'
  | 'aggro_independent'
  | 'defensive_control'
  | 'tri_risk';

export type OpponentDifficulty = 1 | 2 | 3 | 4 | 5;

export interface GeneratedOpponent {
  seed: number;
  name: string;
  title: string;
  strategy: OpponentStrategy;
  strategyLabel: string;
  strategySummary: string;
  difficulty: OpponentDifficulty;
  primaryArchetype: Archetype;
  secondaryArchetype?: Archetype;
  deck: DeckDefinition;
}

export interface GenerateOpponentOptions {
  seed?: number;
  strategy?: OpponentStrategy;
  difficulty?: OpponentDifficulty;
  isBoss?: boolean;
  excludeNames?: ReadonlySet<string>;
}

/** Fast deterministic 32-bit PRNG (Mulberry32). */
export function createSeededRng(seed: number): () => number {
  let state = (seed >>> 0) || 0x9e3779b9;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function deriveSeed(baseSeed: number, salt: number): number {
  let h = (baseSeed ^ Math.imul(salt + 1, 0x85ebca6b)) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) >>> 0;
  return (h ^ (h >>> 16)) >>> 0;
}

interface StrategyProfile {
  label: string;
  summary: string;
  primary: Archetype;
  secondary?: Archetype;
  deckNames: string[];
  targetMonsters: number;
  targetEquipment: number;
  targetResponses: number;
  heroWeight: number;
  scoreCard: (card: CardDefinition) => number;
}

const STRATEGY_PROFILES: Record<OpponentStrategy, StrategyProfile> = {
  pure_ferruneos: {
    label: 'Forja Blindada',
    summary: 'Foco em equipamentos de Ferrúneos, sinergias de Guerreiro/Guardião e pressão constante.',
    primary: 'ferruneos',
    deckNames: ['Bastilha da Bigorna', 'Linha de Têmpera', 'Vanguarda do Aço'],
    targetMonsters: 17,
    targetEquipment: 4,
    targetResponses: 3,
    heroWeight: 1,
    scoreCard: (c) => {
      let s = 1;
      if (c.archetype === 'ferruneos') s += 14;
      else if (c.archetype === 'independent') s += 5;
      else return 0.15;
      if (c.isEquipment) s += 5;
      if (c.id === 1 || c.id === 2 || c.id === 7 || c.id === 8) s += 6;
      if (c.id === 4 || c.id === 6 || c.id === 9 || c.id === 55 || c.id === 56) s += 4;
      if (c.id === 127 || c.id === 128 || c.id === 139 || c.id === 145) s += 5;
      if (c.id === 37 || c.id === 41 || c.id === 45 || c.id === 63) s += 3;
      return s;
    },
  },
  pure_vigilia: {
    label: 'Assalto das Cinzas',
    summary: 'Movimentação forçada, remoção de permanentes e dano direto incessante.',
    primary: 'vigilia',
    deckNames: ['Pira do Crepúsculo', 'Rastro de Fuligem', 'Brasas da Véspera'],
    targetMonsters: 16,
    targetEquipment: 0,
    targetResponses: 4,
    heroWeight: 1,
    scoreCard: (c) => {
      let s = 1;
      if (c.archetype === 'vigilia') s += 14;
      else if (c.archetype === 'independent') s += 5;
      else return 0.15;
      if (c.id === 14 || c.id === 15 || c.id === 16 || c.id === 19 || c.id === 20 || c.id === 22) s += 6;
      if (c.id === 13 || c.id === 17 || c.id === 18 || c.id === 21 || c.id === 57 || c.id === 58) s += 4;
      if (c.id === 129 || c.id === 130 || c.id === 140 || c.id === 146) s += 5;
      if (c.id === 38 || c.id === 46 || c.id === 48 || c.id === 62) s += 3;
      if (c.isEquipment) s *= 0.25; // Respects Vigia das Cinzas (#18) & Arauto (#14)
      return s;
    },
  },
  pure_orun: {
    label: 'Muralha de Basalto',
    summary: 'Colossos pesados de Orun, proteção contra penalidades e controle de coluna.',
    primary: 'orun',
    deckNames: ['Monólitos Despertos', 'Peso da Primeira Era', 'Bastião de Obsidiana'],
    targetMonsters: 18,
    targetEquipment: 2,
    targetResponses: 4,
    heroWeight: 1,
    scoreCard: (c) => {
      let s = 1;
      if (c.archetype === 'orun') s += 14;
      else if (c.archetype === 'independent') s += 5;
      else return 0.15;
      if (c.id === 25 || c.id === 26 || c.id === 27 || c.id === 28 || c.id === 30 || c.id === 34) s += 6;
      if (c.id === 29 || c.id === 31 || c.id === 32 || c.id === 35 || c.id === 59 || c.id === 60) s += 4;
      if (c.id === 131 || c.id === 132 || c.id === 141 || c.id === 150) s += 5;
      if (c.id === 39 || c.id === 41 || c.id === 45 || c.id === 61) s += 3;
      return s;
    },
  },
  pure_miriades: {
    label: 'Ninhada Mutável',
    summary: 'Cadeias de transformação entre mão e deck guiadas pela Quimera das Muitas Formas.',
    primary: 'miriades',
    deckNames: ['Eco das Muitas Formas', 'Asas do Crepúsculo', 'Poço das Mudas'],
    targetMonsters: 19,
    targetEquipment: 0,
    targetResponses: 4,
    heroWeight: 1,
    scoreCard: (c) => {
      let s = 1;
      if (c.archetype === 'miriades') s += 15;
      else if (c.id >= 106 && c.id <= 112) s += 9;
      else if (c.archetype === 'independent') s += 4;
      else return 0.12;
      if (c.id === 64 || c.id === 65 || c.id === 66 || c.id === 67 || c.id === 133) s += 7;
      if (c.id === 68 || c.id === 69 || c.id === 70 || c.id === 71 || c.id === 134) s += 7;
      if (c.id === 72 || c.id === 74 || c.id === 75 || c.id === 76 || c.id === 77 || c.id === 142 || c.id === 147) s += 5;
      if (c.id === 108 || c.id === 110 || c.id === 111 || c.id === 112) s += 4;
      return s;
    },
  },
  pure_companhia: {
    label: 'Caravana do Elo',
    summary: 'Vínculos entre criaturas, saídas de campo táticas e o Mestre dos Laços.',
    primary: 'companhia',
    deckNames: ['Passo da Caravana', 'Anéis da Fronteira', 'Guarda do Pátio'],
    targetMonsters: 18,
    targetEquipment: 2,
    targetResponses: 4,
    heroWeight: 1,
    scoreCard: (c) => {
      let s = 1;
      if (c.archetype === 'companhia') s += 15;
      else if (c.id >= 113 && c.id <= 119) s += 9;
      else if (c.archetype === 'independent') s += 4;
      else return 0.12;
      if (c.id === 78 || c.id === 79 || c.id === 80 || c.id === 81 || c.id === 84 || c.id === 86) s += 6;
      if (c.id === 88 || c.id === 89 || c.id === 90 || c.id === 91 || c.id === 117 || c.id === 118) s += 5;
      if (c.id === 135 || c.id === 136 || c.id === 143 || c.id === 148) s += 6;
      if (c.id === 37 || c.id === 46) s += 3;
      return s;
    },
  },
  pure_seiva: {
    label: 'Bosque Vivo',
    summary: 'Árvores permanentes com marcadores de crescimento, cura e florescimento.',
    primary: 'seiva',
    deckNames: ['Raízes do Alvorecer', 'Santuário do Pólen', 'Coração Verde'],
    targetMonsters: 17,
    targetEquipment: 0,
    targetResponses: 4,
    heroWeight: 1,
    scoreCard: (c) => {
      let s = 1;
      if (c.archetype === 'seiva') s += 15;
      else if (c.id >= 120 && c.id <= 126) s += 9;
      else if (c.archetype === 'independent') s += 4;
      else return 0.12;
      if (c.id === 100 || c.id === 102 || c.id === 103 || c.id === 92 || c.id === 93 || c.id === 98 || c.id === 99) s += 7;
      if (c.id === 94 || c.id === 95 || c.id === 96 || c.id === 97 || c.id === 104 || c.id === 105) s += 5;
      if (c.id === 137 || c.id === 138 || c.id === 144 || c.id === 149) s += 6;
      if (c.id === 121 || c.id === 124 || c.id === 125 || c.id === 126) s += 4;
      return s;
    },
  },
  dual_ferr_vig: {
    label: 'Aço e Fuligem',
    summary: 'Combina a base ofensiva de Ferrúneos com dano direto e disrupção da Vigília.',
    primary: 'ferruneos',
    secondary: 'vigilia',
    deckNames: ['Forja em Chamas', 'Escória Incandescente', 'Martelo e Cinza'],
    targetMonsters: 17,
    targetEquipment: 3,
    targetResponses: 4,
    heroWeight: 0.9,
    scoreCard: (c) => {
      if (c.archetype !== 'ferruneos' && c.archetype !== 'vigilia' && c.archetype !== 'independent') return 0.1;
      let s = c.archetype === 'independent' ? 4 : 11;
      if (c.id === 2 || c.id === 3 || c.id === 6 || c.id === 7 || c.id === 10 || c.id === 12) s += 5;
      if (c.id === 15 || c.id === 16 || c.id === 19 || c.id === 21 || c.id === 23 || c.id === 58) s += 5;
      if ([127, 128, 129, 130, 139, 140, 145, 146].includes(c.id)) s += 4;
      if (c.id === 1 || c.id === 14) s += 4;
      if (c.id === 18) s *= 0.4;
      return s;
    },
  },
  dual_ferr_orun: {
    label: 'Ferro e Pedra',
    summary: 'Linha de frente inabalável unindo equipamentos de Ferrúneos e gigantes de Orun.',
    primary: 'orun',
    secondary: 'ferruneos',
    deckNames: ['Cidadela de Granito', 'Bigorna Ancestral', 'Guarda do Subsolo'],
    targetMonsters: 18,
    targetEquipment: 4,
    targetResponses: 4,
    heroWeight: 0.9,
    scoreCard: (c) => {
      if (c.archetype !== 'ferruneos' && c.archetype !== 'orun' && c.archetype !== 'independent') return 0.1;
      let s = c.archetype === 'independent' ? 4 : 11;
      if (c.id === 4 || c.id === 7 || c.id === 8 || c.id === 11 || c.id === 55 || c.id === 56) s += 5;
      if (c.id === 26 || c.id === 27 || c.id === 28 || c.id === 30 || c.id === 34 || c.id === 60) s += 5;
      if ([127, 128, 131, 132, 139, 141, 145, 150].includes(c.id)) s += 4;
      if (c.id === 1 || c.id === 25) s += 4;
      return s;
    },
  },
  dual_vig_orun: {
    label: 'Cinza Tectônica',
    summary: 'Controla posicionamento e desgasta o adversário até liberar unidades pesadas.',
    primary: 'vigilia',
    secondary: 'orun',
    deckNames: ['Fenda Vulcânica', 'Sismo de Cinzas', 'Ecos da Cratera'],
    targetMonsters: 17,
    targetEquipment: 2,
    targetResponses: 4,
    heroWeight: 0.9,
    scoreCard: (c) => {
      if (c.archetype !== 'vigilia' && c.archetype !== 'orun' && c.archetype !== 'independent') return 0.1;
      let s = c.archetype === 'independent' ? 4 : 11;
      if (c.id === 13 || c.id === 15 || c.id === 19 || c.id === 22 || c.id === 24 || c.id === 58) s += 5;
      if (c.id === 27 || c.id === 29 || c.id === 31 || c.id === 32 || c.id === 33 || c.id === 36) s += 5;
      if ([129, 130, 131, 132, 140, 141, 146, 150].includes(c.id)) s += 4;
      if (c.id === 14 || c.id === 25) s += 4;
      return s;
    },
  },
  dual_mir_comp: {
    label: 'Penas e Rédeas',
    summary: 'Une transformações das Miríades com trocas e proteção da Companhia do Elo.',
    primary: 'miriades',
    secondary: 'companhia',
    deckNames: ['Bando Domado', 'Trilha das Mudas', 'Laço de Névoa'],
    targetMonsters: 19,
    targetEquipment: 1,
    targetResponses: 4,
    heroWeight: 0.9,
    scoreCard: (c) => {
      if (c.archetype !== 'miriades' && c.archetype !== 'companhia' && c.archetype !== 'independent') return 0.1;
      let s = c.archetype === 'independent' ? 4 : 11;
      if ([64, 66, 68, 70, 71, 75, 76, 77, 108, 111, 133, 134, 142, 147].includes(c.id)) s += 5;
      if ([78, 79, 80, 84, 88, 90, 91, 117, 135, 136, 143, 148].includes(c.id)) s += 5;
      return s;
    },
  },
  dual_mir_seiva: {
    label: 'Casulo e Flor',
    summary: 'Acelera florescimentos e metamorfoses entre Miríades e Círculo da Seiva.',
    primary: 'miriades',
    secondary: 'seiva',
    deckNames: ['Clareira Mutável', 'Metamorfose Viva', 'Broto e Asa'],
    targetMonsters: 18,
    targetEquipment: 0,
    targetResponses: 4,
    heroWeight: 0.9,
    scoreCard: (c) => {
      if (c.archetype !== 'miriades' && c.archetype !== 'seiva' && c.archetype !== 'independent') return 0.1;
      let s = c.archetype === 'independent' ? 4 : 11;
      if ([64, 65, 68, 69, 71, 72, 74, 75, 111, 133, 134, 142, 147].includes(c.id)) s += 5;
      if ([92, 93, 95, 98, 99, 100, 102, 103, 121, 137, 138, 144, 149].includes(c.id)) s += 5;
      return s;
    },
  },
  dual_comp_seiva: {
    label: 'Guarda da Clareira',
    summary: 'Protege árvores permanentes enquanto cria valor com vínculos e retornos.',
    primary: 'companhia',
    secondary: 'seiva',
    deckNames: ['Estábulo do Bosque', 'Senda das Raízes', 'Caravana Verde'],
    targetMonsters: 18,
    targetEquipment: 1,
    targetResponses: 4,
    heroWeight: 0.9,
    scoreCard: (c) => {
      if (c.archetype !== 'companhia' && c.archetype !== 'seiva' && c.archetype !== 'independent') return 0.1;
      let s = c.archetype === 'independent' ? 4 : 11;
      if ([78, 80, 81, 83, 86, 88, 91, 118, 135, 136, 143, 148].includes(c.id)) s += 5;
      if ([94, 96, 97, 100, 101, 102, 103, 104, 125, 137, 138, 144, 149].includes(c.id)) s += 5;
      return s;
    },
  },
  dual_fer_comp: {
    label: 'Aço e Rédea',
    summary: 'Equipamentos de Ferrúneos com proteção de movimento e sinergia da Companhia.',
    primary: 'ferruneos',
    secondary: 'companhia',
    deckNames: ['Ferradura de Guerra', 'Comboio Blindado', 'Guarda do Pátio'],
    targetMonsters: 17,
    targetEquipment: 4,
    targetResponses: 4,
    heroWeight: 0.9,
    scoreCard: (c) => {
      if (c.archetype !== 'ferruneos' && c.archetype !== 'companhia' && c.archetype !== 'independent') return 0.1;
      let s = c.archetype === 'independent' ? 4 : 11;
      if ([1, 2, 4, 7, 8, 9, 55, 56, 127, 128, 139, 145].includes(c.id)) s += 5;
      if ([78, 79, 80, 84, 85, 88, 91, 117, 135, 136, 143, 148].includes(c.id)) s += 5;
      return s;
    },
  },
  dual_orun_seiva: {
    label: 'Pedra e Raiz',
    summary: 'Muralha territorial combinando gigantes de Orun e cura do Círculo da Seiva.',
    primary: 'orun',
    secondary: 'seiva',
    deckNames: ['Monólito Musgoso', 'Bosque de Basalto', 'Raiz Ancestral'],
    targetMonsters: 17,
    targetEquipment: 2,
    targetResponses: 4,
    heroWeight: 0.9,
    scoreCard: (c) => {
      if (c.archetype !== 'orun' && c.archetype !== 'seiva' && c.archetype !== 'independent') return 0.1;
      let s = c.archetype === 'independent' ? 4 : 11;
      if ([25, 26, 28, 30, 34, 59, 60, 131, 132, 141, 150].includes(c.id)) s += 5;
      if ([96, 97, 100, 102, 103, 104, 105, 125, 137, 138, 144, 149].includes(c.id)) s += 5;
      return s;
    },
  },
  dual_vig_mir: {
    label: 'Cinza e Bruma',
    summary: 'Movimento tático da Vigília acelerando as transformações das Miríades.',
    primary: 'vigilia',
    secondary: 'miriades',
    deckNames: ['Bando das Cinzas', 'Voo da Fuligem', 'Bruma Ardente'],
    targetMonsters: 17,
    targetEquipment: 0,
    targetResponses: 4,
    heroWeight: 0.9,
    scoreCard: (c) => {
      if (c.archetype !== 'vigilia' && c.archetype !== 'miriades' && c.archetype !== 'independent') return 0.1;
      let s = c.archetype === 'independent' ? 4 : 11;
      if ([14, 15, 16, 17, 19, 20, 57, 58, 129, 130, 140, 146].includes(c.id)) s += 5;
      if ([65, 66, 69, 70, 71, 75, 76, 77, 108, 133, 134, 142, 147].includes(c.id)) s += 5;
      if (c.isEquipment) s *= 0.25;
      return s;
    },
  },
  aggro_independent: {
    label: 'Matilha da Fronteira',
    summary: 'Ataque veloz com criaturas independentes, compras extras e pressão nas bordas.',
    primary: 'independent',
    deckNames: ['Alcateia das Ruínas', 'Garras da Névoa', 'Senda Selvagem'],
    targetMonsters: 19,
    targetEquipment: 2,
    targetResponses: 3,
    heroWeight: 0.35, // Synergizes with Fôlego do Caçador (#54)
    scoreCard: (c) => {
      let s = c.archetype === 'independent' ? 14 : 4;
      if (c.id === 37 || c.id === 38 || c.id === 40 || c.id === 41 || c.id === 42 || c.id === 46 || c.id === 47 || c.id === 48) s += 6;
      if (c.id === 51 || c.id === 54 || c.id === 62 || c.id === 63) s += 5;
      if ([3, 15, 17, 31, 127, 129, 130, 135, 136].includes(c.id)) s += 3;
      return s;
    },
  },
  defensive_control: {
    label: 'Vigília Defensiva',
    summary: 'Redução de dano, respostas táticas, terreno punitivo e remoção de ameaças.',
    primary: 'independent',
    secondary: 'orun',
    deckNames: ['Trincheira Silenciosa', 'Armadilha da Estrela', 'Último Reduto'],
    targetMonsters: 15,
    targetEquipment: 3,
    targetResponses: 6,
    heroWeight: 0.75,
    scoreCard: (c) => {
      let s = c.archetype === 'independent' ? 10 : 7;
      if (c.category === 'response') s += 8;
      if (c.id === 49 || c.id === 50 || c.id === 53 || c.id === 63) s += 7;
      if (c.id === 8 || c.id === 10 || c.id === 12 || c.id === 24 || c.id === 34 || c.id === 36) s += 6;
      if ([4, 28, 30, 39, 45, 128, 131, 132, 138, 141, 145, 149, 150].includes(c.id)) s += 5;
      return s;
    },
  },
  tri_risk: {
    label: 'Pacto Instável',
    summary: 'Combinação rara e arriscada de múltiplas facções buscando alto impacto individual.',
    primary: 'independent',
    deckNames: ['Convergência Oca', 'Três Estilhaços', 'Câmara do Eclipse'],
    targetMonsters: 17,
    targetEquipment: 2,
    targetResponses: 4,
    heroWeight: 0.95,
    scoreCard: (c) => {
      let s = 6;
      if (c.rarity === 'epic') s += 5;
      if (c.rarity === 'rare') s += 4;
      if (c.isHero) s += 5;
      if ([2, 7, 15, 22, 27, 34, 41, 46, 63, 128, 130, 134, 136, 138, 145, 146, 147, 148, 149, 150].includes(c.id)) {
        s += 5;
      }
      return s;
    },
  },
};

export const ALL_OPPONENT_STRATEGIES: OpponentStrategy[] = Object.keys(
  STRATEGY_PROFILES
) as OpponentStrategy[];

const STANDARD_OPPONENT_NAMES: Array<{ name: string; title: string; arch?: Archetype }> = [
  { name: 'Kaelen da Bigorna', title: 'Ferreiro de Vanguarda', arch: 'ferruneos' },
  { name: 'Mestra Bruna', title: 'Supervisor de Têmpera', arch: 'ferruneos' },
  { name: 'Torvald Escória', title: 'Guarda do Cofre Baixo', arch: 'ferruneos' },
  { name: 'Orin Rebitador', title: 'Engenheiro de Coluna', arch: 'ferruneos' },
  { name: 'Sera das Cinzas', title: 'Sentinelas da Véspera', arch: 'vigilia' },
  { name: 'Vesperino Corvo', title: 'Arauto da Brasa Fria', arch: 'vigilia' },
  { name: 'Nádia Fuligem', title: 'Batedora das Ruínas', arch: 'vigilia' },
  { name: 'Darian Pira', title: 'Guardião do Último Carvão', arch: 'vigilia' },
  { name: 'Tarkus Basalto', title: 'Escultor de Monólitos', arch: 'orun' },
  { name: 'Ilsa de Orun', title: 'Cronista da Primeira Era', arch: 'orun' },
  { name: 'Bram Rochaforte', title: 'Sentinela da Fenda', arch: 'orun' },
  { name: 'Vaelor Obsidiana', title: 'Portador dos Selos', arch: 'orun' },
  { name: 'Sylva da Bruma', title: 'Tecelã de Formas', arch: 'miriades' },
  { name: 'Kaelor Pluma-Cinza', title: 'Observador das Mudas', arch: 'miriades' },
  { name: 'Mirella Eco', title: 'Guia da Ninhada', arch: 'miriades' },
  { name: 'Caleb das Rédeas', title: 'Condutor da Caravana', arch: 'companhia' },
  { name: 'Helena do Pátio', title: 'Domadora Veterana', arch: 'companhia' },
  { name: 'Tomas Sela-Lunar', title: 'Batedor do Elo', arch: 'companhia' },
  { name: 'Elara da Seiva', title: 'Guardiã dos Brotos', arch: 'seiva' },
  { name: 'Fausto Raiz-Funda', title: 'Cultivador do Bosque', arch: 'seiva' },
  { name: 'Yara do Pólen', title: 'Sacerdotisa da Clareira', arch: 'seiva' },
  { name: 'Lira da Fronteira', title: 'Caçadora de Névoa', arch: 'independent' },
  { name: 'Garrik Errante', title: 'Mercenário das Colunas', arch: 'independent' },
  { name: 'Mara do Vale Seco', title: 'Rastreadora Solitária', arch: 'independent' },
  { name: 'Soren Sem-Brasão', title: 'Colecionador de Relíquias', arch: 'independent' },
];

const BOSS_OPPONENT_NAMES: Array<{ name: string; title: string; arch?: Archetype }> = [
  { name: 'Grão-Mestre Ignar', title: 'Senhor da Fornalha Oca', arch: 'ferruneos' },
  { name: 'Matriarca Solene', title: 'Primeira Chama da Vigília', arch: 'vigilia' },
  { name: 'Arconte Korrath', title: 'Voz do Monólito Vivo', arch: 'orun' },
  { name: 'Soberana Vespera', title: 'Dama das Muitas Formas', arch: 'miriades' },
  { name: 'Marechal Alaric', title: 'Primeiro Mestre do Elo', arch: 'companhia' },
  { name: 'Anciã Silvana', title: 'Custódia da Árvore-Mãe', arch: 'seiva' },
  { name: 'O Espectro do Zênite', title: 'Guardião da Estrela Oca', arch: 'independent' },
];

function weightedPick<T>(items: T[], weights: number[], rng: () => number): T {
  let total = 0;
  for (const w of weights) total += Math.max(0, w);
  if (total <= 0) return items[Math.floor(rng() * items.length) % items.length];
  let roll = rng() * total;
  for (let i = 0; i < items.length; i++) {
    roll -= Math.max(0, weights[i]);
    if (roll <= 0) return items[i];
  }
  return items[items.length - 1];
}

function pickRandomStrategy(difficulty: OpponentDifficulty, rng: () => number): OpponentStrategy {
  const weights: Record<OpponentStrategy, number> = {
    pure_ferruneos: 12,
    pure_vigilia: 12,
    pure_orun: 12,
    pure_miriades: 12,
    pure_companhia: 12,
    pure_seiva: 12,
    dual_ferr_vig: 7,
    dual_ferr_orun: 7,
    dual_vig_orun: 7,
    dual_mir_comp: 7,
    dual_mir_seiva: 7,
    dual_comp_seiva: 7,
    dual_fer_comp: 6,
    dual_orun_seiva: 6,
    dual_vig_mir: 6,
    aggro_independent: difficulty <= 2 ? 12 : 8,
    defensive_control: difficulty >= 3 ? 10 : 6,
    // Rare risky multi-archetype mix
    tri_risk: difficulty >= 4 ? 5 : 3,
  };
  return weightedPick(
    ALL_OPPONENT_STRATEGIES,
    ALL_OPPONENT_STRATEGIES.map((s) => weights[s]),
    rng
  );
}

function buildValid30CardList(
  strategy: OpponentStrategy,
  difficulty: OpponentDifficulty,
  rng: () => number
): number[] {
  const profile = STRATEGY_PROFILES[strategy];
  const counts = new Map<number, number>();
  const deck: number[] = [];
  let hasHero = false;

  const canAdd = (card: CardDefinition): boolean => {
    if (deck.length >= 30) return false;
    if (card.isHero && hasHero) return false;
    const cap = card.isHero ? 1 : 2;
    return (counts.get(card.id) ?? 0) < cap;
  };

  const add = (card: CardDefinition): boolean => {
    if (!canAdd(card)) return false;
    deck.push(card.id);
    counts.set(card.id, (counts.get(card.id) ?? 0) + 1);
    if (card.isHero) hasHero = true;
    return true;
  };

  // Sharpness exponent increases coherence with difficulty (1 = looser variety, 5 = crisp tuned build)
  const sharpness = 0.65 + difficulty * 0.32;

  const computeWeight = (card: CardDefinition): number => {
    // Avoid dead Oferenda de Rocha (#35) unless Titã de Obsidiana (#25) is in the deck
    if (card.id === 35 && (counts.get(25) ?? 0) === 0) return 0.01;
    // Avoid dead Reparo de Campo (#11) if strategy runs almost no equipment
    if (card.id === 11 && profile.targetEquipment === 0) return 0.05;
    // Boost paired transformation forms so decks don't run orphaned hatchlings
    const transformPairs: Array<[number, number]> = [
      [64, 68],
      [65, 69],
      [66, 70],
      [67, 71],
      [92, 98],
      [93, 99],
      [133, 134],
    ];
    let pairBoost = 1;
    for (const [smallId, bigId] of transformPairs) {
      if (card.id === bigId && (counts.get(smallId) ?? 0) > 0 && (counts.get(bigId) ?? 0) === 0) {
        pairBoost = 2.8;
      }
      if (card.id === smallId && (counts.get(bigId) ?? 0) > 0 && (counts.get(smallId) ?? 0) === 0) {
        pairBoost = 2.4;
      }
    }
    // Avoid #67 Criatura de Névoa without #71 Quimera das Muitas Formas
    if (card.id === 67 && (counts.get(71) ?? 0) === 0) return 0.25;
    // Guard Arqueiro-gated instant spells (#139–#144) so decks do not run dead spells without matching Arqueiro
    const archerSpellReq: Record<number, [number, number]> = {
      139: [127, 128],
      140: [129, 130],
      141: [131, 132],
      142: [133, 134],
      143: [135, 136],
      144: [137, 138],
    };
    const reqPair = archerSpellReq[card.id];
    if (reqPair) {
      const archerCount = (counts.get(reqPair[0]) ?? 0) + (counts.get(reqPair[1]) ?? 0);
      if (archerCount === 0) return 0.02;
      pairBoost *= 1.35;
    }
    // #139 also needs Ferrúneos equipment (#07/#08); #145 prefers equipped builds
    const ferrEquipCount = (counts.get(7) ?? 0) + (counts.get(8) ?? 0);
    if (card.id === 139 && ferrEquipCount === 0) return 0.04;
    if (card.id === 145 && profile.targetEquipment === 0) return 0.08;
    // #146 Cinza que Amortece needs #22 Pira de Cinzas (boost synergy when present)
    if (card.id === 146 && (counts.get(22) ?? 0) === 0 && profile.primary !== 'vigilia' && profile.secondary !== 'vigilia') {
      return 0.08;
    }
    // Pair trees (#102, #103) strongly with Seiva growth synergies
    const treeCount = (counts.get(102) ?? 0) + (counts.get(103) ?? 0);
    if ((card.id === 102 || card.id === 103) && (profile.primary === 'seiva' || profile.secondary === 'seiva') && treeCount < 3) {
      pairBoost *= 2.2;
    }
    if (card.id === 144 && treeCount === 0) return 0.04;
    if (card.id === 149 && treeCount === 0 && profile.primary !== 'seiva' && profile.secondary !== 'seiva') {
      return 0.1;
    }
    if ([92, 93, 94, 97, 101, 121, 137, 138].includes(card.id) && treeCount === 0 && profile.primary !== 'seiva' && profile.secondary !== 'seiva') {
      pairBoost *= 0.35;
    }

    let base = profile.scoreCard(card) * pairBoost;
    if (difficulty >= 4) {
      if (card.rarity === 'rare' || card.rarity === 'epic') base *= 1.25;
      if (card.id === 2 || card.id === 41 || card.id === 44) base *= 1.2;
    } else if (difficulty <= 2) {
      if (card.rarity === 'common' || card.rarity === 'uncommon') base *= 1.3;
      if (card.rarity === 'epic') base *= 0.65;
    }

    // Small encouragement for pairs on higher difficulty for deck consistency
    const existing = counts.get(card.id) ?? 0;
    if (existing === 1 && difficulty >= 3) base *= 1.35;
    if (existing === 1 && difficulty === 1) base *= 0.85;

    return Math.pow(Math.max(0.05, base), sharpness);
  };

  // 1. Optional Hero (always 0 or 1; guaranteed more often at higher difficulty & bosses)
  const heroChance = Math.min(0.95, profile.heroWeight * (0.28 + difficulty * 0.16));
  if (rng() < heroChance) {
    const heroes = CARDS.filter((c) => c.isHero);
    const chosenHero = weightedPick(
      heroes,
      heroes.map((h) => computeWeight(h)),
      rng
    );
    add(chosenHero);
  }

  // 2. Core Monsters (guarantee solid playable curve so AI never bricks on spells)
  const monsterPool = CARDS.filter((c) => c.category === 'monster' && !c.isHero);
  const monsterTarget = Math.max(
    14,
    Math.min(20, profile.targetMonsters + Math.floor((rng() - 0.5) * 3))
  );
  let guard = 0;
  while (
    deck.filter((id) => CARDS.find((c) => c.id === id)?.category === 'monster').length <
      monsterTarget &&
    guard < 200
  ) {
    guard++;
    const available = monsterPool.filter(canAdd);
    if (available.length === 0) break;
    const pick = weightedPick(
      available,
      available.map((c) => computeWeight(c)),
      rng
    );
    add(pick);
  }

  // 3. Equipment bucket (when strategy favors it)
  if (profile.targetEquipment > 0) {
    const equipPool = CARDS.filter((c) => c.isEquipment);
    for (let i = 0; i < profile.targetEquipment && deck.length < 30; i++) {
      const available = equipPool.filter(canAdd);
      if (available.length === 0) break;
      add(
        weightedPick(
          available,
          available.map((c) => computeWeight(c)),
          rng
        )
      );
    }
  }

  // 4. Response cards bucket (tactical interactivity)
  const respPool = CARDS.filter((c) => c.category === 'response');
  const respTarget = Math.max(
    1,
    Math.min(6, profile.targetResponses + (difficulty >= 4 ? 1 : difficulty === 1 ? -1 : 0))
  );
  for (let i = 0; i < respTarget && deck.length < 30; i++) {
    const available = respPool.filter(canAdd);
    if (available.length === 0) break;
    add(
      weightedPick(
        available,
        available.map((c) => computeWeight(c)),
        rng
      )
    );
  }

  // 5. Fill remaining slots with spells & synergistic monsters (no second hero)
  const fillPool = CARDS.filter((c) => !c.isHero);
  guard = 0;
  while (deck.length < 30 && guard < 300) {
    guard++;
    const available = fillPool.filter(canAdd);
    if (available.length === 0) break;
    add(
      weightedPick(
        available,
        available.map((c) => computeWeight(c)),
        rng
      )
    );
  }

  // Deterministic safety validation via centralized validateDeck() (no collection cap for AI!)
  const check = validateDeck(deck);
  if (check.valid) {
    return deck.sort((a, b) => a - b);
  }

  // Fallback repair: rebuild sequentially from non-hero catalog respecting caps
  const safe: number[] = [];
  for (const card of CARDS) {
    if (card.isHero) continue;
    for (let k = 0; k < 2 && safe.length < 30; k++) {
      safe.push(card.id);
    }
    if (safe.length === 30) break;
  }
  return safe;
}

/**
 * Generates a fresh, legal 30-card opponent deck directly from the full 150-card catalog,
 * completely independent of the player's owned collection.
 */
export function generateOpponentDeck(options: GenerateOpponentOptions = {}): GeneratedOpponent {
  const seed =
    options.seed !== undefined
      ? options.seed >>> 0
      : ((Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0) || 1337;
  const rng = createSeededRng(seed);
  const difficulty: OpponentDifficulty = options.difficulty ?? (Math.floor(rng() * 3) + 2 as OpponentDifficulty);
  const strategy: OpponentStrategy = options.strategy ?? pickRandomStrategy(difficulty, rng);
  const profile = STRATEGY_PROFILES[strategy];

  const roster = options.isBoss ? BOSS_OPPONENT_NAMES : STANDARD_OPPONENT_NAMES;
  const matching = roster.filter(
    (p) =>
      (!options.excludeNames || !options.excludeNames.has(p.name)) &&
      (p.arch === profile.primary || p.arch === profile.secondary)
  );
  const fallbackPool = roster.filter(
    (p) => !options.excludeNames || !options.excludeNames.has(p.name)
  );
  const pool = matching.length > 0 ? matching : fallbackPool.length > 0 ? fallbackPool : roster;
  const persona = pool[Math.floor(rng() * pool.length) % pool.length];

  const deckTitle =
    profile.deckNames[Math.floor(rng() * profile.deckNames.length) % profile.deckNames.length];
  const cards = buildValid30CardList(strategy, difficulty, rng);

  const deck: DeckDefinition = {
    id: `ai-gen-${seed.toString(36)}-${strategy}`,
    name: `${deckTitle}`,
    description: `${persona.name} (${profile.label}) — ${profile.summary}`,
    archetypeFocus: profile.primary,
    cards,
    isStarter: false,
  };

  return {
    seed,
    name: persona.name,
    title: persona.title,
    strategy,
    strategyLabel: profile.label,
    strategySummary: profile.summary,
    difficulty,
    primaryArchetype: profile.primary,
    secondaryArchetype: profile.secondary,
    deck,
  };
}
