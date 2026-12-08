import React from 'react';
import type { CardDefinition } from '../data/cards';
import type { CardCounterGroup } from '../engine/types';
import {
  formatCounterGroupLabel,
  getCounterDotColor,
  getCounterTypeMeta,
} from '../engine/counters';

interface CounterDotsRailProps {
  card: CardDefinition;
  counterGroups?: readonly CardCounterGroup[] | null;
  /**
   * 'board': thin vertical rail pinned just outside the right border of a field card.
   * 'inspect': vertical rail beside the enlarged card in inspect/hover preview.
   * 'compact': inline tiny horizontal dots for attached equipment badges.
   */
  variant?: 'board' | 'inspect' | 'compact';
  className?: string;
}

function getShapeClass(shape: 'circle' | 'diamond' | 'square'): string {
  switch (shape) {
    case 'diamond':
      return 'rotate-45 rounded-[1px]';
    case 'square':
      return 'rounded-[1.5px]';
    default:
      return 'rounded-full';
  }
}

/**
 * Universal visual counter markers: 1 discrete dot = 1 active counter.
 * Positioned right beside the card (never covering name, artwork, or ATK).
 * Color follows card accent -> archetype color -> neutral (#AEBABB) for independents.
 * Different counter types on the same card are grouped and subtly distinguished by shape.
 */
export const CounterDotsRail: React.FC<CounterDotsRailProps> = ({
  card,
  counterGroups,
  variant = 'board',
  className = '',
}) => {
  const activeGroups = (counterGroups ?? []).filter((g) => g.count > 0);
  if (activeGroups.length === 0) return null;

  const dotColor = getCounterDotColor(card);
  const fullSummary = activeGroups.map((g) => formatCounterGroupLabel(g, card)).join(' · ');
  const totalDots = activeGroups.reduce((acc, g) => acc + g.count, 0);

  if (variant === 'compact') {
    return (
      <span
        data-testid="counter-dots-rail"
        data-counter-total={totalDots}
        title={fullSummary}
        aria-label={`Marcadores: ${fullSummary}`}
        className={`inline-flex items-center gap-1 shrink-0 ${className}`}
      >
        {activeGroups.map((group, gIdx) => {
          const meta = getCounterTypeMeta(group.typeId);
          const shapeCls = getShapeClass(meta.shape);
          return (
            <span
              key={group.typeId}
              data-counter-type={group.typeId}
              data-counter-count={group.count}
              className={`inline-flex items-center gap-[2px] ${
                gIdx > 0 ? 'pl-1 border-l border-white/15' : ''
              }`}
            >
              {Array.from({ length: group.count }).map((_, i) => (
                <span
                  key={i}
                  aria-hidden="true"
                  className={`block w-[5px] h-[5px] border border-[#0A0C10]/90 shadow-[0_0_2px_rgba(0,0,0,0.85)] ${shapeCls}`}
                  style={{ backgroundColor: dotColor }}
                />
              ))}
            </span>
          );
        })}
      </span>
    );
  }

  const isInspect = variant === 'inspect';
  const dotSizeClass = isInspect ? 'w-[9px] h-[9px]' : 'w-[7px] h-[7px]';
  const railPosClass = isInspect
    ? 'absolute top-2 -right-3.5 z-20 flex flex-col items-center gap-2 pointer-events-auto'
    : 'absolute top-1.5 -right-[9px] z-20 flex flex-col items-center gap-1.5 pointer-events-auto';

  return (
    <div
      data-testid="counter-dots-rail"
      data-counter-total={totalDots}
      role="group"
      title={fullSummary}
      aria-label={`Marcadores ativos: ${fullSummary}`}
      className={`${railPosClass} ${className}`}
    >
      {activeGroups.map((group, gIdx) => {
        const meta = getCounterTypeMeta(group.typeId);
        const shapeCls = getShapeClass(meta.shape);
        const groupLabel = formatCounterGroupLabel(group, card);
        return (
          <div
            key={group.typeId}
            data-counter-type={group.typeId}
            data-counter-count={group.count}
            title={groupLabel}
            aria-label={groupLabel}
            className={`flex flex-col items-center ${isInspect ? 'gap-[5px]' : 'gap-[3px]'} ${
              gIdx > 0 ? 'pt-1 border-t border-white/20' : ''
            }`}
          >
            {Array.from({ length: group.count }).map((_, i) => (
              <span
                key={i}
                data-testid="counter-dot"
                aria-hidden="true"
                className={`block ${dotSizeClass} border border-[#0A0C10]/95 shadow-[0_1px_3px_rgba(0,0,0,0.92),inset_0_0_0_0.5px_rgba(255,255,255,0.28)] transition-transform ${shapeCls}`}
                style={{ backgroundColor: dotColor }}
              />
            ))}
          </div>
        );
      })}
    </div>
  );
};
