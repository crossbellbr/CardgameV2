# Expansão 126 Cartas — Miríades, Companhia do Elo e Círculo da Seiva

**Status de balanceamento:** **EXPERIMENTAL.** Os valores de ATK, raridades, decks iniciais e interações das cartas `#64–#126` ainda não passaram por bateria estatística longa de simulações competitivas nem playtest humano amplo.

---

## 1. Resumo da Integração

- **Cartas base (`#01–#63`):** preservadas integralmente (IDs, nomes, atributos, textos, *flavor texts*, mecânicas e as 63 ilustrações pintadas finais).
- **Novas cartas (`#64–#126`):** 63 cartas adicionadas em `src/data/expansionCards.ts` e unificadas em `CARDS` (`src/data/cards.ts`), elevando o catálogo oficial para **126 cartas**.
- **Novos arquétipos jogáveis (total: 6):**
  1. **Miríades** (`miriades`) — `#51405F` / `#D2C4D9` / `#292630` · Pool `#64–#77` · Parcela independente `#106–#112` · Herói `#71 Quimera das Muitas Formas`.
  2. **Companhia do Elo** (`companhia`) — `#365B59` / `#C99B59` / `#302B2B` · Pool `#78–#91` · Parcela independente `#113–#119` · Herói `#78 Mestre dos Laços`.
  3. **Círculo da Seiva** (`seiva`) — `#31533D` / `#C78BA7` / `#26372D` (pólen `#D9C98F`) · Pool `#92–#105` · Parcela independente `#120–#126` · Herói `#100 Coração da Floresta`.
- **Pool Independente:** `42` cartas (`21` originais + `21` novas `#106–#126`), **zero Heróis**, sem brasão de facção.
- **Distribuição total de raridades (126 cartas):** Comum `24`, Incomum `32`, Rara `39`, Épica `25`, Lendária `6` (máximo de cópias possuíveis: `120 × 2 + 6 × 1 = 246`).
- **Decks iniciais (7 totais):** adicionados `starter-miriades`, `starter-companhia` e `starter-seiva` (30 cartas cada, marcados como experimentais), preservando a escolha de 1 deck inicial no primeiro acesso e os demais gratuitos apenas para jogar.

---

## 2. Novas Mecânicas no Motor (`src/engine/engine.ts`)

1. **Transformações (Miríades e Seiva):**
   - Busca a forma evoluída na mão ou no deck (revela e embaralha o deck quando vinda do deck).
   - Substitui a carta-base na mesma coluna, enviando a anterior ao descarte **sem** disparar destruição, sacrifício, `#22 Pira de Cinzas` ou gatilhos de saída de campo da Companhia.
   - Herda `isReady`, `sawOpponentTurnStart`, `hasAttackedThisTurn`, equipamentos anexados e modificador persistente.
   - Transformar-se no Herói `#71 Quimera das Muitas Formas` abre a janela `hero_summon_initiated` (permitindo `#57 Passo de Fuligem`).
   - Formas evoluídas (`#68–#71`, `#98–#99`) podem ser invocadas normalmente sem bônus exclusivo de transformação.
   - Evento visual dedicado: `monster-transformed` (animação de carta inteira, sem animar partes internas da ilustração).
2. **Marcadores de Crescimento (Árvores Permanentes — Seiva):**
   - Árvores permanentes (`#102 Muda da Árvore-Mãe`, `#103 Bosque de Raízes Cruzadas`) usam `growthCounterMax = 3`, totalmente isolados dos marcadores de cinzas de `#22 Pira de Cinzas`.
   - `#121 Vagalume` e demais aceleradores **nunca** incrementam `#22 Pira de Cinzas`.
   - Destruir a árvore zera/remove seus marcadores.
3. **Saída de Campo (Companhia do Elo):**
   - Gatilhos (`#81`, `#86`, `#114`, `#118`, `#89 Assobio de Reunião`) disparam em destruição, sacrifício ou retorno à mão, e **nunca** em `Mover` ou `Transformar`.
   - `#63 Quebra-Rocha` agora passa pelo evento `effect_destroy_monster`, permitindo interceptação por `#91 Chamado de Volta` (retorna monstro à mão, envia equipamentos ao descarte, não incrementa `#22 Pira`, emite `card-returned`).
4. **Habilidades e Respostas:**
   - `#108 Cervo de Espelho` integrado à ação `USE_MONSTER_ABILITY` e ao botão inline da arena (junto a `#46 Raposa Astuta`).
   - 6 novas Cartas Resposta (`#76`, `#77`, `#90`, `#91`, `#104`, `#105`), todas reconhecidas pelo motor, pilha LIFO, UI (`swapCols` para `#76` e `#90`) e IA.

---

## 3. Economia, Pacotes e Ponto de Atenção (Seiva 4.º Espaço)

- Total de **8 pacotes**: Geral (`350`), Independente (`600`), Ferrúneos (`700`), Vigília (`700`), Orun (`700`), Miríades (`700`), Companhia do Elo (`700`) e Círculo da Seiva (`700`).
- **Redistribuição no 4.º espaço do Pacote Círculo da Seiva:** a parcela independente de Seiva (`#120–#126`) possui **0 cartas Épicas** (`2` Comuns, `2` Incomuns, `3` Raras, `0` Épicas, `0` Lendárias). Sem alterar a raridade oficial das cartas, os pesos `55:25:14` (soma `94`) são redistribuídos proporcionalmente em **`58,51%* / 26,60%* / 14,89%* / 0%* / 0%`**, com nota explícita exibida antes da compra (`poolNote`).

---

## 4. Estado das Ilustrações (`69/126` pintadas · `57` pendentes)

Foram produzidas e integradas **6 novas ilustrações pintadas (`3:4`, fantasia sombria estática)** nesta entrega:
- `#64 Filhote de Brumálio` — `src/assets/images/card_filhote_brumalio_1796473033998.jpg`
- `#71 Quimera das Muitas Formas` (Herói) — `src/assets/images/hero_quimera_muitas_formas_1796473036564.jpg`
- `#78 Mestre dos Laços` (Herói) — `src/assets/images/hero_mestre_lacos_1796473038295.jpg`
- `#80 Corcel de Luar` — `src/assets/images/card_corcel_luar_1796473041140.jpg`
- `#100 Coração da Floresta` (Herói) — `src/assets/images/hero_coracao_floresta_1796473042581.jpg`
- `#102 Muda da Árvore-Mãe` — `src/assets/images/card_muda_arvore_mae_1796473043071.jpg`

As demais **57 cartas da expansão** permanecem honestamente registradas como `pending_illustration` no `CARD_ART_MANIFEST`, com renderização vetorial geométrica provisória em `CardArtwork.tsx` e prompts prontos em `src/data/cardArtPrompts.ts`.

---

## 5. Pendências de Validação e Playtest

- **Balanceamento competitivo (experimental):** rodar simulações em massa (ex.: centenas de duelos IA×IA por pareamento) para calibrar taxa de vitória entre os 6 arquétipos e decks híbridos.
- **Playtest humano das novas janelas interativas:** testar manualmente cadeias de `#76`/`#77`/`#90`/`#91`/`#104`/`#105` em pilha LIFO múltipla, prompts encadeados de `#71 Quimera` e `#78 Mestre dos Laços`, e drag-and-drop de todas as 15 novas magias em resoluções desktop e mobile.
- **Conclusão visual:** gerar e integrar as **57 ilustrações pintadas pendentes** em lotes subsequentes.
