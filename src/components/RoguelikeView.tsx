import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Compass,
  Crown,
  Lock,
  RotateCcw,
  Skull,
  Swords,
  Trophy,
} from 'lucide-react';
import { ARCHETYPE_META, DeckDefinition } from '../data/cards';
import {
  canStartRoguelikeNode,
  ROGUELIKE_COMPLETION_BONUS,
  ROGUELIKE_TOTAL_STAGES,
  RoguelikeNode,
  RoguelikeRunState,
  RoguelikeRunSummary,
} from '../engine/roguelike';
import { ArchetypeCrest, HollowStarEmblem, PointsCoinIcon } from './GameIcons';

interface RoguelikeViewProps {
  points: number;
  activeRun: RoguelikeRunState | null;
  history: RoguelikeRunSummary[];
  availableDecks: DeckDefinition[];
  selectedPlayerDeckId: string;
  onSelectPlayerDeck: (deckId: string) => void;
  onStartNewRun: (deckId: string) => void;
  onAbandonRun: () => void;
  onStartBattle: (nodeId: string) => void;
  onBack: () => void;
}

const STAGE_X: Record<number, number> = {
  1: 100,
  2: 295,
  3: 495,
  4: 695,
  5: 880,
};

function getNodeCoords(node: RoguelikeNode): { x: number; y: number } {
  const x = STAGE_X[node.stage] ?? 100;
  const h = 360;
  if (node.totalLanes === 1) return { x, y: h / 2 };
  if (node.totalLanes === 2) return { x, y: node.lane === 0 ? 116 : 244 };
  return { x, y: node.lane === 0 ? 72 : node.lane === 1 ? 180 : 288 };
}

const DifficultyDiamonds: React.FC<{ level: number }> = ({ level }) => (
  <span
    className="inline-flex items-center gap-1"
    aria-label={`Dificuldade ${level} de 5`}
    title={`Dificuldade ${level}/5`}
  >
    {[1, 2, 3, 4, 5].map((i) => (
      <span
        key={i}
        className={`w-2 h-2 rotate-45 inline-block border ${
          i <= level
            ? level >= 5
              ? 'bg-[#E58A43] border-[#F2B45B]'
              : 'bg-[#F2B45B] border-[#F2B45B]'
            : 'bg-transparent border-white/25'
        }`}
      />
    ))}
  </span>
);

export const RoguelikeView: React.FC<RoguelikeViewProps> = ({
  points,
  activeRun,
  history,
  availableDecks,
  selectedPlayerDeckId,
  onSelectPlayerDeck,
  onStartNewRun,
  onAbandonRun,
  onStartBattle,
  onBack,
}) => {
  const defaultFocusNodeId = useMemo(() => {
    if (!activeRun) return null;
    if (activeRun.activeNodeId) return activeRun.activeNodeId;
    const avail = activeRun.nodes.find((n) => n.status === 'available');
    if (avail) return avail.id;
    if (activeRun.failedNodeId) return activeRun.failedNodeId;
    return activeRun.nodes[activeRun.nodes.length - 1]?.id ?? null;
  }, [activeRun]);

  const [focusedNodeId, setFocusedNodeId] = useState<string | null>(defaultFocusNodeId);
  const [confirmAbandon, setConfirmAbandon] = useState(false);

  const focusedNode = useMemo(() => {
    if (!activeRun) return null;
    return (
      activeRun.nodes.find((n) => n.id === focusedNodeId) ??
      activeRun.nodes.find((n) => n.id === defaultFocusNodeId) ??
      null
    );
  }, [activeRun, focusedNodeId, defaultFocusNodeId]);

  const nodeMap = useMemo(() => {
    if (!activeRun) return new Map<string, RoguelikeNode>();
    return new Map(activeRun.nodes.map((n) => [n.id, n]));
  }, [activeRun]);

  const chosenDeck =
    availableDecks.find((d) => d.id === selectedPlayerDeckId) ?? availableDecks[0];

  const completedWinsCount = history.filter((h) => h.status === 'completed').length;

  return (
    <div className="min-h-screen w-full bg-[#0D0E11] text-[#ECE6D8] flex flex-col">
      {/* Top Bar */}
      <header className="flex flex-wrap items-center justify-between gap-4 px-6 py-4 border-b border-white/10 bg-[#12151A]">
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-2 px-3 py-1.5 bg-[#1B1F26] hover:bg-[#252A33] border border-white/15 text-sm cursor-pointer"
          >
            <ArrowLeft size={15} />
            <span>Menu</span>
          </button>
          <div>
            <div className="flex items-center gap-2.5">
              <HollowStarEmblem size={24} className="shrink-0" />
              <h1 className="font-display text-xl font-bold text-[#F4EFE4]">
                Jornada da Estrela Oca
              </h1>
            </div>
            <p className="text-xs text-[#9C9588]">
              Modo Roguelike · 5 etapas ramificadas · Concluir a jornada concede +{ROGUELIKE_COMPLETION_BONUS} Pontos de bônus
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 tabular-nums">
          {completedWinsCount > 0 && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#161B22] border border-white/12 text-xs text-[#81A7A0]">
              <Trophy size={13} />
              <span>{completedWinsCount} concluída{completedWinsCount > 1 ? 's' : ''}</span>
            </span>
          )}
          <div className="flex items-center gap-2 px-4 py-2 bg-[#1A1610] border border-[#F2B45B]/45">
            <PointsCoinIcon size={17} />
            <span className="text-base font-bold text-[#F2B45B]">{points}</span>
            <span className="text-xs text-[#C8C0B0]">Pontos</span>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto p-6 space-y-6">
        {/* No active run -> briefing & launch panel */}
        {!activeRun ? (
          <section className="max-w-3xl mx-auto bg-[#12161D] border border-white/14 p-7 space-y-6">
            <div className="space-y-2">
              <p className="text-[11px] uppercase tracking-[0.22em] text-[#D6C9A7] font-semibold">
                Expedição Tática
              </p>
              <h2 className="font-display text-3xl font-bold text-[#F4EFE4]">
                Atravesse as 5 Etapas
              </h2>
              <p className="text-sm text-[#CFC7B7] leading-relaxed">
                Enfrente uma rota ramificada de cinco duelos crescentes contra adversários gerados com decks oficiais de 30 cartas. Vitória libera os próximos caminhos; derrota, empate ou desistência encerra imediatamente a jornada.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div className="p-3.5 bg-[#0E1116] border border-white/10 space-y-1">
                <p className="font-display font-bold text-[#F2B45B]">5 Etapas</p>
                <p className="text-[#A8A092]">
                  Escolha seu trajeto entre 2 e 3 rotas até o Guardião final na Etapa 5.
                </p>
              </div>
              <div className="p-3.5 bg-[#0E1116] border border-white/10 space-y-1">
                <p className="font-display font-bold text-[#81A7A0]">+{ROGUELIKE_COMPLETION_BONUS} Pontos</p>
                <p className="text-[#A8A092]">
                  Bônus único ao vencer a Etapa 5, somado às recompensas normais de cada duelo.
                </p>
              </div>
              <div className="p-3.5 bg-[#0E1116] border border-white/10 space-y-1">
                <p className="font-display font-bold text-[#E06D58]">Sem Segunda Chance</p>
                <p className="text-[#A8A092]">
                  Derrota, empate ou desistência encerra a expedição sem bônus final.
                </p>
              </div>
            </div>

            <div className="border-t border-white/10 pt-5 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <label className="block flex-1 space-y-1.5">
                <span className="text-[11px] uppercase tracking-wider text-[#B8B0A0] font-semibold">
                  Seu Deck para esta Jornada
                </span>
                <select
                  aria-label="Deck do jogador na jornada"
                  value={chosenDeck.id}
                  onChange={(e) => onSelectPlayerDeck(e.target.value)}
                  className="w-full px-3 py-2.5 bg-[#0D1015] border border-white/20 text-sm text-[#F4EFE4] cursor-pointer focus:border-[#F2B45B] focus:outline-none"
                >
                  {availableDecks.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name} {d.isStarter ? '(Pronto)' : '(Personalizado)'}
                    </option>
                  ))}
                </select>
              </label>

              <button
                type="button"
                data-testid="start-roguelike-run-btn"
                onClick={() => onStartNewRun(chosenDeck.id)}
                className="inline-flex items-center justify-center gap-2.5 px-7 py-3 bg-[#B36634] hover:bg-[#C6743E] border border-[#F2B45B]/85 text-[#0D0E11] font-display font-bold text-sm uppercase tracking-wider cursor-pointer"
              >
                <Swords size={16} />
                <span>Iniciar Jornada</span>
              </button>
            </div>
          </section>
        ) : (
          <>
            {/* Status Banner for completed / failed runs */}
            {activeRun.status === 'completed' && (
              <section
                data-testid="roguelike-completed-banner"
                className="bg-[#141D1B] border border-[#81A7A0]/70 p-5 flex flex-wrap items-center justify-between gap-4"
              >
                <div className="flex items-start gap-3">
                  <Trophy size={24} className="text-[#F2B45B] shrink-0 mt-0.5" />
                  <div>
                    <h2 className="font-display text-xl font-bold text-[#F2B45B]">
                      Jornada Concluída!
                    </h2>
                    <p className="text-xs text-[#D6D0C4] mt-0.5">
                      Você venceu todas as {ROGUELIKE_TOTAL_STAGES} etapas com{' '}
                      <strong>{activeRun.playerDeckName}</strong> e recebeu{' '}
                      <strong className="text-[#F2B45B]">
                        +{activeRun.bonusPointsAwarded} Pontos
                      </strong>{' '}
                      de bônus de conclusão (já creditados).
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  data-testid="new-roguelike-run-btn"
                  onClick={() => onStartNewRun(chosenDeck.id)}
                  className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#B36634] hover:bg-[#C6743E] border border-[#F2B45B]/80 text-[#0D0E11] font-display font-bold text-xs uppercase tracking-wider cursor-pointer"
                >
                  <RotateCcw size={14} />
                  <span>Nova Jornada</span>
                </button>
              </section>
            )}

            {activeRun.status === 'failed' && (
              <section
                data-testid="roguelike-failed-banner"
                className="bg-[#201415] border border-[#E06D58]/65 p-5 flex flex-wrap items-center justify-between gap-4"
              >
                <div className="flex items-start gap-3">
                  <Skull size={24} className="text-[#E06D58] shrink-0 mt-0.5" />
                  <div>
                    <h2 className="font-display text-xl font-bold text-[#F2C3BA]">
                      Jornada Encerrada
                    </h2>
                    <p className="text-xs text-[#D6C6C2] mt-0.5">
                      Encerrada por{' '}
                      <strong>
                        {activeRun.lastOutcome === 'draw'
                          ? 'empate'
                          : activeRun.lastOutcome === 'forfeit'
                          ? 'desistência'
                          : 'derrota'}
                      </strong>{' '}
                      após {activeRun.completedNodeIds.length}/{ROGUELIKE_TOTAL_STAGES} etapa(s) vencida(s). O bônus de +{ROGUELIKE_COMPLETION_BONUS} Pontos não foi concedido.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  data-testid="new-roguelike-run-btn"
                  onClick={() => onStartNewRun(chosenDeck.id)}
                  className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#B36634] hover:bg-[#C6743E] border border-[#F2B45B]/80 text-[#0D0E11] font-display font-bold text-xs uppercase tracking-wider cursor-pointer"
                >
                  <RotateCcw size={14} />
                  <span>Iniciar Nova Jornada</span>
                </button>
              </section>
            )}

            {/* Main Map + Selected Node Inspector */}
            <div className="grid grid-cols-1 xl:grid-cols-[1fr_320px] gap-5 items-start">
              {/* Branching SVG Map */}
              <section className="bg-[#11141B] border border-white/12 p-4 space-y-3 overflow-x-auto">
                <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                  <div className="text-xs text-[#C8C0B0]">
                    Deck da jornada:{' '}
                    <strong className="text-[#F4EFE4]">{activeRun.playerDeckName}</strong> ·
                    Progresso:{' '}
                    <strong className="text-[#F2B45B] tabular-nums">
                      {activeRun.completedNodeIds.length}/{ROGUELIKE_TOTAL_STAGES}
                    </strong>
                  </div>

                  {activeRun.status === 'in_progress' && (
                    <div className="flex items-center gap-2">
                      {confirmAbandon ? (
                        <>
                          <span className="text-[11px] text-[#E06D58]">Encerrar sem bônus?</span>
                          <button
                            type="button"
                            onClick={() => {
                              setConfirmAbandon(false);
                              onAbandonRun();
                            }}
                            className="px-2.5 py-1 bg-[#6E2921] hover:bg-[#87342A] border border-[#E06D58] text-[11px] text-[#F4EFE4] cursor-pointer"
                          >
                            Confirmar
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmAbandon(false)}
                            className="px-2 py-1 bg-[#1B2028] border border-white/15 text-[11px] cursor-pointer"
                          >
                            Cancelar
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmAbandon(true)}
                          className="text-[11px] text-[#9C9588] hover:text-[#E06D58] cursor-pointer"
                        >
                          Abandonar jornada
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {/* Stage headers */}
                <div className="min-w-[820px]">
                  <div className="grid grid-cols-5 text-center text-[10px] uppercase tracking-[0.16em] text-[#8E877A] pb-1 border-b border-white/6">
                    <span>Etapa 1 · Entrada</span>
                    <span>Etapa 2 · Borda</span>
                    <span>Etapa 3 · Ruínas</span>
                    <span>Etapa 4 · Elite</span>
                    <span className="text-[#F2B45B]">Etapa 5 · Chefe</span>
                  </div>

                  <div className="relative w-full aspect-[980/360]">
                    {/* Connecting etched paths */}
                    <svg
                      viewBox="0 0 980 360"
                      className="absolute inset-0 w-full h-full pointer-events-none"
                      aria-hidden="true"
                    >
                      {activeRun.nodes.map((node) => {
                        const from = getNodeCoords(node);
                        return node.nextIds.map((nextId) => {
                          const target = nodeMap.get(nextId);
                          if (!target) return null;
                          const to = getNodeCoords(target);
                          const isTraversed =
                            node.status === 'completed' &&
                            (target.status === 'completed' ||
                              target.status === 'available' ||
                              target.status === 'active' ||
                              target.status === 'failed');
                          const isAvailablePath =
                            node.status === 'completed' &&
                            (target.status === 'available' || target.status === 'active');
                          const isOutgoingFromCurrent =
                            (node.status === 'available' || node.status === 'active') &&
                            target.status === 'locked';
                          const midX = (from.x + to.x) / 2;
                          return (
                            <path
                              key={`${node.id}-${nextId}`}
                              d={`M ${from.x} ${from.y} C ${midX} ${from.y}, ${midX} ${to.y}, ${to.x} ${to.y}`}
                              fill="none"
                              stroke={
                                isAvailablePath
                                  ? '#F2B45B'
                                  : isTraversed
                                  ? '#81A7A0'
                                  : isOutgoingFromCurrent
                                  ? '#B88B4A'
                                  : '#586272'
                              }
                              strokeWidth={
                                isAvailablePath
                                  ? 2.8
                                  : isTraversed
                                  ? 2.2
                                  : isOutgoingFromCurrent
                                  ? 2.0
                                  : 1.8
                              }
                              strokeDasharray={
                                isAvailablePath ? '6 4' : isTraversed ? undefined : '5 5'
                              }
                              opacity={
                                isTraversed || isAvailablePath
                                  ? 0.94
                                  : isOutgoingFromCurrent
                                  ? 0.72
                                  : 0.78
                              }
                            />
                          );
                        });
                      })}
                    </svg>

                    {/* Interactive Encounter Nodes */}
                    {activeRun.nodes.map((node) => {
                      const pos = getNodeCoords(node);
                      const isFocused = focusedNode?.id === node.id;
                      const playable = canStartRoguelikeNode(activeRun, node.id);
                      const archMeta = ARCHETYPE_META[node.opponent.primaryArchetype];

                      let borderClass = 'border-white/15 bg-[#151820] text-[#8E877A]';
                      if (node.status === 'available' || node.status === 'active') {
                        borderClass = node.isBoss
                          ? 'border-[#F2B45B] bg-[#241A12] text-[#F4EFE4] shadow-[0_0_20px_rgba(242,180,91,0.28)]'
                          : 'border-[#F2B45B] bg-[#1C1B17] text-[#F4EFE4] shadow-[0_0_14px_rgba(242,180,91,0.18)]';
                      } else if (node.status === 'completed') {
                        borderClass = 'border-[#81A7A0]/80 bg-[#14201E] text-[#CFE4DF]';
                      } else if (node.status === 'failed') {
                        borderClass = 'border-[#E06D58]/85 bg-[#271516] text-[#F2C3BA]';
                      } else if (node.status === 'skipped') {
                        borderClass = 'border-white/8 bg-[#101217] text-[#5D5850] opacity-55';
                      }

                      return (
                        <button
                          key={node.id}
                          type="button"
                          data-testid={`roguelike-node-${node.id}`}
                          data-node-status={node.status}
                          onClick={() => setFocusedNodeId(node.id)}
                          style={{
                            left: `${(pos.x / 980) * 100}%`,
                            top: `${(pos.y / 360) * 100}%`,
                          }}
                          className={`absolute -translate-x-1/2 -translate-y-1/2 ${
                            node.isBoss ? 'w-[154px] py-2.5 px-2.5' : 'w-[136px] py-2 px-2'
                          } border transition-transform cursor-pointer text-left ${borderClass} ${
                            isFocused ? 'ring-2 ring-[#F2B45B] scale-[1.05] z-20' : 'hover:scale-[1.03] z-10'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1 mb-1">
                            <ArchetypeCrest
                              archetype={node.opponent.primaryArchetype}
                              size={node.isBoss ? 17 : 14}
                            />
                            {node.status === 'completed' ? (
                              <Check size={13} className="text-[#81A7A0]" />
                            ) : node.status === 'failed' ? (
                              <Skull size={13} className="text-[#E06D58]" />
                            ) : node.isBoss ? (
                              <Crown size={13} className="text-[#F2B45B]" />
                            ) : playable ? (
                              <Swords size={12} className="text-[#F2B45B]" />
                            ) : (
                              <Lock size={11} className="text-[#6F6A62]" />
                            )}
                          </div>
                          <p className="font-display text-[10.5px] font-bold leading-tight line-clamp-2">
                            {node.opponent.name}
                          </p>
                          <p
                            className="text-[9px] truncate mt-0.5"
                            style={{
                              color:
                                node.status === 'skipped' || node.status === 'locked'
                                  ? '#7C756A'
                                  : archMeta.light,
                            }}
                          >
                            {node.opponent.strategyLabel}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </section>

              {/* Focused Encounter Details & Launch */}
              <aside className="bg-[#12161D] border border-white/14 p-5 space-y-4">
                {focusedNode ? (
                  <>
                    <div className="space-y-1.5 border-b border-white/10 pb-3">
                      <div className="flex items-center justify-between text-[11px] text-[#9C9588]">
                        <span className="uppercase tracking-wider font-semibold">
                          Etapa {focusedNode.stage}/{ROGUELIKE_TOTAL_STAGES}
                          {focusedNode.isBoss ? ' · Chefe Final' : ''}
                        </span>
                        <DifficultyDiamonds level={focusedNode.opponent.difficulty} />
                      </div>
                      <h2 className="font-display text-lg font-bold text-[#F4EFE4]">
                        {focusedNode.opponent.name}
                      </h2>
                      <p className="text-xs text-[#B8B0A0]">{focusedNode.opponent.title}</p>
                    </div>

                    <div className="space-y-2 text-xs">
                      <div className="flex items-center gap-2">
                        <ArchetypeCrest
                          archetype={focusedNode.opponent.primaryArchetype}
                          size={16}
                        />
                        <div>
                          <p className="text-[#F4EFE4] font-semibold">
                            Deck: {focusedNode.opponent.deck.name}
                          </p>
                          <p className="text-[11px] text-[#9C9588]">
                            Estratégia: {focusedNode.opponent.strategyLabel} · 30 cartas válidas
                          </p>
                        </div>
                      </div>
                      <p className="text-[#C8C0B0] leading-relaxed pt-1">
                        {focusedNode.opponent.strategySummary}
                      </p>
                      <p className="text-[11px] text-[#8E877A]">
                        Local: {focusedNode.label}
                      </p>
                    </div>

                    <div className="border-t border-white/10 pt-3 space-y-2 text-[11px] text-[#A8A092]">
                      <p>
                        Recompensa do duelo: <strong className="text-[#F4EFE4]">+100 Pts</strong> (vitória) · +60 (empate) · +40 (derrota)
                      </p>
                      {focusedNode.isBoss && (
                        <p className="text-[#F2B45B]">
                          Bônus de conclusão da jornada: <strong>+{ROGUELIKE_COMPLETION_BONUS} Pontos extras</strong> ao vencer!
                        </p>
                      )}
                    </div>

                    {canStartRoguelikeNode(activeRun, focusedNode.id) ? (
                      <button
                        type="button"
                        data-testid="roguelike-enter-battle-btn"
                        onClick={() => onStartBattle(focusedNode.id)}
                        className="w-full inline-flex items-center justify-center gap-2 py-3 bg-[#B36634] hover:bg-[#C6743E] border border-[#F2B45B]/85 text-[#0D0E11] font-display font-bold text-sm uppercase tracking-wider cursor-pointer"
                      >
                        <Swords size={16} />
                        <span>
                          {focusedNode.isBoss ? 'Desafiar Chefe Final' : 'Iniciar Batalha'}
                        </span>
                      </button>
                    ) : (
                      <div className="w-full py-2.5 px-3 text-center text-xs bg-[#0E1116] border border-white/10 text-[#8E877A]">
                        {focusedNode.status === 'completed'
                          ? 'Encontro já vencido'
                          : focusedNode.status === 'failed'
                          ? 'Jornada encerrada neste encontro'
                          : focusedNode.status === 'skipped'
                          ? 'Rota alternativa não escolhida'
                          : 'Vença a etapa conectada anterior para liberar'}
                      </div>
                    )}
                  </>
                ) : (
                  <p className="text-xs text-[#8E877A]">
                    Selecione um nó no mapa para ver detalhes do adversário.
                  </p>
                )}
              </aside>
            </div>
          </>
        )}

        {/* Recent Roguelike Run History */}
        {history.length > 0 && (
          <section className="space-y-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#A8A092]">
              Histórico de Jornadas ({history.length})
            </h3>
            <div className="divide-y divide-white/8 border border-white/10 bg-[#12151A]">
              {history.slice(0, 6).map((item) => (
                <div
                  key={item.runId}
                  className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                >
                  <div className="flex items-center gap-3">
                    <span
                      className={`font-semibold ${
                        item.status === 'completed' ? 'text-[#81A7A0]' : 'text-[#E06D58]'
                      }`}
                    >
                      {item.status === 'completed' ? 'Concluída' : 'Encerrada'}
                    </span>
                    <span className="text-[#ECE6D8]">{item.playerDeckName}</span>
                    <span className="text-[#8E877A] tabular-nums">
                      {item.stagesCleared}/{ROGUELIKE_TOTAL_STAGES} etapas
                    </span>
                    {item.lastOpponentName && (
                      <span className="text-[#7D766A]">· Último: {item.lastOpponentName}</span>
                    )}
                  </div>
                  <span className="tabular-nums text-[#F2B45B]">
                    {item.bonusPointsAwarded > 0
                      ? `+${item.bonusPointsAwarded} Pts bônus`
                      : 'Sem bônus'}
                  </span>
                </div>
              ))}
            </div>
          </section>
        )}
      </main>
    </div>
  );
};
