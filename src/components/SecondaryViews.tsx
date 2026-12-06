import React, { useRef, useState } from 'react';
import { ArrowLeft, Download, Trash2, Upload } from 'lucide-react';
import { MatchHistoryRecord, SaveData, UserSettings } from '../utils/storage';
import { PointsCoinIcon, ResponseReturnArrowIcon } from './GameIcons';

export const TutorialView: React.FC<{ onBack: () => void }> = ({ onBack }) => {
  const sections = [
    {
      title: '1. Objetivo e Zero Mana',
      body: 'Cada jogador começa com 20 PV, deck de exatamente 30 cartas e 7 cartas na mão inicial (sem mulligan), além de 1 compra obrigatória no início do primeiro turno pessoal (totalizando 8 cartas ao começar a agir). Não existe mana ou energia: todas as restrições vêm de posicionamento nas 4 colunas, limites de invocação e preparação.',
    },
    {
      title: '2. As 4 Colunas Alinhadas (16 Zonas)',
      body: 'Cada lado possui 4 colunas (Coluna 1 a Coluna 4). Cada coluna tem 1 Zona de Monstro na frente e 1 Zona de Magia atrás, ambas com igual destaque. Um monstro só ataca a coluna diretamente à sua frente.',
    },
    {
      title: '3. Invocação Normal e Primeiro Turno',
      body: 'Por padrão, você pode realizar 1 Invocação Normal por turno em uma Zona de Monstro vazia. Para equilibrar a vantagem de começar, o segundo jogador pode realizar até 2 Invocações Normais em seu primeiro turno pessoal.',
    },
    {
      title: '4. Preparação Obrigatória',
      body: 'Todo monstro recém-entrado começa em preparação (Prep). Ele precisa sobreviver a um turno completo do adversário antes de se tornar Apto para atacar ou ser sacrificado voluntariamente.',
    },
    {
      title: '5. Ação Bônus Voluntária (1 por turno)',
      body: 'Uma vez por turno na Fase de Ação, escolha entre Mover um monstro aliado para uma coluna vazia adjacente (Col. 1 e Col. 4 não são adjacentes) ou Sacrificar um monstro aliado Apto para comprar 1 carta.',
    },
    {
      title: '6. Mover vs Trocar Posição',
      body: 'Mover (voluntário ou por efeito) destrói todos os equipamentos anexados ao monstro e remove seu modificador persistente de ATK. Trocar Posição alterna dois monstros ocupados preservando equipamentos e modificadores.',
    },
    {
      title: '7. Combate sem HP de Monstro',
      body: 'Na Fase de Combate, cada coluna com monstro Apto é decidida da Coluna 1 à 4. Contra monstro inimigo, compara-se ATK: maior vence e causa a diferença aos PV inimigos; empate destrói ambos com 0 de dano. Contra coluna vazia, o ataque causa floor(ATK / 3) de dano direto aos PV adversários, independentemente das outras colunas.',
    },
    {
      title: '8. Regra do Modificador Único',
      body: 'Cada monstro suporta no máximo 1 modificador persistente de ATK por vez (seja equipamento, aura contínua ou magia até o fim do turno). Se já possuir um modificador persistente, um novo não é aplicado até o anterior sair. Bônus temporários exclusivos de combate somam normalmente.',
    },
    {
      title: '9. Reciclagem de Magia Morta',
      body: 'Uma vez por turno, se o seu deck ainda tiver mais de 5 cartas, você pode descartar 1 Magia Instantânea da mão (exceto Cartas Resposta) que não possa ser legalmente ativada no momento para comprar 1 carta.',
    },
    {
      title: '10. Cartas Resposta (Pilha LIFO)',
      body: 'Cartas Resposta ficam na mão e só podem ser ativadas quando o gatilho indicado ocorrer (ataque declarado, Mover por efeito, invocação de Herói ou redução de ATK). Elas se resolvem da última ativada para a primeira (LIFO), com no máximo 1 cópia de cada nome por evento.',
    },
    {
      title: '11. Heróis e Limites de Deck',
      body: 'Todo deck contém exatamente 30 cartas: até 2 cópias de cada carta comum/mágica/resposta e no máximo 1 Herói Lendário no total. Os seis arquétipos (Ferrúneos, Vigília de Véspera, Despertos de Orun, Miríades, Companhia do Elo e Círculo da Seiva) podem ser combinados livremente com cartas Independentes.',
    },
    {
      title: '12. Economia, Coleção e Progressão Local',
      body: 'No primeiro acesso, você escolhe 1 dos 7 decks iniciais para formar sua coleção inicial. Os demais decks iniciais continuam gratuitos como decks prontos apenas para jogar, sem conceder propriedade automática no construtor. Partidas concluídas concedem Pontos: 100 por vitória, 60 por empate, 40 por derrota e 0 por abandono. Use Pontos para abrir Pacote Geral (350), Independente (600) ou de Arquétipo (700).',
    },
    {
      title: '13. Classes Exclusivas de Monstros e Controles',
      body: 'Apenas Monstros possuem Classe (Guardião, Guerreiro, Mago, Ladino ou Monstro); Magias e Cartas Resposta nunca possuem Classe e não contam em sinergias de Classe. Durante o duelo, você pode arrastar qualquer carta jogável da mão (inclusive Cartas Resposta elegíveis) diretamente até a zona destacada ou usar clique e teclado. Selecionar cartas na mão mantém os botões Mover e Sacrificar vinculados ao monstro aliado selecionado em campo.',
    },
    {
      title: '14. Jornada da Estrela Oca (Modo Roguelike)',
      body: 'Encare uma sequência ramificada de 5 etapas contra adversários com decks gerados aleatoriamente a partir de todo o catálogo de 126 cartas. Cada vitória libera os caminhos conectados até o Chefe Final e concluir a 5.ª etapa concede +100 Pontos de bônus (além das recompensas normais de partida). Derrota, empate ou desistência encerram a jornada imediatamente sem bônus.',
    },
    {
      title: '15. Transformações (Miríades e Seiva)',
      body: 'Quando uma condição de transformação é cumprida, você pode substituir a carta-base por sua forma evoluída vinda da mão ou do deck (revelada e com o deck embaralhado em seguida), na mesma coluna. A carta anterior vai ao descarte sem contar como destruição, sacrifício ou saída de campo. A nova forma herda preparação, histórico de ataque no turno, equipamentos e modificador persistente.',
    },
    {
      title: '16. Marcadores de Crescimento (Árvores)',
      body: 'Árvores permanentes do Círculo da Seiva acumulam até 3 marcadores de crescimento próprios (distintos dos marcadores de cinzas da Pira das Cinzas). Cada estágio libera novos benefícios contínuos ou pontuais; se a árvore for destruída, seus marcadores são perdidos.',
    },
    {
      title: '17. Saída de Campo (Companhia do Elo)',
      body: 'Efeitos da Companhia do Elo reagem quando um monstro aliado sai de campo por destruição, sacrifício ou retorno à mão. Mover para outra coluna ou Transformar não disparam esses gatilhos. Nota: o balanceamento das cartas de expansão (#64–#126) é experimental até a conclusão de testes e simulações.',
    },
  ];

  return (
    <div className="min-h-screen w-full bg-[#0D0E11] text-[#ECE6D8] flex flex-col">
      <div className="flex items-center gap-4 px-6 py-4 border-b border-white/10 bg-[#12151A]">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 px-3 py-1.5 bg-[#1B1F26] hover:bg-[#252A33] border border-white/15 text-sm cursor-pointer"
        >
          <ArrowLeft size={15} />
          <span>Menu</span>
        </button>
        <div>
          <h1 className="font-display text-xl font-bold text-[#F4EFE4]">Manual Tático</h1>
          <p className="text-xs text-[#9C9588]">
            Resumo completo das regras oficiais de Estrela Oca — Duelo de Colunas
          </p>
        </div>
      </div>

      <main className="max-w-5xl w-full mx-auto p-6 grid grid-cols-1 md:grid-cols-2 gap-4">
        {sections.map((sec) => (
          <article key={sec.title} className="p-5 bg-[#13161C] border border-white/10 space-y-2">
            <h2 className="font-display text-sm font-bold text-[#F2B45B] flex items-center gap-2">
              {sec.title.includes('Resposta') && <ResponseReturnArrowIcon size={15} color="#F2B45B" />}
              <span>{sec.title}</span>
            </h2>
            <p className="text-xs text-[#D2CABA] leading-relaxed">{sec.body}</p>
          </article>
        ))}
      </main>
    </div>
  );
};

export const HistoryView: React.FC<{
  history: MatchHistoryRecord[];
  onBack: () => void;
}> = ({ history, onBack }) => {
  const wins = history.filter((h) => h.outcome === 'win').length;
  const draws = history.filter((h) => h.outcome === 'draw').length;
  const losses = history.filter((h) => h.outcome === 'loss' || h.outcome === 'forfeit').length;
  const totalPts = history.reduce((sum, h) => sum + h.pointsAwarded, 0);

  return (
    <div className="min-h-screen w-full bg-[#0D0E11] text-[#ECE6D8] flex flex-col">
      <div className="flex items-center gap-4 px-6 py-4 border-b border-white/10 bg-[#12151A]">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 px-3 py-1.5 bg-[#1B1F26] hover:bg-[#252A33] border border-white/15 text-sm cursor-pointer"
        >
          <ArrowLeft size={15} />
          <span>Menu</span>
        </button>
        <div>
          <h1 className="font-display text-xl font-bold text-[#F4EFE4]">Histórico de Duelos</h1>
          <p className="text-xs text-[#9C9588]">Registro local das suas últimas partidas concluídas</p>
        </div>
      </div>

      <main className="max-w-5xl w-full mx-auto p-6 space-y-6">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 tabular-nums">
          <div className="p-4 bg-[#13161C] border border-white/10">
            <p className="text-[11px] uppercase tracking-wider text-[#9C9588]">Vitórias</p>
            <p className="font-display text-2xl font-bold text-[#81A7A0] mt-1">{wins}</p>
          </div>
          <div className="p-4 bg-[#13161C] border border-white/10">
            <p className="text-[11px] uppercase tracking-wider text-[#9C9588]">Empates</p>
            <p className="font-display text-2xl font-bold text-[#D6C9A7] mt-1">{draws}</p>
          </div>
          <div className="p-4 bg-[#13161C] border border-white/10">
            <p className="text-[11px] uppercase tracking-wider text-[#9C9588]">Derrotas</p>
            <p className="font-display text-2xl font-bold text-[#D99B8C] mt-1">{losses}</p>
          </div>
          <div className="p-4 bg-[#13161C] border border-white/10">
            <p className="text-[11px] uppercase tracking-wider text-[#9C9588]">Pontos Ganhos</p>
            <p className="font-display text-2xl font-bold text-[#F2B45B] mt-1 inline-flex items-center gap-1.5">
              <PointsCoinIcon size={18} />
              {totalPts}
            </p>
          </div>
        </div>

        {history.length === 0 ? (
          <div className="p-10 text-center bg-[#13161C] border border-white/10 text-sm text-[#9C9588]">
            Nenhuma partida registrada ainda. Inicie um duelo no menu principal para acumular Pontos e histórico.
          </div>
        ) : (
          <div className="border border-white/10 bg-[#13161C] divide-y divide-white/8">
            {history.map((rec) => {
              const badgeColor =
                rec.outcome === 'win'
                  ? 'text-[#81A7A0]'
                  : rec.outcome === 'draw'
                  ? 'text-[#D6C9A7]'
                  : 'text-[#E06D58]';
              const label =
                rec.outcome === 'win'
                  ? 'Vitória'
                  : rec.outcome === 'draw'
                  ? 'Empate'
                  : rec.outcome === 'forfeit'
                  ? 'Abandono'
                  : 'Derrota';
              return (
                <div key={rec.id} className="p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <strong className={`font-display uppercase tracking-wider ${badgeColor}`}>
                        {label}
                      </strong>
                      <span className="text-[#8E877A]">·</span>
                      <span className="text-[#F1EBE0]">
                        {rec.playerDeckName} vs {rec.aiDeckName}
                      </span>
                    </div>
                    <p className="text-[#9C9588]">{rec.reason}</p>
                  </div>

                  <div className="flex items-center gap-4 tabular-nums text-[#C8C0B0]">
                    <span>PV {rec.playerFinalPv} – {rec.aiFinalPv}</span>
                    <span>·</span>
                    <span>{rec.turns} turnos</span>
                    <span>·</span>
                    <span className="font-semibold text-[#F2B45B]">+{rec.pointsAwarded} Pts</span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
};

interface SettingsViewProps {
  save: SaveData;
  customArtCount: number;
  onUpdateSettings: (patch: Partial<UserSettings>) => void;
  onImportSave: (jsonText: string) => { ok: boolean; warnings: string[] };
  onClearCustomArt: () => Promise<void>;
  onResetProgress: () => void;
  onBack: () => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  save,
  customArtCount,
  onUpdateSettings,
  onImportSave,
  onClearCustomArt,
  onResetProgress,
  onBack,
}) => {
  const [confirmReset, setConfirmReset] = useState(false);
  const [confirmClearArt, setConfirmClearArt] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [importWarnings, setImportWarnings] = useState<string[]>([]);
  const importRef = useRef<HTMLInputElement | null>(null);

  const handleExport = () => {
    const blob = new Blob([JSON.stringify(save, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `estrela-oca-save-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setImportWarnings([]);
    setFeedback('Arquivo de progresso exportado.');
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        const res = onImportSave(reader.result);
        setImportWarnings(res.warnings);
        setFeedback(
          res.ok
            ? res.warnings.length > 0
              ? `Progresso importado com ${res.warnings.length} aviso${res.warnings.length > 1 ? 's' : ''} de validação.`
              : 'Progresso importado e validado com sucesso.'
            : 'Arquivo inválido ou corrompido. Nenhuma alteração aplicada.'
        );
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="min-h-screen w-full bg-[#0D0E11] text-[#ECE6D8] flex flex-col">
      <input ref={importRef} type="file" accept="application/json" className="hidden" onChange={handleImportFile} />

      <div className="flex items-center gap-4 px-6 py-4 border-b border-white/10 bg-[#12151A]">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 px-3 py-1.5 bg-[#1B1F26] hover:bg-[#252A33] border border-white/15 text-sm cursor-pointer"
        >
          <ArrowLeft size={15} />
          <span>Menu</span>
        </button>
        <div>
          <h1 className="font-display text-xl font-bold text-[#F4EFE4]">Configurações</h1>
          <p className="text-xs text-[#9C9588]">Áudio, animações e gerenciamento do salvamento local</p>
        </div>
      </div>

      <main className="max-w-3xl w-full mx-auto p-6 space-y-6">
        {feedback && (
          <div className="p-3 bg-[#1A211F] border border-[#81A7A0]/50 text-xs text-[#DCECE8] space-y-2">
            <div className="flex items-center justify-between gap-3">
              <span>{feedback}</span>
              <button
                type="button"
                onClick={() => {
                  setFeedback(null);
                  setImportWarnings([]);
                }}
                className="underline cursor-pointer shrink-0"
              >
                Fechar
              </button>
            </div>
            {importWarnings.length > 0 && (
              <ul className="list-disc pl-4 space-y-0.5 text-[11px] text-[#F2B45B]">
                {importWarnings.map((w, i) => (
                  <li key={i}>{w}</li>
                ))}
              </ul>
            )}
          </div>
        )}

        {/* Audio & Motion */}
        <section className="p-5 bg-[#13161C] border border-white/10 space-y-4">
          <h2 className="font-display text-sm font-bold text-[#F2B45B]">Áudio e Animações</h2>

          <div className="flex items-center justify-between text-sm">
            <div>
              <p className="text-[#F1EBE0]">Efeitos sonoros sintetizados</p>
              <p className="text-xs text-[#9C9588]">Atalho rápido durante o duelo: tecla M</p>
            </div>
            <button
              type="button"
              onClick={() => onUpdateSettings({ audioEnabled: !save.settings.audioEnabled })}
              className={`px-4 py-1.5 text-xs font-semibold border cursor-pointer ${
                save.settings.audioEnabled
                  ? 'bg-[#2A2218] border-[#F2B45B] text-[#F2B45B]'
                  : 'bg-[#191D24] border-white/15 text-[#9C9588]'
              }`}
            >
              {save.settings.audioEnabled ? 'Ligado' : 'Mudo'}
            </button>
          </div>

          <label className="block space-y-1.5 text-sm">
            <div className="flex items-center justify-between">
              <span className="text-[#F1EBE0]">Volume</span>
              <span className="text-xs tabular-nums text-[#C8C0B0]">
                {Math.round(save.settings.audioVolume * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={save.settings.audioVolume}
              onChange={(e) => onUpdateSettings({ audioVolume: Number(e.target.value) })}
              className="w-full accent-[#F2B45B]"
            />
          </label>

          <div className="space-y-2.5 text-sm pt-2 border-t border-white/8">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-[#F1EBE0]">Velocidade das animações e IA</p>
                <p className="text-xs text-[#9C9588]">Controla o ritmo do duelo, das transições e dos efeitos 2D</p>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2" role="group" aria-label="Velocidade das animações">
              {(
                [
                  { id: 'normal', label: 'Normal', desc: 'Ritmo padrão equilibrado' },
                  { id: 'fast', label: 'Rápido', desc: 'Transições ágeis (~1,45×)' },
                  { id: 'cinematic', label: 'Cinemático', desc: 'Leitura pausada (~0,74×)' },
                ] as const
              ).map((opt) => {
                const active = save.settings.animationSpeed === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onUpdateSettings({ animationSpeed: opt.id })}
                    className={`px-3 py-2 text-left border transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#2A2218] border-[#F2B45B] text-[#F2B45B]'
                        : 'bg-[#191D24] border-white/15 text-[#D8D1C3] hover:border-white/30'
                    }`}
                  >
                    <span className="block text-xs font-semibold leading-tight">{opt.label}</span>
                    <span className={`block text-[11px] mt-0.5 leading-snug ${active ? 'text-[#E5C998]' : 'text-[#8F887B]'}`}>
                      {opt.desc}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center justify-between text-sm pt-2 border-t border-white/8">
            <div>
              <p className="text-[#F1EBE0]">Movimento reduzido</p>
              <p className="text-xs text-[#9C9588]">Reduz partículas e encurta efeitos visuais</p>
            </div>
            <button
              type="button"
              onClick={() => onUpdateSettings({ reducedMotion: !save.settings.reducedMotion })}
              className={`px-4 py-1.5 text-xs font-semibold border cursor-pointer ${
                save.settings.reducedMotion
                  ? 'bg-[#1C262B] border-[#81A7A0] text-[#81A7A0]'
                  : 'bg-[#191D24] border-white/15 text-[#9C9588]'
              }`}
            >
              {save.settings.reducedMotion ? 'Ativo' : 'Desligado'}
            </button>
          </div>
        </section>

        {/* Local Save Management */}
        <section className="p-5 bg-[#13161C] border border-white/10 space-y-4">
          <h2 className="font-display text-sm font-bold text-[#F2B45B]">Dados Locais do Navegador</h2>
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={handleExport}
              className="inline-flex items-center gap-2 px-4 py-2 bg-[#1B2028] hover:bg-[#252C37] border border-white/15 text-xs cursor-pointer"
            >
              <Download size={14} />
              <span>Exportar progresso (JSON)</span>
            </button>
            <button
              type="button"
              onClick={() => importRef.current?.click()}
              className="inline-flex items-center gap-2 px-4 py-2 bg-[#1B2028] hover:bg-[#252C37] border border-white/15 text-xs cursor-pointer"
            >
              <Upload size={14} />
              <span>Importar progresso (JSON)</span>
            </button>
          </div>

          <div className="pt-3 border-t border-white/8 flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-sm text-[#F1EBE0]">Limpar artes personalizadas ({customArtCount})</p>
              <p className="text-xs text-[#9C9588]">Remove apenas imagens importadas no Ateliê de Arte</p>
            </div>
            {!confirmClearArt ? (
              <button
                type="button"
                disabled={customArtCount === 0}
                onClick={() => setConfirmClearArt(true)}
                className="px-3 py-1.5 text-xs bg-[#1E191B] border border-white/15 text-[#D99B8C] disabled:opacity-40 cursor-pointer"
              >
                Limpar artes
              </button>
            ) : (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    await onClearCustomArt();
                    setConfirmClearArt(false);
                    setFeedback('Cache de artes personalizadas limpo.');
                  }}
                  className="px-3 py-1.5 text-xs bg-[#7A2F26] border border-[#E06D58] text-[#F4EFE4] cursor-pointer"
                >
                  Confirmar
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClearArt(false)}
                  className="px-3 py-1.5 text-xs bg-[#1B2028] border border-white/15 cursor-pointer"
                >
                  Cancelar
                </button>
              </div>
            )}
          </div>

          <div className="pt-3 border-t border-white/8 flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-sm text-[#E06D58]">Reiniciar todo o progresso</p>
              <p className="text-xs text-[#9C9588]">Restaura coleção inicial, 700 Pontos e remove decks/histórico salvos</p>
            </div>
            {!confirmReset ? (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs bg-[#261717] hover:bg-[#341E1E] border border-[#C98A7A]/50 text-[#E06D58] cursor-pointer"
              >
                <Trash2 size={13} />
                <span>Reiniciar</span>
              </button>
            ) : (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onResetProgress();
                    setConfirmReset(false);
                    setFeedback('Progresso restaurado para o estado inicial.');
                  }}
                  className="px-3 py-1.5 text-xs bg-[#8F3226] border border-[#E06D58] text-[#F4EFE4] font-semibold cursor-pointer"
                >
                  Confirmar reinício
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="px-3 py-1.5 text-xs bg-[#1B2028] border border-white/15 cursor-pointer"
                >
                  Cancelar
                </button>
              </div>
            )}
          </div>
        </section>
      </main>
    </div>
  );
};
