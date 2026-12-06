# DOCUMENTO COMPLEMENTAR 1.0.0
# Interface, Coleção e Progressão

> **Nota de sincronização (2026-12-06):** No build atual (*Estrela Oca — Duelo de Colunas*), a coleção e a economia foram expandidas para **126 cartas** (`246` cópias máx.), **7 decks iniciais** (escolha obrigatória de 1 no primeiro acesso + 700 Pontos), **8 pacotes** (Geral `350`, Independente `600` e 6 pacotes de arquétipo a `700`, com redistribuição explícita pré-compra em **Orun** e **Seiva**), **Jornada Roguelike** (`+100` Pontos idempotentes), **visualização ampliada da arte** na Coleção e save **`v3`** com migração sem perda (`v1 -> v2 -> v3`). Referência consolidada: `docs/REFERENCIA_ATUAL.md`.

**Projeto:** Estrela Oca — Duelo de Colunas  
**Data:** 05 de dezembro de 2026 (sincronizado em 06/12/2026)  
**Documento associado:** GDD 1.0.3 + Expansão 126  
**Função:** especificar a apresentação do jogo e a economia externa ao duelo.

## 1. Escopo e prioridade

Este documento define somente elementos necessários à interface, à coleção e à progressão. As regras de combate, os efeitos das cartas, os limites de deck e as condições de vitória são definidos pelo GDD 1.0.3 e não podem ser alterados por este documento.

O jogo é inicialmente desenvolvido para PC, com partidas contra IA local e salvamento local. Multiplayer online/PvP não faz parte do escopo confirmado da primeira versão.

# PARTE I — TABULEIRO E INTERFACE

## 2. Direção visual

A direção artística é fantasia sombria (Dark Fantasy). Texturas, molduras, iluminação, símbolos e ornamentos devem transmitir esse universo sem reduzir a legibilidade das cartas ou dos indicadores táticos.

A prioridade visual é: leitura do estado do jogo, identificação de cartas e zonas, compreensão de ações e, por último, ornamentação.

## 3. Estrutura do tabuleiro

Cada jogador possui quatro colunas. Cada coluna contém uma Zona de Monstro e uma Zona de Magia. O tabuleiro completo possui oito espaços por jogador e 16 espaços no total.

As quatro colunas dos jogadores devem ficar alinhadas, de modo que cada coluna tenha uma correspondência direta com a coluna adversária. A interface deve manter a identificação consistente das colunas 1 a 4.

## 4. Regras visuais das zonas

### 4.1 Zona de Monstro

- Comporta no máximo um Monstro.
- Deve permitir leitura da arte, nome, ATK e indicadores de estado relevantes.
- Deve identificar equipamentos anexados sem ocultar informações essenciais do Monstro.

### 4.2 Zona de Magia

- Deve receber destaque e espaço visual equivalentes à Zona de Monstro.
- Comporta no máximo uma carta que ocupe permanentemente a zona.
- Magias Instantâneas são exibidas durante ativação/resolução e depois seguem para o descarte; não permanecem ocupando a zona.
- Magias Permanentes que não sejam equipamentos ocupam a Zona de Magia da coluna indicada.
- Equipamentos com selo de permanente ficam anexados ao Monstro e também ocupam a Zona de Magia da coluna.

### 4.3 Equipamentos anexados

- Equipamentos comuns ficam visualmente vinculados abaixo ou parcialmente sobrepostos à carta do Monstro e não ocupam a Zona de Magia.
- Equipamentos com selo de permanente também ocupam a Zona de Magia da coluna correspondente.
- Todos os equipamentos anexados devem permanecer identificáveis e parcialmente visíveis.
- A interface deve representar a destruição dos equipamentos quando o Monstro sofre Mover, conforme o GDD. Trocar de Posição preserva os equipamentos.

## 5. Elementos de informação do jogador

### 5.1 Pontos de Vida

Exibir os PV atuais dos dois jogadores de forma persistente e legível. O valor inicial é 20.

### 5.2 Deck

Exibir o verso e a quantidade de cartas restantes. O conteúdo do Deck permanece oculto ao oponente. O próprio jogador pode consultar informações do seu Deck somente quando permitido pelas regras ou por efeitos.

### 5.3 Cemitério/Descarte

Exibir a quantidade de cartas e permitir consulta. O Descarte é público para ambos os jogadores.

### 5.4 Mão

Exibir as cartas do jogador ativo com informação suficiente para identificar nome, tipo, ATK quando aplicável e texto de efeito. A mão do oponente permanece oculta.

## 6. Indicadores de combate e estados

- O indicador de resposta/retaliação deve ser uma seta curva de retorno, comunicando que o ataque ou efeito está sendo respondido/devolvido.
- Estados das cartas devem ser identificáveis por símbolos, contornos ou marcadores claros; não depender exclusivamente de diferenças sutis de cor.
- A interface deve distinguir visualmente ataque, resposta, destruição, sacrifício, Mover e Trocar de Posição quando essas ações ocorrerem.
- Indicadores não podem cobrir nome, ATK ou informação necessária para decidir uma ação.

## 7. Cartas, molduras e raridade

As cartas devem manter proporção consistente e identidade visual comum. A arte e o conteúdo-base da carta devem ser independentes das molduras de raridade.

As molduras de raridade devem ser componentes reutilizáveis aplicados sobre a estrutura-base da carta, sem exigir uma arte completa diferente para cada raridade. A moldura identifica a raridade, mas não altera tipo, classe, arquétipo, ATK ou efeito.

A identidade visual dos arquétipos deve ser reconhecível:
- Ferrúneos: forja, metal, engenharia e artefatos.
- Vigília de Véspera: cinzas, fogo, fumaça, ruínas e sobrevivência.
- Despertos de Orun: pedra, obsidiana, ruínas antigas e forças ancestrais.

Cartas independentes não devem receber identidade visual que sugira uma quarta facção.

## 8. Requisitos funcionais da interface

A interface deve permitir:
- visualizar as 16 zonas do tabuleiro;
- identificar a coluna de cada carta;
- consultar cartas no campo e no Descarte;
- visualizar Deck, Descarte, mão e PV;
- reconhecer equipamentos anexados e permanentes que ocupam a Zona de Magia;
- selecionar manualmente ataques, Invocações, ações bônus, magias e Cartas Resposta;
- mostrar alvos legais e impedir ações ilegais;
- exibir a resolução de efeitos e a ordem das Cartas Resposta.

O layout deve ser responsivo a diferentes resoluções de PC, mantendo a proporção das cartas e a legibilidade. A referência de composição é uma tela horizontal 16:9; dimensões em pixels devem ser definidas durante a implementação, não tratadas como regra do jogo.

# PARTE II — COLEÇÃO E ECONOMIA DE PACOTES

## 9. Princípios da economia

A progressão usa um único saldo chamado **Pontos**. Os Pontos são uma moeda interna de progressão, separada das regras do duelo: não são mana, não são usados durante a partida e não alteram ações ou atributos.

Os Pontos são obtidos ao concluir partidas e pela conversão automática de cópias excedentes. Na primeira versão, não há compra de Pontos com dinheiro real nem venda direta de cartas individuais.

## 10. Catálogo e pools de aquisição

O catálogo-base contém 63 cartas, distribuídas assim:

| Pool | Cartas | Quantidade |
|---|---|---:|
| Ferrúneos | 01–12 e 55–56 | 14 |
| Vigília de Véspera | 13–24 e 57–58 | 14 |
| Despertos de Orun | 25–36 e 59–60 | 14 |
| Independentes | 37–54 e 61–63 | 21 |
| **Total** | **01–63** | **63** |

As Cartas Resposta 55–60 pertencem aos respectivos arquétipos. As Cartas Resposta 61–62 são independentes. A carta 63 também é independente. Cartas independentes podem entrar em qualquer deck e não constituem uma facção.

### 10.1 Parcelas independentes dos pacotes temáticos

Para preservar a identidade dos pacotes temáticos, as 21 cartas independentes são distribuídas em três parcelas de sete cartas, sem sobreposição. A carta continua sendo independente e pode ser usada em qualquer deck; a divisão limita apenas o pacote em que pode aparecer como carta independente garantida.

| Pacote temático | Cartas independentes da parcela |
|---|---|
| Ferrúneos | 37, 38, 39, 40, 49, 51, 61 |
| Vigília de Véspera | 41, 42, 43, 44, 50, 52, 53 |
| Despertos de Orun | 45, 46, 47, 48, 54, 62, 63 |

O Pacote Independente continua contendo todas as 21 cartas independentes.

## 11. Tipos e preços dos pacotes

Todos os pacotes contêm quatro cartas. Cada carta é sorteada individualmente, sem garantia de raridade mínima por pacote.

| Pacote | Composição | Preço |
|---|---|---:|
| Pacote Geral | 4 cartas de qualquer pool do catálogo | 350 Pontos |
| Pacote Independente | 4 cartas da pool independente completa | 600 Pontos |
| Pacote de Arquétipo | 3 cartas do arquétipo escolhido + 1 carta da parcela independente correspondente | 700 Pontos |

O Pacote Geral é a opção mais barata e menos direcionada. O Pacote Independente oferece acesso a toda a coleção independente. O Pacote de Arquétipo é a opção de maior direcionamento.

## 12. Raridades

A raridade é uma classificação de coleção e obtenção. Não é tipo de carta, classe, arquétipo ou medida automática de força. Ela não altera regras, atributos ou efeitos.

As cinco raridades são Comum, Incomum, Rara, Épica e Lendária. Os três Heróis são Lendários. Herói continua sendo uma classificação de personagem separada da raridade.

### 12.1 Raridade atribuída ao catálogo-base

| Raridade | Cartas |
|---|---|
| Comum | 05, 13, 18, 37, 38, 39, 41, 42, 44, 47, 48, 51, 54 |
| Incomum | 03, 06, 11, 16, 17, 20, 23, 26, 29, 31, 32, 33, 40, 43, 45, 46, 52, 56 |
| Rara | 02, 04, 07, 08, 09, 10, 12, 15, 19, 21, 28, 30, 34, 53, 61, 62 |
| Épica | 22, 24, 27, 35, 36, 49, 50, 55, 57, 58, 59, 60, 63 |
| Lendária | 01, 14, 25 |

A raridade é um metadado de coleção. Mudanças de balanceamento não alteram automaticamente a raridade; qualquer mudança de raridade deve ser registrada e aplicada de forma consistente.

### 12.2 Probabilidade por carta

Cada carta do pacote realiza seu próprio sorteio de raridade. Depois, uma carta elegível daquela raridade é selecionada uniformemente dentro da pool do espaço correspondente.

| Raridade | Pacote de Arquétipo — 3 espaços do arquétipo | Pacote Geral | Pacote Independente |
|---|---:|---:|---:|
| Comum | 55% | 85% | 55,56% |
| Incomum | 25% | 12% | 25,25% |
| Rara | 14% | 2,5% | 14,14% |
| Épica | 5% | 0,45% | 5,05% |
| Lendária | 1% | 0,05% | 0% |

No Pacote de Arquétipo, a carta independente garantida utiliza as mesmas proporções do Pacote Independente: 55,56% Comum, 25,25% Incomum, 14,14% Rara e 5,05% Épica. Não pode gerar Heróis.

O Pacote Independente não contém Heróis; por isso, a chance originalmente destinada à raridade Lendária é redistribuída proporcionalmente entre as quatro raridades disponíveis. As probabilidades são arredondadas a duas casas decimais e devem ser implementadas com pesos exatos 55:25:14:5, evitando erro acumulado de arredondamento.

O Pacote Geral utiliza o catálogo completo, incluindo os três Heróis Lendários. Não há raridade garantida. Não há sistema de pity ou garantia progressiva na versão inicial.

## 13. Recompensas por partida

Pontos são concedidos quando a partida termina por uma condição normal de vitória, derrota ou empate definida no GDD.

| Resultado | Recompensa |
|---|---:|
| Vitória | 100 Pontos |
| Empate | 60 Pontos |
| Derrota | 40 Pontos |

Partidas abandonadas, reiniciadas ou encerradas antes de uma condição oficial de término não concedem Pontos. A recompensa é fixa e não depende do arquétipo utilizado, da duração da partida ou da composição do deck.

## 14. Limites de coleção e duplicatas

O limite de coleção acompanha os limites de construção de deck:
- até duas cópias de cada carta não heroica;
- até uma cópia de cada Herói.

O limite de um Herói por deck continua sendo uma regra separada: o jogador pode possuir os três Heróis diferentes, mas só pode incluir um deles em cada deck.

Quando a aquisição ultrapassar o limite da coleção, a cópia excedente é convertida automaticamente em Pontos. A carta excedente não é adicionada à coleção e não há opção de mantê-la.

| Carta excedente | Conversão |
|---|---:|
| Comum | 15 Pontos |
| Incomum | 25 Pontos |
| Rara | 50 Pontos |
| Épica | 90 Pontos |
| Lendária não heroica | 150 Pontos |
| Herói | 300 Pontos |

A conversão de Herói substitui o valor de conversão Lendária. Cada Herói pode existir uma vez na coleção; possuir um Herói não impede possuir os outros dois.

A verificação ocorre carta por carta durante a abertura. Se o jogador já possuir duas cópias de uma carta não heroica, cada cópia adicional é convertida. Se uma abertura gerar mais cópias do que o limite, são mantidas apenas as cópias necessárias para completar o limite e o restante é convertido.

## 15. Ritmo de aquisição

Considerando somente vitórias e sem contar conversões:

| Pacote | Vitórias para acumular o preço |
|---|---:|
| Geral | 4 |
| Independente | 6 |
| Arquétipo | 7 |

Considerando somente derrotas, os valores equivalentes são 9, 15 e 18 partidas, respectivamente. Em uma taxa ilustrativa de 50% de vitórias e sem empates, a média é de 70 Pontos por partida; isso equivale a aproximadamente 5 partidas para o Pacote Geral, 9 para o Independente e 10 para o de Arquétipo. São estimativas matemáticas, não metas de duração.

## 16. Regras de integridade e implementação

- A moeda de progressão não pode ser utilizada durante o duelo.
- Os preços e recompensas são fixos na versão inicial.
- Eventos podem conceder Pontos adicionais somente se forem definidos como conteúdo específico; não alteram os valores-base.
- Não há compra de Pontos com dinheiro real nem venda direta de cartas na primeira versão.
- A abertura deve mostrar as quatro cartas, suas raridades e a conversão recebida por duplicatas.
- Antes da compra, a loja deve mostrar composição, preço e probabilidades de cada pacote.
- O sistema deve registrar aquisições e conversões no salvamento local para impedir duplicação de recompensas por reinicialização de uma abertura.

## 17. Estado de referência

- O tabuleiro tem 4 colunas por jogador, com Zona de Monstro e Zona de Magia em cada coluna.
- Monstros e Magias têm destaque visual equivalente; Magias Instantâneas não ocupam espaço permanente.
- Equipamentos comuns ficam anexados abaixo do Monstro; equipamentos com selo de permanente também ocupam a Zona de Magia.
- Deck e mão são ocultos ao oponente; Descarte é público.
- A economia usa Pontos, três tipos de pacotes, cinco raridades, recompensas por resultado e conversão automática de duplicatas.
- O GDD 1.0.3 prevalece para todas as regras do duelo.

---

**Fim do Documento Complementar 1.0.0.**
