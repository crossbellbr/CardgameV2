# Catálogo Mestre de Cartas — Invocações e Palavras-chave

**Versão:** 0.1 — proposta de revisão 
**Data:** 06 de dezembro de 2026 
**Escopo:** proposta de nomenclatura e redação para as 126 cartas do catálogo. 
**Status:** RASCUNHO PARA APROVAÇÃO DO USUÁRIO. Esta revisão não autoriza alterações no motor, balanceamento ou regras do jogo.

## Como usar este catálogo

- Cada ID aparece uma única vez. Os IDs são estáveis e não devem ser reutilizados.
- As cartas 1–63 vieram do catálogo-base; suas raridades foram incorporadas aqui a partir da tabela de raridade aprovada no Documento Complementar anterior.
- As cartas 64–126 já traziam raridade nos registros originais.
- Cartas independentes continuam neutras mesmo quando pertencem à parcela de um pacote temático. A divisão de parcelas está no Documento de Interface e Progressão.
- Este catálogo preserva o conteúdo do documento-base de referência. O texto revisado ainda não foi aprovado nem implementado; a versão atual do repositório deve ser conferida antes da implementação. Consulte `Estado_Implementacao_Repositorio_v1_0_0.md`.


## Nomenclatura e palavras-chave — proposta para aprovação

**Invocação** é a categoria das cartas que entram na antiga Zona de Monstro. A zona passa a chamar-se **Zona de Invocação**. **Monstro permanece como uma classe**, ao lado de Guerreiro, Mago, Guardião e Ladino. Portanto, a linha de tipo deve ser lida como “Invocação — Monstro”, “Invocação — Guerreiro” e assim por diante. Magias e Cartas Resposta não possuem classe.

**Invocação Normal** e **Invocação Especial** são procedimentos de entrada em campo, não categorias de carta. A Invocação Especial continua sendo uma entrada causada por efeito e não consome uma Invocação Normal.

### Palavras-chave propostas

| Palavra-chave | Explicação curta |
|---|---|
| **Mover** | Desloca uma Invocação para uma Zona de Invocação vazia. O Mover voluntário ocorre na própria Fase de Ação, para uma coluna adjacente, e consome a ação bônus. O Mover por efeito segue o destino e as restrições do efeito e não consome a ação bônus. Ambos destroem os Equipamentos anexados e removem todos os modificadores de ATK, positivos ou negativos. Colunas 1 e 4 não são adjacentes. |
| **Trocar de Posição** | Troca os espaços de duas Invocações aliadas que já estejam em campo. Não consome ação bônus, não destrói Equipamentos e preserva os modificadores de ATK. |
| **Sacrificar** | Retira uma Invocação do campo e a envia ao descarte de seu dono. Não é Destruir. O sacrifício voluntário para comprar exige que a Invocação tenha permanecido durante um turno completo do adversário, consome a ação bônus e compra uma carta. Sacrifícios por efeito seguem o texto que os causa e não consomem a ação bônus, salvo indicação expressa. |
| **Destruir** | Remove uma carta do campo e a envia ao descarte de seu dono. Não é Sacrificar. Quando uma Invocação equipada é destruída, seus Equipamentos também vão ao descarte, salvo exceção expressa. Destruir uma Magia ou Equipamento não destrói automaticamente a Invocação equipada. |
| **Equipar** | Anexa um Equipamento a uma Invocação válida. Equipamentos comuns ficam anexados e não ocupam a Zona de Magia. Equipamentos com Selo de Permanente também ocupam a Zona de Magia da coluna. Mover destrói os Equipamentos anexados; Trocar de Posição os preserva. |
| **Transformar** | Substitui uma Invocação por sua forma correspondente. A forma anterior vai ao descarte sem ser destruída ou sacrificada e sem acionar gatilhos de saída. A forma resultante ocupa a mesma coluna e herda o estado de preparação, registros de ataque, Equipamentos e modificadores persistentes, conforme a regra de Transformação do motor. Transformar não é, por si só, Invocação Normal ou Especial. |
| **Crescimento** | Sistema de marcadores usado por determinadas Magias Permanentes. Cada carta informa limite e efeitos liberados. Os marcadores de Crescimento não se confundem com marcadores de Cinza ou outros marcadores. |
| **Retornar à mão** | Devolve uma carta à mão de seu dono. Quando uma Invocação retorna à mão, seus Equipamentos anexados vão ao descarte normalmente, salvo exceção expressa. |

### Termos que não são palavras-chave

Herói; classe; Magia Instantânea; Magia Permanente; Equipamento; Carta Resposta; Modificador de ATK; fases do turno; expressões de tempo como “Ao entrar em campo”, “uma vez por turno”, “até o fim do turno” e “próximo combate”; Invocação Normal e Invocação Especial.

### Regras editoriais desta versão

1. A palavra “Invocação” nomeia a categoria. “Monstro” permanece quando nomeia a classe.
2. A antiga Zona de Monstro passa a ser Zona de Invocação. Zona de Magia permanece.
3. As palavras-chave centralizam regras universais. Alvos, condições, custos, limites, duração, exceções e consequências específicas continuam descritos em cada carta.
4. O catálogo é uma proposta de texto para revisão. Não autoriza alterar o motor, os valores, o balanceamento ou a resolução dos efeitos.
5. As palavras destacadas devem oferecer explicação por mouse, foco de teclado e toque. A inspeção continua exibindo o texto integral.

---

## Índice do catálogo

| Grupo | IDs | Quantidade |
|---|---|---:|
| Ferrúneos | 001–012, 055–056 | 14 |
| Vigília de Véspera | 013–024, 057–058 | 14 |
| Despertos de Orun | 025–036, 059–060 | 14 |
| Miríades | 064–077 | 14 |
| Companhia do Elo | 078–091 | 14 |
| Círculo da Seiva | 092–105 | 14 |
| Independentes | 037–054, 061–063, 106–126 | 42 |
| **Total** | **001–126** | **126** |

---

## Ferrúneos

### 001 — Colosso da Bigorna

- **Raridade:** Lendária
- **Arquétipo:** Ferrúneos  | **Classe:** Guardião  | **Tipo:** Invocação | **ATK base:** 7 | **Papel:** Herói
- **Efeito de entrada:** quando esta carta entrar em campo, seu invocador pode procurar no próprio deck uma Magia Permanente de Ferrúneos que seja equipamento comum (Lâmina Rubra ou Placa de Têmpera) e equipá-la nesta Invocação. Revele a carta escolhida e embaralhe o deck. Se não houver equipamento válido no deck, nada acontece. Esta busca/equipagem não ocupa a Zona de Magia.
- **Contrapartida:** enquanto esta carta permanecer em campo, seu controlador não pode realizar **Mover voluntário** nem controlar efeitos que realizem **Mover** em qualquer Invocação aliada, inclusive nesta própria carta. **Trocar de Posição** continua permitido. A restrição termina quando esta carta sai do campo.

### 002 — Mestre da Forja

- **Raridade:** Rara
- **Arquétipo:** Ferrúneos  | **Classe:** Guerreiro  | **Tipo:** Invocação | **ATK base:** 5
- **Efeito de entrada:** Ao entrar em campo, adiciona à mão uma Magia Permanente de Ferrúneos do próprio deck, se houver, e embaralha o deck.

### 003 — Martelo de Escória

- **Raridade:** Incomum
- **Arquétipo:** Ferrúneos  | **Classe:** Guerreiro  | **Tipo:** Invocação | **ATK base:** 3
- **Efeito obrigatório:** no início da Fase de Ação de seu controlador, se esta carta não tiver modificador persistente de ATK ativo, recebe +2 ATK até o fim do turno. O bônus ocupa o modificador persistente único.

### 004 — Sentinela de Aço

- **Raridade:** Rara
- **Arquétipo:** Ferrúneos  | **Classe:** Guardião  | **Tipo:** Invocação | **ATK base:** 5
- **Efeito contínuo:** enquanto houver uma Magia Permanente aliada na mesma coluna, incluindo equipamento vinculado que seja Magia Permanente, esta carta não pode ser alvo de efeitos **Mover** controlados pelo oponente. A proteção não impede **Trocar de Posição**.

### 005 — Aprendiz da Bigorna

- **Raridade:** Comum
- **Arquétipo:** Ferrúneos  | **Classe:** Guerreiro  | **Tipo:** Invocação | **ATK base:** 2
- **Efeito:** quando esta carta for sacrificada para a compra voluntária, seu controlador pode causar 1 PV de dano direto ao oponente.

### 006 — Operário Fundidor

- **Raridade:** Incomum
- **Arquétipo:** Ferrúneos  | **Classe:** Guardião  | **Tipo:** Invocação | **ATK base:** 3
- **Efeito de entrada:** ao entrar em campo, se seu controlador controlar outra Invocação aliada de classe Guerreiro ou Guardião, recebe +2 ATK como modificador único.

### 007 — Lâmina Rubra

- **Raridade:** Rara
- **Arquétipo:** Ferrúneos  | **Tipo:** Magia Permanente / equipamento vinculado comum
- **Ativação:** durante a Fase de Ação, pode ser ativada da mão e equipada em uma Invocação aliada na mesma coluna. Por ser equipamento comum, não precisa de Zona de Magia vazia.
- **Efeito:** a Invocação equipada deve estar sem modificador persistente de ATK ativo; recebe +2 ATK como modificador único. Não pode ser equipada em uma Invocação que já tenha modificador persistente ativo. Como equipamento comum vinculado, fica abaixo da Invocação e não ocupa a Zona de Magia.

### 008 — Placa de Têmpera

- **Raridade:** Rara
- **Arquétipo:** Ferrúneos  | **Tipo:** Magia Permanente / equipamento vinculado comum
- **Ativação:** durante a Fase de Ação, pode ser ativada da mão e equipada em uma Invocação aliada na mesma coluna. Por ser equipamento comum, não precisa de Zona de Magia vazia.
- **Efeito:** quando a Invocação equipada perde um combate por ter ATK menor que o oponente, reduz em 1 (mínimo 0) a perda total de PV que seu controlador sofreria naquele combate, incluindo dano adicional explicitamente ligado ao mesmo ataque. A Invocação derrotada continua sendo **destruída** normalmente. Em empate, o efeito não se aplica porque nenhuma Invocação tem ATK menor. A redução acumula com outras fontes de prevenção de dano. 

### 009 — Fornalha da Linha

- **Raridade:** Rara
- **Arquétipo:** Ferrúneos  | **Tipo:** Magia Permanente que ocupa Zona de Magia
- **Efeito:** ocupa a Zona de Magia de uma coluna. Invocações aliadas invocadas naquela coluna recebem +1 ATK até o fim do turno em que forem invocadas. O bônus respeita o modificador único.

### 010 — Desmontar Peça

- **Raridade:** Rara
- **Arquétipo:** Ferrúneos  | **Tipo:** Magia Instantânea
- **Efeito:** **destrói** uma Magia Permanente no campo do oponente, incluindo equipamento vinculado. Se o oponente não controlar nenhuma Magia Permanente em campo, incluindo equipamentos vinculados, seu controlador compra uma carta.

### 011 — Reparo de Campo

- **Raridade:** Incomum
- **Arquétipo:** Ferrúneos  | **Tipo:** Magia Instantânea
- **Condição:** seu controlador deve controlar pelo menos uma Invocação aliada com equipamento anexado.
- **Efeito:** restaura 2 PV de seu controlador. Se ele controlar dois ou mais Invocações equipadas, restaura 3 PV em vez de 2. O total nunca ultrapassa 20 PV.

### 012 — Falha de Têmpera

- **Raridade:** Rara
- **Arquétipo:** Ferrúneos  | **Tipo:** Magia Instantânea
- **Alvo:** uma Invocação do oponente com modificador persistente de ATK ativo.
- **Efeito:** remove o modificador persistente de ATK atual daquele Invocação e suspende a fonte específica que o gerou para esse alvo até o fim do turno. A fonte não pode reaplicar o mesmo modificador ao mesmo alvo durante esse período. Não **destrói** equipamento, não remove modificadores exclusivos de combate e não remove outros efeitos da carta-fonte.

### 11.2 Vigília de Véspera — cartas 13 a 24

### 055 — Rebitagem de Emergência

- **Raridade:** Épica
- **Arquétipo:** Ferrúneos  | **Tipo:** Magia Instantânea — Carta Resposta
- **Gatilho:** quando um efeito controlado pelo adversário for realizar **Mover** sobre qualquer Invocação aliada sua, tenha ele equipamento vinculado ou não.
- **Efeito:** cancele somente o **Mover** aplicado à Invocação escolhida. ela permanece no espaço atual e conserva seus equipamentos e modificadores. Em seguida, essa Invocação recebe +2 ATK de combate em seu próximo combate ainda durante o turno atual. O bônus é aplicado somente naquele combate, não ocupa o espaço de modificador persistente e expira após o combate ou no fim do turno, o que ocorrer primeiro. Outros alvos ou efeitos independentes da mesma carta continuam a resolver.
- **Limite:** uma cópia deste nome por evento.

### 056 — Contrapeso da Forja

- **Raridade:** Incomum
- **Arquétipo:** Ferrúneos  | **Tipo:** Magia Instantânea — Carta Resposta
- **Gatilho:** quando uma Invocação adversária declarar ataque contra uma Invocação aliada sua que tenha pelo menos um equipamento vinculado.
- **Efeito:** para aquele combate, o ATK de combate da Invocação defensoraa recebe +2 apenas no cálculo do confronto e do dano aos PV. O bônus não se torna modificador persistente e termina imediatamente após o combate.
- **Limite:** uma cópia deste nome por ataque.

## Regras de construção aplicáveis

- Deck com exatamente 30 cartas.
- Máximo de duas cópias de cada carta não heroica.
- Máximo de um Herói no deck inteiro, mesmo quando o deck combina arquétipos.
- Somente Heróis podem ter ATK base igual ou superior a 7.
- Cartas deste arquétipo podem ser combinadas livremente com os demais arquétipos e com cartas independentes.
- Não existe custo de mana.

**Referência de origem:** Catálogo Mestre de Cartas v1.0.0 da Biblioteca. Este arquivo é uma proposta de revisão de nomenclatura e apresentação; as alterações ainda precisam ser comparadas com os dados atuais do repositório e aprovadas pelo usuário antes de implementação.


## Vigília de Véspera

### 013 — Espectro da Brasa

- **Raridade:** Comum
- **Arquétipo:** Vigília de Véspera  | **Classe:** Mago  | **Tipo:** Invocação | **ATK base:** 3
- **Efeito contínuo:** recebe +1 ATK por cada Zona de Invocação vazia nos dois campos, até o máximo de +3 ATK. O cálculo é atualizado automaticamente quando os espaços ocupados mudam e utiliza um único modificador de ATK.

### 014 — Arauto da Cinza

- **Raridade:** Lendária
- **Arquétipo:** Vigília de Véspera  | **Classe:** Guerreiro  | **Tipo:** Invocação | **ATK base:** 7 | **Papel:** Herói
- **Contrapartida:** enquanto permanecer na Zona de Invocação, no início da Fase Final de seu controlador, **destrói** uma Magia Permanente que ele controla, se houver. A contrapartida termina quando esta carta sai do campo.

### 015 — Cão de Fuligem

- **Raridade:** Rara
- **Arquétipo:** Vigília de Véspera  | **Classe:** Ladino  | **Tipo:** Invocação | **ATK base:** 4
- **Efeito de entrada:** ao entrar em campo, seu controlador pode realizar **Mover** com uma Invocação do oponente para uma coluna adjacente vazia do lado do oponente. 

### 016 — Piromante da Fenda

- **Raridade:** Incomum
- **Arquétipo:** Vigília de Véspera  | **Classe:** Mago  | **Tipo:** Invocação | **ATK base:** 3
- **Efeito:** no início da Fase de Ação de seu controlador, se o oponente tiver três ou mais cartas na mão, o oponente perde 1 PV.

### 017 — Rastreador de Brasas

- **Raridade:** Incomum
- **Arquétipo:** Vigília de Véspera  | **Classe:** Ladino  | **Tipo:** Invocação | **ATK base:** 3
- **Efeito:** depois que esta carta **destruir** uma Invocação adversária em combate, seu controlador pode realizar **Mover** com ela para uma Zona de Invocação aliada vazio.

### 018 — Vigia das Cinzas

- **Raridade:** Comum
- **Arquétipo:** Vigília de Véspera  | **Classe:** Guardião  | **Tipo:** Invocação | **ATK base:** 4
- **Efeito contínuo:** enquanto seu controlador não controlar nenhuma Magia Permanente em campo, esta carta recebe +1 ATK. Contam tanto as Magias Permanentes que ocupam zonas de magia quanto as Magias Permanentes anexadas como equipamentos comuns ou selados.

### 019 — Rajada Repulsora

- **Raridade:** Rara
- **Arquétipo:** Vigília de Véspera  | **Tipo:** Magia Instantânea
- **Efeito:** escolha uma Invocação do oponente e realize **Mover** com ela para uma Zona de Invocação vazia do próprio lado dele.

### 020 — Fagulha de Ruptura

- **Raridade:** Incomum
- **Arquétipo:** Vigília de Véspera  | **Tipo:** Magia Instantânea
- **Efeito:** se seu controlador controlar uma Invocação da classe Mago ou Ladino, o oponente perde 2 PV.

### 021 — Fumaça Cegante

- **Raridade:** Rara
- **Arquétipo:** Vigília de Véspera  | **Tipo:** Magia Instantânea
- **Alvo:** uma Invocação do oponente sem modificador persistente de ATK ativo.
- **Efeito:** aplica -2 ATK até o fim do turno como modificador persistente único. Se todos os Invocações adversárias tiverem um modificador persistente ativo, esta carta não pode ser ativada.

### 022 — Pira de Cinzas

- **Raridade:** Épica
- **Arquétipo:** Vigília de Véspera  | **Tipo:** Magia Permanente que ocupa Zona de Magia
- **Efeito:** toda vez que uma Invocação for **destruído** em qualquer coluna, coloque um marcador de Cinza nesta carta, até o máximo de três. Cada Invocação **destruída** conta separadamente, inclusive destruição por efeito; se duas Invocações forem destruídos no mesmo combate, são dois marcadores. Todas as destruições do mesmo lote simultâneo são contadas antes de verificar o limite. Quando o total alcançar ou ultrapassar três marcadores, envie esta carta ao descarte e o oponente perde 2 PV uma única vez. Marcadores excedentes do mesmo lote não geram uma segunda ativação.

### 023 — Vento de Brasa

- **Raridade:** Incomum
- **Arquétipo:** Vigília de Véspera  | **Tipo:** Magia Instantânea
- **Efeito:** permite **Trocar de Posição** entre duas Invocações aliadas ocupadas. 

### 024 — Extinção de Chamas

- **Raridade:** Épica
- **Arquétipo:** Vigília de Véspera  | **Tipo:** Magia Instantânea
- **Condição de ativação:** deve existir pelo menos uma Magia Permanente em Zona de Magia ou um equipamento vinculado em alguma coluna de qualquer campo.
- **Efeito:** escolha uma coluna que contenha pelo menos uma dessas cartas. **Destrua** todas as Magias Permanentes que ocupem a Zona de Magia dessa coluna nos dois campos e todos os equipamentos vinculados a Invocações nessa mesma coluna, dos dois lados. Invocações não são afetadas. Esta carta funciona como limpeza bilateral de uma coluna e pode **destruir** cartas do próprio controlador.

### 11.3 Despertos de Orun — cartas 25 a 36

### 057 — Passo de Fuligem

- **Raridade:** Épica
- **Arquétipo:** Vigília de Véspera  | **Tipo:** Magia Instantânea — Carta Resposta
- **Gatilho:** quando o adversário iniciar a invocação de uma Invocação que seja um Herói, desde que exista uma Zona de Invocação vazia e adjacente no mesmo lado que receberá a carta.
- **Efeito:** depois que a Invocação entrar em campo, realize **Mover** com ela para um espaço adjacente vazio do mesmo lado. A invocação não é anulada; efeitos de entrada ainda válidos resolvem depois da janela de Carta Resposta, considerando a posição final.
- **Limite:** uma cópia deste nome por invocação.

### 058 — Véu de Cinzas

- **Raridade:** Épica
- **Arquétipo:** Vigília de Véspera  | **Tipo:** Magia Instantânea — Carta Resposta
- **Gatilho:** quando uma Invocação adversária com ATK atual igual ou superior a 6 declarar ataque contra uma Invocação seu naquela coluna.
- **Efeito:** reduza em 3 o ATK de combate do atacante somente para aquele combate. Não cria nem substitui modificador persistente.
- **Limite:** uma cópia deste nome por ataque.

## Regras de construção aplicáveis

- Deck com exatamente 30 cartas.
- Máximo de duas cópias de cada carta não heroica.
- Máximo de um Herói no deck inteiro, mesmo quando o deck combina arquétipos.
- Somente Heróis podem ter ATK base igual ou superior a 7.
- Cartas deste arquétipo podem ser combinadas livremente com os demais arquétipos e com cartas independentes.
- Não existe custo de mana.

**Referência de origem:** Catálogo Mestre de Cartas v1.0.0 da Biblioteca. Este arquivo é uma proposta de revisão de nomenclatura e apresentação; as alterações ainda precisam ser comparadas com os dados atuais do repositório e aprovadas pelo usuário antes de implementação.


## Despertos de Orun

### 025 — Titã de Obsidiana

- **Raridade:** Lendária
- **Arquétipo:** Despertos de Orun  | **Classe:** Guardião  | **Tipo:** Invocação | **ATK base:** 8 | **Papel:** Herói
- **Contrapartida de entrada:** quando esta carta entrar em campo, seu invocador perde 2 PV. O oponente do invocador compra uma carta e, depois disso, pode invocar especialmente uma Invocação de sua própria mão com ATK base até 4 em um espaço vazio do próprio lado. essa Invocação especial não consome a invocação normal. Se não houver Invocação elegível ou espaço vazio, somente a invocação especial deixa de ocorrer; a perda de 2 PV do invocador e a compra do oponente ainda são resolvidas.
- **Contrapartida contínua:** removida (substituída pela compra do oponente na entrada).

### 026 — Golias Rúnico

- **Raridade:** Incomum
- **Arquétipo:** Despertos de Orun  | **Classe:** Guerreiro  | **Tipo:** Invocação | **ATK base:** 6
- **Contrapartida:** enquanto permanecer na Zona de Invocação, a Coluna 4 do lado de seu controlador não pode receber invocações normais ou especiais. A restrição termina quando esta carta sai do campo.

### 027 — Devorador de Pedra

- **Raridade:** Épica
- **Arquétipo:** Despertos de Orun  | **Classe:** Monstro  | **Tipo:** Invocação | **ATK base:** 6 | **Papel:** Unidade de elite
- **Efeito — Mandíbula de Ruína:** quando esta carta **destruir** uma Invocação adversária em combate e permanecer em campo após a resolução daquele combate, seu controlador pode **destruir** uma Magia Permanente controlada pelo adversário na mesma coluna do combate. O alvo pode ser uma Magia Permanente na Zona de Magia ou um equipamento vinculado a uma Invocação naquela coluna. O efeito é opcional. Se não houver alvo legal, nada acontece.

### 028 — Guardião do Monólito

- **Raridade:** Rara
- **Arquétipo:** Despertos de Orun  | **Classe:** Guardião  | **Tipo:** Invocação | **ATK base:** 5
- **Efeito contínuo:** enquanto esta carta permanecer na Zona de Invocação, Invocações aliadas dos Despertos de Orun em colunas imediatamente adjacentes à sua coluna recebem proteção de posição: o oponente não pode realizar **Mover por efeito** sobre eles. Colunas 1 e 4 não são adjacentes entre si; não existe adjacência circular. **Trocar de Posição** continua permitido.
- **Contrapartida:** o controlador não pode ativar uma Magia Permanente que ocupe a Zona de Magia da mesma coluna do Guardião. Equipamentos comuns que não ocupam a Zona de Magia continuam permitidos. A proteção e a restrição terminam quando esta carta sai do campo.

### 029 — Escavador de Rocha

- **Raridade:** Incomum
- **Arquétipo:** Despertos de Orun  | **Classe:** Guerreiro  | **Tipo:** Invocação | **ATK base:** 4
- **Efeito de entrada:** ao entrar em campo, se seu controlador controlar outra Invocação aliada dos Despertos de Orun com ATK base 5 ou mais, compra uma carta. A condição recompensa a presença de unidades pesadas do arquétipo e não exige que o deck contenha um segundo Herói.

### 030 — Baluarte de Basalto

- **Raridade:** Rara
- **Arquétipo:** Despertos de Orun  | **Classe:** Guardião  | **Tipo:** Invocação | **ATK base:** 4
- **Efeito contínuo:** enquanto permanecer em campo, efeitos do oponente não podem reduzir o ATK atual de Invocações aliadas dos Despertos de Orun com ATK base 6 ou mais. Isso inclui aplicar modificador negativo ou remover um modificador positivo. Não impede a limpeza de modificadores causada por **Mover**, nem altera ATK de combate temporário.

### 031 — Demolidor de Colunas

- **Raridade:** Incomum
- **Arquétipo:** Despertos de Orun  | **Classe:** Guerreiro  | **Tipo:** Invocação | **ATK base:** 4
- **Efeito:** quando esta carta atacar uma Invocação adversária com ATK atual igual ou superior a 5, recebe +2 ATK de combate somente naquele confronto. O bônus não ocupa o modificador persistente e termina após o combate.

### 032 — Arauto Sísmico

- **Raridade:** Incomum
- **Arquétipo:** Despertos de Orun  | **Classe:** Mago  | **Tipo:** Invocação | **ATK base:** 4
- **Efeito de entrada:** Ao entrar em campo, seu controlador pode **Trocar de Posição** entre duas Invocações aliadas ocupadas. Se não houver duas Invocações aliadas ocupadas, nada acontece.

### 033 — Tremor de Terra

- **Raridade:** Incomum
- **Arquétipo:** Despertos de Orun  | **Tipo:** Magia Instantânea
- **Efeito:** todas as Invocações em campo com ATK atual igual ou inferior a 3 recebem -1 ATK até o fim do turno, respeitando a regra do modificador único.

### 034 — Muralha de Pedra

- **Raridade:** Rara
- **Arquétipo:** Despertos de Orun  | **Tipo:** Magia Permanente / equipamento vinculado comum
- **Ativação:** durante a Fase de Ação, pode ser ativada da mão e equipada em uma Invocação aliada em qualquer coluna. Por ser equipamento comum, não precisa de Zona de Magia vazia.
- **Efeito:** uma única vez enquanto estiver anexada, quando a Invocação equipada seria **destruída** pelo resultado de um combate, **destrua** Muralha de Pedra em vez dele; a Invocação permanece em campo. Nenhuma perda de PV causada pela diferença de ATK ou por dano adicional explicitamente ligado àquele ataque é aplicada ao seu controlador. Efeitos independentes disparados pela destruição de outras cartas continuam a resolver. A Muralha é enviada ao descarte. 

### 035 — Oferenda de Rocha

- **Raridade:** Épica
- **Arquétipo:** Despertos de Orun  | **Tipo:** Magia Instantânea
- **Condição:** deve haver na mão do controlador um **Titã de Obsidiana** e uma Zona de Invocação vazia legal para invocá-lo.
- **Efeito:** ativada na Fase de Ação imediatamente antes da invocação do Titã de Obsidiana, cancela somente a perda de 2 PV que seria aplicada ao invocador pela contrapartida de entrada do Herói. O oponente do invocador ainda compra uma carta e, depois disso, pode invocar especialmente uma Invocação de sua própria mão com ATK base até 4 em um espaço vazio do próprio lado. essa Invocação especial não consome a invocação normal. Se não houver Invocação elegível ou espaço vazio, somente a invocação especial deixa de ocorrer; a compra do oponente ainda é resolvida. Oferenda de Rocha não cancela a compra nem a oportunidade de invocação especial concedida ao oponente. Afeta somente uma invocação do Titã de Obsidiana.

### 036 — Fratura Tectônica

- **Raridade:** Épica
- **Arquétipo:** Despertos de Orun  | **Tipo:** Magia Instantânea
- **Alvo:** uma Invocação do oponente com modificador positivo de ATK ativo.
- **Efeito:** escolha a Invocação e suspenda todos os seus modificadores positivos de ATK somente durante seu próximo combate neste turno. Os modificadores continuam anexados/registrados e voltam a valer após esse combate. Modificadores negativos permanecem ativos. Se a Invocação não participar de combate neste turno, nenhum modificador é removido; a suspensão expira no fim do turno.

### 11.4 Cartas independentes — cartas 37 a 54

### 059 — Lastro de Basalto

- **Raridade:** Épica
- **Arquétipo:** Despertos de Orun  | **Tipo:** Magia Instantânea — Carta Resposta
- **Gatilho:** quando um efeito adversário for aplicar um modificador negativo de ATK a uma Invocação aliada dos Despertos de Orun com ATK base 6 ou mais.
- **Efeito:** cancele somente a aplicação desse modificador negativo à Invocação escolhida. Os demais efeitos da carta continuam a resolver. Como contrapartida, o adversário ganha 2 PV, sem ultrapassar 20.
- **Limite:** uma cópia deste nome por evento.

### 060 — Juramento do Monólito

- **Raridade:** Épica
- **Arquétipo:** Despertos de Orun  | **Tipo:** Magia Instantânea — Carta Resposta
- **Gatilho:** quando um efeito adversário for realizar **Mover** sobre uma Invocação aliada dos Despertos de Orun com ATK base 6 ou mais, desde que exista outra Invocação aliada ocupado em uma coluna adjacente.
- **Efeito:** em vez do **Mover** indicado, realize **Trocar de Posição** entre a Invocação escolhida pelo efeito adversário e a Invocação aliada adjacente escolhida por você. Outros efeitos independentes da carta original continuam a resolver.
- **Limite:** uma cópia deste nome por evento.

## Regras de construção aplicáveis

- Deck com exatamente 30 cartas.
- Máximo de duas cópias de cada carta não heroica.
- Máximo de um Herói no deck inteiro, mesmo quando o deck combina arquétipos.
- Somente Heróis podem ter ATK base igual ou superior a 7.
- Cartas deste arquétipo podem ser combinadas livremente com os demais arquétipos e com cartas independentes.
- Não existe custo de mana.

**Referência de origem:** Catálogo Mestre de Cartas v1.0.0 da Biblioteca. Este arquivo é uma proposta de revisão de nomenclatura e apresentação; as alterações ainda precisam ser comparadas com os dados atuais do repositório e aprovadas pelo usuário antes de implementação.


## Miríades

### 064 — Filhote de Brumálio

- **ID/Código:** 64 / 64
- **Tipo:** Invocação  | **Classe:** Monstro| **ATK base:** 2 | **Raridade:** Comum
- **Herói:** Não
- **Efeito:** Depois que esta carta permanecer em campo durante um turno completo do adversário, no início da próxima Fase de Ação de seu controlador, ela pode transformá-la em **Brumálio Tempestuoso** da mão ou do deck. Se a forma vier do deck, revele-a e embaralhe o deck após a **transformação**.
- **Papel:** forma inicial resiliente; **transformação** por maturação simples.
- **Flavor text:** “Ele persegue as nuvens que fazem sombra sobre o ninho. Ainda não sabe que um dia poderá alcançá-las.”
- **Arte:** pequeno quadrúpede mítico de pelo espesso, orelhas grandes e pequenas marcas luminosas azul-violeta; aparência curiosa e simpática, em um ninho entre pedras altas. A forma grande correspondente deve repetir as mesmas marcas e o mesmo desenho das orelhas.

### 065 — Filhote de Vidrálida

- **ID/Código:** 65 / 65
- **Tipo:** Invocação  | **Classe:** Monstro| **ATK base:** 2 | **Raridade:** Comum
- **Herói:** Não
- **Efeito:** Uma vez por partida, quando outra Invocação aliada for **destruído** em combate enquanto esta carta estiver em campo, você pode transformá-la em **Vidrálida Prismática** da mão ou do deck. Se a forma vier do deck, revele-a e embaralhe o deck após a **transformação**.
- **Papel:** **transformação** provocada por perda; recompensa sobreviver a um combate desfavorável.
- **Flavor text:** “Quando a primeira voz amiga se cala, as pequenas placas de vidro começam a cantar.”
- **Arte:** pequena criatura semelhante a uma lontra ou lagarto arredondado, com placas translúcidas sobre o dorso e olhos expressivos; poucas facetas coloridas, sem aparência de cristal tecnológico.

### 066 — Pisco das Nuvens

- **ID/Código:** 66 / 66
- **Tipo:** Invocação  | **Classe:** Monstro| **ATK base:** 3 | **Raridade:** Incomum
- **Herói:** Não
- **Efeito:** Quando esta carta realizar **Mover voluntário** para uma coluna adjacente vazia do próprio lado, você pode transformá-la em **Grifo das Correntes** da mão ou do deck. Se a forma vier do deck, revele-a e embaralhe o deck após a **transformação**. A **transformação** acontece depois da resolução do **Mover**.
- **Papel:** **transformação** por mobilidade; incentiva uso consciente da ação bônus.
- **Flavor text:** “Ele nunca pousa no mesmo galho duas vezes. O céu parece guardar um caminho só para ele.”
- **Arte:** pequena ave de plumagem cinza-lilás, penacho curto e patas fortes, empoleirada em um galho inclinado acima de um vale enevoado.

### 067 — Cria de Quimera

- **ID/Código:** 67 / 67
- **Tipo:** Invocação  | **Classe:** Monstro| **ATK base:** 2 | **Raridade:** Rara
- **Herói:** Não
- **Efeito:** No início da sua Fase de Ação, se você controlar pelo menos dois outros Invocações aliadas e esta carta tiver permanecido em campo durante um turno completo do adversário, pode transformá-la em **Quimera das Muitas Formas** da mão ou do deck. Se a forma vier do deck, revele-a e embaralhe o deck após a **transformação**.
- **Papel:** forma inicial que exige cooperação de outras espécies.
- **Flavor text:** “Cada companheiro lhe ensinou um gesto, um som e uma maneira diferente de olhar o mundo.”
- **Arte:** criatura pequena com corpo felino arredondado, pequenas asas ainda fechadas e dois padrões discretos de escamas e penas; deve parecer uma única espécie jovem, não uma colagem de animais.

### 068 — Brumálio Tempestuoso

- **ID/Código:** 68 / 68
- **Tipo:** Invocação  | **Classe:** Monstro| **ATK base:** 5 | **Raridade:** Rara
- **Herói:** Não
- **Efeito:** Ao entrar em campo, se esta carta tiver sido colocada por **transformação**, recebe +1 ATK exclusivamente em seu próximo combate neste turno. Se for invocada normalmente, não recebe esse bônus.
- **Papel:** forma plena de força equilibrada; recompensa a **transformação** sem torná-la obrigatória.
- **Flavor text:** “A criatura que brincava com nuvens agora as conduz como uma matilha.”
- **Arte:** versão adulta e imponente do Filhote de Brumálio, quadrúpede colossal com a mesma pelagem e marcas, juba atravessada por correntes de vento e pequenas descargas elétricas naturais.

### 069 — Vidrálida Prismática

- **ID/Código:** 69 / 69
- **Tipo:** Invocação  | **Classe:** Monstro| **ATK base:** 5 | **Raridade:** Rara
- **Herói:** Não
- **Efeito:** Ao entrar em campo, se esta carta tiver sido colocada por **transformação**, remova um modificador negativo de ATK de uma Invocação aliada em coluna adjacente. Se for invocada normalmente, não aplica essa remoção.
- **Papel:** forma plena defensiva e de suporte.
- **Flavor text:** “A dor não quebrou suas placas. Ensinou cada uma delas a devolver a luz de um ângulo diferente.”
- **Arte:** versão adulta da Filhote de Vidrálida, corpo alongado e musculoso, placas translúcidas maiores e segmentadas, brilho interno sutil e olhos atentos; manter os mesmos padrões da forma pequena.

### 070 — Grifo das Correntes

- **ID/Código:** 70 / 70
- **Tipo:** Invocação  | **Classe:** Monstro| **ATK base:** 6 | **Raridade:** Épica
- **Herói:** Não
- **Efeito:** Ao entrar em campo, se esta carta tiver sido colocada por **transformação**, escolha uma Invocação adversária em coluna adjacente. Até o fim do turno, essa Invocação não pode realizar **Mover voluntário**. Se for invocada normalmente, não aplica essa restrição.
- **Papel:** forma plena de controle de posicionamento, com efeito curto e localizado.
- **Flavor text:** “O pisco que desviava das gotas aprendeu a dobrar o vento ao redor das montanhas.”
- **Arte:** grifo adulto de asas largas, plumagem cinza-lilás e garras fortes, em voo baixo entre correntes de vento; preservar penacho e desenho das penas do Pisco das Nuvens.

### 071 — Quimera das Muitas Formas

- **ID/Código:** 71 / 71
- **Tipo:** Invocação  | **Classe:** Monstro| **ATK base:** 7 | **Raridade:** Lendária
- **Herói:** Sim — único Herói de Miríades
- **Efeito:** Ao entrar em campo, escolha até duas Invocações adversárias. Cada escolhido recebe -1 ATK exclusivamente em seu próximo combate ainda neste turno. Se esta carta entrar por **transformação** de **Cria de Quimera**, seu controlador pode também **Trocar de Posição** entre duas Invocações aliadas em colunas adjacentes. A **transformação** não consome ação bônus.
- **Contrapartida:** quando esta carta entra em campo, o oponente ganha 2 PV, até o máximo de 20.
- **Papel:** Herói de controle e adaptação; forte impacto, mas concede recuperação ao adversário.
- **Flavor text:** “Não escolheu uma única natureza. Aprendeu a carregar todas sem pertencer inteiramente a nenhuma.”
- **Arte:** quimera majestosa, única e coerente, com anatomia felina, asas amplas e placas naturais de escamas; deve repetir claramente as marcas do filhote. Não criar três cabeças tradicionais nem copiar um grifo genérico.

### 072 — Arauto da Ninhada

- **ID/Código:** 72 / 72
- **Tipo:** Invocação  | **Classe:** Mago| **ATK base:** 3 | **Raridade:** Incomum
- **Herói:** Não
- **Efeito:** Ao entrar em campo, olhe as três cartas do topo do seu deck. Você pode revelar uma carta de Invocação de Miríades entre elas e adicioná-la à mão. Coloque as demais no fundo do deck em ordem aleatória. Se não houver Invocação de Miríades, devolva as três ao fundo em ordem aleatória.
- **Papel:** consistência e comunicação entre espécies.
- **Flavor text:** “Seu chamado atravessa tocas, penhascos e copas. Nem todos respondem, mas todos escutam.”
- **Arte:** criatura pequena e inteligente com plumas longas, focinho fino e adornos naturais de sementes; em uma formação rochosa observando diferentes criaturas ao longe.

### 073 — Guardião da Toca Alta

- **ID/Código:** 73 / 73
- **Tipo:** Invocação  | **Classe:** Guardião| **ATK base:** 4 | **Raridade:** Incomum
- **Herói:** Não
- **Efeito:** Enquanto você controlar outra Invocação Miríades com ATK base 3 ou menos em coluna adjacente, esta carta recebe +1 ATK apenas durante combates em que for defensora.
- **Papel:** proteger formas pequenas e criar espaço para a **transformação**.
- **Flavor text:** “Não protege a entrada por ser o maior. Protege porque conhece todos os que ainda precisam voltar.”
- **Arte:** criatura robusta de casco natural, juba de musgo e pequenos chifres curvos, posicionada diante de uma toca escavada em um penhasco.

### 074 — Refúgio das Muitas Peles

- **ID/Código:** 74 / 74
- **Tipo:** Magia Permanente | **Raridade:** Rara
- **Efeito:** Ocupa a Zona de Magia. Invocações de Miríades na mesma coluna com ATK base 3 ou menos recebem +1 ATK exclusivamente quando defendem. O bônus não se aplica a formas grandes nem se acumula com outra cópia desta carta na mesma coluna.
- **Papel:** proteção posicional das formas pequenas.
- **Flavor text:** “Há esconderijos que não aparecem nos mapas. Só se revelam a quem sabe pedir abrigo.”
- **Arte:** complexo de tocas naturais sob raízes e pedras, várias entradas discretas, pegadas de espécies diferentes e luz suave filtrada.

### 075 — Chamado da Forma

- **ID/Código:** 75 / 75
- **Tipo:** Magia Instantânea | **Raridade:** Rara
- **Efeito:** Escolha uma Invocação Miríades aliado cuja condição de **transformação** já tenha sido cumprida. Você pode transformá-lo imediatamente na forma correspondente da mão ou do deck. Se a forma vier do deck, revele-a e embaralhe o deck após a **transformação**. Só pode ser ativada uma vez por turno.
- **Papel:** acelerar uma **transformação** preparada; não ignora a condição impressa na forma pequena.
- **Flavor text:** “Um som conhecido basta para que aquilo que estava adormecido encontre o caminho de volta.”
- **Arte:** conjunto de rastros luminosos atravessando uma floresta escura e conectando silhuetas de pequenas criaturas a sombras maiores ao fundo.

### 076 — Reflexo da Ninhada

- **ID/Código:** 76 / 76
- **Tipo:** Magia Instantânea — Carta Resposta | **Raridade:** Épica
- **Gatilho:** quando o oponente declarar um ataque contra uma Invocação Miríades aliado com ATK base 3 ou menos.
- **Efeito:** se houver outra Invocação aliada em coluna adjacente, Troque de Posição entre o alvo do ataque e esse aliado. O ataque continua contra a Invocação que passar a ocupar a coluna atacada.
- **Limite:** uma cópia deste nome por ataque.
- **Papel:** defesa por cooperação entre espécies.
- **Flavor text:** “O primeiro se esconde. O segundo aparece. Nenhum dos dois enfrenta o perigo sozinho.”
- **Arte:** duas criaturas de espécies diferentes trocando de posição entre rochas e folhagens enquanto uma sombra de predador atravessa o espaço vazio.

### 077 — Metamorfose Repentina

- **ID/Código:** 77 / 77
- **Tipo:** Magia Instantânea — Carta Resposta | **Raridade:** Épica
- **Gatilho:** quando o oponente declarar um ataque contra uma Invocação Miríades aliado que possua uma forma grande correspondente.
- **Efeito:** transforme a Invocação atacada imediatamente em sua forma correspondente, usando a mão ou o deck. Esta resposta ignora a condição de **transformação** impressa na forma pequena. Se a forma vier do deck, revele-a e embaralhe o deck. A forma resultante recebe -1 ATK exclusivamente naquele combate. Se a forma for um Herói, sua contrapartida de entrada também se aplica.
- **Limite:** uma cópia deste nome por ataque.
- **Papel:** **transformação** de emergência; forte, mas com redução de ATK no combate que a provocou.
- **Flavor text:** “O medo não criou a fera. Apenas deixou de esconder aquilo que ela sempre foi.”
- **Arte:** sequência visual de silhueta pequena se expandindo em uma forma adulta, com fragmentos de pelo, penas e luz orgânica; sem dividir a ilustração em quadros.

---

## Regras de construção aplicáveis

- Deck com exatamente 30 cartas.
- Máximo de duas cópias de cada carta não heroica.
- Máximo de um Herói no deck inteiro, mesmo quando o deck combina arquétipos.
- Somente Heróis podem ter ATK base igual ou superior a 7.
- Cartas deste arquétipo podem ser combinadas livremente com os demais arquétipos e com cartas independentes.
- Não existe custo de mana.

**Referência de origem:** Catálogo Mestre de Cartas v1.0.0 da Biblioteca. Este arquivo é uma proposta de revisão de nomenclatura e apresentação; as alterações ainda precisam ser comparadas com os dados atuais do repositório e aprovadas pelo usuário antes de implementação.


## Companhia do Elo

### 078 — Mestre dos Laços

- **ID/Código:** 78 / 78
- **Tipo:** Invocação  | **Classe:** Guerreiro| **ATK base:** 7 | **Raridade:** Lendária
- **Herói:** Sim — único Herói da Companhia do Elo
- **Efeito:** Uma vez por turno, quando outra Invocação Companhia do Elo aliado entrar em campo, escolha um: ela recebe +1 ATK exclusivamente em seu próximo combate neste turno; ou você restaura 1 PV, até o máximo de 20. O efeito ocorre no máximo uma vez por turno, mesmo que vários companheiros entrem.
- **Contrapartida:** no início da Fase Final de seu controlador, se ele não controlar outra Invocação aliada além deste Herói, perde 2 PV.
- **Papel:** Herói de apoio; depende de companheiros e recompensa entradas coordenadas.
- **Flavor text:** “Nunca puxou uma rédea para obrigar. Aprendeu a esperar até que o outro escolhesse caminhar ao seu lado.”
- **Arte:** domador experiente em roupa de viagem gasta, postura tranquila, cercado por sinais de parceria com criaturas diferentes; sem pose de rei ou cavaleiro imperial.

### 079 — Domadora das Trilhas

- **ID/Código:** 79 / 79
- **Tipo:** Invocação  | **Classe:** Guerreiro| **ATK base:** 4 | **Raridade:** Rara
- **Herói:** Não
- **Efeito:** Ao entrar em campo, se você controlar outra Invocação Companhia do Elo em coluna adjacente, escolha um desses duas Invocações. ela recebe +1 ATK exclusivamente em seu próximo combate neste turno.
- **Papel:** iniciar cadeias de parceria e posicionamento.
- **Flavor text:** “Conhece cada curva da estrada porque aprendeu a percorrê-la no ritmo de quem a acompanha.”
- **Arte:** exploradora com capa curta, apito de osso e mapas presos ao cinto, caminhando ao lado de uma criatura de carga.

### 080 — Corcel de Luar

- **ID/Código:** 80 / 80
- **Tipo:** Invocação  | **Classe:** Monstro| **ATK base:** 5 | **Raridade:** Rara
- **Herói:** Não
- **Efeito:** Ao entrar em campo, escolha uma Invocação Companhia do Elo aliado em coluna adjacente. Até o início da sua próxima Fase de Ação, a Invocação escolhida não pode ser movido por efeitos controlados pelo oponente. Se não houver alvo adjacente, nenhum efeito adicional acontece.
- **Papel:** montaria protetora; concede estabilidade ao parceiro próximo.
- **Flavor text:** “Atravessa a noite sem deixar som de casco. Só quem confia sabe quando ele chegou.”
- **Arte:** montaria equina fantástica de pelagem escura, crina com reflexos perolados e arreios leves, sem armadura pesada.

### 081 — Coruja Mensageira

- **ID/Código:** 81 / 81
- **Tipo:** Invocação  | **Classe:** Monstro| **ATK base:** 2 | **Raridade:** Comum
- **Herói:** Não
- **Efeito:** Quando esta carta sair do campo por destruição ou **sacrifício**, você pode olhar a carta do topo do seu deck e escolher mantê-la no topo ou colocá-la no fundo.
- **Papel:** apoio barato que deixa informação quando parte.
- **Flavor text:** “Leva notícias sem compreender fronteiras. Por isso, às vezes, é a única que consegue atravessá-las.”
- **Arte:** coruja pequena com plumagem cinza e olhos âmbar, bolsa de mensagem minúscula presa por faixa de couro; expressão alerta.

### 082 — Cão de Rastro

- **ID/Código:** 82 / 82
- **Tipo:** Invocação  | **Classe:** Monstro| **ATK base:** 3 | **Raridade:** Comum
- **Herói:** Não
- **Efeito:** Ao entrar em campo, se você controlar outra Invocação aliada em coluna adjacente, revele a carta do topo do seu deck. Se for uma Invocação da classe Monstro, você pode adicioná-la à mão; caso contrário, devolva-a ao topo.
- **Papel:** consistência condicional e reconhecimento.
- **Flavor text:** “Segue rastros que desapareceram há dias. O segredo é que nunca procura apenas com o nariz.”
- **Arte:** cão fantástico de orelhas longas, focinho fino e marcas de poeira luminosa, farejando uma trilha entre pedras.

### 083 — Javali Couraçado

- **ID/Código:** 83 / 83
- **Tipo:** Invocação  | **Classe:** Guardião| **ATK base:** 5 | **Raridade:** Incomum
- **Herói:** Não
- **Efeito:** Quando esta carta for **destruída** em combate, reduza em 1 a perda total de PV que seu controlador sofreria naquele combate, até o mínimo de 0. Em seguida, uma Invocação Companhia do Elo aliado em coluna adjacente recebe +1 ATK exclusivamente em seu próximo combate neste turno, se houver.
- **Papel:** proteção no momento da perda; converte **sacrifício** em apoio.
- **Flavor text:** “A primeira investida encontra a couraça. A segunda encontra os companheiros já fora do caminho.”
- **Arte:** javali compacto e robusto com placas naturais sobre ombros e dorso, presas curvas e arreios reforçados, em posição defensiva.

### 084 — Grifo de Carga

- **ID/Código:** 84 / 84
- **Tipo:** Invocação  | **Classe:** Monstro| **ATK base:** 6 | **Raridade:** Épica
- **Herói:** Não
- **Efeito:** Uma vez por turno, quando outra Invocação Companhia do Elo aliado entrar em campo em coluna adjacente, você pode **Trocar de Posição** entre esta carta e essa Invocação. 
- **Papel:** mobilidade coordenada e reposicionamento sem gasto da ação voluntária.
- **Flavor text:** “Carrega suprimentos, feridos e promessas. Nunca pergunta qual deles pesa mais.”
- **Arte:** grifo de transporte com asas fortes, arreios de expedição e bolsas bem presas; anatomia nobre, mas funcional, não um animal de guerra genérico.

### 085 — Salamandra de Braseiro

- **ID/Código:** 85 / 85
- **Tipo:** Invocação  | **Classe:** Monstro| **ATK base:** 3 | **Raridade:** Incomum
- **Herói:** Não
- **Efeito:** Ao entrar em campo, se você controlar um Equipamento aliado, pode devolvê-lo à mão do seu dono. Se fizer isso, esta carta recebe +1 ATK exclusivamente em seu próximo combate neste turno.
- **Papel:** manutenção de equipamento e apoio a decks híbridos com Ferrúneos.
- **Flavor text:** “Dorme junto às fivelas aquecidas. Acorda quando alguém precisa consertar o que mantém a viagem de pé.”
- **Arte:** pequena salamandra de escamas avermelhadas, brilho interno suave, sentada sobre uma sela e ferramentas de viagem; sem fogo exagerado.

### 086 — Raposa de Sela

- **ID/Código:** 86 / 86
- **Tipo:** Invocação  | **Classe:** Monstro| **ATK base:** 2 | **Raridade:** Comum
- **Herói:** Não
- **Efeito:** Quando esta carta sair do campo por destruição ou **sacrifício**, escolha uma Invocação Companhia do Elo aliado em coluna adjacente. ela pode **mover**-se para a coluna que esta carta ocupava, se ela estiver vazia. Esse **Mover por efeito** não consome ação bônus.
- **Papel:** apoio barato que reorganiza a formação quando parte.
- **Flavor text:** “Pequena demais para carregar um viajante, esperta o bastante para nunca deixar um companheiro para trás.”
- **Arte:** raposa pequena com cauda larga, pequenas correias decorativas e uma bolsa leve, correndo entre pedras de estrada.

### 087 — Urso de Carga

- **ID/Código:** 87 / 87
- **Tipo:** Invocação  | **Classe:** Guardião| **ATK base:** 6 | **Raridade:** Rara
- **Herói:** Não
- **Efeito:** Ao entrar em campo, se você controlar outra Invocação Companhia do Elo em coluna adjacente, restaure 1 PV e esta carta recebe +1 ATK exclusivamente em seu próximo combate neste turno. Cada parte do efeito só resolve se sua condição for válida.
- **Papel:** corpo de apoio pesado, melhor quando acompanhado.
- **Flavor text:** “Carrega mais do que a carroça poderia. Recusa-se a partir enquanto alguém ainda estiver cansado.”
- **Arte:** urso enorme de pelo espesso, alforjes e armação de carga bem ajustada; expressão serena, força evidente sem aspecto agressivo.

### 088 — Pátio dos Companheiros

- **ID/Código:** 88 / 88
- **Tipo:** Magia Permanente | **Raridade:** Rara
- **Efeito:** Ocupa a Zona de Magia. Uma vez por turno, no início da sua Fase de Ação, se você controlar duas ou mais Invocações Companhia do Elo, escolha um deles. ela recebe +1 ATK exclusivamente em seu próximo combate neste turno.
- **Papel:** recompensa manter uma formação de companheiros.
- **Flavor text:** “Há sempre um lugar junto ao fogo para quem retorna da estrada.”
- **Arte:** pátio de descanso com postes de amarração vazios, selas penduradas, tigelas de água e várias pegadas de criaturas diferentes; sem personagens centralizados.

### 089 — Assobio de Reunião

- **ID/Código:** 89 / 89
- **Tipo:** Magia Instantânea | **Raridade:** Rara
- **Efeito:** Se uma Invocação Companhia do Elo aliado tiver saído do campo por destruição ou **sacrifício** neste turno e a coluna que ocupava estiver vazia, você pode invocar especialmente da mão uma Invocação Companhia do Elo com ATK base 3 ou menos nessa coluna. essa Invocação não consome Invocação Normal. Só pode ser ativada uma vez por turno.
- **Papel:** substituição e continuidade após a perda de um companheiro.
- **Flavor text:** “O chamado não ordena que voltem. Apenas lembra que o caminho continua aberto.”
- **Arte:** apito de madeira entalhado sobre um mapa de trilhas, com linhas de som discretas atravessando uma paisagem escura.

### 090 — Interposição Leal

- **ID/Código:** 90 / 90
- **Tipo:** Magia Instantânea — Carta Resposta | **Raridade:** Épica
- **Gatilho:** quando o oponente declarar ataque contra uma Invocação Companhia do Elo aliado.
- **Efeito:** se houver outra Invocação Companhia do Elo aliado em coluna adjacente, Troque de Posição entre o alvo do ataque e esse aliado. O ataque continua contra a Invocação que passar a ocupar a coluna atacada. Equipamentos e modificadores são preservados.
- **Limite:** uma cópia deste nome por ataque.
- **Papel:** defesa por parceria e posicionamento.
- **Flavor text:** “O companheiro não pergunta quem está em perigo. Apenas se coloca entre ele e o golpe.”
- **Arte:** criatura de carga atravessando o caminho de um golpe para proteger um viajante, composição com ação legível e sem gore.

### 091 — Chamado de Volta

- **ID/Código:** 91 / 91
- **Tipo:** Magia Instantânea — Carta Resposta | **Raridade:** Épica
- **Gatilho:** quando um efeito controlado pelo oponente for **destruir** uma Invocação Companhia do Elo aliado.
- **Efeito:** em vez de ser **destruído**, devolva a Invocação alvo à mão de seu dono. Equipamentos anexados a ele vão ao descarte normalmente. Outros alvos e efeitos independentes da carta original continuam a resolver.
- **Limite:** uma cópia deste nome por evento.
- **Papel:** retirar um companheiro de perigo, preservando a carta mas perdendo sua presença em campo.
- **Flavor text:** “Às vezes, proteger alguém é aceitar que ele precise partir antes de poder voltar.”
- **Arte:** viajante chamando uma criatura para longe de um perigo iminente; a criatura retorna em direção à mão estendida, sem efeito de teletransporte sci-fi.

---

## Regras de construção aplicáveis

- Deck com exatamente 30 cartas.
- Máximo de duas cópias de cada carta não heroica.
- Máximo de um Herói no deck inteiro, mesmo quando o deck combina arquétipos.
- Somente Heróis podem ter ATK base igual ou superior a 7.
- Cartas deste arquétipo podem ser combinadas livremente com os demais arquétipos e com cartas independentes.
- Não existe custo de mana.

**Referência de origem:** Catálogo Mestre de Cartas v1.0.0 da Biblioteca. Este arquivo é uma proposta de revisão de nomenclatura e apresentação; as alterações ainda precisam ser comparadas com os dados atuais do repositório e aprovadas pelo usuário antes de implementação.


## Círculo da Seiva

### 092 — Botão de Orvalho

- **ID/Código:** 92 / 92
- **Tipo:** Invocação  | **Classe:** Mago| **ATK base:** 2 | **Raridade:** Comum
- **Herói:** Não
- **Efeito:** Depois que esta carta permanecer em campo durante um turno completo do adversário, no início da próxima Fase de Ação de seu controlador, se ele controlar uma Árvore Permanente com pelo menos um marcador de **crescimento**, pode transformá-la em **Fada do Orvalho Desabrochado** da mão ou do deck. Se a forma vier do deck, revele-a e embaralhe o deck.
- **Papel:** fada em botão; florescimento condicionado à presença de uma árvore em desenvolvimento.
- **Flavor text:** “Ainda não abriu as pétalas. Mesmo assim, já sabe de onde vem a chuva.”
- **Arte:** pequena fada de corpo delicado que emerge parcialmente de um botão de flor translúcido, com asas ainda dobradas e gotas de orvalho.

### 093 — Fada de Broto Lunar

- **ID/Código:** 93 / 93
- **Tipo:** Invocação  | **Classe:** Mago| **ATK base:** 2 | **Raridade:** Comum
- **Herói:** Não
- **Efeito:** Quando uma Árvore Permanente aliada alcançar dois marcadores de **crescimento**, se esta carta estiver em campo, você pode transformá-la em **Dama da Lua em Flor** da mão ou do deck. Se a forma vier do deck, revele-a e embaralhe o deck.
- **Papel:** florescimento por desenvolvimento do ambiente.
- **Flavor text:** “Ela acompanha o **crescimento** das raízes. Quando a árvore alcança a lua, suas pétalas finalmente se abrem.”
- **Arte:** pequena fada de tons azul-lilás, escondida em uma flor fechada entre raízes; pequenas marcas prateadas lembram fases da lua.

### 094 — Guardiã do Pólen

- **ID/Código:** 94 / 94
- **Tipo:** Invocação  | **Classe:** Guardião| **ATK base:** 3 | **Raridade:** Incomum
- **Herói:** Não
- **Efeito:** Uma vez por turno, quando uma Árvore Permanente aliada receber um marcador de **crescimento**, esta carta recebe +1 ATK exclusivamente em seu próximo combate neste turno.
- **Papel:** converte **crescimento** do ambiente em pressão de combate.
- **Flavor text:** “Recolhe o pólen que cai das árvores antigas e o espalha onde a vida ainda hesita.”
- **Arte:** pequena guardiã alada com manto de pétalas secas, recipiente de pólen e asas translúcidas; postura vigilante, não infantil.

### 095 — Semeador de Raízes

- **ID/Código:** 95 / 95
- **Tipo:** Invocação  | **Classe:** Monstro| **ATK base:** 3 | **Raridade:** Incomum
- **Herói:** Não
- **Efeito:** Ao entrar em campo, olhe as quatro cartas do topo do seu deck. Você pode revelar uma Magia Permanente do Círculo da Seiva entre elas e adicioná-la à mão. Coloque as demais no fundo do deck em ordem aleatória. Se não encontrar uma, devolva todas ao fundo.
- **Papel:** encontrar árvores e preparar o motor de **crescimento**.
- **Flavor text:** “Não planta onde a terra é fácil. Planta onde alguém já desistiu de procurar vida.”
- **Arte:** criatura vegetal pequena, de mãos-raiz e bolsa de sementes, trabalhando em solo rachado onde nasce um broto verde.

### 096 — Musgo-Vivo

- **ID/Código:** 96 / 96
- **Tipo:** Invocação  | **Classe:** Guardião| **ATK base:** 4 | **Raridade:** Rara
- **Herói:** Não
- **Efeito:** Enquanto houver uma Árvore Permanente aliada na mesma coluna ou em coluna adjacente, esta carta não pode ser alvo de efeitos **Mover** controlados pelo oponente. **Trocar de Posição** continua permitido.
- **Papel:** guardião de posições próximas às árvores.
- **Flavor text:** “Parece apenas uma pedra coberta de musgo, até que alguém tenta arrancar a raiz que ela protege.”
- **Arte:** criatura baixa e larga, coberta de musgo e pequenas folhas, com rosto discreto entre raízes e pedras; silhueta claramente viva.

### 097 — Ent de Casca Nova

- **ID/Código:** 97 / 97
- **Tipo:** Invocação  | **Classe:** Guardião| **ATK base:** 5 | **Raridade:** Rara
- **Herói:** Não
- **Efeito:** Enquanto você controlar uma Árvore Permanente com dois ou mais marcadores de **crescimento** em coluna adjacente, esta carta recebe +1 ATK. Se controlar uma Árvore Permanente com três marcadores de **crescimento** em coluna adjacente, recebe +2 ATK no total em vez de +1. O bônus é contínuo e não acumula com outra cópia deste efeito.
- **Papel:** unidade pesada que depende de árvores maduras.
- **Flavor text:** “Sua casca ainda é jovem. As raízes, porém, lembram florestas que já não existem.”
- **Arte:** guardião arbóreo de porte médio, casca recente, raízes fortes e brotos nos ombros; aparenta força em **crescimento**, não um ancião completo.

### 098 — Fada do Orvalho Desabrochado

- **ID/Código:** 98 / 98
- **Tipo:** Invocação  | **Classe:** Mago| **ATK base:** 4 | **Raridade:** Rara
- **Herói:** Não
- **Efeito:** Ao entrar em campo, se esta carta tiver sido colocada por **transformação**, restaure 1 PV para cada Árvore Permanente aliada com dois ou mais marcadores de **crescimento**, até o máximo de 2 PV e sem ultrapassar 20. Se for invocada normalmente, restaure apenas 1 PV se você controlar uma Árvore Permanente.
- **Papel:** forma florescida de suporte e recuperação.
- **Flavor text:** “O botão que guardava uma gota tornou-se a flor que devolve a chuva à terra.”
- **Arte:** forma adulta do Botão de Orvalho, fada com asas de pétalas translúcidas abertas, gotas luminosas e marcas idênticas à forma pequena.

### 099 — Dama da Lua em Flor

- **ID/Código:** 99 / 99
- **Tipo:** Invocação  | **Classe:** Mago| **ATK base:** 5 | **Raridade:** Épica
- **Herói:** Não
- **Efeito:** Ao entrar em campo, se esta carta tiver sido colocada por **transformação**, escolha uma Invocação adversária. ela recebe -1 ATK exclusivamente em seu próximo combate neste turno. Se for invocada normalmente, o efeito só pode escolher uma Invocação adversária na mesma coluna.
- **Papel:** forma florescida de controle e enfraquecimento.
- **Flavor text:** “Quando a flor se abre sob a lua, até as criaturas mais ferozes lembram que também podem dormir.”
- **Arte:** forma adulta da Fada de Broto Lunar, com pétalas largas em camadas, asas em forma de folhas lunares e brilho frio; preservar sinais da forma pequena.

### 100 — Coração da Floresta

- **ID/Código:** 100 / 100
- **Tipo:** Invocação  | **Classe:** Guardião| **ATK base:** 7 | **Raridade:** Lendária
- **Herói:** Sim — único Herói do Círculo da Seiva
- **Efeito:** Ao entrar em campo, coloque um marcador de **crescimento** em cada Árvore Permanente aliada que ainda não tenha alcançado seu limite. Em seguida, escolha uma coluna; até o fim do turno, Invocações aliadas do Círculo da Seiva nessa coluna recebem +1 ATK exclusivamente em seus combates.
- **Contrapartida:** quando esta carta entra em campo, o oponente ganha 2 PV, até o máximo de 20.
- **Papel:** Herói que acelera o ecossistema e cria uma janela de força.
- **Flavor text:** “Não é a árvore mais antiga. É a lembrança viva de que a floresta ainda pode começar outra vez.”
- **Arte:** entidade arbórea monumental com tronco semelhante a um coração lenhoso, copa viva e raízes que se espalham pelo solo; flores discretas entre casca antiga, escala majestosa.

### 101 — Guardião das Sementes

- **ID/Código:** 101 / 101
- **Tipo:** Invocação  | **Classe:** Guardião| **ATK base:** 4 | **Raridade:** Incomum
- **Herói:** Não
- **Efeito:** Quando esta carta sair do campo por destruição ou **sacrifício**, coloque um marcador de **crescimento** em uma Árvore Permanente aliada que ainda não tenha alcançado seu limite, se houver.
- **Papel:** converte a própria perda em **crescimento** para o campo.
- **Flavor text:** “Carrega sementes que talvez nunca veja florescer. Ainda assim, não deixa nenhuma para trás.”
- **Arte:** criatura guardiã de corpo de madeira clara, capa de folhas e bolsa cheia de sementes, em postura protetora.

### 102 — Muda da Árvore-Mãe

- **ID/Código:** 102 / 102
- **Tipo:** Magia Permanente — Árvore | **Raridade:** Rara
- **Efeito:** Ocupa a Zona de Magia. Começa com zero marcadores de **crescimento**. No início de cada Fase de Ação do seu controlador, coloque um marcador de **crescimento** nesta carta, até o máximo de três. Com um marcador, Invocações aliadas na mesma coluna recebem +1 ATK exclusivamente em seus combates. Com dois marcadores, Invocações aliadas na mesma coluna e nas colunas adjacentes recebem +1 ATK exclusivamente em seus combates. Com três marcadores, além desse bônus, restaure 1 PV no início da Fase de Ação do seu controlador, até o máximo de 20. O bônus de ATK não se acumula com outra cópia desta carta.
- **Papel:** árvore de desenvolvimento gradual e bônus territorial.
- **Flavor text:** “A primeira raiz não procura o céu. Procura um lugar onde possa permanecer.”
- **Arte:** muda robusta brotando de uma semente rachada sobre terra escura, raízes visíveis e um anel de **crescimento** sutil; composição vertical com espaço para a copa futura.

### 103 — Bosque de Raízes Cruzadas

- **ID/Código:** 103 / 103
- **Tipo:** Magia Permanente — Árvore | **Raridade:** Épica
- **Efeito:** Ao ativar esta carta, escolha uma coluna. Ocupa a Zona de Magia dessa coluna e começa com zero marcadores de **crescimento**. No início da Fase de Ação de seu controlador, se ele controlar uma Invocação aliada do Círculo da Seiva na coluna escolhida ou em uma coluna adjacente, coloque um marcador de **crescimento** nesta carta, até o máximo de três. Com dois marcadores, Invocações aliadas do Círculo da Seiva na coluna escolhida ou em coluna adjacente não podem ser movidos por efeitos do oponente. Com três marcadores, além dessa proteção, o primeira Invocação aliada do Círculo da Seiva que declarar ataque a cada turno recebe +1 ATK exclusivamente naquele combate. **Trocar de Posição** continua permitido.
- **Papel:** controle defensivo de área que precisa de presença de criaturas para crescer.
- **Flavor text:** “As raízes não fecham o caminho. Apenas ensinam a floresta a decidir quem pode atravessá-lo.”
- **Arte:** árvore antiga de raízes expostas atravessando duas ruínas de pedra e alcançando várias colunas do solo; raízes como linhas de conexão, sem símbolos artificiais.

### 104 — Pétalas de Proteção

- **ID/Código:** 104 / 104
- **Tipo:** Magia Instantânea — Carta Resposta | **Raridade:** Épica
- **Gatilho:** quando o oponente declarar um ataque contra uma Invocação aliada do Círculo da Seiva em uma coluna que contenha uma Árvore Permanente aliada ou adjacente a uma.
- **Efeito:** a Invocação defensoraa recebe +2 ATK exclusivamente naquele combate. O bônus não se torna modificador persistente.
- **Limite:** uma cópia deste nome por ataque.
- **Papel:** defesa dependente da preparação do terreno.
- **Flavor text:** “As pétalas parecem frágeis até se fecharem ao redor de quem precisa sobreviver.”
- **Arte:** pétalas grandes e resistentes formando uma barreira orgânica ao redor de uma criatura, com nervuras e espinhos discretos.

### 105 — Raiz Inabalável

- **ID/Código:** 105 / 105
- **Tipo:** Magia Instantânea — Carta Resposta | **Raridade:** Épica
- **Gatilho:** quando um efeito controlado pelo oponente for realizar **Mover** sobre uma Invocação aliada do Círculo da Seiva, desde que você controle uma Árvore Permanente com dois ou mais marcadores de **crescimento** na mesma coluna ou em coluna adjacente.
- **Efeito:** cancele somente o **Mover** aplicado à Invocação escolhida. Outros alvos e efeitos independentes da carta original continuam a resolver.
- **Limite:** uma cópia deste nome por evento.
- **Papel:** proteção de posição conquistada pelo **crescimento**.
- **Flavor text:** “O vento pode dobrar os galhos. Não decide onde as raízes terminam.”
- **Arte:** raiz grossa emergindo do solo e prendendo uma pedra no lugar durante uma tempestade; luz vegetal discreta nas fissuras.

---

# PARTE IV — CARTAS INDEPENDENTES PARA OS PACOTES

As cartas abaixo são independentes: não pertencem formalmente a nenhum dos seis arquétipos, não recebem brasão de facção e podem ser usadas em qualquer deck. Seus vínculos com a expansão são narrativos e mecânicos apenas quando o texto impresso indicar.

## Regras de construção aplicáveis

- Deck com exatamente 30 cartas.
- Máximo de duas cópias de cada carta não heroica.
- Máximo de um Herói no deck inteiro, mesmo quando o deck combina arquétipos.
- Somente Heróis podem ter ATK base igual ou superior a 7.
- Cartas deste arquétipo podem ser combinadas livremente com os demais arquétipos e com cartas independentes.
- Não existe custo de mana.

**Referência de origem:** Catálogo Mestre de Cartas v1.0.0 da Biblioteca. Este arquivo é uma proposta de revisão de nomenclatura e apresentação; as alterações ainda precisam ser comparadas com os dados atuais do repositório e aprovadas pelo usuário antes de implementação.


## Independentes

### 037 — Corvo Carniceiro

- **Raridade:** Comum
- **Categoria:** Independente  | **Classe:** Monstro  | **Tipo:** Invocação | **ATK base:** 2
- **Efeito:** sempre que esta carta for sacrificada por qualquer método, o jogador que a controlava imediatamente antes do **sacrifício** compra uma carta adicional. Se o **sacrifício** for a ação bônus voluntária de compra, ele compra primeiro a carta normal da ação e depois a carta adicional deste efeito. Se for **sacrificado** por outro efeito que não conceda compra, este efeito ainda concede uma compra. Comprar sem carta disponível causa derrota.

### 038 — Lobo das Colunas

- **Raridade:** Comum
- **Categoria:** Independente  | **Classe:** Monstro  | **Tipo:** Invocação | **ATK base:** 4
- **Efeito de entrada:** se for invocado na Coluna 1 ou na Coluna 4, recebe +1 ATK até o fim do turno.

### 039 — Urso de Pedra

- **Raridade:** Comum
- **Categoria:** Independente  | **Classe:** Monstro  | **Tipo:** Invocação | **ATK base:** 5
- **Efeito:** quando esta carta for **destruída** em combate, o controlador da Invocação adversária que participou daquele mesmo combate perde 1 PV adicional. Em empate, ambos os Invocações são destruídos e o controlador do outra Invocação perde 1 PV adicional. Não ocorre se Urso de Pedra for removido por efeito fora de combate.

### 040 — Víbora da Fenda

- **Raridade:** Incomum
- **Categoria:** Independente  | **Classe:** Monstro  | **Tipo:** Invocação | **ATK base:** 3
- **Efeito de entrada:** ao entrar em campo, seu controlador pode escolher uma Invocação adversária na mesma coluna que não tenha modificador persistente de ATK ativo. O alvo recebe -1 ATK até o fim do turno como seu modificador persistente único. Se não houver alvo válido, o efeito não pode ser ativado.

### 041 — Coruja Vigia

- **Raridade:** Comum
- **Categoria:** Independente  | **Classe:** Monstro  | **Tipo:** Invocação | **ATK base:** 2
- **Efeito de entrada:** Ao entrar em campo, olhe até duas cartas disponíveis do topo do próprio deck, devolva-as na ordem que escolher e compre uma carta. Se tentar comprar com o deck vazio, perde a partida.

### 042 — Javali de Carga

- **Raridade:** Comum
- **Categoria:** Independente  | **Classe:** Monstro  | **Tipo:** Invocação | **ATK base:** 4
- **Efeito:** se seu controlador não realizou nenhuma operação **Mover** durante o turno atual, esta carta recebe +1 ATK como modificador exclusivo de combate durante sua Fase de Combate. Qualquer **Mover**, voluntário ou por efeito, desativa a condição. **Trocar de Posição** não conta como **Mover**. O bônus não ocupa o modificador persistente e termina ao fim do combate.

### 043 — Falcão Batedor

- **Raridade:** Incomum
- **Categoria:** Independente  | **Classe:** Monstro  | **Tipo:** Invocação | **ATK base:** 3
- **Efeito de entrada opcional:** ao entrar em campo, seu controlador pode escolher uma das quatro colunas. Se o oponente controlar nessa coluna uma Magia Permanente na Zona de Magia ou equipamento vinculado a uma Invocação, compre uma carta. Como a informação do campo é pública, a escolha é estratégica, não uma verificação de informação oculta. Se não existir coluna que atenda à condição, o efeito não pode ser ativado.

### 044 — Javali Escavador

- **Raridade:** Comum
- **Categoria:** Independente  | **Classe:** Monstro  | **Tipo:** Invocação | **ATK base:** 3
- **Efeito:** se, ao final da Fase de Ação de seu controlador, ele tiver duas ou menos cartas na mão, compra uma carta.

### 045 — Tartaruga Couraçada

- **Raridade:** Incomum
- **Categoria:** Independente  | **Classe:** Monstro  | **Tipo:** Invocação | **ATK base:** 3
- **Efeito:** quando esta carta é derrotada em combate por ter ATK menor que a Invocação adversária, reduz em 1 (mínimo 0) a perda total de PV que seu controlador sofreria naquele combate, incluindo dano adicional explicitamente ligado ao mesmo ataque. A Tartaruga continua sendo **destruída** normalmente. Em empate, o efeito não se ativa. Esta redução acumula com outras fontes de prevenção de dano, sempre até o mínimo de 0.

### 046 — Raposa Astuta

- **Raridade:** Incomum
- **Categoria:** Independente  | **Classe:** Monstro  | **Tipo:** Invocação | **ATK base:** 2
- **Efeito:** uma vez por turno, durante a Fase de Ação, seu controlador pode **Trocar de Posição** entre esta carta e uma Invocação aliada ocupado em coluna adjacente. Se não houver aliado ocupado em coluna adjacente, nada acontece.

### 047 — Touro de Campo

- **Raridade:** Comum
- **Categoria:** Independente  | **Classe:** Monstro  | **Tipo:** Invocação | **ATK base:** 5
- **Efeito:** quando esta carta **destruir** em combate uma Invocação adversária cujo ATK atual seja igual ou inferior a 3, o oponente perde 1 PV adicional, além do dano normal de diferença. O efeito não substitui nem cancela o dano normal de combate.

### 048 — Serpente da Cinza

- **Raridade:** Comum
- **Categoria:** Independente  | **Classe:** Monstro  | **Tipo:** Invocação | **ATK base:** 4
- **Efeito:** se o oponente não controlar nenhuma Invocação em campo no momento em que esta carta declarar seu ataque, ela recebe +1 ATK como modificador exclusivo daquele combate. O bônus não ocupa o modificador persistente e termina ao fim do combate.

### 049 — Terreno Instável

- **Raridade:** Épica
- **Categoria:** Independente  | **Tipo:** Magia Permanente que ocupa Zona de Magia
- **Efeito de entrada:** ao ser ativada, escolha uma coluna. qualquer Invocação que entrar nessa coluna ou usar **Mover** para ela recebe -1 ATK até o fim do turno, respeitando o modificador único. **Trocar de Posição** não aciona **Mover**.

### 050 — Fosso de Espinhos

- **Raridade:** Épica
- **Categoria:** Independente  | **Tipo:** Magia Permanente que ocupa Zona de Magia
- **Efeito:** quando uma Invocação do oponente declarar um ataque na coluna desta carta e tiver ATK atual igual ou inferior a 4, o controlador do atacante perde 1 PV adicional. O efeito pode ocorrer mesmo se a coluna estiver vazia e o ataque causar apenas dano de coluna vazia por ainda existirem outras Invocações em outra coluna. O dano é adicional ao resultado normal do ataque.

### 051 — Instinto de Matilha

- **Raridade:** Comum
- **Categoria:** Independente  | **Tipo:** Magia Instantânea
- **Alvo:** uma Invocação aliada de classe Monstro sem modificador persistente de ATK ativo.
- **Efeito:** o alvo recebe +1 ATK até o fim do turno como modificador persistente único. Se não houver alvo válido, esta carta não pode ser ativada.

### 052 — Troca de Trilha

- **Raridade:** Incomum
- **Categoria:** Independente  | **Tipo:** Magia Instantânea
- **Efeito:** escolha uma Invocação aliada e realize **Mover** com ela para uma Zona de Invocação vazia do próprio lado. 

### 053 — Dissipar Encanto

- **Raridade:** Rara
- **Categoria:** Independente  | **Tipo:** Magia Instantânea
- **Efeito:** escolha uma Invocação em campo, aliado ou inimigo, com modificador persistente de ATK ativo e remova esse modificador. A fonte contínua não é silenciada e pode reaplicar o modificador na próxima atualização de estado causada por uma mudança no campo ou por uma nova janela de evento. Ela não pode reaplicá-lo dentro da mesma resolução que Dissipar Encanto. Isso a diferencia de Falha de Têmpera, que silencia a fonte até o fim do turno.

### 054 — Fôlego do Caçador

- **Raridade:** Comum
- **Categoria:** Independente  | **Tipo:** Magia Instantânea
- **Efeito:** se seu controlador não controlar nenhuma Invocação que seja um Herói, ganha 2 PV, até o máximo de 20.

### 11.5 Cartas Resposta — cartas 55 a 62

Todas as cartas desta seção são **Magias Instantâneas — Cartas Resposta**, ativadas manualmente da mão. Não são baixadas, não ocupam Zona de Magia e são enviadas ao descarte após resolução. Todas contam para o deck de 30 cartas e obedecem ao máximo de duas cópias por nome.

Uma cópia de cada nome pode responder ao mesmo evento. Cartas Resposta de nomes diferentes podem responder ao mesmo evento se suas condições continuarem válidas. O jogador decide manualmente quais ativa; o motor revalida a condição antes de cada ativação.

### 061 — Instinto de Sobrevivência

- **Raridade:** Rara
- **Categoria:** Independente  | **Tipo:** Magia Instantânea — Carta Resposta
- **Gatilho:** quando uma Invocação adversária declarar ataque contra uma coluna vazia do seu lado, enquanto você não controlar nenhuma Invocação.
- **Efeito:** reduza em 3 o dano aos seus PV causado por aquele ataque a coluna vazia, até o mínimo de 0. Não altera o ATK do atacante nem impede ataques posteriores contra colunas vazias.
- **Limite:** uma cópia deste nome por ataque a coluna vazia.

### 062 — Esquiva Instintiva

- **Raridade:** Rara
- **Categoria:** Independente  | **Tipo:** Magia Instantânea — Carta Resposta
- **Gatilho:** quando o adversário declarar ataque contra uma Invocação seu e você controlar outra Invocação aliada em uma coluna adjacente.
- **Efeito:** realize **Trocar de Posição** entre a Invocação atacada e a Invocação aliada adjacente escolhida. O ataque continua contra a Invocação que passar a ocupar a coluna atacada.
- **Limite:** uma cópia deste nome por ataque.

### 11.6 Carta independente adicionada ao catálogo-base

### 063 — Quebra-Rocha

- **Raridade:** Épica
- **Categoria:** Independente  | **Tipo:** Magia Instantânea
- **Efeito:** **destrua** uma Invocação do oponente com ATK atual igual ou superior a 6. Se não houver alvo legal, esta carta não pode ser ativada (pode ser descartada pela Reciclagem, Seção 7.1). Destruição por efeito não conta como destruição em combate.

### 106 — Gralha de Prata

- **ID/Código:** 106 / 106
- **Tipo:** Invocação  | **Classe:** Monstro| **ATK base:** 3 | **Raridade:** Comum
- **Herói:** Não
- **Efeito:** Ao entrar em campo, olhe as duas cartas do topo do seu deck. Coloque uma no topo e outra no fundo.
- **Flavor text:** “Rouba objetos brilhantes, mas guarda histórias que ninguém mais lembra.”
- **Arte:** ave inteligente de penas prateadas gastas, bico escuro e pequenos objetos encontrados presos ao ninho.

### 107 — Tatu de Cripta

- **ID/Código:** 107 / 107
- **Tipo:** Invocação  | **Classe:** Guardião| **ATK base:** 3 | **Raridade:** Incomum
- **Herói:** Não
- **Efeito:** Quando esta carta for **destruída** em combate, reduza em 1 a perda total de PV que seu controlador sofreria naquele combate, até o mínimo de 0.
- **Flavor text:** “Não conhece mapas. Conhece cada lugar onde a pedra pode ceder sem desabar.”
- **Arte:** pequeno tatu fantástico com placas de pedra, focinho curto e olhos atentos, emergindo de uma galeria subterrânea.

### 108 — Cervo de Espelho

- **ID/Código:** 108 / 108
- **Tipo:** Invocação  | **Classe:** Monstro| **ATK base:** 4 | **Raridade:** Rara
- **Herói:** Não
- **Efeito:** Uma vez por turno, durante sua Fase de Ação, você pode **Trocar de Posição** entre esta carta e uma Invocação aliada em coluna adjacente.
- **Flavor text:** “Seu reflexo sempre mostra uma trilha diferente da que os olhos encontram.”
- **Arte:** cervo esguio com galhadas semelhantes a vidro fosco, corpo de tons perolados e reflexos de floresta na pelagem.

### 109 — Serpe do Brejo

- **ID/Código:** 109 / 109
- **Tipo:** Invocação  | **Classe:** Monstro| **ATK base:** 5 | **Raridade:** Épica
- **Herói:** Não
- **Efeito:** Se, no momento em que declarar um ataque, não houver nenhuma Invocação adversária na coluna adjacente à coluna desta carta, ela recebe +1 ATK exclusivamente naquele combate.
- **Flavor text:** “A água parece imóvel até que a margem percebe que perdeu uma sombra.”
- **Arte:** serpente anfíbia de escamas escuras, crista de juncos e olhos pálidos, surgindo de um brejo enevoado.

### 110 — Ninho Suspenso

- **ID/Código:** 110 / 110
- **Tipo:** Magia Permanente | **Raridade:** Incomum
- **Efeito:** Ocupa a Zona de Magia. Invocações aliadas com ATK base 3 ou menos na mesma coluna recebem +1 ATK exclusivamente quando defendem. O bônus não se acumula com outra cópia desta carta.
- **Flavor text:** “Abaixo dele passam predadores. Dentro dele, até os mais inquietos conseguem dormir.”
- **Arte:** ninho construído entre rochas altas e raízes, com entradas de várias espécies e fibras naturais resistentes.

### 111 — Poço de Ecos

- **ID/Código:** 111 / 111
- **Tipo:** Magia Permanente | **Raridade:** Rara
- **Efeito:** Ao ativar esta carta, escolha uma coluna. Uma vez por turno, quando uma Invocação aliada nessa coluna for **transformado**, você pode olhar a carta do topo do seu deck e mantê-la no topo ou colocá-la no fundo.
- **Flavor text:** “O poço devolve sons antigos. Às vezes, devolve também aquilo que ainda não aconteceu.”
- **Arte:** poço natural de pedra lisa, água escura refletindo uma silhueta pequena e outra enorme, sem mostrar criatura específica.

### 112 — Pó das Escamas

- **ID/Código:** 112 / 112
- **Tipo:** Magia Instantânea | **Raridade:** Rara
- **Efeito:** Escolha uma Invocação aliada. Remova dele um modificador negativo de ATK. Se nenhum modificador negativo puder ser removido, esta carta não pode ser ativada.
- **Flavor text:** “O que cai da pele não é sempre perda. Às vezes, é só a parte antiga ficando para trás.”
- **Arte:** pequenas escamas iridescentes e pó orgânico sobre uma pedra escura, iluminadas por luz lateral suave.

### 113 — Cavalo da Bruma

- **ID/Código:** 113 / 113
- **Tipo:** Invocação  | **Classe:** Monstro| **ATK base:** 4 | **Raridade:** Comum
- **Herói:** Não
- **Efeito:** Ao entrar em campo, se houver uma Invocação aliada em coluna adjacente, você pode **Trocar de Posição** entre esta carta e essa Invocação.
- **Flavor text:** “Aparece nas estradas quando a viagem já parece longa demais para terminar.”
- **Arte:** cavalo de silhueta elegante, pelagem cinza-azulada e crina enevoada, sem sela ou cavaleiro.

### 114 — Texugo de Alforje

- **ID/Código:** 114 / 114
- **Tipo:** Invocação  | **Classe:** Monstro| **ATK base:** 3 | **Raridade:** Incomum
- **Herói:** Não
- **Efeito:** Quando esta carta sair do campo por destruição ou **sacrifício**, você pode devolver uma Magia Instantânea do seu descarte à sua mão. Só pode recuperar uma carta com este nome uma vez por turno.
- **Flavor text:** “Carrega coisas que ninguém pediu e, por algum motivo, sempre são as coisas de que alguém precisa.”
- **Arte:** texugo de porte pequeno com alforjes assimétricos, ferramentas, frascos e pedaços de mapa presos ao pelo.

### 115 — Lobo de Senda

- **ID/Código:** 115 / 115
- **Tipo:** Invocação  | **Classe:** Monstro| **ATK base:** 4 | **Raridade:** Rara
- **Herói:** Não
- **Efeito:** Enquanto você controlar outra Invocação aliada em coluna adjacente, esta carta recebe +1 ATK exclusivamente durante combates em que atacar.
- **Flavor text:** “Não conduz a matilha. Apenas se certifica de que ninguém fique para trás.”
- **Arte:** lobo de pelo cinza e marcas claras nas patas, caminhando em uma trilha estreita entre árvores e pedras.

### 116 — Falcão-Correio

- **ID/Código:** 116 / 116
- **Tipo:** Invocação  | **Classe:** Monstro| **ATK base:** 3 | **Raridade:** Rara
- **Herói:** Não
- **Efeito:** Ao entrar em campo, olhe as três cartas do topo do seu deck. Você pode revelar uma Magia entre elas e adicioná-la à mão. Coloque as demais no fundo do deck em ordem aleatória.
- **Flavor text:** “Não sabe ler as cartas que transporta. Sabe reconhecer quem espera por elas.”
- **Arte:** falcão de asas longas com pequena bolsa de couro protegida sob uma das asas, em voo entre torres antigas.

### 117 — Sela de Couro Lunar

- **ID/Código:** 117 / 117
- **Tipo:** Magia — Equipamento | **Raridade:** Rara
- **Efeito:** Equipamento comum. Anexe a uma Invocação aliada sem modificador de ATK persistente ativo; ela recebe +1 ATK como modificador persistente. Não ocupa a Zona de Magia. É **destruído** se o portadora sofrer **Mover**, conforme a regra geral dos Equipamentos comuns.
- **Flavor text:** “Couro, linha e paciência. O melhor ajuste é aquele que o companheiro quase não percebe.”
- **Arte:** sela artesanal de couro escuro, fivelas de prata antiga e costuras peroladas, apoiada sobre madeira gasta.

### 118 — Sino de Retorno

- **ID/Código:** 118 / 118
- **Tipo:** Magia Instantânea | **Raridade:** Incomum
- **Efeito:** Escolha uma Invocação aliada. Até o fim do turno, se ele sair do campo por destruição ou **sacrifício**, seu controlador restaura 1 PV. O efeito só pode ser aplicado a uma carta por ativação.
- **Flavor text:** “O som não chama quem partiu. Lembra aos que ficaram que ainda há um caminho de volta.”
- **Arte:** pequeno sino de bronze antigo preso a uma correia, com marcas de uso e uma fita de viagem.

### 119 — Estábulo de Pedra

- **ID/Código:** 119 / 119
- **Tipo:** Magia Permanente | **Raridade:** Épica
- **Efeito:** Ocupa a Zona de Magia. Uma vez por turno, no início da Fase de Ação do seu controlador, se houver uma Invocação aliada em coluna adjacente e a Zona de Invocação desta coluna estiver vazia, você pode invocar especialmente da mão uma Invocação com ATK base 3 ou menos nesta coluna. essa Invocação não consome Invocação Normal.
- **Flavor text:** “Foi construído para animais que nunca aceitaram paredes. Por isso, deixaram a saída sempre aberta.”
- **Arte:** abrigo de pedra integrado a uma encosta, abertura ampla, marcas de casco e estruturas de apoio; sem animais enjaulados.

### 120 — Gamo de Musgo

- **ID/Código:** 120 / 120
- **Tipo:** Invocação  | **Classe:** Monstro| **ATK base:** 4 | **Raridade:** Comum
- **Herói:** Não
- **Efeito:** Enquanto houver uma Magia Permanente aliada na mesma coluna ou em coluna adjacente, esta carta recebe +1 ATK exclusivamente durante combates em que defender.
- **Flavor text:** “Quando permanece imóvel, a floresta cresce sobre seus chifres.”
- **Arte:** pequeno gamo de galhadas cobertas por musgo, folhas e líquens, em clareira escura.

### 121 — Vagalume de Raiz

- **ID/Código:** 121 / 121
- **Tipo:** Invocação  | **Classe:** Monstro| **ATK base:** 2 | **Raridade:** Comum
- **Herói:** Não
- **Efeito:** Ao entrar em campo, se você controlar uma Magia Permanente com marcadores de **crescimento**, coloque um marcador adicional nela, até o limite indicado por sua própria regra. Esta carta não pode aumentar marcadores de cartas que não possuam a regra de **crescimento**.
- **Flavor text:** “Sua luz não mostra o caminho. Mostra onde a terra ainda está respirando.”
- **Arte:** inseto luminoso com corpo de madeira fina e pequenas raízes nas patas, pairando perto de raízes expostas.

### 122 — Lírio Guardião

- **ID/Código:** 122 / 122
- **Tipo:** Invocação  | **Classe:** Guardião| **ATK base:** 3 | **Raridade:** Incomum
- **Herói:** Não
- **Efeito:** Quando esta carta for **destruída** em combate, escolha uma Invocação aliada na mesma coluna ou em coluna adjacente. ela recebe +1 ATK exclusivamente em seu próximo combate neste turno.
- **Flavor text:** “A flor fecha as pétalas quando o perigo chega. O espinho fica do lado de fora.”
- **Arte:** criatura vegetal em forma de lírio robusto, pétalas externas rígidas e espinhos discretos, sem aparência de flor antropomórfica infantil.

### 123 — Aranha de Orvalho

- **ID/Código:** 123 / 123
- **Tipo:** Invocação  | **Classe:** Monstro| **ATK base:** 3 | **Raridade:** Rara
- **Herói:** Não
- **Efeito:** Ao entrar em campo, escolha uma Invocação aliada em coluna adjacente. Até o início da sua próxima Fase de Ação, o alvo não pode ser movido por efeitos controlados pelo oponente. Se não houver alvo adjacente, nenhum efeito adicional acontece.
- **Flavor text:** “Tecelã de fios quase invisíveis, prende folhas, gotas e promessas no mesmo desenho.”
- **Arte:** aranha fantástica delicada com pernas longas, gotas de orvalho presas em fios entre plantas e olhos discretos.

### 124 — Clareira de Esporos

- **ID/Código:** 124 / 124
- **Tipo:** Magia Permanente | **Raridade:** Incomum
- **Efeito:** Ao ativar esta carta, escolha uma coluna. Invocações aliadas nessa coluna recebem +1 ATK exclusivamente durante combates em que defenderem, desde que você controle outra Invocação aliada em coluna adjacente. O bônus deixa de valer imediatamente quando a condição não for atendida.
- **Flavor text:** “A clareira parece vazia. Os esporos sabem exatamente quem está passando.”
- **Arte:** clareira úmida com cogumelos, esporos suspensos na luz e círculos de vegetação baixa; sem criaturas específicas.

### 125 — Fonte de Seiva

- **ID/Código:** 125 / 125
- **Tipo:** Magia Permanente | **Raridade:** Rara
- **Efeito:** Ocupa a Zona de Magia. Uma vez por turno, no início da Fase de Ação de seu controlador, se ele controlar pelo menos duas Invocações aliadas, restaure 1 PV, até o máximo de 20.
- **Flavor text:** “A água que nasce sob a raiz não pergunta quem tem sede.”
- **Arte:** nascente natural entre raízes antigas, água dourada muito discreta e musgo ao redor, atmosfera calma e sombria.

### 126 — Pólen Revigorante

- **ID/Código:** 126 / 126
- **Tipo:** Magia Instantânea | **Raridade:** Rara
- **Efeito:** Escolha uma Invocação aliada sem modificador persistente de ATK ativo. ela recebe +1 ATK como modificador persistente único. Se não houver alvo válido, esta carta não pode ser ativada.
- **Flavor text:** “Não cura todas as feridas. Apenas devolve força suficiente para continuar.”
- **Arte:** nuvem pequena de pólen dourado sobre uma folha escura, partículas orgânicas iluminadas por luz lateral.

---

# PARTE V — POOLS, PACOTES E METADADOS

## Regras de integridade

- Nenhuma carta independente é Herói.
- Somente Invocações possuem classe. Magias e Cartas Resposta não possuem classe.
- Todas as cartas independentes podem ser usadas em qualquer deck.
- A parcela do pacote não cria exclusividade de deck nem filiação ao arquétipo.

---

## Integridade do catálogo

- IDs presentes: 001–126, sem lacunas e sem duplicatas na fonte consolidada.
- Quantidade por grupo: seis arquétipos × 14 cartas = 84; independentes = 42; total = 126.
- Cada arquétipo possui um único Herói; somente Invocações possuem classe.
- A condição de Herói não substitui raridade; os seis Heróis são Lendários.
- Alterações futuras em uma carta devem ser feitas neste catálogo e refletidas no código após decisão de implementação. Não manter cópias completas de cartas nos documentos de arquétipo ou GDD.


---

## Estado desta revisão

**Rascunho v0.1 — aguardando aprovação.** O documento contém os 126 IDs do catálogo-base e propõe a nova nomenclatura e o uso de palavras-chave. Antes de implementar, revisar cada efeito contra a versão atual de `src/data/cards.ts`, `src/data/expansionCards.ts` e o GDD vigente. Nenhuma regra do motor deve mudar por causa desta revisão editorial.
