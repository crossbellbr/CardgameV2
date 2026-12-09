import React, { useState } from 'react';
import { Flame, Sparkles } from 'lucide-react';
import { DUELIST_PORTRAITS } from '../../data/assets';
import type { DuelistDialogueLine } from '../../engine/dialogue';
import type { PlayerId } from '../../engine/types';
import { getPvChangeTier } from './arenaMotion';

export interface PvFloatingDelta {
  id: string;
  delta: number;
}

interface DuelistHudBadgeProps {
  side: PlayerId;
  name: string;
  deckName: string;
  subtitle?: string;
  pv: number;
  maxPv?: number;
  normalSummonsUsed: number;
  maxNormalSummons: number;
  bonusActionUsed: boolean;
  isActiveSide: boolean;
  introReady: boolean;
  pvDeltas: PvFloatingDelta[];
  portraitReaction: 'damage' | 'heal' | null;
  dialogueLine: DuelistDialogueLine | null;
  pvAnchorRef?: (el: HTMLElement | null) => void;
  reducedMotion?: boolean;
}

const PortraitSvgFallback: React.FC<{ side: PlayerId }> = ({ side }) => {
  const accent = side === 'player' ? '#81A7A0' : '#C98A7A';
  return (
    <svg
      viewBox="0 0 64 76"
      fill="none"
      aria-hidden="true"
      className="h-[56px] lg:h-[64px] xl:h-[70px] w-auto drop-shadow-[0_6px_12px_rgba(0,0,0,0.78)]"
    >
      <path
        d="M32 6L48 20L45 38L57 54L53 72H11L7 54L19 38L16 20L32 6Z"
        fill="#16181D"
        stroke={accent}
        strokeWidth="1.2"
        strokeOpacity="0.6"
      />
      <circle cx="28" cy="28" r="1.8" fill={accent} />
      <circle cx="36" cy="28" r="1.8" fill={accent} />
    </svg>
  );
};

/**
 * §10 + §11 + §13 Integrated RPG duelist identity, prominent smooth PV display,
 * Normal Summons & Bonus Action markers, and engraved dark-metal dialogue plate.
 * Zero bar shake, zero white flash, transparent unboxed portrait.
 */
export const DuelistHudBadge: React.FC<DuelistHudBadgeProps> = ({
  side,
  name,
  deckName,
  subtitle,
  pv,
  maxPv = 40,
  normalSummonsUsed,
  maxNormalSummons,
  bonusActionUsed,
  isActiveSide,
  introReady,
  pvDeltas,
  portraitReaction,
  dialogueLine,
  pvAnchorRef,
  reducedMotion = false,
}) => {
  const [imgErr, setImgErr] = useState(false);
  const clampedMax = Math.max(1, maxPv);
  const fillPct = Math.max(0, Math.min(100, (pv / clampedMax) * 100));
  const isCritical = pv <= Math.round(clampedMax * 0.25);
  const isLow = pv <= Math.round(clampedMax * 0.5) && !isCritical;
  const summonsLeft = Math.max(0, maxNormalSummons - normalSummonsUsed);

  const activeAccentBorder =
    introReady && isActiveSide
      ? side === 'player'
        ? 'border-[#C8A772]/55 shadow-[0_0_22px_rgba(200,167,114,0.14)]'
        : 'border-[#B66A56]/55 shadow-[0_0_22px_rgba(176,92,68,0.14)]'
      : 'border-[#3B352D]/65';

  const barGradient = isCritical
    ? 'bg-gradient-to-r from-[#5F1F1B] via-[#8E2F27] to-[#B6483B]'
    : isLow
      ? 'bg-gradient-to-r from-[#5D331E] via-[#8E512D] to-[#B66E3E]'
      : side === 'player'
        ? 'bg-gradient-to-r from-[#2D4B46] via-[#537B74] to-[#81A7A0]'
        : 'bg-gradient-to-r from-[#4E2420] via-[#7E3A31] to-[#AE5849]';

  const reactionCls =
    reducedMotion || !portraitReaction
      ? ''
      : portraitReaction === 'damage'
        ? 'anim-portrait-damage'
        : 'anim-portrait-heal';

  const isPlayer = side === 'player';

  return (
    <div
      data-testid={isPlayer ? 'player-hud-badge' : 'ai-hud-badge'}
      className="relative flex items-center gap-2.5 shrink-0 w-[216px] lg:w-[244px] xl:w-[266px] select-none"
    >
      {/* Engraved non-overlapping dialogue plate (§11): AI opens below badge, Player opens above badge */}
      {introReady && dialogueLine && (
        <div
          key={dialogueLine.id}
          data-testid={isPlayer ? 'player-dialogue-plate' : 'ai-dialogue-plate'}
          role="status"
          aria-live="polite"
          className={`pointer-events-none absolute left-0 z-[48] w-[260px] lg:w-[295px] px-3 py-1.5 rounded-[5px] border bg-[#0E1014]/94 shadow-[0_10px_28px_rgba(0,0,0,0.78)] backdrop-blur-xs anim-dialogue-plate ${
            isPlayer
              ? 'bottom-full mb-2 border-[#A88856]/45'
              : 'top-full mt-2 border-[#9E5947]/45'
          }`}
        >
          <span
            aria-hidden="true"
            className={`absolute left-5 w-2 h-2 rotate-45 bg-[#0E1014] border ${
              isPlayer
                ? '-bottom-[5px] border-r-[#A88856]/45 border-b-[#A88856]/45 border-t-0 border-l-0'
                : '-top-[5px] border-l-[#9E5947]/45 border-t-[#9E5947]/45 border-r-0 border-b-0'
            }`}
          />
          <p className="text-[11px] leading-[1.32] text-[#E6DFD0] italic line-clamp-2">
            “{dialogueLine.text}”
          </p>
        </div>
      )}

      {/* Unboxed transparent RPG duelist bust (56-70px tall) */}
      <div className="relative shrink-0 flex items-end justify-center w-[52px] lg:w-[60px] h-[64px] lg:h-[72px]">
        <span
          aria-hidden="true"
          className={`absolute inset-x-0 bottom-0 h-6 rounded-full blur-md transition-opacity duration-500 ${
            introReady && isActiveSide ? 'opacity-90' : 'opacity-35'
          } ${
            isPlayer
              ? 'bg-[radial-gradient(ellipse,rgba(200,167,114,0.34)_0%,transparent_72%)]'
              : 'bg-[radial-gradient(ellipse,rgba(182,106,86,0.34)_0%,transparent_72%)]'
          }`}
        />
        {imgErr ? (
          <PortraitSvgFallback side={side} />
        ) : (
          <img
            src={isPlayer ? DUELIST_PORTRAITS.player : DUELIST_PORTRAITS.ai}
            alt={name}
            referrerPolicy="no-referrer"
            onError={() => setImgErr(true)}
            className={`relative h-[58px] lg:h-[66px] xl:h-[72px] w-auto object-contain drop-shadow-[0_6px_14px_rgba(0,0,0,0.82)] ${reactionCls}`}
          />
        )}
      </div>

      {/* Engraved metallic vitality & resource plate */}
      <div
        ref={(el) => pvAnchorRef?.(el)}
        className={`relative flex-1 min-w-0 px-2.5 py-2 rounded-[6px] border bg-[linear-gradient(180deg,rgba(20,22,27,0.92)_0%,rgba(12,13,17,0.95)_100%)] transition-colors duration-300 ${activeAccentBorder}`}
      >
        {/* Subtle top active hairline */}
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute inset-x-2 top-0 h-[1.5px] transition-opacity duration-500 ${
            introReady && isActiveSide ? 'opacity-100' : 'opacity-0'
          } ${
            isPlayer
              ? 'bg-gradient-to-r from-transparent via-[#D6B47B]/85 to-transparent'
              : 'bg-gradient-to-r from-transparent via-[#C97B66]/85 to-transparent'
          }`}
        />

        {/* Name + Prominent PV figure */}
        <div className="flex items-baseline justify-between gap-1.5">
          <div className="min-w-0">
            <div className="text-[12px] lg:text-[13px] font-display font-semibold tracking-wide text-[#ECE6D8] truncate leading-tight">
              {name}
            </div>
            <div
              className="text-[9.5px] text-[#9E9585] truncate leading-tight mt-0.5"
              title={subtitle ? `${subtitle} — ${deckName}` : deckName}
            >
              {deckName}
            </div>
          </div>

          <div className="relative shrink-0 flex items-baseline gap-0.5 pl-1">
            <span
              data-testid={isPlayer ? 'player-pv' : 'ai-pv'}
              className={`font-display text-[22px] lg:text-[26px] font-bold leading-none tabular-nums tracking-tight ${
                isCritical
                  ? 'text-[#DF7666]'
                  : isLow
                    ? 'text-[#E3A972]'
                    : 'text-[#F2ECE0]'
              }`}
            >
              {pv}
            </span>
            <span className="text-[9px] uppercase tracking-[0.12em] text-[#8F8778] font-semibold">
              PV
            </span>

            {/* Floating PV delta numbers scaled by magnitude (NO bar shake, NO white flash) */}
            {pvDeltas.map((entry) => {
              const tier = getPvChangeTier(entry.delta);
              const label = entry.delta > 0 ? `+${entry.delta}` : `${entry.delta}`;
              const tierClass =
                tier === 'heal'
                  ? 'text-[14px] text-[#8ED0C2] anim-pv-float-medium drop-shadow-[0_2px_8px_rgba(64,132,118,0.65)]'
                  : tier === 'heavy'
                    ? 'text-[21px] font-extrabold text-[#F07D6B] anim-pv-float-heavy drop-shadow-[0_3px_12px_rgba(168,48,36,0.8)]'
                    : tier === 'medium'
                      ? 'text-[16px] font-bold text-[#E68D77] anim-pv-float-medium drop-shadow-[0_2px_9px_rgba(154,54,40,0.72)]'
                      : 'text-[13px] font-semibold text-[#D9A08E] anim-pv-float-light drop-shadow-[0_2px_6px_rgba(0,0,0,0.85)]';
              return (
                <span
                  key={entry.id}
                  data-testid={`${side}-pv-delta-${tier}`}
                  className={`pointer-events-none absolute -top-2 right-0 z-50 font-display tabular-nums whitespace-nowrap ${tierClass}`}
                >
                  {label}
                </span>
              );
            })}
          </div>
        </div>

        {/* Smooth horizontal PV bar (840ms ease, carved bronze track) */}
        <div className="mt-1.5 h-[7px] w-full rounded-[2px] bg-[#090A0D] border border-[#3E372E]/70 overflow-hidden shadow-[inset_0_1px_3px_rgba(0,0,0,0.9)]">
          <div
            className={`h-full pv-bar-smooth ${barGradient}`}
            style={{ width: `${fillPct}%` }}
          />
        </div>

        {/* §13 Normal Summons & Bonus Action integrated tactical markers */}
        <div className="mt-1.5 flex items-center justify-between gap-2 text-[10px]">
          <div
            data-testid={`${side}-summon-resource`}
            className="flex items-center gap-1 text-[#C4BAA6]"
            title={`Invocações Normais disponíveis neste turno: ${summonsLeft} de ${maxNormalSummons}`}
          >
            <Flame
              className={`w-3 h-3 shrink-0 ${
                summonsLeft > 0 ? 'text-[#D6A662]' : 'text-[#55514B]'
              }`}
            />
            <span className="flex items-center gap-0.5" aria-hidden="true">
              {Array.from({ length: Math.max(1, maxNormalSummons) }).map((_, i) => {
                const available = i < summonsLeft;
                return (
                  <span
                    key={i}
                    className={`inline-block w-2 h-2 rotate-45 border transition-colors duration-200 ${
                      available
                        ? 'bg-[#D6A662] border-[#F0D9B0]/80 shadow-[0_0_5px_rgba(214,166,98,0.55)]'
                        : 'bg-[#15161A] border-[#44403A]'
                    }`}
                  />
                );
              })}
            </span>
            <span className="tabular-nums text-[9.5px] text-[#9E9585] ml-0.5">
              {normalSummonsUsed}/{maxNormalSummons}
            </span>
          </div>

          <div
            data-testid={`${side}-bonus-resource`}
            className={`flex items-center gap-1 transition-opacity duration-200 ${
              !bonusActionUsed ? 'text-[#B5CFC8]' : 'text-[#5E5A53]'
            }`}
            title={
              !bonusActionUsed
                ? 'Ação Bônus disponível (Mover ou Sacrificar)'
                : 'Ação Bônus já usada neste turno'
            }
          >
            <Sparkles
              className={`w-3 h-3 shrink-0 ${
                !bonusActionUsed
                  ? 'text-[#81A7A0] drop-shadow-[0_0_4px_rgba(129,167,160,0.65)]'
                  : 'text-[#4B4843]'
              }`}
            />
            <span className="text-[9.5px] tracking-wide uppercase font-semibold">
              {!bonusActionUsed ? 'Bônus' : 'Usada'}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
