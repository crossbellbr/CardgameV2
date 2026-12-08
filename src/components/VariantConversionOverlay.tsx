import React, { useEffect, useState } from 'react';
import { Sparkles } from 'lucide-react';
import { CardDefinition } from '../data/cards';
import { CARD_FINISH_META, CardFinishId } from '../data/cardFinishes';
import { soundFx } from '../utils/audio';
import { CARD_ASPECT_CLASS, CardBack, GameCard } from './GameCard';

interface VariantConversionOverlayProps {
  card: CardDefinition;
  finishId: CardFinishId;
  customArtUrl?: string;
  reducedMotion?: boolean;
  onComplete: () => void;
}

/**
 * 2.1s ceremonial 3D unlock animation triggered strictly AFTER the atomic 20.000-point
 * variant unlock transaction has already been persisted to SaveData.
 * Respects reducedMotion with an immediate dignified reveal.
 */
export const VariantConversionOverlay: React.FC<VariantConversionOverlayProps> = ({
  card,
  finishId,
  customArtUrl,
  reducedMotion = false,
  onComplete,
}) => {
  const meta = CARD_FINISH_META[finishId];
  const [settled, setSettled] = useState(reducedMotion);
  const [showNewFace, setShowNewFace] = useState(reducedMotion);

  useEffect(() => {
    soundFx.play('variant_convert');
    if (reducedMotion) {
      setShowNewFace(true);
      setSettled(true);
      return;
    }
    const swapTimer = window.setTimeout(() => {
      setShowNewFace(true);
    }, 960);
    const settleTimer = window.setTimeout(() => {
      setSettled(true);
    }, 2050);
    return () => {
      window.clearTimeout(swapTimer);
      window.clearTimeout(settleTimer);
    };
  }, [finishId, reducedMotion]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') && settled) {
        e.preventDefault();
        onComplete();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onComplete, settled]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Conversão UR ${meta.label} de ${card.name}`}
      data-testid="variant-conversion-overlay"
      className="fixed inset-0 z-[120] flex flex-col items-center justify-center p-6 bg-[#06070A]/92 backdrop-blur-sm"
    >
      {/* Subtle prismatic rim spotlight (no blinding white flash or neon blast) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute w-[420px] h-[420px] rounded-full ur-reveal-spotlight"
        style={{ opacity: showNewFace ? 0.85 : 0.3 }}
      />

      <div className="relative z-10 flex flex-col items-center max-w-md w-full text-center">
        <p className="text-[10.5px] uppercase tracking-[0.28em] text-[#C8BA9E] mb-4">
          {showNewFace ? 'Forja Cosmética Concluída' : 'Aplicando Acabamento UR…'}
        </p>

        {/* 3D Vertical Spin Stage */}
        <div className="variant-convert-stage relative w-[240px] sm:w-[270px]">
          <div
            className={`relative w-full ${CARD_ASPECT_CLASS} ${
              reducedMotion ? '' : 'variant-convert-card'
            }`}
          >
            {/* Front face (swaps from Normal to new UR halfway through the back-facing turn) */}
            <div
              className="absolute inset-0"
              style={{ backfaceVisibility: 'hidden', WebkitBackfaceVisibility: 'hidden' }}
            >
              <GameCard
                card={card}
                size="inspect"
                customArtUrl={customArtUrl}
                finishId={showNewFace ? finishId : 'normal'}
                reducedMotion={reducedMotion}
                hideFlavorText
              />
            </div>

            {/* Official Estrela Oca Card Back visible mid-spin */}
            <div
              className="absolute inset-0"
              style={{
                transform: 'rotateY(180deg)',
                backfaceVisibility: 'hidden',
                WebkitBackfaceVisibility: 'hidden',
              }}
            >
              <CardBack className="w-full h-full border-[#C59B57]" />
            </div>
          </div>
        </div>

        {/* Final Engraved Seal & Return Button */}
        <div className="mt-6 min-h-[112px] flex flex-col items-center justify-start">
          {settled ? (
            <div className="variant-seal-in flex flex-col items-center gap-2.5">
              <div
                className="inline-flex items-center gap-2 px-4 py-1.5 bg-[#15120D] border text-[11px] font-display font-semibold uppercase tracking-[0.22em]"
                style={{ borderColor: meta.accentColor, color: meta.accentColor }}
              >
                <Sparkles size={13} />
                <span>UR Desbloqueada</span>
              </div>
              <p className="font-display text-lg font-semibold text-[#F4EDE0]">
                {card.name} · <span style={{ color: meta.accentColor }}>{meta.label}</span>
              </p>
              <p className="text-[11.5px] text-[#ACA290]">{meta.tagline}</p>
              <button
                type="button"
                data-testid="variant-conversion-done"
                onClick={onComplete}
                className="mt-2 px-5 py-2 bg-[#A85E32] border border-[#F2B45B]/80 text-[12px] font-display font-semibold uppercase tracking-[0.14em] text-[#0D0E11] hover:bg-[#BC6C3B] transition-colors cursor-pointer"
              >
                Voltar ao Inspetor
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2 text-[11.5px] text-[#B8AE9A]">
              <span className="h-[1px] w-8 bg-[#C59B57]/60" />
              <span>{meta.label}</span>
              <span className="h-[1px] w-8 bg-[#C59B57]/60" />
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
