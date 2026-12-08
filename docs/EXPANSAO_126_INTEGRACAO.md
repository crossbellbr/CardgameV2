# Expansão de Catálogo — Miríades, Companhia do Elo, Círculo da Seiva e Lote 150

**Data de sincronização:** 2026-12-08  
**Build:** 150 cartas · 6 arquétipos · 6 Heróis · **Save Schema `v4`** · **Acabamentos Ultra-Raros (UR)** · **Laboratório de Balanceamento v1.1.0** · **Loja 3D e Pouch Físico**.  
**Status de balanceamento:** **CONSOLIDADO E INSTRUMENTADO.** O catálogo completo de 150 cartas é auditado continuamente pelo **Laboratório de Balanceamento v1.1.0**, contando com baterias estatísticas Monte Carlo de duelos automatizados entre os 6 arquétipos e 18 estratégias de IA.

---

## 1. Resumo da Integração do Catálogo

- **Cartas base (`#01–#63`):** preservadas integralmente (IDs, nomes, atributos, textos oficiais, *flavor texts*, mecânicas e as 63 ilustrações pintadas finais).
- **Cartas da expansão (`#64–#150`):** 63 cartas originais da expansão (`#64–#126`) + 24 cartas do lote Arqueiros & Respostas (`#127–#150`) em `src/data/expansionCards.ts`, unificadas em `CARDS` (`src/data/cards.ts`), totalizando **150 cartas únicas** (6 arquétipos × `18` + `42` independentes).
- **Arquétipos jogáveis (6 facções completas):**
  1. **Ferrúneos** (`ferruneos`) — `#A85E32` / `#F2B45B` / `#303A40` · Pool `#01–#13, #127, #128, #139, #145` (`18`) · Herói `#01 Colosso da Bigorna`.
  2. **Vigília de Véspera** (`vigilia`) — `#9E3D2E` / `#E58A43` / `#494047` · Pool `#14–#24, #129, #130, #140, #146` (`18`) · Herói `#14 Arauto da Cinza`.
  3. **Despertos de Orun** (`orun`) — `#202A31` / `#81A7A0` / `#50565A` · Pool `#25–#36, #131, #132, #141, #150` (`18`) · Herói `#25 Titã de Obsidiana` *(11 nerfs aplicados)*.
  4. **Miríades** (`miriades`) — `#51405F` / `#D2C4D9` / `#292630` · Pool `#64–#77, #133, #134, #142, #147` (`18`) · Herói `#71 Quimera das Muitas Formas`.
  5. **Companhia do Elo** (`companhia`) — `#365B59` / `#C99B59` / `#302B2B` · Pool `#78–#91, #135, #136, #143, #148` (`18`) · Herói `#78 Mestre dos Laços`.
  6. **Círculo da Seiva** (`seiva`) — `#31533D` / `#C78BA7` / `#26372D` (pólen `#D9C98F`) · Pool `#92–#105, #137, #138, #144, #149` (`18`) · Herói `#100 Coração da Floresta`.
- **Cartas Independentes:** `42` cartas neutras (`21` originais + `21` expansão `#106–#126`), sem Heróis e sem brasão de facção.
- **Distribuição total de raridades (150 cartas):** Comum `30`, Incomum `44`, Rara `45`, Épica `25`, Lendária `6` (teto máximo de cópias: `294`).
- **Decks iniciais (7 totais):** `starter-ferruneos`, `starter-vigilia`, `starter-orun`, `starter-senda` (híbrido sem Herói), `starter-miriades`, `starter-companhia` e `starter-seiva` (30 cartas cada).

---

## 2. Mecânicas no Motor de Jogo (`src/engine/engine.ts`)

1. **Transformações (Miríades e Seiva):**
   - Busca no deck ou na mão a forma evoluída correspondente.
   - Substitui a forma menor na coluna sem disparar destruição, sacrifício nem gatilhos de saída de campo da Companhia.
   - Herda `isReady`, prontidão de ataque, equipamentos anexados e a pilha unificada de modificadores.
   - A transformação em `#71 Quimera das Muitas Formas` abre a janela oficial `hero_summon_initiated`.
   - Inclui o par de transformação de arqueiros: `#133 Arqueiro das Plumas Errantes → #134 Arqueiro da Forma Desperta`.
2. **Marcadores de Crescimento (`growth`) em Árvores Permanentes (Seiva):**
   - Gerenciados pelo motor desacoplado `src/engine/counters.ts` com limite `growthCounterMax = 3`.
   - Isolados de quaisquer outros tipos de contadores (como os marcadores `ash` de `#22 Pira de Cinzas`).
   - `#121 Vagalume de Raiz` e aceleradores semelhantes só afetam Árvores Permanentes e nunca alimentam a Pira de Cinzas.
3. **Saída de Campo (Companhia do Elo):**
   - Dispara exclusivamente quando a unidade deixa o campo por **destruição** ou **sacrifício**.
   - Movimentação, Transformação e Retorno à mão **não** disparam efeitos de saída de campo.
4. **Classe Arqueiro e Magias Instantâneas Dedicadas (`#127–#150`):**
   - 12 Arqueiros distribuídos entre as 6 facções (`#127–#138`).
   - 6 Magias Instantâneas de Arqueiro (`#139–#144`), utilizáveis apenas se o jogador controlar um Arqueiro do mesmo arquétipo no campo.
   - 6 Cartas Resposta Raras (`#145–#150`) integradas à pilha LIFO para respostas dinâmicas em combate e fases de ativação.

---

## 3. Acabamentos Ultra-Raros (UR) na Expansão

- O sistema cosmético de acabamentos UR (`src/data/cardFinishes.ts`) cobre extensivamente os arquétipos da expansão:
  - **#71 Quimera das Muitas Formas:** contempla os 3 acabamentos (`prisma_estelar`, `gravura_astral`, `veu_cromatico`).
  - **#78 Mestre dos Laços:** contempla os 3 acabamentos.
  - **#100 Coração da Floresta:** contempla os 3 acabamentos.
  - Cartas icônicas da expansão (ex.: `#80 Corcel de Luar`, `#102 Muda da Árvore-Mãe`, `#103 Bosque de Raízes Cruzadas`) possuem tratamentos UR exclusivos.
- Cada acabamento possui renderização dedicada em SVG sem qualquer impacto nas regras ou integridade competitiva.

---

## 4. Instrumentação Analítica no Laboratório de Balanceamento

- A expansão conta agora com uma suíte de simulações Monte Carlo no **Laboratório de Balanceamento v1.1.0**:
  - **Auditoria de Arquétipos:** calcula matrizes 6×6 de taxa de vitória entre os arquétipos da base e da expansão.
  - **Testes de Cenários Dedicados:** cenários pré-configurados testam transformações de Miríades, crescimento de Seiva e sinergias de saída de campo de Companhia sob estresse.
  - **Overrides Dinâmicos:** parâmetros como o dano de #39 e #130 ou os bônus de #140 e #144 podem ser ajustados no laboratório para aferição de curvas de equilíbrio sem necessidade de refatoração do motor.
