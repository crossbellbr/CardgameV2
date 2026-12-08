import React, { useCallback, useRef, useState } from 'react';
import { Maximize2 } from 'lucide-react';
import {
  ARCHETYPE_META,
  CardDefinition,
  getCardFullTypeLine,
  getCardTypeLabel,
  getMonsterClass,
  Rarity,
  RARITY_META,
} from '../data/cards';
import { GENERATED_ASSETS } from '../data/assets';
import { ActiveCardFinish } from '../data/cardFinishes';
import { CardArtwork } from './CardArtwork';
import { KeywordText } from './KeywordText';
import {
  getCardTitleClass,
  getCardTitleScale,
  UNIFORM_RARITY_CORNER_PATH,
} from '../utils/cardTitleScale';
import {
  AnchorShieldIcon,
  ArchetypeCrest,
  AtkBladeIcon,
  CardTypeIcon,
  HeroCrownIcon,
  PrepHourglassIcon,
  RaritySealIcon,
  ResponseReturnArrowIcon,
} from './GameIcons';

/** Canonical physical ratio enforced across every card instance in the application. */
export const CARD_ASPECT_CLASS = 'aspect-[5/7.1]';

export type CardSize = 'board' | 'hand' | 'grid' | 'inspect';

interface GameCardProps {
  card: CardDefinition;
  size?: CardSize;
  customArtUrl?: string;
  currentAtk?: number | null;
  combatAtkDelta?: number;
  isReady?: boolean;
  isPreparing?: boolean;
  isProtectedMove?: boolean;
  isSuspendedMod?: boolean;
  hasAttacked?: boolean;
  counters?: number;
  maxCounters?: number;
  selected?: boolean;
  playable?: boolean;
  dimmed?: boolean;
  /** Marks cards not yet owned in player's collection with a non-hue-only lock badge and dimmed frame. */
  locked?: boolean;
  /** Genuinely disables interaction (used for unowned/maxed cards in deck builder). */
  disabled?: boolean;
  /** Optional subtle dark-plate tag over bottom-left of art (e.g. 'Esgotada', 'Máx. 2/2'). */
  statusTag?: string;
  ownedCount?: number;
  deckCount?: number;
  /** Optional cosmetic UR finish (strictly visual; never alters rules, cardId, or AI cards). */
  finishId?: ActiveCardFinish | null;
  /** Allows previewing a locked card's UR finish vividly inside the inspection modal. */
  allowLockedFinishPreview?: boolean;
  reducedMotion?: boolean;
  animClass?: string;
  onClick?: () => void;
  onDoubleClick?: () => void;
  onInspect?: () => void;
  /** Optional click handler bound strictly to the artwork window (used when card is not itself a button, e.g. inspection modal). */
  onArtClick?: () => void;
  /** Optional ref attached to the artwork expand button so focus can be restored on lightbox close. */
  artButtonRef?: React.Ref<HTMLButtonElement>;
  /** Optional ref attached to the scrollable text container on `inspect` cards (enables hover wheel scrolling). */
  textScrollRef?: React.Ref<HTMLDivElement>;
  /** Hides flavor text inside `inspect` cards when quick rule reading is prioritized (defaults to false). */
  hideFlavorText?: boolean;
  onPointerDown?: (e: React.PointerEvent<HTMLElement>) => void;
  onPointerEnter?: () => void;
  onPointerLeave?: () => void;
  onFocus?: () => void;
  onBlur?: () => void;
  ariaLabel?: string;
  className?: string;
}

/**
 * Reusable Rarity Frame styling — completely separated from card art (Doc Complementar §7).
 */
function getRarityFrameStyle(rarity: Rarity, isHero: boolean): React.CSSProperties {
  if (isHero || rarity === 'legendary') {
    return {
      borderColor: '#C58732',
      boxShadow:
        'inset 0 0 0 1px rgba(242,180,91,0.58), 0 6px 18px rgba(0,0,0,0.68), 0 0 14px rgba(242,180,91,0.16)',
    };
  }
  switch (rarity) {
    case 'epic':
      return {
        borderColor: '#965143',
        boxShadow: 'inset 0 0 0 1px rgba(201,138,122,0.44), 0 5px 14px rgba(0,0,0,0.62)',
      };
    case 'rare':
      return {
        borderColor: '#4D7F90',
        boxShadow: 'inset 0 0 0 1px rgba(127,178,194,0.4), 0 4px 12px rgba(0,0,0,0.56)',
      };
    case 'uncommon':
      return {
        borderColor: '#8B6540',
        boxShadow: 'inset 0 0 0 1px rgba(199,155,110,0.3), 0 3px 10px rgba(0,0,0,0.52)',
      };
    default:
      return {
        borderColor: '#4A5058',
        boxShadow: 'inset 0 0 0 1px rgba(174,182,183,0.14), 0 2px 8px rgba(0,0,0,0.45)',
      };
  }
}

function getSheenClass(card: CardDefinition): string {
  if (card.id === 1) return 'card-sheen-hero-1';
  if (card.id === 14) return 'card-sheen-hero-14';
  if (card.id === 25) return 'card-sheen-hero-25';
  if (card.id === 71) return 'card-sheen-hero-71';
  if (card.id === 78) return 'card-sheen-hero-78';
  if (card.id === 100) return 'card-sheen-hero-100';
  return `card-sheen-${card.rarity}`;
}

const LockPadIcon: React.FC<{ size?: number }> = ({ size = 10 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 16 16"
    fill="none"
    aria-hidden="true"
    className="shrink-0"
  >
    <path
      d="M5 7V5a3 3 0 0 1 6 0v2"
      stroke="#C9B99B"
      strokeWidth="1.6"
      strokeLinecap="square"
    />
    <rect x="3" y="7" width="10" height="7" rx="1" fill="#1A1D24" stroke="#C9B99B" strokeWidth="1.4" />
    <circle cx="8" cy="10.5" r="1" fill="#C9B99B" />
  </svg>
);

export const GameCard: React.FC<GameCardProps> = ({
  card,
  size = 'grid',
  customArtUrl,
  currentAtk,
  combatAtkDelta = 0,
  isReady = false,
  isPreparing = false,
  isProtectedMove = false,
  isSuspendedMod = false,
  hasAttacked = false,
  counters,
  maxCounters,
  selected = false,
  playable = false,
  dimmed = false,
  locked = false,
  disabled = false,
  statusTag,
  ownedCount,
  deckCount,
  finishId = 'normal',
  allowLockedFinishPreview = false,
  reducedMotion = false,
  animClass = '',
  onClick,
  onDoubleClick,
  onArtClick,
  artButtonRef,
  textScrollRef,
  hideFlavorText = false,
  onPointerDown,
  onPointerEnter,
  onPointerLeave,
  onFocus,
  onBlur,
  ariaLabel,
  className = '',
}) => {
  const frameRef = useRef<HTMLDivElement | null>(null);
  const meta = ARCHETYPE_META[card.archetype];
  const rMeta = RARITY_META[card.rarity];
  const monsterClass = getMonsterClass(card);
  const displayAtk = currentAtk !== undefined ? currentAtk : card.baseAtk;
  const atkBoosted =
    displayAtk !== null && card.baseAtk !== null && displayAtk + combatAtkDelta > card.baseAtk;
  const atkReduced =
    displayAtk !== null && card.baseAtk !== null && displayAtk + combatAtkDelta < card.baseAtk;

  const isInteractive = Boolean(onClick || onDoubleClick || onPointerDown || disabled);
  const isLocked = locked || ownedCount === 0;
  const effectiveFinish: ActiveCardFinish =
    finishId && finishId !== 'normal' && (!isLocked || allowLockedFinishPreview)
      ? finishId
      : 'normal';
  const hasUrFinish = effectiveFinish !== 'normal';
  const showLockedDesat = isLocked && !(allowLockedFinishPreview && hasUrFinish);
  const frameStyle = getRarityFrameStyle(card.rarity, card.isHero);
  const enableSheen = !reducedMotion && !showLockedDesat && !disabled;
  const showAmbientRarity =
    !reducedMotion && !showLockedDesat && !disabled && !dimmed && card.rarity !== 'common';
  const showAura =
    showAmbientRarity &&
    (card.rarity === 'rare' || card.rarity === 'epic' || card.rarity === 'legendary');
  const heroLivingMotion = card.isHero && !reducedMotion && !showLockedDesat && !disabled;
  const sweepDelayStyle: React.CSSProperties = {
    animationDelay: `${((card.id * 1.37) % 6.5).toFixed(2)}s`,
  };
  const urClass =
    effectiveFinish === 'prisma_estelar'
      ? 'card-ur-prisma'
      : effectiveFinish === 'gravura_astral'
      ? 'card-ur-gravura'
      : effectiveFinish === 'veu_cromatico'
      ? 'card-ur-veu'
      : '';

  const handlePointerMove = useCallback(
    (e: React.PointerEvent<HTMLElement>) => {
      if (!enableSheen || e.pointerType === 'touch') return;
      const el = frameRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const x = ((e.clientX - rect.left) / rect.width) * 100;
      const y = ((e.clientY - rect.top) / rect.height) * 100;
      el.style.setProperty('--mx', `${x.toFixed(1)}%`);
      el.style.setProperty('--my', `${y.toFixed(1)}%`);
      el.style.setProperty('--glare', '1');
    },
    [enableSheen]
  );

  const handlePointerLeaveInternal = useCallback(() => {
    const el = frameRef.current;
    if (el) {
      el.style.setProperty('--glare', '0');
    }
    onPointerLeave?.();
  }, [onPointerLeave]);

  // Uniform clean Rare-style 4-corner frame across ALL rarities (preserves original rarity colors & effects)
  const titleScale = getCardTitleScale(card.name);
  const titleSizeClass = getCardTitleClass(card.name, size);
  const cornerColor = card.isHero ? RARITY_META.legendary.color : rMeta.color;
  const cornerDecor = (
    <svg
      viewBox="0 0 100 142"
      preserveAspectRatio="none"
      data-rarity-frame="uniform-rare"
      className="absolute inset-0 w-full h-full pointer-events-none z-20"
      aria-hidden="true"
    >
      <path
        d={UNIFORM_RARITY_CORNER_PATH}
        stroke={cornerColor}
        strokeWidth="1.5"
        strokeOpacity={card.rarity === 'common' && !card.isHero ? 0.65 : 1}
        vectorEffect="non-scaling-stroke"
        fill="none"
      />
    </svg>
  );

  const isSelectedActive = Boolean(selected && !disabled);
  const resolvedFrameStyle: React.CSSProperties = isSelectedActive
    ? {
        ...frameStyle,
        borderColor: meta.light,
        boxShadow: `0 0 0 2px ${meta.light}, 0 10px 22px rgba(0,0,0,0.72), 0 0 16px ${meta.light}44, inset 0 0 0 1px ${meta.light}88`,
      }
    : frameStyle;

  const selectionRing = disabled
    ? ''
    : selected
    ? reducedMotion
      ? 'z-30'
      : '-translate-y-2 scale-[1.03] z-30'
    : playable
    ? reducedMotion
      ? 'ring-1 ring-[#F2B45B]/75 hover:ring-[#F2B45B]'
      : 'ring-1 ring-[#F2B45B]/75 hover:-translate-y-1.5 hover:ring-[#F2B45B]'
    : isInteractive
    ? reducedMotion
      ? 'hover:brightness-105'
      : 'hover:-translate-y-0.5 hover:brightness-105'
    : '';

  const content = (
    <div
      ref={frameRef}
      style={resolvedFrameStyle}
      data-card-id={card.id}
      data-card-size={size}
      data-card-rarity={card.rarity}
      data-card-finish={effectiveFinish}
      data-card-locked={isLocked ? 'true' : 'false'}
      data-card-disabled={disabled ? 'true' : 'false'}
      data-card-selected={isSelectedActive ? 'true' : undefined}
      data-card-accent={meta.light}
      className={`relative flex flex-col w-full h-full overflow-hidden rounded-[5px] border-2 bg-[#14171C] text-left transition-[transform,box-shadow,border-color] duration-[160ms] ease-[cubic-bezier(0.22,1,0.36,1)] select-none ${
        hasUrFinish ? 'card-ur-framed' : ''
      } ${selectionRing} ${
        showLockedDesat
          ? 'opacity-55 grayscale-[0.82] brightness-[0.82]'
          : dimmed || disabled
          ? 'opacity-65 saturate-[0.42]'
          : ''
      } ${animClass}`}
    >
      {cornerDecor}
      {hasUrFinish && (
        <>
          <div
            className={`card-ur-layer ${urClass}`}
            style={sweepDelayStyle}
            data-ur-overlay={effectiveFinish}
            aria-hidden="true"
          />
          {(effectiveFinish === 'gravura_astral' || effectiveFinish === 'veu_cromatico') && (
            <svg
              aria-hidden="true"
              data-ur-engraving={effectiveFinish}
              className={`card-ur-engraving-svg ${
                effectiveFinish === 'veu_cromatico' ? 'card-ur-engraving-veu' : ''
              } absolute inset-0 w-full h-full pointer-events-none z-[15]`}
            >
              <rect
                width="100%"
                height="100%"
                fill={
                  effectiveFinish === 'veu_cromatico'
                    ? 'url(#eo-ur-veu-pattern)'
                    : 'url(#eo-ur-astral-pattern)'
                }
              />
            </svg>
          )}
          <div
            className={`card-ur-border-rim ${urClass}-rim`}
            aria-hidden="true"
          />
        </>
      )}
      {showAura && (
        <div
          className={`card-rarity-aura card-rarity-aura-${card.rarity}`}
          aria-hidden="true"
        />
      )}
      {showAmbientRarity && (
        <div
          className={`card-rarity-sweep card-rarity-sweep-${card.rarity}`}
          style={sweepDelayStyle}
          aria-hidden="true"
        />
      )}
      {enableSheen && <div className={`card-sheen-layer ${getSheenClass(card)}`} aria-hidden="true" />}

      {/* Top header bar — symmetric 3-column grid keeps card name mathematically centered & fully legible */}
      <div
        className={`relative z-10 grid items-center border-b border-white/10 shrink-0 ${
          size === 'board'
            ? 'grid-cols-[9px_1fr_9px] gap-0.5 px-1 py-0.5 min-h-[20px]'
            : size === 'hand'
            ? 'grid-cols-[9px_1fr_9px] gap-0.5 px-1 py-0.5 min-h-[20px]'
            : size === 'inspect'
            ? 'grid-cols-[16px_1fr_16px] gap-1 px-2 py-1 min-h-[28px]'
            : 'grid-cols-[12px_1fr_12px] gap-1 px-1.5 py-0.5 min-h-[24px]'
        }`}
        style={{
          background:
            card.archetype === 'independent'
              ? 'linear-gradient(90deg, #212429 0%, #171A1F 100%)'
              : `linear-gradient(90deg, ${meta.shadow} 0%, #15181E 100%)`,
        }}
      >
        <span className="flex items-center justify-start">
          <ArchetypeCrest
            archetype={card.archetype}
            size={size === 'inspect' ? 15 : size === 'board' || size === 'hand' ? 9 : 11}
            className="shrink-0"
          />
        </span>
        <span
          data-card-title="true"
          data-title-scale={titleScale}
          className={`font-display font-semibold text-[#F1EBE0] text-center text-balance break-words min-w-0 ${titleSizeClass}`}
          title={card.name}
        >
          {card.name}
        </span>
        <span className="flex items-center justify-end">
          {card.isHero && (
            <HeroCrownIcon
              size={size === 'inspect' ? 14 : size === 'board' || size === 'hand' ? 8 : 10}
              className="shrink-0"
            />
          )}
          {card.category === 'response' && !card.isHero && (
            <ResponseReturnArrowIcon
              size={size === 'inspect' ? 14 : size === 'board' || size === 'hand' ? 8 : 11}
              color={card.accentColor}
              className="shrink-0"
            />
          )}
        </span>
      </div>

      {/* Artwork Window — flat static plane separated from frame */}
      <div
        className={`relative z-10 w-full overflow-hidden bg-[#0C0E11] ${
          size === 'board'
            ? 'flex-1 min-h-0'
            : size === 'hand'
            ? 'h-[45%] shrink-0'
            : size === 'inspect'
            ? 'h-[40%] shrink-0'
            : 'h-[45%] shrink-0'
        }`}
      >
        {onArtClick && !isInteractive ? (
          <button
            ref={artButtonRef}
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onArtClick();
            }}
            aria-label={`Ampliar ilustração de ${card.name}`}
            title="Clique para ampliar a ilustração"
            className="group/art relative block w-full h-full p-0 m-0 border-0 bg-transparent cursor-zoom-in focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#F2B45B]"
          >
            <div
              data-hero-motion={heroLivingMotion ? 'active' : undefined}
              className={`absolute inset-0 w-full h-full pointer-events-none ${
                heroLivingMotion ? 'hero-art-breathe' : ''
              }`}
            >
              <CardArtwork card={card} customArtUrl={customArtUrl} />
            </div>
            <span
              aria-hidden="true"
              className="absolute bottom-1.5 right-1.5 z-10 inline-flex items-center gap-1 px-1.5 py-1 bg-[#0A0C10]/82 border border-white/25 text-[9.5px] font-medium text-[#ECE6D8] opacity-80 group-hover/art:opacity-100 group-hover/art:border-[#F2B45B]/80 group-hover/art:text-[#F2B45B] group-focus-visible/art:opacity-100 transition-opacity duration-150"
            >
              <Maximize2 size={11} />
              <span>Ampliar</span>
            </span>
          </button>
        ) : (
          <div
            data-hero-motion={heroLivingMotion ? 'active' : undefined}
            className={`absolute inset-0 w-full h-full ${
              heroLivingMotion ? 'hero-art-breathe' : ''
            }`}
          >
            <CardArtwork card={card} customArtUrl={customArtUrl} />
          </div>
        )}

        {/* Non-hue-only Locked Plate for unowned cards in collection/catalog */}
        {isLocked && size !== 'board' && size !== 'hand' && (
          <div className="absolute inset-x-0 bottom-0 z-10 flex items-center justify-center gap-1 py-0.5 bg-[#0A0C10]/88 border-t border-[#8A744B]/45 text-[9px] font-semibold uppercase tracking-[0.14em] text-[#D2C6B0] pointer-events-none">
            <LockPadIcon size={9} />
            <span>Bloqueada</span>
          </div>
        )}

        {/* Board status cues (non-hue-only: explicit icon + crisp dark plate, never covering name or ATK) */}
        {size === 'board' && (isPreparing || isReady || isProtectedMove || isSuspendedMod || hasAttacked) && (
          <div className="absolute top-0.5 left-0.5 z-10 flex flex-col gap-0.5 pointer-events-none">
            {isPreparing && (
              <span
                className="inline-flex items-center gap-0.5 px-1 py-0.5 bg-[#0D0E11]/92 border border-[#6E6B64]/60 text-[7.5px] font-medium text-[#D0C8B8] leading-none"
                title="Preparando: precisa sobreviver a 1 turno completo do oponente"
              >
                <PrepHourglassIcon size={7} color="#D0C8B8" />
                Prep
              </span>
            )}
            {isReady && !hasAttacked && (
              <span
                className="inline-flex items-center gap-0.5 px-1 py-0.5 bg-[#1B1810]/92 border border-[#F2B45B]/80 text-[7.5px] font-semibold text-[#F2B45B] leading-none"
                title="Pronto para atacar ou sacrificar"
              >
                Apto
              </span>
            )}
            {hasAttacked && (
              <span className="inline-flex items-center px-1 py-0.5 bg-[#0D0E11]/92 border border-white/20 text-[7.5px] text-[#9A948A] leading-none">
                Atacou
              </span>
            )}
            {isProtectedMove && (
              <span
                className="inline-flex items-center gap-0.5 px-1 py-0.5 bg-[#111C20]/92 border border-[#81A7A0]/70 text-[7.5px] text-[#81A7A0] leading-none"
                title="Protegido contra Mover inimigo"
              >
                <AnchorShieldIcon size={7} />
                Fixo
              </span>
            )}
            {isSuspendedMod && (
              <span
                className="inline-flex items-center px-1 py-0.5 bg-[#261414]/92 border border-[#E58A43]/70 text-[7.5px] text-[#E58A43] leading-none"
                title="Bônus suspensos no próximo combate"
              >
                Selado
              </span>
            )}
          </div>
        )}

        {/* Counters: Growth counters (#102/#103) vs Ash counters (#22 Pira de Cinzas) */}
        {counters !== undefined && maxCounters !== undefined && (
          <div
            className={`absolute bottom-0.5 left-0.5 z-10 flex items-center gap-1 px-1 py-0.5 border text-[8px] font-semibold tabular-nums ${
              card.archetype === 'seiva'
                ? 'bg-[#121D16]/94 border-[#C78BA7]/75 text-[#E8C5D5]'
                : 'bg-[#161012]/92 border-[#E58A43]/70 text-[#E58A43]'
            }`}
          >
            <span>
              {card.archetype === 'seiva' ? 'Cresc.' : 'Cinzas'}{' '}
              {Math.min(maxCounters, counters)}/{maxCounters}
            </span>
          </div>
        )}

        {/* Subtle non-intrusive transformation cue on small transformable monsters */}
        {card.transformTargetCardId !== undefined && size !== 'board' && !isLocked && (
          <div
            className="absolute top-1 left-1 z-10 px-1 py-0.5 bg-[#12101A]/88 border border-[#D2C4D9]/45 text-[7.5px] font-semibold uppercase tracking-wider text-[#D2C4D9] pointer-events-none"
            title={`Transforma-se na carta #${card.transformTargetCardId}`}
          >
            Muda
          </div>
        )}

        {/* Collection / deck count overlays (unboxed dark corner plate, NOT pill) */}
        {ownedCount !== undefined && (
          <div
            className={`absolute top-1 right-1 z-10 px-1.5 py-0.5 border text-[9.5px] font-semibold tabular-nums ${
              ownedCount === 0
                ? 'bg-[#0D0E11]/92 border-[#6E6659]/50 text-[#9B9386]'
                : 'bg-[#0D0E11]/88 border-white/20 text-[#ECE6D8]'
            }`}
          >
            {ownedCount}/{card.isHero ? 1 : 2}
          </div>
        )}
        {statusTag && (
          <div className="absolute bottom-1 left-1 z-20 px-1.5 py-0.5 bg-[#0D0E11]/92 border border-white/25 text-[8.5px] font-semibold uppercase tracking-wider text-[#C8C0B0]">
            {statusTag}
          </div>
        )}
        {deckCount !== undefined && deckCount > 0 && (
          <div className="absolute bottom-1 right-1 z-20 px-1.5 py-0.5 bg-[#A85E32] border border-[#F2B45B]/80 text-[10px] font-bold tabular-nums text-[#0D0E11]">
            ×{deckCount}
          </div>
        )}
      </div>

      {/* Bottom Data & Text Plate — distinct subtle background per category */}
      {size === 'board' ? (
        <div
          data-card-text-plate="true"
          data-card-category={card.category}
          className={`relative z-10 flex items-center justify-between px-1 py-0.5 border-t border-white/12 shrink-0 ${
            card.category === 'spell'
              ? 'bg-[#17232D]'
              : card.category === 'response'
              ? 'bg-[#2A191B]'
              : 'bg-[#12151A]'
          }`}
        >
          <div className="flex items-center gap-0.5 min-w-0">
            <CardTypeIcon subType={card.subType} size={9} color={card.accentColor} />
            <span className="text-[7.5px] text-[#A8A092] truncate">
              {monsterClass
                ? monsterClass
                : card.subType === 'permanent_spell'
                ? 'Perm.'
                : card.subType === 'equipment'
                ? 'Equip.'
                : card.subType === 'response'
                ? 'Resp.'
                : 'Magia'}
            </span>
          </div>
          {displayAtk !== null ? (
            <div
              className={`flex items-center gap-0.5 font-bold tabular-nums text-[11px] leading-none hud-num-stroke shrink-0 ${
                atkBoosted
                  ? 'text-[#F2B45B]'
                  : atkReduced
                  ? 'text-[#E06D58]'
                  : 'text-[#F4EFE4]'
              }`}
              aria-label={`ATK ${displayAtk + combatAtkDelta}`}
            >
              <AtkBladeIcon
                size={10}
                color={atkBoosted ? '#F2B45B' : atkReduced ? '#E06D58' : '#D6C9A7'}
              />
              <span>{displayAtk + combatAtkDelta}</span>
            </div>
          ) : (
            <RaritySealIcon rarity={card.rarity} size={10} />
          )}
        </div>
      ) : (
        <div
          data-card-text-plate="true"
          data-card-category={card.category}
          className={`relative z-10 flex flex-col justify-between border-t border-white/12 flex-1 min-h-0 overflow-hidden ${
            card.category === 'spell'
              ? 'bg-[#17232D]'
              : card.category === 'response'
              ? 'bg-[#2A191B]'
              : 'bg-[#12151A]'
          } ${
            size === 'inspect'
              ? 'px-2.5 py-1.5 gap-1'
              : size === 'hand'
              ? 'px-1.5 py-0.5 gap-0.5'
              : 'px-2 py-1 gap-0.5'
          }`}
        >
          {/* Quiet unboxed metadata line */}
          <div
            className={`flex items-center justify-between gap-1 text-[#A8A092] border-b border-white/8 pb-0.5 shrink-0 ${
              size === 'inspect' ? 'text-[10px]' : size === 'hand' ? 'text-[7.5px]' : 'text-[8.5px]'
            }`}
          >
            <span className="inline-flex items-center gap-1 min-w-0 truncate">
              <CardTypeIcon
                subType={card.subType}
                size={size === 'inspect' ? 11 : size === 'hand' ? 8 : 9}
                color={card.accentColor}
              />
              <span className="truncate">
                {getCardFullTypeLine(card, true)}
              </span>
            </span>
            <RaritySealIcon
              rarity={card.rarity}
              size={size === 'inspect' ? 12 : size === 'hand' ? 9 : 10}
              className="shrink-0"
            />
          </div>

          {/* Official normative text (triggerText / effectText / downsideText) with Frente 3 keywords */}
          <div
            ref={size === 'inspect' ? textScrollRef : undefined}
            data-card-text-scroll={size === 'inspect' ? 'true' : undefined}
            className={`text-[#DCD4C4] flex-1 min-h-0 ${
              size === 'inspect'
                ? 'text-[10.2px] leading-[1.28] space-y-1 overflow-y-auto overscroll-contain pr-0.5'
                : size === 'hand'
                ? 'text-[7.2px] leading-[1.18] overflow-hidden flex items-start'
                : 'text-[8.3px] leading-[1.22] overflow-hidden flex items-start'
            }`}
          >
            {size === 'inspect' ? (
              <>
                {card.triggerText && (
                  <p className="text-[#F2B45B]">
                    <span className="font-semibold">Gatilho:</span>{' '}
                    <KeywordText text={card.triggerText} interactive={!isInteractive} />
                  </p>
                )}
                <p>
                  <KeywordText text={card.effectText} interactive={!isInteractive} />
                </p>
                {card.downsideText && (
                  <p className="text-[#D99B8C]">
                    <KeywordText text={card.downsideText} interactive={!isInteractive} />
                  </p>
                )}
                {!hideFlavorText && card.flavorText && (
                  <p className="border-t border-white/10 pt-1 mt-1 text-[9px] italic text-[#9C9384] leading-[1.24] font-serif">
                    “{card.flavorText}”
                  </p>
                )}
              </>
            ) : (
              <p className={size === 'hand' ? 'line-clamp-4 break-words' : 'line-clamp-5 break-words'}>
                {card.triggerText && (
                  <span className="text-[#F2B45B] font-semibold">
                    Gatilho: <KeywordText text={card.triggerText} interactive={false} />{' '}
                  </span>
                )}
                <KeywordText
                  text={card.effectText.replace(/\n+/g, ' ')}
                  interactive={false}
                />
                {card.downsideText && (
                  <span className="text-[#D99B8C]">
                    {' '}
                    <KeywordText text={card.downsideText} interactive={false} />
                  </span>
                )}
              </p>
            )}
          </div>

          {/* Footer: code + rarity text + ATK block */}
          <div className="flex items-center justify-between gap-1 pt-0.5 border-t border-white/6 shrink-0">
            <span
              className={`tabular-nums text-[#8B8579] truncate ${
                size === 'inspect' ? 'text-[10px]' : size === 'hand' ? 'text-[7.5px]' : 'text-[8px]'
              }`}
            >
              {size === 'hand' ? `#${card.code}` : `#${card.code} · ${rMeta.label}`}
              {hasUrFinish && (
                <span className="text-[#F2D29B] font-semibold tracking-[0.06em]"> · UR</span>
              )}
            </span>
            {displayAtk !== null && (
              <div
                className={`flex items-center gap-0.5 bg-[#0C0E12] border border-white/15 font-bold tabular-nums leading-none whitespace-nowrap shrink-0 ${
                  size === 'inspect'
                    ? 'text-[12.5px] px-1.5 py-0.5 gap-1'
                    : size === 'hand'
                    ? 'text-[8.5px] px-1 py-0.5'
                    : 'text-[10px] px-1.5 py-0.5'
                } ${
                  atkBoosted
                    ? 'text-[#F2B45B] border-[#F2B45B]/55'
                    : atkReduced
                    ? 'text-[#E06D58] border-[#E06D58]/55'
                    : 'text-[#F4EFE4]'
                }`}
              >
                <AtkBladeIcon
                  size={size === 'inspect' ? 12 : size === 'hand' ? 8 : 9}
                  color={atkBoosted ? '#F2B45B' : atkReduced ? '#E06D58' : '#D6C9A7'}
                />
                <span>ATK {displayAtk + combatAtkDelta}</span>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );

  if (isInteractive) {
    return (
      <button
        type="button"
        disabled={disabled}
        draggable={false}
        aria-disabled={disabled ? 'true' : undefined}
        onClick={disabled ? undefined : onClick}
        onDoubleClick={disabled ? undefined : onDoubleClick}
        onPointerDown={disabled ? undefined : onPointerDown}
        onPointerMove={handlePointerMove}
        onPointerEnter={onPointerEnter}
        onPointerLeave={handlePointerLeaveInternal}
        onFocus={onFocus}
        onBlur={onBlur}
        aria-label={
          ariaLabel ??
          `${card.name}${isLocked ? ' (bloqueada)' : ''}, ${getCardTypeLabel(card)}, ${
            displayAtk !== null ? `ATK ${displayAtk}` : rMeta.label
          }`
        }
        className={`block w-full h-full min-w-0 min-h-0 p-0 border-0 bg-transparent focus-visible:z-40 ${
          disabled ? 'cursor-not-allowed' : 'cursor-pointer'
        } ${className}`}
      >
        {content}
      </button>
    );
  }

  return (
    <div
      onPointerMove={handlePointerMove}
      onPointerEnter={onPointerEnter}
      onPointerLeave={handlePointerLeaveInternal}
      className={`w-full h-full min-w-0 min-h-0 ${className}`}
    >
      {content}
    </div>
  );
};

/** Official collectible Card Back rendered using generated obsidian plaque asset with SVG fallback. */
export const CardBack: React.FC<{ className?: string; count?: number; label?: string }> = ({
  className = '',
  count,
  label,
}) => {
  const [failed, setFailed] = useState(false);
  return (
    <div
      className={`relative overflow-hidden rounded-[5px] border border-[#6E5C45]/70 bg-[#14171D] shadow-md select-none ${className}`}
    >
      {!failed ? (
        <img
          src={GENERATED_ASSETS.cardBack}
          alt={label ?? 'Verso da carta Estrela Oca'}
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="w-full h-full object-cover"
        />
      ) : (
        <div className="w-full h-full flex items-center justify-center bg-[#14181F]">
          <svg viewBox="0 0 60 85" className="w-4/5 h-4/5" aria-hidden="true">
            <rect x="4" y="4" width="52" height="77" fill="none" stroke="#A85E32" strokeWidth="1.2" />
            <circle cx="30" cy="42.5" r="16" fill="none" stroke="#81A7A0" strokeWidth="1.2" />
            <polygon
              points="30,22.5 36,36.5 50,42.5 36,48.5 30,62.5 24,48.5 10,42.5 24,36.5"
              fill="none"
              stroke="#D6C9A7"
              strokeWidth="1.3"
            />
          </svg>
        </div>
      )}
      {count !== undefined && (
        <div className="absolute inset-x-0 bottom-0 py-0.5 bg-[#0B0C0F]/88 border-t border-white/15 text-center text-[11px] font-bold tabular-nums text-[#ECE6D8] hud-num-stroke">
          {count}
        </div>
      )}
    </div>
  );
};
