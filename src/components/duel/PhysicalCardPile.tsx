import React from 'react';
import type { CardInstance, PlayerId } from '../../engine/types';
import { getCard } from '../../data/cards';
import { CardArtwork } from '../CardArtwork';
import { CardBack } from '../GameCard';
import { getDeckStackLayerCount } from './arenaMotion';

interface PhysicalDeckPileProps {
  side: PlayerId;
  count: number;
  shuffling: boolean;
  reducedMotion?: boolean;
  pileRef?: (el: HTMLElement | null) => void;
}

/**
 * §9 Physical 3D layered Deck stack using the official CardBack.
 * Displays real count without ever exposing hidden deck cards or order.
 */
export const PhysicalDeckPile: React.FC<PhysicalDeckPileProps> = ({
  side,
  count,
  shuffling,
  reducedMotion = false,
  pileRef,
}) => {
  const layers = getDeckStackLayerCount(count);
  const label = side === 'player' ? 'Seu Baralho' : 'Baralho Oponente';

  return (
    <div
      ref={(el) => pileRef?.(el)}
      data-testid={`${side}-deck-pile`}
      aria-label={`${label}: ${count} ${count === 1 ? 'carta' : 'cartas'}`}
      title={`${label}: ${count} ${count === 1 ? 'carta' : 'cartas'}`}
      className="relative w-[56px] h-[78px] lg:w-[62px] lg:h-[86px] shrink-0 select-none flex items-center justify-center"
    >
      {count === 0 ? (
        <div className="w-full h-full rounded-[5px] border border-dashed border-[#4B443B]/65 bg-[#0C0D10]/60 flex flex-col items-center justify-center gap-0.5">
          <span className="text-[8px] uppercase tracking-[0.14em] text-[#6E665A]">Vazio</span>
          <span className="font-display text-xs tabular-nums text-[#7C7366]">0</span>
        </div>
      ) : (
        <div className="relative w-full h-full">
          {/* Contact drop shadow on the dark felt/stone board */}
          <div
            aria-hidden="true"
            className="absolute inset-0 translate-y-[4px] translate-x-[2px] rounded-[5px] bg-black/75 blur-[4px]"
          />

          {/* Stacked physical card edges beneath the top card */}
          {Array.from({ length: Math.max(0, layers - 1) }).map((_, idx) => {
            const depth = layers - 1 - idx;
            const isMidShuffle = shuffling && !reducedMotion && idx === Math.floor(layers / 2);
            return (
              <div
                key={idx}
                aria-hidden="true"
                style={{
                  transform: `translate3d(${depth * 0.9}px, ${-depth * 1.4}px, 0)`,
                }}
                className={`absolute inset-0 rounded-[5px] border border-[#5B4B39]/70 bg-[#1B1814] shadow-[0_1px_2px_rgba(0,0,0,0.85)] ${
                  isMidShuffle ? 'anim-deck-shuffle-mid' : ''
                }`}
              />
            );
          })}

          {/* Visible top face-down CardBack */}
          <div
            style={{
              transform: `translate3d(0px, ${-(layers - 1) * 1.4}px, 0)`,
            }}
            className={`absolute inset-0 rounded-[5px] overflow-hidden border border-[#8E7454]/65 shadow-[0_4px_10px_rgba(0,0,0,0.8)] ${
              shuffling && !reducedMotion ? 'anim-deck-shuffle-top' : ''
            }`}
          >
            <CardBack className="w-full h-full" />
          </div>

          {/* Compact carved count badge (single source of truth for deck size) */}
          <div
            style={{
              transform: `translate3d(0px, ${-(layers - 1) * 1.4}px, 0)`,
            }}
            className="pointer-events-none absolute -bottom-1.5 -right-1.5 min-w-[24px] h-[20px] px-1 rounded-[3px] border border-[#A88856]/70 bg-[#0D0E12]/95 flex items-center justify-center shadow-[0_2px_6px_rgba(0,0,0,0.9)]"
          >
            <span
              data-testid={`${side}-deck-count`}
              className="font-display text-[11px] font-bold leading-none tabular-nums text-[#ECE6D8]"
            >
              {count}
            </span>
          </div>
        </div>
      )}
      <span className="pointer-events-none absolute -bottom-[17px] inset-x-0 text-center text-[8.5px] uppercase tracking-[0.14em] text-[#8E8577]">
        Deck
      </span>
    </div>
  );
};

interface PhysicalDiscardPileProps {
  side: PlayerId;
  cards: CardInstance[];
  customArtMap: Record<number, string>;
  onOpen: () => void;
  disabled?: boolean;
  pileRef?: (el: HTMLElement | null) => void;
}

/**
 * §9 Physical 3D layered Discard stack showing the real top face-up card.
 * Clicking opens the existing discard inspection modal for that exact side.
 */
export const PhysicalDiscardPile: React.FC<PhysicalDiscardPileProps> = ({
  side,
  cards,
  customArtMap,
  onOpen,
  disabled = false,
  pileRef,
}) => {
  const count = cards.length;
  const topInstance = count > 0 ? cards[count - 1] : null;
  const topCard = topInstance ? getCard(topInstance.cardId) : null;
  const layers = Math.min(4, getDeckStackLayerCount(count));
  const label = side === 'player' ? 'Seu Descarte' : 'Descarte Oponente';

  return (
    <button
      ref={(el) => pileRef?.(el)}
      type="button"
      disabled={disabled}
      onClick={onOpen}
      data-testid={`${side}-discard-pile`}
      aria-label={`${label}: ${count} ${count === 1 ? 'carta' : 'cartas'}${topCard ? `, topo ${topCard.name}` : ''}`}
      title={
        topCard
          ? `${label} (${count}) — Topo: ${topCard.name}. Clique para ver.`
          : `${label} (vazio)`
      }
      className="group relative w-[56px] h-[78px] lg:w-[62px] lg:h-[86px] shrink-0 select-none flex items-center justify-center rounded-[5px] focus:outline-none focus-visible:ring-1 focus-visible:ring-[#D6C9A7]/70 cursor-pointer disabled:cursor-default"
    >
      {count === 0 || !topCard ? (
        <div className="w-full h-full rounded-[5px] border border-dashed border-[#443E37]/60 bg-[#0B0C0F]/55 flex flex-col items-center justify-center gap-0.5 group-hover:border-[#7B6D59]/75 transition-colors">
          <span className="text-[7.5px] uppercase tracking-[0.12em] text-[#665F54]">Cinzas</span>
          <span
            data-testid={`${side}-discard-count`}
            className="font-display text-xs tabular-nums text-[#7C7366]"
          >
            0
          </span>
        </div>
      ) : (
        <div className="relative w-full h-full">
          <div
            aria-hidden="true"
            className="absolute inset-0 translate-y-[3px] translate-x-[1.5px] rounded-[5px] bg-black/75 blur-[4px]"
          />

          {/* Lower stacked card edges */}
          {Array.from({ length: Math.max(0, layers - 1) }).map((_, idx) => {
            const depth = layers - 1 - idx;
            return (
              <div
                key={idx}
                aria-hidden="true"
                style={{
                  transform: `translate3d(${-depth * 0.8}px, ${-depth * 1.2}px, 0) rotate(${depth % 2 === 0 ? -1.4 : 1.1}deg)`,
                }}
                className="absolute inset-0 rounded-[5px] border border-[#4E453B]/75 bg-[#18171A]"
              />
            );
          })}

          {/* Real top card miniature face */}
          <div
            style={{
              transform: `translate3d(0px, ${-(layers - 1) * 1.2}px, 0)`,
            }}
            className="absolute inset-0 rounded-[5px] overflow-hidden border border-[#7A6B57]/75 bg-[#121317] shadow-[0_4px_10px_rgba(0,0,0,0.82)] transition-transform duration-150 group-hover:-translate-y-1 group-hover:border-[#D6C9A7]/80"
          >
            <CardArtwork
              card={topCard}
              customArtUrl={customArtMap[topCard.id]}
              className="w-full h-full opacity-90 saturate-[0.82]"
            />
            <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/92 via-black/60 to-transparent px-1 pt-3 pb-1">
              <p className="text-[7.5px] font-display text-[#E5DEC9] leading-tight truncate text-left">
                {topCard.name}
              </p>
            </div>
          </div>

          {/* Compact carved count badge */}
          <div
            style={{
              transform: `translate3d(0px, ${-(layers - 1) * 1.2}px, 0)`,
            }}
            className="pointer-events-none absolute -bottom-1.5 -right-1.5 min-w-[24px] h-[20px] px-1 rounded-[3px] border border-[#7F6D57]/80 bg-[#0D0E12]/95 flex items-center justify-center shadow-[0_2px_6px_rgba(0,0,0,0.9)]"
          >
            <span
              data-testid={`${side}-discard-count`}
              className="font-display text-[11px] font-bold leading-none tabular-nums text-[#E4DCCB]"
            >
              {count}
            </span>
          </div>
        </div>
      )}
      <span className="pointer-events-none absolute -bottom-[17px] inset-x-0 text-center text-[8.5px] uppercase tracking-[0.14em] text-[#8E8577]">
        Descarte
      </span>
    </button>
  );
};
