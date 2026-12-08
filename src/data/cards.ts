import { EXPANSION_CARDS } from './expansionCards';
import type { CardCounterRule } from '../engine/counters';

export type PlayableArchetype =
  | 'ferruneos'
  | 'vigilia'
  | 'orun'
  | 'miriades'
  | 'companhia'
  | 'seiva';
export type Archetype = PlayableArchetype | 'independent';
export type CardClass = 'Guerreiro' | 'Mago' | 'Guardião' | 'Ladino' | 'Monstro' | 'Arqueiro';
export type CardCategory = 'monster' | 'spell' | 'response';
export type CardSubType =
  | 'monster'
  | 'instant_spell'
  | 'permanent_spell'
  | 'equipment'
  | 'response';
export type Rarity = 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary';
export type MaterialProfile =
  | 'metal'
  | 'ash'
  | 'stone'
  | 'arcane'
  | 'venom'
  | 'bone'
  | 'wind'
  | 'iron'
  | 'fur'
  | 'feather'
  | 'scale'
  | 'wood'
  | 'bloom'
  | 'leather'
  | 'moss';
export type ParticleProfile =
  | 'sparks'
  | 'embers'
  | 'dust'
  | 'shards'
  | 'ash'
  | 'runes'
  | 'pollen'
  | 'leaves'
  | 'spores'
  | 'down'
  | 'mist'
  | 'trail-dust';
export type HeroAnimationId =
  | 'colosso-da-bigorna'
  | 'arauto-da-cinza'
  | 'tita-de-obsidiana'
  | 'quimera-das-muitas-formas'
  | 'mestre-dos-lacos'
  | 'coracao-da-floresta'
  | null;
export type ResponseOutcomeVisual = 'block' | 'deflect' | 'cancel' | 'return';

export const PLAYABLE_ARCHETYPES: PlayableArchetype[] = [
  'ferruneos',
  'vigilia',
  'orun',
  'miriades',
  'companhia',
  'seiva',
];

export interface CardDefinition {
  id: number;
  code: string;
  name: string;
  archetype: Archetype;
  /** Present strictly on monster cards (category === 'monster'). Spells and responses never have a class. */
  cardClass?: CardClass;
  category: CardCategory;
  subType: CardSubType;
  baseAtk: number | null;
  rarity: Rarity;
  isHero: boolean;
  /** True for permanent spells and permanent-sealed equipment that occupy a column's Spell Zone. */
  occupiesSpellZone: boolean;
  /** True for equipment cards attached directly to a monster. */
  isEquipment: boolean;
  /** True for any card that counts as a Permanent Spell in play (including common attached equipment, GDD §7.2). */
  countsAsPermanent: boolean;
  /** True for equipment with the permanent seal (occupies Spell Zone too). */
  hasPermanentSeal: boolean;
  /** Target large-form card ID when this small monster can transform (Expansão 126). */
  transformTargetCardId?: number;
  /** Counter types supported by this card and optional limits/overflow behavior. */
  counterRules?: CardCounterRule[];
  /** Clean, game-ready rules text faithful to GDD 1.0.3 mechanics */
  effectText: string;
  /** Unique dark-fantasy atmospheric quote (purely narrative, no rules) */
  flavorText: string;
  /** Explicit downside / counterbalance text if present */
  downsideText?: string;
  /** Trigger description for Response cards */
  triggerText?: string;
  /** Short tactical hint used in compact tooltips/inspectors */
  roleSummary: string;
  /** Visual FX profile parameters (Direção Visual 1.1.0 §9.2) */
  visualProfile: string;
  materialProfile: MaterialProfile;
  particleProfile: ParticleProfile;
  accentColor: string;
  heroAnimation: HeroAnimationId;
  responseVisual?: ResponseOutcomeVisual;
}

export const ARCHETYPE_META: Record<
  Archetype,
  {
    label: string;
    shortLabel: string;
    epithet: string;
    primary: string;
    light: string;
    shadow: string;
    shapeLanguage: string;
  }
> = {
  ferruneos: {
    label: 'Ferrúneos',
    shortLabel: 'Ferrúneos',
    epithet: 'Os Forjadores do Impossível',
    primary: '#A85E32',
    light: '#F2B45B',
    shadow: '#303A40',
    shapeLanguage: 'Placas angulares, rebites, engrenagens e linhas de forja',
  },
  vigilia: {
    label: 'Vigília de Véspera',
    shortLabel: 'Vigília',
    epithet: 'Os Herdeiros das Cinzas',
    primary: '#9E3D2E',
    light: '#E58A43',
    shadow: '#494047',
    shapeLanguage: 'Arcos irregulares, fumaça em camadas, brasas e cinzas',
  },
  orun: {
    label: 'Despertos de Orun',
    shortLabel: 'Orun',
    epithet: 'Os Ecos da Primeira Era',
    primary: '#202A31',
    light: '#81A7A0',
    shadow: '#50565A',
    shapeLanguage: 'Polígonos monumentais, fissuras minerais e runas gravadas',
  },
  miriades: {
    label: 'Miríades',
    shortLabel: 'Miríades',
    epithet: 'Os Povos de Muitas Formas',
    primary: '#51405F',
    light: '#D2C4D9',
    shadow: '#292630',
    shapeLanguage: 'Silhuetas orgânicas variadas, chifres, penas, pelagem, escamas e marcas repetidas',
  },
  companhia: {
    label: 'Companhia do Elo',
    shortLabel: 'Companhia',
    epithet: 'Os Guardiões do Vínculo',
    primary: '#365B59',
    light: '#C99B59',
    shadow: '#302B2B',
    shapeLanguage: 'Nós, correias, argolas, caminhos, trilhas e linhas de conexão',
  },
  seiva: {
    label: 'Círculo da Seiva',
    shortLabel: 'Seiva',
    epithet: 'Os Guardiões do Florescimento',
    primary: '#31533D',
    light: '#C78BA7',
    shadow: '#26372D',
    shapeLanguage: 'Raízes entrelaçadas, anéis de crescimento, nervuras de folhas, pétalas e botões',
  },
  independent: {
    label: 'Independente',
    shortLabel: 'Indep.',
    epithet: 'Criaturas, Lendas e Relíquias',
    primary: '#AEB6B7',
    light: '#D6C9A7',
    shadow: '#3D4148',
    shapeLanguage: 'Natureza individual sem brasão de facção',
  },
};

export const RARITY_META: Record<
  Rarity,
  {
    label: string;
    color: string;
    borderColor: string;
    duplicatePoints: number;
    heroDuplicatePoints?: number;
  }
> = {
  common: {
    label: 'Comum',
    color: '#A2A6AB',
    borderColor: '#565C64',
    duplicatePoints: 15,
  },
  uncommon: {
    label: 'Incomum',
    color: '#C79B6E',
    borderColor: '#8B6540',
    duplicatePoints: 25,
  },
  rare: {
    label: 'Rara',
    color: '#7FB2C2',
    borderColor: '#487A8A',
    duplicatePoints: 50,
  },
  epic: {
    label: 'Épica',
    color: '#C98A7A',
    borderColor: '#965143',
    duplicatePoints: 90,
  },
  legendary: {
    label: 'Lendária',
    color: '#F2B45B',
    borderColor: '#C58732',
    duplicatePoints: 150,
    heroDuplicatePoints: 300,
  },
};

/** Official Independent parcels for Archetype Packs (Doc Complementar 1.0.0 §10.1 + Expansão 126) */
export const ARCHETYPE_INDEPENDENT_PARCELS: Record<PlayableArchetype, number[]> = {
  ferruneos: [37, 38, 39, 40, 49, 51, 61],
  vigilia: [41, 42, 43, 44, 50, 52, 53],
  orun: [45, 46, 47, 48, 54, 62, 63],
  miriades: [106, 107, 108, 109, 110, 111, 112],
  companhia: [113, 114, 115, 116, 117, 118, 119],
  seiva: [120, 121, 122, 123, 124, 125, 126],
};

/** Official Pools (Doc Complementar 1.0.0 §10 + Expansão 126 + Expansão Final 150) */
export const ARCHETYPE_POOLS: Record<Archetype, number[]> = {
  ferruneos: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 55, 56, 127, 128, 139, 145],
  vigilia: [13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 57, 58, 129, 130, 140, 146],
  orun: [25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 59, 60, 131, 132, 141, 150],
  miriades: [64, 65, 66, 67, 68, 69, 70, 71, 72, 73, 74, 75, 76, 77, 133, 134, 142, 147],
  companhia: [78, 79, 80, 81, 82, 83, 84, 85, 86, 87, 88, 89, 90, 91, 135, 136, 143, 148],
  seiva: [92, 93, 94, 95, 96, 97, 98, 99, 100, 101, 102, 103, 104, 105, 137, 138, 144, 149],
  independent: [
    37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54, 61, 62, 63,
    106, 107, 108, 109, 110, 111, 112, 113, 114, 115, 116, 117, 118, 119, 120, 121, 122, 123, 124,
    125, 126,
  ],
};

export const CARDS: CardDefinition[] = [
  // =========================================================================
  // FERRÚNEOS — Cartas 01 a 12
  // =========================================================================
  {
    id: 1,
    code: '01',
    name: 'Colosso da Bigorna',
    archetype: 'ferruneos',
    cardClass: 'Guardião',
    category: 'monster',
    subType: 'monster',
    baseAtk: 7,
    rarity: 'legendary',
    isHero: true,
    occupiesSpellZone: false,
    isEquipment: false,
    countsAsPermanent: false,
    hasPermanentSeal: false,
    effectText:
      'Ao entrar em campo: pode buscar no deck um Equipamento comum de Ferrúneos (Lâmina Rubra ou Placa de Têmpera), revelá-lo, Equipar nesta carta e embaralhar o deck.',
    flavorText:
      'Quando a bigorna cala nas profundezas, é porque o Colosso se ergueu para caminhar.',
    downsideText:
      'Enquanto estiver em campo, você não pode usar Mover (voluntário ou por efeito) em Invocações aliadas, incluindo esta. Reposicionar continua permitido.',
    roleSummary: 'Herói · Busca e Equipa do deck; trava Mover aliado',
    visualProfile: 'hero-forge-colossus',
    materialProfile: 'metal',
    particleProfile: 'sparks',
    accentColor: '#F2B45B',
    heroAnimation: 'colosso-da-bigorna',
  },
  {
    id: 2,
    code: '02',
    name: 'Mestre da Forja',
    archetype: 'ferruneos',
    cardClass: 'Guerreiro',
    category: 'monster',
    subType: 'monster',
    baseAtk: 5,
    rarity: 'rare',
    isHero: false,
    occupiesSpellZone: false,
    isEquipment: false,
    countsAsPermanent: false,
    hasPermanentSeal: false,
    effectText:
      'Ao ser invocada: adicione à mão 1 Permanente de Ferrúneos (Magia Permanente ou Equipamento) do seu deck, se houver, e embaralhe o deck.',
    flavorText:
      'Cada cicatriz em suas mãos guarda a têmpera de uma lâmina que jamais partiu.',
    roleSummary: 'Busca 1 Permanente de Ferrúneos (Magia Permanente ou Equipamento)',
    visualProfile: 'forge-master',
    materialProfile: 'metal',
    particleProfile: 'sparks',
    accentColor: '#F2B45B',
    heroAnimation: null,
  },
  {
    id: 3,
    code: '03',
    name: 'Martelo de Escória',
    archetype: 'ferruneos',
    cardClass: 'Guerreiro',
    category: 'monster',
    subType: 'monster',
    baseAtk: 3,
    rarity: 'uncommon',
    isHero: false,
    occupiesSpellZone: false,
    isEquipment: false,
    countsAsPermanent: false,
    hasPermanentSeal: false,
    effectText:
      'Início da sua Fase de Ação: recebe +2 ATK até o fim do turno.',
    flavorText:
      'O ferro impuro se curva ao primeiro choque; a escória ardente prefere quebrar o alvo.',
    roleSummary: '+2 ATK até o fim do turno no início da Fase de Ação',
    visualProfile: 'slag-hammer',
    materialProfile: 'metal',
    particleProfile: 'sparks',
    accentColor: '#E89B48',
    heroAnimation: null,
  },
  {
    id: 4,
    code: '04',
    name: 'Sentinela de Aço',
    archetype: 'ferruneos',
    cardClass: 'Guardião',
    category: 'monster',
    subType: 'monster',
    baseAtk: 5,
    rarity: 'rare',
    isHero: false,
    occupiesSpellZone: false,
    isEquipment: false,
    countsAsPermanent: false,
    hasPermanentSeal: false,
    effectText:
      'Enquanto houver Magia Permanente aliada nesta coluna (incl. Equipamento), não pode ser alvo de Mover inimigo. Reposicionar continua permitido.',
    flavorText:
      'Portões caem e muralhas cedem; o Sentinela apenas afunda as botas na pedra.',
    roleSummary: 'Imune a alvo de Mover inimigo com Permanente na coluna',
    visualProfile: 'steel-sentinel',
    materialProfile: 'iron',
    particleProfile: 'sparks',
    accentColor: '#D6A15C',
    heroAnimation: null,
  },
  {
    id: 5,
    code: '05',
    name: 'Aprendiz da Bigorna',
    archetype: 'ferruneos',
    cardClass: 'Guerreiro',
    category: 'monster',
    subType: 'monster',
    baseAtk: 2,
    rarity: 'common',
    isHero: false,
    occupiesSpellZone: false,
    isEquipment: false,
    countsAsPermanent: false,
    hasPermanentSeal: false,
    effectText:
      'Ao ser sacrificada voluntariamente: pode causar 1 dano direto ao oponente.',
    flavorText:
      'Mesmo o golpe mais breve acende a faísca que consome o ferro frio.',
    roleSummary: 'Sacrifício voluntário: pode causar 1 dano direto',
    visualProfile: 'forge-apprentice',
    materialProfile: 'metal',
    particleProfile: 'sparks',
    accentColor: '#C98348',
    heroAnimation: null,
  },
  {
    id: 6,
    code: '06',
    name: 'Operário Fundidor',
    archetype: 'ferruneos',
    cardClass: 'Guardião',
    category: 'monster',
    subType: 'monster',
    baseAtk: 3,
    rarity: 'uncommon',
    isHero: false,
    occupiesSpellZone: false,
    isEquipment: false,
    countsAsPermanent: false,
    hasPermanentSeal: false,
    effectText:
      'Ao entrar em campo: se controlar outra Invocação Guerreiro ou Guardião, recebe +2 ATK.',
    flavorText:
      'Nenhuma forja sobrevive a um único martelo; o aço nasce do ritmo compartilhado.',
    roleSummary: 'Entrada: +2 ATK com outro Guerreiro ou Guardião',
    visualProfile: 'foundry-worker',
    materialProfile: 'metal',
    particleProfile: 'sparks',
    accentColor: '#DF9B4F',
    heroAnimation: null,
  },
  {
    id: 7,
    code: '07',
    name: 'Lâmina Rubra',
    archetype: 'ferruneos',
    category: 'spell',
    subType: 'equipment',
    baseAtk: null,
    rarity: 'rare',
    isHero: false,
    occupiesSpellZone: false,
    isEquipment: true,
    countsAsPermanent: true,
    hasPermanentSeal: false,
    effectText:
      'Equipe em uma Invocação aliada: ela recebe +2 ATK enquanto este Equipamento permanecer acoplado.',
    flavorText:
      'Retirada do braseiro antes do resfriamento, ela ainda lembra a sede da fornalha.',
    roleSummary: 'Equipamento: +2 ATK',
    visualProfile: 'crimson-blade',
    materialProfile: 'metal',
    particleProfile: 'sparks',
    accentColor: '#E27A48',
    heroAnimation: null,
  },
  {
    id: 8,
    code: '08',
    name: 'Placa de Têmpera',
    archetype: 'ferruneos',
    category: 'spell',
    subType: 'equipment',
    baseAtk: null,
    rarity: 'rare',
    isHero: false,
    occupiesSpellZone: false,
    isEquipment: true,
    countsAsPermanent: true,
    hasPermanentSeal: false,
    effectText:
      'Equipe em uma Invocação aliada.\nAo perder combate por ATK menor: reduza em 1 a perda total de PV desse combate (mín. 0; acumula). A portadora ainda é destruída.',
    flavorText:
      'Três lâminas de aço rebitado não salvam o soldado, mas guardam quem luta atrás dele.',
    roleSummary: 'Equipamento: -1 dano de PV ao perder combate',
    visualProfile: 'temper-plate',
    materialProfile: 'iron',
    particleProfile: 'sparks',
    accentColor: '#F2B45B',
    heroAnimation: null,
  },
  {
    id: 9,
    code: '09',
    name: 'Fornalha da Linha',
    archetype: 'ferruneos',
    category: 'spell',
    subType: 'permanent_spell',
    baseAtk: null,
    rarity: 'rare',
    isHero: false,
    occupiesSpellZone: true,
    isEquipment: false,
    countsAsPermanent: true,
    hasPermanentSeal: false,
    effectText:
      'Invocações aliadas que entrarem nesta coluna recebem +1 ATK até o próximo combate da Invocação.',
    flavorText:
      'Quem marcha diante das bocas de fogo já entra em batalha com o sangue aquecido.',
    roleSummary: 'Permanente: +1 ATK até o próximo combate ao entrar aqui',
    visualProfile: 'line-furnace',
    materialProfile: 'metal',
    particleProfile: 'embers',
    accentColor: '#F2B45B',
    heroAnimation: null,
  },
  {
    id: 10,
    code: '10',
    name: 'Desmontar Peça',
    archetype: 'ferruneos',
    category: 'spell',
    subType: 'instant_spell',
    baseAtk: null,
    rarity: 'rare',
    isHero: false,
    occupiesSpellZone: false,
    isEquipment: false,
    countsAsPermanent: false,
    hasPermanentSeal: false,
    effectText:
      'Destrua 1 Magia Permanente inimiga (incl. Equipamento). Se o oponente não controlar nenhuma, compre 1 carta.',
    flavorText:
      'Um único pino frouxo desfaz o trabalho de uma semana de forja.',
    roleSummary: 'Destrói Permanente inimiga ou compra 1 carta',
    visualProfile: 'dismantle-gear',
    materialProfile: 'metal',
    particleProfile: 'shards',
    accentColor: '#D69A52',
    heroAnimation: null,
  },
  {
    id: 11,
    code: '11',
    name: 'Reparo de Campo',
    archetype: 'ferruneos',
    category: 'spell',
    subType: 'instant_spell',
    baseAtk: null,
    rarity: 'uncommon',
    isHero: false,
    occupiesSpellZone: false,
    isEquipment: false,
    countsAsPermanent: false,
    hasPermanentSeal: false,
    effectText:
      'Requer controlar ao menos 1 Invocação aliada equipada. Restaure 2 PV (ou 3 PV com 2+ equipadas; máx. 20).',
    flavorText:
      'Entre um estrondo e outro, aperta-se a correia e volta-se à linha.',
    roleSummary: 'Restaura 2 PV (3 PV com 2+ equipadas)',
    visualProfile: 'field-repair',
    materialProfile: 'metal',
    particleProfile: 'sparks',
    accentColor: '#F2B45B',
    heroAnimation: null,
  },
  {
    id: 12,
    code: '12',
    name: 'Falha de Têmpera',
    archetype: 'ferruneos',
    category: 'spell',
    subType: 'instant_spell',
    baseAtk: null,
    rarity: 'rare',
    isHero: false,
    occupiesSpellZone: false,
    isEquipment: false,
    countsAsPermanent: false,
    hasPermanentSeal: false,
    effectText:
      'Escolha 1 Invocação inimiga com bônus ou penalidade de ATK. Remova 1 desses efeitos e suspenda a fonte dele para esse alvo até o fim do turno. Não destrói Equipamentos nem afeta bônus exclusivos de combate.',
    flavorText:
      'Frio demais na água, frágil demais no impacto.',
    roleSummary: 'Remove 1 bônus/penalidade de ATK inimigo e suspende a fonte no turno',
    visualProfile: 'temper-flaw',
    materialProfile: 'metal',
    particleProfile: 'shards',
    accentColor: '#C8763E',
    heroAnimation: null,
  },

  // =========================================================================
  // VIGÍLIA DE VÉSPERA — Cartas 13 a 24
  // =========================================================================
  {
    id: 13,
    code: '13',
    name: 'Espectro da Brasa',
    archetype: 'vigilia',
    cardClass: 'Mago',
    category: 'monster',
    subType: 'monster',
    baseAtk: 3,
    rarity: 'common',
    isHero: false,
    occupiesSpellZone: false,
    isEquipment: false,
    countsAsPermanent: false,
    hasPermanentSeal: false,
    effectText:
      'Contínuo: +1 ATK para cada Zona de Invocação vazia nos dois campos (máx. +3 ATK).',
    flavorText:
      'Onde o campo silencia e os corpos desaparecem, a brasa encontra ar para respirar.',
    roleSummary: 'Contínuo: +1 ATK por Zona de Invocação vazia (máx. +3)',
    visualProfile: 'ember-wraith',
    materialProfile: 'ash',
    particleProfile: 'embers',
    accentColor: '#E58A43',
    heroAnimation: null,
  },
  {
    id: 14,
    code: '14',
    name: 'Arauto da Cinza',
    archetype: 'vigilia',
    cardClass: 'Guerreiro',
    category: 'monster',
    subType: 'monster',
    baseAtk: 7,
    rarity: 'legendary',
    isHero: true,
    occupiesSpellZone: false,
    isEquipment: false,
    countsAsPermanent: false,
    hasPermanentSeal: false,
    effectText:
      'Herói da Vigília de Véspera.',
    flavorText:
      'Não prometeu reconstruir o passado — apenas manter a última chama acesa até o amanhecer.',
    downsideText:
      'Início da sua Fase Final: destrua 1 Magia Permanente ou Equipamento aliado, se houver.',
    roleSummary: 'Herói · 7 ATK; destrói 1 Magia Permanente ou Equipamento aliado na Fase Final',
    visualProfile: 'hero-ash-herald',
    materialProfile: 'ash',
    particleProfile: 'embers',
    accentColor: '#E58A43',
    heroAnimation: 'arauto-da-cinza',
  },
  {
    id: 15,
    code: '15',
    name: 'Cão de Fuligem',
    archetype: 'vigilia',
    cardClass: 'Ladino',
    category: 'monster',
    subType: 'monster',
    baseAtk: 4,
    rarity: 'rare',
    isHero: false,
    occupiesSpellZone: false,
    isEquipment: false,
    countsAsPermanent: false,
    hasPermanentSeal: false,
    effectText:
      'Ao entrar em campo: pode Mover 1 Invocação inimiga para uma coluna adjacente vazia do lado dela.',
    flavorText:
      'Antes que o uivo termine, a formação já se abriu em pânico.',
    roleSummary: 'Entrada: pode Mover inimiga para coluna adjacente vazia',
    visualProfile: 'soot-hound',
    materialProfile: 'ash',
    particleProfile: 'ash',
    accentColor: '#D6713B',
    heroAnimation: null,
  },
  {
    id: 16,
    code: '16',
    name: 'Piromante da Fenda',
    archetype: 'vigilia',
    cardClass: 'Mago',
    category: 'monster',
    subType: 'monster',
    baseAtk: 4,
    rarity: 'uncommon',
    isHero: false,
    occupiesSpellZone: false,
    isEquipment: false,
    countsAsPermanent: false,
    hasPermanentSeal: false,
    effectText:
      'Início da sua Fase de Ação: se o oponente tiver 3+ cartas na mão, ele perde 1 PV.',
    flavorText:
      'Hesitar demais diante da fenda dá ao fogo tempo de sobra para escolher o que queimar.',
    roleSummary: 'Fase de Ação: -1 PV se inimigo tiver 3+ cartas na mão',
    visualProfile: 'rift-pyromancer',
    materialProfile: 'ash',
    particleProfile: 'embers',
    accentColor: '#E58A43',
    heroAnimation: null,
  },
  {
    id: 17,
    code: '17',
    name: 'Rastreador de Brasas',
    archetype: 'vigilia',
    cardClass: 'Ladino',
    category: 'monster',
    subType: 'monster',
    baseAtk: 4,
    rarity: 'uncommon',
    isHero: false,
    occupiesSpellZone: false,
    isEquipment: false,
    countsAsPermanent: false,
    hasPermanentSeal: false,
    effectText:
      'Após destruir uma Invocação inimiga em combate: pode Mover esta carta para uma coluna aliada vazia.',
    flavorText:
      'Ele nunca pisa duas vezes na mesma cinza ainda morna.',
    roleSummary: 'Após abater em combate: pode Mover-se',
    visualProfile: 'ember-tracker',
    materialProfile: 'ash',
    particleProfile: 'embers',
    accentColor: '#D97E3C',
    heroAnimation: null,
  },
  {
    id: 18,
    code: '18',
    name: 'Vigia das Cinzas',
    archetype: 'vigilia',
    cardClass: 'Guardião',
    category: 'monster',
    subType: 'monster',
    baseAtk: 4,
    rarity: 'common',
    isHero: false,
    occupiesSpellZone: false,
    isEquipment: false,
    countsAsPermanent: false,
    hasPermanentSeal: false,
    effectText:
      'Contínuo: +1 ATK enquanto você não controlar nenhuma Magia Permanente (incl. Equipamentos).',
    flavorText:
      'Quem nada carrega reage primeiro quando o vento muda.',
    roleSummary: 'Contínuo: +1 ATK sem Permanentes aliadas',
    visualProfile: 'ash-watcher',
    materialProfile: 'ash',
    particleProfile: 'ash',
    accentColor: '#C66A43',
    heroAnimation: null,
  },
  {
    id: 19,
    code: '19',
    name: 'Rajada Repulsora',
    archetype: 'vigilia',
    category: 'spell',
    subType: 'instant_spell',
    baseAtk: null,
    rarity: 'rare',
    isHero: false,
    occupiesSpellZone: false,
    isEquipment: false,
    countsAsPermanent: false,
    hasPermanentSeal: false,
    effectText:
      'Mova 1 Invocação inimiga para uma coluna vazia do lado dela.',
    flavorText:
      'O sopro quente das ruínas não derruba a armadura — arrasta quem está dentro dela.',
    roleSummary: 'Move Invocação inimiga para qualquer coluna vazia',
    visualProfile: 'repulsor-gust',
    materialProfile: 'wind',
    particleProfile: 'ash',
    accentColor: '#E58A43',
    heroAnimation: null,
  },
  {
    id: 20,
    code: '20',
    name: 'Fagulha de Ruptura',
    archetype: 'vigilia',
    category: 'spell',
    subType: 'instant_spell',
    baseAtk: null,
    rarity: 'uncommon',
    isHero: false,
    occupiesSpellZone: false,
    isEquipment: false,
    countsAsPermanent: false,
    hasPermanentSeal: false,
    effectText:
      'Se controlar uma Invocação aliada Mago ou Ladino, o oponente perde 2 PV.',
    flavorText:
      'Basta uma rachadura no escuro para a faísca alcançar a pólvora.',
    roleSummary: '2 dano direto (requer Mago ou Ladino aliado)',
    visualProfile: 'rupture-spark',
    materialProfile: 'ash',
    particleProfile: 'embers',
    accentColor: '#E58A43',
    heroAnimation: null,
  },
  {
    id: 21,
    code: '21',
    name: 'Fumaça Cegante',
    archetype: 'vigilia',
    category: 'spell',
    subType: 'instant_spell',
    baseAtk: null,
    rarity: 'rare',
    isHero: false,
    occupiesSpellZone: false,
    isEquipment: false,
    countsAsPermanent: false,
    hasPermanentSeal: false,
    effectText:
      'Escolha 1 Invocação inimiga: ela recebe -2 ATK até o fim do turno.',
    flavorText:
      'Na neblina de fuligem, golpear com força serve apenas para ferir o vazio.',
    roleSummary: '-2 ATK até o fim do turno em 1 inimiga',
    visualProfile: 'blinding-smoke',
    materialProfile: 'ash',
    particleProfile: 'ash',
    accentColor: '#B57B6E',
    heroAnimation: null,
  },
  {
    id: 22,
    code: '22',
    name: 'Pira de Cinzas',
    archetype: 'vigilia',
    category: 'spell',
    subType: 'permanent_spell',
    baseAtk: null,
    rarity: 'epic',
    isHero: false,
    occupiesSpellZone: true,
    isEquipment: false,
    countsAsPermanent: true,
    hasPermanentSeal: false,
    counterRules: [{ typeId: 'ash', max: 2, overflowBehavior: 'trigger_or_clamp' }],
    effectText:
      'Sempre que uma Invocação for destruída em qualquer coluna, ganhe 1 marcador de Cinza (máx. 2; empates somam).\nCom 2 marcadores: envie esta carta ao descarte e o oponente perde 2 PV.',
    flavorText:
      'Cada queda alimenta o mesmo altar silencioso de carvão.',
    roleSummary: 'Permanente: 2 destruições (Cinza) → 2 dano ao oponente',
    visualProfile: 'ash-pyre',
    materialProfile: 'ash',
    particleProfile: 'embers',
    accentColor: '#E58A43',
    heroAnimation: null,
  },
  {
    id: 23,
    code: '23',
    name: 'Vento de Brasa',
    archetype: 'vigilia',
    category: 'spell',
    subType: 'instant_spell',
    baseAtk: null,
    rarity: 'uncommon',
    isHero: false,
    occupiesSpellZone: false,
    isEquipment: false,
    countsAsPermanent: false,
    hasPermanentSeal: false,
    effectText:
      'Reposicione duas Invocações aliadas em campo.',
    flavorText:
      'Como fagulhas no redemoinho, onde havia um escudo agora há uma lâmina.',
    roleSummary: 'Reposiciona 2 Invocações aliadas',
    visualProfile: 'ember-wind',
    materialProfile: 'wind',
    particleProfile: 'embers',
    accentColor: '#E58A43',
    heroAnimation: null,
  },
  {
    id: 24,
    code: '24',
    name: 'Extinção de Chamas',
    archetype: 'vigilia',
    category: 'spell',
    subType: 'instant_spell',
    baseAtk: null,
    rarity: 'epic',
    isHero: false,
    occupiesSpellZone: false,
    isEquipment: false,
    countsAsPermanent: false,
    hasPermanentSeal: false,
    effectText:
      'Escolha 1 coluna com ao menos 1 Magia Permanente ou Equipamento e destrua todos eles nos dois campos. Invocações não são afetadas.',
    flavorText:
      'Para deter um incêndio, a Vigília sufoca tudo o que poderia queimar.',
    roleSummary: 'Destrói todas as Permanentes/Equip. de 1 coluna',
    visualProfile: 'flame-extinction',
    materialProfile: 'ash',
    particleProfile: 'ash',
    accentColor: '#C4533C',
    heroAnimation: null,
  },

  // =========================================================================
  // DESPERTOS DE ORUN — Cartas 25 a 36
  // =========================================================================
  {
    id: 25,
    code: '25',
    name: 'Titã de Obsidiana',
    archetype: 'orun',
    cardClass: 'Guardião',
    category: 'monster',
    subType: 'monster',
    baseAtk: 7,
    rarity: 'legendary',
    isHero: true,
    occupiesSpellZone: false,
    isEquipment: false,
    countsAsPermanent: false,
    hasPermanentSeal: false,
    effectText:
      'Herói dos Despertos de Orun.',
    flavorText:
      'A Estrela Oca caiu e partiu o céu; sob a montanha, ele apenas abriu os olhos.',
    downsideText:
      'Ao entrar: você perde 2 PV; o oponente compra 1 carta e pode Convocar da mão 1 Invocação de ATK base ≤ 4 em uma coluna vazia.',
    roleSummary: 'Herói · 7 ATK; -2 PV, inimigo compra e pode Convocar ATK ≤ 4',
    visualProfile: 'hero-obsidian-titan',
    materialProfile: 'stone',
    particleProfile: 'dust',
    accentColor: '#81A7A0',
    heroAnimation: 'tita-de-obsidiana',
  },
  {
    id: 26,
    code: '26',
    name: 'Golias Rúnico',
    archetype: 'orun',
    cardClass: 'Guerreiro',
    category: 'monster',
    subType: 'monster',
    baseAtk: 5,
    rarity: 'uncommon',
    isHero: false,
    occupiesSpellZone: false,
    isEquipment: false,
    countsAsPermanent: false,
    hasPermanentSeal: false,
    effectText:
      'Unidade pesada dos Despertos de Orun.',
    flavorText:
      'Seu passo não conquista terreno — exige que o solo inteiro se curve ao seu peso.',
    downsideText:
      'Enquanto estiver em campo, sua Coluna 4 não pode receber Invocação Normal nem Convocar.',
    roleSummary: '5 ATK; bloqueia invocações na sua Coluna 4',
    visualProfile: 'runic-goliath',
    materialProfile: 'stone',
    particleProfile: 'runes',
    accentColor: '#81A7A0',
    heroAnimation: null,
  },
  {
    id: 27,
    code: '27',
    name: 'Devorador de Pedra',
    archetype: 'orun',
    cardClass: 'Monstro',
    category: 'monster',
    subType: 'monster',
    baseAtk: 5,
    rarity: 'epic',
    isHero: false,
    occupiesSpellZone: false,
    isEquipment: false,
    countsAsPermanent: false,
    hasPermanentSeal: false,
    effectText:
      'Ao destruir uma Invocação inimiga em combate e permanecer em campo: pode destruir 1 Magia Permanente inimiga nesta coluna (incl. Equipamento).',
    flavorText:
      'Para suas mandíbulas, pedra rúnica e aço forjado têm o mesmo sabor seco.',
    roleSummary: '5 ATK; ao abater em combate pode destruir Permanente na coluna',
    visualProfile: 'stone-devourer',
    materialProfile: 'stone',
    particleProfile: 'shards',
    accentColor: '#739D95',
    heroAnimation: null,
  },
  {
    id: 28,
    code: '28',
    name: 'Guardião do Monólito',
    archetype: 'orun',
    cardClass: 'Guardião',
    category: 'monster',
    subType: 'monster',
    baseAtk: 5,
    rarity: 'rare',
    isHero: false,
    occupiesSpellZone: false,
    isEquipment: false,
    countsAsPermanent: false,
    hasPermanentSeal: false,
    effectText:
      'Invocações aliadas de Orun com ATK base ≤ 4 em colunas adjacentes não podem ser movidas por efeitos inimigos. Reposicionar continua permitido.',
    flavorText:
      'Onde o monólito projeta sombra, a terra se recusa a ceder um palmo.',
    downsideText:
      'Você não pode ativar Magia Permanente que ocupe a Zona de Magia desta coluna (Equipamentos comuns são permitidos).',
    roleSummary: 'Protege Orun adjacentes ATK base ≤ 4 de Mover; sela Zona de Magia',
    visualProfile: 'monolith-guardian',
    materialProfile: 'stone',
    particleProfile: 'runes',
    accentColor: '#81A7A0',
    heroAnimation: null,
  },
  {
    id: 29,
    code: '29',
    name: 'Escavador de Rocha',
    archetype: 'orun',
    cardClass: 'Guerreiro',
    category: 'monster',
    subType: 'monster',
    baseAtk: 4,
    rarity: 'uncommon',
    isHero: false,
    occupiesSpellZone: false,
    isEquipment: false,
    countsAsPermanent: false,
    hasPermanentSeal: false,
    effectText:
      'Ao entrar em campo: se controlar outra Invocação de Orun com ATK base 6+ e tiver 3 ou menos cartas na mão, compre 1 carta.',
    flavorText:
      'Seguindo os gigantes, ele recolhe relíquias que dormiam há séculos sob o cascalho.',
    roleSummary: 'Entrada: compra 1 com outra Orun ATK base 6+ e mão ≤ 3',
    visualProfile: 'rock-excavator',
    materialProfile: 'stone',
    particleProfile: 'dust',
    accentColor: '#7A9994',
    heroAnimation: null,
  },
  {
    id: 30,
    code: '30',
    name: 'Baluarte de Basalto',
    archetype: 'orun',
    cardClass: 'Guardião',
    category: 'monster',
    subType: 'monster',
    baseAtk: 4,
    rarity: 'rare',
    isHero: false,
    occupiesSpellZone: false,
    isEquipment: false,
    countsAsPermanent: false,
    hasPermanentSeal: false,
    effectText:
      'Efeitos inimigos que aplicariam penalidade de ATK a Invocações aliadas de Orun com ATK base 6+ reduzem essa penalidade em 1 (ex.: -2 vira -1; -1 é anulado). Não protege contra remoção ou suspensão de bônus positivos.',
    flavorText:
      'O vento desgasta a montanha em milênios; nenhuma maldição apressa o basalto.',
    roleSummary: 'Reduz em 1 penalidades inimigas de ATK em Orun ATK base 6+',
    visualProfile: 'basalt-bulwark',
    materialProfile: 'stone',
    particleProfile: 'dust',
    accentColor: '#81A7A0',
    heroAnimation: null,
  },
  {
    id: 31,
    code: '31',
    name: 'Demolidor de Colunas',
    archetype: 'orun',
    cardClass: 'Guerreiro',
    category: 'monster',
    subType: 'monster',
    baseAtk: 4,
    rarity: 'uncommon',
    isHero: false,
    occupiesSpellZone: false,
    isEquipment: false,
    countsAsPermanent: false,
    hasPermanentSeal: false,
    effectText:
      'Ao atacar uma Invocação inimiga com ATK atual 5+: +1 ATK neste combate.',
    flavorText:
      'Ignora os pequenos; nasceu apenas para partir aquilo que se julga inabalável.',
    roleSummary: '+1 ATK de combate ao atacar Invocação 5+ ATK',
    visualProfile: 'column-breaker',
    materialProfile: 'stone',
    particleProfile: 'shards',
    accentColor: '#8EB5AE',
    heroAnimation: null,
  },
  {
    id: 32,
    code: '32',
    name: 'Arauto Sísmico',
    archetype: 'orun',
    cardClass: 'Mago',
    category: 'monster',
    subType: 'monster',
    baseAtk: 4,
    rarity: 'uncommon',
    isHero: false,
    occupiesSpellZone: false,
    isEquipment: false,
    countsAsPermanent: false,
    hasPermanentSeal: false,
    effectText:
      'Ao entrar em campo: pode Reposicionar esta carta com 1 Invocação de Orun aliada em coluna adjacente.',
    flavorText:
      'Com um toque de cajado, as placas do chão deslizam como peças de um relógio antigo.',
    roleSummary: 'Entrada: pode Reposicionar com Orun adjacente',
    visualProfile: 'seismic-herald',
    materialProfile: 'stone',
    particleProfile: 'runes',
    accentColor: '#81A7A0',
    heroAnimation: null,
  },
  {
    id: 33,
    code: '33',
    name: 'Tremor de Terra',
    archetype: 'orun',
    category: 'spell',
    subType: 'instant_spell',
    baseAtk: null,
    rarity: 'uncommon',
    isHero: false,
    occupiesSpellZone: false,
    isEquipment: false,
    countsAsPermanent: false,
    hasPermanentSeal: false,
    effectText:
      'Escolha 1 coluna. Todas as Invocações nessa coluna com ATK atual ≤ 3 (ambos os lados) recebem -1 ATK até o fim do turno.',
    flavorText:
      'Quando a crosta estremece, só permanece de pé quem aprendeu a criar raízes.',
    roleSummary: 'Escolhe 1 coluna: -1 ATK em Invocações com ATK ≤ 3',
    visualProfile: 'earth-tremor',
    materialProfile: 'stone',
    particleProfile: 'dust',
    accentColor: '#81A7A0',
    heroAnimation: null,
  },
  {
    id: 34,
    code: '34',
    name: 'Muralha de Pedra',
    archetype: 'orun',
    category: 'spell',
    subType: 'equipment',
    baseAtk: null,
    rarity: 'rare',
    isHero: false,
    occupiesSpellZone: false,
    isEquipment: true,
    countsAsPermanent: true,
    hasPermanentSeal: false,
    effectText:
      'Equipe em uma Invocação aliada.\nUma vez, se a portadora seria destruída em combate, destrua esta carta em vez dela; a portadora fica em campo, mas você sofre normalmente a perda de PV desse combate (sem dano em empate).',
    flavorText:
      'Ergue-se num instante, suporta o impossível e volta a ser poeira em silêncio.',
    roleSummary: 'Equipamento: evita 1 destruição em combate (mantém perda de PV)',
    visualProfile: 'stone-wall',
    materialProfile: 'stone',
    particleProfile: 'shards',
    accentColor: '#81A7A0',
    heroAnimation: null,
  },
  {
    id: 35,
    code: '35',
    name: 'Oferenda de Rocha',
    archetype: 'orun',
    category: 'spell',
    subType: 'instant_spell',
    baseAtk: null,
    rarity: 'epic',
    isHero: false,
    occupiesSpellZone: false,
    isEquipment: false,
    countsAsPermanent: false,
    hasPermanentSeal: false,
    effectText:
      'Requer Titã de Obsidiana na mão e uma Zona de Invocação livre para ele. Ative antes da invocação: cancela a perda de 2 PV. O oponente ainda compra 1 carta e pode Convocar ATK base ≤ 4.',
    flavorText:
      'Paga-se em pedra o tributo que, de outro modo, seria cobrado em sangue.',
    roleSummary: 'Cancela a perda de 2 PV do próximo Titã de Obsidiana',
    visualProfile: 'rock-offering',
    materialProfile: 'stone',
    particleProfile: 'runes',
    accentColor: '#97BDB5',
    heroAnimation: null,
  },
  {
    id: 36,
    code: '36',
    name: 'Fratura Tectônica',
    archetype: 'orun',
    category: 'spell',
    subType: 'instant_spell',
    baseAtk: null,
    rarity: 'epic',
    isHero: false,
    occupiesSpellZone: false,
    isEquipment: false,
    countsAsPermanent: false,
    hasPermanentSeal: false,
    effectText:
      'Escolha 1 Invocação inimiga com ATK base ≤ 4 e bônus de ATK: suspenda seus bônus positivos apenas no próximo combate dela neste turno.',
    flavorText:
      'Quando o chão se parte sob a base, nenhuma bênção sustenta o golpe.',
    roleSummary: 'Suspende bônus de inimiga ATK base ≤ 4 no próximo combate',
    visualProfile: 'tectonic-fracture',
    materialProfile: 'stone',
    particleProfile: 'shards',
    accentColor: '#81A7A0',
    heroAnimation: null,
  },

  // =========================================================================
  // INDEPENDENTES — Cartas 37 a 54
  // =========================================================================
  {
    id: 37,
    code: '37',
    name: 'Corvo Carniceiro',
    archetype: 'independent',
    cardClass: 'Monstro',
    category: 'monster',
    subType: 'monster',
    baseAtk: 2,
    rarity: 'common',
    isHero: false,
    occupiesSpellZone: false,
    isEquipment: false,
    countsAsPermanent: false,
    hasPermanentSeal: false,
    effectText:
      'Ao ser sacrificada (por qualquer método): compre 1 carta adicional.',
    flavorText:
      'Nenhum duelo acaba sem que o corvo recolha sua parte do segredo.',
    roleSummary: 'Ao ser sacrificada: compra +1 carta extra',
    visualProfile: 'carrion-crow',
    materialProfile: 'bone',
    particleProfile: 'ash',
    accentColor: '#B8B4C2',
    heroAnimation: null,
  },
  {
    id: 38,
    code: '38',
    name: 'Lobo das Colunas',
    archetype: 'independent',
    cardClass: 'Monstro',
    category: 'monster',
    subType: 'monster',
    baseAtk: 4,
    rarity: 'common',
    isHero: false,
    occupiesSpellZone: false,
    isEquipment: false,
    countsAsPermanent: false,
    hasPermanentSeal: false,
    effectText:
      'Ao ser invocada na Coluna 1 ou 4: recebe +1 ATK até o próximo combate da Invocação.',
    flavorText:
      'Os lobos das ruínas nunca atacam o centro da fila; caçam sempre pelas bordas.',
    roleSummary: 'Entrada na Col. 1 ou 4: +1 ATK até o próximo combate',
    visualProfile: 'column-wolf',
    materialProfile: 'bone',
    particleProfile: 'dust',
    accentColor: '#D6C9A7',
    heroAnimation: null,
  },
  {
    id: 39,
    code: '39',
    name: 'Urso de Pedra',
    archetype: 'independent',
    cardClass: 'Monstro',
    category: 'monster',
    subType: 'monster',
    baseAtk: 5,
    rarity: 'common',
    isHero: false,
    occupiesSpellZone: false,
    isEquipment: false,
    countsAsPermanent: false,
    hasPermanentSeal: false,
    effectText:
      'Ao ser destruída em combate (incl. empate): o controlador da Invocação inimiga perde 1 PV adicional.',
    flavorText:
      'Abater a fera é apenas metade do preço; escapar de sua queda é a outra.',
    roleSummary: 'Destruída em combate: inimigo perde 1 PV extra',
    visualProfile: 'stone-bear',
    materialProfile: 'stone',
    particleProfile: 'dust',
    accentColor: '#B6B0A4',
    heroAnimation: null,
  },
  {
    id: 40,
    code: '40',
    name: 'Víbora da Fenda',
    archetype: 'independent',
    cardClass: 'Monstro',
    category: 'monster',
    subType: 'monster',
    baseAtk: 4,
    rarity: 'uncommon',
    isHero: false,
    occupiesSpellZone: false,
    isEquipment: false,
    countsAsPermanent: false,
    hasPermanentSeal: false,
    effectText:
      'Ao entrar em campo: pode dar -1 ATK até o fim do turno à Invocação inimiga nesta coluna.',
    flavorText:
      'O bote quase não dói, até o instante em que o braço deixa de erguer a espada.',
    roleSummary: 'Entrada: -1 ATK na inimiga da mesma coluna',
    visualProfile: 'rift-viper',
    materialProfile: 'venom',
    particleProfile: 'dust',
    accentColor: '#8CA874',
    heroAnimation: null,
  },
  {
    id: 41,
    code: '41',
    name: 'Coruja Vigia',
    archetype: 'independent',
    cardClass: 'Monstro',
    category: 'monster',
    subType: 'monster',
    baseAtk: 2,
    rarity: 'common',
    isHero: false,
    occupiesSpellZone: false,
    isEquipment: false,
    countsAsPermanent: false,
    hasPermanentSeal: false,
    effectText:
      'Ao ser invocada: olhe até 2 cartas do topo do seu deck, devolva-as na ordem que escolher e compre 1 carta.',
    flavorText:
      'No crepúsculo da Estrela Oca, enxergar um passo adiante vale mais que aço.',
    roleSummary: 'Entrada: ordena 2 do topo e compra 1 carta',
    visualProfile: 'watch-owl',
    materialProfile: 'arcane',
    particleProfile: 'runes',
    accentColor: '#D6C9A7',
    heroAnimation: null,
  },
  {
    id: 42,
    code: '42',
    name: 'Javali de Carga',
    archetype: 'independent',
    cardClass: 'Monstro',
    category: 'monster',
    subType: 'monster',
    baseAtk: 4,
    rarity: 'common',
    isHero: false,
    occupiesSpellZone: false,
    isEquipment: false,
    countsAsPermanent: false,
    hasPermanentSeal: false,
    effectText:
      'Na sua Fase de Combate: +1 ATK em combate se você não usou Mover neste turno. Reposicionar não conta.',
    flavorText:
      'Em linha reta, a teimosia se torna uma arma formidável.',
    roleSummary: '+1 ATK em combate se não usou Mover no turno',
    visualProfile: 'charge-boar',
    materialProfile: 'bone',
    particleProfile: 'dust',
    accentColor: '#C4A582',
    heroAnimation: null,
  },
  {
    id: 43,
    code: '43',
    name: 'Falcão Batedor',
    archetype: 'independent',
    cardClass: 'Monstro',
    category: 'monster',
    subType: 'monster',
    baseAtk: 3,
    rarity: 'uncommon',
    isHero: false,
    occupiesSpellZone: false,
    isEquipment: false,
    countsAsPermanent: false,
    hasPermanentSeal: false,
    effectText:
      'Ao entrar em campo: escolha 1 coluna. Se o oponente controlar ali uma Magia Permanente (incl. Equipamento), compre 1 carta.',
    flavorText:
      'Do alto das nuvens cinzentas, nenhuma armadilha passa despercebida.',
    roleSummary: 'Entrada: compra 1 se inimigo tiver Permanente na coluna',
    visualProfile: 'scout-hawk',
    materialProfile: 'wind',
    particleProfile: 'dust',
    accentColor: '#C9C4B4',
    heroAnimation: null,
  },
  {
    id: 44,
    code: '44',
    name: 'Javali Escavador',
    archetype: 'independent',
    cardClass: 'Monstro',
    category: 'monster',
    subType: 'monster',
    baseAtk: 3,
    rarity: 'common',
    isHero: false,
    occupiesSpellZone: false,
    isEquipment: false,
    countsAsPermanent: false,
    hasPermanentSeal: false,
    effectText:
      'Fim da sua Fase de Ação: se tiver 2 ou menos cartas na mão, compre 1 carta.',
    flavorText:
      'Onde outros veem apenas terra revirada, ele sempre fareja algo aproveitável.',
    roleSummary: 'Fim da Fase de Ação: compra 1 com ≤ 2 cartas na mão',
    visualProfile: 'burrow-boar',
    materialProfile: 'stone',
    particleProfile: 'dust',
    accentColor: '#B59E7F',
    heroAnimation: null,
  },
  {
    id: 45,
    code: '45',
    name: 'Tartaruga Couraçada',
    archetype: 'independent',
    cardClass: 'Monstro',
    category: 'monster',
    subType: 'monster',
    baseAtk: 3,
    rarity: 'uncommon',
    isHero: false,
    occupiesSpellZone: false,
    isEquipment: false,
    countsAsPermanent: false,
    hasPermanentSeal: false,
    effectText:
      'Ao perder combate por ATK menor: reduza em 1 a perda total de PV desse combate (mín. 0; acumula).',
    flavorText:
      'Seu casco carrega marcas de lanças mais antigas que as três facções.',
    roleSummary: 'Derrotada em combate: -1 dano de PV (acumula)',
    visualProfile: 'armored-tortoise',
    materialProfile: 'stone',
    particleProfile: 'shards',
    accentColor: '#98A89A',
    heroAnimation: null,
  },
  {
    id: 46,
    code: '46',
    name: 'Raposa Astuta',
    archetype: 'independent',
    cardClass: 'Monstro',
    category: 'monster',
    subType: 'monster',
    baseAtk: 2,
    rarity: 'uncommon',
    isHero: false,
    occupiesSpellZone: false,
    isEquipment: false,
    countsAsPermanent: false,
    hasPermanentSeal: false,
    effectText:
      '1× por turno (sua Fase de Ação): pode Reposicionar esta carta com uma Invocação aliada adjacente.',
    flavorText:
      'Quando a lâmina desce sobre a névoa, ela já observa o combate do outro lado.',
    roleSummary: '1×/turno: Reposiciona com aliada adjacente',
    visualProfile: 'cunning-fox',
    materialProfile: 'wind',
    particleProfile: 'dust',
    accentColor: '#D4A574',
    heroAnimation: null,
  },
  {
    id: 47,
    code: '47',
    name: 'Touro de Campo',
    archetype: 'independent',
    cardClass: 'Monstro',
    category: 'monster',
    subType: 'monster',
    baseAtk: 5,
    rarity: 'common',
    isHero: false,
    occupiesSpellZone: false,
    isEquipment: false,
    countsAsPermanent: false,
    hasPermanentSeal: false,
    effectText:
      'Ao destruir em combate uma Invocação inimiga com ATK atual ≤ 3: o oponente perde 1 PV adicional.',
    flavorText:
      'Os fracos não detêm sua investida — apenas abrem caminho para o impacto.',
    roleSummary: 'Ao abater Invocação ATK ≤ 3: +1 dano direto',
    visualProfile: 'field-bull',
    materialProfile: 'bone',
    particleProfile: 'dust',
    accentColor: '#C49A7A',
    heroAnimation: null,
  },
  {
    id: 48,
    code: '48',
    name: 'Serpente da Cinza',
    archetype: 'independent',
    cardClass: 'Monstro',
    category: 'monster',
    subType: 'monster',
    baseAtk: 4,
    rarity: 'common',
    isHero: false,
    occupiesSpellZone: false,
    isEquipment: false,
    countsAsPermanent: false,
    hasPermanentSeal: false,
    effectText:
      'Ao atacar sem que o oponente controle Invocações em campo: +1 ATK neste combate.',
    flavorText:
      'O silêncio de um campo vazio é o sinal que a serpente espera para avançar.',
    roleSummary: '+1 ATK em combate contra campo inimigo vazio',
    visualProfile: 'ash-serpent',
    materialProfile: 'ash',
    particleProfile: 'ash',
    accentColor: '#B8A294',
    heroAnimation: null,
  },
  {
    id: 49,
    code: '49',
    name: 'Terreno Instável',
    archetype: 'independent',
    category: 'spell',
    subType: 'permanent_spell',
    baseAtk: null,
    rarity: 'epic',
    isHero: false,
    occupiesSpellZone: true,
    isEquipment: false,
    countsAsPermanent: true,
    hasPermanentSeal: false,
    effectText:
      'Invocações inimigas que entrarem ou sofrerem Mover para esta coluna recebem -1 ATK até o fim do turno. Reposicionar não ativa.',
    flavorText:
      'Cada passo em falso afunda o guerreiro na lama rachada da fronteira.',
    roleSummary: 'Permanente: -1 ATK a inimigas que entrarem/Mover na coluna',
    visualProfile: 'unstable-terrain',
    materialProfile: 'stone',
    particleProfile: 'dust',
    accentColor: '#A69D88',
    heroAnimation: null,
  },
  {
    id: 50,
    code: '50',
    name: 'Fosso de Espinhos',
    archetype: 'independent',
    category: 'spell',
    subType: 'permanent_spell',
    baseAtk: null,
    rarity: 'epic',
    isHero: false,
    occupiesSpellZone: true,
    isEquipment: false,
    countsAsPermanent: true,
    hasPermanentSeal: false,
    effectText:
      'Quando uma Invocação inimiga com ATK atual ≤ 5 atacar nesta coluna, seu controlador perde 1 PV adicional.',
    flavorText:
      'Não foram feitos para deter gigantes, mas para cobrar pedágio dos apressados.',
    roleSummary: 'Permanente: atacante inimiga ATK ≤ 5 perde 1 PV',
    visualProfile: 'spike-pit',
    materialProfile: 'bone',
    particleProfile: 'shards',
    accentColor: '#B3887B',
    heroAnimation: null,
  },
  {
    id: 51,
    code: '51',
    name: 'Instinto de Matilha',
    archetype: 'independent',
    category: 'spell',
    subType: 'instant_spell',
    baseAtk: null,
    rarity: 'common',
    isHero: false,
    occupiesSpellZone: false,
    isEquipment: false,
    countsAsPermanent: false,
    hasPermanentSeal: false,
    effectText:
      'Escolha 1 Invocação aliada de classe Monstro: ela recebe +1 ATK até o fim do turno.',
    flavorText:
      'Um único uivo transforma presas dispersas em caçadores famintos.',
    roleSummary: '+1 ATK em aliada de classe Monstro no turno',
    visualProfile: 'pack-instinct',
    materialProfile: 'bone',
    particleProfile: 'dust',
    accentColor: '#D6C9A7',
    heroAnimation: null,
  },
  {
    id: 52,
    code: '52',
    name: 'Troca de Trilha',
    archetype: 'independent',
    category: 'spell',
    subType: 'instant_spell',
    baseAtk: null,
    rarity: 'uncommon',
    isHero: false,
    occupiesSpellZone: false,
    isEquipment: false,
    countsAsPermanent: false,
    hasPermanentSeal: false,
    effectText:
      'Mova 1 Invocação aliada para uma coluna aliada vazia.',
    flavorText:
      'Abandonar o peso na trilha às vezes é o único modo de chegar inteiro.',
    roleSummary: 'Move aliada para qualquer coluna vazia',
    visualProfile: 'trail-shift',
    materialProfile: 'wind',
    particleProfile: 'dust',
    accentColor: '#AEB6B7',
    heroAnimation: null,
  },
  {
    id: 53,
    code: '53',
    name: 'Dissipar Encanto',
    archetype: 'independent',
    category: 'spell',
    subType: 'instant_spell',
    baseAtk: null,
    rarity: 'rare',
    isHero: false,
    occupiesSpellZone: false,
    isEquipment: false,
    countsAsPermanent: false,
    hasPermanentSeal: false,
    effectText:
      'Remova 1 bônus ou penalidade de ATK de 1 Invocação em campo (fontes contínuas podem reaplicá-lo).',
    flavorText:
      'Um gesto seco desfaz encantos tecidos com horas de murmúrio.',
    roleSummary: 'Remove 1 bônus ou penalidade de ATK de qualquer Invocação',
    visualProfile: 'dispel-charm',
    materialProfile: 'arcane',
    particleProfile: 'runes',
    accentColor: '#B8C4CC',
    heroAnimation: null,
  },
  {
    id: 54,
    code: '54',
    name: 'Fôlego do Caçador',
    archetype: 'independent',
    category: 'spell',
    subType: 'instant_spell',
    baseAtk: null,
    rarity: 'common',
    isHero: false,
    occupiesSpellZone: false,
    isEquipment: false,
    countsAsPermanent: false,
    hasPermanentSeal: false,
    effectText:
      'Se não controlar nenhum Herói em campo, restaure 2 PV (máx. 20).',
    flavorText:
      'Longe da sombra dos colossos, os caçadores ainda encontram um instante de paz.',
    roleSummary: '+2 PV sem Herói aliado em campo',
    visualProfile: 'hunter-breath',
    materialProfile: 'venom',
    particleProfile: 'dust',
    accentColor: '#98B48A',
    heroAnimation: null,
  },

  // =========================================================================
  // CARTAS RESPOSTA — Cartas 55 a 62
  // =========================================================================
  {
    id: 55,
    code: '55',
    name: 'Rebitagem de Emergência',
    archetype: 'ferruneos',
    category: 'response',
    subType: 'response',
    baseAtk: null,
    rarity: 'epic',
    isHero: false,
    occupiesSpellZone: false,
    isEquipment: false,
    countsAsPermanent: false,
    hasPermanentSeal: false,
    triggerText:
      'Quando um efeito inimigo for usar Mover em uma Invocação aliada.',
    effectText:
      'Cancele esse Mover sobre o alvo escolhido; ela recebe +2 ATK no próximo combate da Invocação. (Máx. 1 por evento.)',
    flavorText:
      'Dois pinos cravados às pressas prendem a armadura ao chão como uma âncora.',
    roleSummary: 'Resposta: cancela Mover inimigo e dá +2 ATK de combate',
    visualProfile: 'emergency-rivet',
    materialProfile: 'metal',
    particleProfile: 'sparks',
    accentColor: '#F2B45B',
    heroAnimation: null,
    responseVisual: 'block',
  },
  {
    id: 56,
    code: '56',
    name: 'Contrapeso da Forja',
    archetype: 'ferruneos',
    category: 'response',
    subType: 'response',
    baseAtk: null,
    rarity: 'uncommon',
    isHero: false,
    occupiesSpellZone: false,
    isEquipment: false,
    countsAsPermanent: false,
    hasPermanentSeal: false,
    triggerText:
      'Quando o oponente atacar uma Invocação aliada equipada.',
    effectText:
      'A defensora recebe +2 ATK neste combate (incl. cálculo de dano aos PV). (Máx. 1 por ataque.)',
    flavorText:
      'O peso bem distribuído transforma a força do inimigo em sua própria ruína.',
    roleSummary: 'Resposta: defensora equipada ganha +2 ATK de combate',
    visualProfile: 'forge-counterweight',
    materialProfile: 'metal',
    particleProfile: 'sparks',
    accentColor: '#F2B45B',
    heroAnimation: null,
    responseVisual: 'return',
  },
  {
    id: 57,
    code: '57',
    name: 'Passo de Fuligem',
    archetype: 'vigilia',
    category: 'response',
    subType: 'response',
    baseAtk: null,
    rarity: 'epic',
    isHero: false,
    occupiesSpellZone: false,
    isEquipment: false,
    countsAsPermanent: false,
    hasPermanentSeal: false,
    triggerText:
      'Quando o oponente iniciar a invocação de um Herói, havendo coluna adjacente vazia no lado dele.',
    effectText:
      'Após o Herói entrar, Mova-o para uma coluna adjacente vazia do lado dele. A invocação não é anulada. (Máx. 1 por invocação.)',
    flavorText:
      'Ninguém impede a chegada de uma lenda — mas sempre se pode escolher onde ela pisa.',
    roleSummary: 'Resposta: Move Herói inimigo recém-invocado',
    visualProfile: 'soot-step',
    materialProfile: 'ash',
    particleProfile: 'ash',
    accentColor: '#E58A43',
    heroAnimation: null,
    responseVisual: 'deflect',
  },
  {
    id: 58,
    code: '58',
    name: 'Véu de Cinzas',
    archetype: 'vigilia',
    category: 'response',
    subType: 'response',
    baseAtk: null,
    rarity: 'epic',
    isHero: false,
    occupiesSpellZone: false,
    isEquipment: false,
    countsAsPermanent: false,
    hasPermanentSeal: false,
    triggerText:
      'Quando uma Invocação inimiga com ATK atual 6+ atacar uma Invocação aliada.',
    effectText:
      'A atacante recebe -3 ATK apenas neste combate. (Máx. 1 por ataque.)',
    flavorText:
      'Uma cortina de cinzas frias rouba o ímpeto até do golpe mais feroz.',
    roleSummary: 'Resposta: -3 ATK de combate na atacante 6+',
    visualProfile: 'ash-veil',
    materialProfile: 'ash',
    particleProfile: 'embers',
    accentColor: '#E58A43',
    heroAnimation: null,
    responseVisual: 'block',
  },
  {
    id: 59,
    code: '59',
    name: 'Lastro de Basalto',
    archetype: 'orun',
    category: 'response',
    subType: 'response',
    baseAtk: null,
    rarity: 'epic',
    isHero: false,
    occupiesSpellZone: false,
    isEquipment: false,
    countsAsPermanent: false,
    hasPermanentSeal: false,
    triggerText:
      'Quando um efeito inimigo for aplicar uma penalidade de ATK a uma Invocação aliada de Orun (ATK base 6+).',
    effectText:
      'Cancele a penalidade no alvo escolhido. Em contrapartida, o oponente ganha 2 PV (máx. 20). (Máx. 1 por evento.)',
    flavorText:
      'A pedra aceita a dívida, desde que sua forma permaneça intacta.',
    roleSummary: 'Resposta: anula penalidade em Orun 6+; inimigo +2 PV',
    visualProfile: 'basalt-ballast',
    materialProfile: 'stone',
    particleProfile: 'runes',
    accentColor: '#81A7A0',
    heroAnimation: null,
    responseVisual: 'cancel',
  },
  {
    id: 60,
    code: '60',
    name: 'Juramento do Monólito',
    archetype: 'orun',
    category: 'response',
    subType: 'response',
    baseAtk: null,
    rarity: 'epic',
    isHero: false,
    occupiesSpellZone: false,
    isEquipment: false,
    countsAsPermanent: false,
    hasPermanentSeal: false,
    triggerText:
      'Quando um efeito inimigo for usar Mover em uma Invocação aliada de Orun (ATK base 6+), havendo aliada adjacente.',
    effectText:
      'Em vez do Mover, Reposicione o alvo com uma aliada adjacente. (Máx. 1 por evento.)',
    flavorText:
      'Unidos pelo juramento antigo, os guardiões não recuam — revezam-se.',
    roleSummary: 'Resposta: converte Mover em Reposicionar',
    visualProfile: 'monolith-oath',
    materialProfile: 'stone',
    particleProfile: 'runes',
    accentColor: '#81A7A0',
    heroAnimation: null,
    responseVisual: 'deflect',
  },
  {
    id: 61,
    code: '61',
    name: 'Instinto de Sobrevivência',
    archetype: 'independent',
    category: 'response',
    subType: 'response',
    baseAtk: null,
    rarity: 'rare',
    isHero: false,
    occupiesSpellZone: false,
    isEquipment: false,
    countsAsPermanent: false,
    hasPermanentSeal: false,
    triggerText:
      'Quando o oponente atacar uma coluna vazia sua enquanto você não controlar Invocações.',
    effectText:
      'Reduza em 3 o dano aos seus PV desse ataque (mín. 0). (Máx. 1 por ataque.)',
    flavorText:
      'Quando não há ninguém à frente, o corpo lembra como sobreviver antes da mente.',
    roleSummary: 'Resposta: -3 dano de ataque a coluna vazia',
    visualProfile: 'survival-instinct',
    materialProfile: 'bone',
    particleProfile: 'dust',
    accentColor: '#D6C9A7',
    heroAnimation: null,
    responseVisual: 'block',
  },
  {
    id: 62,
    code: '62',
    name: 'Esquiva Instintiva',
    archetype: 'independent',
    category: 'response',
    subType: 'response',
    baseAtk: null,
    rarity: 'rare',
    isHero: false,
    occupiesSpellZone: false,
    isEquipment: false,
    countsAsPermanent: false,
    hasPermanentSeal: false,
    triggerText:
      'Quando o oponente atacar uma Invocação aliada e houver outra aliada adjacente.',
    effectText:
      'Reposicione a atacada com uma aliada adjacente; o ataque continua contra a nova ocupante. (Máx. 1 por ataque.)',
    flavorText:
      'Um passo para o lado, um novo rosto diante da lâmina.',
    roleSummary: 'Resposta: Reposiciona defensora com aliada adjacente',
    visualProfile: 'instinctive-dodge',
    materialProfile: 'wind',
    particleProfile: 'dust',
    accentColor: '#AEB6B7',
    heroAnimation: null,
    responseVisual: 'deflect',
  },

  // =========================================================================
  // INDEPENDENTE ADICIONADA — Carta 63
  // =========================================================================
  {
    id: 63,
    code: '63',
    name: 'Quebra-Rocha',
    archetype: 'independent',
    category: 'spell',
    subType: 'instant_spell',
    baseAtk: null,
    rarity: 'epic',
    isHero: false,
    occupiesSpellZone: false,
    isEquipment: false,
    countsAsPermanent: false,
    hasPermanentSeal: false,
    effectText:
      'Destrua 1 Invocação inimiga com ATK atual 6+. Sem alvo legal, não pode ser ativada (não conta como combate).',
    flavorText:
      'Mesmo as muralhas que desafiam os céus escondem uma linha exata onde se partem.',
    roleSummary: 'Destrói Invocação inimiga com ATK atual 6+',
    visualProfile: 'rock-breaker',
    materialProfile: 'stone',
    particleProfile: 'shards',
    accentColor: '#D6B88A',
    heroAnimation: null,
  },
  ...EXPANSION_CARDS,
];

export const CARD_MAP: Record<number, CardDefinition> = Object.fromEntries(
  CARDS.map((c) => [c.id, c])
);

export function findCard(cardId: number): CardDefinition | undefined {
  if (!Number.isInteger(cardId)) return undefined;
  return CARD_MAP[cardId];
}

export function getCard(cardId: number): CardDefinition {
  const card = findCard(cardId);
  if (!card) {
    throw new Error(`Carta desconhecida: ${cardId}`);
  }
  return card;
}

export interface DeckDefinition {
  id: string;
  name: string;
  description: string;
  archetypeFocus: Archetype;
  cards: number[]; // length 30
  isStarter?: boolean;
}

function expandDeck(pairs: Array<[number, number]>): number[] {
  const list: number[] = [];
  for (const [id, count] of pairs) {
    for (let i = 0; i < count; i++) list.push(id);
  }
  return list;
}

export const STARTER_DECKS: DeckDefinition[] = [
  {
    id: 'starter-ferruneos',
    name: 'Forja da Primeira Linha',
    description: 'Equipamentos, preparação por coluna e o Colosso da Bigorna como âncora.',
    archetypeFocus: 'ferruneos',
    isStarter: true,
    cards: expandDeck([
      [1, 1],
      [2, 2],
      [3, 2],
      [4, 2],
      [5, 2],
      [6, 2],
      [7, 2],
      [8, 2],
      [9, 2],
      [10, 2],
      [11, 1],
      [12, 1],
      [55, 1],
      [56, 2],
      [37, 2],
      [38, 2],
      [45, 1],
      [62, 1],
    ]),
  },
  {
    id: 'starter-vigilia',
    name: 'Guarda das Cinzas',
    description: 'Deslocamento, desgaste de PV, controle de permanentes e o Arauto da Cinza.',
    archetypeFocus: 'vigilia',
    isStarter: true,
    cards: expandDeck([
      [14, 1],
      [13, 2],
      [15, 2],
      [16, 2],
      [17, 2],
      [18, 2],
      [19, 2],
      [20, 2],
      [21, 2],
      [22, 2],
      [23, 2],
      [24, 1],
      [57, 1],
      [58, 2],
      [41, 2],
      [44, 1],
      [48, 1],
      [61, 1],
    ]),
  },
  {
    id: 'starter-orun',
    name: 'Bastião de Orun',
    description: 'Unidades pesadas, proteção territorial, Muralha de Pedra e o Titã de Obsidiana.',
    archetypeFocus: 'orun',
    isStarter: true,
    cards: expandDeck([
      [25, 1],
      [26, 2],
      [27, 2],
      [28, 2],
      [29, 2],
      [30, 2],
      [31, 2],
      [32, 2],
      [33, 2],
      [34, 2],
      [35, 2],
      [36, 1],
      [59, 1],
      [60, 1],
      [39, 2],
      [42, 2],
      [53, 1],
      [63, 1],
    ]),
  },
  {
    id: 'starter-errante',
    name: 'Senda Errante',
    description: 'Deck híbrido ágil sem Herói, combinando Ferrúneos, Vigília e feras independentes.',
    archetypeFocus: 'independent',
    isStarter: true,
    cards: expandDeck([
      [3, 2],
      [6, 2],
      [7, 2],
      [10, 1],
      [13, 2],
      [15, 2],
      [17, 2],
      [23, 1],
      [37, 2],
      [38, 2],
      [40, 2],
      [43, 1],
      [46, 2],
      [47, 2],
      [49, 1],
      [50, 1],
      [51, 1],
      [54, 2],
    ]),
  },
  {
    id: 'starter-miriades',
    name: 'Ninhada das Muitas Formas',
    description:
      'Metamorfose individual, duplas de transformação e a Quimera das Muitas Formas. (Expansão — experimental)',
    archetypeFocus: 'miriades',
    isStarter: true,
    cards: expandDeck([
      [71, 1],
      [67, 2],
      [64, 2],
      [68, 2],
      [65, 2],
      [69, 2],
      [66, 2],
      [70, 1],
      [72, 2],
      [73, 2],
      [74, 1],
      [75, 2],
      [76, 1],
      [77, 1],
      [106, 2],
      [107, 2],
      [108, 2],
      [112, 1],
    ]),
  },
  {
    id: 'starter-companhia',
    name: 'Caravana do Elo',
    description:
      'Parceria por adjacência, gatilhos de entrada e saída de campo e o Mestre dos Laços. (Expansão — experimental)',
    archetypeFocus: 'companhia',
    isStarter: true,
    cards: expandDeck([
      [78, 1],
      [79, 2],
      [80, 2],
      [81, 2],
      [82, 2],
      [83, 2],
      [84, 1],
      [85, 2],
      [86, 2],
      [87, 2],
      [88, 2],
      [89, 1],
      [90, 1],
      [91, 1],
      [113, 2],
      [114, 2],
      [115, 2],
      [117, 1],
    ]),
  },
  {
    id: 'starter-seiva',
    name: 'Raízes do Florescimento',
    description:
      'Árvores Permanentes com marcadores de crescimento, fadas que florescem e o Coração da Floresta. (Expansão — experimental)',
    archetypeFocus: 'seiva',
    isStarter: true,
    cards: expandDeck([
      [100, 1],
      [92, 2],
      [93, 2],
      [94, 2],
      [95, 2],
      [96, 2],
      [97, 2],
      [98, 2],
      [99, 1],
      [101, 2],
      [102, 2],
      [103, 1],
      [104, 1],
      [105, 1],
      [120, 2],
      [121, 2],
      [122, 2],
      [125, 1],
    ]),
  },
];

export function isStarterDeckId(deckId: string): boolean {
  return STARTER_DECKS.some((d) => d.id === deckId);
}

/**
 * Builds the owned collection granted by choosing a single starter deck (18 unique cards / 30 copies,
 * strictly respecting 1 Hero / 2 non-Hero collection caps).
 */
export function buildStarterCollection(starterDeckId: string): Record<number, number> {
  const deck = STARTER_DECKS.find((d) => d.id === starterDeckId) ?? STARTER_DECKS[0];
  const collection: Record<number, number> = {};
  for (const id of deck.cards) {
    const card = findCard(id);
    if (!card) continue;
    const maxCap = card.isHero ? 1 : 2;
    collection[id] = Math.min(maxCap, (collection[id] ?? 0) + 1);
  }
  return collection;
}

/** Builds initial player collection from the chosen starter deck (never merges all 4 decks). */
export function buildInitialCollection(
  starterDeckId: string = STARTER_DECKS[0].id
): Record<number, number> {
  return buildStarterCollection(starterDeckId);
}

/** Returns a card's Class strictly when it is a Monster; spells and responses never carry a Class. */
export function getMonsterClass(card: CardDefinition): CardClass | undefined {
  return card.category === 'monster' ? card.cardClass : undefined;
}

/** Returns player-facing category label (Frente 3: Invocação replaces Monstro as category; Monstro remains a class). */
export function getCardTypeLabel(card: CardDefinition): string {
  switch (card.subType) {
    case 'monster':
      return card.isHero ? 'Invocação · Herói' : 'Invocação';
    case 'instant_spell':
      return 'Magia Instantânea';
    case 'permanent_spell':
      return 'Magia Permanente';
    case 'equipment':
      return card.hasPermanentSeal ? 'Equipamento (Selado)' : 'Equipamento';
    case 'response':
      return 'Carta Resposta';
  }
}

/**
 * Returns the canonical Frente 3 card type line:
 * - Units: "Invocação — <Classe>" (with optional " · Herói" when includeHero is true)
 * - Spells / Responses: category subtype label (never carry a class)
 */
export function getCardFullTypeLine(card: CardDefinition, includeHero = true): string {
  const cls = getMonsterClass(card);
  if (card.subType === 'monster' && cls) {
    return includeHero && card.isHero ? `Invocação — ${cls} · Herói` : `Invocação — ${cls}`;
  }
  return getCardTypeLabel(card);
}
