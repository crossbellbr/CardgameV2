import React, { useState } from 'react';
import {
  ARCHETYPE_META,
  CardDefinition,
  getCardTypeLabel,
  Rarity,
  RARITY_META,
} from '../data/cards';
import { GENERATED_ASSETS } from '../data/assets';
import { CardArtwork } from './CardArtwork';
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
  ownedCount?: number;
  deckCount?: number;
  animClass?: string;
  onClick?: () => void;
  onDoubleClick?: () => void;
  onInspect?: () => void;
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
        'inset 0 0 0 1px rgba(242,180,91,0.55), 0 6px 18px rgba(0,0,0,0.65), 0 0 14px rgba(242,180,91,0.16)',
    };
  }
  switch (rarity) {
    case 'epic':
      return {
        borderColor: '#965143',
        boxShadow: 'inset 0 0 0 1px rgba(201,138,122,0.42), 0 5px 14px rgba(0,0,0,0.6)',
      };
    case 'rare':
      return {
        borderColor: '#4D7F90',
        boxShadow: 'inset 0 0 0 1px rgba(127,178,194,0.38), 0 4px 12px rgba(0,0,0,0.55)',
      };
    case 'uncommon':
      return {
        borderColor: '#8B6540',
        boxShadow: 'inset 0 0 0 1px rgba(199,155,110,0.28), 0 3px 10px rgba(0,0,0,0.5)',
      };
    default:
      return {
        borderColor: '#4A5058',
        boxShadow: 'inset 0 0 0 1px rgba(174,182,183,0.14), 0 2px 8px rgba(0,0,0,0.45)',
      };
  }
}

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
  ownedCount,
  deckCount,
  animClass = '',
  onClick,
  onDoubleClick,
  ariaLabel,
  className = '',
}) => {
  const meta = ARCHETYPE_META[card.archetype];
  const rMeta = RARITY_META[card.rarity];
  const displayAtk = currentAtk !== undefined ? currentAtk : card.baseAtk;
  const atkBoosted =
    displayAtk !== null && card.baseAtk !== null && displayAtk + combatAtkDelta > card.baseAtk;
  const atkReduced =
    displayAtk !== null && card.baseAtk !== null && displayAtk + combatAtkDelta < card.baseAtk;

  const isInteractive = Boolean(onClick || onDoubleClick);
  const frameStyle = getRarityFrameStyle(card.rarity, card.isHero);

  const cornerDecor =
    card.rarity !== 'common' ? (
      <svg
        viewBox="0 0 100 140"
        preserveAspectRatio="none"
        className="absolute inset-0 w-full h-full pointer-events-none z-20"
        aria-hidden="true"
      >
        {/* Archetype structural silhouette accents */}
        {card.archetype === 'ferruneos' && (
          <>
            <circle cx="5" cy="5" r="1.4" fill={rMeta.color} />
            <circle cx="95" cy="5" r="1.4" fill={rMeta.color} />
            <circle cx="5" cy="135" r="1.4" fill={rMeta.color} />
            <circle cx="95" cy="135" r="1.4" fill={rMeta.color} />
          </>
        )}
        {card.rarity === 'uncommon' && (
          <path
            d="M2 12 V2 H12 M88 2 H98 V12 M2 128 V138 H12 M88 138 H98 V128"
            stroke={rMeta.color}
            strokeWidth="1.2"
            vectorEffect="non-scaling-stroke"
            fill="none"
          />
        )}
        {(card.rarity === 'rare' || card.rarity === 'epic' || card.rarity === 'legendary') && (
          <path
            d="M2 16 V2 H16 M84 2 H98 V16 M2 124 V138 H16 M84 138 H98 V124"
            stroke={rMeta.color}
            strokeWidth="1.5"
            vectorEffect="non-scaling-stroke"
            fill="none"
          />
        )}
        {(card.rarity === 'epic' || card.rarity === 'legendary') && (
          <path
            d="M28 2 H72 M28 138 H72"
            stroke={rMeta.color}
            strokeWidth="1.6"
            vectorEffect="non-scaling-stroke"
            strokeOpacity="0.85"
          />
        )}
      </svg>
    ) : null;

  const selectionRing = selected
    ? 'ring-2 ring-[#F2B45B] -translate-y-1.5 z-30'
    : playable
    ? 'ring-1 ring-[#F2B45B]/75 hover:-translate-y-1.5 hover:ring-[#F2B45B]'
    : isInteractive
    ? 'hover:-translate-y-0.5 hover:brightness-105'
    : '';

  const content = (
    <div
      style={frameStyle}
      className={`relative flex flex-col w-full h-full overflow-hidden rounded-[5px] border-2 bg-[#14171C] text-left transition-transform duration-150 ease-out select-none ${selectionRing} ${
        dimmed ? 'opacity-55 saturate-50' : ''
      } ${animClass}`}
    >
      {cornerDecor}

      {/* Top micro header bar — archetype tint + card name + Hero crown */}
      <div
        className={`relative z-10 flex items-center justify-between gap-1 border-b border-white/10 ${
          size === 'board'
            ? 'px-1.5 py-0.5'
            : size === 'hand'
            ? 'px-2 py-1'
            : size === 'inspect'
            ? 'px-3 py-2'
            : 'px-2 py-1'
        }`}
        style={{
          background:
            card.archetype === 'independent'
              ? 'linear-gradient(90deg, #212429 0%, #171A1F 100%)'
              : `linear-gradient(90deg, ${meta.shadow} 0%, #15181E 100%)`,
        }}
      >
        <div className="flex items-center gap-1 min-w-0">
          <ArchetypeCrest archetype={card.archetype} size={size === 'inspect' ? 17 : size === 'board' ? 11 : 13} className="shrink-0" />
          <span
            className={`font-display font-semibold text-[#F1EBE0] truncate leading-tight ${
              size === 'board'
                ? 'text-[9.5px]'
                : size === 'hand'
                ? 'text-[10.5px]'
                : size === 'inspect'
                ? 'text-sm'
                : 'text-[11px]'
            }`}
            title={card.name}
          >
            {card.name}
          </span>
        </div>
        {card.isHero && (
          <HeroCrownIcon size={size === 'inspect' ? 15 : size === 'board' ? 10 : 12} className="shrink-0" />
        )}
        {card.category === 'response' && !card.isHero && (
          <ResponseReturnArrowIcon
            size={size === 'inspect' ? 16 : size === 'board' ? 11 : 13}
            color={card.accentColor}
            className="shrink-0"
          />
        )}
      </div>

      {/* Artwork Window — flat static plane separated from frame */}
      <div
        className={`relative w-full overflow-hidden bg-[#0C0E11] ${
          size === 'board'
            ? 'flex-1 min-h-0'
            : size === 'hand'
            ? 'h-[48%] shrink-0'
            : size === 'inspect'
            ? 'h-[52%] shrink-0'
            : 'flex-1 min-h-0'
        }`}
      >
        <div className="absolute inset-0 w-full h-full">
          <CardArtwork card={card} customArtUrl={customArtUrl} />
        </div>

        {/* Board status cues (non-hue-only: explicit icon + crisp dark plate, never covering name or ATK) */}
        {size === 'board' && (isPreparing || isReady || isProtectedMove || isSuspendedMod || hasAttacked) && (
          <div className="absolute top-1 left-1 z-10 flex flex-col gap-0.5 pointer-events-none">
            {isPreparing && (
              <span
                className="inline-flex items-center gap-0.5 px-1 py-0.5 bg-[#0D0E11]/90 border border-[#6E6B64]/60 text-[8px] font-medium text-[#D0C8B8] leading-none"
                title="Preparando: precisa sobreviver a 1 turno completo do oponente"
              >
                <PrepHourglassIcon size={8} color="#D0C8B8" />
                Prep
              </span>
            )}
            {isReady && !hasAttacked && (
              <span
                className="inline-flex items-center gap-0.5 px-1 py-0.5 bg-[#1B1810]/90 border border-[#F2B45B]/80 text-[8px] font-semibold text-[#F2B45B] leading-none"
                title="Pronto para atacar ou sacrificar"
              >
                Apto
              </span>
            )}
            {hasAttacked && (
              <span className="inline-flex items-center px-1 py-0.5 bg-[#0D0E11]/90 border border-white/20 text-[8px] text-[#9A948A] leading-none">
                Atacou
              </span>
            )}
            {isProtectedMove && (
              <span
                className="inline-flex items-center gap-0.5 px-1 py-0.5 bg-[#111C20]/90 border border-[#81A7A0]/70 text-[8px] text-[#81A7A0] leading-none"
                title="Protegido contra Mover inimigo"
              >
                <AnchorShieldIcon size={8} />
                Fixo
              </span>
            )}
            {isSuspendedMod && (
              <span
                className="inline-flex items-center px-1 py-0.5 bg-[#261414]/90 border border-[#E58A43]/70 text-[8px] text-[#E58A43] leading-none"
                title="Bônus suspensos no próximo combate"
              >
                Selado
              </span>
            )}
          </div>
        )}

        {/* Counters for Pira de Cinzas (#22) */}
        {counters !== undefined && maxCounters !== undefined && (
          <div className="absolute bottom-1 left-1 z-10 flex items-center gap-1 px-1.5 py-0.5 bg-[#161012]/92 border border-[#E58A43]/70 text-[9px] font-semibold tabular-nums text-[#E58A43]">
            <span>Cinzas {Math.min(maxCounters, counters)}/{maxCounters}</span>
          </div>
        )}

        {/* Collection / deck count overlays (unboxed dark corner plate, NOT pill) */}
        {ownedCount !== undefined && (
          <div className="absolute top-1 right-1 z-10 px-1.5 py-0.5 bg-[#0D0E11]/88 border border-white/15 text-[10px] font-semibold tabular-nums text-[#ECE6D8]">
            {ownedCount}/{card.isHero ? 1 : 2}
          </div>
        )}
        {deckCount !== undefined && deckCount > 0 && (
          <div className="absolute bottom-1 right-1 z-10 px-1.5 py-0.5 bg-[#A85E32] border border-[#F2B45B]/80 text-[10px] font-bold tabular-nums text-[#0D0E11]">
            ×{deckCount}
          </div>
        )}
      </div>

      {/* Bottom Data & Text Plate */}
      {size === 'board' ? (
        <div className="relative z-10 flex items-center justify-between px-1.5 py-0.5 bg-[#111419] border-t border-white/12 shrink-0">
          <div className="flex items-center gap-1 min-w-0">
            <CardTypeIcon subType={card.subType} size={10} color={card.accentColor} />
            <span className="text-[8.5px] text-[#A8A092] truncate">
              {card.category === 'monster' ? card.cardClass : card.subType === 'permanent_spell' ? 'Perm.' : card.subType === 'equipment' ? 'Equip.' : 'Magia'}
            </span>
          </div>
          {displayAtk !== null ? (
            <div
              className={`flex items-center gap-0.5 font-bold tabular-nums text-xs leading-none hud-num-stroke ${
                atkBoosted
                  ? 'text-[#F2B45B]'
                  : atkReduced
                  ? 'text-[#E06D58]'
                  : 'text-[#F4EFE4]'
              }`}
              aria-label={`ATK ${displayAtk + combatAtkDelta}`}
            >
              <AtkBladeIcon
                size={11}
                color={atkBoosted ? '#F2B45B' : atkReduced ? '#E06D58' : '#D6C9A7'}
              />
              <span>{displayAtk + combatAtkDelta}</span>
            </div>
          ) : (
            <RaritySealIcon rarity={card.rarity} size={11} />
          )}
        </div>
      ) : (
        <div
          className={`relative z-10 flex flex-col justify-between bg-[#12151A] border-t border-white/12 min-h-0 overflow-hidden ${
            size === 'inspect'
              ? 'flex-1 p-3 gap-2'
              : size === 'hand'
              ? 'flex-1 px-1.5 py-1 gap-0.5'
              : 'shrink-0 h-[40%] px-2 py-1.5 gap-1'
          }`}
        >
          {/* Quiet unboxed metadata line */}
          <div
            className={`flex items-center justify-between gap-1 text-[#A8A092] border-b border-white/8 pb-0.5 ${
              size === 'inspect' ? 'text-[11px]' : 'text-[9px]'
            }`}
          >
            <span className="inline-flex items-center gap-1 truncate">
              <CardTypeIcon subType={card.subType} size={size === 'inspect' ? 12 : 10} color={card.accentColor} />
              <span className="truncate">
                {getCardTypeLabel(card)} · {card.cardClass}
              </span>
            </span>
            <RaritySealIcon rarity={card.rarity} size={size === 'inspect' ? 14 : 11} className="shrink-0" />
          </div>

          {/* Rules summary / literal text */}
          <div
            className={`text-[#D8D0C0] leading-snug overflow-y-auto ${
              size === 'inspect'
                ? 'text-[11.5px] space-y-1.5 pr-1'
                : size === 'hand'
                ? 'text-[9.5px] line-clamp-3'
                : 'text-[10px] line-clamp-3'
            }`}
          >
            {size === 'inspect' ? (
              <>
                {card.triggerText && (
                  <p className="text-[#F2B45B]">
                    <span className="font-semibold">Gatilho:</span> {card.triggerText}
                  </p>
                )}
                <p>{card.effectText}</p>
                {card.downsideText && (
                  <p className="text-[#D99B8C]">{card.downsideText}</p>
                )}
              </>
            ) : (
              <p>{card.roleSummary}</p>
            )}
          </div>

          {/* Footer: code + rarity text + ATK block */}
          <div className="flex items-center justify-between gap-1 pt-0.5 shrink-0">
            <span className={`tabular-nums text-[#847E73] truncate ${size === 'inspect' ? 'text-[11px]' : 'text-[8.5px]'}`}>
              {size === 'hand' ? `#${card.code}` : `#${card.code} · ${rMeta.label}`}
            </span>
            {displayAtk !== null && (
              <div
                className={`flex items-center gap-0.5 px-1 py-0.5 bg-[#0C0E12] border border-white/15 font-bold tabular-nums leading-none whitespace-nowrap shrink-0 ${
                  size === 'inspect' ? 'text-sm px-1.5 gap-1' : size === 'hand' ? 'text-[10px]' : 'text-[11px] px-1.5'
                } ${
                  atkBoosted
                    ? 'text-[#F2B45B] border-[#F2B45B]/55'
                    : atkReduced
                    ? 'text-[#E06D58] border-[#E06D58]/55'
                    : 'text-[#F4EFE4]'
                }`}
              >
                <AtkBladeIcon
                  size={size === 'inspect' ? 13 : 9}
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
        onClick={onClick}
        onDoubleClick={onDoubleClick}
        aria-label={
          ariaLabel ??
          `${card.name}, ${getCardTypeLabel(card)}, ${displayAtk !== null ? `ATK ${displayAtk}` : rMeta.label}`
        }
        className={`block w-full h-full min-w-0 min-h-0 p-0 border-0 bg-transparent cursor-pointer focus-visible:z-40 ${className}`}
      >
        {content}
      </button>
    );
  }

  return <div className={`w-full h-full min-w-0 min-h-0 ${className}`}>{content}</div>;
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
          <svg viewBox="0 0 60 84" className="w-4/5 h-4/5" aria-hidden="true">
            <rect x="4" y="4" width="52" height="76" fill="none" stroke="#A85E32" strokeWidth="1.2" />
            <circle cx="30" cy="42" r="16" fill="none" stroke="#81A7A0" strokeWidth="1.2" />
            <polygon points="30,22 36,36 50,42 36,48 30,62 24,48 10,42 24,36" fill="none" stroke="#D6C9A7" strokeWidth="1.3" />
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
