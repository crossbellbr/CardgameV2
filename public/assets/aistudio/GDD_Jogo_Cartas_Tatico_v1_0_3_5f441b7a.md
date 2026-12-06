# GDD 1.0.3 — Jogo de Cartas Tático por Colunas

> **Nota de sincronização (2026-12-06):** As regras-base e as 63 cartas originais (`#01–#63`) abaixo seguem integralmente preservadas no código. No build atual (*Estrela Oca — Duelo de Colunas*), o catálogo foi expandido para **126 cartas / 6 arquétipos / 6 Heróis** (adicionando `#64–#126`, Transformações, Marcadores de Crescimento e Saída de Campo — *balanceamento experimental*, ver `Expansao_126_Cartas_Miriades_Companhia_Seiva_b485c10a.md`), com **Jornada Roguelike (5 estágios)**, **18 estratégias de IA** e `4` equipamentos oficiais (`#07`, `#08`, `#34`, `#117`, todos sem ativação manual). Referência consolidada: `docs/REFERENCIA_ATUAL.md`.

**Versão:** 1.0.3 (base) · Build atual: 126/6  
**Data:** 05 de dezembro de 2026 (sincronizado em 06/12/2026)  
**Status:** documento-base consolidado para desenvolvimento (estendido pela Expansão 126).  
**Escopo:** regras do duelo, arquétipos, construção de decks, cartas, resolução de efeitos e escopo funcional do jogo.

## Finalidade e prioridade

Este documento contém as regras operacionais vigentes do jogo. Em caso de conflito com documentos de interface, arte ou progressão, prevalecem as regras deste GDD para o funcionamento do duelo. A economia de pacotes, a coleção e a interface são especificadas no **Documento Complementar 1.0.0 — Interface, Coleção e Progressão**.

## Resumo do jogo

Jogo de cartas tático para PC, sem mana, com quatro colunas por jogador. Cada coluna possui uma zona de monstro e uma zona de magia. O combate compara o ATK atual: o monstro com menor ATK é destruído e seu controlador perde PV iguais à diferença; em empate, ambos são destruídos sem dano de diferença. Monstros não possuem HP individual.

Cada jogador começa com 20 PV e um deck de 30 cartas. O jogo utiliza uma Invocação Normal por turno, com até duas no primeiro turno do segundo jogador, uma ação bônus voluntária por turno, movimentação, sacrifício, magias, equipamentos e Cartas Resposta. Todo monstro precisa permanecer em campo durante um turno completo do adversário após entrar antes de poder atacar.

O universo possui três arquétipos — Ferrúneos, Vigília de Véspera e Despertos de Orun — e cartas independentes que podem integrar qualquer deck. Cada arquétipo possui exatamente um Herói. Cada deck pode conter no máximo um Herói.

## Princípio de recursos — Zero Mana

Não existe custo de mana, energia ou recurso acumulável por turno. A restrição de ATK 7+ refere-se exclusivamente ao ATK base impresso: somente Heróis podem ter ATK base igual ou superior a 7. Modificadores podem elevar o ATK atual de outros monstros acima de 6.

## 1. Identidade, universo e arquétipos

### 1.1 Princípios centrais

- **Zero Mana:** não há mana, energia nem recurso acumulativo por turno.
- **Quatro colunas:** cada jogador controla quatro zonas de monstro e quatro zonas de magia, uma de cada por coluna.
- **Sem HP individual:** monstros não acumulam vida; o ATK determina o resultado do combate.
- **Posicionamento estratégico:** Mover, Mover por efeito e Trocar de Posição são operações distintas.
- **Agência do jogador:** o jogador decide ativar Cartas Resposta, magias opcionais, Mover, sacrifício, Trocar de Posição e ataques.
- **Automação matemática:** ATK, dano, PV, marcadores, alvos legais, duração e condições são calculados pelo motor.
- **Heróis como ápice:** somente Heróis podem possuir ATK base 7 ou superior; todas as demais unidades têm ATK base máximo 6.
- **Liberdade de construção:** qualquer combinação dos três arquétipos e de cartas independentes é permitida, respeitando os limites de deck e de Heróis.
- **Preparação para combate:** todo monstro precisa permanecer em campo durante um turno completo do adversário antes de poder atacar.
- **Compensação universal de iniciativa:** o segundo jogador pode fazer até duas Invocações Normais no seu primeiro turno.
- **Redação literal:** cada carta define gatilho, alvo, condição, valor, duração e exceções. Uma carta nunca cria regras por inferência temática.

### 1.2 Premissa do universo — A Queda da Estrela Oca

O mundo deste jogo foi transformado por um acontecimento conhecido como **A Queda da Estrela Oca**. Em uma era antiga, um fenômeno celeste sobrenatural atravessou o firmamento e se rompeu sobre o mundo, espalhando fragmentos de uma matéria impossível. A queda alterou territórios, despertou forças ancestrais e deixou vestígios que podem ser estudados, utilizados ou disputados.

**Natureza definida:** a Estrela Oca não era um ser vivo, uma divindade, uma prisão consciente nem uma entidade com intenção própria. Foi um fenômeno natural sobrenatural: um evento astral anômalo que ocorreu sem vontade, plano ou consciência. Seus efeitos podem parecer deliberados a quem os presencia, mas não são ações de uma mente. O mecanismo exato que produziu o fenômeno, sua frequência e a origem dos fragmentos continuam abertos à investigação narrativa; essa incerteza não autoriza uma revelação futura de que a estrela era consciente.

### 1.3 Os três arquétipos

#### 1.3.1 Ferrúneos — Os Forjadores do Impossível

**Identidade:** forja, metal, engenharia, autômatos, equipamentos, artefatos e preparação.  
**Personalidade coletiva:** ambiciosos, pragmáticos, inventivos e convencidos de que todo problema pode ser compreendido e transformado em ferramenta.  
**Visão de mundo:** aquilo que não pode ser dominado pela força pode ser dominado pelo conhecimento e pela construção.  
**Identidade mecânica:** preparação técnica, equipamentos, reforço e proteção. Os Ferrúneos montam vantagem por combinação de peças, planejamento de coluna e sinergia entre unidades e equipamentos. A reformulação de cartas pode aprofundar instalação, manutenção e uso inteligente de equipamentos, mas não deve transformar o arquétipo em simples força bruta.

**História — O Preço da Criação:** antes da queda, os Ferrúneos eram uma civilização de artesãos, engenheiros e guardiões de grandes forjas. Quando encontraram os fragmentos da Estrela Oca, acreditaram ter descoberto uma matéria capaz de alimentar máquinas que antes só existiam em lendas. Suas experiências produziram autômatos e armas extraordinárias, mas também despertaram uma força que não compreendiam. A primeira dessas criações tornou-se a Sentinela da Primeira Forja, conhecida hoje como **Colosso da Bigorna**. Desde então, os Ferrúneos tentam dominar as consequências de sua própria descoberta.

**Relações:** forneceram armas e mecanismos a comunidades que depois formariam a Vigília de Véspera. Também escavaram materiais em territórios que os Despertos de Orun consideram sagrados.

#### 1.3.2 Vigília de Véspera — Os Herdeiros das Cinzas

**Identidade:** fogo, cinzas, fumaça, ruínas, desgaste, sobrevivência e transformação.  
**Personalidade coletiva:** resilientes, desconfiados, pragmáticos e unidos pela memória de perdas comuns.  
**Visão de mundo:** sobreviver exige adaptação; aquilo que não pode ser salvo pode servir para proteger o que ainda resta.  
**Identidade mecânica:** mobilidade, reposicionamento, desgaste e pressão gradual. A Vigília deve criar decisões desconfortáveis por deslocamento, enfraquecimento e exploração de aberturas no campo. A reformulação de cartas pode conectar melhor fumaça, cinzas, sacrifício e sobrevivência, mas deve preservar a sensação de adaptação e resistência.

**História — Aqueles que Restaram:** a queda e as experiências realizadas com seus fragmentos transformaram regiões inteiras em campos de cinzas. Comunidades isoladas aprenderam a sobreviver entre incêndios, criaturas alteradas e fenômenos instáveis. Com o passar das gerações, deixaram de buscar uma restauração impossível do mundo antigo e passaram a proteger os poucos lugares que ainda podiam chamar de lar. A Vigília de Véspera nasceu quando essas comunidades se uniram sob a liderança do **Arauto da Cinza**, a voz que transformou sobreviventes dispersos em uma força organizada.

**Relações:** a Vigília utiliza equipamentos ferrúneos, mas teme que novas experiências provoquem outra catástrofe. Seus assentamentos avançam sobre ruínas e territórios que pertencem aos Despertos de Orun, gerando conflitos mesmo quando não existe intenção de guerra.

#### 1.3.3 Despertos de Orun — Os Ecos da Primeira Era

**Identidade:** pedra, obsidiana, runas, raízes, ruínas, criaturas colossais e forças primordiais.  
**Personalidade coletiva:** antigos, imponentes, territoriais e difíceis de compreender segundo valores humanos.  
**Visão de mundo:** as civilizações atuais são recentes; o mundo existia antes delas e continuará existindo depois delas.  
**Identidade mecânica:** domínio territorial, resistência, ancoragem e controle de espaço. Os Despertos devem proteger posições, pressionar colunas e aproveitar unidades de elite de ATK base até 6, enquanto seu único Herói representa o ápice. A reformulação deve diferenciar a proteção de território do simples aumento de ATK e fazer com que as unidades pesadas funcionem em conjunto.

**História — O Sono dos Antigos:** muito antes das civilizações atuais, forças antigas habitavam o mundo e protegiam lugares que ainda não tinham nomes. Algumas adormeceram em pedra, outras se esconderam sob florestas e montanhas. A Queda da Estrela Oca rompeu parte desse silêncio. O primeiro a despertar em sua plenitude foi o **Titã de Obsidiana**, que passou a reivindicar territórios e fragmentos que considera parte de uma ordem muito mais antiga. Para os Despertos, as civilizações modernas não são necessariamente inimigas; são ocupantes que desconhecem o que existe sob seus próprios pés.

**Relações:** os fragmentos utilizados pelos Ferrúneos parecem carregar vestígios de uma força ligada a Orun. A expansão da Vigília ameaça territórios ancestrais, enquanto os Despertos podem oferecer conhecimento ou destruição conforme a maneira como forem abordados.

### 1.4 História compartilhada e relações entre arquétipos

A história não é composta por três facções isoladas nem por três blocos permanentemente inimigos. Rivalidade, alianças temporárias, acordos de conveniência e traições fazem parte do universo. Uma facção pode cooperar com outra em uma crise e voltar a enfrentá-la quando os interesses divergirem; personagens individuais também podem contrariar decisões de seu próprio arquétipo. As ações de uma provocam consequências para as outras:

1. **Antes da queda:** os Despertos de Orun já existiam; alguns permaneciam adormecidos e outros guardavam lugares antigos.
2. **A Queda da Estrela Oca:** o acontecimento rompeu equilíbrios naturais e despertou forças ancestrais.
3. **A descoberta ferrúnea:** os Ferrúneos passaram a extrair e utilizar os fragmentos, desenvolvendo máquinas e artefatos.
4. **A devastação:** os fenômenos provocados pela queda e por experiências posteriores transformaram regiões habitadas em campos de cinzas.
5. **A união dos sobreviventes:** comunidades formaram a Vigília de Véspera para proteger seus territórios e controlar o que restou da catástrofe.
6. **O despertar de Orun:** entidades antigas voltaram a reivindicar lugares e fragmentos que consideram parte de sua história.
7. **O conflito atual:** os Ferrúneos querem compreender e controlar os fragmentos; a Vigília quer impedir outra destruição; os Despertos querem recuperar ou proteger a ordem ancestral.

| Relação | Tensão central | Possibilidade narrativa |
|---|---|---|
| Ferrúneos × Vigília de Véspera | Dependência tecnológica, desconfiança e responsabilidade pelos riscos dos fragmentos | Contratos, proteção mútua, sabotagem, deserções e alianças rompidas |
| Ferrúneos × Despertos de Orun | Extração de fragmentos versus proteção de territórios ancestrais | Trocas de conhecimento, pactos de acesso, artefatos disputados e confrontos |
| Vigília de Véspera × Despertos de Orun | Sobrevivência de comunidades versus reivindicação de terras antigas | Tréguas contra ameaças comuns, disputas por ruínas e traições políticas |

Nenhum arquétipo é inteiramente bom ou mau. Cada um age a partir de interesses compreensíveis. Nenhuma aliança é automática ou eterna: ela depende de objetivos, circunstâncias e decisões dos personagens. Traição não é uma característica obrigatória de uma facção, mas uma possibilidade dramática quando um acordo deixa de servir a seus participantes.

### 1.5 Heróis

Cada um dos três arquétipos possui **exatamente um Herói permanente**. Essa é uma regra de identidade do universo, não apenas uma limitação da coleção inicial: futuras atualizações não poderão criar um segundo Herói distinto para Ferrúneos, Vigília de Véspera ou Despertos de Orun. Uma reimpressão, arte alternativa ou versão visual do mesmo personagem não cria um novo Herói. Herói é uma classificação especial de personagem, não uma classe como Guerreiro ou Guardião. Os três Heróis são monstros e mantêm suas classes e efeitos próprios:

| Arquétipo | Herói | Papel narrativo | ATK base |
|---|---|---|---:|
| Ferrúneos | Colosso da Bigorna | Sentinela da Primeira Forja, a criação que simboliza o domínio ferrúneo sobre os fragmentos | 7 |
| Vigília de Véspera | Arauto da Cinza | Líder que unificou comunidades sobreviventes e sustenta a Vigília | 7 |
| Despertos de Orun | Titã de Obsidiana | Primeiro dos antigos a despertar plenamente e reivindicar os territórios perdidos | 8 |

Os Heróis são os únicos monstros com ATK base igual ou superior a 7. Cada um possui uma contrapartida explícita: restrição de movimentação para o Colosso da Bigorna; destruição de uma Magia Permanente controlada por seu jogador no início da Fase Final para o Arauto da Cinza, se houver uma; perda de 2 PV para o invocador e benefício concedido ao oponente na entrada do Titã de Obsidiana. As contrapartidas atuais são mantidas nesta revisão; alterações futuras exigem registro e teste próprios.

### 1.6 Cartas independentes — criaturas, lendas e relíquias

As cartas independentes não são uma quarta facção, não possuem um Herói comum e não integram a estrutura institucional dos três arquétipos. São seres, objetos, lugares ou acontecimentos que existem por conta própria e podem aparecer em qualquer deck. Uma carta independente pode, entretanto, manter um vínculo pessoal com um arquétipo ou personagem: ter sido encontrada por seus membros, perseguir um de seus Heróis, habitar seu território, ser uma relíquia de um antigo acordo ou guardar uma dívida. Esse vínculo é narrativo e não transforma a carta em membro, propriedade ou carta exclusiva daquele arquétipo.

A categoria pode incluir:

- **Monstros e aberrações:** predadores, criaturas de ruínas, horrores e entidades sem vínculo com uma facção.
- **Animais lendários:** dragões, grifos, serpentes antigas, lobos míticos e outras criaturas raras.
- **Figuras lendárias:** reis esquecidos, andarilhos, espíritos, guardiões isolados e personagens de lendas locais.
- **Objetos mágicos:** armas, armaduras, amuletos, relíquias, ovos, chaves e artefatos de origem incerta.
- **Lugares e fenômenos:** ruínas, florestas, vilas abandonadas, tempestades, maldições e eventos sobrenaturais.

Uma carta independente pode ter uma história individual, conectar-se a outra carta independente ou ter uma relação pessoal com um dos arquétipos, sem que isso crie uma organização ou uma facção. Uma relíquia pode ter sido feita para matar um dragão; um vilarejo pode ter sido destruído durante essa caçada; um dragão pode ser temido pela Vigília ou venerado por um indivíduo dos Despertos. Essas conexões não alteram sua classificação nem concedem sinergias mecânicas automaticamente. Se um vínculo narrativo também produzir uma regra de jogo, essa regra precisa estar escrita no texto da carta.

Na coleção-base atual, as cartas 37–54, 61–63 são classificadas como independentes. Cartas Resposta 55–60 continuam associadas aos respectivos arquétipos, pois representam técnicas e respostas próprias de cada grupo.

**Exemplos de vínculo pessoal sem filiação:** o Urso de Pedra pode habitar um território reivindicado pelos Despertos de Orun sem obedecer a eles; a Serpente da Cinza pode caçar perto de assentamentos da Vigília sem fazer parte da Vigília; um Corvo Carniceiro pode seguir caravanas ferrúneas por se alimentar dos restos deixados por suas expedições. Esses vínculos são referências narrativas opcionais, não novas regras de jogo nem decisões de exclusividade.

### 1.7 Classes de cartas

As classes existentes são **Guerreiro, Mago, Guardião, Ladino e Monstro**. **Regra normativa de Classe (atualizada):** apenas cartas da categoria **Monstro** possuem Classe. **Magias** (Instantâneas, Permanentes e Equipamentos) e **Cartas Resposta** **não possuem Classe** e nunca satisfazem filtros ou sinergias baseadas em Classe. Classe é um atributo mecânico utilizado em condições e sinergias de monstros; não equivale a arquétipo, origem ou papel narrativo. Monstros independentes podem utilizar a classe Monstro sem que isso os transforme em uma facção.

---

## 2. Preparação, decks e zonas

### 2.1 Preparação

1. Cada jogador utiliza um deck de exatamente 30 cartas, com no máximo duas cópias de cada nome.
2. Cada jogador começa com 20 PV e compra sete cartas iniciais.
3. Não existe mulligan.
4. Um sorteio, equivalente a cara ou coroa, determina quem será o primeiro jogador.
5. Cada jogador mantém seu próprio deck, mão, campo e descarte. As cartas têm um dono permanente: o jogador cujo deck continha a carta no início da partida. O controlador é o jogador em cujo campo a carta está atualmente.
6. Quando um efeito coloca uma carta no campo adversário, a carta passa a ser controlada pelo adversário, mas continua pertencendo ao dono original. Quando sair do campo, vai para o descarte de seu dono, salvo texto explícito diferente.

### 2.2 Construção do deck

- É permitido combinar livremente cartas dos três arquétipos: Ferrúneos, Vigília de Véspera e Despertos de Orun. Cartas independentes podem completar qualquer deck e não pertencem a um quarto arquétipo.
- Não existe quantidade mínima ou máxima por arquétipo ou por categoria independente, além do tamanho total de 30 cartas e dos limites de cópias.
- **Limite definitivo aprovado:** cada deck pode conter no máximo **um Herói no total**. Como existe exatamente um Herói por arquétipo, o jogador escolhe, no máximo, um dos três Heróis existentes; também pode construir um deck sem Herói. O limite é uma regra de construção vigente, não uma recomendação automática do construtor de decks.
- Para as demais cartas, o limite é de duas cópias de cada nome.
- Cartas Resposta contam para as 30 cartas e obedecem ao limite de cópias aplicável à sua classificação. Nenhuma Carta Resposta é Herói nesta coleção.
- Não existe limite de tamanho da mão.

### 2.3 Campo e zonas

Cada jogador possui quatro colunas. Em cada coluna há:

- uma zona de monstro, que comporta no máximo um monstro;
- uma zona de magia, que comporta no máximo uma Magia Permanente que ocupe espaço.

Magias Instantâneas não ocupam zona permanente e vão para o descarte após a resolução. Equipamentos comuns ficam anexados abaixo do monstro e não ocupam a zona de magia. Equipamentos com o **selo de permanente** continuam anexados ao monstro, mas também ocupam a zona de magia da coluna correspondente. Uma zona ocupada por uma Magia Permanente ou por um equipamento selado não pode receber outra carta que precise daquele espaço.

Um monstro pode ter mais de um equipamento comum anexado, salvo se uma carta declarar limite. Todos os equipamentos anexados são visíveis. Cartas no campo nunca ficam viradas para baixo. Mãos e decks permanecem ocultos ao oponente; descartes são públicos.

### 2.4 Tipos de carta e descarte

- **Monstro:** ocupa uma zona de monstro.
- **Magia Instantânea:** é ativada, resolve e vai para o descarte.
- **Magia Permanente:** permanece na zona de magia ou anexada como equipamento, conforme seu tipo e selo.
- **Carta Resposta:** Magia Instantânea ativada da mão apenas quando seu gatilho específico ocorrer; é descartada depois de resolver.
- **Destruir:** remove a carta do campo e a envia ao descarte de seu dono.
- **Sacrificar:** remove um monstro do campo por custo ou efeito e o envia ao descarte de seu dono. Sacrifício não é destruição, salvo se uma carta disser expressamente que também destrói.

## 3. Estrutura do turno

### 3.1 Início do turno e compra

No início de **cada turno pessoal**, inclusive o primeiro turno pessoal de cada jogador, o jogador ativo compra uma carta. As sete cartas iniciais não substituem essa compra. Se não houver carta para comprar, o jogador perde imediatamente. A compra ocorre antes da Fase Inicial/Manutenção.

A ordem do turno é:

1. **Início do turno / Compra:** redefinir contadores “uma vez por turno” do jogador ativo e comprar uma carta. Efeitos disparados pela compra resolvem imediatamente após a compra e antes da Manutenção.
2. **Fase Inicial / Manutenção:** resolver os efeitos com gatilho de início de turno/manutenção.
3. **Fase de Ação:** realizar invocação normal, escolher ação bônus, ativar magias permitidas e resolver efeitos de ação.
4. **Fase de Combate:** o jogador ativo escolhe quais monstros atacam; ataques escolhidos são processados da Coluna 1 à Coluna 4.
5. **Fase Final:** resolver efeitos com gatilho de Fase Final; em seguida, expirar efeitos “até o fim do turno” e encerrar contadores temporários.

### 3.2 Primeiro turno

Como nenhum monstro pode atacar no turno em que entra em campo (Seção 5.1), o primeiro jogador não tem monstros aptos a atacar em seu primeiro turno; não existe regra separada de proibição de ataque. O segundo jogador pode realizar até duas Invocações Normais durante sua primeira Fase de Ação; essa compensação é universal e não depende do deck adversário. Ambos compram uma carta no início de seu primeiro turno pessoal, além das sete cartas iniciais. Nenhum monstro recém-invocado pode atacar antes de permanecer em campo durante um turno completo do adversário.

### 3.3 Efeitos de fase

Um efeito “no início da Fase de Ação” resolve depois da compra e da Manutenção, antes das decisões de ação do jogador. Um efeito “ao final da Fase de Ação” resolve depois que o jogador declara encerrada sua Fase de Ação e antes da Fase de Combate. Efeitos “na Fase Final” resolvem antes da expiração dos efeitos “até o fim do turno”.

## 4. Invocação e ações

### 4.1 Invocação normal

Em regra, o jogador pode realizar uma Invocação Normal por turno, durante sua Fase de Ação, colocando um monstro da própria mão em uma zona de monstro vazia do próprio lado. **Exceção universal de abertura:** o jogador que começa em segundo pode realizar até duas Invocações Normais durante sua primeira Fase de Ação. As duas invocações usam o limite normal ampliado daquele turno; não são Invocações Especiais e não consomem nem substituem a ação bônus. Não há limite de ATK ou restrição de arquétipo para a segunda invocação. Cada invocação precisa de uma zona vazia legal e resolve suas janelas de resposta, efeitos de entrada e contrapartidas normalmente. Se o jogador fizer apenas uma ou nenhuma, a oportunidade restante expira ao fim da Fase de Ação.

Não existe custo de mana, tributo ou pagamento adicional, salvo se uma carta estabelecer expressamente um custo. A invocação normal é independente da ação bônus. A partir do segundo turno pessoal de cada jogador, o limite volta a ser uma Invocação Normal por turno.

### 4.2 Invocação especial

Uma invocação executada por efeito é uma invocação especial e não consome a invocação normal. A carta que gera a invocação deve indicar a origem da carta, o lado do campo que recebe o monstro, o espaço/coluna ou critério de escolha e quaisquer restrições. Se não houver espaço legal, a invocação não acontece; nenhum recurso é pago, salvo custo expresso.

Efeitos podem invocar monstros no campo adversário. O dono da carta não muda, mas o controle passa ao jogador cujo campo recebeu o monstro. O jogador que iniciou a invocação é registrado como **invocador** para aplicar contrapartidas escritas como consequência para quem invoca.

Uma Invocação Especial não consome nenhuma das Invocações Normais disponíveis no turno. Independentemente de ser Invocação Normal ou Especial, nenhum monstro pode atacar no turno em que entra em campo; ele precisa cumprir a regra universal de preparação para combate da Seção 5.1.

### 4.3 Ação bônus voluntária

Uma vez por turno, durante sua Fase de Ação, o jogador pode escolher realizar **uma** destas ações ou não realizar nenhuma:

1. Mover voluntariamente um monstro aliado; ou
2. Sacrificar voluntariamente um monstro aliado elegível para comprar uma carta.

Mover voluntariamente impede o sacrifício voluntário naquele turno. Sacrificar voluntariamente impede o Mover voluntário naquele turno. Invocação normal e magias não são consumidas por essa escolha.

### 4.4 Sacrifício voluntário e por efeito

Um monstro só pode ser sacrificado voluntariamente se tiver sido invocado em um turno anterior e tiver permanecido no campo durante o turno adversário completo subsequente. Este é o mesmo marco temporal usado para liberar o monstro para atacar. Exemplo: um monstro invocado no turno A pode ser sacrificado no próximo turno A, depois de o jogador B ter realizado seu turno completo. Se o monstro entrar durante o turno B, a parte restante desse turno não conta; ele precisará permanecer durante o próximo turno completo de B. Efeitos podem ignorar a espera do sacrifício se disserem expressamente; isso não libera o monstro para atacar antes do prazo universal da Seção 5.1.

O sacrifício voluntário para compra consome a ação bônus e compra uma carta. Sacrifícios provocados por efeitos não consomem a ação bônus nem exigem a espera de um turno, salvo se o efeito disser o contrário. Se o sacrifício por efeito também determinar compra, a compra ocorre conforme o texto do efeito.

## 5. Combate e dano

### 5.1 Declaração de ataques

Durante a Fase de Combate, o jogador ativo decide manualmente, uma coluna por vez, se o monstro que ocupa sua zona de monstro naquela coluna atacará. Atacar é opcional; o aplicativo não sugere nem declara ataques pelo jogador. A decisão é feita quando a janela da coluna chega, depois de resolvidos os ataques das colunas anteriores. Cada monstro pode atacar no máximo uma vez por Fase de Combate. Não existe escolha livre de alvo: o alvo natural é o monstro adversário na mesma coluna.

**Preparação obrigatória para atacar:** um monstro só pode declarar ataque a partir de uma Fase de Combate de seu controlador que ocorra depois de ele ter permanecido em campo durante um turno completo do adversário após sua entrada. Portanto, ele nunca ataca no turno em que foi invocado. Quando é invocado durante o turno de seu próprio controlador, precisa permanecer durante o turno adversário seguinte e poderá atacar no próximo turno de seu controlador. Quando é invocado durante o turno do adversário — inclusive se um efeito o colocar no campo do outro jogador — o trecho restante daquele turno não conta; ele precisa permanecer durante o próximo turno completo do adversário e só poderá atacar no turno de seu controlador seguinte. A regra vale para todas as Invocações Normais e Especiais, independentemente do ATK, do dono original ou de quem iniciou o efeito. Se o monstro sair do campo e entrar novamente, um novo período de preparação começa. O motor não abre janela de declaração de ataque para um monstro ainda não preparado.

Um ataque pode ser declarado contra uma coluna vazia mesmo quando o adversário ainda possui monstros em outras colunas. Nesse caso, não há combate, mas o ataque causa dano de coluna vazia aos PV (Seção 5.3) e o evento “declarar ataque” ocorre e pode acionar efeitos especificamente escritos para esse evento.

### 5.2 Resolução entre monstros

Quando há um monstro adversário na mesma coluna, comparar o ATK de combate dos dois:

- Atacante com ATK maior: o defensor é destruído e seu controlador perde PV iguais à diferença.
- Defensor com ATK maior: o atacante é destruído e seu controlador perde PV iguais à diferença.
- ATK igual: ambos são destruídos e nenhum dano de diferença é causado aos PV.

Não existe HP individual. Efeitos, equipamentos, magias e Cartas Resposta podem alterar o resultado somente quando seu texto declarar a exceção de forma explícita.

### 5.3 Ataque a coluna vazia

Sempre que um monstro declarar ataque contra uma coluna vazia do lado adversário, o ataque causa aos PV dano igual ao **ATK de combate do atacante dividido por 3, arredondado para baixo**. A regra é universal e independe da presença de monstros nas outras colunas: aplica-se tanto quando o adversário controla outros monstros quanto quando não controla nenhum monstro em campo.

Não existe ataque de força total contra os PV por o campo adversário estar totalmente vazio. O que determina o resultado é exclusivamente a ocupação da coluna atacada:

- **Coluna ocupada por monstro adversário:** resolve combate normalmente, conforme a Seção 5.2.
- **Coluna vazia:** não há combate; o adversário perde PV iguais a `floor(ATK de combate ÷ 3)`. Nenhum monstro é destruído por esse ataque.

O cálculo usa o ATK de combate depois de todos os modificadores aplicáveis. Se o resultado da divisão arredondada para baixo for 0, o ataque ainda foi declarado: efeitos que respondem à declaração de ataque podem ocorrer normalmente, mas o dano aos PV será 0. A presença de monstros em outras colunas nunca transforma esse ataque em dano de outro valor.

### 5.4 Ordem e movimentação durante combate

As janelas de ataque são abertas na ordem Coluna 1, 2, 3 e 4. Antes de cada janela, o campo é reavaliado. Um monstro que ainda não atacou e for movido para uma coluna cuja janela ainda não foi resolvida pode atacar naquela coluna. Se for movido para uma coluna cuja janela já passou, não ganha um segundo ataque. Um monstro nunca ataca mais de uma vez no mesmo turno.

Se uma Carta Resposta ou efeito modificar o campo durante a resposta a um ataque, o ataque pendente é reavaliado: se o atacante deixou o campo ou não puder mais atacar, o ataque é cancelado; se houver monstro na coluna atacada após a resolução das respostas, esse monstro será o defensor; se a coluna estiver vazia, resolve-se ataque a coluna vazia conforme a Seção 5.3, independentemente de quantos monstros o adversário controle nas demais colunas.

### 5.5 Efeitos de combate

Efeitos que dizem “quando destruído em combate” só disparam quando a destruição resultar da comparação de ATK, inclusive empate. Destruição por magia ou efeito não conta como destruição em combate. Dano adicional aos PV é aplicado além do dano normal de diferença, salvo texto que o substitua. Prevenções e reduções aos PV não impedem a destruição do monstro, salvo se o efeito disser expressamente. Um efeito que substitui a destruição, como Muralha de Pedra, é aplicado antes de concluir o resultado do combate; nesse caso, o monstro protegido permanece em campo e as perdas de PV explicitamente canceladas pelo equipamento não são aplicadas.

## 6. Movimentação

Há três operações distintas:

| Operação | Origem | Consome ação bônus? | Equipamentos | Modificadores de ATK |
|---|---|---:|---|---|
| Mover voluntário | Escolha do jogador em sua Fase de Ação | Sim | Destrói e descarta | Remove todos |
| Mover por efeito | Carta, magia, habilidade ou Carta Resposta | Não | Destrói e descarta | Remove todos |
| Trocar de Posição | Efeito, magia ou Carta Resposta | Não | Preserva | Preserva |

### 6.1 Mover

Mover desloca um monstro para uma zona de monstro vazia do mesmo lado. Colunas são adjacentes somente quando seus números diferem em 1: Coluna 1 é adjacente apenas à 2; Coluna 2 à 1 e 3; Coluna 3 à 2 e 4; Coluna 4 apenas à 3. Não existe conexão entre as Colunas 1 e 4. O Mover voluntário só pode ser escolhido pelo controlador durante a própria Fase de Ação e consome a ação bônus. Um Mover por efeito só pode afetar os alvos e lados expressamente indicados pela carta e não consome ação bônus.

Sempre que um monstro sofre Mover, todos os equipamentos anexados a ele são destruídos e enviados ao descarte de seus donos; todos os modificadores de ATK ativos são removidos, positivos e negativos. O efeito se aplica tanto a Mover voluntário quanto a Mover por efeito. Restrições como a do Colosso da Bigorna e imunidades como a da Sentinela de Aço podem impedir o Mover quando o texto as tornar aplicáveis.

### 6.2 Trocar de Posição

Trocar de Posição troca os espaços de dois monstros aliados que já ocupam zonas de monstro. Só ocorre por efeito, magia ou Carta Resposta. Não consome ação bônus, não destrói equipamentos e não remove nem recalcula modificadores por causa da troca. Ambos os monstros continuam com os mesmos equipamentos e modificadores após a troca.

### 6.3 Regras comuns

Se o espaço de destino não estiver vazio ou se os alvos exigidos não forem válidos, a operação não é executada. A operação não gera uma ação alternativa automática. Movimentos por efeitos podem ocorrer várias vezes no turno se cada ocorrência for legitimamente gerada. Não existe limite numérico geral de Mover por efeitos ou Trocar de Posição.

## 7. Magias, equipamentos e descarte

### 7.1 Ativação de magias

Magias Instantâneas e Magias Permanentes comuns são ativadas durante a Fase de Ação de seu controlador. Não existe limite numérico geral de magias por turno; o jogador pode ativar quantas conseguir resolver legalmente. Cartas Resposta são a exceção e podem ser ativadas no turno adversário somente quando seus gatilhos específicos forem satisfeitos.

Uma magia que exige alvo só pode ser ativada quando houver pelo menos um alvo legal. O alvo é escolhido na ativação e revalidado na resolução. Se ficar inválido, a magia vai para o descarte sem executar a parte que dependia daquele alvo; efeitos independentes restantes ainda resolvem. Toda Magia Instantânea vai para o descarte após sua resolução, mesmo que seu efeito tenha sido cancelado ou não tenha encontrado alvo na resolução.

**Reciclagem:** uma vez por turno, durante sua Fase de Ação, o jogador pode descartar da mão uma Magia Instantânea que não seja Carta Resposta e que não possa ser ativada legalmente naquele momento (sem alvo ou condição válida) para comprar uma carta. Não consome Invocação Normal nem ação bônus. Não pode ser usada se o deck tiver 5 cartas ou menos.

### 7.2 Permanentes e equipamentos

Uma Magia Permanente que não seja equipamento ocupa a zona de magia da coluna indicada. Só pode existir uma carta ocupando aquela zona. Se a zona estiver ocupada, outra carta que precise dela não pode ser ativada ali.

Equipamentos são ativados da mão durante a Fase de Ação, salvo se um efeito os colocar diretamente em campo. Equipamento comum vincula-se ao monstro indicado e fica visualmente abaixo dele; não ocupa zona de magia e pode ser anexado mesmo quando a zona de magia da coluna estiver ocupada. Equipamento com o **selo de permanente** também fica vinculado, mas ocupa a zona de magia da coluna; precisa de zona vazia para ser ativado. Um equipamento só pode ser anexado a um monstro válido conforme seu texto. Entre as cartas 01–62 desta versão, Lâmina Rubra, Placa de Têmpera e Muralha de Pedra são equipamentos comuns, sem selo de permanente.

Uma Magia Permanente anexada como equipamento continua contando como Magia Permanente para efeitos que verificam se um jogador controla Magias Permanentes. O fato de um equipamento comum não ocupar a zona de magia altera apenas a ocupação do espaço, não sua categoria.

Quando um monstro equipado é destruído, sacrificado ou removido do campo, todos os equipamentos anexados também são enviados ao descarte, salvo exceção literal. Quando o monstro sofre Mover, todos os equipamentos são destruídos e descartados. Trocar de Posição preserva equipamentos.

Efeitos que destroem uma Magia Permanente podem escolher tanto uma carta ocupando a zona de magia quanto equipamento anexado, se o texto disser que atinge equipamentos/permanentes vinculados. Destruir equipamento não destrói o monstro equipado.

### 7.3 Visibilidade

Nenhuma carta é colocada virada para baixo. Todas as cartas no campo e no descarte são públicas. Mão e deck permanecem ocultos, exceto quando um efeito revelar cartas.

## 8. Efeitos, prioridades e Cartas Resposta

### 8.1 Efeitos obrigatórios e opcionais

- Texto com “pode” representa uma escolha opcional do controlador. O motor não a executa automaticamente nem recomenda seu uso. A oportunidade opcional ocorre uma única vez para aquele gatilho; se o controlador passar, não pode voltar atrás após ver o resultado de outros efeitos do mesmo evento.
- Texto obrigatório resolve automaticamente quando o gatilho e as condições são satisfeitos.
- Quando há vários alvos ou escolhas, o controlador escolhe manualmente o alvo/ordem permitido pelo texto.
- O motor calcula resultados e valida legalidade, mas não toma decisões estratégicas pelo jogador.

### 8.2 Janelas de resposta e Cartas Resposta

Cartas Resposta são Magias Instantâneas ativadas diretamente da mão, sem serem baixadas. A carta precisa definir o gatilho exato. Uma Carta Resposta não pode ser ativada apenas por estar na mão; seu evento precisa estar pendente e suas condições devem ser válidas.

Ao ocorrer um evento que abra resposta:

1. O evento é identificado, mas seus efeitos principais ainda não resolvem.
2. O jogador que não iniciou o evento tem a primeira oportunidade de ativar uma Carta Resposta válida.
3. Em seguida, o jogador que iniciou o evento pode responder com uma Carta Resposta válida.
4. Os jogadores alternam oportunidades até ambos passarem consecutivamente.
5. Cartas Resposta ativadas são resolvidas em ordem inversa à ativação (a última ativada resolve primeiro). Antes de cada resolução, o gatilho e o alvo são revalidados. Se a condição deixou de existir, a Carta Resposta resolve sem efeito e vai ao descarte.
6. Depois da cadeia de respostas, o evento original continua se ainda for válido e não tiver sido cancelado ou substituído.

Uma cópia de cada nome de Carta Resposta pode responder ao mesmo evento. Cartas Resposta de nomes diferentes podem responder ao mesmo evento se suas condições ainda forem válidas. A mesma carta física só pode ser ativada uma vez; a carta vai ao descarte após resolver. Uma Carta Resposta não pode responder à própria ativação, salvo se seu texto declarar isso expressamente.

### 8.3 Prioridade geral de resolução

Depois das Cartas Resposta e de suas respostas:

1. Magias têm prioridade sobre efeitos de monstros quando ambos disputam resolução no mesmo evento e na mesma coluna.
2. Em seguida, resolvem os efeitos controlados pelo jogador da vez; depois, os efeitos do adversário.
3. Dentro de cada lado, a ordem é Coluna 1, 2, 3 e 4.
4. Efeitos sem vínculo com uma coluna resolvem depois dos efeitos vinculados às colunas.
5. Se o mesmo jogador tiver dois ou mais efeitos da mesma prioridade na mesma coluna e no mesmo momento, ele escolhe a ordem. Após cada efeito, o estado é atualizado e os alvos/condições dos efeitos restantes são revalidados.

### 8.4 Eventos gerados por outros efeitos e ciclos

Quando um evento ocorre, o motor registra todos os efeitos que foram disparados por ele e resolve essa lista na ordem estabelecida. Eventos novos gerados por esses efeitos entram numa fila e só começam depois de terminar a lista do evento atual; cada evento novo passa por sua própria janela de Cartas Resposta. Um efeito resolve integralmente antes dos eventos que ele próprio gerar serem processados. Cada efeito disparado por um evento só pode resolver uma vez para aquele mesmo evento, salvo texto que declare repetição. A mesma carta não pode gerar uma cadeia infinita repetindo a si própria ou alternando efeitos sem uma nova decisão do jogador. Se uma sequência repetir exatamente o mesmo estado e a mesma cadeia de efeitos sem produzir uma nova decisão ou mudança persistente, a repetição é encerrada e o evento duplicado não é processado novamente. Essa proteção não limita movimentos legítimos por turno; impede somente ciclos sem progresso.

## 9. ATK, modificadores e contrapartidas

### 9.1 ATK e cálculo

Cada monstro possui ATK base. ATK base permanece constante salvo texto expresso. ATK atual é calculado automaticamente. ATK nunca pode ficar abaixo de 0. O ATK base listado na carta é o valor usado para condições que dizem especificamente “ATK base”; as condições que dizem “ATK atual” usam o valor após modificadores.

### 9.2 Modificador persistente único

Cada monstro pode ter apenas um modificador persistente de ATK ativo por vez, seja bônus, penalidade ou efeito contínuo. Se já houver um modificador persistente, a nova aplicação é ignorada, salvo texto expresso que diga “substitua o modificador atual”.

Um modificador persistente registra sua fonte, valor, alvo e duração. Efeitos contínuos que dependem do estado do tabuleiro são recalculados automaticamente. Se a condição contínua deixar de existir, o modificador é removido; se voltar a existir, pode ser reaplicado, respeitando a regra do modificador único.

Uma remoção simples remove o modificador atual, mas não silencia sua fonte contínua; a fonte pode reaplicá-lo na próxima atualização de estado causada por mudança no campo ou nova janela de evento. Uma carta pode declarar que silencia ou suspende a fonte até determinado momento. Falha de Têmpera faz isso até o fim do turno para o alvo; Dissipar Encanto remove apenas a aplicação atual e não permite reaplicação dentro da mesma resolução. Se duas ou mais fontes contínuas tentarem aplicar um modificador ao mesmo monstro na mesma atualização, aplica-se primeiro a fonte de maior prioridade segundo a Seção 8; as demais são ignoradas enquanto o espaço de modificador estiver ocupado.

### 9.3 Modificadores exclusivos de combate

Efeitos expressamente descritos como “ATK de combate”, “somente neste combate” ou equivalentes não ocupam o espaço do modificador persistente. Eles são aplicados apenas ao cálculo daquele confronto, podem acumular entre si e expiram ao fim do combate. Somam-se ao ATK atual para determinar vencedor, empate e diferença de dano. Não deixam bônus ou penalidades no monstro depois do combate.

### 9.4 Proteção e redução de dano aos PV

Reduções de dano aos PV provenientes de efeitos diferentes são cumulativas e são aplicadas depois de calcular o dano bruto. O dano final não pode ser inferior a 0. A redução não impede a destruição do monstro derrotado. Por isso, Placa de Têmpera e Tartaruga Couraçada podem somar suas reduções quando ambas forem aplicáveis.

### 9.5 Heróis, faixa de ATK e contrapartidas

Herói é uma classificação especial e única, aplicada a exatamente uma carta de monstro de cada um dos três arquétipos. Os únicos Heróis são: **Colosso da Bigorna** (Ferrúneos), **Arauto da Cinza** (Vigília de Véspera) e **Titã de Obsidiana** (Despertos de Orun). Nenhum segundo Herói distinto poderá ser criado para qualquer um desses arquétipos em atualizações futuras, salvo se uma revisão estrutural expressa dessa regra for aprovada pelo usuário.

- **Somente Heróis podem ter ATK base igual ou superior a 7.**
- Todo monstro que não seja Herói tem ATK base máximo de **6**.
- A restrição incide sobre o ATK base impresso. Modificadores persistentes e bônus exclusivos de combate ainda podem fazer o ATK atual ou o ATK de combate ultrapassar 6; isso não transforma o monstro em Herói nem viola o limite de ATK base.
- Cada deck de 30 cartas pode conter **no máximo um Herói no total**, e no máximo uma cópia desse Herói. O jogador pode escolher qualquer um dos três Heróis existentes ou não incluir nenhum.
- O limite de um Herói por deck está **aprovado e vigente**. Qualquer alteração futura exige uma decisão e atualização formal.
- Todo Herói deve possuir uma contrapartida negativa explícita, mensurável e ligada à sua invocação ou permanência em campo. A contrapartida pode impor uma perda de PV, beneficiar o oponente, conceder recursos ao adversário ou restringir ações do próprio controlador.
- O invocador é o jogador que realizou a Invocação Normal ou controlou o efeito que realizou a Invocação Especial. Uma perda de PV exigida como contrapartida é aplicada ao invocador, mesmo que o Herói tenha entrado no campo adversário.
- Quando uma contrapartida depender de o Herói permanecer em campo, ela termina assim que ele sair da zona de monstro, salvo texto explícito diferente. Se a contrapartida estiver vinculada ao invocador, o jogo mantém registrado quem iniciou a invocação até a contrapartida terminar.

As unidades de elite podem ser ameaçadoras por habilidades, proteção, posicionamento e efeitos de combate, mas não podem ultrapassar ATK base 6 se não forem Heróis. Não há custo de mana associado ao número 7: o jogo continua sendo Zero Mana; a faixa 7+ refere-se exclusivamente ao ATK base.

## 10. PV, compra e condições de derrota

- Cada jogador começa com 20 PV.
- PV não podem ultrapassar 20. Toda cura ou ganho de PV que ultrapassaria 20 é limitado a 20; o excesso é perdido.
- PV podem chegar a valores negativos durante uma sequência. A derrota é verificada ao final do lote indivisível do evento atual: primeiro terminam a cadeia de Cartas Resposta, o efeito que gerou o evento e todos os efeitos obrigatórios disparados por esse evento; então, se um jogador estiver com 0 PV ou menos, perde. Se ambos estiverem com 0 PV ou menos nesse mesmo lote, há empate.
- Dano de combate por diferença, dano de ataque a coluna vazia, dano adicional e efeitos de cartas são perdas de PV. Cada fonte é aplicada conforme seu texto.
- Se os dois jogadores chegarem a 0 PV ou menos no mesmo lote de resolução, a partida termina empatada. Se somente um jogador chegar a 0 ou menos, ele perde e a partida termina antes de iniciar um novo evento ou uma nova coluna.
- Um jogador não perde apenas por ter o deck vazio. Perde quando uma compra obrigatória ou escolhida for solicitada e não houver carta disponível.
- Compras múltiplas são resolvidas uma a uma. Se o jogador tiver menos cartas do que o efeito pede, compra as disponíveis e perde ao tentar realizar a próxima compra sem carta.
- Não existe limite máximo de cartas na mão.
- Não existe limite máximo de turnos. A partida termina somente por condição de vitória/derrota ou empate simultâneo.

## 11. Catálogo oficial de cartas — 63 cartas

O catálogo contém 63 cartas. As cartas 01–12 pertencem aos Ferrúneos; 13–24 à Vigília de Véspera; 25–36 aos Despertos de Orun; 37–54 e 61–63 são independentes; 55–60 são Cartas Resposta associadas aos três arquétipos. As cartas independentes podem ser usadas em qualquer deck e não formam uma quarta facção.

### 11.1 Ferrúneos — cartas 01 a 12

#### 01. Colosso da Bigorna
- **Arquétipo:** Ferrúneos | **Classe:** Guardião | **Tipo:** Monstro | **ATK base:** 7 | **Papel:** Herói
- **Efeito de entrada:** quando esta carta entrar em campo, seu invocador pode procurar no próprio deck uma Magia Permanente de Ferrúneos que seja equipamento comum (Lâmina Rubra ou Placa de Têmpera) e anexá-la diretamente a esta carta. Revele a carta escolhida e embaralhe o deck. Se não houver equipamento válido no deck, nada acontece. Esta busca/equipagem não ocupa a zona de magia.
- **Contrapartida:** enquanto esta carta permanecer em campo, seu controlador não pode realizar Mover voluntário nem controlar efeitos que realizem Mover em qualquer monstro aliado, inclusive nesta própria carta. Trocar de Posição continua permitido. A restrição termina quando esta carta sai do campo.

#### 02. Mestre da Forja
- **Arquétipo:** Ferrúneos | **Classe:** Guerreiro | **Tipo:** Monstro | **ATK base:** 5
- **Efeito de entrada:** ao ser invocado, adiciona à mão uma Magia Permanente de Ferrúneos do próprio deck, se houver, e embaralha o deck.

#### 03. Martelo de Escória
- **Arquétipo:** Ferrúneos | **Classe:** Guerreiro | **Tipo:** Monstro | **ATK base:** 3
- **Efeito obrigatório:** no início da Fase de Ação de seu controlador, se esta carta não tiver modificador persistente de ATK ativo, recebe +2 ATK até o fim do turno. O bônus ocupa o modificador persistente único.

#### 04. Sentinela de Aço
- **Arquétipo:** Ferrúneos | **Classe:** Guardião | **Tipo:** Monstro | **ATK base:** 5
- **Efeito contínuo:** enquanto houver uma Magia Permanente aliada na mesma coluna, incluindo equipamento vinculado que seja Magia Permanente, esta carta não pode ser alvo de efeitos Mover controlados pelo oponente. A proteção não impede Trocar de Posição.

#### 05. Aprendiz da Bigorna
- **Arquétipo:** Ferrúneos | **Classe:** Guerreiro | **Tipo:** Monstro | **ATK base:** 2
- **Efeito:** quando esta carta for sacrificada para a compra voluntária, seu controlador pode causar 1 PV de dano direto ao oponente.

#### 06. Operário Fundidor
- **Arquétipo:** Ferrúneos | **Classe:** Guardião | **Tipo:** Monstro | **ATK base:** 3
- **Efeito de entrada:** ao entrar em campo, se seu controlador controlar **outro** monstro aliado de classe Guerreiro ou Guardião, recebe +2 ATK como modificador único.

#### 07. Lâmina Rubra
- **Arquétipo:** Ferrúneos | **Tipo:** Magia Permanente / equipamento vinculado comum
- **Ativação:** durante a Fase de Ação, pode ser ativada da mão e anexada a um monstro aliado na mesma coluna. Por ser equipamento comum, não precisa de zona de magia vazia.
- **Efeito:** o monstro equipado deve estar sem modificador persistente de ATK ativo; recebe +2 ATK como modificador único. Não pode ser anexada a um monstro que já tenha modificador persistente ativo. É destruída quando o monstro equipado sofre Mover. Como equipamento comum vinculado, fica abaixo do monstro e não ocupa a zona de magia.

#### 08. Placa de Têmpera
- **Arquétipo:** Ferrúneos | **Tipo:** Magia Permanente / equipamento vinculado comum
- **Ativação:** durante a Fase de Ação, pode ser ativada da mão e anexada a um monstro aliado na mesma coluna. Por ser equipamento comum, não precisa de zona de magia vazia.
- **Efeito:** quando o monstro equipado perde um combate por ter ATK menor que o oponente, reduz em 1 (mínimo 0) a perda total de PV que seu controlador sofreria naquele combate, incluindo dano adicional explicitamente ligado ao mesmo ataque. O monstro derrotado continua sendo destruído normalmente. Em empate, o efeito não se aplica porque nenhum monstro tem ATK menor. A redução acumula com outras fontes de prevenção de dano. É destruída quando o monstro equipado sofre Mover.

#### 09. Fornalha da Linha
- **Arquétipo:** Ferrúneos | **Tipo:** Magia Permanente que ocupa zona de magia
- **Efeito:** ocupa a zona de magia de uma coluna. Monstros aliados invocados naquela coluna recebem +1 ATK até o fim do turno em que forem invocados. O bônus respeita o modificador único.

#### 10. Desmontar Peça
- **Arquétipo:** Ferrúneos | **Tipo:** Magia Instantânea
- **Efeito:** destrói uma Magia Permanente no campo do oponente, incluindo equipamento vinculado. Se o oponente não controlar nenhuma Magia Permanente em campo, incluindo equipamentos vinculados, seu controlador compra uma carta.

#### 11. Reparo de Campo
- **Arquétipo:** Ferrúneos | **Tipo:** Magia Instantânea
- **Condição:** seu controlador deve controlar pelo menos um monstro aliado com equipamento anexado.
- **Efeito:** restaura 2 PV de seu controlador. Se ele controlar dois ou mais monstros equipados, restaura 3 PV em vez de 2. O total nunca ultrapassa 20 PV.

#### 12. Falha de Têmpera
- **Arquétipo:** Ferrúneos | **Tipo:** Magia Instantânea
- **Alvo:** um monstro do oponente com modificador persistente de ATK ativo.
- **Efeito:** remove o modificador persistente de ATK atual daquele monstro e suspende a fonte específica que o gerou para esse alvo até o fim do turno. A fonte não pode reaplicar o mesmo modificador ao mesmo alvo durante esse período. Não destrói equipamento, não remove modificadores exclusivos de combate e não remove outros efeitos da carta-fonte.

### 11.2 Vigília de Véspera — cartas 13 a 24

#### 13. Espectro da Brasa
- **Arquétipo:** Vigília de Véspera | **Classe:** Mago | **Tipo:** Monstro | **ATK base:** 3
- **Efeito contínuo:** recebe +1 ATK por cada espaço de monstro vazio nos dois campos, até o máximo de +3 ATK. O cálculo é atualizado automaticamente quando os espaços ocupados mudam e utiliza um único modificador de ATK.

#### 14. Arauto da Cinza
- **Arquétipo:** Vigília de Véspera | **Classe:** Guerreiro | **Tipo:** Monstro | **ATK base:** 7 | **Papel:** Herói
- **Contrapartida:** enquanto permanecer na zona de monstro, no início da Fase Final de seu controlador, destrói uma Magia Permanente que ele controla, se houver. A contrapartida termina quando esta carta sai do campo.

#### 15. Cão de Fuligem
- **Arquétipo:** Vigília de Véspera | **Classe:** Ladino | **Tipo:** Monstro | **ATK base:** 4
- **Efeito de entrada:** ao entrar em campo, seu controlador pode realizar Mover com um monstro do oponente para uma coluna adjacente vazia do lado do oponente. A movimentação destrói equipamentos vinculados e remove modificadores de ATK do monstro movido.

#### 16. Piromante da Fenda
- **Arquétipo:** Vigília de Véspera | **Classe:** Mago | **Tipo:** Monstro | **ATK base:** 3
- **Efeito:** no início da Fase de Ação de seu controlador, se o oponente tiver três ou mais cartas na mão, o oponente perde 1 PV.

#### 17. Rastreador de Brasas
- **Arquétipo:** Vigília de Véspera | **Classe:** Ladino | **Tipo:** Monstro | **ATK base:** 3
- **Efeito:** depois que esta carta destruir um monstro adversário em combate, seu controlador pode realizar Mover com ela para um espaço de monstro aliado vazio. O Mover destrói equipamentos vinculados e remove modificadores de ATK.

#### 18. Vigia das Cinzas
- **Arquétipo:** Vigília de Véspera | **Classe:** Guardião | **Tipo:** Monstro | **ATK base:** 4
- **Efeito contínuo:** enquanto seu controlador não controlar nenhuma Magia Permanente em campo, esta carta recebe +1 ATK. Contam tanto as Magias Permanentes que ocupam zonas de magia quanto as Magias Permanentes anexadas como equipamentos comuns ou selados.

#### 19. Rajada Repulsora
- **Arquétipo:** Vigília de Véspera | **Tipo:** Magia Instantânea
- **Efeito:** escolha um monstro do oponente e realize Mover com ele para um espaço de monstro vazio do próprio lado dele. O movimento destrói equipamentos vinculados e remove modificadores de ATK.

#### 20. Fagulha de Ruptura
- **Arquétipo:** Vigília de Véspera | **Tipo:** Magia Instantânea
- **Efeito:** se seu controlador controlar um monstro de classe Mago ou Ladino, o oponente perde 2 PV.

#### 21. Fumaça Cegante
- **Arquétipo:** Vigília de Véspera | **Tipo:** Magia Instantânea
- **Alvo:** um monstro do oponente sem modificador persistente de ATK ativo.
- **Efeito:** aplica -2 ATK até o fim do turno como modificador persistente único. Se todos os monstros adversários tiverem um modificador persistente ativo, esta carta não pode ser ativada.

#### 22. Pira de Cinzas
- **Arquétipo:** Vigília de Véspera | **Tipo:** Magia Permanente que ocupa zona de magia
- **Efeito:** toda vez que um monstro for destruído em qualquer coluna, coloque um marcador de Cinza nesta carta, até o máximo de três. Cada monstro destruído conta separadamente, inclusive destruição por efeito; se dois monstros forem destruídos no mesmo combate, são dois marcadores. Todas as destruições do mesmo lote simultâneo são contadas antes de verificar o limite. Quando o total alcançar ou ultrapassar três marcadores, envie esta carta ao descarte e o oponente perde 2 PV uma única vez. Marcadores excedentes do mesmo lote não geram uma segunda ativação.

#### 23. Vento de Brasa
- **Arquétipo:** Vigília de Véspera | **Tipo:** Magia Instantânea
- **Efeito:** permite Trocar de Posição entre dois monstros aliados ocupados. Equipamentos e modificadores são preservados. Não consome a ação bônus.

#### 24. Extinção de Chamas
- **Arquétipo:** Vigília de Véspera | **Tipo:** Magia Instantânea
- **Condição de ativação:** deve existir pelo menos uma Magia Permanente em zona de magia ou um equipamento vinculado em alguma coluna de qualquer campo.
- **Efeito:** escolha uma coluna que contenha pelo menos uma dessas cartas. Destrua todas as Magias Permanentes que ocupem a zona de magia dessa coluna nos dois campos e todos os equipamentos vinculados a monstros nessa mesma coluna, dos dois lados. Monstros não são afetados. Esta carta funciona como limpeza bilateral de uma coluna e pode destruir cartas do próprio controlador.

### 11.3 Despertos de Orun — cartas 25 a 36

#### 25. Titã de Obsidiana
- **Arquétipo:** Despertos de Orun | **Classe:** Guardião | **Tipo:** Monstro | **ATK base:** 8 | **Papel:** Herói
- **Contrapartida de entrada:** quando esta carta entrar em campo, seu invocador perde 2 PV. O oponente do invocador compra uma carta e, depois disso, pode invocar especialmente um monstro de sua própria mão com ATK base até 4 em um espaço vazio do próprio lado. Essa invocação especial não consome a invocação normal. Se não houver monstro elegível ou espaço vazio, somente a invocação especial deixa de ocorrer; a perda de 2 PV do invocador e a compra do oponente ainda são resolvidas.
- **Contrapartida contínua:** removida  (substituída pela compra do oponente na entrada).

#### 26. Golias Rúnico
- **Arquétipo:** Despertos de Orun | **Classe:** Guerreiro | **Tipo:** Monstro | **ATK base:** 6
- **Contrapartida:** enquanto permanecer na zona de monstro, a Coluna 4 do lado de seu controlador não pode receber invocações normais ou especiais. A restrição termina quando esta carta sai do campo.

#### 27. Devorador de Pedra
- **Arquétipo:** Despertos de Orun | **Classe:** Monstro | **Tipo:** Monstro | **ATK base:** 6 | **Papel:** Unidade de elite
- **Efeito — Mandíbula de Ruína:** quando esta carta destruir um monstro adversário em combate e permanecer em campo após a resolução daquele combate, seu controlador pode destruir uma Magia Permanente controlada pelo adversário na mesma coluna do combate. O alvo pode ser uma Magia Permanente na zona de magia ou um equipamento vinculado a um monstro naquela coluna. O efeito é opcional. Se não houver alvo legal, nada acontece.
#### 28. Guardião do Monólito
- **Arquétipo:** Despertos de Orun | **Classe:** Guardião | **Tipo:** Monstro | **ATK base:** 5
- **Efeito contínuo:** enquanto esta carta permanecer na zona de monstro, monstros aliados dos Despertos de Orun em colunas imediatamente adjacentes à sua coluna recebem proteção de posição: o oponente não pode realizar Mover por efeito sobre eles. Colunas 1 e 4 não são adjacentes entre si; não existe adjacência circular. Trocar de Posição continua permitido.
- **Contrapartida:** o controlador não pode ativar uma Magia Permanente que ocupe a zona de magia da mesma coluna do Guardião. Equipamentos comuns que não ocupam a zona de magia continuam permitidos. A proteção e a restrição terminam quando esta carta sai do campo.

#### 29. Escavador de Rocha
- **Arquétipo:** Despertos de Orun | **Classe:** Guerreiro | **Tipo:** Monstro | **ATK base:** 4
- **Efeito de entrada:** ao entrar em campo, se seu controlador controlar outro monstro aliado dos Despertos de Orun com ATK base 5 ou mais, compra uma carta. A condição recompensa a presença de unidades pesadas do arquétipo e não exige que o deck contenha um segundo Herói.

#### 30. Baluarte de Basalto
- **Arquétipo:** Despertos de Orun | **Classe:** Guardião | **Tipo:** Monstro | **ATK base:** 4
- **Efeito contínuo:** enquanto permanecer em campo, efeitos do oponente não podem reduzir o ATK atual de monstros aliados dos Despertos de Orun com ATK base 6 ou mais. Isso inclui aplicar modificador negativo ou remover um modificador positivo. Não impede a limpeza de modificadores causada por Mover, nem altera ATK de combate temporário.

#### 31. Demolidor de Colunas
- **Arquétipo:** Despertos de Orun | **Classe:** Guerreiro | **Tipo:** Monstro | **ATK base:** 4
- **Efeito:** quando esta carta atacar um monstro adversário com ATK atual igual ou superior a 5, recebe +2 ATK de combate somente naquele confronto. O bônus não ocupa o modificador persistente e termina após o combate.

#### 32. Arauto Sísmico
- **Arquétipo:** Despertos de Orun | **Classe:** Mago | **Tipo:** Monstro | **ATK base:** 4
- **Efeito de entrada:** ao ser invocado, seu controlador pode Trocar de Posição entre dois monstros aliados ocupados. A escolha é opcional, não consome ação bônus e preserva equipamentos e modificadores. Se não houver dois monstros aliados ocupados, nada acontece.

#### 33. Tremor de Terra
- **Arquétipo:** Despertos de Orun | **Tipo:** Magia Instantânea
- **Efeito:** todos os monstros em campo com ATK atual igual ou inferior a 3 recebem -1 ATK até o fim do turno, respeitando a regra do modificador único.

#### 34. Muralha de Pedra
- **Arquétipo:** Despertos de Orun | **Tipo:** Magia Permanente / equipamento vinculado comum
- **Ativação:** durante a Fase de Ação, pode ser ativada da mão e anexada a um monstro aliado em qualquer coluna. Por ser equipamento comum, não precisa de zona de magia vazia.
- **Efeito:** uma única vez enquanto estiver anexada, quando o monstro equipado seria destruído pelo resultado de um combate, destrua Muralha de Pedra em vez dele; o monstro permanece em campo. Nenhuma perda de PV causada pela diferença de ATK ou por dano adicional explicitamente ligado àquele ataque é aplicada ao seu controlador. Efeitos independentes disparados pela destruição de outras cartas continuam a resolver. A Muralha é enviada ao descarte. Trocar de Posição preserva o vínculo.

#### 35. Oferenda de Rocha
- **Arquétipo:** Despertos de Orun | **Tipo:** Magia Instantânea
- **Condição:** deve haver na mão do controlador um **Titã de Obsidiana** e uma zona de monstro vazia legal para invocá-lo.
- **Efeito:** ativada na Fase de Ação imediatamente antes da invocação do Titã de Obsidiana, cancela somente a perda de 2 PV que seria aplicada ao invocador pela contrapartida de entrada do Herói. O oponente do invocador ainda compra uma carta e, depois disso, pode invocar especialmente um monstro de sua própria mão com ATK base até 4 em um espaço vazio do próprio lado. Essa invocação especial não consome a invocação normal. Se não houver monstro elegível ou espaço vazio, somente a invocação especial deixa de ocorrer; a compra do oponente ainda é resolvida. Oferenda de Rocha não cancela a compra nem a oportunidade de invocação especial concedida ao oponente. Afeta somente uma invocação do Titã de Obsidiana.

#### 36. Fratura Tectônica
- **Arquétipo:** Despertos de Orun | **Tipo:** Magia Instantânea
- **Alvo:** um monstro do oponente com modificador positivo de ATK ativo.
- **Efeito:** escolha o monstro e suspenda todos os seus modificadores positivos de ATK somente durante seu próximo combate neste turno. Os modificadores continuam anexados/registrados e voltam a valer após esse combate. Modificadores negativos permanecem ativos. Se o monstro não participar de combate neste turno, nenhum modificador é removido; a suspensão expira no fim do turno.

### 11.4 Cartas independentes — cartas 37 a 54

#### 37. Corvo Carniceiro
- **Categoria:** Independente | **Classe:** Monstro | **Tipo:** Monstro | **ATK base:** 2
- **Efeito:** sempre que esta carta for sacrificada por qualquer método, o jogador que a controlava imediatamente antes do sacrifício compra uma carta adicional. Se o sacrifício for a ação bônus voluntária de compra, ele compra primeiro a carta normal da ação e depois a carta adicional deste efeito. Se for sacrificado por outro efeito que não conceda compra, este efeito ainda concede uma compra. Comprar sem carta disponível causa derrota.

#### 38. Lobo das Colunas
- **Categoria:** Independente | **Classe:** Monstro | **Tipo:** Monstro | **ATK base:** 4
- **Efeito de entrada:** se for invocado na Coluna 1 ou na Coluna 4, recebe +1 ATK até o fim do turno.

#### 39. Urso de Pedra
- **Categoria:** Independente | **Classe:** Monstro | **Tipo:** Monstro | **ATK base:** 5
- **Efeito:** quando esta carta for destruída em combate, o controlador do monstro adversário que participou daquele mesmo combate perde 1 PV adicional. Em empate, ambos os monstros são destruídos e o controlador do outro monstro perde 1 PV adicional. Não ocorre se Urso de Pedra for removido por efeito fora de combate.

#### 40. Víbora da Fenda
- **Categoria:** Independente | **Classe:** Monstro | **Tipo:** Monstro | **ATK base:** 3
- **Efeito de entrada:** ao entrar em campo, seu controlador pode escolher um monstro adversário na mesma coluna que não tenha modificador persistente de ATK ativo. O alvo recebe -1 ATK até o fim do turno como seu modificador persistente único. Se não houver alvo válido, o efeito não pode ser ativado.

#### 41. Coruja Vigia
- **Categoria:** Independente | **Classe:** Monstro | **Tipo:** Monstro | **ATK base:** 2
- **Efeito de entrada:** ao ser invocada, olhe até duas cartas disponíveis do topo do próprio deck, devolva-as na ordem que escolher e compre uma carta. Se tentar comprar com o deck vazio, perde a partida.

#### 42. Javali de Carga
- **Categoria:** Independente | **Classe:** Monstro | **Tipo:** Monstro | **ATK base:** 4
- **Efeito:** se seu controlador não realizou nenhuma operação Mover durante o turno atual, esta carta recebe +1 ATK como modificador exclusivo de combate durante sua Fase de Combate. Qualquer Mover, voluntário ou por efeito, desativa a condição. Trocar de Posição não conta como Mover. O bônus não ocupa o modificador persistente e termina ao fim do combate.

#### 43. Falcão Batedor
- **Categoria:** Independente | **Classe:** Monstro | **Tipo:** Monstro | **ATK base:** 3
- **Efeito de entrada opcional:** ao entrar em campo, seu controlador pode escolher uma das quatro colunas. Se o oponente controlar nessa coluna uma Magia Permanente na zona de magia ou equipamento vinculado a um monstro, compre uma carta. Como a informação do campo é pública, a escolha é estratégica, não uma verificação de informação oculta. Se não existir coluna que atenda à condição, o efeito não pode ser ativado.

#### 44. Javali Escavador
- **Categoria:** Independente | **Classe:** Monstro | **Tipo:** Monstro | **ATK base:** 3
- **Efeito:** se, ao final da Fase de Ação de seu controlador, ele tiver duas ou menos cartas na mão, compra uma carta.

#### 45. Tartaruga Couraçada
- **Categoria:** Independente | **Classe:** Monstro | **Tipo:** Monstro | **ATK base:** 3
- **Efeito:** quando esta carta é derrotada em combate por ter ATK menor que o monstro adversário, reduz em 1 (mínimo 0) a perda total de PV que seu controlador sofreria naquele combate, incluindo dano adicional explicitamente ligado ao mesmo ataque. A Tartaruga continua sendo destruída normalmente. Em empate, o efeito não se ativa. Esta redução acumula com outras fontes de prevenção de dano, sempre até o mínimo de 0.

#### 46. Raposa Astuta
- **Categoria:** Independente | **Classe:** Monstro | **Tipo:** Monstro | **ATK base:** 2
- **Efeito:** uma vez por turno, durante a Fase de Ação, seu controlador pode Trocar de Posição entre esta carta e um monstro aliado ocupado em coluna adjacente. Não consome ação bônus e preserva equipamentos/modificadores. Se não houver aliado ocupado em coluna adjacente, nada acontece.

#### 47. Touro de Campo
- **Categoria:** Independente | **Classe:** Monstro | **Tipo:** Monstro | **ATK base:** 5
- **Efeito:** quando esta carta destruir em combate um monstro adversário cujo ATK atual seja igual ou inferior a 3, o oponente perde 1 PV adicional, além do dano normal de diferença. O efeito não substitui nem cancela o dano normal de combate.

#### 48. Serpente da Cinza
- **Categoria:** Independente | **Classe:** Monstro | **Tipo:** Monstro | **ATK base:** 4
- **Efeito:** se o oponente não controlar nenhum monstro em campo no momento em que esta carta declarar seu ataque, ela recebe +1 ATK como modificador exclusivo daquele combate. O bônus não ocupa o modificador persistente e termina ao fim do combate.

#### 49. Terreno Instável
- **Categoria:** Independente | **Tipo:** Magia Permanente que ocupa zona de magia
- **Efeito de entrada:** ao ser ativada, escolha uma coluna. Qualquer monstro que entrar nessa coluna ou usar Mover para ela recebe -1 ATK até o fim do turno, respeitando o modificador único. Trocar de Posição não aciona Mover.

#### 50. Fosso de Espinhos
- **Categoria:** Independente | **Tipo:** Magia Permanente que ocupa zona de magia
- **Efeito:** quando um monstro do oponente declarar um ataque na coluna desta carta e tiver ATK atual igual ou inferior a 4, o controlador do atacante perde 1 PV adicional. O efeito pode ocorrer mesmo se a coluna estiver vazia e o ataque causar apenas dano de coluna vazia por ainda existirem outros monstros em outra coluna. O dano é adicional ao resultado normal do ataque.

#### 51. Instinto de Matilha
- **Categoria:** Independente | **Tipo:** Magia Instantânea
- **Alvo:** um monstro aliado de classe Monstro sem modificador persistente de ATK ativo.
- **Efeito:** o alvo recebe +1 ATK até o fim do turno como modificador persistente único. Se não houver alvo válido, esta carta não pode ser ativada.

#### 52. Troca de Trilha
- **Categoria:** Independente | **Tipo:** Magia Instantânea
- **Efeito:** escolha um monstro aliado e realize Mover com ele para um espaço de monstro vazio do próprio lado. O Mover por efeito não consome a ação bônus, mas destrói equipamentos vinculados e remove modificadores de ATK.

#### 53. Dissipar Encanto
- **Categoria:** Independente | **Tipo:** Magia Instantânea
- **Efeito:** escolha um monstro em campo, aliado ou inimigo, com modificador persistente de ATK ativo e remova esse modificador. A fonte contínua não é silenciada e pode reaplicar o modificador na próxima atualização de estado causada por uma mudança no campo ou por uma nova janela de evento. Ela não pode reaplicá-lo dentro da mesma resolução que Dissipar Encanto. Isso a diferencia de Falha de Têmpera, que silencia a fonte até o fim do turno.

#### 54. Fôlego do Caçador
- **Categoria:** Independente | **Tipo:** Magia Instantânea
- **Efeito:** se seu controlador não controlar nenhum monstro que seja um Herói, ganha 2 PV, até o máximo de 20.

### 11.5 Cartas Resposta — cartas 55 a 62

Todas as cartas desta seção são **Magias Instantâneas — Cartas Resposta**, ativadas manualmente da mão. Não são baixadas, não ocupam zona de magia e são enviadas ao descarte após resolução. Todas contam para o deck de 30 cartas e obedecem ao máximo de duas cópias por nome.

Uma cópia de cada nome pode responder ao mesmo evento. Cartas Resposta de nomes diferentes podem responder ao mesmo evento se suas condições continuarem válidas. O jogador decide manualmente quais ativa; o motor revalida a condição antes de cada ativação.

#### 55. Rebitagem de Emergência
- **Arquétipo:** Ferrúneos | **Tipo:** Magia Instantânea — Carta Resposta
- **Gatilho:** quando um efeito controlado pelo adversário for realizar Mover sobre qualquer monstro aliado seu, tenha ele equipamento vinculado ou não.
- **Efeito:** cancele somente o Mover aplicado ao monstro escolhido. Ele permanece no espaço atual e conserva seus equipamentos e modificadores. Em seguida, esse monstro recebe +2 ATK de combate em seu próximo combate ainda durante o turno atual. O bônus é aplicado somente naquele combate, não ocupa o espaço de modificador persistente e expira após o combate ou no fim do turno, o que ocorrer primeiro. Outros alvos ou efeitos independentes da mesma carta continuam a resolver.
- **Limite:** uma cópia deste nome por evento.

#### 56. Contrapeso da Forja
- **Arquétipo:** Ferrúneos | **Tipo:** Magia Instantânea — Carta Resposta
- **Gatilho:** quando um monstro adversário declarar ataque contra um monstro aliado seu que tenha pelo menos um equipamento vinculado.
- **Efeito:** para aquele combate, o ATK de combate do monstro defensor recebe +2 apenas no cálculo do confronto e do dano aos PV. O bônus não se torna modificador persistente e termina imediatamente após o combate.
- **Limite:** uma cópia deste nome por ataque.

#### 57. Passo de Fuligem
- **Arquétipo:** Vigília de Véspera | **Tipo:** Magia Instantânea — Carta Resposta
- **Gatilho:** quando o adversário iniciar a invocação de um monstro que seja um Herói, desde que exista um espaço de monstro vazio e adjacente no mesmo lado que receberá a carta.
- **Efeito:** depois que o monstro entrar em campo, realize Mover com ele para um espaço adjacente vazio do mesmo lado. A movimentação destrói equipamentos vinculados e remove modificadores positivos e negativos. A invocação não é anulada; efeitos de entrada ainda válidos resolvem depois da janela de Carta Resposta, considerando a posição final.
- **Limite:** uma cópia deste nome por invocação.

#### 58. Véu de Cinzas
- **Arquétipo:** Vigília de Véspera | **Tipo:** Magia Instantânea — Carta Resposta
- **Gatilho:** quando um monstro adversário com ATK atual igual ou superior a 6 declarar ataque contra um monstro seu naquela coluna.
- **Efeito:** reduza em 3 o ATK de combate do atacante somente para aquele combate. Não cria nem substitui modificador persistente.
- **Limite:** uma cópia deste nome por ataque.

#### 59. Lastro de Basalto
- **Arquétipo:** Despertos de Orun | **Tipo:** Magia Instantânea — Carta Resposta
- **Gatilho:** quando um efeito adversário for aplicar um modificador negativo de ATK a um monstro aliado dos Despertos de Orun com ATK base 6 ou mais.
- **Efeito:** cancele somente a aplicação desse modificador negativo ao monstro escolhido. Os demais efeitos da carta continuam a resolver. Como contrapartida, o adversário ganha 2 PV, sem ultrapassar 20.
- **Limite:** uma cópia deste nome por evento.

#### 60. Juramento do Monólito
- **Arquétipo:** Despertos de Orun | **Tipo:** Magia Instantânea — Carta Resposta
- **Gatilho:** quando um efeito adversário for realizar Mover sobre um monstro aliado dos Despertos de Orun com ATK base 6 ou mais, desde que exista outro monstro aliado ocupado em uma coluna adjacente.
- **Efeito:** em vez do Mover indicado, realize Trocar de Posição entre o monstro escolhido pelo efeito adversário e o monstro aliado adjacente escolhido por você. A troca preserva equipamentos e modificadores de ambos. Outros efeitos independentes da carta original continuam a resolver.
- **Limite:** uma cópia deste nome por evento.

#### 61. Instinto de Sobrevivência
- **Categoria:** Independente | **Tipo:** Magia Instantânea — Carta Resposta
- **Gatilho:** quando um monstro adversário declarar ataque contra uma coluna vazia do seu lado, enquanto você não controlar nenhum monstro.
- **Efeito:** reduza em 3 o dano aos seus PV causado por aquele ataque a coluna vazia, até o mínimo de 0. Não altera o ATK do atacante nem impede ataques posteriores contra colunas vazias.
- **Limite:** uma cópia deste nome por ataque a coluna vazia.

#### 62. Esquiva Instintiva
- **Categoria:** Independente | **Tipo:** Magia Instantânea — Carta Resposta
- **Gatilho:** quando o adversário declarar ataque contra um monstro seu e você controlar outro monstro aliado em uma coluna adjacente.
- **Efeito:** realize Trocar de Posição entre o monstro atacado e o monstro aliado adjacente escolhido. Equipamentos e modificadores de ambos são preservados. O ataque continua contra o monstro que passar a ocupar a coluna atacada.
- **Limite:** uma cópia deste nome por ataque.

### 11.6 Carta independente adicionada ao catálogo-base

#### 63. Quebra-Rocha
- **Categoria:** Independente | **Tipo:** Magia Instantânea
- **Efeito:** destrua um monstro do oponente com ATK atual igual ou superior a 6. Se não houver alvo legal, esta carta não pode ser ativada (pode ser descartada pela Reciclagem, Seção 7.1). Destruição por efeito não conta como destruição em combate.

## 12. Regras de interpretação e casos de borda

### 12.1 Jogador ativo, controlador, dono e invocador

- **Jogador ativo:** jogador cujo turno está em andamento.
- **Dono:** jogador cujo deck continha originalmente a carta. O dono não muda durante a partida.
- **Controlador:** jogador cujo campo a carta ocupa neste momento.
- **Invocador:** jogador que iniciou a invocação normal ou controlou o efeito que realizou a invocação especial. As contrapartidas dos Heróis afetam o invocador, salvo se o texto da carta identificar expressamente outro jogador.

Se uma carta for invocada por um efeito no campo adversário, o invocador continua sendo quem controlou o efeito, e o controlador passa a ser o jogador que recebeu a carta. O motor mantém esses registros enquanto uma contrapartida vinculada ao invocador permanecer ativa.

### 12.2 Estado dos alvos

- Um alvo é legal na ativação apenas se cumprir todas as condições impressas na carta.
- O motor revalida o alvo antes da resolução.
- Se o alvo tiver saído do campo ou deixado de cumprir a condição, a parte do efeito que depende dele não acontece; a carta ainda vai ao descarte se for uma Magia Instantânea.
- Um efeito que diga “escolha” exige escolha ativa do controlador. Se houver apenas um alvo legal, esse alvo é selecionado, mas a ativação opcional continua dependendo do jogador.
- Efeitos sem alvo não exigem alvo artificial.

### 12.3 Invocação e efeitos de entrada

Quando um monstro entra em campo, o evento de invocação é registrado. Cartas Resposta que respondam à invocação podem ser ativadas antes dos efeitos de entrada. Depois da janela de respostas, os efeitos de entrada são resolvidos na ordem geral. Se o monstro for movido durante a resposta, continua sendo a mesma carta em campo; os efeitos de entrada resolvem considerando sua posição final. Condições que mencionem uma coluna verificam a coluna em que a carta está quando o efeito resolve.

### 12.4 Ataque e alvos depois de respostas

Uma declaração de ataque abre janela de Carta Resposta antes do combate. Após as respostas, o motor reavalia o atacante, a coluna e o defensor. O ataque não pode ser redirecionado manualmente para outra coluna. Se uma troca de posição colocar outro monstro na coluna atacada, esse novo ocupante é o defensor. Se nenhum monstro estiver na coluna, aplica-se a regra de ataque a coluna vazia da Seção 5.3, mesmo que o lado adversário esteja sem monstros em todas as colunas. Se o atacante tiver saído do campo ou não puder mais atacar, o ataque é cancelado.

### 12.5 Marcadores e eventos simultâneos

Cada monstro destruído é uma ocorrência individual para efeitos que contam destruições. Se dois monstros forem destruídos no mesmo combate, os efeitos de destruição recebem duas ocorrências, processadas no mesmo lote e na ordem de resolução. Uma carta com marcador que atinja seu limite resolve a recompensa uma vez e deixa o campo antes de receber novos marcadores.

### 12.6 Dano, prevenção e empate simultâneo

Dano de combate é calculado depois de considerar modificadores persistentes e de combate. Prevenções/reduções aos PV são somadas e aplicadas ao dano bruto, até o mínimo de 0. Se um combate destrói duas unidades em empate, não existe dano de diferença; efeitos adicionais de cartas podem causar PV se seu texto disser isso. Se duas perdas de PV levarem ambos os jogadores a 0 ou menos no mesmo lote indivisível de resolução, a partida termina empatada.

### 12.7 Compra e deck vazio

Todas as compras, tanto a compra normal quanto as compras por efeito, são tentativas de compra do topo do próprio deck, salvo se uma carta disser expressamente que compra de outra zona/deck. Um jogador perde apenas quando uma tentativa de compra ocorre sem carta disponível. Ter o deck vazio sem uma tentativa de compra não causa derrota por si só. Compras múltiplas são sequenciais.

### 12.8 Limites por turno

- Uma Invocação Normal por turno do jogador ativo, exceto o segundo jogador, que pode fazer até duas durante seu primeiro turno pessoal.
- Um monstro só pode atacar depois de permanecer em campo durante um turno completo do adversário após sua entrada; isso vale para qualquer forma de invocação.
- Uma ação bônus voluntária por turno: Mover ou Sacrificar, ou nenhuma.
- Cada monstro pode atacar no máximo uma vez por Fase de Combate.
- Efeitos que dizem “uma vez por turno” podem ser usados uma vez em cada turno do controlador; a contagem reinicia no início do próximo turno desse controlador.
- Invocações especiais, magias, movimentos por efeito e sacrifícios por efeito não consomem os limites voluntários, salvo texto expresso.
- Não existe limite geral de magias por turno, movimentos por efeito ou turnos por partida.

### 12.9 Cálculo final de ATK

Para fins de combate, o motor calcula: **ATK base + modificador persistente válido + modificadores exclusivos daquele combate**. Os modificadores exclusivos de combate são somados entre si e não ocupam o espaço do modificador persistente. ATK final nunca fica abaixo de 0. O valor calculado é usado tanto para comparar os monstros quanto para calcular a diferença de dano.

### 12.10 Ciclos de efeitos

Um mesmo efeito não resolve duas vezes para a mesma ocorrência. Efeitos gerados como consequência de uma resolução são colocados em fila depois que o efeito atual termina. A fila não pode repetir indefinidamente o mesmo estado e a mesma cadeia de eventos. A proteção contra ciclos não limita ações legítimas e novas ocorrências; ela impede apenas repetição automática sem nova decisão ou progresso no estado do jogo.

## 13. Escopo conhecido do aplicativo

O escopo de produto estabelecido é:

- Primeira versão para computador/PC.
- Modo inicial contra uma IA local capaz de avaliar o tabuleiro, planejar jogadas e explorar sinergias.
- Menu inicial, seleção de decks, construtor de decks, coleção de cartas, partidas, histórico e tutorial.
- Quatro decks básicos para começar a jogar; a composição desses decks é conteúdo de produto, não altera as regras gerais deste GDD.
- Progressão com boosters/pacotes para liberar cartas; preços, recompensas e probabilidades pertencem ao sistema de progressão e não alteram as regras do duelo.
- Salvamento inicialmente local no PC.
- Multiplayer online/PvP não faz parte do escopo confirmado da primeira versão.
- A direção visual e os requisitos de interface estão definidos no Documento Complementar 1.0.0.

## 14. Estado de validação e implementação

- A configuração de cartas e regras da variante C é a base normativa desta versão.
- A simulação automatizada registrada para essa configuração é exploratória, não comprova equilíbrio competitivo universal e não substitui playtest humano.
- Os principais limites conhecidos dos testes são a diversidade restrita dos agentes e a implementação incompleta de resolução genérica de Cartas Resposta.
- O balanceamento deve priorizar arquétipos puros e híbridos de dois arquétipos. Decks que combinam os três arquétipos devem ser monitorados, mas sua menor consistência não constitui automaticamente um problema.
- O jogo não deve ser declarado equilibrado até haver testes completos do motor, simulações atualizadas e playtests humanos.

### Resultado de referência da variante C

A amostra automatizada registrou pontuação média de 48,5% para Ferrúneos, 38,2% para Vigília de Véspera, 52,3% para Despertos de Orun, 55,2% para Ferrúneos + Vigília, 54,1% para Ferrúneos + Despertos e 65,2% para Vigília + Despertos. Decks com os três arquétipos registraram 36,4%. A pontuação do primeiro jogador foi 52,4%, com duração média de 20,6 turnos individuais. Esses resultados são referências exploratórias, não metas nem garantias de equilíbrio.

## 15. Controle mínimo de versão

**Versão 1.0.3:** consolidação editorial do GDD 1.0.2; remoção de históricos supersedidos e justificativas sem efeito operacional; correção da organização do catálogo de Cartas Resposta e cartas independentes; preservação das regras e dos textos de cartas da configuração normativa. Nenhuma alteração de balanceamento foi introduzida nesta revisão.
