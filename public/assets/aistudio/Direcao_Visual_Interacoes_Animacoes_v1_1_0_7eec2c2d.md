# ESPECIFICAÇÃO DE IMPLEMENTAÇÃO — DIREÇÃO VISUAL E ANIMAÇÕES v1.1.0

> **Nota de sincronização (2026-12-06):** No build atual, as cartas usam proporção unificada **`5:7.1`**, **`69/126` artes pintadas** (+ 3 peças de ambiente = 72 imagens; 57 da expansão em `pending_illustration`), enquadramento focal individual (`CARD_ART_CROP_CLASS`) e ampliação da arte completa na Coleção. **Frente 1** aplicada: 3 velocidades (`normal`/`fast`/`cinematic`), flutuação seletiva de aliados aptos, destaque de seleção por arquétipo, dicas adjacentes (`Mover`/`Trocar`) e voos FLIP. **Frente 2** aplicada: onda óptica de refração em SVG no impacto (0 partículas — aproximação óptica, sem distorção real de pixels do DOM), recuo direcional, destruição fatal de `760 ms` com pausa P&B (incluindo `combat-tie` via `ev.target`), onda expansiva por distância em invocações poderosas, **6 sequências exclusivas de Herói**, equipamentos em escadinha `5:7.1` com voo em arco e inspeção classificada (*Passivo*/*Gatilho Automático*), e apresentador híbrido FIFO (`ActivationPresenter`). Referência: `docs/REFERENCIA_ATUAL.md` e `docs/DECISOES_DE_DIRECAO_DE_ARTE.md`.

**Projeto:** Estrela Oca — Duelo de Colunas  
**Documentos normativos associados:** GDD 1.0.3; Expansão 126; Documento Complementar 1.0.0  
**Destino:** Google AI Studio — Build Mode  
**Status:** implementado e estendido pelas Frentes 1 e 2 (regras do motor preservadas).

---

# 0. ORDEM PRINCIPAL PARA A IA QUE RECEBER ESTE DOCUMENTO

Leia integralmente este documento, o GDD 1.0.3 e o Documento Complementar 1.0.0 antes de editar qualquer código.

**Sua tarefa é implementar uma camada de apresentação visual 2D, original e reutilizável, para as ações do jogo de cartas. Não crie um jogo novo, não redesenhe o tabuleiro e não altere regras.**

Execute estas ordens na sequência indicada:

1. Inspecione o projeto existente e identifique framework, componentes de carta, zonas do tabuleiro, eventos do motor e estrutura de estilos. Não substitua a arquitetura existente sem necessidade comprovada.
2. Implemente o sistema de efeitos como uma camada independente da lógica do duelo. O motor continua sendo a única autoridade sobre ações, alvos, valores, ordem de resolução e resultados.
3. Crie primeiro um laboratório de desenvolvimento isolado para reproduzir efeitos. Esse laboratório serve apenas para validar animações; não é uma nova tela de jogo nem deve substituir a interface de produção.
4. No laboratório, implemente as três categorias de animação, as cinco variações de raridade e as três apresentações exclusivas dos Heróis, conforme as receitas visuais deste documento.
5. Teste todas as combinações e corrija diferenças de leitura, duração e desempenho antes de conectar os efeitos ao fluxo real da partida.
6. Só depois da validação, conecte os eventos visuais ao motor existente. Não aplique animações a todas as 63 cartas antes de validar a biblioteca compartilhada.

**Não improvise uma direção visual alternativa. Não use emojis, ícones Unicode, símbolos de teclado, desenhos ASCII, imagens de banco de imagens ou efeitos genéricos para preencher lacunas.** Os elementos gráficos devem ser desenhados em SVG, CSS ou Canvas 2D por código. Quando um recurso não puder ser implementado com esses meios, informe a limitação; não substitua silenciosamente por um emoji, GIF ou asset externo.

Se alguma informação necessária não estiver presente nos documentos ou no código, não invente uma regra. Preserve o comportamento atual e registre a dúvida como bloqueio técnico objetivo.

---

# 1. HIERARQUIA E LIMITES DO ESCOPO

## 1.1 Ordem de autoridade

1. **GDD 1.0.3:** define regras, tipos de cartas, efeitos, alvos, condições, combate, destruição, estados, ordem de resolução e funcionamento do duelo.
2. **Documento Complementar 1.0.0:** define estrutura do tabuleiro, zonas, interface, legibilidade, deck, descarte, equipamentos, coleção e progressão.
3. **Esta especificação:** define somente como apresentar visualmente as ações confirmadas pelo motor.

Em caso de conflito, siga o documento de maior prioridade. Não altere texto de carta, ATK, PV, tipo, raridade, arquétipo, restrições, resultado ou sequência mecânica para facilitar uma animação.

## 1.2 O que deve ser desenvolvido

Desenvolver:

- animação de entrada/apresentação de Monstros;
- animação de ativação/resolução de Magias;
- animação de ativação/resolução de Cartas Resposta;
- variações de acabamento para Comum, Incomum, Rara, Épica e Lendária;
- animação exclusiva do Colosso da Bigorna;
- animação exclusiva do Arauto da Cinza;
- animação exclusiva do Titã de Obsidiana;
- feedbacks breves e compartilhados para ataque, impacto, destruição, sacrifício, movimento, equipamento e alteração de atributo/estado;
- uma biblioteca de efeitos e parâmetros reutilizável por dados.

Não desenvolver neste trabalho:

- novo layout de jogo, novo tabuleiro ou nova navegação;
- novas regras, mecânicas ou efeitos de cartas;
- animação corporal, animação de espera ou movimento autônomo dos personagens;
- cutscenes ou apresentações cinematográficas;
- cenas, modelos, câmeras ou renderização 3D;
- animação artesanal exclusiva para cada carta comum;
- sistema novo de áudio; áudio é opcional e não pode ser pré-requisito para a apresentação funcionar.

---

# 2. RESTRIÇÕES TÉCNICAS INEGOCIÁVEIS

## 2.1 Ferramentas permitidas

Use somente estas ferramentas para a camada de animação:

- **React:** componentes, propriedades, estado visual e coordenação de eventos.
- **CSS:** `transform`, `opacity`, `clip-path` simples quando adequado, gradientes, bordas, sombras pontuais e keyframes.
- **SVG inline:** anéis, trajetórias, runas, selos, setas, linhas, polígonos e ornamentos vetoriais.
- **Canvas 2D:** partículas, poeira, faíscas, brasas, ondas, riscos e fragmentos geométricos.

Não adicione biblioteca de animação ou renderização externa. Não use Three.js, WebGL, Lottie, GSAP, motores físicos ou motores de partículas de terceiros. Não instale dependências sem necessidade técnica demonstrável.

## 2.2 Não depender de assets de animação

O projeto não pode depender de:

- sprites, spritesheets, GIFs ou vídeos;
- sequências de quadros desenhadas previamente;
- personagem separado em cabeça, tronco, braços, pernas ou peças;
- rig, esqueleto, deformação de malha ou animação de membros;
- imagens de personagem recortadas para simular movimento;
- modelo 3D, textura 3D ou renderização tridimensional;
- arte ou áudio baixados automaticamente da internet.

**Não existe pressuposto de que o projeto possua ilustrações de cartas utilizáveis como sprites.** Caso uma ilustração estática já esteja associada a uma carta, mantenha-a intacta e trate-a como imagem plana. A apresentação precisa funcionar mesmo sem essa imagem: o efeito deve ser construído ao redor da zona da carta, usando elementos vetoriais e partículas produzidos pelo código.

Nunca tente animar partes internas de uma ilustração. É permitido mover ou aplicar escala/rotação leve ao cartão inteiro como um único plano. Não faça o personagem respirar, piscar, mexer a cabeça, mover braços ou executar qualquer gesto corporal.

## 2.3 Proibições visuais explícitas

É proibido usar:

- emojis de qualquer tipo, inclusive como ícones provisórios;
- caracteres Unicode decorativos como substitutos de ícones desenhados;
- ícones genéricos de bibliotecas no lugar de símbolos próprios do jogo;
- estrelas, brilhos e círculos aleatórios como solução universal para todas as cartas;
- a mesma animação de círculo mágico com apenas troca de cor para Monstro, Magia e Carta Resposta;
- aparência neon, sci-fi, holográfica ou de aplicativo genérico;
- excesso de glow, blur, tremor de tela ou flashes brancos;
- painéis, molduras ou efeitos que escondam informações táticas.

Todo símbolo visível deve ser um SVG próprio, desenhado para uma função definida. Não coloque caracteres como 🔥, ⚔️, ✨, 💥 ou equivalentes na interface, na carta ou no laboratório.

---

# 3. DIREÇÃO DE ARTE APLICADA AOS EFEITOS

## 3.1 Linguagem geral

O jogo tem direção de **fantasia sombria**. Os efeitos devem parecer materiais, antigos e sobrenaturais: metal aquecido, cinza, pedra, obsidiana, runas gravadas, energia concentrada e impacto físico. Não devem parecer adesivos coloridos, ícones de aplicativo ou efeitos genéricos de jogo casual.

A referência principal de qualidade de leitura e atmosfera é **Legends of Runeterra**. Use como referência de princípios: silhueta visual clara, hierarquia de impacto, uso disciplinado de luz, partículas e materiais. Não tente reproduzir sua qualidade de produção, suas cenas, seus assets ou suas animações cinematográficas. Hearthstone serve apenas como referência de feedback compreensível; Marvel Snap, como referência de personalidade concentrada em momentos curtos.

## 3.2 Paletas fixas por arquétipo

Use estas cores nos efeitos das cartas vinculadas aos arquétipos. As cores são parâmetros de luz e partículas, não substituem a identidade material definida abaixo.

| Identidade | Cor principal | Luz de destaque | Material/sombra | Linguagem de forma |
|---|---|---|---|---|
| Ferrúneos | cobre `#A85E32` | brasa dourada `#F2B45B` | aço escuro `#303A40` | linhas retas, placas, rebites, círculos mecânicos e ângulos firmes |
| Vigília de Véspera | vermelho queimado `#9E3D2E` | âmbar `#E58A43` | cinza de fumaça `#494047` | arcos irregulares, rastros curvos, cinzas, brasas e fumaça |
| Despertos de Orun | obsidiana `#202A31` | brilho mineral `#81A7A0` | pedra `#50565A` | polígonos, fraturas, runas gravadas e anéis monumentais |
| Independentes | prata antiga `#AEB6B7` | luz pálida `#D6C9A7` | ardósia `#3D4148` | linguagem determinada pela natureza da carta; não criar um quarto padrão de facção |

A paleta de Independentes é uma base neutra. Quando a identidade individual da carta pedir outra matéria evidente — por exemplo, veneno, gelo, natureza ou relâmpago — o perfil visual dessa carta poderá trocar a cor de destaque, sem receber brasão ou linguagem institucional de um dos três arquétipos.

## 3.3 Materiais e aparência

- **Metal:** brilho curto e direcional, faíscas pontuais, bordas quentes e fragmentos angulares.
- **Cinza/fogo:** brasas pequenas, fluxo curvo, fumaça em camadas translúcidas e calor âmbar; nunca uma chama emoji ou um GIF de fogo.
- **Pedra/obsidiana:** fragmentos poligonais, fissuras finas iluminadas, poeira mineral e runas gravadas; sem aparência de rocha 3D.
- **Magia:** glifos geométricos vetoriais, traços de energia e ondas com começo e destino legíveis; evitar círculo mágico genérico repetido em todas as cartas.
- **Resposta:** trajetória vetorial curva que demonstra reação ao evento anterior, seguida de bloqueio, desvio ou retorno conforme o efeito real.

---

# 4. ARQUITETURA OBRIGATÓRIA: CATEGORIA + RARIDADE

Toda carta não heroica usa esta regra:

**Apresentação = animação-base da categoria + camada de acabamento da raridade + perfil visual da carta.**

Categorias:

1. `monster` — Monstro;
2. `spell` — Magia;
3. `response` — Carta Resposta.

Raridades:

1. `common` — Comum;
2. `uncommon` — Incomum;
3. `rare` — Rara;
4. `epic` — Épica;
5. `legendary` — Lendária.

Exemplos obrigatórios:

- Monstro Raro: estrutura de Monstro + acabamento Raro + perfil material/temático da carta.
- Magia Comum: estrutura de Magia + acabamento Comum + perfil da magia.
- Carta Resposta Épica: estrutura de Resposta + acabamento Épico + perfil funcional da resposta.

**Não crie quinze animações independentes.** Crie três estruturas principais e cinco camadas de raridade reutilizáveis. A combinação deve resultar em quinze apresentações coerentes (3 categorias × 5 raridades), sem duplicar a lógica do código.

A camada de raridade deve acontecer integrada à animação-base. Não execute primeiro uma animação completa e depois outra animação separada de raridade.

## 4.1 Parâmetros exatos por raridade

Use os seguintes limites como padrão inicial obrigatório no protótipo. Os valores podem ser ajustados após testes de desempenho, mas não invente uma progressão visual diferente.

| Raridade | Geometria | Partículas por evento | Luz | Assinatura adicional | Duração-alvo |
|---|---|---:|---|---|---:|
| Comum | 1 forma principal | 8–10 | pulso curto e contido | nenhuma | 0,85 s |
| Incomum | 1 forma principal + marcas secundárias | 12–14 | borda iluminada por um instante | 1 detalhe vetorial da carta | 0,95 s |
| Rara | 2 formas coordenadas | 16–18 | halo curto e mais definido | glifo/insígnia própria | 1,10 s |
| Épica | 2 formas + onda secundária | 20–24 | dois pulsos sincronizados | combinação de dois motivos gráficos | 1,30 s |
| Lendária | 3 formas coordenadas | 26–30 | luz de entrada e pulso final | selo de raridade próprio, sem texto ou emoji | 1,55 s |

Os limites de partículas são por apresentação, não por quadro. A implementação deve limitar a quantidade simultânea total na tela a 90 partículas. Se houver vários eventos encadeados, priorize os efeitos principais e reduza partículas secundárias; nunca atrase a resolução do jogo para esperar partículas.

A raridade deve ser distinguida pela composição, geometria, acabamento e assinatura, e não apenas pelo aumento de brilho, número de partículas ou duração.

---

# 5. RECEITAS VISUAIS DAS TRÊS CATEGORIAS

As etapas abaixo são a sequência visual obrigatória. O código pode executar etapas simultaneamente quando indicado, mas deve preservar a ordem de leitura.

## 5.1 MONSTROS — entrada no campo

**Objetivo visual:** transmitir chegada, presença e peso. O efeito se concentra na zona ocupada pelo Monstro. Não animar o corpo do personagem.

**Sequência-base Comum — 0,85 s:**

1. `0,00–0,12 s`: a zona do Monstro recebe um contorno breve; a carta aparece no estado confirmado, com escala do cartão inteiro de `0,96` para `1,00`.
2. `0,08–0,38 s`: um selo de invocação vetorial se desenha no chão/área inferior da zona. O selo é formado por um anel fino e quatro marcas direcionais; não use runas aleatórias.
3. `0,25–0,58 s`: ocorre uma descarga curta de partículas coerente com o material da carta: faíscas metálicas, brasas/cinzas ou poeira mineral.
4. `0,45–0,70 s`: uma onda circular ou poligonal se expande a partir do centro da zona e perde opacidade.
5. `0,70–0,85 s`: os elementos restantes desaparecem; a carta permanece imóvel e totalmente legível.

A carta não deve entrar voando de fora do tabuleiro. O efeito de entrada nasce na própria zona e enquadra a carta confirmada.

**Forma por identidade:**

- Ferrúneos: anel mecânico com quatro segmentos retos, pequenos pontos de rebite e faíscas curtas que saem para fora.
- Vigília de Véspera: arco irregular de cinzas que se fecha parcialmente ao redor da zona, com brasas que sobem e se apagam.
- Despertos de Orun: polígono de pedra com fissuras luminosas que se abrem do centro para as bordas, seguido de poeira mineral.
- Independentes: selo neutro simplificado; o material e a cor de destaque devem vir do perfil próprio da carta, sem brasão de facção.

## 5.2 MAGIAS — ativação e resolução

**Objetivo visual:** comunicar que um fenômeno foi ativado, de onde parte e qual zona/alvo foi afetado. Diferenciar claramente uma Magia de uma Invocação.

**Sequência-base Comum — 0,85 s:**

1. `0,00–0,12 s`: a carta/área de origem recebe um foco luminoso curto.
2. `0,08–0,32 s`: um glifo vetorial específico do perfil da Magia se desenha junto à origem. Não usar automaticamente o mesmo círculo mágico em todas as cartas.
3. `0,25–0,55 s`: uma linha, arco, feixe ou onda conecta a origem ao alvo confirmado. Para magia sem alvo de zona, a energia se expande a partir da origem.
4. `0,45–0,72 s`: a zona afetada recebe a consequência visual — pulso, selo, onda ou dissipação — correspondente ao efeito resolvido.
5. `0,72–0,85 s`: o rastro termina. Se a Magia for Instantânea, o efeito de apresentação desaparece. Se for Permanente, permanece somente o indicador discreto de estado já previsto pela interface, sem deixar partículas em loop.

**Regras:**

- A animação deve usar as coordenadas reais de origem e alvo fornecidas pelo jogo.
- Não destaque uma zona que não tenha sido afetada.
- Magia Instantânea não deixa um objeto visual permanente na zona.
- Magia Permanente pode manter um símbolo estático/discreto enquanto estiver ativa, mas não pode simular partículas contínuas ou encobrir a carta.
- Equipamentos seguem a posição e a visibilidade já definidas no GDD e no Documento Complementar.

## 5.3 CARTAS RESPOSTA — reação ao evento

**Objetivo visual:** demonstrar imediatamente que uma reação foi acionada em resposta ao acontecimento anterior. O elemento reconhecível é uma **seta curva de retorno**, em conformidade com a diretriz do projeto.

**Sequência-base Comum — 0,85 s:**

1. `0,00–0,12 s`: a origem da Carta Resposta recebe um foco curto.
2. `0,08–0,38 s`: uma trajetória curva vetorial é desenhada da origem da resposta até o ponto de interceptação do evento anterior. A ponta da trajetória é uma seta própria em SVG, nunca um caractere de texto.
3. `0,32–0,56 s`: a seta fecha a curva e encontra o evento/efeito que está respondendo; ocorre um pulso de interceptação.
4. `0,48–0,72 s`: mostrar o resultado visual real: bloqueio, desvio, anulação ou retorno, de acordo com a resolução confirmada.
5. `0,72–0,85 s`: o traço se desfaz e a carta segue para o destino previsto pelo motor.

**Regras:**

- Sempre conectar a resposta ao evento correto, usando identificadores de evento e coordenadas reais.
- A seta curva identifica a reação, mas o efeito final não pode afirmar que um ataque foi devolvido quando a carta apenas bloqueou ou anulou. A forma da consequência deve corresponder ao texto da carta.
- A apresentação não pode antecipar o resultado antes da resolução da Carta Resposta.
- Se não houver coordenada visual disponível para a origem, use a posição real da carta na mão/zona fornecida pela interface; não invente um ponto na tela.

---

# 6. CAMADAS DE RARIDADE — APLICAÇÃO SOBRE AS TRÊS CATEGORIAS

A camada de raridade modifica a receita da categoria sem substituí-la. Os elementos abaixo devem ser usados em Monstros, Magias e Cartas Resposta, adaptando-se à geometria de cada categoria.

- **Comum:** desenhar somente a forma principal da categoria e executar a quantidade de partículas definida na tabela. Não inserir selo extra.
- **Incomum:** acrescentar quatro marcas vetoriais secundárias alinhadas à forma principal e uma borda de luz curta.
- **Rara:** acrescentar um segundo anel/arco/polígono sincronizado com a ação principal e um glifo exclusivo do perfil visual da carta.
- **Épica:** manter os elementos Raros e acrescentar uma segunda onda de energia, iniciada antes do encerramento da primeira. As duas ondas devem compartilhar a mesma direção/centro da ação.
- **Lendária:** acrescentar uma terceira forma concêntrica ou paralela e um selo vetorial exclusivo de raridade. O selo deve ser gráfico, sem letras, emoji ou texto flutuante. Essa camada não se aplica como animação principal aos Heróis.

A adaptação por categoria é obrigatória:

- Monstro: as formas são anéis/sinais de invocação no chão da zona.
- Magia: as formas são glifos e ondas de propagação ao longo da origem e do alvo.
- Resposta: as formas acompanham a curva de interceptação e o pulso de resposta; não criar círculos de invocação.

---

# 7. OS TRÊS HERÓIS — EXCEÇÕES COM SEQUÊNCIAS PRÓPRIAS

Os Heróis não usam a sequência genérica de Monstro + acabamento Lendário como apresentação principal. Cada um tem uma sequência própria. Reutilize os mesmos componentes técnicos, mas não copie a mesma sequência trocando somente cores.

As apresentações devem durar entre **2,00 e 2,30 segundos**. São apresentações 2D abstratas construídas na zona da carta; não são cenas cinematográficas e não mostram o corpo do personagem se movendo.

## 7.1 Colosso da Bigorna — Ferrúneos

**Sensação:** peso mecânico, calor de forja e ativação de uma construção colossal.

**Paleta:** aço escuro `#303A40`, cobre `#A85E32`, brasa dourada `#F2B45B`.

**Sequência obrigatória:**

1. `0,00–0,30 s`: quatro linhas metálicas surgem dos lados da zona e se alinham em torno do centro; pequenas faíscas percorrem as linhas.
2. `0,30–0,85 s`: quatro placas geométricas abstratas deslizam para dentro, travando em uma moldura angular. Não representar braços, pernas, rosto ou partes de um corpo.
3. `0,85–1,25 s`: um clarão curto de forja percorre a moldura e produz um impacto circular pesado; limitar o flash a uma fração de segundo e nunca cobrir a tela inteira.
4. `1,25–1,80 s`: fragmentos metálicos pequenos e faíscas se afastam e desaparecem.
5. `1,80–2,30 s`: a moldura se desfaz em linhas finas; a carta permanece em seu estado normal.

**Não fazer:** personagem robótico se montando, rosto surgindo, braços ou pernas, modelo 3D ou câmera cinematográfica.

## 7.2 Arauto da Cinza — Vigília de Véspera

**Sensação:** liderança surgindo das cinzas, fogo contido e união dos sobreviventes.

**Paleta:** cinza de fumaça `#494047`, vermelho queimado `#9E3D2E`, âmbar `#E58A43`.

**Sequência obrigatória:**

1. `0,00–0,35 s`: cinzas aparecem na borda inferior da zona e percorrem dois arcos opostos em direção ao centro.
2. `0,35–0,80 s`: os arcos formam um anel incompleto de cinzas; brasas surgem entre as partículas e deixam rastros curtos.
3. `0,80–1,25 s`: uma coluna abstrata de luz âmbar sobe do centro e se abre em uma onda de fogo controlado; não desenhar uma silhueta humana.
4. `1,25–1,80 s`: as cinzas se dispersam para fora e as brasas diminuem gradualmente.
5. `1,80–2,30 s`: um selo curvo de cinzas se fecha brevemente e desaparece.

**Não fazer:** capa, corpo, rosto, pessoa em chamas, animação corporal ou efeito de fogo realista em vídeo.

## 7.3 Titã de Obsidiana — Despertos de Orun

**Sensação:** força ancestral despertando sob pedra e reivindicando presença territorial.

**Paleta:** obsidiana `#202A31`, pedra `#50565A`, brilho mineral `#81A7A0`.

**Sequência obrigatória:**

1. `0,00–0,40 s`: fissuras poligonais são desenhadas do centro para as bordas da zona, com luz mineral discreta no interior.
2. `0,40–0,95 s`: polígonos planos se elevam visualmente por deslocamento de escala/posição e se encaixam em uma moldura angular. O efeito permanece 2D; não simular uma câmera ou volume 3D.
3. `0,95–1,35 s`: runas vetoriais iluminam-se em sequência ao longo da moldura; uma onda de pressão se expande para fora.
4. `1,35–1,85 s`: poeira mineral e pequenos fragmentos poligonais se dispersam.
5. `1,85–2,30 s`: o brilho das fissuras diminui e a moldura desaparece, deixando a carta legível.

**Não fazer:** gigante tridimensional, mãos ou membros saindo do chão, câmera subindo por um corpo ou escultura 3D.

---

# 8. FEEDBACKS FUNCIONAIS COMPARTILHADOS

Esses efeitos não são categorias de invocação e não recebem uma camada de raridade independente. São respostas curtas às ações confirmadas pelo motor.

| Ação confirmada | Execução visual obrigatória | Duração-alvo |
|---|---|---:|
| Ataque | cartão inteiro avança de 4% a 7% da distância até o alvo; linha/trajetória liga atacante e alvo; cartão retorna ou transita para consequência | 0,45–0,65 s antes do resultado |
| Impacto | pulso concentrado no ponto real de contato; deslocamento visual curto do alvo; sem tremor de tela global por padrão | 0,15–0,25 s |
| Destruição | carta inteira perde opacidade e escala de 1,00 para 0,94; 8–14 fragmentos geométricos gerados por código se dispersam; nenhum recorte do personagem | 0,35–0,55 s |
| Empate de combate | aplicar destruição simultânea aos dois Monstros, conforme resultado do motor; não mostrar dano por diferença | 0,35–0,55 s |
| Sacrifício | contorno destaca o Monstro escolhido; a carta inteira se dissolve em partículas contidas e sai do campo | 0,35–0,50 s |
| Mover | carta inteira desliza da coluna de origem para destino; equipamentos permanecem vinculados conforme resultado mecânico | 0,25–0,40 s |
| Trocar de Posição | as cartas envolvidas percorrem trajetórias simultâneas e trocam de coluna; não usar efeito de destruição | 0,30–0,45 s |
| Equipar | equipamento segue uma trajetória curta e encaixa na área visual de anexação; não ocultar equipamentos existentes | 0,25–0,40 s |
| Alteração de ATK/estado | pulso curto no indicador correspondente; o valor numérico real continua visível | 0,20–0,35 s |
| Compra/descarte | movimento curto da carta entre origem e destino; respeitar ocultação de mão/deck e visibilidade do descarte | 0,20–0,35 s |

A linha de ataque deve seguir o alvo real. Não invente trajetória para ataques que não estejam ocorrendo. O impacto e a destruição só são mostrados quando os eventos correspondentes forem confirmados pelo motor.

---

# 9. CONTRATO ENTRE MOTOR E SISTEMA VISUAL

## 9.1 Regra de sincronização

O motor atualiza o estado e emite eventos confirmados. O sistema visual apenas apresenta esses eventos.

Fluxo obrigatório:

1. O motor resolve uma ação segundo o GDD.
2. O motor atualiza o estado real da partida.
3. O motor emite um evento visual com tipo, origem, alvo, carta, raridade e resultado confirmados.
4. O controlador visual encontra a configuração da carta e escolhe a receita apropriada.
5. React/CSS/SVG/Canvas executam o efeito.
6. O efeito termina sem alterar o estado do jogo.

Nunca use o fim da animação para decidir se uma ação foi bem-sucedida. Nunca calcule dano, ATK ou destruição no componente visual.

## 9.2 Estrutura de configuração

Use dados para identificar perfil e raridade. Adapte os nomes ao padrão real do projeto, mas preserve estes campos conceituais:

```js
{
  cardId: "card-001",
  cardCategory: "monster", // monster | spell | response
  rarity: "common",        // common | uncommon | rare | epic | legendary
  archetype: "ferruneos",  // ferruneos | vigilia | orun | independent
  visualProfile: "forge-metal",
  materialProfile: "metal",
  particleProfile: "sparks",
  accentColor: "#F2B45B",
  heroAnimation: null
}
```

Para Herói:

```js
{
  cardId: "hero-colosso-da-bigorna",
  cardCategory: "monster",
  rarity: "legendary",
  archetype: "ferruneos",
  heroAnimation: "colosso-da-bigorna"
}
```

A propriedade `heroAnimation` substitui a combinação padrão de categoria + raridade para a apresentação de entrada do Herói. A raridade continua sendo Lendária nos dados da coleção; ela não dispara uma segunda apresentação após a sequência exclusiva.

## 9.3 Evento visual mínimo

O evento precisa carregar, no mínimo:

```js
{
  eventId: "unique-event-id",
  eventType: "monster-summoned",
  cardId: "card-001",
  cardCategory: "monster",
  rarity: "common",
  sourcePosition: { x: 0, y: 0 },
  targetPosition: { x: 0, y: 0 },
  result: "confirmed"
}
```

Os campos de coordenadas devem vir da interface real. Os nomes são contratuais em significado, mas podem ser adaptados aos nomes já usados no código. Não hardcode posições de tela para cada carta.

## 9.4 Ordem dos eventos

Quando várias consequências forem geradas, apresente-as na mesma ordem de resolução fornecida pelo motor. Eventos simultâneos devem começar juntos quando a regra determinar simultaneidade. Não reordene efeitos para criar uma apresentação mais dramática.

---

# 10. REGRAS DE DESEMPENHO E QUALIDADE

- Canvas deve desenhar somente enquanto houver efeitos ativos; não manter um loop de partículas permanente.
- Limite global: 90 partículas simultâneas.
- Use formas simples, linhas e círculos; evite milhares de pontos, filtros pesados e sombras desfocadas em cada partícula.
- Prefira animar `transform` e `opacity` no CSS para movimentos de interface.
- Respeite a proporção e a posição das zonas do tabuleiro.
- Não use tremor global por padrão. Se um impacto excepcional usar tremor, limite a deslocamento pequeno e curto, sem prejudicar leitura.
- Flash branco de tela inteira é proibido.
- Efeitos não podem permanecer em loop depois da resolução, exceto um indicador estático e discreto de estado de Magia Permanente quando necessário.
- Repetir a mesma ação não pode criar filas de efeitos intermináveis. A fila deve respeitar eventos confirmados e priorizar a leitura do resultado atual.
- O sistema deve funcionar sem áudio e sem conexão de rede.
- Não carregar arquivos externos para desenhar partículas, selos ou símbolos.

---

# 11. PLANO DE EXECUÇÃO NO PROJETO

## Fase A — inspeção e isolamento

1. Ler os componentes e estilos atuais.
2. Identificar o ponto de integração com eventos do motor, sem modificá-lo.
3. Criar a camada de efeitos em módulo/componente separado.
4. Criar uma rota ou ambiente de desenvolvimento isolado chamado `Visual FX Lab` (ou nome equivalente), sem adicioná-lo à navegação normal do jogador.

## Fase B — laboratório obrigatório

O laboratório precisa permitir testar, sem iniciar uma partida:

- categoria: Monstro, Magia ou Carta Resposta;
- raridade: Comum, Incomum, Rara, Épica ou Lendária;
- perfil de arquétipo/material;
- executar novamente a apresentação;
- pausar/reiniciar o efeito para inspeção.

O laboratório deve mostrar a mesma composição visual que será usada no jogo. Não use emojis ou ícones genéricos nos controles. Os controles são apenas ferramentas de desenvolvimento e não fazem parte da interface final.

Implementar e validar as 15 combinações de categoria e raridade. Depois implementar e validar os três Heróis individualmente.

## Fase C — validação antes da integração

Validar cada combinação em tela 16:9 de PC e em uma resolução menor de PC. Conferir:

- a categoria é distinguível sem ler um rótulo;
- a raridade é perceptível sem depender apenas da cor;
- os efeitos não escondem carta, ATK, PV, colunas ou zonas;
- o efeito reinicia corretamente e não deixa partículas presas;
- três execuções consecutivas produzem a mesma assinatura visual;
- a duração fica dentro da faixa definida;
- o Canvas para de renderizar quando não há efeitos ativos;
- nenhum emoji, imagem externa, sprite ou dependência 3D foi introduzido.

## Fase D — integração controlada

Somente depois da aprovação no laboratório:

1. conectar `monster-summoned`, eventos de Magia e eventos de Carta Resposta;
2. conectar ataque, impacto, destruição, sacrifício, movimento, equipamento e alteração de estado;
3. aplicar perfis visuais às cartas do catálogo usando parâmetros reutilizáveis;
4. testar partidas completas para garantir que animação alguma altera ou atrasa a regra do jogo.

Não remova o laboratório depois da integração; mantenha-o como ferramenta interna de regressão visual.

---

# 12. CRITÉRIOS DE ACEITAÇÃO — NÃO CONSIDERAR PRONTO SEM TODOS

A implementação só está aprovada quando todas as condições forem verdadeiras:

1. Existem três estruturas visuais realmente diferentes: Monstro, Magia e Carta Resposta.
2. As cinco raridades modificam cada uma das três estruturas de forma perceptível e consistente.
3. As 15 combinações foram testadas no laboratório.
4. Os três Heróis têm sequências exclusivas, não são apenas a mesma animação com cores diferentes.
5. Nenhuma animação depende de sprites, spritesheets, GIF, vídeo, rig, partes corporais ou 3D.
6. Nenhum emoji, ícone Unicode, símbolo de teclado ou asset externo foi usado como substituto de arte.
7. Todos os efeitos são executados por React, CSS, SVG inline ou Canvas 2D.
8. A animação só começa a partir de evento confirmado pelo motor.
9. O motor continua controlando regras, cálculos, alvos e resultados.
10. A apresentação não cobre informações necessárias à decisão do jogador.
11. O limite de partículas e o encerramento do loop do Canvas são respeitados.
12. O projeto continua funcionando sem rede e sem áudio.
13. O código mantém dados de carta, regras e parâmetros visuais separados.
14. O laboratório permanece disponível para testes futuros.

Ao terminar, apresente um relatório objetivo contendo: arquivos criados/alterados, componentes implementados, combinações testadas, limitações encontradas e critérios ainda não atendidos. Não declare concluído um item que não foi testado.

---

# 13. DECISÕES FECHADAS E O QUE NÃO DEVE SER REABERTO PELA IA

As decisões abaixo são definitivas para esta implementação e não devem ser tratadas como sugestões:

- Direção geral: fantasia sombria.
- Referência de linguagem principal: Legends of Runeterra, sem tentativa de reproduzir sua qualidade de produção.
- Tecnologias de animação: React, CSS, SVG inline e Canvas 2D.
- Três categorias: Monstros, Magias e Cartas Resposta.
- Composição não heroica: categoria + raridade + perfil visual da carta.
- Raridades: Comum, Incomum, Rara, Épica e Lendária.
- Heróis: três sequências exclusivas — Colosso da Bigorna, Arauto da Cinza e Titã de Obsidiana.
- Nenhum requisito de sprite, spritesheet, GIF, vídeo, parte corporal, rig, animação de respiração ou 3D.
- Nenhum emoji ou ícone Unicode como elemento visual do jogo.
- Nenhuma alteração nas regras ou na interface normativa.
- Primeiro construir e validar o laboratório; depois integrar ao duelo.

**Fim da especificação v1.1.0.**
