# Expansão 126 Cartas — Miríades, Companhia do Elo e Círculo da Seiva

**Status de balanceamento:** **EXPERIMENTAL.** Os valores de ATK, raridades, decks iniciais e interações das cartas `#64–#126` ainda não passaram por bateria estatística longa de simulações competitivas nem playtest humano amplo.

---

## 1. Resumo da Integração

- **Cartas base (`#01–#63`):** preservadas integralmente (IDs, nomes, atributos, textos, *flavor texts*, mecânicas e as 63 ilustrações pintadas finais).
- **Novas cartas (`#64–#150`):** 63 cartas originais da expansão (`#64–#126`) + 24 cartas do lote Arqueiros & Respostas (`#127–#150`) em `src/data/expansionCards.ts`, unificadas em `CARDS` (`src/data/cards.ts`), elevando o catálogo oficial para **150 cartas** (6 arquétipos × `18` + `42` independentes).
- **Novos arquétipos jogáveis (total: 6):**
  1. **Miríades** (`miriades`) — `#51405F` / `#D2C4D9` / `#292630` · Pool `#64–#77, #133, #134, #142, #147` (`18`) · Parcela independente `#106–#112` · Herói `#71 Quimera das Muitas Formas`.
  2. **Companhia do Elo** (`companhia`) — `#365B59` / `#C99B59` / `#302B2B` · Pool `#78–#91, #135, #136, #143, #148` (`18`) · Parcela independente `#113–#119` · Herói `#78 Mestre dos Laços`.
  3. **Círculo da Seiva** (`seiva`) — `#31533D` / `#C78BA7` / `#26372D` (pólen `#D9C98F`) · Pool `#92–#105, #137, #138, #144, #149` (`18`) · Parcela independente `#120–#126` · Herói `#100 Coração da Floresta`.
- **Pool Independente:** `42` cartas (`21` originais + `21` novas `#106–#126`), **zero Heróis**, sem brasão de facção.
- **Distribuição total de raridades (150 cartas):** Comum `30`, Incomum `44`, Rara `45`, Épica `25`, Lendária `6` (máximo de cópias possuíveis: `144 × 2 + 6 × 1 = 294`).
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
   - Gatilhos (`#81`, `#86`, `#101`, `#114`, `#118`, `#89 Assobio de Reunião`) disparam **apenas em destruição ou sacrifício**, e **nunca** em `Mover`, `Transformar` ou `Retornar`.
   - `#63 Quebra-Rocha` agora passa pelo evento `effect_destroy_monster`, permitindo interceptação por `#91 Chamado de Volta` (retorna Invocação à mão, envia equipamentos ao descarte, não incrementa `#22 Pira`, emite `card-returned`).
4. **Habilidades e Respostas:**
   - `#108 Cervo de Espelho` integrado à ação `USE_MONSTER_ABILITY` e ao botão inline da arena (junto a `#46 Raposa Astuta`).
   - 6 novas Cartas Resposta (`#76`, `#77`, `#90`, `#91`, `#104`, `#105`), todas reconhecidas pelo motor, pilha LIFO, UI (`swapCols` para `#76` e `#90`) e IA.

---

## 3. Economia, Pacotes e Ponto de Atenção (Seiva 4.º Espaço)

- Total de **8 pacotes**: Geral (`350`), Independente (`600`), Ferrúneos (`700`), Vigília (`700`), Orun (`700`), Miríades (`700`), Companhia do Elo (`700`) e Círculo da Seiva (`700`).
- **Redistribuição no 4.º espaço do Pacote Círculo da Seiva:** a parcela independente de Seiva (`#120–#126`) possui **0 cartas Épicas** (`2` Comuns, `2` Incomuns, `3` Raras, `0` Épicas, `0` Lendárias). Sem alterar a raridade oficial das cartas, os pesos `55:25:14` (soma `94`) são redistribuídos proporcionalmente em **`58,51%* / 26,60%* / 14,89%* / 0%* / 0%`**, com nota explícita exibida antes da compra (`poolNote`).

---

## 4. Estado das Ilustrações (`75/150` pintadas · `75` pendentes)

Foram produzidas e integradas **12 ilustrações pintadas (`3:4`, fantasia sombria estática)** da expansão em dois lotes (além das `63/63` da base):

**Lote 1 (`6` artes):**
- `#64 Filhote de Brumálio` — `src/assets/images/card_filhote_brumalio_1796473033998.jpg`
- `#71 Quimera das Muitas Formas` (Herói) — `src/assets/images/hero_quimera_muitas_formas_1796473036564.jpg`
- `#78 Mestre dos Laços` (Herói) — `src/assets/images/hero_mestre_lacos_1796473038295.jpg`
- `#80 Corcel de Luar` — `src/assets/images/card_corcel_luar_1796473041140.jpg`
- `#100 Coração da Floresta` (Herói) — `src/assets/images/hero_coracao_floresta_1796473042581.jpg`
- `#102 Muda da Árvore-Mãe` — `src/assets/images/card_muda_arvore_mae_1796473043071.jpg`

**Lote 2 — Frente 3 (`6` artes):**
- `#65 Filhote de Vidrálida` (Miríades) — `src/assets/images/card_filhote_vidralida_1796588203279.jpg` (`object-[50%_38%]`)
- `#68 Brumálio Tempestuoso` (Miríades) — `src/assets/images/card_brumalio_tempestuoso_1796588205453.jpg` (`object-[50%_24%]`)
- `#79 Domadora das Trilhas` (Companhia do Elo) — `src/assets/images/card_domadora_trilhas_1796588206585.jpg` (`object-[50%_26%]`)
- `#84 Grifo de Carga` (Companhia do Elo) — `src/assets/images/card_grifo_carga_1796588208631.jpg` (`object-[50%_40%]`)
- `#92 Botão de Orvalho` (Círculo da Seiva) — `src/assets/images/card_botao_orvalho_1796588210106.jpg` (`object-[50%_38%]`)
- `#103 Bosque de Raízes Cruzadas` (Círculo da Seiva) — `src/assets/images/card_bosque_raizes_1796588210983.jpg` (`object-[50%_46%]`)

As demais **75 cartas da expansão** (`51` de `#64–#126` + `24` de `#127–#150`) permanecem honestamente registradas como `pending_illustration` no `CARD_ART_MANIFEST`, com renderização vetorial geométrica provisória em `CardArtwork.tsx` e prompts prontos em `src/data/cardArtPrompts.ts`.

---

## 5. Pendências de Validação e Playtest

- **Balanceamento competitivo (experimental):** rodar simulações em massa (ex.: centenas de duelos IA×IA por pareamento) para calibrar taxa de vitória entre os 6 arquétipos e decks híbridos após os 11 nerfs de Orun e o lote `#127–#150`.
- **Playtest humano das novas janelas interativas:** testar manualmente cadeias de `#76`/`#77`/`#90`/`#91`/`#104`/`#105` e `#145–#150` em pilha LIFO múltipla, prompts encadeados de `#71 Quimera` e `#78 Mestre dos Laços`, e drag-and-drop de todas as magias (`#33`, `#139–#144`).
- **Divergência conhecida em `#116 Falcão-Correio`:** o texto oficial pede `"uma Magia"`, enquanto o filtro do motor (`engine.ts`) aceita `category === 'spell' || category === 'response'` (mantido inalterado na Frente 3).
- **Conclusão visual:** gerar e integrar as **75 ilustrações pintadas pendentes** em lotes subsequentes.

---

## 6. Sincronização com Frentes 1, 2, 3 e Atualização 150 (2026-12-07)

- **VFX e Heróis (Frentes 1–2):** todas as 3 novas facções têm paletas próprias em `vfxConfig.ts`, destaque de seleção por arquétipo, sequências exclusivas de Herói (`hero-quimera`, `hero-mestre`, `hero-coracao`) complementadas pela `summon-wave` expansiva e reação progressiva por distância (`frente2Logic.ts`).
- **Equipamento e reposicionamento:** `#117 Sela de Couro Lunar` classificada como *Passivo Contínuo* no `CardInspectModal` (sem botão manual falso) e exibida na escadinha `5:7.1` com voo em arco; `#108 Cervo de Espelho` transporta equipamentos anexados durante o voo FLIP de `Reposicionar`.
- **Apresentador híbrido:** `monster-transformed` é destacado no centro (`center`); `counter-added` (crescimento), `monsters-swapped` (*Reposicionar*) e `card-returned` (*Retornar*) aparecem no canto superior esquerdo (`side`) em fila FIFO.
- **Revisão editorial e palavras-chave (Frente 3):** 10 palavras-chave oficiais em `src/data/glossary.ts` com tooltips estilo Hearthstone (`KeywordText.tsx`), caixas adjacentes de definição, Glossário pesquisável no duelo e no Manual Tático, e nomenclatura canônica `Invocação — <Classe>` / `Reposicionar`.
- **Atualização 150 (`#127–#150` + Orun + Placas por Categoria):** classe `Arqueiro` (`#127–#138`, incl. par `#133 → #134`), 6 magias instantâneas de Arqueiro (`#139–#144`), 6 Cartas Resposta Raras (`#145–#150`), 11 nerfs obrigatórios de Orun (`#25–#34, #36`), retorno do pacote de Orun às odds padrão (`55/25/14/5/1%`) e placas de texto por categoria (`#12151A` / `#17232D` / `#2A191B`).
- **Modos e testes:** integrados às 18 estratégias do gerador de oponentes e à Jornada Roguelike de 5 estágios (`SAVE_SCHEMA_VERSION = 3`). Ver `docs/REFERENCIA_ATUAL.md`.
