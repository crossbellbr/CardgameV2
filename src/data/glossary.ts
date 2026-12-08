import type { CardDefinition } from './cards';

export type KeywordClassification = 'universal' | 'compartilhada' | 'arquetipo';

export type KeywordId =
  | 'mover'
  | 'reposicionar'
  | 'convocar'
  | 'equipar'
  | 'sacrificar'
  | 'destruir'
  | 'transformar'
  | 'crescimento'
  | 'retornar'
  | 'vasculhar';

export interface GlossaryEntry {
  id: KeywordId;
  term: string;
  displayLabel: string;
  classification: KeywordClassification;
  classificationLabel: string;
  shortDef: string;
  fullDef: string;
  examples: string[];
  interactions: string[];
  exceptions: string[];
  archetypesUsed: string;
  /** Former term replaced during Frente 3, when applicable. */
  replacedTerm?: string;
}

export interface ComplementaryConcept {
  id: string;
  term: string;
  shortDef: string;
  fullDef: string;
  examples?: string[];
}

export const GLOSSARY_KEYWORDS: GlossaryEntry[] = [
  {
    id: 'mover',
    term: 'Mover',
    displayLabel: 'Mover',
    classification: 'universal',
    classificationLabel: 'Universal',
    shortDef:
      'Desloca uma Invocação para uma coluna vazia. Destrói Equipamentos vinculados e remove todos os modificadores de ATK.',
    fullDef:
      'Transfere uma Invocação em campo para uma Zona de Invocação vazia do mesmo lado. O Mover voluntário ocorre na Fase de Ação para uma coluna adjacente vazia e consome a ação bônus do turno. O Mover por efeito segue as condições da carta e não consome ação bônus. Sempre que uma Invocação sofre Mover, todos os Equipamentos vinculados são destruídos e todos os modificadores de ATK (bônus e penalidades) são removidos.',
    examples: [
      'Cão de Fuligem (#15): ao entrar, pode Mover uma Invocação inimiga para coluna adjacente vazia.',
      'Troca de Trilha (#52): Mova uma Invocação aliada para qualquer coluna aliada vazia.',
    ],
    interactions: [
      'Colunas 1 e 4 nunca são adjacentes.',
      'Ativa Pisco das Nuvens (#66) quando for Mover voluntário.',
      'Ativa Terreno Instável (#49) ao entrar na coluna por Mover.',
    ],
    exceptions: [
      'Não confundir com Reposicionar, que troca duas Invocações ocupadas e preserva Equipamentos e modificadores.',
      'Enquanto Colosso da Bigorna (#01) estiver em campo, seu controlador não pode realizar Mover em Invocações aliadas.',
    ],
    archetypesUsed: 'Todos os arquétipos',
  },
  {
    id: 'reposicionar',
    term: 'Reposicionar',
    displayLabel: 'Reposicionar',
    classification: 'universal',
    classificationLabel: 'Universal',
    replacedTerm: 'Trocar de Posição',
    shortDef:
      'Troca de lugar duas Invocações aliadas em campo. Não consome ação bônus e preserva Equipamentos e modificadores de ATK.',
    fullDef:
      'Alterna as colunas de duas Invocações aliadas já presentes no tabuleiro (respeitando adjacência quando o efeito exigir). Não consome a ação bônus do turno, não destrói Equipamentos vinculados, não limpa modificadores de ATK e não conta como Mover.',
    examples: [
      'Vento de Brasa (#23): Reposicione duas Invocações aliadas em campo.',
      'Esquiva Instintiva (#62): Reposicione a defensora atacada com uma aliada adjacente.',
    ],
    interactions: [
      'Continua permitido mesmo sob a restrição do Colosso da Bigorna (#01) ou proteções contra Mover (#04, #28, #80, #96, #103, #123).',
      'Não dispara Terreno Instável (#49) nem anula o bônus de Javali de Carga (#42).',
    ],
    exceptions: [
      'Exige duas Zonas de Invocação aliadas ocupadas — não funciona para entrar em coluna vazia.',
      'Quando usado durante um ataque (#62, #76, #90), o ataque prossegue contra a Invocação que passar a ocupar a coluna atacada.',
    ],
    archetypesUsed: 'Vigília, Orun, Miríades, Companhia e Independentes',
  },
  {
    id: 'convocar',
    term: 'Convocar',
    displayLabel: 'Convocar',
    classification: 'compartilhada',
    classificationLabel: 'Compartilhada',
    replacedTerm: 'Invocação Especial',
    shortDef:
      'Coloca uma Invocação em campo por efeito, sem consumir a Invocação Normal do turno.',
    fullDef:
      'Entrada em campo gerada por efeito de carta em uma Zona de Invocação vazia e desbloqueada. Não consome a Invocação Normal do turno e ativa normalmente gatilhos de "Ao entrar em campo".',
    examples: [
      'Assobio de Reunião (#89): Convoque da mão uma Invocação Companhia de ATK base ≤ 3 na coluna recém-esvaziada.',
      'Estábulo de Pedra (#119): Convoque da mão uma Invocação de ATK base ≤ 3 nesta coluna.',
    ],
    interactions: [
      'Bloqueios de invocação em coluna (como Golias Rúnico #26 na Coluna 4) impedem tanto Invocação Normal quanto Convocar.',
    ],
    exceptions: [
      'Transformar substitui uma unidade já em campo e não conta como Convocar.',
      'Invocação Normal continua sendo o termo oficial para a invocação padrão da Fase de Ação.',
    ],
    archetypesUsed: 'Orun (#25, #35), Companhia (#89) e Independentes (#119)',
  },
  {
    id: 'equipar',
    term: 'Equipar',
    displayLabel: 'Equipar',
    classification: 'compartilhada',
    classificationLabel: 'Compartilhada',
    shortDef:
      'Anexa um Equipamento a uma Invocação aliada válida. Equipamento comum não ocupa a Zona de Magia e é destruído se o portador sofrer Mover.',
    fullDef:
      'Vincula uma carta de Equipamento diretamente a uma Invocação aliada em campo. Todo Equipamento em campo conta como Magia Permanente para efeitos de contagem e destruição. Equipamentos comuns não ocupam a Zona de Magia (salvo quando possuem selo permanente).',
    examples: [
      'Lâmina Rubra (#07): Equipe em uma Invocação aliada (+2 ATK enquanto equipada).',
      'Muralha de Pedra (#34): evita 1 destruição em combate, mantendo a perda normal de PV (sem dano em empate).',
    ],
    interactions: [
      'Equipamentos acompanham a Invocação em Reposicionar e em Transformar.',
      'Podem ser destruídos por efeitos que atingem Magias Permanentes (#10, #24, #27).',
    ],
    exceptions: [
      'Quando a Invocação equipada sofre Mover, é destruída, sacrificada ou retorna à mão, seus Equipamentos vão ao descarte.',
    ],
    archetypesUsed: 'Ferrúneos (#01, #07, #08), Orun (#34) e Independentes (#117)',
  },
  {
    id: 'sacrificar',
    term: 'Sacrificar',
    displayLabel: 'Sacrificar',
    classification: 'universal',
    classificationLabel: 'Universal',
    shortDef:
      'Envia uma Invocação aliada ao descarte como ação ou custo. Não conta como Destruir.',
    fullDef:
      'No sacrifício voluntário, durante a Fase de Ação, você envia ao descarte uma Invocação aliada que já permaneceu em campo por um turno completo do oponente; isso consome a ação bônus do turno e faz você comprar 1 carta. Equipamentos vinculados vão ao descarte.',
    examples: [
      'Aprendiz da Bigorna (#05): ao ser sacrificado voluntariamente, pode causar 1 dano ao oponente.',
      'Corvo Carniceiro (#37): sempre que for sacrificado, compra +1 carta extra.',
    ],
    interactions: [
      'Dispara gatilhos de "Ao sair do campo por destruição ou sacrifício" (#81, #86, #101, #114, #118).',
    ],
    exceptions: [
      'Não dispara efeitos exclusivos de destruição (como #22 Pira de Cinzas ou #39 Urso de Pedra).',
      'Transformar não conta como Sacrificar.',
    ],
    archetypesUsed: 'Todos os arquétipos',
  },
  {
    id: 'destruir',
    term: 'Destruir',
    displayLabel: 'Destruir',
    classification: 'universal',
    classificationLabel: 'Universal',
    shortDef:
      'Envia uma carta do campo ao descarte por combate ou efeito. Não conta como Sacrificar.',
    fullDef:
      'Remove uma carta em campo (Invocação, Magia Permanente ou Equipamento) e a coloca no descarte de seu dono. Quando uma Invocação é destruída, todos os Equipamentos vinculados a ela também vão ao descarte.',
    examples: [
      'Quebra-Rocha (#63): Destrua uma Invocação inimiga com ATK atual 6+.',
      'Desmontar Peça (#10): Destrua uma Magia Permanente inimiga (incluindo Equipamento).',
    ],
    interactions: [
      'Alimenta marcadores de Cinza em Pira de Cinzas (#22), somando destruições simultâneas em empate.',
      'Dispara efeitos de saída do campo por destruição ou sacrifício.',
    ],
    exceptions: [
      'Destruição por efeito (ex.: #63) não conta como destruição em combate.',
      'Sacrificar, Retornar e Transformar não contam como Destruir.',
    ],
    archetypesUsed: 'Todos os arquétipos',
  },
  {
    id: 'transformar',
    term: 'Transformar',
    displayLabel: 'Transformar',
    classification: 'arquetipo',
    classificationLabel: 'Arquétipo',
    shortDef:
      'Substitui uma Invocação por sua forma evoluída na mesma coluna, herdando estado, Equipamentos, bônus, penalidades e marcadores.',
    fullDef:
      'Coloca a forma correspondente (da mão ou do deck) na mesma coluna da forma anterior. Se vier do deck, revele-a e embaralhe o deck. A forma anterior vai ao descarte sem disparar efeitos de destruição, sacrifício ou saída do campo. A nova forma herda aptidão de combate, registro de ataque no turno, Equipamentos vinculados, bônus e penalidades de ATK ativos e marcadores.',
    examples: [
      'Filhote de Brumálio (#64) → Brumálio Tempestuoso (#68).',
      'Botão de Orvalho (#92) → Fada do Orvalho Desabrochado (#98).',
    ],
    interactions: [
      'Não consome Invocação Normal nem ação bônus.',
      'Ativa bônus condicionais de "se entrou por Transformar" (#68, #69, #70, #71, #98, #99) e Poço de Ecos (#111).',
    ],
    exceptions: [
      'Não conta como Convocar nem como Invocação Normal.',
      'Ao transformar em um Herói (#71 Quimera das Muitas Formas), a janela de invocação de Herói (#57) e sua contrapartida de entrada se aplicam.',
    ],
    archetypesUsed: 'Miríades (#64–#71, #75, #77), Círculo da Seiva (#92, #93, #98, #99) e Independentes (#111)',
  },
  {
    id: 'crescimento',
    term: 'Crescimento',
    displayLabel: 'Crescimento',
    classification: 'arquetipo',
    classificationLabel: 'Arquétipo',
    shortDef:
      'Marcadores públicos progressivos em Magias Permanentes específicas (como Árvores da Seiva), até o limite de cada carta.',
    fullDef:
      'Sistema de progressão de campo exclusivo de cartas com a regra de Crescimento. Cada carta define seu próprio limite (ex.: Crescimento (máx. 3)) e desbloqueia efeitos conforme acumula marcadores.',
    examples: [
      'Muda da Árvore-Mãe (#102): Crescimento (máx. 3), ganha 1 marcador no início da sua Fase de Ação.',
      'Vagalume de Raiz (#121): adiciona +1 marcador de Crescimento em uma Permanente compatível.',
    ],
    interactions: [
      'Destrava transformações das fadas (#92, #93), bônus de Ent de Casca Nova (#97) e Guardiã do Pólen (#94).',
    ],
    exceptions: [
      'Nunca pode ser adicionado a cartas sem a regra de Crescimento.',
      'Totalmente distinto dos marcadores de Cinza da Pira de Cinzas (#22).',
    ],
    archetypesUsed: 'Círculo da Seiva (#92–#95, #97, #98, #100–#103, #105) e Independentes (#121)',
  },
  {
    id: 'retornar',
    term: 'Retornar',
    displayLabel: 'Retornar',
    classification: 'compartilhada',
    classificationLabel: 'Compartilhada',
    replacedTerm: 'Retornar à mão',
    shortDef:
      'Devolve uma carta do campo para a mão de seu dono. Equipamentos vinculados a ela vão ao descarte.',
    fullDef:
      'Retira uma carta diretamente do campo e a devolve à mão de seu dono, sem destruí-la nem sacrificá-la. Quando uma Invocação retorna à mão, seus modificadores são apagados e todos os Equipamentos vinculados a ela vão ao descarte.',
    examples: [
      'Salamandra de Braseiro (#85): pode Retornar um Equipamento aliado para ganhar +1 ATK no próximo combate.',
      'Chamado de Volta (#91): em vez de destruída por efeito inimigo, Retorne a Invocação Companhia à mão.',
    ],
    interactions: [
      'Permite reutilizar efeitos de entrada ou reciclar Equipamentos.',
    ],
    exceptions: [
      'Não ativa efeitos de destruição, sacrifício ou saída do campo por destruição/sacrifício.',
      'Diferente de Recuperar, que devolve uma carta do descarte para a mão (#114).',
    ],
    archetypesUsed: 'Companhia do Elo (#85, #91)',
  },
  {
    id: 'vasculhar',
    term: 'Vasculhar',
    displayLabel: 'Vasculhar X',
    classification: 'compartilhada',
    classificationLabel: 'Compartilhada',
    shortDef:
      'Olhe as X cartas do topo do seu deck; você pode revelar 1 que cumpra o filtro e adicioná-la à mão. O restante vai ao fundo em ordem aleatória.',
    fullDef:
      'Ao Vasculhar X, você inspeciona as X primeiras cartas do seu deck. Pode revelar e adicionar à mão até 1 carta que atenda ao critério descrito. Todas as cartas não escolhidas retornam ao fundo do deck em ordem aleatória. Se nenhuma cumprir o critério, todas vão ao fundo em ordem aleatória.',
    examples: [
      'Arauto da Ninhada (#72): Vasculhe 3 para uma Invocação Miríades.',
      'Semeador de Raízes (#95): Vasculhe 4 para uma Magia Permanente da Seiva.',
      'Falcão-Correio (#116): Vasculhe 3 para uma Magia ou Carta Resposta.',
    ],
    interactions: [
      'Não embaralha o deck inteiro — apenas devolve as cartas restantes ao fundo em ordem aleatória.',
    ],
    exceptions: [
      'Não se aplica a cartas que apenas olham ou reorganizam o topo do deck (#41, #81, #106, #111).',
    ],
    archetypesUsed: 'Miríades (#72), Círculo da Seiva (#95) e Independentes (#116)',
  },
];

export const GLOSSARY_BY_ID: Record<KeywordId, GlossaryEntry> = Object.fromEntries(
  GLOSSARY_KEYWORDS.map((entry) => [entry.id, entry])
) as Record<KeywordId, GlossaryEntry>;

export const COMPLEMENTARY_CONCEPTS: ComplementaryConcept[] = [
  {
    id: 'invocacao-classe',
    term: 'Invocação vs. Classe',
    shortDef: 'Invocação é a categoria da carta; Monstro, Guerreiro, Guardião, Mago, Ladino e Arqueiro são classes.',
    fullDef:
      'Toda carta de unidade tem a categoria Invocação (e ocupa uma Zona de Invocação). Sua linha de tipo exibe "Invocação — <Classe>" (ex.: Invocação — Monstro, Invocação — Arqueiro). "Monstro" continua sendo uma classe oficial (ex.: #51 Instinto de Matilha), e "Arqueiro" não possui regra universal de alcance — atua exclusivamente via interações de carta. Magias e Cartas Resposta não possuem classe.',
  },
  {
    id: 'modificador-vs-combate',
    term: 'Bônus, Penalidades e Acúmulo de ATK',
    shortDef:
      'Bônus e penalidades de fontes diferentes se acumulam livremente, com ATK final limitado entre 0 e 10.',
    fullDef:
      'Invocações podem acumular múltiplos bônus e penalidades de ATK ao mesmo tempo: Bônus/Penalidade de Equipamento, Bônus Contínuo (enquanto a fonte existir), Bônus até o fim do turno e Bônus no Próximo Combate (que permanece ativo mesmo entre turnos até a unidade concluir um combate real, atacando ou defendendo). O ATK final — fora e dentro de combate — é sempre limitado entre 0 e 10.',
  },
  {
    id: 'protecao-mover',
    term: 'Proteção contra Mover',
    shortDef: 'Varia entre impedir alvo inimigo, impedir ser movida, travar Mover aliado ou cancelar por Resposta.',
    fullDef:
      'Nem toda proteção contra Mover é idêntica: #04 e #96 impedem ser alvo de Mover inimigo; #28, #80, #103 e #123 impedem ser movida por efeitos inimigos; #01 trava o Mover aliado; #55 e #105 cancelam Mover como Carta Resposta. Reposicionar continua permitido em todos esses casos.',
  },
  {
    id: 'reducao-dano',
    term: 'Redução de Dano em Combate',
    shortDef: 'Reduz a perda total de PV causada por aquele combate (mín. 0).',
    fullDef:
      'Quando uma Invocação perde combate (#08, #45), é destruída em combate (#83, #107) ou um ataque atinge coluna vazia (#61), a redução diminui a perda total de PV naquele combate, incluindo dano adicional, até o mínimo de 0. Reduções compatíveis se acumulam.',
  },
  {
    id: 'saida-campo',
    term: 'Saída do Campo',
    shortDef: 'Gatilho específico para quando uma Invocação deixa o campo por destruição ou sacrifício.',
    fullDef:
      'Cartas como #81, #86, #101, #114 e #118 disparam somente quando a Invocação sai do campo por destruição ou sacrifício. Retornar à mão e Transformar não disparam esses gatilhos.',
  },
  {
    id: 'recuperar',
    term: 'Recuperar',
    shortDef: 'Traz uma carta do descarte de volta para a mão (diferente de Retornar).',
    fullDef:
      'Usado em linguagem natural (ex.: #114 Texugo de Alforje) quando uma carta sai do descarte para a mão. Não confundir com a palavra-chave Retornar, que devolve uma carta do campo para a mão.',
  },
  {
    id: 'cinza',
    term: 'Marcadores de Cinza',
    shortDef: 'Marcadores exclusivos de Pira de Cinzas (#22, máx. 2); não interagem com Crescimento.',
    fullDef:
      'Pira de Cinzas (#22) acumula até 2 marcadores de Cinza sempre que qualquer Invocação é destruída (somando empates). Ao chegar a 2, vai ao descarte e o oponente perde 2 PV. Cartas de Crescimento (#100, #101, #121) nunca alteram marcadores de Cinza.',
  },
  {
    id: 'carta-resposta',
    term: 'Carta Resposta',
    shortDef: 'Ativada da mão imediatamente quando seu gatilho ocorrer (máx. 1 cópia por evento/ataque).',
    fullDef:
      'Possui gatilho explícito e pode ser jogada durante o turno adversário na janela correspondente. Por padrão, apenas 1 cópia do mesmo nome pode ser ativada por ataque, invocação ou evento.',
  },
];

export type KeywordToken =
  | { type: 'text'; value: string }
  | { type: 'keyword'; value: string; entry: GlossaryEntry };

interface MatcherSpec {
  id: KeywordId;
  pattern: string;
}

/**
 * Longest / most specific inflection patterns first.
 * Wrapped with Unicode letter/digit boundaries so "remover" never matches "mover",
 * "retorno" (card name) never matches "retornar", etc.
 */
const MATCHER_SPECS: MatcherSpec[] = [
  {
    id: 'vasculhar',
    pattern: 'vasculh(?:ar|e|a)(?:\\s+\\d+)?',
  },
  {
    id: 'reposicionar',
    pattern: 'reposicion(?:ar|e|a|ad[oa]s?|amento)',
  },
  {
    id: 'transformar',
    pattern: 'transform(?:ar|á|e|a|ad[oa]s?|ação|ações)',
  },
  {
    id: 'crescimento',
    pattern: 'crescimento',
  },
  {
    id: 'sacrificar',
    pattern: 'sacrific(?:ar|á|ad[oa]s?)|sacrifiqu(?:e|em)|sacrifícios?',
  },
  {
    id: 'destruir',
    pattern: 'destru(?:ir|í|a|íd[oa]s?|ição|ições)|destrói',
  },
  {
    id: 'convocar',
    pattern: 'convoc(?:ar|á|a|ad[oa]s?|ação)|convoqu(?:e|em)',
  },
  {
    id: 'retornar',
    pattern: 'retorn(?:ar|á|e|a|ad[oa]s?)',
  },
  {
    id: 'equipar',
    pattern: 'equip(?:ar|á|e|ad[oa]s?)',
  },
  {
    id: 'mover',
    pattern: 'mov(?:er|ê|a|id[oa]s?)',
  },
];

const COMBINED_KEYWORD_REGEX = new RegExp(
  `(?<![\\p{L}\\p{N}_])(${MATCHER_SPECS.map((m) => `(?<kw_${m.id}>${m.pattern})`).join('|')})(?![\\p{L}\\p{N}_])`,
  'giu'
);

/**
 * Splits normative card text into plain text segments and matched official keyword tokens.
 * Pure, deterministic, Unicode-safe (no false positives inside substrings like "remover").
 */
export function tokenizeKeywordText(text: string): KeywordToken[] {
  if (!text) return [];
  const tokens: KeywordToken[] = [];
  let lastIndex = 0;

  COMBINED_KEYWORD_REGEX.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = COMBINED_KEYWORD_REGEX.exec(text)) !== null) {
    const start = match.index;
    const matched = match[0];
    if (start > lastIndex) {
      tokens.push({ type: 'text', value: text.slice(lastIndex, start) });
    }

    let foundId: KeywordId | null = null;
    if (match.groups) {
      for (const spec of MATCHER_SPECS) {
        if (match.groups[`kw_${spec.id}`] !== undefined) {
          foundId = spec.id;
          break;
        }
      }
    }

    if (foundId) {
      tokens.push({ type: 'keyword', value: matched, entry: GLOSSARY_BY_ID[foundId] });
    } else {
      tokens.push({ type: 'text', value: matched });
    }
    lastIndex = start + matched.length;
  }

  if (lastIndex < text.length) {
    tokens.push({ type: 'text', value: text.slice(lastIndex) });
  }

  return tokens;
}

/**
 * Extracts unique official keywords used across a card's normative texts, in order of first appearance.
 * Drives Hearthstone-style adjacent keyword explainer callout boxes.
 */
export function extractCardKeywords(
  card: Pick<CardDefinition, 'triggerText' | 'effectText' | 'downsideText'>
): GlossaryEntry[] {
  const seen = new Set<KeywordId>();
  const ordered: GlossaryEntry[] = [];
  const parts = [card.triggerText, card.effectText, card.downsideText].filter(
    (s): s is string => Boolean(s)
  );

  for (const part of parts) {
    for (const token of tokenizeKeywordText(part)) {
      if (token.type === 'keyword' && !seen.has(token.entry.id)) {
        seen.add(token.entry.id);
        ordered.push(token.entry);
      }
    }
  }
  return ordered;
}

/**
 * Presentation-layer normalizer for combat log / prompt texts coming from engine internals
 * so we preserve engine.ts untouched while displaying Frente 3 nomenclature to players.
 */
export function normalizeLogNomenclature(text: string): string {
  return text
    .replace(/Trocar de Posição/g, 'Reposicionar')
    .replace(/Trocar Posição/g, 'Reposicionar')
    .replace(/Troca de Posição/g, 'Reposicionar')
    .replace(/trocou de posição/gi, 'reposicionou')
    .replace(/Zona de Monstro/g, 'Zona de Invocação')
    .replace(/zona de monstro/g, 'Zona de Invocação')
    .replace(/invocação especial/gi, 'Convocar')
    .replace(/invocar especialmente/gi, 'Convocar')
    .replace(/invocou especialmente/gi, 'convocou');
}
