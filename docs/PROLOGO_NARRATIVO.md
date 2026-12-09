# Prólogo Narrativo — Estrela Oca: Duelo de Colunas

Documentação oficial da sequência introdutória de abertura de **Estrela Oca — Duelo de Colunas**, implementada em `src/data/prologue.ts`, `src/components/PrologueIntro.tsx`, `src/data/assets.ts` e `src/utils/storage.ts`.

---

## 1. Princípios de Narração, Ritmo Manual e Apresentação

- **Perspectiva externa ao mundo:** toda a narração adota voz impessoal e externa, situando o jogador na queda da Estrela Oca sem criar personagem narrador nem introduzir falas.
- **Arauto da Cinza:** aparece exclusivamente como figura histórica conduzindo os sobreviventes da Vigília de Véspera na **Cena VI** e na frente de batalha da **Cena VIII** — sem falas, citações ou narração em primeira pessoa.
- **Avanço estritamente manual:** as cenas nunca trocam sozinhas. Cada cena permanece visível até o jogador clicar em **Próximo** (ou **Prosseguir** / **Voltar ao Menu** na Cena IX). Clicar sobre a imagem ou pressionar `Espaço`/`Enter` durante a escrita revela o texto completo da cena atual sem mudar de cena.
- **Contemplação + fala lenta:** cada cena inicia com uma pausa breve de contemplação visual pura (`1,8–2,0 s`) antes de o texto começar a ser escrito progressivamente caractere a caractere em cadência de fala lenta (`46 ms/caractere` com respirações naturais em pontuação).
- **Cena VII limpa de sobreposições:** as três ilustrações em fusão transparente não exibem texto ou selo sobre as imagens; os nomes **Miríades**, **Companhia do Elo** e **Círculo da Seiva** surgem integrados na própria linha de narração com sua tipografia (`Cinzel`) e cores oficiais.
- **Acessibilidade:** respeita `reducedMotion` e `prefers-reduced-motion`, exibindo a legenda completa instantaneamente e substituindo *fades* por cortes diretos. Permite voltar com **Anterior** / `ArrowLeft` ou pular a qualquer momento com **Pular prólogo** / `Esc`.

---

## 2. Roteiro Oficial, Ordem e Composição

| Ordem | ID | Título | Contemplação | Avanço | Composição |
| :---: | :---: | :--- | :---: | :---: | :--- |
| 1 | `cena-01` | **Antes da Queda** | 1,8 s | Manual (`Próximo`) | Panorâmica 16:9 exclusiva |
| 2 | `cena-02` | **A Queda** | 1,8 s | Manual (`Próximo`) | Panorâmica 16:9 exclusiva |
| 3 | `cena-03` | **O Mundo Marcado** | 1,8 s | Manual (`Próximo`) | Panorâmica 16:9 exclusiva |
| 4 | `cena-04` | **Despertos de Orun** | 1,8 s | Manual (`Próximo`) | Panorâmica 16:9 exclusiva |
| 5 | `cena-05` | **Os Ferrúneos** | 1,8 s | Manual (`Próximo`) | Panorâmica 16:9 exclusiva |
| 6 | `cena-06` | **Vigília de Véspera** | 1,8 s | Manual (`Próximo`) | Panorâmica 16:9 exclusiva |
| 7 | `cena-07` | **Os Outros Povos** | 2,0 s | Manual (`Próximo`) | Tríptico sem moldura nem texto sobre imagem |
| 8 | `cena-08` | **O Duelo de Colunas** | 1,8 s | Manual (`Próximo`) | Panorâmica 16:9 exclusiva |
| 9 | `cena-09` | **A Escolha** | 1,8 s | Manual (`Prosseguir`) | Panorâmica 16:9 exclusiva + CTA final |

### Textos finais por cena

1. **Cena I — Antes da Queda:**
   > Houve um tempo em que reinos antigos, florestas fechadas e cordilheiras intactas repousavam sob um único céu silencioso.
2. **Cena II — A Queda:**
   > Então a Estrela Oca rasgou o firmamento — um círculo de luz partida ao redor do vazio absoluto — e estilhaçou-se sobre a terra.
3. **Cena III — O Mundo Marcado:**
   > Seus fragmentos abriram cicatrizes que nunca fecharam. Onde a matéria estelar caiu, a pedra fendeu, as fronteiras da mata mudaram e o mundo antigo deixou de existir.
4. **Cena IV — Despertos de Orun:**
   > O tremor alcançou as raízes das montanhas e despertou os **Despertos de Orun** (`#81A7A0`): titãs de obsidiana e guardiões de basalto que reclamam a terra ferida como domínio próprio.
5. **Cena V — Os Ferrúneos:**
   > Entre galerias subterrâneas e bigornas monumentais, os **Ferrúneos** (`#F2B45B`) recolheram os fragmentos caídos para alimentar a Primeira Forja, moldando armaduras vivas e colossos de bronze.
6. **Cena VI — Vigília de Véspera:**
   > Nas planícies cobertas de cinza, os sobreviventes das ruínas uniram-se sob a **Vigília de Véspera** (`#E58A43`) — guiados na marcha noturna por figuras como o Arauto da Cinza, mantendo aceso o último abrigo.
7. **Cena VII — Os Outros Povos:**
   > Além das cinzas e da forja, outras forças moldaram seu destino na disputa pelo mundo: **Miríades** (`#D2C4D9`), **Companhia do Elo** (`#C99B59`) e **Círculo da Seiva** (`#C78BA7`).
8. **Cena VIII — O Duelo de Colunas:**
   > Sem um poder capaz de reconciliar tantos caminhos, povos e feras colidem em frentes alinhadas — cada coluna disputada por sobrevivência e domínio.
9. **Cena IX — A Escolha:**
   > Os fragmentos da Estrela Oca ainda aguardam quem saiba empunhá-los. Antes da sua primeira batalha, decida quais forças responderão ao seu comando.

---

## 3. Inventário de Artes, Referências e Separação de Catálogo

Os recursos do prólogo ficam isolados em `PROLOGUE_GENERATED_ASSETS` e `PROLOGUE_ART_MANIFEST` (`src/data/assets.ts`), mantendo intactos `BUILTIN_CARD_ART` e `CARD_ART_MANIFEST` (**150 cartas**).

### Artes geradas exclusivas (8 cenas panorâmicas 16:9)

- `cena-01` → `/src/assets/images/prologue_world_before_1796834114858.jpg`
- `cena-02` → `/src/assets/images/prologue_hollow_starfall_1796834116678.jpg` *(referência: `title_hollow_star_1796445275422.jpg`)*
- `cena-03` → `/src/assets/images/prologue_scarred_world_1796834120346.jpg` *(referências: `title_hollow_star_1796445275422.jpg`, `#22 Pira de Cinzas`)*
- `cena-04` → `/src/assets/images/prologue_orun_awakening_1796834117866.jpg` *(referência: `#25 Titã de Obsidiana`)*
- `cena-05` → `/src/assets/images/prologue_first_forge_1796834121390.jpg` *(referências: `#01 Colosso da Bigorna`, `#02 Mestre da Forja`)*
- `cena-06` → `/src/assets/images/prologue_vigilia_survivors_1796834119517.jpg` *(referências: `#14 Arauto da Cinza`, `#22 Pira de Cinzas`)*
- `cena-08` → `/src/assets/images/prologue_factions_war_1796834695517.jpg` *(referências: `#01 Colosso da Bigorna`, `#14 Arauto da Cinza`, `#25 Titã de Obsidiana`)*
- `cena-09` → `/src/assets/images/prologue_the_choice_1796834695067.jpg` *(referências: `title_hollow_star_1796445275422.jpg`, `prologue_scarred_world_1796834120346.jpg`)*

### Artes oficiais integradas na Cena VII e slots reservados

- `cena-07` (**Tríptico sem moldura e sem texto sobre imagem**): integra `#71 Quimera das Muitas Formas` (`hero_quimera_muitas_formas_1796473036564.jpg`), `#78 Mestre dos Laços` (`hero_mestre_lacos_1796473038295.jpg`) e `#100 Coração da Floresta` (`hero_coracao_floresta_1796473042581.jpg`) lado a lado usando máscaras alfa graduais nas bordas, fundindo uma ilustração na outra sem moldura de carta nem textos sobrepostos.
- **Slots reservados pendentes:** `0` (todas as 9 cenas utilizam arquivos locais reais verificados em disco).

---

## 4. Persistência, Migração (`v5`) e Fluxos de Navegação

- **`SAVE_SCHEMA_VERSION = 5`** (`src/utils/storage.ts`): introduz o campo booleano `prologueSeen` em `SaveData`.
- **Primeiro acesso (`!prologueSeen && !onboardingCompleted`):** o aplicativo abre diretamente na tela `prologue` (`100dvh`, sem rolagem). Ao concluir ou pular, `markPrologueSeen` é gravado no save e o jogador avança para a Partida Guiada (`tutorialCompleted === false`) e, em seguida, para a escolha do deck inicial (`StarterOnboardingOverlay`).
- **Migração de salvamentos `v1`–`v4` para `v5`:**
  - Jogadores retornantes com `onboardingCompleted === true` ou com qualquer carta na coleção (`hasAnyOwnedCard === true`) migram automaticamente com `prologueSeen: true`, não sendo interrompidos na tela inicial.
  - Salvamentos realmente novos (`collection: {}` e `onboardingCompleted: false`) permanecem com `prologueSeen: false`.
- **Reexibição pelo menu:** o botão **Rever Prólogo** no rodapé de `TitleScreen` abre o prólogo em modo de repetição (`isReplayMode: true`), retornando ao menu ao concluir ou fechar sem alterar coleção, decks, pontos, histórico ou flags de onboarding.
- **Reinício de progresso:** `Configurações → Reiniciar progresso` gera um save limpo (`prologueSeen: false`, `tutorialCompleted: false`, `onboardingCompleted: false`) e retorna diretamente à abertura do prólogo.
