# Decisões de Direção de Arte e Notas de Implementação

**Última sincronização:** 2026-12-07 (Build 150 cartas · 6 arquétipos · Frentes 1, 2, 3 e Atualização 150)

## 1. Identidade Visual, Paletas e Tipografia
- **Título adotado:** *Estrela Oca — Duelo de Colunas* (derivado diretamente da premissa *A Queda da Estrela Oca*, GDD 1.0.3 §1.2).
- **Tipografia:** `Cinzel` para títulos monumentais, emblemas e nomes de cartas; `Plus Jakarta Sans` com numerais tabulares (`tabular-nums`) para leitura confortável de regras, ATK, PV, contadores e economia; serifada itálica para *flavor texts*. Palavras-chave oficiais (Frente 3) recebem destaque em negrito + sublinhado pontilhado dourado (nunca apenas cor). Todas possuem fallback nativo offline.
- **Paletas normativas (6 arquétipos + Independentes):**
  - **Ferrúneos:** `#A85E32`, `#F2B45B`, `#303A40`
  - **Vigília de Véspera:** `#9E3D2E`, `#E58A43`, `#494047`
  - **Despertos de Orun:** `#202A31`, `#81A7A0`, `#50565A`
  - **Miríades** *(Expansão)*: `#51405F`, `#D2C4D9`, `#292630`
  - **Companhia do Elo** *(Expansão)*: `#365B59`, `#C99B59`, `#302B2B`
  - **Círculo da Seiva** *(Expansão)*: `#31533D`, `#C78BA7`, `#26372D` (pólen `#D9C98F`)
  - **Independentes:** `#AEB6B7`, `#D6C9A7`, `#3D4148` (sem brasão de facção)
- **Símbolos e proibição de emojis:** zero emojis ou ícones Unicode decorativos como arte; todos os brasões, selos de raridade, marcadores táticos e a **seta curva de retorno** das Cartas Resposta são desenhados em SVG inline próprio (`src/components/GameIcons.tsx`).
- **Proporção canônica unificada:** `5 : 7.1` (`aspect-[5/7.1]`) em todas as telas, incluindo miniaturas de equipamentos em escadinha e cartas em voo.
- **Placas de texto por categoria (`GameCard.tsx`):** Invocações `#12151A` (carvão original), Magias `#17232D` (azul ardósia) e Cartas Resposta `#2A191B` (vinho escuro), preservando a moldura externa `#14171C` e as bordas padronizadas estilo Rara.

## 2. Sistema de Artes e Progresso (`78` arquivos em `src/assets/images/`)
- **Peças de ambiente/estrutura (3/3 integradas):**
  - Key art da tela inicial (`title_hollow_star`) com espaço negativo escuro à esquerda para legibilidade.
  - Superfície da arena de pedra esculpida (`arena_battle_board`).
  - Verso oficial das cartas (`card_back_hollow_star`).
- **Ilustrações pintadas das cartas (`75/150` integradas):**
  - **Base (`#01–#63`):** **`63/63` concluídas** e integradas em `src/assets/images/` (preservadas intactas).
  - **Expansão (`#64–#150`):** **`12/87` concluídas** — **Lote 1:** `#64`, `#71`, `#78`, `#80`, `#100`, `#102`; **Lote 2 (Frente 3):** `#65` (*Filhote de Vidrálida*), `#68` (*Brumálio Tempestuoso*), `#79` (*Domadora das Trilhas*), `#84` (*Grifo de Carga*), `#92` (*Botão de Orvalho*), `#103` (*Bosque de Raízes Cruzadas*). **`75` pendentes** (`51` de `#64–#126` + `24` de `#127–#150`) registradas como `pending_illustration` no `CARD_ART_MANIFEST`, exibindo fallback vetorial provisório em `src/components/CardArtwork.tsx` e prompts oficiais em `src/data/cardArtPrompts.ts`.
- **Enquadramento e visualização ampliada:**
  - `CARD_ART_CROP_CLASS` (`src/data/assets.ts`) define ajustes focais individuais por carta pintada, com degradê escuro sutil nas zonas de sobreposição de texto (janela da arte em `GameCard.tsx` preservada intacta na Frente 3).
  - Na Coleção, clicar na ilustração dentro do `CardInspectModal` abre a visualização ampliada da imagem original completa (`object-contain`, sem cortes) ao lado do *flavor text* (vertical em telas menores; fecha por botão, `ESC` ou clique fora).
- **Ateliê de Arte & Cache local:** rota interna `?art=1` (`src/components/ArtStudioView.tsx`) e `src/utils/artStorage.ts` (`IndexedDB`) para artes locais personalizadas sem estourar `localStorage`.

## 3. Movimento, VFX e Identidade em Duelo (Frentes 1 e 2)
- **Regra de animação de carta:** sempre aplicada à carta inteira como objeto único (CSS + SVG inline + Canvas 2D com `rAF` desligado quando ocioso e teto de `90` partículas); nunca animar partes internas da ilustração.
- **Velocidades:** 3 níveis configuráveis — `normal` (`1.0×`), `fast` (`1.45×`) e `cinematic` (`0.74×`).
- **Presença em campo (Frente 1):** flutuação vertical suave exclusiva em monstros aliados aptos que ainda não atacaram (`.anim-ready-float`); cartas em preparação, esgotadas, do oponente e magias permanentes permanecem imóveis. Seleção destacada na cor do arquétipo e indicações discretas de `Mover`/`Trocar` em colunas adjacentes.
- **Combate, destruição e invocações (Frente 2):**
  - **Impacto:** onda de refração transparente no ponto de contato com **0 partículas** de faísca/fumaça e centro limpo. *Nota:* trata-se de aproximação óptica em SVG (gradientes radiais, anéis duplos, `feTurbulence`/`feDisplacementMap` apenas nos anéis, dispersão cromática sutil e arcos cáusticos), e não distorção real em nível de pixel do DOM abaixo dela.
  - **Sobrevivente vs. Destruição fatal:** cartas sobreviventes sofrem recuo direcional em cor; cartas destruídas (incluindo empate via `ev.target`) executam sequência dramática de `760 ms` com pausa em preto e branco de alto contraste (`22%–54%`) e dissolução contida (`9` partículas). Sacrifício mantém saída dourada ascendente distinta (`540 ms`).
  - **Invocações poderosas:** `summon-wave` expansiva em SVG + reação progressiva por distância real em monstros e magias permanentes (`rare` sutil, `epic` forte, `legendary`/Herói máximo). Complementa as **6 sequências exclusivas de Herói** (`hero-colosso`, `hero-arauto`, `hero-tita`, `hero-quimera`, `hero-mestre`, `hero-coracao`).
- **Equipamentos e ativações (Frente 2):**
  - Equipamentos anexados são renderizados como mini `GameCard`s `5:7.1` reais em escadinha à direita do portador (acompanham o monstro em trocas), com voo em arco real da mão/deck ao equipar (`360 ms`).
  - Clicar num equipamento destaca-o e abre o `CardInspectModal` com o bloco *Comportamento do Equipamento* (*Passivo Contínuo* ou *Gatilho Automático*, sem botão manual falso, pois nenhum dos 4 equipamentos oficiais possui ativação manual nas regras), preservando a seleção da coluna.
  - `ActivationPresenter.tsx` exibe ativações de forma não bloqueante (`pointer-events-none`) no centro (Heróis, Transformações, Respostas, Magias Épicas/Lendárias) ou canto superior esquerdo (demais eventos), em fila FIFO com indicador de cadeia.
- **Acessibilidade:** `reducedMotion` e `prefers-reduced-motion` desativam flutuação, tremor de tela e deslocamentos amplos.

## 4. Decks Iniciais (7 Decks — 30 cartas cada)
1. **Forja da Primeira Linha** (Ferrúneos + Independentes · Herói: `#01 Colosso da Bigorna`).
2. **Guarda das Cinzas** (Vigília de Véspera + Independentes · Herói: `#14 Arauto da Cinza`).
3. **Bastião de Orun** (Despertos de Orun + Independentes · Herói: `#25 Titã de Obsidiana`).
4. **Senda Errante** (Híbrido Ferrúneos + Vigília + Independentes · Sem Herói).
5. **Ninhada das Muitas Formas** *(Miríades · Expansão Experimental)* — Herói: `#71 Quimera das Muitas Formas`.
6. **Caravana do Elo** *(Companhia do Elo · Expansão Experimental)* — Herói: `#78 Mestre dos Laços`.
7. **Raízes do Florescimento** *(Círculo da Seiva · Expansão Experimental)* — Herói: `#100 Coração da Floresta`.

## 5. Notas sobre Pools de Raridades em Pacotes
- **Despertos de Orun (odds padrão restauradas):** a partir da carta `#131 Batedor dos Despertos` (Comum), o pool de 18 cartas de Orun contém todas as 5 raridades e usa os pesos padrão `55% / 25% / 14% / 5% / 1%`.
- **Círculo da Seiva (0 Épicas no 4.º slot independente `#120–#126`):** os pesos disponíveis (`55:25:14`) são redistribuídos proporcionalmente (`58,51% / 26,60% / 14,89%`) com nota explícita pré-compra.
