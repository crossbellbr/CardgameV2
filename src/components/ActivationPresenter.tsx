import React from 'react';
import { ARCHETYPE_META, getCard, RARITY_META } from '../data/cards';
import { ActiveCardFinish } from '../data/cardFinishes';
import { ActivationItem } from '../vfx/frente2Logic';
import { GameCard } from './GameCard';
import { ArchetypeCrest, RaritySealIcon } from './GameIcons';

interface ActivationPresenterProps {
  active: ActivationItem | null;
  pending: ActivationItem[];
  customArtMap: Record<number, string>;
  /** Cosmetic finish for the active card (ALWAYS pass 'normal' for opponent/AI activations). */
  finishId?: ActiveCardFinish;
  durationMs: number;
  reducedMotion: boolean;
}

/**
 * Hybrid non-blocking card activation presenter (Frente 2 §E).
 * - 'center': high-impact spotlight (Heróis, Transformações, Cartas Resposta, Magias Épicas/Lendárias)
 * - 'side': compact top-left card presentation (Magias comuns/raras, Equipamentos, Marcadores, Trocas)
 * - Chain queue strip shows queued upcoming activations in exact FIFO VisualEvent order.
 * Purely pointer-events-none so player clicks and interaction are NEVER blocked.
 */
export const ActivationPresenter: React.FC<ActivationPresenterProps> = ({
  active,
  pending,
  customArtMap,
  finishId = 'normal',
  durationMs,
  reducedMotion,
}) => {
  if (!active) return null;

  const card = getCard(active.cardId);
  const arch = ARCHETYPE_META[active.archetype];
  const rMeta = RARITY_META[active.rarity];
  const visibleChain = pending.slice(0, 3);
  const extraCount = Math.max(0, pending.length - visibleChain.length);

  const animStyle = {
    '--act-dur': `${durationMs}ms`,
  } as React.CSSProperties;

  if (active.tier === 'center') {
    return (
      <div
        data-testid="activation-presenter"
        data-activation-tier="center"
        data-activation-card-id={active.cardId}
        data-activation-queue-count={pending.length}
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 top-14 bottom-[168px] z-[42] flex flex-col items-center justify-center px-4"
      >
        <div
          key={active.id}
          style={{
            ...animStyle,
            borderColor: `${arch.light}CC`,
            boxShadow: `0 22px 58px rgba(0,0,0,0.86), 0 0 28px ${arch.light}2E`,
          }}
          className={`flex items-center gap-4 max-w-[440px] w-full px-4 py-3 bg-[#0C0E13]/95 border rounded-[4px] ${
            reducedMotion ? '' : 'anim-activation-center'
          }`}
        >
          {/* Real card preview preserving canonical 5:7.1 ratio & untouched CardArtwork */}
          <div className="w-[104px] aspect-[5/7.1] shrink-0 shadow-[0_10px_24px_rgba(0,0,0,0.78)]">
            <GameCard
              card={card}
              size="board"
              customArtUrl={customArtMap[card.id]}
              finishId={finishId}
              reducedMotion={true}
            />
          </div>

          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.14em]">
              <ArchetypeCrest archetype={active.archetype} size={13} />
              <span style={{ color: arch.light }} className="truncate">
                {active.tag}
              </span>
            </div>

            <h3 className="font-display text-lg font-bold text-[#F5EFE4] leading-tight truncate">
              {active.cardName}
            </h3>

            <div className="flex items-center gap-1.5 text-[10.5px] text-[#B8B0A0]">
              <span className="truncate">{active.actorLabel}</span>
              <span>·</span>
              <span className="inline-flex items-center gap-1 shrink-0" style={{ color: rMeta.color }}>
                <RaritySealIcon rarity={active.rarity} size={10} />
                {rMeta.label}
              </span>
            </div>

            {active.detail && (
              <p className="text-[11.5px] text-[#DED6C7] leading-snug line-clamp-2 pt-0.5 border-t border-white/10">
                {active.detail}
              </p>
            )}
          </div>
        </div>

        {/* Upcoming chain stack indicator (FIFO order) */}
        {visibleChain.length > 0 && (
          <div
            data-testid="activation-chain-queue"
            className="mt-2 flex flex-wrap items-center justify-center gap-1.5 max-w-[460px]"
          >
            <span className="px-1.5 py-0.5 bg-[#0C0E13]/92 border border-white/15 text-[9.5px] font-semibold uppercase tracking-[0.12em] text-[#A8A092]">
              Cadeia
            </span>
            {visibleChain.map((item, idx) => {
              const iArch = ARCHETYPE_META[item.archetype];
              return (
                <div
                  key={item.id}
                  style={{ borderLeftColor: iArch.light }}
                  className="flex items-center gap-1.5 px-2 py-0.5 bg-[#0E1117]/92 border border-white/14 border-l-2 text-[10px] text-[#E4DCCE]"
                >
                  <span className="tabular-nums text-[9px] text-[#9A9284] font-semibold">
                    #{idx + 2}
                  </span>
                  <span className="font-medium truncate max-w-[112px]">{item.cardName}</span>
                </div>
              );
            })}
            {extraCount > 0 && (
              <span className="px-1.5 py-0.5 bg-[#0E1117]/92 border border-white/14 text-[9.5px] tabular-nums text-[#C8C0B0]">
                +{extraCount}
              </span>
            )}
          </div>
        )}
      </div>
    );
  }

  // Compact side presentation — top-left corner of arena, never obstructs the 4 board columns
  return (
    <div
      data-testid="activation-presenter"
      data-activation-tier="side"
      data-activation-card-id={active.cardId}
      data-activation-queue-count={pending.length}
      aria-live="polite"
      className="pointer-events-none absolute top-14 left-3 z-[42] flex flex-col items-start gap-1.5 max-w-[272px]"
    >
      <div
        key={active.id}
        style={{
          ...animStyle,
          borderColor: `${arch.light}99`,
          boxShadow: `0 10px 26px rgba(0,0,0,0.78), 0 0 14px ${arch.light}22`,
        }}
        className={`flex items-center gap-2.5 w-full px-2.5 py-2 bg-[#0D1016]/94 border rounded-[4px] ${
          reducedMotion ? '' : 'anim-activation-side'
        }`}
      >
        {/* Real mini 5:7.1 card */}
        <div className="w-[52px] aspect-[5/7.1] shrink-0">
          <GameCard
            card={card}
            size="board"
            customArtUrl={customArtMap[card.id]}
            finishId={finishId}
            reducedMotion={true}
          />
        </div>

        <div className="min-w-0 flex-1 space-y-0.5">
          <div className="flex items-center gap-1 text-[9px] font-semibold uppercase tracking-[0.12em]">
            <ArchetypeCrest archetype={active.archetype} size={10} />
            <span style={{ color: arch.light }} className="truncate">
              {active.tag}
            </span>
          </div>
          <p className="font-display text-xs font-bold text-[#F4EFE4] leading-tight truncate">
            {active.cardName}
          </p>
          <p className="text-[10px] text-[#ABA394] truncate">{active.actorLabel}</p>
          {active.detail && (
            <p className="text-[10px] text-[#D8D0C0] leading-tight line-clamp-2 pt-0.5 border-t border-white/8">
              {active.detail}
            </p>
          )}
        </div>
      </div>

      {/* Compact stacked chain queue below side card */}
      {visibleChain.length > 0 && (
        <div
          data-testid="activation-chain-queue"
          className="flex flex-col gap-1 w-full pl-1"
        >
          {visibleChain.map((item, idx) => {
            const iArch = ARCHETYPE_META[item.archetype];
            return (
              <div
                key={item.id}
                style={{ borderLeftColor: iArch.light }}
                className="flex items-center justify-between gap-2 px-2 py-0.5 bg-[#0D1016]/90 border border-white/12 border-l-2 text-[9.5px] text-[#DED6C7]"
              >
                <span className="truncate">
                  <strong className="tabular-nums text-[#9D9587] mr-1">#{idx + 2}</strong>
                  {item.cardName}
                </span>
                <span className="text-[8.5px] uppercase tracking-wider text-[#9A9284] shrink-0">
                  {item.tag.split(' · ')[0]}
                </span>
              </div>
            );
          })}
          {extraCount > 0 && (
            <span className="self-start px-1.5 py-0.5 bg-[#0D1016]/88 border border-white/12 text-[9px] tabular-nums text-[#A8A092]">
              +{extraCount} na cadeia
            </span>
          )}
        </div>
      )}
    </div>
  );
};
