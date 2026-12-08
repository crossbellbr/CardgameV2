import React, { useState } from 'react';
import { DUELIST_PORTRAITS } from '../../data/assets';
import { CardBack } from '../GameCard';
import { HollowStarEmblem } from '../GameIcons';

interface DuelistVersusOverlayProps {
  visible: boolean;
  fadingOut: boolean;
  reducedMotion: boolean;
  playerName: string;
  playerDeckName: string;
  opponentName: string;
  opponentDeckName: string;
  opponentSubtitle?: string;
}

const FallbackDuelistBust: React.FC<{ side: 'player' | 'ai' }> = ({ side }) => {
  const accent = side === 'player' ? '#81A7A0' : '#B96A58';
  const rim = side === 'player' ? '#D6C9A7' : '#A85E32';
  return (
    <svg
      viewBox="0 0 96 112"
      fill="none"
      aria-hidden="true"
      className="h-[104px] md:h-[118px] xl:h-[130px] max-h-[13.5vh] w-auto drop-shadow-[0_10px_22px_rgba(0,0,0,0.85)]"
    >
      <path
        d="M48 10L70 28L66 56L84 78L78 108H18L12 78L30 56L26 28L48 10Z"
        fill="#17191E"
        stroke={rim}
        strokeWidth="1.5"
        strokeOpacity="0.65"
      />
      <path
        d="M48 22L58 34L54 54H42L38 34L48 22Z"
        fill="#24272F"
        stroke={accent}
        strokeWidth="1.2"
        strokeOpacity="0.8"
      />
      <circle cx="43.5" cy="40" r="2" fill={accent} />
      <circle cx="52.5" cy="40" r="2" fill={accent} />
    </svg>
  );
};

/**
 * §5.2 RPG-scale Duelist Versus presentation shown right after the 16 zones and labels appear.
 * Uses transparent RGBA portraits (104-130px tall, <=13.5vh), real names, real deck names, and mini CardBack.
 */
export const DuelistVersusOverlay: React.FC<DuelistVersusOverlayProps> = ({
  visible,
  fadingOut,
  reducedMotion,
  playerName,
  playerDeckName,
  opponentName,
  opponentDeckName,
  opponentSubtitle,
}) => {
  const [playerImgErr, setPlayerImgErr] = useState(false);
  const [aiImgErr, setAiImgErr] = useState(false);

  if (!visible) return null;

  return (
    <div
      data-testid="duelist-versus-overlay"
      aria-live="polite"
      className={`pointer-events-none fixed inset-0 z-[120] flex items-center justify-center px-4 transition-opacity ease-out ${
        reducedMotion ? 'duration-150' : 'duration-[420ms]'
      } ${fadingOut ? 'opacity-0' : 'opacity-100'}`}
    >
      {/* Subtle full-screen atmospheric vignette preserving board visibility */}
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(9,10,13,0.72)_0%,rgba(9,10,13,0.38)_58%,rgba(7,8,10,0.58)_100%)]"
      />

      {/* Horizontal carved dark-metal duelist ribbon */}
      <div
        className={`relative w-full max-w-5xl flex items-center justify-between gap-3 sm:gap-6 px-4 sm:px-8 py-4 sm:py-5 border-y border-[#A85E32]/45 bg-[linear-gradient(90deg,rgba(10,12,16,0.08)_0%,rgba(13,15,19,0.92)_16%,rgba(16,17,21,0.95)_50%,rgba(13,15,19,0.92)_84%,rgba(10,12,16,0.08)_100%)] shadow-[0_22px_60px_rgba(0,0,0,0.75)] ${
          reducedMotion ? '' : 'anim-versus-plate-in'
        }`}
      >
        {/* Top/bottom thin bronze hairline accents */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-10 top-1 h-px bg-gradient-to-r from-transparent via-[#D6C9A7]/30 to-transparent"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-10 bottom-1 h-px bg-gradient-to-r from-transparent via-[#D6C9A7]/25 to-transparent"
        />

        {/* Player side (left) */}
        <div
          className={`flex-1 min-w-0 flex items-center gap-3 sm:gap-4 ${
            reducedMotion ? '' : 'anim-versus-left-in'
          }`}
        >
          <div className="relative shrink-0 flex items-end justify-center">
            <span
              aria-hidden="true"
              className="absolute -inset-2 rounded-full bg-[radial-gradient(circle,rgba(129,167,160,0.22)_0%,transparent_70%)] blur-md"
            />
            {playerImgErr ? (
              <FallbackDuelistBust side="player" />
            ) : (
              <img
                src={DUELIST_PORTRAITS.player}
                alt={playerName}
                referrerPolicy="no-referrer"
                onError={() => setPlayerImgErr(true)}
                className="relative h-[104px] md:h-[118px] xl:h-[130px] max-h-[13.5vh] w-auto object-contain select-none drop-shadow-[0_10px_22px_rgba(0,0,0,0.88)]"
              />
            )}
          </div>

          <div className="hidden sm:block shrink-0 w-9 h-[52px] rounded-[4px] overflow-hidden border border-[#D6C9A7]/35 shadow-[0_6px_14px_rgba(0,0,0,0.7)] -rotate-3">
            <CardBack className="w-full h-full" />
          </div>

          <div className="min-w-0 text-left">
            <p className="text-[10px] uppercase tracking-[0.22em] text-[#81A7A0]/90 font-semibold">
              Duelista
            </p>
            <h2 className="font-display text-base sm:text-lg md:text-[21px] text-[#ECE6D8] tracking-wide truncate title-text-shadow">
              {playerName}
            </h2>
            <p className="text-xs sm:text-[13px] text-[#C8BFA8]/85 truncate mt-0.5">
              {playerDeckName}
            </p>
          </div>
        </div>

        {/* Center VS crest */}
        <div className="shrink-0 flex flex-col items-center justify-center px-2 sm:px-3">
          <div className="relative flex items-center justify-center w-14 h-14 sm:w-16 sm:h-16">
            <span
              aria-hidden="true"
              className="absolute inset-0 rotate-45 border border-[#D6C9A7]/40 bg-[#0B0C0F]/90 shadow-[inset_0_0_16px_rgba(168,94,50,0.35)]"
            />
            <span
              aria-hidden="true"
              className="absolute inset-0 flex items-center justify-center opacity-20"
            >
              <HollowStarEmblem size={44} />
            </span>
            <span className="relative font-display text-lg sm:text-xl font-bold tracking-[0.18em] text-[#E6CFA1] pl-[0.14em] title-text-shadow">
              VS
            </span>
          </div>
        </div>

        {/* Opponent side (right) */}
        <div
          className={`flex-1 min-w-0 flex items-center justify-end gap-3 sm:gap-4 ${
            reducedMotion ? '' : 'anim-versus-right-in'
          }`}
        >
          <div className="min-w-0 text-right">
            <p className="text-[10px] uppercase tracking-[0.22em] text-[#C98A7A]/90 font-semibold truncate">
              {opponentSubtitle || 'Oponente'}
            </p>
            <h2 className="font-display text-base sm:text-lg md:text-[21px] text-[#ECE6D8] tracking-wide truncate title-text-shadow">
              {opponentName}
            </h2>
            <p className="text-xs sm:text-[13px] text-[#C8BFA8]/85 truncate mt-0.5">
              {opponentDeckName}
            </p>
          </div>

          <div className="hidden sm:block shrink-0 w-9 h-[52px] rounded-[4px] overflow-hidden border border-[#C98A7A]/35 shadow-[0_6px_14px_rgba(0,0,0,0.7)] rotate-3">
            <CardBack className="w-full h-full" />
          </div>

          <div className="relative shrink-0 flex items-end justify-center">
            <span
              aria-hidden="true"
              className="absolute -inset-2 rounded-full bg-[radial-gradient(circle,rgba(176,88,68,0.22)_0%,transparent_70%)] blur-md"
            />
            {aiImgErr ? (
              <FallbackDuelistBust side="ai" />
            ) : (
              <img
                src={DUELIST_PORTRAITS.ai}
                alt={opponentName}
                referrerPolicy="no-referrer"
                onError={() => setAiImgErr(true)}
                className="relative h-[104px] md:h-[118px] xl:h-[130px] max-h-[13.5vh] w-auto object-contain select-none drop-shadow-[0_10px_22px_rgba(0,0,0,0.88)]"
              />
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
