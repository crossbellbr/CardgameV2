import React, { useCallback, useEffect, useRef, useState } from 'react';
import { RotateCw, Scissors } from 'lucide-react';
import { PACK_PACKAGING_CONFIG } from '../data/cardFinishes';
import { PackType } from '../engine/economy';
import { GENERATED_ASSETS } from '../data/assets';
import { soundFx } from '../utils/audio';
import { ArchetypeCrest, HollowStarEmblem } from './GameIcons';
import { PackArtCollage } from './PackArtCollage';

export type BoosterPouchMode = 'rack' | 'preview' | 'tear' | 'opened_stage';

interface PhysicalBoosterPouchProps {
  packType: PackType;
  slotIndex?: number;
  mode: BoosterPouchMode;
  selected?: boolean;
  reducedMotion?: boolean;
  /** Controlled torn state for recovery or post-tear display */
  initiallyTorn?: boolean;
  /** Show subtle tops of 4 un-dealt cards peeking inside the torn metallic interior */
  cardsInsideCount?: number;
  onClick?: () => void;
  onTearComplete?: () => void;
  className?: string;
}

/**
 * Irregular, asymmetric multi-point serrated tear geometry across a 200×320 logical pouch view.
 * NEVER a straight line — peaks vary naturally in height, slope, and micro-tooth width
 * simulating real laminated aluminum/polymer foil tearing from the left V-notch rightward.
 */
const TEAR_POINTS: ReadonlyArray<[number, number]> = [
  [0, 56],
  [9, 51.5],
  [18, 57.2],
  [27, 49.4],
  [37, 54.6],
  [46, 47.8],
  [57, 55.1],
  [66, 51.0],
  [76, 46.2],
  [85, 53.8],
  [96, 49.0],
  [105, 56.4],
  [116, 48.2],
  [126, 54.1],
  [137, 46.9],
  [147, 52.8],
  [158, 45.4],
  [169, 53.2],
  [179, 48.6],
  [190, 54.4],
  [200, 50.8],
];

function toPercentPolygon(points: ReadonlyArray<[number, number]>, closeTop: boolean): string {
  const coords = points.map(([x, y]) => `${(x / 2).toFixed(2)}% ${((y / 320) * 100).toFixed(2)}%`);
  if (closeTop) {
    return `polygon(0% 0%, 100% 0%, ${[...coords].reverse().join(', ')})`;
  }
  return `polygon(${coords.join(', ')}, 100% 100%, 0% 100%)`;
}

function sampleTearY(xLogical: number): number {
  if (xLogical <= TEAR_POINTS[0][0]) return TEAR_POINTS[0][1];
  for (let i = 1; i < TEAR_POINTS.length; i++) {
    const [x0, y0] = TEAR_POINTS[i - 1];
    const [x1, y1] = TEAR_POINTS[i];
    if (xLogical <= x1) {
      const t = (xLogical - x0) / Math.max(0.0001, x1 - x0);
      return y0 + (y1 - y0) * t;
    }
  }
  return TEAR_POINTS[TEAR_POINTS.length - 1][1];
}

function getTornPrefixPoints(progress: number): Array<[number, number]> {
  const splitX = Math.max(0, Math.min(200, progress * 200));
  const out: Array<[number, number]> = [];
  for (const [x, y] of TEAR_POINTS) {
    if (x < splitX) out.push([x, y]);
    else break;
  }
  out.push([splitX, sampleTearY(splitX)]);
  return out;
}

/**
 * Progressive lower pouch body clip:
 * - Left of splitX (0..progress): drops along the irregular serrated tear edge.
 * - Right of splitX (progress..1): stays intact at y = 0% (still SEALED!).
 */
function buildProgressiveLowerClip(progress: number): string {
  if (progress >= 0.995) return LOWER_BODY_CLIP;
  const pts = getTornPrefixPoints(progress);
  const splitPct = ((Math.min(200, Math.max(0, progress * 200)) / 200) * 100).toFixed(2);
  const coords = pts.map(([x, y]) => `${(x / 2).toFixed(2)}% ${((y / 320) * 100).toFixed(2)}%`);
  return `polygon(${coords.join(', ')}, ${splitPct}% 0%, 100% 0%, 100% 100%, 0% 100%)`;
}

/**
 * Progressive upper torn flap clip:
 * Only includes the ALREADY-TORN strip (0..splitX) so the untorn right side never lifts early.
 */
function buildProgressiveUpperFlapClip(progress: number): string {
  if (progress >= 0.995) return UPPER_FLAP_CLIP;
  const pts = getTornPrefixPoints(progress);
  const splitPct = ((Math.min(200, Math.max(0, progress * 200)) / 200) * 100).toFixed(2);
  const coords = [...pts]
    .reverse()
    .map(([x, y]) => `${(x / 2).toFixed(2)}% ${((y / 320) * 100).toFixed(2)}%`);
  return `polygon(0% 0%, ${splitPct}% 0%, ${coords.join(', ')})`;
}

const UPPER_FLAP_CLIP = toPercentPolygon(TEAR_POINTS, true);
const LOWER_BODY_CLIP = toPercentPolygon(TEAR_POINTS, false);
const TEAR_LINE_PATH = `M ${TEAR_POINTS.map(([x, y]) => `${x} ${y}`).join(' L ')}`;

/**
 * Organic flexible laminated foil booster pouch (§4).
 * - Multi-layer film construction: bowed pillow silhouette, ribbed top/bottom crimped heat-seals,
 *   physical V-shaped tear notches, UN-DISTORTED printed illustration & typography, and a SEPARATE
 *   SVG-filtered (#eo-foil-wrinkle / #eo-foil-micro) specular & macro-wrinkle film layer.
 * - Diagonal corner & notch pressure creases intensify dynamically during drag tension.
 * - Irregular asymmetric serrated tear with metallic foil edge thickness, dark aluminized interior
 *   cavity, peeking card tops, and a backward-curling top flap that stays attached on stage.
 */
export const PhysicalBoosterPouch: React.FC<PhysicalBoosterPouchProps> = ({
  packType,
  slotIndex = 0,
  mode,
  selected = false,
  reducedMotion = false,
  initiallyTorn = false,
  cardsInsideCount = 4,
  onClick,
  onTearComplete,
  className = '',
}) => {
  const cfg = PACK_PACKAGING_CONFIG[packType];
  const focalPos = cfg.boosterCrops[slotIndex % cfg.boosterCrops.length] ?? '50% 26%';

  const [flippedBack, setFlippedBack] = useState(false);
  const [tearProgress, setTearProgress] = useState(initiallyTorn || mode === 'opened_stage' ? 1 : 0);
  const [isDragging, setIsDragging] = useState(false);
  const [hoverTilt, setHoverTilt] = useState({ rx: 0, ry: 0, mx: 48, my: 36, active: false });

  const completedRef = useRef(initiallyTorn || mode === 'opened_stage');
  const animFrameRef = useRef<number | null>(null);
  const tearZoneRef = useRef<HTMLDivElement | null>(null);
  const tearProgressRef = useRef(initiallyTorn || mode === 'opened_stage' ? 1 : 0);
  const dragStartRef = useRef<{
    startX: number;
    baseProgress: number;
    width: number;
    pointerId: number;
  } | null>(null);

  const updateTearProgress = useCallback((value: number) => {
    const clamped = Math.max(0, Math.min(1, value));
    tearProgressRef.current = clamped;
    setTearProgress(clamped);
  }, []);

  useEffect(() => {
    if (initiallyTorn || mode === 'opened_stage') {
      updateTearProgress(1);
      completedRef.current = true;
    } else if (mode === 'tear') {
      updateTearProgress(0);
      completedRef.current = false;
      dragStartRef.current = null;
    }
  }, [initiallyTorn, mode, packType, slotIndex, updateTearProgress]);

  useEffect(() => {
    return () => {
      if (animFrameRef.current !== null) cancelAnimationFrame(animFrameRef.current);
    };
  }, []);

  const triggerAutoTear = useCallback(
    (startFrom = 0, snapOnly = false) => {
      if (completedRef.current) return;
      soundFx.play('seal_tear');

      if (reducedMotion || startFrom >= 0.98) {
        completedRef.current = true;
        updateTearProgress(1);
        onTearComplete?.();
        return;
      }

      if (animFrameRef.current !== null) cancelAnimationFrame(animFrameRef.current);
      const startTime = performance.now();
      const remaining = Math.max(0.01, 1 - startFrom);
      // Short crisp finish snap after manual drag; smooth full peel when using the accessible button
      const duration = snapOnly ? Math.max(95, Math.min(180, remaining * 520)) : Math.max(220, 360 * remaining);

      const step = (now: number) => {
        const elapsed = now - startTime;
        const t = Math.min(1, elapsed / duration);
        const eased = snapOnly
          ? 1 - Math.pow(1 - t, 2.2)
          : t < 0.24
          ? (t / 0.24) * 0.2
          : 0.2 + (1 - Math.pow(1 - (t - 0.24) / 0.76, 2.3)) * 0.8;
        const p = startFrom + remaining * eased;
        updateTearProgress(p);
        if (t < 1) {
          animFrameRef.current = requestAnimationFrame(step);
        } else {
          animFrameRef.current = null;
          completedRef.current = true;
          updateTearProgress(1);
          onTearComplete?.();
        }
      };
      animFrameRef.current = requestAnimationFrame(step);
    },
    [onTearComplete, reducedMotion, updateTearProgress]
  );

  const releaseSealCapture = useCallback((el: HTMLDivElement | null, pointerId?: number) => {
    if (!el || pointerId === undefined) return;
    try {
      if (el.hasPointerCapture(pointerId)) {
        el.releasePointerCapture(pointerId);
      }
    } catch {
      // Ignore if pointer capture already released by browser
    }
  }, []);

  const handleSealPointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (mode !== 'tear' || completedRef.current) return;
      e.stopPropagation();
      e.preventDefault();
      if (animFrameRef.current !== null) {
        cancelAnimationFrame(animFrameRef.current);
        animFrameRef.current = null;
      }
      const rect = tearZoneRef.current?.getBoundingClientRect();
      if (!rect || rect.width <= 0) return;
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Fallback smoothly on synthetic/test pointer events
      }
      // Record drag origin so progress strictly tracks cursor displacement from pointerdown (no jump!)
      dragStartRef.current = {
        startX: e.clientX,
        baseProgress: tearProgressRef.current,
        width: rect.width,
        pointerId: e.pointerId,
      };
      setIsDragging(true);
      soundFx.play('seal_tension');
    },
    [mode]
  );

  const handleSealPointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      const drag = dragStartRef.current;
      if (!drag || drag.pointerId !== e.pointerId || mode !== 'tear' || completedRef.current) return;
      // Full pouch tear spans ~84% of the seal width from the point where the user gripped
      const travelDistance = Math.max(110, drag.width * 0.84);
      const deltaX = e.clientX - drag.startX;
      const candidate = drag.baseProgress + deltaX / travelDistance;
      // Physical foil never un-rips past the already torn notch; moves forward smoothly with cursor
      const current = tearProgressRef.current;
      const next = Math.max(current, Math.min(1, candidate));
      if (next > current + 0.003) {
        updateTearProgress(next);
        soundFx.playSealDrag(next);
      }
      if (next >= 0.96) {
        dragStartRef.current = null;
        setIsDragging(false);
        releaseSealCapture(e.currentTarget, e.pointerId);
        triggerAutoTear(next, true);
      }
    },
    [mode, releaseSealCapture, triggerAutoTear, updateTearProgress]
  );

  const handleSealPointerUp = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      const drag = dragStartRef.current;
      if (!drag || drag.pointerId !== e.pointerId) return;
      dragStartRef.current = null;
      setIsDragging(false);
      releaseSealCapture(e.currentTarget, e.pointerId);
      if (completedRef.current) return;
      const p = tearProgressRef.current;
      if (e.type === 'pointercancel') {
        if (p < 0.12) updateTearProgress(0);
        return;
      }
      if (p >= 0.86) {
        // Short natural snap-through only when the user dragged nearly all the way across
        triggerAutoTear(p, true);
      } else if (p < 0.12) {
        // Elastic relaxation if barely tugged
        updateTearProgress(0);
      }
      // Mid-tear (0.12..0.86) stays physically parted where the user released so they can keep ripping
    },
    [releaseSealCapture, triggerAutoTear, updateTearProgress]
  );

  const handleBodyPointerMove = useCallback(
    (e: React.PointerEvent<HTMLElement>) => {
      if (reducedMotion || e.pointerType === 'touch' || isDragging) return;
      const rect = e.currentTarget.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const nx = (e.clientX - rect.left) / rect.width;
      const ny = (e.clientY - rect.top) / rect.height;
      setHoverTilt({
        rx: (0.5 - ny) * (mode === 'rack' ? 6 : 8),
        ry: (nx - 0.5) * (mode === 'rack' ? 8 : 11),
        mx: nx * 100,
        my: ny * 100,
        active: true,
      });
    },
    [isDragging, mode, reducedMotion]
  );

  const handleBodyPointerLeave = useCallback(() => {
    setHoverTilt({ rx: 0, ry: 0, mx: 48, my: 36, active: false });
  }, []);

  const isTorn = tearProgress >= 0.99;
  const isTearing = tearProgress > 0.01 && tearProgress < 0.99;
  const tension = isDragging ? Math.min(1, 0.35 + tearProgress * 0.9) : isTearing ? 0.65 : 0;

  // Dimensions tuned per mode
  const sizeClass =
    mode === 'rack'
      ? 'w-[126px] sm:w-[144px] h-[204px] sm:h-[232px]'
      : mode === 'preview'
      ? 'w-[228px] sm:w-[254px] h-[366px] sm:h-[406px]'
      : mode === 'opened_stage'
      ? 'w-[168px] sm:w-[196px] h-[242px] sm:h-[280px]'
      : 'w-[248px] sm:w-[278px] h-[398px] sm:h-[444px]';

  // Reusable printed pouch front content (STRICTLY UN-DISTORTED by SVG turbulence!)
  const renderPrintedFront = (isUpper: boolean) => (
    <div
      className="relative w-full h-full overflow-hidden"
      style={{
        backgroundColor: cfg.foilDark,
        borderRadius: '10px / 18px',
      }}
    >
      {/* 1. Crisp printed local card art collage (NO SVG displacement applied here!) */}
      <div className="absolute inset-x-0 top-[8.5%] bottom-[8.5%]">
        <PackArtCollage packType={packType} surface="booster" focalPosition={focalPos} />
      </div>

      {/* 2. Top & bottom metallic crimped heat-seals */}
      <div
        className="absolute inset-x-0 top-0 h-[9.2%] booster-crimp-ribs border-b"
        style={{
          backgroundColor: cfg.foilPrimary,
          borderColor: `${cfg.trimGold}66`,
          boxShadow: 'inset 0 -3px 6px rgba(0,0,0,0.65)',
        }}
      />
      <div
        className="absolute inset-x-0 bottom-0 h-[8.5%] booster-crimp-ribs border-t"
        style={{
          backgroundColor: cfg.foilPrimary,
          borderColor: `${cfg.trimGold}66`,
          boxShadow: 'inset 0 3px 6px rgba(0,0,0,0.65)',
        }}
      />

      {/* 3. Subtle side heat-seam margins */}
      <div
        className="absolute inset-y-0 left-0 w-[6px] pointer-events-none"
        style={{
          background: `linear-gradient(90deg, ${cfg.foilRim}66 0%, rgba(0,0,0,0.55) 100%)`,
        }}
      />
      <div
        className="absolute inset-y-0 right-0 w-[6px] pointer-events-none"
        style={{
          background: `linear-gradient(270deg, ${cfg.foilRim}66 0%, rgba(0,0,0,0.55) 100%)`,
        }}
      />

      {/* 4. Crisp printed brand typography (above art, below specular film glint) */}
      <div className="absolute inset-x-0 top-[11%] flex flex-col items-center text-center px-3 pointer-events-none z-10">
        <div className="flex items-center gap-1.5">
          {cfg.archetype ? (
            <ArchetypeCrest archetype={cfg.archetype} size={mode === 'rack' ? 12 : 17} />
          ) : (
            <HollowStarEmblem size={mode === 'rack' ? 12 : 17} />
          )}
          <span
            className={`font-display font-semibold uppercase tracking-[0.26em] text-[#F1E6D0] drop-shadow-[0_1px_4px_rgba(0,0,0,0.95)] ${
              mode === 'rack' ? 'text-[6.5px]' : 'text-[9px]'
            }`}
          >
            Estrela Oca
          </span>
        </div>
      </div>

      {!isUpper && (
        <div className="absolute inset-x-0 bottom-[10.5%] px-3 pt-6 pb-2 text-center bg-gradient-to-t from-[#07080B]/95 via-[#0B0D12]/80 to-transparent pointer-events-none z-10">
          <div
            className="mx-auto mb-1.5 h-[1px] w-14"
            style={{
              background: `linear-gradient(90deg, transparent, ${cfg.trimGold}, transparent)`,
            }}
          />
          <p
            className={`font-display font-semibold tracking-[0.06em] text-[#F6F0E3] leading-tight drop-shadow-[0_2px_6px_rgba(0,0,0,0.95)] ${
              mode === 'rack' ? 'text-[11px]' : mode === 'opened_stage' ? 'text-[13px]' : 'text-[18px]'
            }`}
          >
            {cfg.shortTitle}
          </p>
          {mode !== 'rack' && (
            <p className="mt-0.5 text-[9.5px] text-[#C8BEAA] truncate">{cfg.tagline}</p>
          )}
          <div className="mt-1.5 flex items-center justify-center gap-2">
            <span
              className={`uppercase tracking-[0.18em] font-semibold ${
                mode === 'rack' ? 'text-[6.5px]' : 'text-[8.5px]'
              }`}
              style={{ color: cfg.accent }}
            >
              4 Cartas
            </span>
            <span className="text-[#6F6658]">·</span>
            <span
              className={`uppercase tracking-[0.14em] text-[#ABA08E] ${
                mode === 'rack' ? 'text-[6px]' : 'text-[7.5px]'
              }`}
            >
              {cfg.editionCode.split('·')[0].trim()}
            </span>
          </div>
        </div>
      )}

      {/* 5. SEPARATE organic pillow shading layer (gives real flexible pouch fullness) */}
      <div className="absolute inset-0 booster-pillow-shading pointer-events-none z-20" />

      {/* 6. SEPARATE SVG-filtered macro-wrinkle & fine foil polymer crease film layer */}
      <div
        aria-hidden="true"
        data-foil-layer="wrinkle"
        className="absolute inset-0 pointer-events-none z-20 booster-wrinkle-filter"
        style={{
          backgroundColor: '#5c5244',
          opacity: 0.24 + tension * 0.18 + (hoverTilt.active ? 0.08 : 0),
        }}
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 pointer-events-none z-20 booster-micro-filter"
        style={{
          backgroundColor: '#887f70',
          opacity: 0.26 + tension * 0.16,
        }}
      />

      {/* 7. Diagonal corner & seal pressure folds (drawn explicitly like real stretched mylar) */}
      <svg
        viewBox="0 0 200 320"
        preserveAspectRatio="none"
        className="absolute inset-0 w-full h-full pointer-events-none z-20"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={`fold-l-${packType}-${slotIndex}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#fff3dc" stopOpacity={0.22 + tension * 0.26} />
            <stop offset="45%" stopColor="#000000" stopOpacity={0.18 + tension * 0.16} />
            <stop offset="100%" stopColor="#000000" stopOpacity="0" />
          </linearGradient>
          <linearGradient id={`fold-r-${packType}-${slotIndex}`} x1="1" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#fff3dc" stopOpacity={0.2 + tension * 0.22} />
            <stop offset="45%" stopColor="#000000" stopOpacity={0.16 + tension * 0.14} />
            <stop offset="100%" stopColor="#000000" stopOpacity="0" />
          </linearGradient>
        </defs>
        {/* Top corner crimping puckers */}
        <path
          d="M4 29 L48 76 L26 84 Z M14 29 L76 62 L58 68 Z"
          fill={`url(#fold-l-${packType}-${slotIndex})`}
        />
        <path
          d="M196 29 L152 78 L174 86 Z M184 29 L126 64 L144 70 Z"
          fill={`url(#fold-r-${packType}-${slotIndex})`}
        />
        {/* Bottom corner crimping puckers */}
        <path
          d="M6 292 L58 242 L34 236 Z M194 292 L142 240 L166 234 Z"
          fill="rgba(255,244,218,0.08)"
        />
        {/* Subtle longitudinal pillow light ridges (never perfectly straight) */}
        <path
          d="M28 36 Q18 160 30 286"
          fill="none"
          stroke="rgba(255,246,226,0.16)"
          strokeWidth="2.4"
        />
        <path
          d="M172 36 Q182 160 170 286"
          fill="none"
          stroke="rgba(255,246,226,0.14)"
          strokeWidth="2"
        />
        {/* Extra radial tension creases emanating from the active tear front */}
        {tearProgress > 0.02 && tearProgress < 0.99 && (
          <g opacity={0.45 + tension * 0.45}>
            <path
              d={`M ${tearProgress * 200} 52 L ${Math.min(198, tearProgress * 200 + 36)} 98`}
              stroke="rgba(255,248,230,0.48)"
              strokeWidth="1.6"
            />
            <path
              d={`M ${tearProgress * 200} 52 L ${Math.max(2, tearProgress * 200 - 28)} 104`}
              stroke="rgba(0,0,0,0.48)"
              strokeWidth="2"
            />
            <path
              d={`M ${tearProgress * 200} 52 L ${Math.min(198, tearProgress * 200 + 22)} 118`}
              stroke="rgba(255,248,230,0.28)"
              strokeWidth="1.1"
            />
          </g>
        )}
      </svg>

      {/* 8. Undulating metallic specular glint shifting with pointer & ambient wave */}
      <div
        aria-hidden="true"
        className="absolute inset-0 booster-specular-band pointer-events-none z-20"
        style={{ opacity: hoverTilt.active ? 0.58 : 0.28 }}
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 pointer-events-none z-20 transition-opacity duration-200"
        style={{
          opacity: hoverTilt.active ? 0.42 : 0,
          background: `radial-gradient(ellipse 68% 42% at ${hoverTilt.mx}% ${hoverTilt.my}%, rgba(255,248,228,0.42) 0%, ${cfg.glowRgba} 45%, transparent 75%)`,
          mixBlendMode: 'screen',
        }}
      />

      {/* 9. Physical V-shaped tear notches on left & right shoulders */}
      <svg
        viewBox="0 0 200 320"
        preserveAspectRatio="none"
        className="absolute inset-0 w-full h-full pointer-events-none z-30"
        aria-hidden="true"
      >
        <polygon points="0,50 8,55.5 0,61" fill="#07080B" stroke={cfg.trimGold} strokeWidth="0.6" />
        <polygon points="200,46 192,51 200,56" fill="#07080B" stroke={cfg.trimGold} strokeWidth="0.6" />
      </svg>

      {/* Outer crisp rim highlight */}
      <div
        aria-hidden="true"
        className="absolute inset-0 pointer-events-none z-30 border"
        style={{
          borderRadius: '10px / 18px',
          borderColor: selected ? cfg.trimGold : `${cfg.foilRim}99`,
          boxShadow: selected ? `inset 0 0 0 1px ${cfg.trimGold}88` : 'inset 0 0 0 1px rgba(255,244,218,0.12)',
        }}
      />
    </div>
  );

  // Authentic pouch BACK face (preview mode flip): vertical center fin-seal crimp + Estrela Oca + secondary art
  const renderPrintedBack = () => (
    <div
      className="relative w-full h-full overflow-hidden border"
      style={{
        borderRadius: '10px / 18px',
        backgroundColor: cfg.foilDark,
        borderColor: `${cfg.foilRim}99`,
      }}
    >
      <PackArtCollage packType={packType} surface="back" singleCardId={cfg.backCardId} />
      {/* Top & bottom crimped seals */}
      <div
        className="absolute inset-x-0 top-0 h-[9.2%] booster-crimp-ribs border-b"
        style={{ backgroundColor: cfg.foilPrimary, borderColor: `${cfg.trimGold}66` }}
      />
      <div
        className="absolute inset-x-0 bottom-0 h-[8.5%] booster-crimp-ribs border-t"
        style={{ backgroundColor: cfg.foilPrimary, borderColor: `${cfg.trimGold}66` }}
      />
      {/* Vertical center heat-welded fin-seal flap (hallmark of real booster packs!) */}
      <div
        aria-hidden="true"
        className="absolute inset-y-[8.5%] left-1/2 -translate-x-1/2 w-[18px] booster-crimp-ribs-h border-x z-10"
        style={{
          backgroundColor: `${cfg.foilPrimary}EE`,
          borderColor: `${cfg.trimGold}55`,
          boxShadow: '4px 0 10px rgba(0,0,0,0.68), -3px 0 8px rgba(0,0,0,0.52)',
        }}
      />
      <div className="absolute inset-0 booster-pillow-shading pointer-events-none z-10" />
      <div
        aria-hidden="true"
        className="absolute inset-0 booster-wrinkle-filter pointer-events-none z-10"
        style={{ backgroundColor: '#5c5244', opacity: 0.22 }}
      />
      <div className="absolute inset-0 z-20 flex flex-col items-center justify-between py-12 px-5 text-center">
        <div className="bg-[#0B0D12]/88 border border-[#6E5C45]/55 px-3 py-1.5 flex items-center gap-2">
          <HollowStarEmblem size={16} />
          <div className="text-left">
            <p className="font-display text-[9px] uppercase tracking-[0.26em] text-[#ECE2CE]">
              Estrela Oca
            </p>
            <p className="text-[7.5px] uppercase tracking-[0.18em] text-[#A99D89]">
              Duelo de Colunas
            </p>
          </div>
        </div>
        <div className="bg-[#0B0D12]/90 border border-[#6E5C45]/50 px-3 py-2 max-w-[180px]">
          <p className="font-display text-[11px] font-semibold text-[#F2E9D8]">{cfg.shortTitle}</p>
          <p className="mt-1 text-[8.5px] text-[#BFB4A0] leading-snug">
            Contém 4 cartas oficiais seladas. Chance independente de 5% de acabamento UR em cartas
            Raras, Épicas ou Lendárias elegíveis.
          </p>
          <p className="mt-1.5 text-[7.5px] uppercase tracking-[0.16em] text-[#9A8E7B]">
            {cfg.finishLabel}
          </p>
        </div>
        <div className="bg-[#0B0D12]/85 border border-white/10 px-2.5 py-1 text-[7.5px] tabular-nums uppercase tracking-[0.18em] text-[#ABA08E]">
          {cfg.editionCode} · 4 CARTAS
        </div>
      </div>
    </div>
  );

  // Backward-curling & twisting upper torn flap transform driven smoothly by tearProgress (0..1)
  // In 'opened_stage', settle the torn strip gracefully folded out to the right shoulder so it clears the card fan above.
  const isSettledOpen = mode === 'opened_stage';
  const flapRotateZ = isSettledOpen ? 108 : tearProgress * 36;
  const flapRotateX = isSettledOpen ? 52 : tearProgress * 64;
  const flapRotateY = isSettledOpen ? 26 : tearProgress * 18;
  const flapTranslateX = isSettledOpen ? 10 : tearProgress * 14;
  const flapTranslateY = isSettledOpen ? 2 : -tearProgress * 22;
  const flapOpenOpacity = isSettledOpen ? 0.94 : 1;

  // Lower body subtly leans / puffs open when torn
  const openMouthScale = Math.min(1, tearProgress * 1.15);

  const stageBody = (
    <div
      className={`booster-scene relative select-none ${sizeClass} ${className}`}
      data-booster-pouch={packType}
      data-booster-mode={mode}
      data-booster-torn={isTorn ? 'true' : 'false'}
      data-tear-progress={tearProgress.toFixed(2)}
      onPointerMove={handleBodyPointerMove}
      onPointerLeave={handleBodyPointerLeave}
    >
      {/* Grounded shadow under flexible pouch */}
      <div
        aria-hidden="true"
        className="absolute -bottom-3 left-[8%] right-[8%] h-6 rounded-full pointer-events-none"
        style={{
          background: 'radial-gradient(ellipse at center, rgba(0,0,0,0.8) 0%, transparent 72%)',
          filter: 'blur(6px)',
        }}
      />

      <div
        className="booster-flip-body w-full h-full"
        style={{
          transform:
            mode === 'preview' && flippedBack
              ? 'rotateY(180deg)'
              : reducedMotion
              ? undefined
              : `rotateX(${hoverTilt.rx.toFixed(1)}deg) rotateY(${hoverTilt.ry.toFixed(1)}deg) ${
                  isDragging ? `rotateZ(${(-tearProgress * 2.2).toFixed(2)}deg)` : ''
                }`,
        }}
      >
        {/* ══ FRONT FACE (with organic split into interior + lower body + curling upper flap) ══ */}
        <div className="booster-face absolute inset-0">
          {/* A. Dark Aluminized Metallic Interior Lining — revealed ONLY up to current splitPct (untorn side stays sealed!) */}
          {tearProgress > 0.01 && (
            <div
              data-booster-interior="true"
              className="absolute inset-x-[3px] top-[11%] h-[22%] overflow-hidden pointer-events-none"
              style={{
                borderRadius: '48% 48% 8% 8% / 26% 26% 10% 10%',
                clipPath:
                  tearProgress < 0.995
                    ? `inset(0 ${(100 - Math.min(100, tearProgress * 100)).toFixed(2)}% 0 0)`
                    : undefined,
                background:
                  'linear-gradient(180deg, #090B0E 0%, #2B2F36 28%, #16181D 58%, #07080B 100%)',
                boxShadow:
                  'inset 0 4px 12px rgba(236,228,210,0.22), inset 0 -10px 18px rgba(0,0,0,0.92)',
                opacity: Math.min(1, 0.45 + openMouthScale * 0.55),
                transform: `scaleY(${(0.42 + openMouthScale * 0.58).toFixed(3)})`,
                transformOrigin: '0% 85%',
              }}
            >
              {/* Metallic foil rear-wall sheen */}
              <div
                className="absolute inset-0 opacity-45"
                style={{
                  background:
                    'repeating-linear-gradient(96deg, rgba(220,226,234,0.18) 0px, rgba(20,22,26,0) 14px, rgba(244,232,206,0.16) 28px)',
                }}
              />
              {/* Subtle tops of cards nestled inside the dark pouch interior */}
              {cardsInsideCount > 0 && (
                <div className="absolute inset-x-[13%] bottom-0 top-[26%] flex items-end justify-center">
                  {Array.from({ length: Math.min(4, cardsInsideCount) }).map((_, idx) => (
                    <div
                      key={idx}
                      className="absolute inset-x-0 bottom-[-28%] h-[112%] rounded-t-[4px] border border-[#8E7652]/75 bg-[#15181F] overflow-hidden shadow-lg"
                      style={{
                        transform: `translateY(${(3 - idx) * 2.5 - tearProgress * 6}px) rotate(${
                          (idx - 1.5) * 1.4
                        }deg) scaleX(${0.96 - idx * 0.015})`,
                      }}
                    >
                      <img
                        src={GENERATED_ASSETS.cardBack}
                        alt=""
                        aria-hidden="true"
                        className="w-full h-full object-cover opacity-85"
                      />
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* B. Main Pouch Body (progressive clip: torn left drops along serrated teeth, untorn right stays SEALED at y=0) */}
          <div
            className="absolute inset-0"
            style={{
              clipPath: tearProgress > 0.005 ? buildProgressiveLowerClip(tearProgress) : undefined,
              filter:
                tearProgress > 0.05
                  ? 'drop-shadow(0 12px 22px rgba(0,0,0,0.72))'
                  : 'drop-shadow(0 10px 18px rgba(0,0,0,0.62))',
              transform:
                tearProgress > 0.02
                  ? `perspective(800px) rotateX(${(-tearProgress * 2.6).toFixed(1)}deg)`
                  : undefined,
            }}
          >
            {renderPrintedFront(false)}

            {/* Pale metallic aluminum thickness edge drawn strictly along the ALREADY-TORN portion */}
            {tearProgress > 0.01 && (
              <svg
                viewBox="0 0 200 320"
                preserveAspectRatio="none"
                className="absolute inset-0 w-full h-full pointer-events-none z-40"
                aria-hidden="true"
              >
                <path
                  d={TEAR_LINE_PATH}
                  pathLength={100}
                  fill="none"
                  stroke="rgba(246,240,226,0.9)"
                  strokeWidth="2.1"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  filter="url(#eo-tear-fiber)"
                  strokeDasharray="100"
                  strokeDashoffset={Math.max(0, 100 * (1 - tearProgress))}
                />
                <path
                  d={TEAR_LINE_PATH}
                  pathLength={100}
                  fill="none"
                  stroke="rgba(162,174,188,0.68)"
                  strokeWidth="0.9"
                  transform="translate(0, 1.4)"
                  strokeDasharray="100"
                  strokeDashoffset={Math.max(0, 100 * (1 - tearProgress))}
                />
              </svg>
            )}
          </div>

          {/* C. Upper Curling Torn Flap — spans ONLY the already-torn strip (0..splitPct) and hinges at the live tear tip */}
          {tearProgress > 0.01 && (
            <div
              data-booster-flap="true"
              className="absolute inset-0 pointer-events-none"
              style={{
                transformOrigin: isSettledOpen
                  ? '95% 16%'
                  : `${Math.min(97, Math.max(2, tearProgress * 100)).toFixed(2)}% 16%`,
                transform: isSettledOpen
                  ? `translate3d(${flapTranslateX.toFixed(1)}px, ${flapTranslateY.toFixed(
                      1
                    )}px, 14px) rotateZ(${flapRotateZ.toFixed(1)}deg) rotateX(${flapRotateX.toFixed(
                      1
                    )}deg) rotateY(${flapRotateY.toFixed(1)}deg)`
                  : `translate3d(${(tearProgress * 4).toFixed(1)}px, ${(-tearProgress * 10).toFixed(
                      1
                    )}px, ${(tearProgress * 12).toFixed(1)}px) rotateZ(${(
                      12 +
                      tearProgress * 28
                    ).toFixed(1)}deg) rotateX(${(18 + tearProgress * 44).toFixed(
                      1
                    )}deg) rotateY(${(tearProgress * 18).toFixed(1)}deg)`,
                opacity: flapOpenOpacity,
                zIndex: 35,
                filter: 'drop-shadow(0 8px 10px rgba(0,0,0,0.68))',
              }}
            >
              <div
                className="w-full h-full"
                style={{ clipPath: buildProgressiveUpperFlapClip(tearProgress) }}
              >
                {renderPrintedFront(true)}
                {/* Exposed pale aluminum/dark metallic tint as flap curls back under light */}
                <div
                  className="absolute inset-0"
                  style={{
                    background: `linear-gradient(180deg, rgba(220,226,234,${(
                      0.1 +
                      tearProgress * 0.24
                    ).toFixed(2)}) 0%, rgba(16,18,22,${(0.14 + tearProgress * 0.32).toFixed(
                      2
                    )}) 100%)`,
                  }}
                />
              </div>
              {/* Matching irregular metallic thickness lip drawn ONLY along the torn portion */}
              <svg
                viewBox="0 0 200 320"
                preserveAspectRatio="none"
                className="absolute inset-0 w-full h-full pointer-events-none"
                aria-hidden="true"
              >
                <path
                  d={TEAR_LINE_PATH}
                  pathLength={100}
                  fill="none"
                  stroke="rgba(238,232,216,0.9)"
                  strokeWidth="1.9"
                  filter="url(#eo-tear-fiber)"
                  strokeDasharray="100"
                  strokeDashoffset={Math.max(0, 100 * (1 - tearProgress))}
                />
              </svg>
            </div>
          )}

          {/* D. Faint un-torn perforated notch guideline + interactive Pointer drag zone in 'tear' mode */}
          {mode === 'tear' && !isTorn && (
            <div
              ref={tearZoneRef}
              data-testid="booster-tear-zone"
              onPointerDown={handleSealPointerDown}
              onPointerMove={handleSealPointerMove}
              onPointerUp={handleSealPointerUp}
              onPointerCancel={handleSealPointerUp}
              style={{ touchAction: 'none' }}
              className="absolute inset-x-[-10px] top-[9%] h-[17%] z-40 cursor-grab active:cursor-grabbing flex items-center"
              title="Arraste da esquerda para a direita para rasgar o selo"
            >
              {/* Faint serrated shimmer trace across notch */}
              <svg
                viewBox="0 0 200 40"
                preserveAspectRatio="none"
                className="w-full h-8 pointer-events-none opacity-75"
                aria-hidden="true"
              >
                <path
                  d="M 4 22 L 18 19 L 33 23 L 48 18 L 65 22 L 82 17 L 100 22 L 118 18 L 136 22 L 154 17 L 172 21 L 196 19"
                  fill="none"
                  stroke={cfg.trimGold}
                  strokeWidth="1.15"
                  strokeDasharray="4 4"
                  strokeOpacity={isDragging ? 0.95 : 0.65}
                />
              </svg>

              {/* Animated drag pull-tab hint (non-blocking) */}
              {!isDragging && tearProgress < 0.05 && (
                <div className="absolute left-3 top-1/2 -translate-y-1/2 flex items-center gap-1 pointer-events-none">
                  <span
                    className="booster-seal-hint inline-flex items-center gap-1 px-2 py-0.5 bg-[#090B0E]/90 border text-[9px] font-semibold uppercase tracking-[0.16em]"
                    style={{ borderColor: cfg.trimGold, color: cfg.accent }}
                  >
                    <Scissors size={10} />
                    Arraste →
                  </span>
                </div>
              )}
            </div>
          )}
        </div>

        {/* ══ BACK FACE (preview mode) ══ */}
        {mode === 'preview' && (
          <div className="booster-face booster-face-back absolute inset-0">
            {renderPrintedBack()}
          </div>
        )}
      </div>

      {/* Preview flip control (front / back fin-seal inspection) */}
      {mode === 'preview' && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            soundFx.play('booster_handle');
            setFlippedBack((v) => !v);
          }}
          className="mt-3 mx-auto flex items-center gap-1.5 px-3 py-1 bg-[#14171D]/90 border border-[#6E5C45]/55 text-[10.5px] font-medium text-[#D8CEBB] hover:border-[#F2B45B]/80 hover:text-[#F2C97D] transition-colors cursor-pointer"
        >
          <RotateCw size={11} />
          <span>{flippedBack ? 'Ver Frente do Booster' : 'Virar Verso do Booster'}</span>
        </button>
      )}

      {/* Accessible keyboard & click fallback button in 'tear' mode */}
      {mode === 'tear' && !isTorn && (
        <div className="mt-4 flex flex-col items-center gap-1.5">
          <button
            type="button"
            data-testid="tear-seal-button"
            onClick={() => triggerAutoTear(tearProgress)}
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#1B1711] border text-[12px] font-display font-semibold uppercase tracking-[0.14em] text-[#F5E6C8] hover:bg-[#272015] transition-colors cursor-pointer shadow-lg focus-visible:ring-2 focus-visible:ring-[#F2B45B]"
            style={{ borderColor: cfg.trimGold }}
          >
            <Scissors size={13} style={{ color: cfg.trimGold }} />
            <span>Rasgar Selo</span>
          </button>
          <span className="text-[10.5px] text-[#9E9482]">
            Arraste o entalhe superior ou pressione Rasgar Selo
          </span>
        </div>
      )}
    </div>
  );

  if (mode === 'rack' && onClick) {
    return (
      <button
        type="button"
        data-testid={`box-booster-slot-${slotIndex}`}
        onClick={onClick}
        onPointerEnter={() => soundFx.playBoosterCrinkle(0.32, (slotIndex - 2) * 0.16)}
        aria-label={`Escolher booster ${slotIndex + 1} de ${cfg.shortTitle}`}
        className="group relative bg-transparent border-0 p-0 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#F2B45B]"
      >
        {stageBody}
      </button>
    );
  }

  return stageBody;
};
