# Estrela Oca — Referência Consolidada do Estado Atual

**Data de sincronização:** 2026-12-07  
**Build:** 150 cartas · 6 arquétipos · 6 Heróis · Save `v3` · Frentes 1, 2, 3 e Atualização 150 aplicadas  
**Hierarquia normativa:** GDD 1.0.3 (base `#01–#63`, com 11 nerfs em Orun `#25–#34, #36`) + Expansão 126 (`#64–#126`, *experimental*) + Lote Arqueiros & Respostas (`#127–#150`, *experimental*) + Revisão Editorial Frente 3 (10 palavras-chave oficiais e nomenclatura *Invocação / Reposicionar*) > Documento Complementar 1.0.0 > Direção Visual v1.1.0 (+ Frentes 1 e 2) > Referências de Qualidade Visual.

---

## 1. Catálogo, Arquétipos e Balanceamento

- **Total oficial:** **150 cartas únicas** (`#01–#63` base em `src/data/cards.ts` + `#64–#150` expansão em `src/data/expansionCards.ts`). Inclui a classe **Arqueiro** (`#127–#138`), **6 Magias Instantâneas** dependentes de Arqueiro do próprio arquétipo (`#139–#144`) e **6 Cartas Resposta Raras** (`#145–#150`).
- **Máximo de cópias possuíveis:** **294** (`144 × 2` não-Heróis + `6 × 1` Heróis).
- **Distribuição de raridades (150):** Comum `30` · Incomum `44` · Rara `45` · Épica `25` · Lendária `6`.
- **Nomenclatura canônica:** unidades exibem categoria **Invocação** com linha `Invocação — <Classe>` (`Monstro`, `Guerreiro`, `Guardião`, `Mago`, `Ladino`, `Arqueiro`). `Monstro` e `Arqueiro` são exclusivamente classes de Invocações (sem regra universal de alcance/ataque extra para `Arqueiro`); `Magia` e `Carta Resposta` nunca possuem classe.
- **Arquétipos jogáveis (6 × `18` cartas = `108`) + Independentes (`42`):**
  1. **Ferrúneos** (`ferruneos`) — `#A85E32` / `#F2B45B` / `#303A40` · Herói `#01 Colosso da Bigorna`
  2. **Vigília de Véspera** (`vigilia`) — `#9E3D2E` / `#E58A43` / `#494047` · Herói `#14 Arauto da Cinza`
  3. **Despertos de Orun** (`orun`) — `#202A31` / `#81A7A0` / `#50565A` · Herói `#25 Titã de Obsidiana` *(11 nerfs aplicados em `#25–#34, #36`)*
  4. **Miríades** (`miriades`, *expansão experimental*) — `#51405F` / `#D2C4D9` / `#292630` · Herói `#71 Quimera das Muitas Formas`
  5. **Companhia do Elo** (`companhia`, *expansão experimental*) — `#365B59` / `#C99B59` / `#302B2B` · Herói `#78 Mestre dos Laços`
  6. **Círculo da Seiva** (`seiva`, *expansão experimental*) — `#31533D` / `#C78BA7` / `#26372D` (pólen `#D9C98F`) · Herói `#100 Coração da Floresta`
  7. **Independentes** (`independent`) — `#AEB6B7` / `#D6C9A7` / `#3D4148` · `42` cartas (`21` base + `21` expansão `#106–#126`), `0` Heróis.
- **Equipamentos oficiais (4 cartas `isEquipment: true`, zero botões de ativação manual):**
  - `#07 Lâmina Rubra` — *Passivo Contínuo* (`+2 ATK` persistente).
  - `#08 Placa de Têmpera` — *Gatilho Automático* (`-1` perda de PV ao perder combate por ATK menor).
  - `#34 Muralha de Pedra` — *Gatilho Automático (1×)* (substitui destruição em combate, mas o controlador **ainda sofre** a perda normal de PV pela diferença de ATK; empate = 0).
  - `#117 Sela de Couro Lunar` — *Passivo Contínuo* (`+1 ATK` persistente).

---

## 2. Regras, Palavras-Chave e Modos de Jogo

- **Duelo base (GDD 1.0.3):** 4 colunas alinhadas, sem mana, `20 PV`, `7` cartas iniciais sem mulligan + `1` compra obrigatória no início do turno pessoal (2.º jogador tem até `2` invocações normais no 1.º turno pessoal), preparação de 1 turno completo do oponente, dano em coluna vazia `floor(ATK / 3)`, pilha LIFO de Cartas Resposta (máx. 1 cópia por nome por evento).
- **10 Palavras-chave oficiais (`src/data/glossary.ts`):** **Mover**, **Reposicionar** *(antes: Trocar de Posição)*, **Convocar** *(antes: Invocação Especial)*, **Equipar**, **Sacrificar**, **Destruir**, **Transformar**, **Crescimento**, **Retornar** *(antes: Retornar à mão)* e **Vasculhar X** (`#72`, `#95`, `#116`). Mais 8 conceitos complementares em linguagem natural (incluindo *Recuperar*, *Marcadores de Cinza*, *Saída do Campo* e *Modificador Persistente vs. ATK de Combate*).
- **Tooltips estilo Hearthstone e Glossário em jogo (`src/components/KeywordText.tsx`):** destaque em negrito + sublinhado pontilhado dourado; hover/foco de teclado/clique abre tooltip flutuante com `Definição completa` expansível e atalho ao Glossário; fecha por `Escape` ou clique fora. Caixas laterais adjacentes (`KeywordCalloutStack`) aparecem no `CardInspectModal`, no Inspetor de Carta e no preview flutuante da mão em duelo. Acesso direto ao **Glossário** durante o duelo (`open-glossary-btn`) e no **Manual Tático & Glossário**.
- **Extensões da Expansão (`#64–#150`) e Atualização Orun (`src/engine/engine.ts`):**
  - **Transformações** (Miríades e Seiva): busca na mão ou deck, herda prontidão/equipamentos/modificador, não dispara destruição, sacrifício, `#22 Pira de Cinzas` nem saída de campo; transformar em `#71 Quimera` abre `hero_summon_initiated`. Inclui o par **`#133 Arqueiro das Plumas Errantes → #134 Arqueiro da Forma Desperta`**.
  - **Marcadores de Crescimento** (Seiva): `growthCounterMax = 3`, isolados de `#22 Pira de Cinzas`.
  - **Saída de Campo** (Companhia do Elo): dispara **apenas por destruição ou sacrifício** (nunca em `Mover`, `Transformar` ou `Retornar`); inclui `#136 Guarda da Estrada Velha`. `#63 Quebra-Rocha` passa por `effect_destroy_monster` (interceptável por `#91 Chamado de Volta`).
  - **11 Nerfs de Orun (`#25–#34, #36`):** `#25` ATK `8→7`; `#26` ATK `6→5`; `#27` ATK `6→5`; `#28` protege apenas Orun adjacente `baseAtk <= 4`; `#29` compra 1 somente com outro Orun `baseAtk >= 6` e `hand <= 3`; `#30` reduz penalidades inimigas de ATK em `1` (`-3→-2`, `-2→-1`, `-1→0`) sem bloquear `#12`/`#53`; `#31` bônus `+2→+1`; `#32` `Reposicionar` opcional apenas a si mesmo com 1 Orun adjacente; `#33` escolhe **1 coluna** (reciclável sem alvo elegível); `#34` evita destruição mas mantém perda de PV por diferença de ATK (`#08`/`#45` aplicam, não `#83`/`#107`); `#36` exige inimigo `baseAtk <= 4` com modificador positivo. (`#35, #59, #60` preservadas.)
  - **Reuso de `apply_negative_mod`:** suporta `modKind: 'persistent' | 'combat'` para `#145`, `#149`, `#59` e `#30` cobrirem penalidades persistentes e de combate (`#71`, `#99`, `#134`).
  - **Reposicionar inline em campo:** `#46 Raposa Astuta` e `#108 Cervo de Espelho` via `USE_MONSTER_ABILITY`.
- **Nota de divergência conhecida no motor (sem alteração de regra):** `#116 Falcão-Correio` exibe `"uma Magia"`, enquanto o filtro do motor aceita `spell || response`. Strings legadas internas de `engine.ts` são normalizadas na camada de log via `normalizeLogNomenclature`.
- **Modos implementados:**
  - **Duelo Rápido** contra IA local (`src/engine/ai.ts`) com decks prontos ou gerador procedural de oponentes (`src/engine/deckGenerator.ts` — **18 estratégias × 5 dificuldades = 90 combinações** válidas de 30 cartas).
  - **Jornada Roguelike** (`src/engine/roguelike.ts`, `src/components/RoguelikeView.tsx`): grafo DAG ramificado de **5 estágios** com bônus idempotente de `+100` Pontos na conclusão.
  - **Diálogo reativo de duelistas** (`src/engine/dialogue.ts`): disparado exclusivamente por `VisualEvent`s resolvidos.

---

## 3. Economia, Decks, Pacotes e Salvamento

- **Primeiro acesso (`StarterOnboardingOverlay.tsx`):** `700` Pontos iniciais + escolha de **1** entre os **7 decks iniciais** (30 cartas, 18 únicas concedidas à coleção). Os outros 6 decks permanecem gratuitos apenas para jogar.
  - Base: *Forja da Primeira Linha*, *Guarda das Cinzas*, *Bastião de Orun*, *Senda Errante* (híbrido sem Herói).
  - Expansão *(experimental)*: *Ninhada das Muitas Formas* (Miríades), *Caravana do Elo* (Companhia), *Raízes do Florescimento* (Seiva).
- **8 Pacotes (`src/engine/economy.ts`):** Geral (`350`), Independente (`600`), Ferrúneos (`700`), Vigília (`700`), Orun (`700`), Miríades (`700`), Companhia do Elo (`700`) e Círculo da Seiva (`700`). Cada pool de arquétipo possui **18 cartas**.
  - **Orun** voltou às probabilidades padrão (**`55% / 25% / 14% / 5% / 1%`**) graças à entrada de `#131 Batedor dos Despertos` (Comum). **Seiva** mantém a redistribuição explícita no 4.º slot independente (0 Épicas em `#120–#126` → `55:25:14`).
- **Recompensas de partida:** Vitória `100` · Empate `60` · Derrota `40` · Abandono `0` (idempotente via `processedMatchIds`).
- **Conversão de duplicatas:** `+15 / +25 / +50 / +90 / +150 / +300 (Herói)` Pontos.
- **Salvamento (`src/utils/storage.ts`):** `SAVE_SCHEMA_VERSION = 3`, migração sem perda `v1 -> v2 -> v3`, validação estrita de decks customizados na importação (`validateDeck`) e preferência `animationSpeed` (`normal` / `fast` / `cinematic`).

---

## 4. Arte, Enquadramento e Sistema Visual (Frentes 1 e 2 + Placas por Categoria)

- **Ativos em `src/assets/images/` (`78` arquivos):** `3` peças de ambiente (`title_hollow_star`, `arena_battle_board`, `card_back_hollow_star`) + **`75/150` cartas pintadas** (`63/63` base + `12/87` expansão — Lote 1: `#64`, `#71`, `#78`, `#80`, `#100`, `#102`; Lote 2: `#65`, `#68`, `#79`, `#84`, `#92`, `#103`). As `75` cartas restantes (`51` de `#64–#126` + `24` de `#127–#150`) permanecem como `pending_illustration` no `CARD_ART_MANIFEST`, com fallback vetorial em `CardArtwork.tsx` e prompts em `src/data/cardArtPrompts.ts`.
- **Cores da placa de texto por categoria (`GameCard.tsx`):** Invocações `#12151A`, Magias `#17232D` (azul ardósia) e Cartas Resposta `#2A191B` (vinho escuro), mantendo moldura externa `#14171C` e bordas padronizadas estilo Rara intactas.
- **Proporção unificada:** `5 : 7.1` (`aspect-[5/7.1]`) em todas as telas, incluindo miniaturas de equipamentos e cartas em voo.
- **Enquadramento e ampliação:** posicionamento focal por carta (`CARD_ART_CROP_CLASS` em `src/data/assets.ts`) + degradê sutil de leitura + visualização ampliada da arte original sem cortes (`object-contain`) com *flavor text* ao clicar na ilustração dentro do `CardInspectModal` na Coleção (fecha por botão, `ESC` ou clique fora).
- **Frente 1 (movimento e leitura):** 3 velocidades (`normal` `1.0×`, `fast` `1.45×`, `cinematic` `0.74×`), flutuação vertical contínua exclusiva em Invocações aliadas aptas que ainda não atacaram (`.anim-ready-float`), destaque de seleção na cor do arquétipo, dicas adjacentes (`Mover` / `Repos.`), deslocamentos/trocas via `flyingCards` (FLIP) e `boardShake` amortecido.
- **Frente 2 (impacto, equipamentos e ativações):**
  - **Refração de impacto (`VfxOverlay.tsx`):** onda transparente no ponto de contato com **0 partículas** de faísca/fumaça e centro limpo para manter ATK/texto legíveis. *(Aproximação óptica nativa em SVG com gradientes radiais, anéis duplos, `feTurbulence`/`feDisplacementMap` apenas nos anéis, bordas cromáticas sutis e arcos cáusticos — não é distorção real em nível de pixel do DOM subjacente.)*
  - **Recuo e destruição dramática (`vfxConfig.ts`, `index.css`):** recuo direcional colorido para cartas sobreviventes (`.anim-impact-up`/`.anim-impact-down`); saída fatal de `760 ms` com pausa em preto e branco de alto contraste (`22%–54%`) e dissolução contida (`9` partículas); correção de `combat-tie` para ler `ev.target` com deduplicação por zona.
  - **Onda expansiva de invocação (`frente2Logic.ts`):** `summon-wave` em SVG + reação progressiva por distância euclidiana real em Invocações e magias permanentes (nunca simultânea; `rare` sutil, `epic` forte, `legendary`/Herói máximo; complementa as **6 sequências exclusivas de Herói**).
  - **Equipamentos em escadinha (`DuelArena.tsx`, `CardInspectModal.tsx`):** mini `GameCard`s `5:7.1` empilhadas à direita do portador (acompanham a Invocação em `Reposicionar`), voo em arco real da mão/deck ao anexar (`360 ms`), clique isolado que destaca e abre `CardInspectModal` preservando `selectedFieldCol`, e bloco **Comportamento do Equipamento** (*Passivo Contínuo* vs *Gatilho Automático*, sem botão manual falso).
  - **Apresentador híbrido e fila FIFO (`ActivationPresenter.tsx`):** não bloqueante (`pointer-events-none`), modo `center` (Heróis, Transformações, Respostas, Magias Épicas/Lendárias) e `side` (demais eventos), com deduplicação por `eventId`, teto de 8 itens na fila e aceleração leve sob cadeia.
- **Acessibilidade:** suporte integral a `reducedMotion` e `prefers-reduced-motion`, desativando flutuação, tremor de tela e animações amplas; tooltips de palavras-chave acessíveis por mouse, teclado (`Tab` / `Escape`) e toque, sem `<button>` aninhado.

---

## 5. Arquitetura, Rotas Internas e Testes

- **Rotas internas por query string (`src/App.tsx`):** `?autostart=1` (duelo imediato), `?lab=1` (`VisualFxLab`), `?art=1` (`ArtStudioView`), `?roguelike=1` (`RoguelikeView`). Não são expostas no menu público.
- **Módulos principais (`src/`):** `engine/` (motor, IA, economia, gerador, roguelike, diálogo, regras de UI/deck), `data/` (`cards`, `expansionCards`, `glossary`, `assets`, `cardArtPrompts`), `vfx/` (`VfxOverlay`, `vfxConfig`, `frente2Logic`), `components/` (15 componentes React, incluindo `KeywordText`), `utils/` (`storage`, `artStorage`, `audio`).
- **Testes automatizados (`npm test`):** **96/96 passando** em 11 arquivos (`glossary.test.ts`, `cards.test.ts`, `economy.test.ts`, `engine.test.ts`, `evolution.test.ts`, `expansion.test.ts`, `expansion150.test.ts`, `cardPreviewLayout.test.ts`, `cardTitleScale.test.ts`, `storage.test.ts`, `frente2Logic.test.ts`). Build `vite build` e tipagem `tsc --noEmit` limpos.
- **Stack:** React 19 + TypeScript + Vite 8 + Tailwind CSS v4 + SVG inline + Canvas 2D (loop `rAF` encerrado quando ocioso, teto `MAX_SIMULTANEOUS_PARTICLES = 90`).
