import { Archetype, ARCHETYPE_META } from './cards';
import { GENERATED_ASSETS, PROLOGUE_GENERATED_ASSETS } from './assets';

/**
 * Cor tipográfica de cada arquétipo no Prólogo sobre fundo escuro.
 * Para o Círculo da Seiva, utiliza verde botânico luminoso derivado do primário (#31533D),
 * mantendo leitura nítida e distinção imediata de Miríades (#D2C4D9) na Cena VII.
 */
export function getPrologueArchetypeColor(archetype: Archetype): string {
  if (archetype === 'seiva') {
    return '#65B381';
  }
  return ARCHETYPE_META[archetype].light;
}

export interface PrologueTriptychPanel {
  id: string;
  archetype: Archetype;
  factionName: string;
  cardId: number;
  cardTitle: string;
  imagePath: string;
  imageAlt: string;
  cropClass: string;
}

export interface PrologueNarrationSegment {
  text: string;
  archetype?: Archetype;
}

export interface PrologueScene {
  id: string;
  index: number;
  title: string;
  subtitle: string;
  narration: string;
  narrationSegments: PrologueNarrationSegment[];
  /** Tempo inicial dedicado à contemplação da arte antes da fala começar a ser escrita. */
  contemplationMs: number;
  layout: 'panoramic' | 'triptych';
  imagePath?: string;
  imageAlt?: string;
  imagePositionClass?: string;
  panels?: PrologueTriptychPanel[];
  accentColor: string;
}

/**
 * Roteiro oficial do Prólogo Narrativo de Estrela Oca — Duelo de Colunas.
 * Narração externa com escrita progressiva em ritmo de fala lenta após breve
 * contemplação da arte; avanço estritamente manual pelo botão "Próximo".
 */
export const PROLOGUE_SCENES: PrologueScene[] = [
  {
    id: 'cena-01',
    index: 1,
    title: 'Antes da Queda',
    subtitle: 'Cena I',
    narration:
      'Houve um tempo em que reinos antigos, florestas fechadas e cordilheiras intactas repousavam sob um único céu silencioso.',
    narrationSegments: [
      {
        text: 'Houve um tempo em que reinos antigos, florestas fechadas e cordilheiras intactas repousavam sob um único céu silencioso.',
      },
    ],
    contemplationMs: 1800,
    layout: 'panoramic',
    imagePath: PROLOGUE_GENERATED_ASSETS.worldBefore,
    imageAlt:
      'Vale antigo cercado por montanhas, florestas densas e monólitos sob céu crepuscular intacto.',
    imagePositionClass: 'object-center',
    accentColor: '#AEB6B7',
  },
  {
    id: 'cena-02',
    index: 2,
    title: 'A Queda',
    subtitle: 'Cena II',
    narration:
      'Então a Estrela Oca rasgou o firmamento — um círculo de luz partida ao redor do vazio absoluto — e estilhaçou-se sobre a terra.',
    narrationSegments: [
      {
        text: 'Então a Estrela Oca rasgou o firmamento — um círculo de luz partida ao redor do vazio absoluto — e estilhaçou-se sobre a terra.',
      },
    ],
    contemplationMs: 1800,
    layout: 'panoramic',
    imagePath: PROLOGUE_GENERATED_ASSETS.hollowStarfall,
    imageAlt:
      'A Estrela Oca com núcleo negro vazio e aro de luz partida derramando estilhaços sobre o mundo.',
    imagePositionClass: 'object-center',
    accentColor: '#F2B45B',
  },
  {
    id: 'cena-03',
    index: 3,
    title: 'O Mundo Marcado',
    subtitle: 'Cena III',
    narration:
      'Seus fragmentos abriram cicatrizes que nunca fecharam. Onde a matéria estelar caiu, a pedra fendeu, as fronteiras da mata mudaram e o mundo antigo deixou de existir.',
    narrationSegments: [
      {
        text: 'Seus fragmentos abriram cicatrizes que nunca fecharam. Onde a matéria estelar caiu, a pedra fendeu, as fronteiras da mata mudaram e o mundo antigo deixou de existir.',
      },
    ],
    contemplationMs: 1800,
    layout: 'panoramic',
    imagePath: PROLOGUE_GENERATED_ASSETS.scarredWorld,
    imageAlt:
      'Terreno devastado por cratera luminosa, fragmentos encravados e ruínas encobertas por cinzas.',
    imagePositionClass: 'object-center',
    accentColor: '#E58A43',
  },
  {
    id: 'cena-04',
    index: 4,
    title: 'Despertos de Orun',
    subtitle: 'Cena IV',
    narration:
      'O tremor alcançou as raízes das montanhas e despertou os Despertos de Orun: titãs de obsidiana e guardiões de basalto que reclamam a terra ferida como domínio próprio.',
    narrationSegments: [
      { text: 'O tremor alcançou as raízes das montanhas e despertou os ' },
      { text: 'Despertos de Orun', archetype: 'orun' },
      {
        text: ': titãs de obsidiana e guardiões de basalto que reclamam a terra ferida como domínio próprio.',
      },
    ],
    contemplationMs: 1800,
    layout: 'panoramic',
    imagePath: PROLOGUE_GENERATED_ASSETS.orunAwakening,
    imageAlt:
      'Titã colossal de obsidiana erguendo-se entre fendas rochosas e ruínas com runas minerais.',
    imagePositionClass: 'object-[50%_24%]',
    accentColor: '#81A7A0',
  },
  {
    id: 'cena-05',
    index: 5,
    title: 'Os Ferrúneos',
    subtitle: 'Cena V',
    narration:
      'Entre galerias subterrâneas e bigornas monumentais, os Ferrúneos recolheram os fragmentos caídos para alimentar a Primeira Forja, moldando armaduras vivas e colossos de bronze.',
    narrationSegments: [
      { text: 'Entre galerias subterrâneas e bigornas monumentais, os ' },
      { text: 'Ferrúneos', archetype: 'ferruneos' },
      {
        text: ' recolheram os fragmentos caídos para alimentar a Primeira Forja, moldando armaduras vivas e colossos de bronze.',
      },
    ],
    contemplationMs: 1800,
    layout: 'panoramic',
    imagePath: PROLOGUE_GENERATED_ASSETS.firstForge,
    imageAlt:
      'Interior da Primeira Forja com cadinhos incandescentes, mestres ferreiros e o Colosso da Bigorna.',
    imagePositionClass: 'object-[50%_38%]',
    accentColor: '#F2B45B',
  },
  {
    id: 'cena-06',
    index: 6,
    title: 'Vigília de Véspera',
    subtitle: 'Cena VI',
    narration:
      'Nas planícies cobertas de cinza, os sobreviventes das ruínas uniram-se sob a Vigília de Véspera — guiados na marcha noturna por figuras como o Arauto da Cinza, mantendo aceso o último abrigo.',
    narrationSegments: [
      { text: 'Nas planícies cobertas de cinza, os sobreviventes das ruínas uniram-se sob a ' },
      { text: 'Vigília de Véspera', archetype: 'vigilia' },
      {
        text: ' — guiados na marcha noturna por figuras como o Arauto da Cinza, mantendo aceso o último abrigo.',
      },
    ],
    contemplationMs: 1800,
    layout: 'panoramic',
    imagePath: PROLOGUE_GENERATED_ASSETS.vigiliaSurvivors,
    imageAlt:
      'Sobreviventes com lanternas atravessando estradas em ruínas guiados adiante pelo Arauto da Cinza.',
    imagePositionClass: 'object-[50%_42%]',
    accentColor: '#E58A43',
  },
  {
    id: 'cena-07',
    index: 7,
    title: 'Os Outros Povos',
    subtitle: 'Cena VII',
    narration:
      'Além das cinzas e da forja, outras forças moldaram seu destino na disputa pelo mundo: Miríades, Companhia do Elo e Círculo da Seiva.',
    narrationSegments: [
      { text: 'Além das cinzas e da forja, outras forças moldaram seu destino na disputa pelo mundo: ' },
      { text: 'Miríades', archetype: 'miriades' },
      { text: ', ' },
      { text: 'Companhia do Elo', archetype: 'companhia' },
      { text: ' e ' },
      { text: 'Círculo da Seiva', archetype: 'seiva' },
      { text: '.' },
    ],
    contemplationMs: 2000,
    layout: 'triptych',
    accentColor: '#D2C4D9',
    panels: [
      {
        id: 'miriades',
        archetype: 'miriades',
        factionName: 'Miríades',
        cardId: 71,
        cardTitle: 'Quimera das Muitas Formas',
        imagePath: GENERATED_ASSETS.heroQuimeraMuitasFormas,
        imageAlt: 'Quimera das Muitas Formas representando as Miríades.',
        cropClass: 'object-[50%_24%]',
      },
      {
        id: 'companhia',
        archetype: 'companhia',
        factionName: 'Companhia do Elo',
        cardId: 78,
        cardTitle: 'Mestre dos Laços',
        imagePath: GENERATED_ASSETS.heroMestreLacos,
        imageAlt: 'Mestre dos Laços representando a Companhia do Elo.',
        cropClass: 'object-[50%_22%]',
      },
      {
        id: 'seiva',
        archetype: 'seiva',
        factionName: 'Círculo da Seiva',
        cardId: 100,
        cardTitle: 'Coração da Floresta',
        imagePath: GENERATED_ASSETS.heroCoracaoFloresta,
        imageAlt: 'Coração da Floresta representando o Círculo da Seiva.',
        cropClass: 'object-[50%_38%]',
      },
    ],
  },
  {
    id: 'cena-08',
    index: 8,
    title: 'O Duelo de Colunas',
    subtitle: 'Cena VIII',
    narration:
      'Sem um poder capaz de reconciliar tantos caminhos, povos e feras colidem em frentes alinhadas — cada coluna disputada por sobrevivência e domínio.',
    narrationSegments: [
      {
        text: 'Sem um poder capaz de reconciliar tantos caminhos, povos e feras colidem em frentes alinhadas — cada coluna disputada por sobrevivência e domínio.',
      },
    ],
    contemplationMs: 1800,
    layout: 'panoramic',
    imagePath: PROLOGUE_GENERATED_ASSETS.factionsWar,
    imageAlt:
      'Confronto crepuscular entre titãs de Orun, colossos Ferrúneos, magos da Vigília e feras em frentes alinhadas.',
    imagePositionClass: 'object-center',
    accentColor: '#D6C9A7',
  },
  {
    id: 'cena-09',
    index: 9,
    title: 'A Escolha',
    subtitle: 'Cena IX',
    narration:
      'Os fragmentos da Estrela Oca ainda aguardam quem saiba empunhá-los. Antes da sua primeira batalha, decida quais forças responderão ao seu comando.',
    narrationSegments: [
      {
        text: 'Os fragmentos da Estrela Oca ainda aguardam quem saiba empunhá-los. Antes da sua primeira batalha, decida quais forças responderão ao seu comando.',
      },
    ],
    contemplationMs: 1800,
    layout: 'panoramic',
    imagePath: PROLOGUE_GENERATED_ASSETS.theChoice,
    imageAlt:
      'Santuário elevado diante do vale marcado com seis estandartes sob o halo da Estrela Oca.',
    imagePositionClass: 'object-center',
    accentColor: '#F2B45B',
  },
];
