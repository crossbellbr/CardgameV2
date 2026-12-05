# REFERÊNCIAS DE QUALIDADE VISUAL — JOGO DE CARTAS TÁTICO

Este documento reúne referências de jogos digitais de cartas e aprendizados descritos por suas próprias equipes. A finalidade é orientar ambição e qualidade visual, não copiar jogos, layouts, personagens, marcas ou assets.

## 1. Legends of Runeterra — referência principal

**O que observar:** atmosfera do tabuleiro, tratamento das cartas, apresentações de campeões, relação entre arte e interface, leitura de combate, hierarquia de informação e identidade por região/facção.

A Riot descreve que a direção visual de um evento de LoR começou a partir de palavras-chave temáticas, moodboards e exploração de formas, cores e texturas. O trabalho de visual design também reorganiza a hierarquia entre primeiro plano e fundo conforme a informação mais importante para os jogadores. Essa abordagem é valiosa para nosso jogo: cada arquétipo deve possuir uma linguagem visual consistente, e a interface precisa parecer originária do mesmo universo.

Fonte oficial: https://www.riotgames.com/en/news/complementary-visual-design-in-spirit-blossom

A Riot também descreveu seu pipeline de recursos: construir funcionalmente, tornar apresentável com ferramentas artísticas e, depois, dar vida com movimento e som. O artigo destaca a importância de componentes reutilizáveis e padrões consistentes entre telas. Para nossa primeira versão, a conclusão é fazer uma implementação integrada e já visualmente trabalhada, mantendo os componentes preparados para melhorias sem descartar a base.

Fonte oficial: https://www.riotgames.com/en/news/bringing-features-life-legends-runeterra

**Aplicação ao nosso jogo:**
- Arena horizontal de fantasia sombria, com identidade ambiental e profundidade.
- Cartas com ilustração, moldura, dados e texto integrados como um artefato visual.
- Arquétipos diferenciados por forma, material, textura, luz e cor — não só por uma faixa colorida.
- Heróis com apresentações individuais e memoráveis.
- Efeitos que se conectam ao evento mecânico e à identidade da carta.

## 2. Hearthstone — referência de feedback e personalidade de efeitos

A artista sênior de efeitos de Hearthstone explica que os VFX devem ajudar o jogador a ler o tabuleiro e entender o que aconteceu, além de reforçar a personalidade do jogo. A equipe diferencia efeitos por materiais, formas e paletas de cada classe/tipo, e busca tornar momentos de grande impacto visualmente especiais sem fazer todos os efeitos parecerem iguais.

Fonte oficial: https://hearthstone.blizzard.com/en-us/news/22552047/developer-insights-the-art-behind-the-science

**Aplicação ao nosso jogo:**
- Todo efeito deve responder a uma pergunta do jogador: o que foi ativado, de onde veio, quem foi afetado e qual foi o resultado?
- Ferrúneos, Vigília de Véspera, Despertos de Orun e Independentes devem ter gramática visual própria.
- A intensidade visual acompanha a importância do evento. Ações comuns precisam ser rápidas; Heróis e acontecimentos raros podem ter apresentações mais marcantes.
- Efeito persistente deve ser reconhecível sem ficar irritante ou tomar atenção da partida.
- A animação nunca pode sugerir um resultado diferente do que o motor realmente resolveu.

## 3. Marvel Snap — referência de presença e personalidade de carta

A equipe de Marvel Snap descreve o desafio de combinar arte, efeitos e animação para que cada carta ganhe uma apresentação que valorize o personagem. O trabalho de UI/UX divulgado por profissionais envolvidos no design também destaca a necessidade de equilibrar personalidade visual e simplicidade de navegação.

Fonte oficial Marvel: https://www.marvel.com/articles/games/inside-the-art-of-marvel-snap

Referência adicional de design: https://www.tiffanysmart.com/work/marvel-snap

**Aplicação ao nosso jogo:**
- A carta deve ser visualmente desejável por si só, mesmo quando está parada.
- Inspeção, seleção e apresentação devem valorizar arte e moldura sem esconder os dados.
- Use pequenas surpresas de composição, acabamento e profundidade em vez de adicionar movimento contínuo a tudo.
- Personalidade visual não exige que todas as cartas tenham uma cena cinematográfica.

## 4. Uma lição de produto: beleza não pode travar o jogo

Nas notas de patch de Legends of Runeterra, a equipe de UX reconheceu que algumas animações estavam demoradas e que o jogo precisava ficar mais ágil. O objetivo era manter o visual atraente, mas evitar que os efeitos atrapalhassem a experiência e bloquear movimentos enquanto uma animação ainda estivesse acontecendo.

Fonte: https://playruneterra.com/en-us/news/patch-0-9-0-notes

**Aplicação ao nosso jogo:** animações precisam ter impacto sem transformar cada jogada em espera. O motor resolve regras sem depender da duração da apresentação. Ações visuais podem coexistir quando isso for seguro e compreensível.

## 5. Síntese de direção para nosso projeto

Nossa referência principal é Legends of Runeterra pela atmosfera, qualidade de apresentação e relação entre cartas e tabuleiro. Hearthstone é referência de feedback visual funcional e identidade de efeitos. Marvel Snap é referência de personalidade concentrada em cada carta.

O resultado, porém, precisa ser próprio:

- fantasia sombria, não fantasia heroica colorida;
- quatro colunas por jogador, não copiar tabuleiro de outro jogo;
- zonas de Monstro e Magia de destaque equivalente;
- Zero Mana: não importar cristais, curvas de mana ou recursos de outros jogos;
- combate baseado em comparação de ATK, sem HP individual de monstros;
- molduras de raridade reaproveitáveis e separadas da arte;
- materiais, silhuetas, formas e símbolos definidos pelos três arquétipos;
- movimento visual guiado pelos eventos reais do motor;
- clareza tática sempre preservada.

**Critério de sucesso:** a pessoa deve conseguir reconhecer o universo, entender o estado do duelo e sentir que suas cartas têm presença e valor visual — sem precisar sacrificar leitura, controle ou ritmo.
