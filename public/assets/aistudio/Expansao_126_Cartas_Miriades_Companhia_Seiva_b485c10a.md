# EXPANSÃO — MIRÍADES, COMPANHIA DO ELO E CÍRCULO DA SEIVA

> **Nota de sincronização (2026-12-06):** Expansão **IMPLEMENTADA** no build atual (`src/data/expansionCards.ts`, motor, IA, 8 pacotes, 7 starters, Roguelike e Frentes 1 e 2; `62/62` testes passando). **Artes:** `6/63` pintadas integradas (`#64`, `#71`, `#78`, `#80`, `#100`, `#102`) e `57` pendentes (`pending_illustration`). Balanceamento continua **experimental**. Detalhes em `docs/EXPANSAO_126_INTEGRACAO.md`.

**Projeto:** Estrela Oca — Duelo de Colunas  
**Base normativa:** GDD 1.0.3 + Documento Complementar 1.0.0 + Direção Visual 1.1.0  
**Escopo:** expansão de conteúdo e integração técnica no projeto existente  
**Status:** implementada no repositório — balanceamento experimental (pendente de playtest amplo).

---

## PROMPT DE IMPLEMENTAÇÃO PARA A IA

Leia o repositório inteiro o suficiente para compreender a arquitetura atual antes de editar. Integre esta expansão ao projeto existente sem recriar o jogo, sem substituir sistemas que já funcionam e sem alterar regras antigas fora do que estiver expressamente especificado aqui.

Adicione três novos arquétipos e 63 cartas, elevando o catálogo de 63 para 126 cartas:

- Miríades: cartas 64–77; parcela independente relacionada 106–112.
- Companhia do Elo: cartas 78–91; parcela independente relacionada 113–119.
- Círculo da Seiva: cartas 92–105; parcela independente relacionada 120–126.

Cada arquétipo possui 14 cartas exclusivas: 12 cartas principais (10 monstros + 2 magias) e 2 Cartas Resposta. Cada pacote temático mantém quatro cartas: três cartas da pool principal daquele arquétipo e uma carta da sua parcela independente de sete cartas. A pool independente geral passa de 21 para 42 cartas. As 21 cartas novas independentes continuam disponíveis em qualquer deck.

Mantenha as regras já vigentes: deck com exatamente 30 cartas; no máximo duas cópias de cada carta não heroica; no máximo um Herói no deck inteiro; zero mana; quatro colunas; somente Heróis podem ter ATK base 7 ou superior; monstros precisam permanecer em campo durante um turno completo do adversário antes de poder atacar; uma Invocação Normal por turno, respeitando a compensação existente para o segundo jogador; uma ação bônus voluntária por turno; cartas independentes não formam uma quarta facção.

### Implementação obrigatória

1. Amplie os tipos e metadados de arquétipo para `miriades`, `companhia` e `seiva`, com os nomes de exibição, epítetos, paletas e linguagens visuais definidos neste documento.
2. Adicione as cartas 64–126 em `src/data/cards.ts`, preservando todos os campos exigidos por `CardDefinition`, a regra de que só monstros têm classe e a separação entre `effectText` e `flavorText`.
3. Atualize `ARCHETYPE_POOLS`, `ARCHETYPE_INDEPENDENT_PARCELS`, `PackType`, `PACK_PRICES`, `PACK_SPECS`, a abertura de pacotes, coleção, filtros, emblemas, construtor de decks, gerador de decks, tutorial, resumos e qualquer lista fixa que ainda limite o catálogo a 63 ou a três arquétipos.
4. Preserve a distribuição 3+1 por pacote temático. Não misture parcelas independentes: cada novo pacote usa as sete cartas independentes indicadas para ele; todas as 42 independentes continuam no pacote independente geral.
5. Atualize probabilidades e textos de odds de modo coerente com as pools reais. Cartas independentes não podem ser Heróis. Não invente uma quarta categoria de raridade.
6. Crie testes para IDs únicos 1–126, pools completos e sem duplicatas indevidas, parcelas independentes disjuntas, totais de pacote, validação de deck, limites de Herói e busca de cartas por ID. Atualize testes e fixtures que assumem 63 cartas ou três arquétipos.
7. Não declare que o jogo está balanceado. Esta é uma primeira proposta de conteúdo; registre que precisa de simulação e playtest.
8. Não altere a aparência, os textos ou as mecânicas dos 63 cards existentes, exceto atualizações inevitáveis de tipos, listas e integração. Não remova cartas nem mude seus IDs.
9. Atualize os prompts individuais de arte para as 63 novas cartas e o manifesto de assets. Não marque arte como pintada enquanto o arquivo não existir fisicamente. Nunca invente caminhos de imagem.
10. Respeite a direção de arte de fantasia sombria, a legibilidade das cartas e a regra de que qualquer animação move a carta inteira como um único objeto, nunca partes da ilustração.

### Nova operação: Transformação

Implemente uma operação explícita de transformação/substituição para cartas que a utilizem. A transformação não é um Mover e não consome Invocação Normal nem ação bônus voluntária. A forma resultante entra na mesma zona de monstro e coluna da forma anterior, mantendo controlador e dono. A carta anterior vai ao descarte do seu dono; a nova forma é revelada se vier do deck e o deck é embaralhado após a busca.

A transformação conta como uma entrada especial em campo: efeitos de entrada da nova carta resolvem normalmente e abre-se a janela de resposta aplicável a uma invocação especial. Se a nova forma for um Herói, respostas que tenham como gatilho a entrada/invocação de Herói também podem responder. A transformação não permite controlar mais de um Herói no deck: a regra de construção continua sendo uma cópia de Herói no total.

A carta transformada herda o estado de permanência em campo e a elegibilidade de ataque da criatura original. Se a forma pequena ainda não cumpriu o turno completo do adversário, a forma grande também não pode atacar. Herda também o registro de já ter atacado no turno atual, para não ganhar um segundo ataque. Equipamentos anexados permanecem anexados se continuarem legais para a nova forma; modificadores e estados temporários são preservados, salvo texto explícito em contrário. Transformar não conta como sair e entrar para efeitos de morte, sacrifício ou saída de campo da forma original: é um evento próprio de transformação.

As formas grandes podem ser invocadas normalmente da mão, respeitando a Invocação Normal e a restrição de Herói, para não se tornarem cartas mortas quando compradas. Os textos das formas grandes devem dizer como seu efeito se comporta quando entram por transformação ou por invocação normal.

### Nova regra de marcadores de crescimento

Cartas do Círculo da Seiva e alguns independentes usam marcadores de crescimento. O marcador é colocado na própria Magia Permanente indicada, é público e não é recurso gasto pelo jogador. Uma carta não pode ultrapassar o limite indicado. A remoção ou destruição da permanente remove seus marcadores. Marcadores não são mana e não podem ser transferidos entre cartas, salvo texto explícito.

### Saída de campo e Companhia do Elo

Para efeitos que dizem “quando um companheiro aliado sair de campo”, considerar destruição, sacrifício ou retorno à mão/deck por efeito. Mover entre colunas não é saída de campo. A própria transformação não é saída de campo. Cada evento deve resolver apenas uma vez por carta que tenha esse gatilho.

### Vínculo da Companhia

Não implemente um sistema de posse/domesticação ou uma nova zona. Os efeitos da Companhia usam eventos de entrada/saída e adjacência entre colunas. Uma montaria ou companheiro não é equipamento: é um monstro independente que ocupa uma zona de monstro. Cartas que exijam parceria devem indicar a condição exata de adjacência; não crie um vínculo oculto ou permanente sem regra impressa.

---

# PARTE I — IDENTIDADE NARRATIVA E VISUAL

## 1. Miríades — Os Povos de Muitas Formas

**Nome de exibição:** Miríades  
**Epíteto:** Os Povos de Muitas Formas  
**Conceito:** espécies míticas inteligentes que formaram comunidades próprias sem perder suas culturas, vontades ou diferenças biológicas. Não são animais domesticados nem uma espécie única. Uma espécie pode ser curiosa, territorial, comunicativa, contemplativa ou feroz; indivíduos da mesma espécie também podem escolher lados diferentes na guerra.

**Relação com a Queda:** muitas espécies já existiam antes da Queda da Estrela Oca. O fenômeno alterou habitats, rotas e condições de vida; algumas espécies se adaptaram, outras migraram e outras passaram a manifestar capacidades antes raras. A Queda não é a origem universal das Miríades.

**Relações:** podem negociar com os Ferrúneos, ajudar ou desconfiar da Vigília e compartilhar ou disputar territórios com os Despertos de Orun. Não são automaticamente aliadas do Círculo da Seiva, mesmo quando habitam florestas.

**Identidade mecânica:** metamorfose individual. Algumas formas pequenas transformam-se em manifestações maiores ao cumprir condições próprias: maturação, deslocamento, perda de um aliado ou desenvolvimento do campo. Nem todas as cartas transformam. As formas grandes também podem ser jogadas normalmente da mão.

**Direção visual:** fantasia sombria biológica, anatomias míticas diversas, pelagem, penas, escamas, chifres, membranas e olhos expressivos. As formas pequenas devem ser atraentes e carismáticas sem parecer mascotes infantis genéricos. As formas grandes devem preservar marcas, padrões e silhuetas reconhecíveis das pequenas. Não utilizar uma única espécie de animal como padrão de toda a facção.

**Paleta de arquétipo:** ameixa profunda `#51405F`, luz de madrepérola `#D2C4D9`, sombra violeta-carvão `#292630`. A paleta é uma assinatura de moldura/efeito; a anatomia e as cores naturais variam por espécie.

**Linguagem de formas:** silhuetas orgânicas variadas, padrões naturais, chifres, penas, pelagem, escamas, membranas e marcas que se repetem entre as duas formas da mesma criatura.

## 2. Companhia do Elo — Domadores, Montarias e Companheiros

**Nome de exibição:** Companhia do Elo  
**Epíteto:** Os Guardiões do Vínculo  
**Conceito:** domadores, rastreadores, cavaleiros e criaturas companheiras que estabeleceram parcerias recíprocas. Nem toda criatura é montaria; há animais de apoio, mensageiros, farejadores e protetores. Uma criatura inteligente pode aceitar, recusar ou encerrar uma parceria.

**Relação com a Queda:** as rotas e habitats alterados pela Queda aumentaram a importância de guias, montarias e companheiros capazes de atravessar regiões instáveis. A Companhia cresceu a partir de grupos de viajantes e tratadores que criaram códigos de confiança e cuidado. Não é uma organização que captura todas as criaturas que encontra.

**Relações:** oferece transporte, rastreamento e auxílio a diferentes povos. Pode trabalhar para os Ferrúneos, conduzir sobreviventes da Vigília ou negociar passagem em territórios de Orun. Essas relações são contratos e escolhas individuais, não alianças obrigatórias.

**Identidade mecânica:** eventos de entrada e saída de campo, apoio entre companheiros em colunas adjacentes, recuperação e reposicionamento. A facção recompensa sequenciar criaturas e aproveitar o que acontece quando um companheiro entra, é destruído, sacrificado ou retorna à mão/deck.

**Direção visual:** fantasia sombria de viagem e parceria. Couro gasto, selas, arreios, sinos, mantos, mapas, bolsas, fivelas e criaturas de anatomias variadas. Não desenhar todos os domadores como cavaleiros medievais nem todas as criaturas como cavalos.

**Paleta de arquétipo:** azul-petróleo profundo `#365B59`, âmbar de sela `#C99B59`, sombra de couro `#302B2B`.

**Linguagem de formas:** nós, correias, argolas, caminhos, trilhas e linhas de conexão. A composição pode mostrar domador e criatura juntos, mas cada carta de monstro precisa manter uma silhueta focal legível.

## 3. Círculo da Seiva — Guardiões do Florescimento

**Nome de exibição:** Círculo da Seiva  
**Epíteto:** Os Guardiões do Florescimento  
**Conceito:** uma comunidade de espíritos vegetais, fadas florais, árvores vivas e criaturas da floresta. Não são apenas seres que vivem entre árvores: suas vidas estão ligadas a ciclos de crescimento, brotamento, florescimento, decomposição e renovação.

**Relação com a Queda:** a Queda alterou ciclos naturais em algumas regiões e deixou áreas férteis, estéreis ou instáveis. O Círculo protege habitats e procura restaurar ciclos sem exigir que todo território volte ao estado anterior. Algumas espécies floresceram; outras desapareceram ou migraram. Não atribuir à Estrela Oca consciência ou intenção.

**Relações:** pode cooperar com as Miríades em defesa de habitats, mas não as considera automaticamente parte do Círculo. A Companhia do Elo pode receber orientação ou ser impedida de atravessar áreas protegidas. Ferrúneos podem negociar recursos vegetais ou ameaçar raízes antigas; a Vigília pode buscar refúgio; Orun pode divergir sobre o que significa preservar a natureza.

**Identidade mecânica:** crescimento progressivo de Árvores Permanentes, bônus por estágio e florescimento de criaturas. Árvores maduras beneficiam colunas e áreas próximas. Algumas fadas começam como botões e florescem quando o campo alcança condições específicas. A facção precisa ser boa em preparação e valor progressivo, mas vulnerável quando suas permanentes são removidas.

**Direção visual:** fantasia sombria botânica, madeira viva, raízes, cascas, folhas, flores, pólen, musgo, fungos e fadas com aparência delicada, mas não infantil. As formas florais devem contrastar beleza e perigo: pétalas podem proteger, prender, perfurar ou liberar esporos.

**Paleta de arquétipo:** verde profundo `#31533D`, rosa-pétala `#C78BA7`, luz de pólen `#D9C98F`, sombra de casca `#26372D`.

**Linguagem de formas:** raízes entrelaçadas, anéis de crescimento, nervuras de folhas, pétalas, botões e padrões orgânicos. Árvores devem parecer seres antigos, não postes com rostos.

---

# PARTE II — REGRAS ESPECÍFICAS DAS NOVAS MECÂNICAS

## Transformação das Miríades

As quatro duplas de cartas são:

- 64 Filhote de Brumálio → 68 Brumálio Tempestuoso.
- 65 Filhote de Vidrálida → 69 Vidrálida Prismática.
- 66 Pisco das Nuvens → 70 Grifo das Correntes.
- 67 Cria de Quimera → 71 Quimera das Muitas Formas (Herói).

Cada forma pequena contém sua condição de transformação. A forma grande pode ser invocada normalmente da mão. A forma grande também descreve um benefício adicional quando chega por transformação. Transformação é a mesma operação técnica para todas, mas condições e recompensas são individuais.

## Companhia do Elo

A Companhia não transforma automaticamente seus monstros em equipamento. Domadores, montarias e companheiros ocupam zonas de monstro normalmente. Efeitos de parceria devem usar adjacência ou os eventos descritos; não presumir vínculo invisível. Um companheiro pode sair de campo por destruição, sacrifício ou retorno e ativar efeitos apropriados. Mover não é saída de campo.

## Crescimento do Círculo da Seiva

Árvores Permanentes mantêm até três marcadores de crescimento. O marcador é público e pertence à carta permanente. Os efeitos por estágio são cumulativos apenas quando o texto disser que são cumulativos. Não há custo de mana nem gasto de marcadores para ativar os benefícios.

---

# PARTE III — CATÁLOGO DE CARTAS

## A. MIRÍADES — cartas 64 a 77

### 64. Filhote de Brumálio
- **ID/Código:** 64 / 64
- **Tipo:** Monstro | **Classe:** Monstro | **ATK base:** 2 | **Raridade:** Comum
- **Herói:** Não
- **Efeito:** Depois que esta carta permanecer em campo durante um turno completo do adversário, no início da próxima Fase de Ação de seu controlador, ele pode transformá-la em **Brumálio Tempestuoso** da mão ou do deck. Se a forma vier do deck, revele-a e embaralhe o deck após a transformação.
- **Papel:** forma inicial resiliente; transformação por maturação simples.
- **Flavor text:** “Ele persegue as nuvens que fazem sombra sobre o ninho. Ainda não sabe que um dia poderá alcançá-las.”
- **Arte:** pequeno quadrúpede mítico de pelo espesso, orelhas grandes e pequenas marcas luminosas azul-violeta; aparência curiosa e simpática, em um ninho entre pedras altas. A forma grande correspondente deve repetir as mesmas marcas e o mesmo desenho das orelhas.

### 65. Filhote de Vidrálida
- **ID/Código:** 65 / 65
- **Tipo:** Monstro | **Classe:** Monstro | **ATK base:** 2 | **Raridade:** Comum
- **Herói:** Não
- **Efeito:** Uma vez por partida, quando outro monstro aliado for destruído em combate enquanto esta carta estiver em campo, você pode transformá-la em **Vidrálida Prismática** da mão ou do deck. Se a forma vier do deck, revele-a e embaralhe o deck após a transformação.
- **Papel:** transformação provocada por perda; recompensa sobreviver a um combate desfavorável.
- **Flavor text:** “Quando a primeira voz amiga se cala, as pequenas placas de vidro começam a cantar.”
- **Arte:** pequena criatura semelhante a uma lontra ou lagarto arredondado, com placas translúcidas sobre o dorso e olhos expressivos; poucas facetas coloridas, sem aparência de cristal tecnológico.

### 66. Pisco das Nuvens
- **ID/Código:** 66 / 66
- **Tipo:** Monstro | **Classe:** Monstro | **ATK base:** 3 | **Raridade:** Incomum
- **Herói:** Não
- **Efeito:** Quando esta carta realizar Mover voluntário para uma coluna adjacente vazia do próprio lado, você pode transformá-la em **Grifo das Correntes** da mão ou do deck. Se a forma vier do deck, revele-a e embaralhe o deck após a transformação. A transformação acontece depois da resolução do Mover.
- **Papel:** transformação por mobilidade; incentiva uso consciente da ação bônus.
- **Flavor text:** “Ele nunca pousa no mesmo galho duas vezes. O céu parece guardar um caminho só para ele.”
- **Arte:** pequena ave de plumagem cinza-lilás, penacho curto e patas fortes, empoleirada em um galho inclinado acima de um vale enevoado.

### 67. Cria de Quimera
- **ID/Código:** 67 / 67
- **Tipo:** Monstro | **Classe:** Monstro | **ATK base:** 2 | **Raridade:** Rara
- **Herói:** Não
- **Efeito:** No início da sua Fase de Ação, se você controlar pelo menos dois outros monstros aliados e esta carta tiver permanecido em campo durante um turno completo do adversário, pode transformá-la em **Quimera das Muitas Formas** da mão ou do deck. Se a forma vier do deck, revele-a e embaralhe o deck após a transformação.
- **Papel:** forma inicial que exige cooperação de outras espécies.
- **Flavor text:** “Cada companheiro lhe ensinou um gesto, um som e uma maneira diferente de olhar o mundo.”
- **Arte:** criatura pequena com corpo felino arredondado, pequenas asas ainda fechadas e dois padrões discretos de escamas e penas; deve parecer uma única espécie jovem, não uma colagem de animais.

### 68. Brumálio Tempestuoso
- **ID/Código:** 68 / 68
- **Tipo:** Monstro | **Classe:** Monstro | **ATK base:** 5 | **Raridade:** Rara
- **Herói:** Não
- **Efeito:** Ao entrar em campo, se esta carta tiver sido colocada por transformação, recebe +1 ATK exclusivamente em seu próximo combate neste turno. Se for invocada normalmente, não recebe esse bônus.
- **Papel:** forma plena de força equilibrada; recompensa a transformação sem torná-la obrigatória.
- **Flavor text:** “A criatura que brincava com nuvens agora as conduz como uma matilha.”
- **Arte:** versão adulta e imponente do Filhote de Brumálio, quadrúpede colossal com a mesma pelagem e marcas, juba atravessada por correntes de vento e pequenas descargas elétricas naturais.

### 69. Vidrálida Prismática
- **ID/Código:** 69 / 69
- **Tipo:** Monstro | **Classe:** Monstro | **ATK base:** 5 | **Raridade:** Rara
- **Herói:** Não
- **Efeito:** Ao entrar em campo, se esta carta tiver sido colocada por transformação, remova um modificador negativo de ATK de um monstro aliado em coluna adjacente. Se for invocada normalmente, não aplica essa remoção.
- **Papel:** forma plena defensiva e de suporte.
- **Flavor text:** “A dor não quebrou suas placas. Ensinou cada uma delas a devolver a luz de um ângulo diferente.”
- **Arte:** versão adulta da Filhote de Vidrálida, corpo alongado e musculoso, placas translúcidas maiores e segmentadas, brilho interno sutil e olhos atentos; manter os mesmos padrões da forma pequena.

### 70. Grifo das Correntes
- **ID/Código:** 70 / 70
- **Tipo:** Monstro | **Classe:** Monstro | **ATK base:** 6 | **Raridade:** Épica
- **Herói:** Não
- **Efeito:** Ao entrar em campo, se esta carta tiver sido colocada por transformação, escolha um monstro adversário em coluna adjacente. Até o fim do turno, esse monstro não pode realizar Mover voluntário. Se for invocada normalmente, não aplica essa restrição.
- **Papel:** forma plena de controle de posicionamento, com efeito curto e localizado.
- **Flavor text:** “O pisco que desviava das gotas aprendeu a dobrar o vento ao redor das montanhas.”
- **Arte:** grifo adulto de asas largas, plumagem cinza-lilás e garras fortes, em voo baixo entre correntes de vento; preservar penacho e desenho das penas do Pisco das Nuvens.

### 71. Quimera das Muitas Formas
- **ID/Código:** 71 / 71
- **Tipo:** Monstro | **Classe:** Monstro | **ATK base:** 7 | **Raridade:** Lendária
- **Herói:** Sim — único Herói de Miríades
- **Efeito:** Ao entrar em campo, escolha até dois monstros adversários. Cada escolhido recebe -1 ATK exclusivamente em seu próximo combate ainda neste turno. Se esta carta entrar por transformação de **Cria de Quimera**, seu controlador pode também Trocar de Posição entre dois monstros aliados em colunas adjacentes. A transformação não consome ação bônus.
- **Contrapartida:** quando esta carta entra em campo, o oponente ganha 2 PV, até o máximo de 20.
- **Papel:** Herói de controle e adaptação; forte impacto, mas concede recuperação ao adversário.
- **Flavor text:** “Não escolheu uma única natureza. Aprendeu a carregar todas sem pertencer inteiramente a nenhuma.”
- **Arte:** quimera majestosa, única e coerente, com anatomia felina, asas amplas e placas naturais de escamas; deve repetir claramente as marcas do filhote. Não criar três cabeças tradicionais nem copiar um grifo genérico.

### 72. Arauto da Ninhada
- **ID/Código:** 72 / 72
- **Tipo:** Monstro | **Classe:** Mago | **ATK base:** 3 | **Raridade:** Incomum
- **Herói:** Não
- **Efeito:** Ao ser invocado, olhe as três cartas do topo do seu deck. Você pode revelar uma carta de Monstro Miríades entre elas e adicioná-la à mão. Coloque as demais no fundo do deck em ordem aleatória. Se não houver Monstro Miríades, devolva as três ao fundo em ordem aleatória.
- **Papel:** consistência e comunicação entre espécies.
- **Flavor text:** “Seu chamado atravessa tocas, penhascos e copas. Nem todos respondem, mas todos escutam.”
- **Arte:** criatura pequena e inteligente com plumas longas, focinho fino e adornos naturais de sementes; em uma formação rochosa observando diferentes criaturas ao longe.

### 73. Guardião da Toca Alta
- **ID/Código:** 73 / 73
- **Tipo:** Monstro | **Classe:** Guardião | **ATK base:** 4 | **Raridade:** Incomum
- **Herói:** Não
- **Efeito:** Enquanto você controlar outro monstro Miríades com ATK base 3 ou menos em coluna adjacente, esta carta recebe +1 ATK apenas durante combates em que for defensora.
- **Papel:** proteger formas pequenas e criar espaço para a transformação.
- **Flavor text:** “Não protege a entrada por ser o maior. Protege porque conhece todos os que ainda precisam voltar.”
- **Arte:** criatura robusta de casco natural, juba de musgo e pequenos chifres curvos, posicionada diante de uma toca escavada em um penhasco.

### 74. Refúgio das Muitas Peles
- **ID/Código:** 74 / 74
- **Tipo:** Magia Permanente | **Raridade:** Rara
- **Efeito:** Ocupa a zona de magia. Monstros Miríades na mesma coluna com ATK base 3 ou menos recebem +1 ATK exclusivamente quando defendem. O bônus não se aplica a formas grandes nem se acumula com outra cópia desta carta na mesma coluna.
- **Papel:** proteção posicional das formas pequenas.
- **Flavor text:** “Há esconderijos que não aparecem nos mapas. Só se revelam a quem sabe pedir abrigo.”
- **Arte:** complexo de tocas naturais sob raízes e pedras, várias entradas discretas, pegadas de espécies diferentes e luz suave filtrada.

### 75. Chamado da Forma
- **ID/Código:** 75 / 75
- **Tipo:** Magia Instantânea | **Raridade:** Rara
- **Efeito:** Escolha um monstro Miríades aliado cuja condição de transformação já tenha sido cumprida. Você pode transformá-lo imediatamente na forma correspondente da mão ou do deck. Se a forma vier do deck, revele-a e embaralhe o deck após a transformação. Só pode ser ativada uma vez por turno.
- **Papel:** acelerar uma transformação preparada; não ignora a condição impressa na forma pequena.
- **Flavor text:** “Um som conhecido basta para que aquilo que estava adormecido encontre o caminho de volta.”
- **Arte:** conjunto de rastros luminosos atravessando uma floresta escura e conectando silhuetas de pequenas criaturas a sombras maiores ao fundo.

### 76. Reflexo da Ninhada
- **ID/Código:** 76 / 76
- **Tipo:** Magia Instantânea — Carta Resposta | **Raridade:** Épica
- **Gatilho:** quando o oponente declarar um ataque contra um monstro Miríades aliado com ATK base 3 ou menos.
- **Efeito:** se houver outro monstro aliado em coluna adjacente, Troque de Posição entre o alvo do ataque e esse aliado. O ataque continua contra o monstro que passar a ocupar a coluna atacada. Equipamentos e modificadores são preservados pela Troca de Posição.
- **Limite:** uma cópia deste nome por ataque.
- **Papel:** defesa por cooperação entre espécies.
- **Flavor text:** “O primeiro se esconde. O segundo aparece. Nenhum dos dois enfrenta o perigo sozinho.”
- **Arte:** duas criaturas de espécies diferentes trocando de posição entre rochas e folhagens enquanto uma sombra de predador atravessa o espaço vazio.

### 77. Metamorfose Repentina
- **ID/Código:** 77 / 77
- **Tipo:** Magia Instantânea — Carta Resposta | **Raridade:** Épica
- **Gatilho:** quando o oponente declarar um ataque contra um monstro Miríades aliado que possua uma forma grande correspondente.
- **Efeito:** transforme o monstro atacado imediatamente em sua forma correspondente, usando a mão ou o deck. Esta resposta ignora a condição de transformação impressa na forma pequena. Se a forma vier do deck, revele-a e embaralhe o deck. A forma resultante recebe -1 ATK exclusivamente naquele combate. Se a forma for um Herói, sua contrapartida de entrada também se aplica.
- **Limite:** uma cópia deste nome por ataque.
- **Papel:** transformação de emergência; forte, mas com redução de ATK no combate que a provocou.
- **Flavor text:** “O medo não criou a fera. Apenas deixou de esconder aquilo que ela sempre foi.”
- **Arte:** sequência visual de silhueta pequena se expandindo em uma forma adulta, com fragmentos de pelo, penas e luz orgânica; sem dividir a ilustração em quadros.

---

## B. COMPANHIA DO ELO — cartas 78 a 91

### 78. Mestre dos Laços
- **ID/Código:** 78 / 78
- **Tipo:** Monstro | **Classe:** Guerreiro | **ATK base:** 7 | **Raridade:** Lendária
- **Herói:** Sim — único Herói da Companhia do Elo
- **Efeito:** Uma vez por turno, quando outro monstro Companhia do Elo aliado entrar em campo, escolha um: ele recebe +1 ATK exclusivamente em seu próximo combate neste turno; ou você restaura 1 PV, até o máximo de 20. O efeito ocorre no máximo uma vez por turno, mesmo que vários companheiros entrem.
- **Contrapartida:** no início da Fase Final de seu controlador, se ele não controlar outro monstro aliado além deste Herói, perde 2 PV.
- **Papel:** Herói de apoio; depende de companheiros e recompensa entradas coordenadas.
- **Flavor text:** “Nunca puxou uma rédea para obrigar. Aprendeu a esperar até que o outro escolhesse caminhar ao seu lado.”
- **Arte:** domador experiente em roupa de viagem gasta, postura tranquila, cercado por sinais de parceria com criaturas diferentes; sem pose de rei ou cavaleiro imperial.

### 79. Domadora das Trilhas
- **ID/Código:** 79 / 79
- **Tipo:** Monstro | **Classe:** Guerreiro | **ATK base:** 4 | **Raridade:** Rara
- **Herói:** Não
- **Efeito:** Ao entrar em campo, se você controlar outro monstro Companhia do Elo em coluna adjacente, escolha um desses dois monstros. Ele recebe +1 ATK exclusivamente em seu próximo combate neste turno.
- **Papel:** iniciar cadeias de parceria e posicionamento.
- **Flavor text:** “Conhece cada curva da estrada porque aprendeu a percorrê-la no ritmo de quem a acompanha.”
- **Arte:** exploradora com capa curta, apito de osso e mapas presos ao cinto, caminhando ao lado de uma criatura de carga.

### 80. Corcel de Luar
- **ID/Código:** 80 / 80
- **Tipo:** Monstro | **Classe:** Monstro | **ATK base:** 5 | **Raridade:** Rara
- **Herói:** Não
- **Efeito:** Ao entrar em campo, escolha um monstro Companhia do Elo aliado em coluna adjacente. Até o início da sua próxima Fase de Ação, o monstro escolhido não pode ser movido por efeitos controlados pelo oponente. Se não houver alvo adjacente, nenhum efeito adicional acontece.
- **Papel:** montaria protetora; concede estabilidade ao parceiro próximo.
- **Flavor text:** “Atravessa a noite sem deixar som de casco. Só quem confia sabe quando ele chegou.”
- **Arte:** montaria equina fantástica de pelagem escura, crina com reflexos perolados e arreios leves, sem armadura pesada.

### 81. Coruja Mensageira
- **ID/Código:** 81 / 81
- **Tipo:** Monstro | **Classe:** Monstro | **ATK base:** 2 | **Raridade:** Comum
- **Herói:** Não
- **Efeito:** Quando esta carta sair do campo por destruição ou sacrifício, você pode olhar a carta do topo do seu deck e escolher mantê-la no topo ou colocá-la no fundo.
- **Papel:** apoio barato que deixa informação quando parte.
- **Flavor text:** “Leva notícias sem compreender fronteiras. Por isso, às vezes, é a única que consegue atravessá-las.”
- **Arte:** coruja pequena com plumagem cinza e olhos âmbar, bolsa de mensagem minúscula presa por faixa de couro; expressão alerta.

### 82. Cão de Rastro
- **ID/Código:** 82 / 82
- **Tipo:** Monstro | **Classe:** Monstro | **ATK base:** 3 | **Raridade:** Comum
- **Herói:** Não
- **Efeito:** Ao entrar em campo, se você controlar outro monstro aliado em coluna adjacente, revele a carta do topo do seu deck. Se for Monstro, você pode adicioná-la à mão; caso contrário, devolva-a ao topo.
- **Papel:** consistência condicional e reconhecimento.
- **Flavor text:** “Segue rastros que desapareceram há dias. O segredo é que nunca procura apenas com o nariz.”
- **Arte:** cão fantástico de orelhas longas, focinho fino e marcas de poeira luminosa, farejando uma trilha entre pedras.

### 83. Javali Couraçado
- **ID/Código:** 83 / 83
- **Tipo:** Monstro | **Classe:** Guardião | **ATK base:** 5 | **Raridade:** Incomum
- **Herói:** Não
- **Efeito:** Quando esta carta for destruída em combate, reduza em 1 a perda total de PV que seu controlador sofreria naquele combate, até o mínimo de 0. Em seguida, um monstro Companhia do Elo aliado em coluna adjacente recebe +1 ATK exclusivamente em seu próximo combate neste turno, se houver.
- **Papel:** proteção no momento da perda; converte sacrifício em apoio.
- **Flavor text:** “A primeira investida encontra a couraça. A segunda encontra os companheiros já fora do caminho.”
- **Arte:** javali compacto e robusto com placas naturais sobre ombros e dorso, presas curvas e arreios reforçados, em posição defensiva.

### 84. Grifo de Carga
- **ID/Código:** 84 / 84
- **Tipo:** Monstro | **Classe:** Monstro | **ATK base:** 6 | **Raridade:** Épica
- **Herói:** Não
- **Efeito:** Uma vez por turno, quando outro monstro Companhia do Elo aliado entrar em campo em coluna adjacente, você pode Trocar de Posição entre esta carta e esse monstro. A troca não consome ação bônus e preserva equipamentos e modificadores.
- **Papel:** mobilidade coordenada e reposicionamento sem gasto da ação voluntária.
- **Flavor text:** “Carrega suprimentos, feridos e promessas. Nunca pergunta qual deles pesa mais.”
- **Arte:** grifo de transporte com asas fortes, arreios de expedição e bolsas bem presas; anatomia nobre, mas funcional, não um animal de guerra genérico.

### 85. Salamandra de Braseiro
- **ID/Código:** 85 / 85
- **Tipo:** Monstro | **Classe:** Monstro | **ATK base:** 3 | **Raridade:** Incomum
- **Herói:** Não
- **Efeito:** Ao entrar em campo, se você controlar um Equipamento aliado, pode devolvê-lo à mão do seu dono. Se fizer isso, esta carta recebe +1 ATK exclusivamente em seu próximo combate neste turno.
- **Papel:** manutenção de equipamento e apoio a decks híbridos com Ferrúneos.
- **Flavor text:** “Dorme junto às fivelas aquecidas. Acorda quando alguém precisa consertar o que mantém a viagem de pé.”
- **Arte:** pequena salamandra de escamas avermelhadas, brilho interno suave, sentada sobre uma sela e ferramentas de viagem; sem fogo exagerado.

### 86. Raposa de Sela
- **ID/Código:** 86 / 86
- **Tipo:** Monstro | **Classe:** Monstro | **ATK base:** 2 | **Raridade:** Comum
- **Herói:** Não
- **Efeito:** Quando esta carta sair do campo por destruição ou sacrifício, escolha um monstro Companhia do Elo aliado em coluna adjacente. Ele pode mover-se para a coluna que esta carta ocupava, se ela estiver vazia. Esse Mover por efeito não consome ação bônus.
- **Papel:** apoio barato que reorganiza a formação quando parte.
- **Flavor text:** “Pequena demais para carregar um viajante, esperta o bastante para nunca deixar um companheiro para trás.”
- **Arte:** raposa pequena com cauda larga, pequenas correias decorativas e uma bolsa leve, correndo entre pedras de estrada.

### 87. Urso de Carga
- **ID/Código:** 87 / 87
- **Tipo:** Monstro | **Classe:** Guardião | **ATK base:** 6 | **Raridade:** Rara
- **Herói:** Não
- **Efeito:** Ao entrar em campo, se você controlar outro monstro Companhia do Elo em coluna adjacente, restaure 1 PV e esta carta recebe +1 ATK exclusivamente em seu próximo combate neste turno. Cada parte do efeito só resolve se sua condição for válida.
- **Papel:** corpo de apoio pesado, melhor quando acompanhado.
- **Flavor text:** “Carrega mais do que a carroça poderia. Recusa-se a partir enquanto alguém ainda estiver cansado.”
- **Arte:** urso enorme de pelo espesso, alforjes e armação de carga bem ajustada; expressão serena, força evidente sem aspecto agressivo.

### 88. Pátio dos Companheiros
- **ID/Código:** 88 / 88
- **Tipo:** Magia Permanente | **Raridade:** Rara
- **Efeito:** Ocupa a zona de magia. Uma vez por turno, no início da sua Fase de Ação, se você controlar dois ou mais monstros Companhia do Elo, escolha um deles. Ele recebe +1 ATK exclusivamente em seu próximo combate neste turno.
- **Papel:** recompensa manter uma formação de companheiros.
- **Flavor text:** “Há sempre um lugar junto ao fogo para quem retorna da estrada.”
- **Arte:** pátio de descanso com postes de amarração vazios, selas penduradas, tigelas de água e várias pegadas de criaturas diferentes; sem personagens centralizados.

### 89. Assobio de Reunião
- **ID/Código:** 89 / 89
- **Tipo:** Magia Instantânea | **Raridade:** Rara
- **Efeito:** Se um monstro Companhia do Elo aliado tiver saído do campo por destruição ou sacrifício neste turno e a coluna que ocupava estiver vazia, você pode invocar especialmente da mão um monstro Companhia do Elo com ATK base 3 ou menos nessa coluna. Essa invocação não consome Invocação Normal. Só pode ser ativada uma vez por turno.
- **Papel:** substituição e continuidade após a perda de um companheiro.
- **Flavor text:** “O chamado não ordena que voltem. Apenas lembra que o caminho continua aberto.”
- **Arte:** apito de madeira entalhado sobre um mapa de trilhas, com linhas de som discretas atravessando uma paisagem escura.

### 90. Interposição Leal
- **ID/Código:** 90 / 90
- **Tipo:** Magia Instantânea — Carta Resposta | **Raridade:** Épica
- **Gatilho:** quando o oponente declarar ataque contra um monstro Companhia do Elo aliado.
- **Efeito:** se houver outro monstro Companhia do Elo aliado em coluna adjacente, Troque de Posição entre o alvo do ataque e esse aliado. O ataque continua contra o monstro que passar a ocupar a coluna atacada. Equipamentos e modificadores são preservados.
- **Limite:** uma cópia deste nome por ataque.
- **Papel:** defesa por parceria e posicionamento.
- **Flavor text:** “O companheiro não pergunta quem está em perigo. Apenas se coloca entre ele e o golpe.”
- **Arte:** criatura de carga atravessando o caminho de um golpe para proteger um viajante, composição com ação legível e sem gore.

### 91. Chamado de Volta
- **ID/Código:** 91 / 91
- **Tipo:** Magia Instantânea — Carta Resposta | **Raridade:** Épica
- **Gatilho:** quando um efeito controlado pelo oponente for destruir um monstro Companhia do Elo aliado.
- **Efeito:** em vez de ser destruído, devolva o monstro alvo à mão de seu dono. Equipamentos anexados a ele vão ao descarte normalmente. Outros alvos e efeitos independentes da carta original continuam a resolver.
- **Limite:** uma cópia deste nome por evento.
- **Papel:** retirar um companheiro de perigo, preservando a carta mas perdendo sua presença em campo.
- **Flavor text:** “Às vezes, proteger alguém é aceitar que ele precise partir antes de poder voltar.”
- **Arte:** viajante chamando uma criatura para longe de um perigo iminente; a criatura retorna em direção à mão estendida, sem efeito de teletransporte sci-fi.

---

## C. CÍRCULO DA SEIVA — cartas 92 a 105

### 92. Botão de Orvalho
- **ID/Código:** 92 / 92
- **Tipo:** Monstro | **Classe:** Mago | **ATK base:** 2 | **Raridade:** Comum
- **Herói:** Não
- **Efeito:** Depois que esta carta permanecer em campo durante um turno completo do adversário, no início da próxima Fase de Ação de seu controlador, se ele controlar uma Árvore Permanente com pelo menos um marcador de crescimento, pode transformá-la em **Fada do Orvalho Desabrochado** da mão ou do deck. Se a forma vier do deck, revele-a e embaralhe o deck.
- **Papel:** fada em botão; florescimento condicionado à presença de uma árvore em desenvolvimento.
- **Flavor text:** “Ainda não abriu as pétalas. Mesmo assim, já sabe de onde vem a chuva.”
- **Arte:** pequena fada de corpo delicado que emerge parcialmente de um botão de flor translúcido, com asas ainda dobradas e gotas de orvalho.

### 93. Fada de Broto Lunar
- **ID/Código:** 93 / 93
- **Tipo:** Monstro | **Classe:** Mago | **ATK base:** 2 | **Raridade:** Comum
- **Herói:** Não
- **Efeito:** Quando uma Árvore Permanente aliada alcançar dois marcadores de crescimento, se esta carta estiver em campo, você pode transformá-la em **Dama da Lua em Flor** da mão ou do deck. Se a forma vier do deck, revele-a e embaralhe o deck.
- **Papel:** florescimento por desenvolvimento do ambiente.
- **Flavor text:** “Ela acompanha o crescimento das raízes. Quando a árvore alcança a lua, suas pétalas finalmente se abrem.”
- **Arte:** pequena fada de tons azul-lilás, escondida em uma flor fechada entre raízes; pequenas marcas prateadas lembram fases da lua.

### 94. Guardiã do Pólen
- **ID/Código:** 94 / 94
- **Tipo:** Monstro | **Classe:** Guardião | **ATK base:** 3 | **Raridade:** Incomum
- **Herói:** Não
- **Efeito:** Uma vez por turno, quando uma Árvore Permanente aliada receber um marcador de crescimento, esta carta recebe +1 ATK exclusivamente em seu próximo combate neste turno.
- **Papel:** converte crescimento do ambiente em pressão de combate.
- **Flavor text:** “Recolhe o pólen que cai das árvores antigas e o espalha onde a vida ainda hesita.”
- **Arte:** pequena guardiã alada com manto de pétalas secas, recipiente de pólen e asas translúcidas; postura vigilante, não infantil.

### 95. Semeador de Raízes
- **ID/Código:** 95 / 95
- **Tipo:** Monstro | **Classe:** Monstro | **ATK base:** 3 | **Raridade:** Incomum
- **Herói:** Não
- **Efeito:** Ao entrar em campo, olhe as quatro cartas do topo do seu deck. Você pode revelar uma Magia Permanente do Círculo da Seiva entre elas e adicioná-la à mão. Coloque as demais no fundo do deck em ordem aleatória. Se não encontrar uma, devolva todas ao fundo.
- **Papel:** encontrar árvores e preparar o motor de crescimento.
- **Flavor text:** “Não planta onde a terra é fácil. Planta onde alguém já desistiu de procurar vida.”
- **Arte:** criatura vegetal pequena, de mãos-raiz e bolsa de sementes, trabalhando em solo rachado onde nasce um broto verde.

### 96. Musgo-Vivo
- **ID/Código:** 96 / 96
- **Tipo:** Monstro | **Classe:** Guardião | **ATK base:** 4 | **Raridade:** Rara
- **Herói:** Não
- **Efeito:** Enquanto houver uma Árvore Permanente aliada na mesma coluna ou em coluna adjacente, esta carta não pode ser alvo de efeitos Mover controlados pelo oponente. Trocar de Posição continua permitido.
- **Papel:** guardião de posições próximas às árvores.
- **Flavor text:** “Parece apenas uma pedra coberta de musgo, até que alguém tenta arrancar a raiz que ela protege.”
- **Arte:** criatura baixa e larga, coberta de musgo e pequenas folhas, com rosto discreto entre raízes e pedras; silhueta claramente viva.

### 97. Ent de Casca Nova
- **ID/Código:** 97 / 97
- **Tipo:** Monstro | **Classe:** Guardião | **ATK base:** 5 | **Raridade:** Rara
- **Herói:** Não
- **Efeito:** Enquanto você controlar uma Árvore Permanente com dois ou mais marcadores de crescimento em coluna adjacente, esta carta recebe +1 ATK. Se controlar uma Árvore Permanente com três marcadores de crescimento em coluna adjacente, recebe +2 ATK no total em vez de +1. O bônus é contínuo e não acumula com outra cópia deste efeito.
- **Papel:** unidade pesada que depende de árvores maduras.
- **Flavor text:** “Sua casca ainda é jovem. As raízes, porém, lembram florestas que já não existem.”
- **Arte:** guardião arbóreo de porte médio, casca recente, raízes fortes e brotos nos ombros; aparenta força em crescimento, não um ancião completo.

### 98. Fada do Orvalho Desabrochado
- **ID/Código:** 98 / 98
- **Tipo:** Monstro | **Classe:** Mago | **ATK base:** 4 | **Raridade:** Rara
- **Herói:** Não
- **Efeito:** Ao entrar em campo, se esta carta tiver sido colocada por transformação, restaure 1 PV para cada Árvore Permanente aliada com dois ou mais marcadores de crescimento, até o máximo de 2 PV e sem ultrapassar 20. Se for invocada normalmente, restaure apenas 1 PV se você controlar uma Árvore Permanente.
- **Papel:** forma florescida de suporte e recuperação.
- **Flavor text:** “O botão que guardava uma gota tornou-se a flor que devolve a chuva à terra.”
- **Arte:** forma adulta do Botão de Orvalho, fada com asas de pétalas translúcidas abertas, gotas luminosas e marcas idênticas à forma pequena.

### 99. Dama da Lua em Flor
- **ID/Código:** 99 / 99
- **Tipo:** Monstro | **Classe:** Mago | **ATK base:** 5 | **Raridade:** Épica
- **Herói:** Não
- **Efeito:** Ao entrar em campo, se esta carta tiver sido colocada por transformação, escolha um monstro adversário. Ele recebe -1 ATK exclusivamente em seu próximo combate neste turno. Se for invocada normalmente, o efeito só pode escolher um monstro adversário na mesma coluna.
- **Papel:** forma florescida de controle e enfraquecimento.
- **Flavor text:** “Quando a flor se abre sob a lua, até as criaturas mais ferozes lembram que também podem dormir.”
- **Arte:** forma adulta da Fada de Broto Lunar, com pétalas largas em camadas, asas em forma de folhas lunares e brilho frio; preservar sinais da forma pequena.

### 100. Coração da Floresta
- **ID/Código:** 100 / 100
- **Tipo:** Monstro | **Classe:** Guardião | **ATK base:** 7 | **Raridade:** Lendária
- **Herói:** Sim — único Herói do Círculo da Seiva
- **Efeito:** Ao entrar em campo, coloque um marcador de crescimento em cada Árvore Permanente aliada que ainda não tenha alcançado seu limite. Em seguida, escolha uma coluna; até o fim do turno, monstros aliados do Círculo da Seiva nessa coluna recebem +1 ATK exclusivamente em seus combates.
- **Contrapartida:** quando esta carta entra em campo, o oponente ganha 2 PV, até o máximo de 20.
- **Papel:** Herói que acelera o ecossistema e cria uma janela de força.
- **Flavor text:** “Não é a árvore mais antiga. É a lembrança viva de que a floresta ainda pode começar outra vez.”
- **Arte:** entidade arbórea monumental com tronco semelhante a um coração lenhoso, copa viva e raízes que se espalham pelo solo; flores discretas entre casca antiga, escala majestosa.

### 101. Guardião das Sementes
- **ID/Código:** 101 / 101
- **Tipo:** Monstro | **Classe:** Guardião | **ATK base:** 4 | **Raridade:** Incomum
- **Herói:** Não
- **Efeito:** Quando esta carta sair do campo por destruição ou sacrifício, coloque um marcador de crescimento em uma Árvore Permanente aliada que ainda não tenha alcançado seu limite, se houver.
- **Papel:** converte a própria perda em crescimento para o campo.
- **Flavor text:** “Carrega sementes que talvez nunca veja florescer. Ainda assim, não deixa nenhuma para trás.”
- **Arte:** criatura guardiã de corpo de madeira clara, capa de folhas e bolsa cheia de sementes, em postura protetora.

### 102. Muda da Árvore-Mãe
- **ID/Código:** 102 / 102
- **Tipo:** Magia Permanente — Árvore | **Raridade:** Rara
- **Efeito:** Ocupa a zona de magia. Começa com zero marcadores de crescimento. No início de cada Fase de Ação do seu controlador, coloque um marcador de crescimento nesta carta, até o máximo de três. Com um marcador, monstros aliados na mesma coluna recebem +1 ATK exclusivamente em seus combates. Com dois marcadores, monstros aliados na mesma coluna e nas colunas adjacentes recebem +1 ATK exclusivamente em seus combates. Com três marcadores, além desse bônus, restaure 1 PV no início da Fase de Ação do seu controlador, até o máximo de 20. O bônus de ATK não se acumula com outra cópia desta carta.
- **Papel:** árvore de desenvolvimento gradual e bônus territorial.
- **Flavor text:** “A primeira raiz não procura o céu. Procura um lugar onde possa permanecer.”
- **Arte:** muda robusta brotando de uma semente rachada sobre terra escura, raízes visíveis e um anel de crescimento sutil; composição vertical com espaço para a copa futura.

### 103. Bosque de Raízes Cruzadas
- **ID/Código:** 103 / 103
- **Tipo:** Magia Permanente — Árvore | **Raridade:** Épica
- **Efeito:** Ao ativar esta carta, escolha uma coluna. Ocupa a zona de magia dessa coluna e começa com zero marcadores de crescimento. No início da Fase de Ação de seu controlador, se ele controlar um monstro aliado do Círculo da Seiva na coluna escolhida ou em uma coluna adjacente, coloque um marcador de crescimento nesta carta, até o máximo de três. Com dois marcadores, monstros aliados do Círculo da Seiva na coluna escolhida ou em coluna adjacente não podem ser movidos por efeitos do oponente. Com três marcadores, além dessa proteção, o primeiro monstro aliado do Círculo da Seiva que declarar ataque a cada turno recebe +1 ATK exclusivamente naquele combate. Trocar de Posição continua permitido.
- **Papel:** controle defensivo de área que precisa de presença de criaturas para crescer.
- **Flavor text:** “As raízes não fecham o caminho. Apenas ensinam a floresta a decidir quem pode atravessá-lo.”
- **Arte:** árvore antiga de raízes expostas atravessando duas ruínas de pedra e alcançando várias colunas do solo; raízes como linhas de conexão, sem símbolos artificiais.

### 104. Pétalas de Proteção
- **ID/Código:** 104 / 104
- **Tipo:** Magia Instantânea — Carta Resposta | **Raridade:** Épica
- **Gatilho:** quando o oponente declarar um ataque contra um monstro aliado do Círculo da Seiva em uma coluna que contenha uma Árvore Permanente aliada ou adjacente a uma.
- **Efeito:** o monstro defensor recebe +2 ATK exclusivamente naquele combate. O bônus não se torna modificador persistente.
- **Limite:** uma cópia deste nome por ataque.
- **Papel:** defesa dependente da preparação do terreno.
- **Flavor text:** “As pétalas parecem frágeis até se fecharem ao redor de quem precisa sobreviver.”
- **Arte:** pétalas grandes e resistentes formando uma barreira orgânica ao redor de uma criatura, com nervuras e espinhos discretos.

### 105. Raiz Inabalável
- **ID/Código:** 105 / 105
- **Tipo:** Magia Instantânea — Carta Resposta | **Raridade:** Épica
- **Gatilho:** quando um efeito controlado pelo oponente for realizar Mover sobre um monstro aliado do Círculo da Seiva, desde que você controle uma Árvore Permanente com dois ou mais marcadores de crescimento na mesma coluna ou em coluna adjacente.
- **Efeito:** cancele somente o Mover aplicado ao monstro escolhido. Outros alvos e efeitos independentes da carta original continuam a resolver.
- **Limite:** uma cópia deste nome por evento.
- **Papel:** proteção de posição conquistada pelo crescimento.
- **Flavor text:** “O vento pode dobrar os galhos. Não decide onde as raízes terminam.”
- **Arte:** raiz grossa emergindo do solo e prendendo uma pedra no lugar durante uma tempestade; luz vegetal discreta nas fissuras.

---

# PARTE IV — CARTAS INDEPENDENTES PARA OS PACOTES

As cartas abaixo são independentes: não pertencem formalmente a nenhum dos três arquétipos, não recebem brasão de facção e podem ser usadas em qualquer deck. Seus vínculos com a expansão são narrativos e mecânicos apenas quando o texto impresso indicar.

## D. Parcela independente de Miríades — cartas 106 a 112

### 106. Gralha de Prata
- **ID/Código:** 106 / 106
- **Tipo:** Monstro | **Classe:** Monstro | **ATK base:** 3 | **Raridade:** Comum
- **Herói:** Não
- **Efeito:** Ao entrar em campo, olhe as duas cartas do topo do seu deck. Coloque uma no topo e outra no fundo.
- **Flavor text:** “Rouba objetos brilhantes, mas guarda histórias que ninguém mais lembra.”
- **Arte:** ave inteligente de penas prateadas gastas, bico escuro e pequenos objetos encontrados presos ao ninho.

### 107. Tatu de Cripta
- **ID/Código:** 107 / 107
- **Tipo:** Monstro | **Classe:** Guardião | **ATK base:** 3 | **Raridade:** Incomum
- **Herói:** Não
- **Efeito:** Quando esta carta for destruída em combate, reduza em 1 a perda total de PV que seu controlador sofreria naquele combate, até o mínimo de 0.
- **Flavor text:** “Não conhece mapas. Conhece cada lugar onde a pedra pode ceder sem desabar.”
- **Arte:** pequeno tatu fantástico com placas de pedra, focinho curto e olhos atentos, emergindo de uma galeria subterrânea.

### 108. Cervo de Espelho
- **ID/Código:** 108 / 108
- **Tipo:** Monstro | **Classe:** Monstro | **ATK base:** 4 | **Raridade:** Rara
- **Herói:** Não
- **Efeito:** Uma vez por turno, durante sua Fase de Ação, você pode Trocar de Posição entre esta carta e um monstro aliado em coluna adjacente. A troca preserva equipamentos e modificadores.
- **Flavor text:** “Seu reflexo sempre mostra uma trilha diferente da que os olhos encontram.”
- **Arte:** cervo esguio com galhadas semelhantes a vidro fosco, corpo de tons perolados e reflexos de floresta na pelagem.

### 109. Serpe do Brejo
- **ID/Código:** 109 / 109
- **Tipo:** Monstro | **Classe:** Monstro | **ATK base:** 5 | **Raridade:** Épica
- **Herói:** Não
- **Efeito:** Se, no momento em que declarar um ataque, não houver nenhum monstro adversário na coluna adjacente à coluna desta carta, ela recebe +1 ATK exclusivamente naquele combate.
- **Flavor text:** “A água parece imóvel até que a margem percebe que perdeu uma sombra.”
- **Arte:** serpente anfíbia de escamas escuras, crista de juncos e olhos pálidos, surgindo de um brejo enevoado.

### 110. Ninho Suspenso
- **ID/Código:** 110 / 110
- **Tipo:** Magia Permanente | **Raridade:** Incomum
- **Efeito:** Ocupa a zona de magia. Monstros aliados com ATK base 3 ou menos na mesma coluna recebem +1 ATK exclusivamente quando defendem. O bônus não se acumula com outra cópia desta carta.
- **Flavor text:** “Abaixo dele passam predadores. Dentro dele, até os mais inquietos conseguem dormir.”
- **Arte:** ninho construído entre rochas altas e raízes, com entradas de várias espécies e fibras naturais resistentes.

### 111. Poço de Ecos
- **ID/Código:** 111 / 111
- **Tipo:** Magia Permanente | **Raridade:** Rara
- **Efeito:** Ao ativar esta carta, escolha uma coluna. Uma vez por turno, quando um monstro aliado nessa coluna for transformado, você pode olhar a carta do topo do seu deck e mantê-la no topo ou colocá-la no fundo.
- **Flavor text:** “O poço devolve sons antigos. Às vezes, devolve também aquilo que ainda não aconteceu.”
- **Arte:** poço natural de pedra lisa, água escura refletindo uma silhueta pequena e outra enorme, sem mostrar criatura específica.

### 112. Pó das Escamas
- **ID/Código:** 112 / 112
- **Tipo:** Magia Instantânea | **Raridade:** Rara
- **Efeito:** Escolha um monstro aliado. Remova dele um modificador negativo de ATK. Se nenhum modificador negativo puder ser removido, esta carta não pode ser ativada.
- **Flavor text:** “O que cai da pele não é sempre perda. Às vezes, é só a parte antiga ficando para trás.”
- **Arte:** pequenas escamas iridescentes e pó orgânico sobre uma pedra escura, iluminadas por luz lateral suave.

## E. Parcela independente da Companhia do Elo — cartas 113 a 119

### 113. Cavalo da Bruma
- **ID/Código:** 113 / 113
- **Tipo:** Monstro | **Classe:** Monstro | **ATK base:** 4 | **Raridade:** Comum
- **Herói:** Não
- **Efeito:** Ao entrar em campo, se houver um monstro aliado em coluna adjacente, você pode Trocar de Posição entre esta carta e esse monstro. A troca preserva equipamentos e modificadores.
- **Flavor text:** “Aparece nas estradas quando a viagem já parece longa demais para terminar.”
- **Arte:** cavalo de silhueta elegante, pelagem cinza-azulada e crina enevoada, sem sela ou cavaleiro.

### 114. Texugo de Alforje
- **ID/Código:** 114 / 114
- **Tipo:** Monstro | **Classe:** Monstro | **ATK base:** 3 | **Raridade:** Incomum
- **Herói:** Não
- **Efeito:** Quando esta carta sair do campo por destruição ou sacrifício, você pode devolver uma Magia Instantânea do seu descarte à sua mão. Só pode recuperar uma carta com este nome uma vez por turno.
- **Flavor text:** “Carrega coisas que ninguém pediu e, por algum motivo, sempre são as coisas de que alguém precisa.”
- **Arte:** texugo de porte pequeno com alforjes assimétricos, ferramentas, frascos e pedaços de mapa presos ao pelo.

### 115. Lobo de Senda
- **ID/Código:** 115 / 115
- **Tipo:** Monstro | **Classe:** Monstro | **ATK base:** 4 | **Raridade:** Rara
- **Herói:** Não
- **Efeito:** Enquanto você controlar outro monstro aliado em coluna adjacente, esta carta recebe +1 ATK exclusivamente durante combates em que atacar.
- **Flavor text:** “Não conduz a matilha. Apenas se certifica de que ninguém fique para trás.”
- **Arte:** lobo de pelo cinza e marcas claras nas patas, caminhando em uma trilha estreita entre árvores e pedras.

### 116. Falcão-Correio
- **ID/Código:** 116 / 116
- **Tipo:** Monstro | **Classe:** Monstro | **ATK base:** 3 | **Raridade:** Rara
- **Herói:** Não
- **Efeito:** Ao entrar em campo, olhe as três cartas do topo do seu deck. Você pode revelar uma Magia entre elas e adicioná-la à mão. Coloque as demais no fundo do deck em ordem aleatória.
- **Flavor text:** “Não sabe ler as cartas que transporta. Sabe reconhecer quem espera por elas.”
- **Arte:** falcão de asas longas com pequena bolsa de couro protegida sob uma das asas, em voo entre torres antigas.

### 117. Sela de Couro Lunar
- **ID/Código:** 117 / 117
- **Tipo:** Magia — Equipamento | **Raridade:** Rara
- **Efeito:** Equipamento comum. Anexe a um monstro aliado sem modificador de ATK persistente ativo; ele recebe +1 ATK como modificador persistente. Não ocupa a zona de magia. É destruído se o portador sofrer Mover, conforme a regra geral dos Equipamentos comuns.
- **Flavor text:** “Couro, linha e paciência. O melhor ajuste é aquele que o companheiro quase não percebe.”
- **Arte:** sela artesanal de couro escuro, fivelas de prata antiga e costuras peroladas, apoiada sobre madeira gasta.

### 118. Sino de Retorno
- **ID/Código:** 118 / 118
- **Tipo:** Magia Instantânea | **Raridade:** Incomum
- **Efeito:** Escolha um monstro aliado. Até o fim do turno, se ele sair do campo por destruição ou sacrifício, seu controlador restaura 1 PV. O efeito só pode ser aplicado a uma carta por ativação.
- **Flavor text:** “O som não chama quem partiu. Lembra aos que ficaram que ainda há um caminho de volta.”
- **Arte:** pequeno sino de bronze antigo preso a uma correia, com marcas de uso e uma fita de viagem.

### 119. Estábulo de Pedra
- **ID/Código:** 119 / 119
- **Tipo:** Magia Permanente | **Raridade:** Épica
- **Efeito:** Ocupa a zona de magia. Uma vez por turno, no início da Fase de Ação do seu controlador, se houver um monstro aliado em coluna adjacente e a zona de monstro desta coluna estiver vazia, você pode invocar especialmente da mão um monstro com ATK base 3 ou menos nesta coluna. Essa invocação não consome Invocação Normal.
- **Flavor text:** “Foi construído para animais que nunca aceitaram paredes. Por isso, deixaram a saída sempre aberta.”
- **Arte:** abrigo de pedra integrado a uma encosta, abertura ampla, marcas de casco e estruturas de apoio; sem animais enjaulados.

## F. Parcela independente do Círculo da Seiva — cartas 120 a 126

### 120. Gamo de Musgo
- **ID/Código:** 120 / 120
- **Tipo:** Monstro | **Classe:** Monstro | **ATK base:** 4 | **Raridade:** Comum
- **Herói:** Não
- **Efeito:** Enquanto houver uma Magia Permanente aliada na mesma coluna ou em coluna adjacente, esta carta recebe +1 ATK exclusivamente durante combates em que defender.
- **Flavor text:** “Quando permanece imóvel, a floresta cresce sobre seus chifres.”
- **Arte:** pequeno gamo de galhadas cobertas por musgo, folhas e líquens, em clareira escura.

### 121. Vagalume de Raiz
- **ID/Código:** 121 / 121
- **Tipo:** Monstro | **Classe:** Monstro | **ATK base:** 2 | **Raridade:** Comum
- **Herói:** Não
- **Efeito:** Ao entrar em campo, se você controlar uma Magia Permanente com marcadores de crescimento, coloque um marcador adicional nela, até o limite indicado por sua própria regra. Esta carta não pode aumentar marcadores de cartas que não possuam a regra de crescimento.
- **Flavor text:** “Sua luz não mostra o caminho. Mostra onde a terra ainda está respirando.”
- **Arte:** inseto luminoso com corpo de madeira fina e pequenas raízes nas patas, pairando perto de raízes expostas.

### 122. Lírio Guardião
- **ID/Código:** 122 / 122
- **Tipo:** Monstro | **Classe:** Guardião | **ATK base:** 3 | **Raridade:** Incomum
- **Herói:** Não
- **Efeito:** Quando esta carta for destruída em combate, escolha um monstro aliado na mesma coluna ou em coluna adjacente. Ele recebe +1 ATK exclusivamente em seu próximo combate neste turno.
- **Flavor text:** “A flor fecha as pétalas quando o perigo chega. O espinho fica do lado de fora.”
- **Arte:** criatura vegetal em forma de lírio robusto, pétalas externas rígidas e espinhos discretos, sem aparência de flor antropomórfica infantil.

### 123. Aranha de Orvalho
- **ID/Código:** 123 / 123
- **Tipo:** Monstro | **Classe:** Monstro | **ATK base:** 3 | **Raridade:** Rara
- **Herói:** Não
- **Efeito:** Ao entrar em campo, escolha um monstro aliado em coluna adjacente. Até o início da sua próxima Fase de Ação, o alvo não pode ser movido por efeitos controlados pelo oponente. Se não houver alvo adjacente, nenhum efeito adicional acontece.
- **Flavor text:** “Tecelã de fios quase invisíveis, prende folhas, gotas e promessas no mesmo desenho.”
- **Arte:** aranha fantástica delicada com pernas longas, gotas de orvalho presas em fios entre plantas e olhos discretos.

### 124. Clareira de Esporos
- **ID/Código:** 124 / 124
- **Tipo:** Magia Permanente | **Raridade:** Incomum
- **Efeito:** Ao ativar esta carta, escolha uma coluna. Monstros aliados nessa coluna recebem +1 ATK exclusivamente durante combates em que defenderem, desde que você controle outro monstro aliado em coluna adjacente. O bônus deixa de valer imediatamente quando a condição não for atendida.
- **Flavor text:** “A clareira parece vazia. Os esporos sabem exatamente quem está passando.”
- **Arte:** clareira úmida com cogumelos, esporos suspensos na luz e círculos de vegetação baixa; sem criaturas específicas.

### 125. Fonte de Seiva
- **ID/Código:** 125 / 125
- **Tipo:** Magia Permanente | **Raridade:** Rara
- **Efeito:** Ocupa a zona de magia. Uma vez por turno, no início da Fase de Ação de seu controlador, se ele controlar pelo menos dois monstros aliados, restaure 1 PV, até o máximo de 20.
- **Flavor text:** “A água que nasce sob a raiz não pergunta quem tem sede.”
- **Arte:** nascente natural entre raízes antigas, água dourada muito discreta e musgo ao redor, atmosfera calma e sombria.

### 126. Pólen Revigorante
- **ID/Código:** 126 / 126
- **Tipo:** Magia Instantânea | **Raridade:** Rara
- **Efeito:** Escolha um monstro aliado sem modificador persistente de ATK ativo. Ele recebe +1 ATK como modificador persistente único. Se não houver alvo válido, esta carta não pode ser ativada.
- **Flavor text:** “Não cura todas as feridas. Apenas devolve força suficiente para continuar.”
- **Arte:** nuvem pequena de pólen dourado sobre uma folha escura, partículas orgânicas iluminadas por luz lateral.

---

# PARTE V — POOLS, PACOTES E METADADOS

## Pools principais

```ts
miriades:   [64, 65, 66, 67, 68, 69, 70, 71, 72, 73, 74, 75, 76, 77]
companhia:  [78, 79, 80, 81, 82, 83, 84, 85, 86, 87, 88, 89, 90, 91]
seiva:      [92, 93, 94, 95, 96, 97, 98, 99, 100, 101, 102, 103, 104, 105]
```

## Parcelas independentes por pacote

```ts
miriades:   [106, 107, 108, 109, 110, 111, 112]
companhia:  [113, 114, 115, 116, 117, 118, 119]
seiva:      [120, 121, 122, 123, 124, 125, 126]
```

## Pool independente geral

A pool independente geral é a união das 21 cartas antigas independentes com as 21 novas independentes. Não mover as cartas existentes de parcela sem atualizar explicitamente o documento e os testes.

## Pacotes novos

Cada novo pacote custa inicialmente **700 pontos** e contém quatro cartas:

- 3 cartas da pool principal do arquétipo (14 cartas).
- 1 carta da parcela independente correspondente (7 cartas).

Usar a mesma estrutura de raridades do pacote de arquétipo existente, respeitando as raridades que realmente existem em cada pool. A parcela independente usa os pesos de cartas independentes e não pode sortear Herói. Exibir as probabilidades verdadeiras antes da compra; não copiar textos de odds de Orun sem recalcular.

---

# PARTE VI — DIREÇÃO DE ARTE E CAMPOS TÉCNICOS

## Campos de arquétipo sugeridos

No código, o tipo `Archetype` precisa aceitar os slugs `miriades`, `companhia` e `seiva`, além dos valores já existentes. O tipo `CardDefinition` deve receber `transformTargetCardId?: number` para as formas pequenas e `growthCounterMax?: number` para permanentes com crescimento. A interface da carta deve sinalizar visualmente uma transformação ou uma permanente em crescimento, sem ocultar nome, arte, ATK, efeito ou flavor text.

| Slug | Label | Epíteto | Primária | Luz | Sombra |
|---|---|---|---|---|---|
| `miriades` | Miríades | Os Povos de Muitas Formas | `#51405F` | `#D2C4D9` | `#292630` |
| `companhia` | Companhia do Elo | Os Guardiões do Vínculo | `#365B59` | `#C99B59` | `#302B2B` |
| `seiva` | Círculo da Seiva | Os Guardiões do Florescimento | `#31533D` | `#C78BA7` | `#26372D` |

## Perfis de materiais e partículas

Se os tipos atuais não forem suficientes, ampliar com parcimônia:

- `MaterialProfile`: acrescentar `fur`, `feather`, `scale`, `wood`, `bloom`, `leather`, `moss`.
- `ParticleProfile`: acrescentar `pollen`, `leaves`, `spores`, `down`, `mist`, `trail-dust`.

Não usar esses perfis para criar animação interna da criatura. Eles são parâmetros para efeitos ao redor do cartão inteiro, partículas e acabamento de superfície.

## Animações exclusivas de Herói

Criar IDs e apresentações distintas:

- `quimera-das-muitas-formas`: silhuetas orgânicas sobrepostas convergindo em uma única criatura; sem troca de sprites.
- `mestre-dos-lacos`: linhas de trilha e argolas de couro formando um vínculo que se fecha; não animar cavaleiro ou animal separadamente.
- `coracao-da-floresta`: raízes vetoriais se expandem a partir do cartão e flores se abrem ao redor; a carta inteira permanece como objeto único.

---

# PARTE VII — REGRAS DE QUALIDADE E VALIDAÇÃO

Antes de concluir a implementação:

1. Confirmar catálogo com exatamente 126 IDs únicos.
2. Confirmar três pools novos com 14 cartas cada, sendo 12 principais e duas respostas.
3. Confirmar três parcelas novas com sete independentes cada e sem sobreposição entre parcelas.
4. Confirmar 42 cartas independentes no catálogo total: 21 antigas + 21 novas.
5. Confirmar três novos Heróis, um por arquétipo, e validar que deck algum aceite mais de um Herói total.
6. Confirmar que os 63 cards anteriores mantêm seus IDs, textos e efeitos.
7. Confirmar que os cards 64–126 têm nomes, flavor texts, `roleSummary`, categoria, tipo, raridade, `isHero`, metadados visuais e efeito completo.
8. Confirmar que magias e Cartas Resposta não recebem classe.
9. Confirmar que as formas grandes podem ser invocadas normalmente da mão e também por transformação conforme as regras.
10. Testar transformações vindas da mão e do deck; revelação e embaralhamento; mesma coluna; preservação de equipamentos e modificadores; herança do tempo de campo e do registro de ataque; janela de resposta; contrapartida quando o Herói entra.
11. Testar efeitos de saída da Companhia: destruição, sacrifício e retorno; garantir que Mover e transformação não sejam tratados como saída.
12. Testar marcadores de crescimento: limites, remoção quando a permanente sai, atualização de bônus nos estágios 1, 2 e 3, e interação com permanentes destruídas.
13. Testar os filtros de coleção, construtor de deck, geração de decks, pacotes, duplicatas, conversão de pontos, odds, emblemas e visualizações.
14. Atualizar documentação normativa e manual da IA para seis arquétipos jogáveis; não deixar frases fixas dizendo que existem somente três arquétipos.
15. Executar a suíte de testes e registrar falhas que não possam ser corrigidas sem uma decisão de design.

**Não declarar equilíbrio competitivo.** As cartas são propostas iniciais para teste. Avaliar primeiro arquétipos puros e híbridos de dois arquétipos; decks que misturam os seis arquétipos podem ser menos consistentes e isso não é automaticamente um defeito.

---

# RESUMO PARA A IA

Implemente no projeto Estrela Oca a expansão completa definida neste documento. Não invente cartas adicionais, não altere os 63 cards existentes e não transforme as três novas facções em variações cosméticas umas das outras. Miríades é metamorfose individual; Companhia do Elo é parceria e eventos de entrada/saída; Círculo da Seiva é crescimento de permanentes e florescimento. Cada facção tem 14 cartas exclusivas e sete independentes reservadas ao seu pacote temático. O resultado precisa ser funcional no motor, testado e coerente com os documentos normativos do repositório.
