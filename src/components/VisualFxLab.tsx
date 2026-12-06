import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Pause, Play, RotateCcw, Trash2 } from 'lucide-react';
import {
  Archetype,
  ARCHETYPE_META,
  CardCategory,
  getCard,
  HeroAnimationId,
  PlayableArchetype,
  Rarity,
  RARITY_META,
  ResponseOutcomeVisual,
} from '../data/cards';
import { VisualEvent } from '../engine/types';
import { GameCard } from './GameCard';
import { ResponseReturnArrowIcon } from './GameIcons';
import { VfxMetricsSnapshot, VfxOverlay, VfxOverlayHandle } from '../vfx/VfxOverlay';
import {
  getResponseVisualLabel,
  HERO_VFX_DURATION_MS,
  MAX_SIMULTANEOUS_PARTICLES,
  RARITY_VFX_PARAMS,
} from '../vfx/vfxConfig';
import { soundFx } from '../utils/audio';

interface VisualFxLabProps {
  onBack: () => void;
  customArtMap: Record<number, string>;
  reducedMotion: boolean;
}

const SAMPLE_CARD_BY_COMBO: Record<CardCategory, Record<Archetype, number>> = {
  monster: {
    ferruneos: 2,
    vigilia: 15,
    orun: 26,
    miriades: 64,
    companhia: 80,
    seiva: 92,
    independent: 37,
  },
  spell: {
    ferruneos: 10,
    vigilia: 20,
    orun: 33,
    miriades: 75,
    companhia: 89,
    seiva: 102,
    independent: 63,
  },
  response: {
    ferruneos: 55,
    vigilia: 57,
    orun: 59,
    miriades: 76,
    companhia: 90,
    seiva: 104,
    independent: 61,
  },
};

export const VisualFxLab: React.FC<VisualFxLabProps> = ({
  onBack,
  customArtMap,
  reducedMotion,
}) => {
  const [category, setCategory] = useState<CardCategory>('monster');
  const [rarity, setRarity] = useState<Rarity>('rare');
  const [archetype, setArchetype] = useState<Archetype>('ferruneos');
  const [responseVisual, setResponseVisual] = useState<ResponseOutcomeVisual>('return');
  const [paused, setPaused] = useState(false);
  const [speed, setSpeed] = useState<1 | 1.5>(1);
  const [activeHeroCardId, setActiveHeroCardId] = useState<number | null>(null);
  const [metrics, setMetrics] = useState<VfxMetricsSnapshot>({
    canvasActive: false,
    activeParticles: 0,
    activeEffects: 0,
    lastDurationMs: 0,
  });
  const [repeatCount, setRepeatCount] = useState<number>(0);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const originRef = useRef<HTMLDivElement | null>(null);
  const targetRef = useRef<HTMLDivElement | null>(null);
  const auxRef = useRef<HTMLDivElement | null>(null);
  const vfxRef = useRef<VfxOverlayHandle | null>(null);
  const timersRef = useRef<number[]>([]);
  const seqRef = useRef(1);

  const clearTimers = () => {
    for (const t of timersRef.current) window.clearTimeout(t);
    timersRef.current = [];
  };

  useEffect(() => () => clearTimers(), []);

  const getRelCenter = (el: HTMLDivElement | null): { x: number; y: number } => {
    const stage = stageRef.current;
    if (!stage || !el) return { x: 320, y: 200 };
    const sr = stage.getBoundingClientRect();
    const er = el.getBoundingClientRect();
    return {
      x: er.left - sr.left + er.width * 0.5,
      y: er.top - sr.top + er.height * 0.5,
    };
  };

  const fireCategoryEffect = () => {
    setActiveHeroCardId(null);
    const id = `lab-${seqRef.current++}`;
    const cardId = SAMPLE_CARD_BY_COMBO[category][archetype];
    const eventType =
      category === 'monster'
        ? 'monster-summoned'
        : category === 'spell'
        ? 'spell-activated'
        : 'response-activated';

    const event: VisualEvent = {
      eventId: id,
      eventType,
      cardId,
      cardCategory: category,
      rarity,
      archetype,
      result: `${category} · ${rarity}`,
      responseVisual,
      timestamp: Date.now(),
    };

    if (category === 'monster') soundFx.play('summon');
    else if (category === 'spell') soundFx.play('spell');
    else soundFx.play('response');

    vfxRef.current?.trigger({
      id,
      event,
      source: getRelCenter(originRef.current),
      target: getRelCenter(targetRef.current),
      secondary: getRelCenter(auxRef.current),
    });
  };

  const fireThreeTimes = () => {
    clearTimers();
    const baseMs = Math.round(RARITY_VFX_PARAMS[rarity].durationMs / speed) + 180;
    setRepeatCount(1);
    fireCategoryEffect();
    timersRef.current.push(
      window.setTimeout(() => {
        setRepeatCount(2);
        fireCategoryEffect();
      }, baseMs)
    );
    timersRef.current.push(
      window.setTimeout(() => {
        setRepeatCount(3);
        fireCategoryEffect();
      }, baseMs * 2)
    );
    timersRef.current.push(
      window.setTimeout(() => {
        setRepeatCount(0);
      }, baseMs * 3)
    );
  };

  const fireHero = (
    heroId: 1 | 14 | 25 | 71 | 78 | 100,
    anim: HeroAnimationId,
    arch: PlayableArchetype
  ) => {
    setActiveHeroCardId(heroId);
    setArchetype(arch);
    setRarity('legendary');
    setCategory('monster');
    soundFx.play('hero');
    const id = `lab-hero-${seqRef.current++}`;
    vfxRef.current?.trigger({
      id,
      event: {
        eventId: id,
        eventType: 'hero-summoned',
        cardId: heroId,
        cardCategory: 'monster',
        rarity: 'legendary',
        archetype: arch,
        heroAnimation: anim,
        result: getCard(heroId).name,
        timestamp: Date.now(),
      },
      source: getRelCenter(originRef.current),
      target: getRelCenter(targetRef.current),
    });
  };

  const fireFeedback = (
    eventType: VisualEvent['eventType'],
    value?: number,
    cue: Parameters<typeof soundFx.play>[0] = 'click'
  ) => {
    soundFx.play(cue);
    const id = `lab-fb-${seqRef.current++}`;
    vfxRef.current?.trigger({
      id,
      event: {
        eventId: id,
        eventType,
        cardId: SAMPLE_CARD_BY_COMBO[category][archetype],
        cardCategory: category,
        rarity,
        archetype,
        value,
        result: eventType,
        timestamp: Date.now(),
      },
      source: getRelCenter(eventType === 'combat-tie' || eventType === 'monsters-swapped' || eventType === 'monster-moved' ? auxRef.current : originRef.current),
      target: getRelCenter(targetRef.current),
    });
  };

  const previewCard = getCard(activeHeroCardId ?? SAMPLE_CARD_BY_COMBO[category][archetype]);
  const currentSpec = RARITY_VFX_PARAMS[rarity];

  return (
    <div className="min-h-screen w-full bg-[#0D0E11] text-[#ECE6D8] flex flex-col">
      {/* Compact lab utility bar */}
      <div className="flex items-center justify-between px-6 py-3 border-b border-white/10 bg-[#12151A]">
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-2 px-3 py-1.5 bg-[#1B1F26] hover:bg-[#252A33] border border-white/15 text-sm text-[#ECE6D8] cursor-pointer"
          >
            <ArrowLeft size={15} />
            <span>Voltar</span>
          </button>
          <div>
            <h1 className="font-display text-lg font-semibold tracking-wide text-[#F4EFE4]">
              Visual FX Lab
            </h1>
            <p className="text-xs text-[#9C9588]">
              Ferramenta interna de verificação de efeitos 2D (SVG + Canvas 2D · sem partida ativa)
            </p>
          </div>
        </div>

        {/* Live canvas & particle readout */}
        <div className="flex items-center gap-5 text-xs tabular-nums text-[#C8C0B0]">
          <span>
            Canvas:{' '}
            <strong className={metrics.canvasActive ? 'text-[#F2B45B]' : 'text-[#81A7A0]'}>
              {metrics.canvasActive ? 'Ativo' : 'Inativo'}
            </strong>
          </span>
          <span>
            Partículas:{' '}
            <strong className="text-[#F4EFE4]">
              {metrics.activeParticles} / {MAX_SIMULTANEOUS_PARTICLES}
            </strong>
          </span>
          <span>
            Alvo:{' '}
            <strong className="text-[#F4EFE4]">
              {activeHeroCardId ? HERO_VFX_DURATION_MS : currentSpec.durationMs} ms
            </strong>
          </span>
        </div>
      </div>

      {/* Main split */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-[360px_1fr] min-h-0">
        {/* Controls Column */}
        <aside className="p-5 border-r border-white/10 bg-[#111419] space-y-5 overflow-y-auto">
          {/* Category */}
          <section className="space-y-2">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[#A8A092]">
              Categoria da Carta
            </h2>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  { id: 'monster', label: 'Monstro' },
                  { id: 'spell', label: 'Magia' },
                  { id: 'response', label: 'Resposta' },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setCategory(item.id);
                    setActiveHeroCardId(null);
                  }}
                  className={`px-2.5 py-2 text-xs font-medium border cursor-pointer transition-colors ${
                    category === item.id
                      ? 'bg-[#2A2218] border-[#F2B45B] text-[#F2B45B]'
                      : 'bg-[#171B21] border-white/10 text-[#C8C0B0] hover:border-white/25'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </section>

          {/* Rarity */}
          <section className="space-y-2">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[#A8A092]">
              Raridade ({currentSpec.durationMs} ms · {currentSpec.particleCount} part.)
            </h2>
            <div className="grid grid-cols-5 gap-1">
              {(['common', 'uncommon', 'rare', 'epic', 'legendary'] as Rarity[]).map((r) => {
                const shortLabel: Record<Rarity, string> = {
                  common: 'Comum',
                  uncommon: 'Incom.',
                  rare: 'Rara',
                  epic: 'Épica',
                  legendary: 'Lend.',
                };
                return (
                  <button
                    key={r}
                    type="button"
                    onClick={() => {
                      setRarity(r);
                      setActiveHeroCardId(null);
                    }}
                    className={`px-1 py-2 text-[11px] font-medium border cursor-pointer transition-colors ${
                      rarity === r
                        ? 'bg-[#22262E] text-[#F4EFE4]'
                        : 'bg-[#171B21] border-white/10 text-[#A8A092] hover:border-white/25'
                    }`}
                    style={rarity === r ? { borderColor: RARITY_META[r].color } : undefined}
                  >
                    {shortLabel[r]}
                  </button>
                );
              })}
            </div>
          </section>

          {/* Archetype / material */}
          <section className="space-y-2">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[#A8A092]">
              Arquétipo / Material
            </h2>
            <div className="grid grid-cols-2 gap-1.5">
              {(['ferruneos', 'vigilia', 'orun', 'miriades', 'companhia', 'seiva', 'independent'] as Archetype[]).map((a) => (
                <button
                  key={a}
                  type="button"
                  onClick={() => {
                    setArchetype(a);
                    setActiveHeroCardId(null);
                  }}
                  className={`px-2.5 py-2 text-xs font-medium border text-left cursor-pointer transition-colors ${
                    archetype === a
                      ? 'bg-[#20252C] text-[#F4EFE4]'
                      : 'bg-[#171B21] border-white/10 text-[#A8A092] hover:border-white/25'
                  }`}
                  style={archetype === a ? { borderColor: ARCHETYPE_META[a].primary } : undefined}
                >
                  {ARCHETYPE_META[a].label}
                </button>
              ))}
            </div>
          </section>

          {/* Response outcome visual */}
          {category === 'response' && (
            <section className="space-y-2">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-[#A8A092] flex items-center gap-1.5">
                <ResponseReturnArrowIcon size={14} color="#F2B45B" />
                <span>Consequência da Resposta</span>
              </h2>
              <div className="grid grid-cols-2 gap-1.5">
                {(['block', 'deflect', 'cancel', 'return'] as ResponseOutcomeVisual[]).map((rv) => (
                  <button
                    key={rv}
                    type="button"
                    onClick={() => setResponseVisual(rv)}
                    className={`px-2.5 py-1.5 text-xs border cursor-pointer ${
                      responseVisual === rv
                        ? 'bg-[#2A2218] border-[#F2B45B] text-[#F2B45B]'
                        : 'bg-[#171B21] border-white/10 text-[#C8C0B0]'
                    }`}
                  >
                    {getResponseVisualLabel(rv)}
                  </button>
                ))}
              </div>
            </section>
          )}

          {/* Primary execution actions */}
          <section className="space-y-2 pt-2 border-t border-white/10">
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={fireCategoryEffect}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 bg-[#A85E32] hover:bg-[#BC6B3B] border border-[#F2B45B]/60 text-xs font-semibold text-[#0D0E11] cursor-pointer"
              >
                <Play size={14} />
                <span>Executar</span>
              </button>
              <button
                type="button"
                onClick={fireThreeTimes}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 bg-[#1D222A] hover:bg-[#272D37] border border-white/15 text-xs font-semibold text-[#ECE6D8] cursor-pointer"
              >
                <RotateCcw size={14} />
                <span>{repeatCount > 0 ? `Ciclo ${repeatCount}/3` : 'Testar 3×'}</span>
              </button>
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              <button
                type="button"
                onClick={() => setPaused((p) => !p)}
                className="inline-flex items-center justify-center gap-1 px-2 py-1.5 bg-[#171B21] hover:bg-[#20262F] border border-white/12 text-[11px] text-[#D8D0C0] cursor-pointer"
              >
                {paused ? <Play size={12} /> : <Pause size={12} />}
                <span>{paused ? 'Retomar' : 'Pausar'}</span>
              </button>
              <button
                type="button"
                onClick={() => setSpeed((s) => (s === 1 ? 1.5 : 1))}
                className="px-2 py-1.5 bg-[#171B21] hover:bg-[#20262F] border border-white/12 text-[11px] tabular-nums text-[#D8D0C0] cursor-pointer"
              >
                Vel. {speed}×
              </button>
              <button
                type="button"
                onClick={() => {
                  clearTimers();
                  setRepeatCount(0);
                  vfxRef.current?.clear();
                }}
                className="inline-flex items-center justify-center gap-1 px-2 py-1.5 bg-[#171B21] hover:bg-[#281A1A] border border-white/12 text-[11px] text-[#D99B8C] cursor-pointer"
              >
                <Trash2 size={12} />
                <span>Limpar</span>
              </button>
            </div>
          </section>

          {/* Exclusive Hero 2D sequences */}
          <section className="space-y-2 pt-2 border-t border-white/10">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[#F2B45B]">
              Heróis Exclusivos (2,2 s · 2D abstrato)
            </h2>
            <div className="space-y-1.5">
              <button
                type="button"
                onClick={() => fireHero(1, 'colosso-da-bigorna', 'ferruneos')}
                className="w-full px-3 py-2 bg-[#1A1D21] hover:bg-[#25241F] border border-[#A85E32]/60 text-left text-xs text-[#F1EBE0] cursor-pointer flex items-center justify-between"
              >
                <span>Colosso da Bigorna</span>
                <span className="text-[10px] text-[#F2B45B]">Ferrúneos</span>
              </button>
              <button
                type="button"
                onClick={() => fireHero(14, 'arauto-da-cinza', 'vigilia')}
                className="w-full px-3 py-2 bg-[#1B181B] hover:bg-[#271F21] border border-[#9E3D2E]/60 text-left text-xs text-[#F1EBE0] cursor-pointer flex items-center justify-between"
              >
                <span>Arauto da Cinza</span>
                <span className="text-[10px] text-[#E58A43]">Vigília</span>
              </button>
              <button
                type="button"
                onClick={() => fireHero(25, 'tita-de-obsidiana', 'orun')}
                className="w-full px-3 py-2 bg-[#151C21] hover:bg-[#1C2830] border border-[#81A7A0]/60 text-left text-xs text-[#F1EBE0] cursor-pointer flex items-center justify-between"
              >
                <span>Titã de Obsidiana</span>
                <span className="text-[10px] text-[#81A7A0]">Orun</span>
              </button>
              <button
                type="button"
                onClick={() => fireHero(71, 'quimera-das-muitas-formas', 'miriades')}
                className="w-full px-3 py-2 bg-[#1B1721] hover:bg-[#262030] border border-[#51405F]/80 text-left text-xs text-[#F1EBE0] cursor-pointer flex items-center justify-between"
              >
                <span>Quimera das Muitas Formas</span>
                <span className="text-[10px] text-[#D2C4D9]">Miríades</span>
              </button>
              <button
                type="button"
                onClick={() => fireHero(78, 'mestre-dos-lacos', 'companhia')}
                className="w-full px-3 py-2 bg-[#151E1E] hover:bg-[#1D2B2A] border border-[#365B59]/80 text-left text-xs text-[#F1EBE0] cursor-pointer flex items-center justify-between"
              >
                <span>Mestre dos Laços</span>
                <span className="text-[10px] text-[#C99B59]">Companhia</span>
              </button>
              <button
                type="button"
                onClick={() => fireHero(100, 'coracao-da-floresta', 'seiva')}
                className="w-full px-3 py-2 bg-[#141E18] hover:bg-[#1C2B22] border border-[#31533D]/80 text-left text-xs text-[#F1EBE0] cursor-pointer flex items-center justify-between"
              >
                <span>Coração da Floresta</span>
                <span className="text-[10px] text-[#C78BA7]">Seiva</span>
              </button>
            </div>
          </section>

          {/* Shared Functional Feedbacks */}
          <section className="space-y-2 pt-2 border-t border-white/10">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[#A8A092]">
              Feedbacks Funcionais Compartilhados
            </h2>
            <div className="grid grid-cols-3 gap-1.5">
              <button type="button" onClick={() => fireFeedback('attack-declared', undefined, 'attack')} className="px-2 py-1.5 text-[11px] bg-[#171B21] hover:bg-[#232933] border border-white/10 cursor-pointer">
                Ataque
              </button>
              <button type="button" onClick={() => fireFeedback('impact', undefined, 'impact')} className="px-2 py-1.5 text-[11px] bg-[#171B21] hover:bg-[#232933] border border-white/10 cursor-pointer">
                Impacto
              </button>
              <button type="button" onClick={() => fireFeedback('monster-destroyed', undefined, 'destroy')} className="px-2 py-1.5 text-[11px] bg-[#171B21] hover:bg-[#232933] border border-white/10 cursor-pointer">
                Destruição
              </button>
              <button type="button" onClick={() => fireFeedback('combat-tie', undefined, 'destroy')} className="px-2 py-1.5 text-[11px] bg-[#171B21] hover:bg-[#232933] border border-white/10 cursor-pointer">
                Empate
              </button>
              <button type="button" onClick={() => fireFeedback('monster-sacrificed', undefined, 'destroy')} className="px-2 py-1.5 text-[11px] bg-[#171B21] hover:bg-[#232933] border border-white/10 cursor-pointer">
                Sacrifício
              </button>
              <button type="button" onClick={() => fireFeedback('monster-moved', undefined, 'move')} className="px-2 py-1.5 text-[11px] bg-[#171B21] hover:bg-[#232933] border border-white/10 cursor-pointer">
                Mover
              </button>
              <button type="button" onClick={() => fireFeedback('monsters-swapped', undefined, 'move')} className="px-2 py-1.5 text-[11px] bg-[#171B21] hover:bg-[#232933] border border-white/10 cursor-pointer">
                Trocar
              </button>
              <button type="button" onClick={() => fireFeedback('equipment-attached', undefined, 'equip')} className="px-2 py-1.5 text-[11px] bg-[#171B21] hover:bg-[#232933] border border-white/10 cursor-pointer">
                Equipar
              </button>
              <button type="button" onClick={() => fireFeedback('atk-changed', 2, 'equip')} className="px-2 py-1.5 text-[11px] bg-[#171B21] hover:bg-[#232933] border border-white/10 cursor-pointer">
                +2 ATK
              </button>
              <button type="button" onClick={() => fireFeedback('monster-transformed', undefined, 'summon')} className="px-2 py-1.5 text-[11px] bg-[#171B21] hover:bg-[#232933] border border-[#D2C4D9]/35 text-[#D2C4D9] cursor-pointer">
                Transformar
              </button>
              <button type="button" onClick={() => fireFeedback('card-returned', undefined, 'response')} className="px-2 py-1.5 text-[11px] bg-[#171B21] hover:bg-[#232933] border border-[#C99B59]/35 text-[#C99B59] cursor-pointer">
                Retorno
              </button>
            </div>
          </section>
        </aside>

        {/* Live Stage */}
        <main
          ref={stageRef}
          className="relative flex flex-col items-center justify-between p-10 bg-[radial-gradient(circle_at_50%_48%,#1B2028_0%,#0E1014_70%,#0A0B0E_100%)] overflow-hidden min-h-[540px]"
        >
          {/* Subtle architectural grid lines */}
          <div className="pointer-events-none absolute inset-0 opacity-20 bg-[linear-gradient(to_right,rgba(214,201,167,0.12)_1px,transparent_1px),linear-gradient(to_bottom,rgba(214,201,167,0.12)_1px,transparent_1px)] bg-[size:84px_84px]" />

          <div className="relative z-10 text-xs text-[#9C9588] flex items-center gap-3">
            <span>Carta de amostra: <strong className="text-[#F1EBE0]">{previewCard.name}</strong></span>
            <span>·</span>
            <span>{ARCHETYPE_META[archetype].label}</span>
            <span>·</span>
            <span style={{ color: RARITY_META[rarity].color }}>{RARITY_META[rarity].label}</span>
          </div>

          {/* 2-zone board mockup: Aux (Col 1) and Target (Col 2) */}
          <div className="relative z-10 flex items-center gap-16">
            <div className="flex flex-col items-center gap-2">
              <span className="text-[10px] uppercase tracking-wider text-[#8C8578]">Zona Auxiliar</span>
              <div
                ref={auxRef}
                className="w-28 aspect-[5/7.1] border border-dashed border-white/20 bg-[#14171D]/70 rounded-[5px] flex items-center justify-center text-[10px] text-[#7D766A]"
              >
                Col. 1
              </div>
            </div>

            <div className="flex flex-col items-center gap-2">
              <span className="text-[10px] uppercase tracking-wider text-[#F2B45B]">Zona Alvo</span>
              <div ref={targetRef} className="w-32 aspect-[5/7.1]">
                <GameCard
                  card={previewCard}
                  size="board"
                  customArtUrl={customArtMap[previewCard.id]}
                  isReady={previewCard.category === 'monster'}
                />
              </div>
            </div>
          </div>

          {/* Origin marker (simulates Player Hand / Reaction origin) */}
          <div className="relative z-10 flex flex-col items-center gap-1.5">
            <div
              ref={originRef}
              className="w-24 h-12 border border-white/20 bg-[#15181F] flex items-center justify-center text-[11px] text-[#C8C0B0]"
            >
              Origem (Mão)
            </div>
            <span className="text-[10px] text-[#7D766A]">
              Quando inativo, o loop rAF do Canvas 2D é encerrado automaticamente.
            </span>
          </div>

          <VfxOverlay
            ref={vfxRef}
            paused={paused}
            playbackSpeed={speed}
            reducedMotion={reducedMotion}
            onMetrics={setMetrics}
          />
        </main>
      </div>
    </div>
  );
};
