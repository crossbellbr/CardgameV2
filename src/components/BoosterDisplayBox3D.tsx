import React, { useCallback, useState } from 'react';
import { PACK_PACKAGING_CONFIG } from '../data/cardFinishes';
import { PackSpec } from '../engine/economy';
import { ArchetypeCrest, HollowStarEmblem } from './GameIcons';
import { PackArtCollage } from './PackArtCollage';

interface BoosterDisplayBox3DProps {
  spec: PackSpec;
  urAtLeastOnePercent: string;
  lockedUrRemaining: number;
  ownedInPoolLabel?: string;
  canAfford: boolean;
  isSelected?: boolean;
  reducedMotion?: boolean;
  onOpenBox: (spec: PackSpec) => void;
}

/**
 * Physical CSS 3D collector display box ("Expositor de Boosters") with 6 real spatial faces:
 * front, left side, right side, rear-hinged articulated lid, inner recessed cavity, and weighted base shadow.
 * Opening a box NEVER charges Points — it is strictly a physical display holding 5 selectable boosters.
 */
export const BoosterDisplayBox3D: React.FC<BoosterDisplayBox3DProps> = ({
  spec,
  urAtLeastOnePercent,
  lockedUrRemaining,
  ownedInPoolLabel,
  canAfford,
  isSelected = false,
  reducedMotion = false,
  onOpenBox,
}) => {
  const cfg = PACK_PACKAGING_CONFIG[spec.type];
  const [tilt, setTilt] = useState({ rx: -7, ry: 12, hovered: false });

  const handlePointerMove = useCallback(
    (e: React.PointerEvent<HTMLButtonElement>) => {
      if (reducedMotion || e.pointerType === 'touch') return;
      const rect = e.currentTarget.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const nx = (e.clientX - rect.left) / rect.width - 0.5;
      const ny = (e.clientY - rect.top) / rect.height - 0.5;
      setTilt({
        rx: -6 - ny * 8,
        ry: 10 + nx * 16,
        hovered: true,
      });
    },
    [reducedMotion]
  );

  const handlePointerLeave = useCallback(() => {
    setTilt({ rx: -7, ry: 12, hovered: false });
  }, []);

  // Dimensions in px for crisp 3D face alignment (tuned for unified 4x2 desktop gallery)
  const W = 182;
  const H = 208;
  const D = 48;
  const halfD = D / 2;

  const lidLiftDeg = reducedMotion ? (tilt.hovered ? 8 : 0) : tilt.hovered ? 26 : 0;

  return (
    <button
      type="button"
      data-testid={`pack-box-${spec.type}`}
      data-pack-type={spec.type}
      onClick={() => onOpenBox(spec)}
      onPointerMove={handlePointerMove}
      onPointerEnter={() => setTilt((prev) => ({ ...prev, hovered: true }))}
      onPointerLeave={handlePointerLeave}
      aria-label={`Abrir expositor ${spec.name} — ${spec.price} pontos por booster`}
      className="group relative flex flex-col items-center pt-3 pb-2.5 px-2 bg-transparent border-0 text-left cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#F2B45B]"
    >
      {/* Subtle directional warm rim aura on hover */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-4 top-4 h-[196px] rounded-full transition-opacity duration-300"
        style={{
          background: `radial-gradient(ellipse at center, ${cfg.glowRgba} 0%, transparent 70%)`,
          opacity: tilt.hovered || isSelected ? 0.85 : 0.25,
        }}
      />

      {/* 3D Perspective Stage */}
      <div
        className="display-box-scene relative flex items-center justify-center"
        style={{ width: W + 28, height: H + 22 }}
      >
        {/* Grounded contact shadow on darkened wood shelf */}
        <div
          aria-hidden="true"
          className="display-box-floor-shadow absolute bottom-0 left-1/2 -translate-x-1/2 pointer-events-none transition-transform duration-300"
          style={{
            width: W + 22,
            height: 24,
            transform: `translateX(-50%) scale(${tilt.hovered ? 1.06 : 1})`,
          }}
        />

        {/* 3D Box Volume */}
        <div
          className="display-box-cube"
          style={{
            width: W,
            height: H,
            transform: reducedMotion
              ? 'rotateX(-5deg) rotateY(10deg)'
              : `translateY(${tilt.hovered ? -6 : 0}px) rotateX(${tilt.rx.toFixed(1)}deg) rotateY(${tilt.ry.toFixed(1)}deg)`,
          }}
        >
          {/* BACK FACE */}
          <div
            className="display-box-face inset-0 border"
            style={{
              transform: `rotateY(180deg) translateZ(${halfD}px)`,
              backgroundColor: cfg.foilDark,
              borderColor: `${cfg.foilRim}66`,
            }}
          />

          {/* RECESSED TOP INTERIOR CAVITY (visible when lid lifts on hover) */}
          <div
            className="display-box-face left-0 top-0 overflow-hidden border"
            style={{
              width: W,
              height: D,
              transformOrigin: '50% 0%',
              transform: `translateZ(${-halfD}px) rotateX(90deg)`,
              background: `linear-gradient(180deg, #07080B 0%, ${cfg.innerLining} 100%)`,
              borderColor: `${cfg.trimGold}44`,
            }}
          >
            {/* Tops of 5 sealed boosters nestled inside the display cavity */}
            <div className="w-full h-full px-3 py-2 flex flex-col justify-between gap-1">
              {[0, 1, 2, 3, 4].map((slot) => (
                <div
                  key={slot}
                  className="h-[5px] w-full rounded-[1px] booster-crimp-ribs border-y"
                  style={{
                    backgroundColor: cfg.foilPrimary,
                    borderColor: `${cfg.trimGold}55`,
                  }}
                />
              ))}
            </div>
          </div>

          {/* LEFT SIDE FACE (printed secondary art crop + crest + vertical edition text) */}
          <div
            className="display-box-face top-0 left-0 overflow-hidden border"
            style={{
              width: D,
              height: H,
              transform: `rotateY(-90deg) translateZ(${halfD}px)`,
              borderColor: `${cfg.foilRim}88`,
              boxShadow: 'inset -6px 0 14px rgba(0,0,0,0.68)',
            }}
          >
            <PackArtCollage packType={spec.type} surface="side" singleCardId={cfg.leftSideCardId} />
            <div className="absolute inset-0 flex flex-col items-center justify-between py-3 px-1">
              {cfg.archetype ? (
                <ArchetypeCrest archetype={cfg.archetype} size={16} />
              ) : (
                <HollowStarEmblem size={16} />
              )}
              <span
                className="font-display text-[8.5px] font-semibold uppercase tracking-[0.22em] text-[#EDE5D4]/90 whitespace-nowrap"
                style={{ writingMode: 'vertical-rl', transform: 'rotate(180deg)' }}
              >
                {cfg.shortTitle}
              </span>
              <span className="text-[7px] font-semibold tracking-[0.16em] text-[#C9BDA7]/80">
                ×5
              </span>
            </div>
          </div>

          {/* RIGHT SIDE FACE (printed secondary art crop + edition code) */}
          <div
            className="display-box-face top-0 right-0 overflow-hidden border"
            style={{
              width: D,
              height: H,
              transform: `rotateY(90deg) translateZ(${halfD}px)`,
              borderColor: `${cfg.foilRim}88`,
              boxShadow: 'inset 6px 0 14px rgba(0,0,0,0.68)',
            }}
          >
            <PackArtCollage packType={spec.type} surface="side" singleCardId={cfg.rightSideCardId} />
            <div className="absolute inset-0 flex flex-col items-center justify-between py-3 px-1">
              <span className="w-4 h-[1px]" style={{ backgroundColor: cfg.trimGold }} />
              <span
                className="text-[7.5px] font-semibold uppercase tracking-[0.2em] text-[#D8CEBB]/85 whitespace-nowrap"
                style={{ writingMode: 'vertical-rl' }}
              >
                {cfg.editionCode}
              </span>
              <span className="w-4 h-[1px]" style={{ backgroundColor: cfg.trimGold }} />
            </div>
          </div>

          {/* BOTTOM FACE */}
          <div
            className="display-box-face left-0 bottom-0"
            style={{
              width: W,
              height: D,
              transform: `rotateX(-90deg) translateZ(${halfD}px)`,
              backgroundColor: '#090A0D',
            }}
          />

          {/* ARTICULATED REAR-HINGED TOP LID */}
          <div
            className="display-box-lid absolute left-0 top-0"
            style={{
              width: W,
              height: D,
              transform: `translateZ(${-halfD}px) rotateX(${90 + lidLiftDeg}deg)`,
            }}
          >
            {/* Outer Lid Top */}
            <div
              className="absolute inset-0 overflow-hidden border"
              style={{
                borderColor: `${cfg.trimGold}80`,
                backgroundColor: cfg.foilPrimary,
                boxShadow: 'inset 0 0 14px rgba(0,0,0,0.52)',
                backfaceVisibility: 'hidden',
              }}
            >
              <PackArtCollage packType={spec.type} surface="lid" singleCardId={cfg.lidCardId} />
              <div className="absolute inset-0 flex items-center justify-center gap-1.5 bg-gradient-to-b from-black/45 via-black/25 to-black/55">
                <span
                  className="font-display text-[8px] font-semibold uppercase tracking-[0.26em]"
                  style={{ color: cfg.accent }}
                >
                  Estrela Oca
                </span>
              </div>
            </div>
            {/* Inner Lid Underside Seal (visible when lifted) */}
            <div
              className="absolute inset-0 border flex items-center justify-center"
              style={{
                transform: 'rotateX(180deg)',
                backfaceVisibility: 'hidden',
                background: `linear-gradient(180deg, ${cfg.innerLining} 0%, #090A0E 100%)`,
                borderColor: `${cfg.trimGold}55`,
              }}
            >
              <span className="text-[7px] uppercase tracking-[0.22em] text-[#D8C5A0]/80">
                5 Boosters · 4 Cartas
              </span>
            </div>
            {/* Front Lid Lip Flanges */}
            <div
              className="absolute left-0 right-0 bottom-0 h-[14px] border-x border-b"
              style={{
                transformOrigin: '50% 100%',
                transform: 'rotateX(-90deg)',
                background: `linear-gradient(180deg, ${cfg.foilPrimary} 0%, ${cfg.foilDark} 100%)`,
                borderColor: `${cfg.trimGold}88`,
              }}
            />
          </div>

          {/* FRONT DISPLAY FACE */}
          <div
            className="display-box-face inset-0 overflow-hidden border-[1.5px] flex flex-col justify-between"
            style={{
              transform: `translateZ(${halfD}px)`,
              borderColor: isSelected || tilt.hovered ? cfg.trimGold : `${cfg.foilRim}B8`,
              boxShadow:
                isSelected || tilt.hovered
                  ? `inset 0 0 0 1px ${cfg.trimGold}66, 0 10px 26px rgba(0,0,0,0.75)`
                  : `inset 0 0 0 1px ${cfg.trimGold}30, 0 8px 20px rgba(0,0,0,0.65)`,
            }}
          >
            {/* Crisp Multi-Card Art Composition */}
            <PackArtCollage packType={spec.type} surface="box" />

            {/* Subtle metallic lid seam line across top */}
            <div
              aria-hidden="true"
              className="absolute inset-x-0 top-[15px] h-[1px] pointer-events-none"
              style={{
                background: `linear-gradient(90deg, transparent, ${cfg.trimGold}78, transparent)`,
              }}
            />

            {/* Corner brass filigree */}
            <svg
              viewBox="0 0 100 116"
              preserveAspectRatio="none"
              className="absolute inset-0 w-full h-full pointer-events-none z-10"
              aria-hidden="true"
            >
              <path
                d="M4 14 V4 H14 M86 4 H96 V14 M4 102 V112 H14 M86 112 H96 V102"
                fill="none"
                stroke={cfg.trimGold}
                strokeOpacity="0.78"
                strokeWidth="1.2"
                vectorEffect="non-scaling-stroke"
              />
            </svg>

            {/* Diagonal soft metallic sheen on hover */}
            <div
              aria-hidden="true"
              className="absolute inset-0 pointer-events-none transition-opacity duration-300"
              style={{
                opacity: tilt.hovered ? 0.34 : 0.08,
                background:
                  'linear-gradient(120deg, transparent 22%, rgba(255,246,222,0.42) 44%, transparent 62%)',
              }}
            />

            {/* Embossed Top Brand Plate */}
            <div className="relative z-20 flex flex-col items-center pt-3 px-2 text-center">
              <div className="flex items-center gap-1.5">
                {cfg.archetype ? (
                  <ArchetypeCrest archetype={cfg.archetype} size={15} />
                ) : (
                  <HollowStarEmblem size={15} />
                )}
                <span className="font-display text-[8px] font-semibold uppercase tracking-[0.26em] text-[#E9DEC8]/90 drop-shadow">
                  Estrela Oca
                </span>
              </div>
              <span
                className="mt-0.5 text-[7px] uppercase tracking-[0.18em] text-[#C4B8A2]/80"
              >
                {cfg.editionCode}
              </span>
            </div>

            {/* Bottom Embossed Title + Price Brass Plaque */}
            <div className="relative z-20 px-2.5 pb-2.5 pt-4 text-center bg-gradient-to-t from-[#08090C] via-[#0B0D12]/90 to-transparent">
              <h3
                className="font-display text-[15px] font-semibold leading-tight tracking-[0.04em] text-[#F5EFE2] drop-shadow-[0_2px_6px_rgba(0,0,0,0.95)]"
              >
                {cfg.shortTitle}
              </h3>
              <p className="mt-0.5 text-[9px] text-[#BFB5A2] truncate">{cfg.tagline}</p>

              <div
                className="mt-2 pt-1.5 border-t flex items-center justify-between text-[10px]"
                style={{ borderColor: `${cfg.trimGold}44` }}
              >
                <span className="uppercase tracking-[0.14em] text-[8.5px] text-[#B8AE9A] font-medium">
                  4 Cartas
                </span>
                <span
                  className={`font-display font-semibold tabular-nums text-[12px] ${
                    canAfford ? 'text-[#F2C97D]' : 'text-[#A08E76]'
                  }`}
                >
                  {spec.price} pts
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Shelf Brass Label beneath physical box */}
      <div className="mt-2 w-full max-w-[218px] border-t border-[#5A4932]/55 pt-2 px-1 flex flex-col gap-0.5">
        <div className="flex items-center justify-between gap-2 text-[10.5px]">
          <span className="text-[#CFC5B2] font-medium group-hover:text-[#F2C97D] transition-colors">
            Abrir Expositor
          </span>
          <span className="tabular-nums text-[10px] text-[#9E9482]">
            {ownedInPoolLabel ?? '5 boosters'}
          </span>
        </div>
        <div className="flex items-center justify-between gap-2 text-[9.5px] text-[#8E8575]">
          <span>UR dinâmica:</span>
          <span className="tabular-nums text-[#D4C3A3]">
            {lockedUrRemaining > 0 ? `${urAtLeastOnePercent} (${lockedUrRemaining})` : 'Completa'}
          </span>
        </div>
      </div>
    </button>
  );
};
