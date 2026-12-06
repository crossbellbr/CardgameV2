# Decisões de Direção de Arte e Notas de Implementação

## 1. Identidade Visual e Tipografia
- **Título adotado:** *Estrela Oca — Duelo de Colunas* (derivado diretamente da premissa *A Queda da Estrela Oca*, GDD 1.0.3 §1.2).
- **Tipografia:** `Cinzel` para títulos monumentais, emblemas e nomes de cartas; `Plus Jakarta Sans` com numerais tabulares (`tabular-nums`) para leitura confortável de regras longas, ATK, PV, contadores e economia. Ambas possuem fallback nativo offline (`Georgia, serif` / `system-ui, sans-serif`).
- **Paletas normativas:** seguem exatamente os hexadecimais da Direção Visual 1.1.0 §3.2 para Ferrúneos (`#A85E32`, `#F2B45B`, `#303A40`), Vigília de Véspera (`#9E3D2E`, `#E58A43`, `#494047`), Despertos de Orun (`#202A31`, `#81A7A0`, `#50565A`) e Independentes (`#AEB6B7`, `#D6C9A7`, `#3D4148`), com variações sutis por matéria em cartas independentes sem sugerir uma quarta facção.
- **Símbolos e proibição de emojis:** zero emojis ou ícones Unicode decorativos; todos os brasões, selos de raridade, marcadores táticos e a **seta curva de retorno** das Cartas Resposta são desenhados em SVG inline próprio (`src/components/GameIcons.tsx`).

## 2. Sistema de Artes das Cartas (Nano Banana + Vetorial Autoral)
- **Ativos gerados no build (6 peças-chave):**
  - Key art da tela inicial (`title_hollow_star`) com espaço negativo escuro à esquerda para legibilidade.
  - Superfície da arena de pedra esculpida (`arena_battle_board`).
  - Verso oficial das cartas (`card_back_hollow_star`).
  - Ilustrações dedicadas dos 3 Heróis Lendários: `Colosso da Bigorna` (#01), `Arauto da Cinza` (#14) e `Titã de Obsidiana` (#25).
- **Demais 60 cartas:** ilustrações vetoriais sombrias em camadas próprias em `src/components/CardArtwork.tsx` (com silhuetas e composições distintas para cada carta), **e** catálogo completo com 63 prompts individuais padronizados para geração com **Nano Banana (`gemini-3.1-flash-lite-image`)** em `src/data/cardArtPrompts.ts`.
- **Ateliê de Arte & Cache local:** `src/utils/artStorage.ts` armazena em `IndexedDB` qualquer arte gerada ou importada pelo jogador sem estourar o limite de `localStorage`.

## 3. Nota Técnica sobre Pool de Raridades (Doc Complementar §12.1)
- A tabela oficial do Documento Complementar §12.1 classifica como **Comuns** as cartas `05, 13, 18, 37, 38, 39, 41, 42, 44, 47, 48, 51, 54`.
- Nenhuma dessas 13 cartas pertence à pool de **Despertos de Orun** (`25–36, 59–60`), portanto os 3 espaços de arquétipo do *Pacote de Despertos de Orun* possuem 0 cartas Comuns elegíveis.
- **Solução preservando a tabela oficial:** sem alterar a raridade de nenhuma carta, quando o sorteio de um pacote ocorre numa pool sem cartas de certa raridade, os pesos exatos das raridades **disponíveis** naquela pool são usados proporcionalmente (para Orun: `25:14:5:1` entre Incomum, Rara, Épica e Lendária). Isso está exibido com transparência na tabela de probabilidades antes da compra.

## 4. Decks Iniciais (7 Decks — 30 cartas cada)
1. **Forja da Primeira Linha** (Ferrúneos + Independentes · Herói: Colosso da Bigorna).
2. **Guarda das Cinzas** (Vigília de Véspera + Independentes · Herói: Arauto da Cinza).
3. **Bastião de Orun** (Despertos de Orun + Independentes · Herói: Titã de Obsidiana).
4. **Senda Errante** (Híbrido Ferrúneos + Vigília + Independentes · Sem Herói).
5. **Miríades** *(Expansão · Experimental)* — `#51405F` / `#D2C4D9` / `#292630` · Herói: `Quimera das Muitas Formas` (#71).
6. **Companhia do Elo** *(Expansão · Experimental)* — `#365B59` / `#C99B59` / `#302B2B` · Herói: `Mestre dos Laços` (#78).
7. **Círculo da Seiva** *(Expansão · Experimental)* — `#31533D` / `#C78BA7` / `#26372D` · Herói: `Coração da Floresta` (#100).

## 5. Progresso das Ilustrações Pintadas (Catálogo de 126 Cartas)
- **Base (`#01–#63`):** `63/63` ilustrações pintadas finais integradas em `src/assets/images/`.
- **Expansão (`#64–#126`):** `6/63` ilustrações pintadas finais integradas (`#64`, `#71`, `#78`, `#80`, `#100`, `#102`); **`57` pendentes** marcadas como `pending_illustration` no `CARD_ART_MANIFEST`, com fallback vetorial provisório e prompts oficiais em `src/data/cardArtPrompts.ts`. Total geral: **`69/126` concluídas**.
- **Animações:** sempre aplicadas à carta inteira como objeto único; nunca animar partes internas ou sprites da ilustração.

