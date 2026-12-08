# Estrela Oca — Duelo de Colunas

> Jogo de cartas tático de fantasia sombria por colunas, sem mana, com 150 cartas únicas, seis arquétipos, transformações, IA local, acabamentos ultra-raros, pacotes 3D, áudio procedural e laboratório de balanceamento.

---

## ⚔️ Visão Geral

**Estrela Oca — Duelo de Colunas** é um jogo de estratégia em turnos construído sobre o confronto direto em 4 colunas alinhadas. O jogo elimina a mecânica tradicional de reserva de mana, focando em posicionamento espacial, equipamentos de combate, janelas de resposta instantânea e gerenciamento rigoroso de recursos e sacrifícios.

### Principais Pilares Normativos
- **4 Colunas Alinhadas:** o combate é resolvido coluna a coluna (Colunas 1 a 4).
- **Sem Mana:** o ritmo é determinado por invocações normais (1 por turno; 2 no primeiro turno do 2.º jogador), ações bônus voluntárias (`Mover` ou `Sacrificar`) e timing de Magias e Respostas.
- **Dano Territorial Direto:** ataques declarados contra colunas desocupadas do adversário causam dano integral direto aos 20 Pontos de Vida (PV) do oponente.
- **Pilha de Respostas LIFO:** janelas de resposta para Cartas Resposta com resolução em ordem inversa de ativação.
- **Preparação de Combate:** monstros invocados precisam passar por 1 turno completo do oponente antes de estarem aptos a atacar ou serem sacrificados.

---

## 🃏 Catálogo e Arquétipos (150 Cartas)

O catálogo oficial é composto por **150 cartas únicas** distribuídas entre 6 arquétipos e facção independente:

1. **Ferrúneos (`ferruneos`):** mestres da forja e equipamentos permanentes. *(Herói: #01 Colosso da Bigorna)*
2. **Vigília de Véspera (`vigilia`):** controle de dano sacrificial e marcadores de cinzas. *(Herói: #14 Arauto da Cinza)*
3. **Despertos de Orun (`orun`):** colossos de obsidiana, controle de colunas e anulação de penalidades. *(Herói: #25 Titã de Obsidiana)*
4. **Miríades (`miriades`):** metamorfoses e transformações dinâmicas da mão e do deck. *(Herói: #71 Quimera das Muitas Formas)*
5. **Companhia do Elo (`companhia`):** trocas táticas de posição e gatilhos de saída de campo. *(Herói: #78 Mestre dos Laços)*
6. **Círculo da Seiva (`seiva`):** árvores permanentes e contadores progressivos de crescimento. *(Herói: #100 Coração da Floresta)*
7. **Independentes (`independent`):** 42 cartas neutras com magias utilitárias e feras sem afiliação.

---

## ✨ Recursos da Versão Atual (Build 150 · Save Schema v4)

- **Acabamentos Ultra-Raros (UR) Cosméticos:**
  - 35 acabamentos de prestígio (*Prisma Estelar*, *Gravura Astral*, *Véu Cromático*) distribuídos entre os 6 Heróis e cartas Raras/Épicas.
  - Shaders dinâmicos em SVG inline e CSS sem impacto nas regras ou atributos das cartas.
  - Desbloqueio direto na Coleção por 20.000 Pontos ou 5% de chance independente em pacotes.
- **Loja de Pacotes 3D & Rasgo Físico de Envelopes:**
  - Caixa expositora tridimensional (`BoosterDisplayBox3D`) com 5 posições de envelopes selecionáveis.
  - Interação tátil de rasgo de envelope com efeito de tensão e ruptura (`PhysicalBoosterPouch`).
  - Persistência atômica com recuperação de transações pendentes (`PendingPackReveal`).
- **Motor de Som Procedimental (Web Audio):**
  - Síntese de áudio paramétrica em tempo real com 28 SoundCues cobrindo interface, duelo, impactos e abertura de pacotes.
  - Buffers de ruído branco, rosa e foil crinkle pré-sintetizados com PRNG Mulberry32 (zero arquivos de áudio externos).
- **Laboratório de Balanceamento (v1.1.0):**
  - Motor de simulação headless Monte Carlo para milhares de duelos automatizados.
  - Modos: Auditoria Geral de arquétipos, Duelos Controlados A/B e Simulação de Cenários pré-configurados.
  - Injeção dinâmica de overrides experimentais sem mutação do estado de produção.
- **Jornada Roguelike:**
  - Expedição de 5 estágios em grafo DAG com bônus de Pontos na conclusão.
- **IA Local Estratégica:**
  - 18 estratégias com 5 níveis de dificuldade (90 combinações válidas no gerador procedural de decks).
- **Salva Schema v4:**
  - Migração contínua e sem perda de dados `v1 -> v2 -> v3 -> v4` com validação de integridade.

---

## 🛠️ Stack Tecnológico

- **Frontend:** React 19, TypeScript, Tailwind CSS v4, Vite 8.
- **Áudio:** Web Audio API nativa.
- **VFX e Renderização:** SVG inline, gradientes e filtros ópticos (`<feTurbulence>`, `<feDisplacementMap>`), Canvas 2D.
- **Ícones:** Lucide React e SVGs proprietários em `GameIcons.tsx`.

---

## 🚀 Comandos de Desenvolvimento

```bash
# Iniciar servidor de desenvolvimento (porta 3000)
npm run dev

# Compilar para produção
npm run build

# Executar suite de testes automatizados
npm test

# Validação de tipagem e integridade
npm run lint
```

---

## 📚 Documentação Contextual

- [`docs/REFERENCIA_ATUAL.md`](docs/REFERENCIA_ATUAL.md): Referência normativa consolidada de regras, catálogo, dados e balanceamento.
- [`docs/AUDITORIA_INTEGRAL.md`](docs/AUDITORIA_INTEGRAL.md): Matriz de conformidade dos 25 fluxos ponta a ponta do projeto.
- [`docs/DECISOES_DE_DIRECAO_DE_ARTE.md`](docs/DECISOES_DE_DIRECAO_DE_ARTE.md): Diretrizes de design visual, shaders UR, embalagens 3D e design de som procedural.
- [`docs/EXPANSAO_126_INTEGRACAO.md`](docs/EXPANSAO_126_INTEGRACAO.md): Documentação detalhada dos arquétipos Miríades, Companhia do Elo e Círculo da Seiva.
