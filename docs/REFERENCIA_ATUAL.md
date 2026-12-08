# Estrela Oca — Referência Consolidada do Estado Atual

**Data de sincronização:** 2026-12-08  
**Build:** 150 cartas · 6 arquétipos · 6 Heróis · **Save Schema `v4`** · **Acabamentos Ultra-Raros (UR)** · **Laboratório de Balanceamento v1.1.0** · **Motor de Áudio Procedimental Web Audio** · **Loja 3D e Rasgo Físico de Pouch** · **Transição Coordenada de Telas** · Frentes 1, 2, 3, Atualização 150 e Reforma UX/UR integradas.  
**Hierarquia normativa:** GDD 1.0.3 (base `#01–#63`, com 11 nerfs em Orun `#25–#34, #36`) + Expansão 126 (`#64–#126`) + Lote Arqueiros & Respostas (`#127–#150`) + Revisão Editorial Frente 3 (10 palavras-chave oficiais e nomenclatura *Invocação / Reposicionar*) + Sistema de Acabamentos UR e Loja 3D + Laboratório de Balanceamento 1.1.0 > Documento Complementar 1.0.0 > Direção Visual v1.1.0 (+ Frentes 1 e 2) > Referências de Qualidade Visual.

---

## 1. Catálogo, Arquétipos e Balanceamento

- **Total oficial:** **150 cartas únicas** (`#01–#63` base em `src/data/cards.ts` + `#64–#150` expansão em `src/data/expansionCards.ts`). Inclui a classe **Arqueiro** (`#127–#138`), **6 Magias Instantâneas** dependentes de Arqueiro do próprio arquétipo (`#139–#144`) e **6 Cartas Resposta Raras** (`#145–#150`).
- **Máximo de cópias possuíveis:** **294** (`144 × 2` não-Heróis + `6 × 1` Heróis).
- **Distribuição de raridades (150):** Comum `30` · Incomum `44` · Rara `45` · Épica `25` · Lendária `6`.
- **Nomenclatura canônica:** unidades exibem categoria **Invocação** com linha `Invocação — <Classe>` (`Monstro`, `Guerreiro`, `Guardião`, `Mago`, `Ladino`, `Arqueiro`). `Monstro` e `Arqueiro` são exclusivamente classes de Invocações; `Magia` e `Carta Resposta` nunca possuem classe.
- **Arquétipos jogáveis (6 × `18` cartas = `108`) + Independentes (`42`):**
  1. **Ferrúneos** (`ferruneos`) — `#A85E32` / `#F2B45B` / `#303A40` · Herói `#01 Colosso da Bigorna`
  2. **Vigília de Véspera** (`vigilia`) — `#9E3D2E` / `#E58A43` / `#494047` · Herói `#14 Arauto da Cinza`
  3. **Despertos de Orun** (`orun`) — `#202A31` / `#81A7A0` / `#50565A` · Herói `#25 Titã de Obsidiana` *(11 nerfs aplicados em `#25–#34, #36`)*
  4. **Miríades** (`miriades`) — `#51405F` / `#D2C4D9` / `#292630` · Herói `#71 Quimera das Muitas Formas`
  5. **Companhia do Elo** (`companhia`) — `#365B59` / `#C99B59` / `#302B2B` · Herói `#78 Mestre dos Laços`
  6. **Círculo da Seiva** (`seiva`) — `#31533D` / `#C78BA7` / `#26372D` (pólen `#D9C98F`) · Herói `#100 Coração da Floresta`
  7. **Independentes** (`independent`) — `#AEB6B7` / `#D6C9A7` / `#3D4148` · `42` cartas (`21` base + `21` expansão `#106–#126`), `0` Heróis.
- **Acabamentos Ultra-Raros (UR) cosméticos (`src/data/cardFinishes.ts`):**
  - Três tratamentos cosméticos de alto luxo:
    1. **Prisma Estelar** (`prisma_estelar`): difração prismática RGB diagonal e vertical com feixes metálicos finos.
    2. **Gravura Astral** (`gravura_astral`): microgravuras geométricas com relevo em bronze e reflexos sutis.
    3. **Véu Cromático** (`veu_cromatico`): interferência iridescente orgânica e transições contínuas sob iluminação sombria.
  - **Catálogo de 35 acabamentos UR** distribuídos por 23 cartas:
    - 6 Heróis Lendários com os 3 acabamentos cada (`6 × 3 = 18`).
    - 17 cartas Raras/Épicas icônicas com 1 acabamento específico cada (`17 × 1 = 17`).
  - **Invariante de Design:** acabamentos cosméticos **nunca** alteram atributos, cardId, regras de combate, raridade ou limite de cópias no deck. O jogador seleciona o acabamento ativo livremente por carta (`Normal` ou qualquer acabamento desbloqueado).
  - **Obtenção:**
    - Puxada em pacotes: probabilidade independente de **5%** por carta Rara, Épica ou Lendária puxada que possua pelo menos 1 acabamento ainda bloqueado.
    - Desbloqueio direto: **20.000 Pontos** na interface de Coleção / Inspeção de Carta.
- **Equipamentos oficiais (4 cartas `isEquipment: true`, zero botões de ativação manual):**
  - `#07 Lâmina Rubra` — *Passivo Contínuo* (`+2 ATK` persistente).
  - `#08 Placa de Têmpera` — *Gatilho Automático* (`-1` perda de PV ao perder combate por ATK menor).
  - `#34 Muralha de Pedra` — *Gatilho Automático (1×)* (substitui destruição em combate; o controlador ainda sofre a perda normal de PV pela diferença de ATK; empate = 0).
  - `#117 Sela de Couro Lunar` — *Passivo Contínuo* (`+1 ATK` persistente).

---

## 2. Regras, Combate e Modos de Jogo

- **Duelo base (GDD 1.0.3):** 4 colunas alinhadas, sem mana, `20 PV`, `7` cartas iniciais sem mulligan + `1` compra obrigatória no início do turno pessoal (2.º jogador tem até `2` invocações normais no 1.º turno pessoal), preparação de 1 turno completo do oponente antes do primeiro ataque, resolução direta de combate por coluna e pilha LIFO de Cartas Resposta (máx. 1 cópia por nome por evento).
- **Cálculo de Dano em Coluna Vazia (`computeEmptyColumnDamage`):**
  - Ataque a coluna vazia aplica dano direto de combate integral aos PV do oponente (`combatAtk - reduction`, piso 0), permitindo estratégias decisivas de agressão e pressão territorial.
- **10 Palavras-chave oficiais (`src/data/glossary.ts`):** **Mover**, **Reposicionar**, **Convocar**, **Equipar**, **Sacrificar**, **Destruir**, **Transformar**, **Crescimento**, **Retornar** e **Vasculhar X** (`#72`, `#95`, `#116`). Mais 8 conceitos complementares em linguagem natural (*Recuperar*, *Marcadores de Cinza*, *Saída do Campo*, *Modificador Persistente vs. ATK de Combate*, etc.).
- **Sistema Unificado de Modificadores de ATK (`atkModifiers: AtkModifier[]`):**
  - Unifica modificadores normais e de combate de múltiplas fontes sem colisões, preservando a pilha de bônus/penalidades e simplificando a suspensão seletiva (`#12 Falha de Têmpera`, `#36 Fratura Tectônica`, `#53 Dissipar Encanto`).
- **Sistema de Contadores Desacoplado (`src/engine/counters.ts`):**
  - Gerencia marcadores de `growth` (Crescimento de Árvores de Seiva, limite 3) e `ash` (Cinzas de `#22 Pira de Cinzas`, limite 2) com suporte a limites estritos, comportamentos de overflow e trilho visual `CounterDotsRail`.
- **Modos de Jogo Implementados:**
  - **Duelo Rápido:** contra IA local com 18 estratégias e 5 níveis de dificuldade (90 combinações válidas de decks procedurais de 30 cartas via `deckGenerator.ts`) ou decks pré-construídos.
  - **Jornada Roguelike (`src/engine/roguelike.ts`):** grafo DAG ramificado de 5 estágios com progressão de decks, encontros procedurais e recompensa de +100 Pontos na conclusão.
  - **Laboratório de Balanceamento v1.1.0 (`src/components/BalanceLabView.tsx`):** suíte analítica Monte Carlo para auditoria de arquétipos, testes controlados e simulação de cenários específicos.
  - **Ateliê de Arte (`?art=1`):** geração e personalização de ilustrações salvas localmente no `IndexedDB`.
  - **Laboratório Visual VFX (`?lab=1`):** teste de partículas e efeitos de animação em tempo real.

---

## 3. Economia, Pacotes, Display Box 3D e Salvamento

- **Primeiro Acesso (`StarterOnboardingOverlay.tsx`):**
  - Concede `700` Pontos iniciais + escolha de **1 entre os 7 decks iniciais** (30 cartas, 18 únicas concedidas à coleção). Os outros 6 decks permanecem imediatamente jogáveis sem concessão de posse.
- **8 Pacotes de Expansão com Display Box 3D (`src/components/PacksView.tsx`):**
  - Geral (`350`), Independente (`600`), Ferrúneos (`700`), Vigília (`700`), Orun (`700`), Miríades (`700`), Companhia do Elo (`700`) e Círculo da Seiva (`700`).
  - **Display Box 3D (`BoosterDisplayBox3D.tsx`):** caixa expositora com perspectiva tridimensional e 5 posições de envelopes puxáveis pelo jogador.
  - **Envelope Físico com Rasgo (`PhysicalBoosterPouch.tsx`):** interação de rasgar o lacre superior com feedback sonoro de tensão e rasgo, liberando a tiragem.
  - **Distribuição e Revelação em Leque:** cartas são distribuídas com animação fluida; revelação por clique ou virada total, exibindo borda com brilho indicativo da raridade e revelação comemorativa para acabamentos UR.
  - **Atomicidade e Recuperação (`PendingPackReveal`):** o estado do pacote pago é gravado imediatamente no save. Se o jogador fechar o navegador ou recarregar durante a abertura, a mesma revelação é retomada intacta sem gasto duplo nem perda de cartas.
- **Recompensas de Partida:** Vitória `100` · Empate `60` · Derrota `40` · Abandono `0` (idempotente via `processedMatchIds`).
- **Conversão de Duplicatas:** `+15 / +25 / +50 / +90 / +150 / +300 (Herói)` Pontos.
- **Salvamento e Migração (`src/utils/storage.ts`):**
  - **`SAVE_SCHEMA_VERSION = 4`**: migração automática e sem perda de dados `v1 -> v2 -> v3 -> v4`.
  - Campos do Schema v4: `unlockedCardFinishes`, `selectedCardFinishes`, `pendingPackReveal`, `audioEnabled`, `audioVolume`, `animationSpeed`, `reducedMotion`.
  - Validação estrita de decks importados (`validateDeck`) com rejeição de IDs inválidos e contagens acima do possuído.

---

## 4. Motor de Som Procedimental (Web Audio)

- **Arquitetura 100% Procedimental (`src/utils/audio.ts`):**
  - Sintetiza efeitos sonoros em tempo real utilizando a Web Audio API nativa, eliminando completamente a dependência de arquivos de áudio externos (`.mp3`, `.wav`, etc.).
  - PRNG determinístico Mulberry32 para pré-computação única de buffers de ruído branco, ruído rosa e foil crinkle (estalo metálico de embalagem).
  - 28 SoundCues implementados com cooldown individual para evitar clipping e sobreposição acústica:
    - *Interface e Navegação:* `click`, `box_select`, `box_open`, `booster_pick`, `booster_handle`.
    - *Abertura de Pacotes:* `seal_tension`, `seal_tear`, `card_slide`, `card_flip`, `card_new`, `rarity_rare`, `rarity_epic`, `rarity_legendary`, `ur_unlock`, `variant_convert`, `duplicate_convert`.
    - *Combate e Duelo:* `summon`, `hero`, `spell`, `response`, `attack`, `impact`, `destroy`, `move`, `equip`, `victory`, `defeat`.
  - Respeita rigorosamente a configuração de volume do usuário e desativação total de áudio.

---

## 5. Laboratório de Balanceamento (v1.1.0)

- **Visão Geral (`src/balance/` e `src/components/BalanceLabView.tsx`):**
  - Ferramenta interna acessível diretamente pelo rodapé da tela inicial (`data-testid="open-balance-lab-btn"`) e por rotas.
  - Permite aos desenvolvedores e designers simular milhares de duelos automatizados sem interface gráfica para avaliar métricas de balanceamento.
- **Três Modos de Simulação:**
  1. **Auditoria Geral (Audit):** matriz pareada completa de arquétipos ou estratégias de IA com presets de partidas (`rapido`, `padrao`, `aprofundado`, `manual`).
  2. **Duelo Controlado (Controlled):** pareamento customizado entre dois decks específicos (starters, estratégias ou customizados), com políticas de iniciativa (`alternate`, `player`, `ai`, `random`).
  3. **Cenários Específicos (Scenario):** 6 cenários pré-configurados para validação de regras de borda, LIFO e sinergias de cartas.
- **Overrides Experimentais (`experimentRegistry.ts`):**
  - Permite injetar modificações de parâmetros de cartas e regras sem alterar o código-fonte de produção.
  - Comparação A/B direta entre o comportamento canônico e o modificado.
- **Execução e Relatórios:**
  - Execução assíncrona desacoplada via Web Worker (`simulationWorker.ts`) com fallback assíncrono.
  - Relatório consolidado com taxa de vitória, duração média em turnos, dano médio e exportação em formato JSON Schema `1.1.0`.

---

## 6. Sistema Visual, VFX e Transição de Telas

- **Transição de Telas Coordenada (`ScreenTransitionOverlay.tsx`):**
  - Gerenciador central de transições com fases `idle -> exiting -> holding -> entering`, garantindo que a troca de visão ocorra exclusivamente enquanto o véu opaco cobre a tela.
  - Sincroniza o atributo `data-state="playing" | "title"` no `<body>` e desativa transições bruscas sob `reducedMotion`.
- **Tela Inicial de Dois Setores (`TitleScreen.tsx`):**
  - Setor esquerdo (~30%): identidade, brasão monumental da Estrela Oca, introdução de regras, seletores metálicos de deck e oponente IA.
  - Setor direito (~70%): leque de quatro cartas monumentais em proporção 5:7 com artes oficiais:
    - *Duelo Rápido* (`#01 Colosso da Bigorna`)
    - *Jornada Roguelike* (`#71 Quimera das Muitas Formas`)
    - *Coleção e Decks* (`#78 Mestre dos Laços`)
    - *Pacotes* (`#100 Coração da Floresta`, com selo metálico de pacotes disponíveis quando Pontos >= 350)
  - Rodapé com utilitários: Tutorial, Histórico, Configurações e Laboratório de Balanceamento.
- **VFX e Animação de Duelo (Frentes 1 e 2):**
  - Refração de impacto em SVG com gradientes e filtros ópticos (sem partículas obstrutivas no texto).
  - Recuo de sobreviventes e sequência de destruição fatal de `760 ms` com congelamento preto-e-branco.
  - Ondas de invocação com intensidade proporcional à raridade e 6 sequências exclusivas para os Heróis.
  - Mini-cards de equipamentos em escadinha à direita da invocação com voo parabólico ao equipar.

---

## 7. Arquitetura do Código e Stack Tecnológico

- **Frontend:** React 19 + TypeScript + Vite 8 + Tailwind CSS v4.
- **Áudio:** Web Audio API pura com síntese paramétrica e PRNG Mulberry32.
- **Gráficos e Shaders:** SVG inline, filtros `<feTurbulence>` / `<feDisplacementMap>`, gradientes de refração e Canvas 2D com taxa de quadros pausada em repouso.
- **Estrutura de Diretórios:**
  - `src/balance/`: motor analítico de simulação, agregadores estatísticos, cenários e registro de experimentos.
  - `src/components/`: componentes da interface, incluindo `PacksView`, `BoosterDisplayBox3D`, `PhysicalBoosterPouch`, `BalanceLabView`, `DuelArena`, `GameCard`, etc.
  - `src/data/`: catálogo de cartas (`cards.ts`, `expansionCards.ts`), acabamentos UR (`cardFinishes.ts`), glossário e manifest de artes.
  - `src/engine/`: motor principal do jogo (`engine.ts`), IA (`ai.ts`), economia (`economy.ts`), gerador de decks, roguelike e diálogos.
  - `src/utils/`: persistência (`storage.ts`), áudio procedimental (`audio.ts`), layout de cards e ateliê IndexedDB.
  - `src/vfx/`: controladores de efeitos visuais e sobreposição de animações.
