import React, { useCallback, useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import {
  ARCHETYPE_META,
  CardDefinition,
  CARDS,
  findCard,
  getCard,
  getCardTypeLabel,
  getMonsterClass,
  RARITY_META,
} from '../data/cards';
import { BUILTIN_CARD_ART } from '../data/assets';
import { FieldMonster } from '../engine/types';
import { getCurrentAtk } from '../engine/engine';
import { GameCard } from './GameCard';
import { CardArtwork } from './CardArtwork';
import { ArchetypeCrest, RaritySealIcon, ResponseReturnArrowIcon } from './GameIcons';
import { getEquipmentAbilityMeta } from '../vfx/frente2Logic';

interface CardInspectModalProps {
  card: CardDefinition | null;
  fieldMonster?: FieldMonster | null;
  combatAtk?: number | null;
  customArtUrl?: string;
  ownedCount?: number;
  /** Optional host context when inspecting an equipment card attached on the duel board. */
  equipmentContext?: {
    hostCardName: string;
    hostCol: number;
    side: 'player' | 'ai';
  } | null;
  /** Enables clicking the card's artwork area inside the inspection modal to open the full uncut illustration lightbox (Collection). */
  enableArtExpand?: boolean;
  reducedMotion?: boolean;
  onClose: () => void;
}

const LIGHTBOX_CLOSE_MS = 165;

export const CardInspectModal: React.FC<CardInspectModalProps> = ({
  card,
  fieldMonster,
  combatAtk,
  customArtUrl,
  ownedCount,
  equipmentContext = null,
  enableArtExpand = false,
  reducedMotion = false,
  onClose,
}) => {
  const [lightboxPhase, setLightboxPhase] = useState<'closed' | 'open' | 'closing'>('closed');
  const [fullArtFailed, setFullArtFailed] = useState(false);
  const closeTimerRef = useRef<number | null>(null);
  const artTriggerRef = useRef<HTMLButtonElement | null>(null);
  const lightboxCloseBtnRef = useRef<HTMLButtonElement | null>(null);

  const clearCloseTimer = useCallback(() => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }, []);

  // Reset expanded artwork state whenever card changes or modal closes
  useEffect(() => {
    clearCloseTimer();
    setLightboxPhase('closed');
    setFullArtFailed(false);
  }, [card?.id, customArtUrl, clearCloseTimer]);

  useEffect(() => clearCloseTimer, [clearCloseTimer]);

  const openLightbox = useCallback(() => {
    if (!enableArtExpand || !card) return;
    clearCloseTimer();
    setFullArtFailed(false);
    setLightboxPhase('open');
  }, [enableArtExpand, card, clearCloseTimer]);

  const closeLightbox = useCallback(() => {
    if (lightboxPhase === 'closed' || lightboxPhase === 'closing') return;
    const prefersReduced =
      reducedMotion ||
      (typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
    if (prefersReduced) {
      clearCloseTimer();
      setLightboxPhase('closed');
      window.requestAnimationFrame(() => artTriggerRef.current?.focus());
      return;
    }
    setLightboxPhase('closing');
    clearCloseTimer();
    closeTimerRef.current = window.setTimeout(() => {
      closeTimerRef.current = null;
      setLightboxPhase('closed');
      window.requestAnimationFrame(() => artTriggerRef.current?.focus());
    }, LIGHTBOX_CLOSE_MS);
  }, [lightboxPhase, reducedMotion, clearCloseTimer]);

  // Focus the lightbox close button when opened for keyboard accessibility
  useEffect(() => {
    if (lightboxPhase === 'open') {
      lightboxCloseBtnRef.current?.focus();
    }
  }, [lightboxPhase]);

  useEffect(() => {
    if (!card) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        if (lightboxPhase !== 'closed') {
          closeLightbox();
          return;
        }
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [card, lightboxPhase, closeLightbox, onClose]);

  if (!card) return null;

  const arch = ARCHETYPE_META[card.archetype];
  const rMeta = RARITY_META[card.rarity];
  const currentAtk = fieldMonster ? getCurrentAtk(fieldMonster) : card.baseAtk;
  const monsterClass = getMonsterClass(card);
  const fullArtSrc = customArtUrl ?? BUILTIN_CARD_ART[card.id];
  const transformTarget = card.transformTargetCardId ? findCard(card.transformTargetCardId) : undefined;
  const evolvesFrom = CARDS.find((c) => c.transformTargetCardId === card.id);
  const equipmentMeta =
    card.isEquipment || card.subType === 'equipment' ? getEquipmentAbilityMeta(card.id) : null;
  const artSourceLabel = customArtUrl
    ? 'Arte personalizada (cache local)'
    : BUILTIN_CARD_ART[card.id]
    ? 'Arte pintada integrada'
    : 'Pendente de ilustração (vetorial provisória)';

  return (
    <>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Inspeção da carta ${card.name}`}
        className="fixed inset-0 z-50 flex items-center justify-center bg-[#07080B]/88 p-4 overflow-y-auto"
        onClick={onClose}
      >
        <div
          className="relative my-auto w-full max-w-2xl grid grid-cols-1 md:grid-cols-[270px_1fr] gap-6 bg-[#13161C] border border-white/15 p-6 shadow-2xl"
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar inspeção"
            className="absolute top-3 right-3 p-1.5 text-[#A8A092] hover:text-[#F4EFE4] bg-[#1B1F27] border border-white/12 cursor-pointer"
          >
            <X size={16} />
          </button>

          {/* Full inspect card (canonical 5:7.1 ratio) */}
          <div className="w-[260px] aspect-[5/7.1] mx-auto shrink-0">
            <GameCard
              card={card}
              size="inspect"
              customArtUrl={customArtUrl}
              reducedMotion={reducedMotion}
              currentAtk={currentAtk}
              combatAtkDelta={
                fieldMonster && combatAtk !== undefined && combatAtk !== null && currentAtk !== null
                  ? combatAtk - currentAtk
                  : 0
              }
              onArtClick={enableArtExpand ? openLightbox : undefined}
              artButtonRef={enableArtExpand ? artTriggerRef : undefined}
            />
          </div>

          {/* Literal GDD details & live field breakdown */}
          <div className="flex flex-col justify-between gap-4 min-w-0 pr-4">
            <div className="space-y-3">
              <div>
                <div className="flex items-center gap-2 text-xs text-[#A8A092]">
                  <ArchetypeCrest archetype={card.archetype} size={14} />
                  <span>{arch.label}</span>
                  <span>·</span>
                  <span className="tabular-nums">Carta #{card.code}</span>
                  {card.isHero && (
                    <>
                      <span>·</span>
                      <span className="text-[#F2B45B] font-semibold">Herói</span>
                    </>
                  )}
                </div>
                <h2 className="font-display text-2xl font-bold text-[#F4EFE4] mt-1">
                  {card.name}
                </h2>
                <div className="flex flex-wrap items-center gap-2 text-xs text-[#C8C0B0] mt-1">
                  <span>{getCardTypeLabel(card)}</span>
                  {monsterClass && (
                    <>
                      <span>·</span>
                      <span>Classe: {monsterClass}</span>
                    </>
                  )}
                  <span>·</span>
                  <span className="inline-flex items-center gap-1" style={{ color: rMeta.color }}>
                    <RaritySealIcon rarity={card.rarity} size={12} />
                    {rMeta.label}
                  </span>
                  {ownedCount !== undefined && (
                    <>
                      <span>·</span>
                      <span className="tabular-nums">
                        Coleção: {ownedCount}/{card.isHero ? 1 : 2}
                      </span>
                    </>
                  )}
                </div>
              </div>

              <div className="border-t border-white/10 pt-3 space-y-2 text-sm text-[#DDD5C6] leading-relaxed">
                {card.triggerText && (
                  <p className="flex items-start gap-2 text-[#F2B45B]">
                    <ResponseReturnArrowIcon size={16} color="#F2B45B" className="shrink-0 mt-0.5" />
                    <span>
                      <strong className="font-semibold">Gatilho:</strong> {card.triggerText}
                    </span>
                  </p>
                )}
                <p>{card.effectText}</p>
                {card.downsideText && (
                  <p className="text-[#D99B8C] text-xs leading-relaxed">
                    <strong>Restrição:</strong> {card.downsideText}
                  </p>
                )}
                {(transformTarget || evolvesFrom || card.growthCounterMax !== undefined) && (
                  <div className="text-xs text-[#C8C0B0] space-y-1 pt-1 border-t border-white/8">
                    {transformTarget && (
                      <p>
                        <strong className="text-[#D2C4D9]">Transforma-se em:</strong> #{transformTarget.code}{' '}
                        {transformTarget.name}
                      </p>
                    )}
                    {evolvesFrom && (
                      <p>
                        <strong className="text-[#D2C4D9]">Forma evoluída de:</strong> #{evolvesFrom.code}{' '}
                        {evolvesFrom.name}
                      </p>
                    )}
                    {card.growthCounterMax !== undefined && (
                      <p>
                        <strong className="text-[#C78BA7]">Marcadores de crescimento:</strong> máx.{' '}
                        {card.growthCounterMax}
                      </p>
                    )}
                  </div>
                )}
                {card.flavorText && (
                  <blockquote className="border-t border-white/8 pt-2.5 mt-2.5 text-xs italic text-[#A9A090] leading-relaxed font-serif">
                    “{card.flavorText}”
                  </blockquote>
                )}
              </div>

              {equipmentMeta && (
                <div
                  data-testid="equipment-ability-meta"
                  data-equipment-kind={equipmentMeta.kind}
                  data-manual-activatable="false"
                  className="border-t border-white/10 pt-3 space-y-1.5 text-xs text-[#C8C0B0]"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="font-semibold uppercase tracking-wider text-[11px] text-[#A8A092]">
                      Comportamento do Equipamento
                    </h3>
                    <span
                      className={`px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider border ${
                        equipmentMeta.kind === 'auto_trigger'
                          ? 'bg-[#2A2218] text-[#F2B45B] border-[#F2B45B]/45'
                          : 'bg-[#1D242B] text-[#B8D2DC] border-[#7FB2C2]/40'
                      }`}
                    >
                      {equipmentMeta.badge}
                    </span>
                  </div>
                  {equipmentContext && (
                    <p>
                      Anexado a:{' '}
                      <strong className="text-[#F4EFE4]">{equipmentContext.hostCardName}</strong>{' '}
                      <span className="text-[#9E9688]">
                        (Col. {equipmentContext.hostCol + 1} ·{' '}
                        {equipmentContext.side === 'player' ? 'Você' : 'Adversário'})
                      </span>
                    </p>
                  )}
                  <p className="text-[#E2DACB] leading-snug">{equipmentMeta.summary}</p>
                  <p className="text-[11px] text-[#ABA394] leading-snug">
                    <strong className="text-[#C8C0B0]">Condição:</strong> {equipmentMeta.condition}
                  </p>
                  <p className="text-[10.5px] text-[#8E877A] italic">
                    Resolução automática — não possui botão de ativação manual nas regras.
                  </p>
                </div>
              )}

              {fieldMonster && (
                <div className="border-t border-white/10 pt-3 space-y-1.5 text-xs text-[#C8C0B0]">
                  <h3 className="font-semibold uppercase tracking-wider text-[11px] text-[#A8A092]">
                    Estado em Campo
                  </h3>
                  <div className="flex items-center gap-3 tabular-nums">
                    <span>ATK Base: <strong className="text-[#F4EFE4]">{card.baseAtk}</strong></span>
                    <span>·</span>
                    <span>ATK Atual: <strong className="text-[#F2B45B]">{currentAtk}</strong></span>
                    {combatAtk !== null && combatAtk !== undefined && combatAtk !== currentAtk && (
                      <>
                        <span>·</span>
                        <span>Em Combate: <strong className="text-[#F2B45B]">{combatAtk}</strong></span>
                      </>
                    )}
                  </div>
                  <p>
                    Situação:{' '}
                    <strong className="text-[#F4EFE4]">
                      {fieldMonster.hasAttackedThisTurn
                        ? 'Já atacou neste turno'
                        : fieldMonster.isReady
                        ? 'Apto a atacar ou sacrificar'
                        : 'Em preparação (precisa sobreviver a 1 turno completo do oponente)'}
                    </strong>
                  </p>
                  {fieldMonster.persistentModifier && (
                    <p>
                      Modificador único:{' '}
                      <strong className="text-[#F2B45B]">
                        {fieldMonster.persistentModifier.label}
                      </strong>
                    </p>
                  )}
                  {fieldMonster.suspendPositiveNextCombat && (
                    <p className="text-[#E58A43]">
                      Bônus positivos de ATK suspensos no próximo combate deste turno.
                    </p>
                  )}
                  {fieldMonster.attachedEquipment.length > 0 && (
                    <div>
                      <span className="text-[#A8A092]">Equipamentos anexados: </span>
                      <span className="text-[#F1EBE0]">
                        {fieldMonster.attachedEquipment.map((eq) => getCard(eq.cardId).name).join(', ')}
                      </span>
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="border-t border-white/10 pt-3 flex items-center justify-between text-[11px] text-[#8E877A]">
              <span>{artSourceLabel}</span>
              <span>Conversão de duplicata: +{card.isHero ? 300 : rMeta.duplicatePoints} Pontos</span>
            </div>
          </div>
        </div>
      </div>

      {/* Expanded full-artwork overlay (Collection only — preserves uncut original aspect ratio) */}
      {enableArtExpand && lightboxPhase !== 'closed' && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Visualização ampliada da ilustração de ${card.name}`}
          data-testid="card-art-lightbox"
          className={`art-lightbox-backdrop fixed inset-0 z-[60] flex items-center justify-center bg-[#050608]/95 p-4 sm:p-6 md:p-10 overflow-y-auto ${
            lightboxPhase === 'closing' ? 'is-closing' : ''
          }`}
          style={{
            backgroundImage:
              'radial-gradient(ellipse at 42% 50%, rgba(26, 29, 36, 0.55) 0%, rgba(5, 6, 8, 0.96) 72%)',
          }}
          onClick={(e) => {
            e.stopPropagation();
            closeLightbox();
          }}
        >
          <button
            ref={lightboxCloseBtnRef}
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              closeLightbox();
            }}
            aria-label="Fechar visualização ampliada"
            className="fixed top-4 right-4 z-[62] flex items-center justify-center w-10 h-10 bg-[#14171D]/95 border border-white/20 text-[#D8D0C2] hover:text-[#F4EFE4] hover:border-[#F2B45B]/70 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#F2B45B] cursor-pointer transition-colors"
          >
            <X size={18} />
          </button>

          <div
            className={`art-lightbox-panel relative my-auto w-full max-w-5xl flex flex-col md:flex-row items-center justify-center gap-6 md:gap-10 ${
              lightboxPhase === 'closing' ? 'is-closing' : ''
            }`}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Full uncut original illustration (object-contain, zero crop, zero distortion) */}
            <div className="relative flex items-center justify-center max-w-full shrink-0">
              {fullArtSrc && !fullArtFailed ? (
                <img
                  src={fullArtSrc}
                  alt={`Ilustração completa da carta ${card.name}`}
                  referrerPolicy="no-referrer"
                  onError={() => setFullArtFailed(true)}
                  className="block w-auto h-auto max-w-[min(88vw,560px)] max-h-[58vh] md:max-h-[84vh] object-contain border border-[#C5B392]/25 bg-[#0A0C0F] shadow-[0_24px_64px_rgba(0,0,0,0.88)] select-none"
                />
              ) : (
                <div className="w-[min(82vw,420px)] aspect-[3/4] max-h-[58vh] md:max-h-[80vh] border border-[#C5B392]/25 bg-[#0A0C0F] shadow-[0_24px_64px_rgba(0,0,0,0.88)] overflow-hidden">
                  <CardArtwork card={card} customArtUrl={customArtUrl} />
                </div>
              )}
            </div>

            {/* Narrative side panel (stacks below on small viewports) */}
            <aside className="w-full max-w-[min(88vw,460px)] md:w-[320px] md:max-w-[320px] shrink-0 text-center md:text-left px-1 sm:px-2">
              <div className="flex items-center justify-center md:justify-start gap-2 text-xs text-[#A8A092]">
                <ArchetypeCrest archetype={card.archetype} size={14} />
                <span>{arch.label}</span>
                <span>·</span>
                <span className="tabular-nums">#{card.code}</span>
                <span>·</span>
                <span className="inline-flex items-center gap-1" style={{ color: rMeta.color }}>
                  <RaritySealIcon rarity={card.rarity} size={11} />
                  {rMeta.label}
                </span>
              </div>

              <h3 className="font-display text-2xl sm:text-[28px] font-bold text-[#F4EFE4] tracking-[0.02em] leading-[1.16] text-balance mt-2">
                {card.name}
              </h3>

              <div className="w-16 h-px mx-auto md:mx-0 my-4 bg-gradient-to-r from-transparent via-[#C5A46D]/65 to-transparent md:from-[#C5A46D]/70 md:via-[#C5A46D]/30 md:to-transparent" />

              {card.flavorText && (
                <blockquote className="font-serif italic text-[17px] sm:text-[19px] leading-[1.65] text-[#E6DEC9] tracking-[0.005em]">
                  “{card.flavorText}”
                </blockquote>
              )}

              <p className="mt-5 text-[11px] text-[#8E877A] tracking-wide">
                {getCardTypeLabel(card)}
                {monsterClass && monsterClass !== getCardTypeLabel(card) ? ` · ${monsterClass}` : ''}
                {card.isHero ? ' · Herói' : ''}
              </p>
            </aside>
          </div>
        </div>
      )}
    </>
  );
};
