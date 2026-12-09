# Decisões de Direção de Arte e Design Audiovisual

**Última sincronização:** 2026-12-08 (Build 150 cartas · 6 arquétipos · Save Schema `v4` · Acabamentos UR · Loja 3D · Web Audio · Laboratório de Balanceamento v1.1.0)

---

## 1. Identidade Visual, Paletas e Tipografia

- **Título adotado:** *Estrela Oca — Duelo de Colunas* (derivado diretamente da premissa *A Queda da Estrela Oca*, GDD 1.0.3 §1.2).
- **Tipografia e Hierarquia:**
  - `Cinzel`: títulos monumentais, emblemas, brasões e nomes das cartas.
  - `Plus Jakarta Sans`: textos de regras, habilidades, modais, números tabulares (`tabular-nums`) para ATK, PV, contadores de crescimento/cinzas e saldos econômicos.
  - Serifada itálica clássica: textos de ambientação (*flavor texts*).
  - Palavras-chave oficiais com destaque em negrito e sublinhado pontilhado dourado, acionando tooltips flutuantes de definição (estilo *Hearthstone*).
- **Paletas Normativas (6 Arquétipos + Independentes):**
  - **Ferrúneos:** `#A85E32`, `#F2B45B`, `#303A40` (bronze, fogo da forja e ferro fundido).
  - **Vigília de Véspera:** `#9E3D2E`, `#E58A43`, `#494047` (carmesim, cinzas ardentes e carvão).
  - **Despertos de Orun:** `#202A31`, `#81A7A0`, `#50565A` (obsidiana, jade mineral e basalto).
  - **Miríades:** `#51405F`, `#D2C4D9`, `#292630` (ametista profunda, névoa lilás e ébano).
  - **Companhia do Elo:** `#365B59`, `#C99B59`, `#302B2B` (azeviche vegetal, couro cru e linho escuro).
  - **Círculo da Seiva:** `#31533D`, `#C78BA7`, `#26372D` com pólen dourado `#D9C98F` (musgo antigo, orquídea silvestre e terra úmida).
  - **Independentes:** `#AEB6B7`, `#D6C9A7`, `#3D4148` (pedra neutra e ferro forjado sem insígnia).
- **Proibição Absoluta de Emojis e Ícones Genéricos:**
  - Zero emojis ou ícones decorativos de terceiros.
  - Todos os brasões, insígnias de classe, selos de raridade, indicadores de coluna e a seta curva de retorno das Cartas Resposta são desenhados em SVG inline padronizado (`src/components/GameIcons.tsx`).
- **Proporção Canônica Unificada:**
  - `5 : 7.1` (`aspect-[5/7.1]`) rigorosamente aplicada em todas as superfícies de carta: tabuleiro, mão, miniaturas de equipamentos em escadinha, cartas em voo e modais de inspeção.
- **Placas de Texto Diferenciadas por Categoria (`GameCard.tsx`):**
  - **Invocações:** `#12151A` (carvão escuro profundo).
  - **Magias:** `#17232D` (ardósia azulada fria).
  - **Cartas Resposta:** `#2A191B` (vinho escuro envelhecido).
  - Moldura exterior padronizada em `#14171C` com cantoneiras metálicas estilo Rara.

---

## 2. Sistema de Acabamentos Ultra-Raros (UR) e Shaders

- **Conceito e Filosofia:**
  - Os Acabamentos Ultra-Raros representam tratamentos cosméticos de prestígio supremo, celebrando a arte sombria das cartas sem criar assimetria competitiva nem pay-to-win.
- **Os Três Tratamentos Oficiais:**
  1. **Prisma Estelar (`prisma_estelar`):**
     - Difração prismática fina em linhas diagonais e verticais que cruzam moldura e ilustração.
     - Reflexos metálicos em ouro e platina (`accentColor: #E8C988`) com gradientes cromáticos dinâmicos.
  2. **Gravura Astral (`gravura_astral`):**
     - Microgravuras em relevo cinzelado, inspiradas em cartas de metal antigo e constelações arcanas.
     - Borda decorada em bronze envelhecido com reflexos lentos e profundidade óptica (`accentColor: #9AC9C0`).
  3. **Véu Cromático (`veu_cromatico`):**
     - Interferência iridescente de película líquida, com ondulações orgânicas contínuas em tons de ametista, ciano e âmbar (`accentColor: #D4A8C4`).
- **Implementação Técnica dos Efeitos:**
  - Shaders compostos puramente em SVG inline com filtros `<feTurbulence>`, `<feColorMatrix>`, máscaras de recorte e animações CSS discretas.
  - Totalmente desacoplados do motor de jogo: não afetam o cálculo de dano, custos ou regras de validação.
  - Respeitam rigorosamente o modo `reducedMotion` (mantêm a textura estática rica sem ondulações dinâmicas).

---

## 3. Packaging Físico e Experiência de Abertura de Pacotes

- **Display Box 3D Tridimensional (`BoosterDisplayBox3D.tsx`):**
  - Caixa expositora de pacotes estilizada em metal forjado com arte de cada arquétipo.
  - Perspectiva 3D com 5 envelopes dispostos em fileira, permitindo ao jogador clicar no envelope específico que deseja extrair.
- **Envelope Físico com Rasgo Tátil (`PhysicalBoosterPouch.tsx`):**
  - Textura de envelope metalizado com efeito de luz fita, lacre picotado superior e brasão em relevo.
  - Mecânica de rasgo interativa: o jogador arrasta a lingueta superior, com deformação elástica progressiva e feedback auditivo de estalo metálico antes da abertura.
- **Revelação e Distribuição em Leque:**
  - Ao rasgar o envelope, 4 cartas voam para o centro da mesa em formação de leque.
  - Cada carta exibe o verso monumental da Estrela Oca e uma suave borda luminosa indicativa da raridade contida (Comum, Incomum, Rara, Épica, Lendária).
  - O jogador pode revelar carta por carta ou utilizar o botão de revelação instantânea. Cartas com acabamentos UR contam com efeito pirotécnico dourado e comemoração sonora dedicada.

---

## 4. Design Sonoro Procedimental (Web Audio)

- **Princípio Arquitetural:**
  - Áudio 100% autônomo gerado em código via Web Audio API do navegador.
  - Zero dependência de downloads de arquivos de áudio externos (`.mp3` ou `.wav`), garantindo tempo de resposta instantâneo e ausência de problemas de latência ou CORS.
- **Ruídos Sintetizados via PRNG Mulberry32:**
  - Geração determinística de buffers de ruído branco, ruído rosa e crepitação de papel-alumínio (*foil crinkle*).
- **Catálogo de 28 SoundCues:**
  - *Interface:* cliques de metal cinzelado, seleção de caixa e manuseio de envelopes.
  - *Abertura de Pacotes:* estalo de tensão do lacre, som de rasgo metalizado, deslize e virada de cartas, jingle de nova carta desbloqueada e fanfarra solene para cartas UR.
  - *Duelo e Combate:* percussão sombria para invocações, fanfarra orquestral sintética para Heróis, estalos de magia, ressonância profunda de impacto e sequências de vitória e derrota.
- **Controle Acústico:**
  - Cooldown por cue para evitar estalos (*audio clipping*) e nós desconectados adequadamente após a emissão do som.
  - Suporte a controle de volume deslizante contínuo e silenciamento completo.

---

## 5. Tela Inicial em Dois Setores e Transições Coordenadas

- **Setor Esquerdo (30% da largura útil):**
  - Identidade do jogo com o Brasão da Estrela Oca esculpido em metal escuro.
  - Breve síntese da premissa tática (4 colunas, zero mana, decisões imediatas).
  - Seletores estilizados de deck pessoal e oponente de IA (com modo aleatório ou deck específico).
- **Setor Direito (70% da largura útil):**
  - Leque monumental de quatro cartas interativas em proporção 5:7, cada uma ostentando a ilustração oficial de um dos Heróis:
    1. *Duelo Rápido* — `#01 Colosso da Bigorna`
    2. *Jornada Roguelike* — `#71 Quimera das Muitas Formas`
    3. *Coleção e Decks* — `#78 Mestre dos Laços`
    4. *Pacotes de Expansão* — `#100 Coração da Floresta` (com medalhão numérico de pacotes prontos quando Pontos >= 350).
- **Rodapé Utilitário e Laboratório de Balanceamento:**
  - Barra inferior em bronze oxidado com atalhos para Tutorial, Histórico, Configurações e acesso direto ao **Laboratório de Balanceamento**.
- **Sistema de Transições de Tela (`ScreenTransitionOverlay.tsx`):**
  - Transições cinematográficas entre telas coordenadas por um véu escuro opaco, evitando qualquer lampejo visual durante a montagem das rotas.

---

## 6. Prólogo Narrativo e Cenas Panorâmicas (`v5`)

- **Direção Visual da Abertura (`PrologueIntro.tsx` / `src/data/prologue.ts`):**
  - Moldura cinematográfica em `100dvh` sem rolagem, mantendo estritamente a paleta de fantasia sombria (obsidiana `#08090C`, bronze oxidado `#C89B54`, ouro discreto `#F2B45B` e pergaminho `#F3EDE0`).
  - Cada cena separa uma breve **contemplação visual** (`1,8–2,0 s`) da **narração progressiva em cadência de fala lenta** (`46 ms/caractere` com pausas em pontuação), avançando exclusivamente pelo clique em **Próximo** (sem troca automática de cena e sem movimento contínuo de câmera ou partículas).
- **Orçamento e Fidelidade de Ativos (`PROLOGUE_ART_MANIFEST`):**
  - **8 ilustrações panorâmicas 16:9 inéditas** (`prologue_world_before` até `prologue_the_choice`, incluindo pinturas próprias para o confronto das facções na Cena VIII e o santuário dos estandartes na Cena IX), isoladas de `BUILTIN_CARD_ART` para preservar intacto o manifesto de 150 cartas.
  - Referências visuais diretas de cartas oficiais nas cenas históricas: `#22 Pira de Cinzas`, `#25 Titã de Obsidiana`, `#01 Colosso da Bigorna`, `#02 Mestre da Forja` e `#14 Arauto da Cinza`.
- **Tríptico Integrado da Cena VII (Sem Moldura nem Texto na Imagem):**
  - Para apresentar *Miríades* (`#71`), *Companhia do Elo* (`#78`) e *Círculo da Seiva* (`#100`), a Cena VII compõe as três ilustrações lado a lado sem moldura de carta nem textos sobrepostos às artes, aplicando máscaras de transparência horizontal (`maskImage`) para fundi-las continuamente enquanto seus nomes aparecem na própria legenda narrativa em `Cinzel` com suas respectivas cores oficiais (`#D2C4D9`, `#C99B59`, `#C78BA7`).
- **Redução de Movimento e Resiliência:**
  - Quando `reducedMotion` ou `prefers-reduced-motion` estão ativos, o texto aparece completo imediatamente, e o *cross-fade* entre cenas (`280 ms`) e a cortina negra inicial convertem-se em cortes instantâneos. Todas as imagens usam `referrerPolicy="no-referrer"` e fallback estilizado com `HollowStarEmblem`.



