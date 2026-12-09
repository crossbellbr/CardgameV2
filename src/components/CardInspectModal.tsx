import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Check, Lock, Sparkles, X } from 'lucide-react';
import {
  ARCHETYPE_META,
  CardDefinition,
  CARDS,
  findCard,
  getCard,
  getCardFullTypeLine,
  getMonsterClass,
  RARITY_META,
} from '../data/cards';
import { BUILTIN_CARD_ART } from '../data/assets';
import {
  ActiveCardFinish,
  CARD_FINISH_META,
  CARD_FINISH_UNLOCK_COST,
  CardFinishId,
  getCardAvailableFinishes,
} from '../data/cardFinishes';
import { extractCardKeywords, type KeywordId } from '../data/glossary';
import { CardCounterGroup, FieldMonster } from '../engine/types';
import { AtkBreakdown, getCurrentAtk } from '../engine/engine';
import { formatCounterGroupLabel, getCounterTypeMeta } from '../engine/counters';
import { soundFx } from '../utils/audio';
import { GameCard } from './GameCard';
import { CardArtwork } from './CardArtwork';
import { ArchetypeCrest, RaritySealIcon, ResponseReturnArrowIcon } from './GameIcons';
import { GlossaryDirectory, KeywordCalloutStack, KeywordText } from './KeywordText';
import { VariantConversionOverlay } from './VariantConversionOverlay';
import { getEquipmentAbilityMeta } from '../vfx/frente2Logic';

interface CardInspectModalProps {
  card: CardDefinition | null;
  fieldMonster?: FieldMonster | null;
  combatAtk?: number | null;
  atkBreakdown?: AtkBreakdown | null;
  fieldCounters?: readonly CardCounterGroup[] | null;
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
  /** Cosmetic UR finish to display on the inspected card ('normal' for AI cards). */
  finishId?: ActiveCardFinish | null;
  /** Enables the VARIANTES panel (Collection & Shop only; MUST stay false for duel opponent cards). */
  enableVariants?: boolean;
  unlockedFinishes?: readonly CardFinishId[];
  selectedFinish?: ActiveCardFinish;
  points?: number;
  onSelectFinish?: (cardId: number, finishId: CardFinishId | 'normal') => void;
  onUnlockFinish?: (cardId: number, finishId: CardFinishId) => { ok: boolean; error?: string };
  reducedMotion?: boolean;
  onClose: () => void;
}

const LIGHTBOX_CLOSE_MS = 165;

export const CardInspectModal: React.FC<CardInspectModalProps> = ({
  card,
  fieldMonster,
  combatAtk,
  atkBreakdown = null,
  fieldCounters = null,
  customArtUrl,
  ownedCount,
  equipmentContext = null,
  enableArtExpand = false,
  finishId = 'normal',
  enableVariants = false,
  unlockedFinishes = [],
  selectedFinish = 'normal',
  points = 0,
  onSelectFinish,
  onUnlockFinish,
  reducedMotion = false,
  onClose,
}) => {
  const [lightboxPhase, setLightboxPhase] = useState<'closed' | 'open' | 'closing'>('closed');
  const [fullArtFailed, setFullArtFailed] = useState(false);
  const [glossaryOpenId, setGlossaryOpenId] = useState<KeywordId | null>(null);
  const [variantsOpen, setVariantsOpen] = useState(false);
  const [previewFinish, setPreviewFinish] = useState<ActiveCardFinish | null>(null);
  const [confirmUnlockFinish, setConfirmUnlockFinish] = useState<CardFinishId | null>(null);
  const [variantError, setVariantError] = useState<string | null>(null);
  const [convertingFinish, setConvertingFinish] = useState<CardFinishId | null>(null);
  const unlockGuardRef = useRef(false);
  const closeTimerRef = useRef<number | null>(null);
  const artTriggerRef = useRef<HTMLButtonElement | null>(null);
  const lightboxCloseBtnRef = useRef<HTMLButtonElement | null>(null);

  const clearCloseTimer = useCallback(() => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }, []);

  // Reset expanded artwork & variant preview state whenever card changes or modal closes
  useEffect(() => {
    clearCloseTimer();
    setLightboxPhase('closed');
    setFullArtFailed(false);
    setGlossaryOpenId(null);
    setVariantsOpen(false);
    setPreviewFinish(null);
    setConfirmUnlockFinish(null);
    setVariantError(null);
    setConvertingFinish(null);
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
        if (convertingFinish) return;
        if (confirmUnlockFinish) {
          setConfirmUnlockFinish(null);
          return;
        }
        if (lightboxPhase !== 'closed') {
          closeLightbox();
          return;
        }
        if (glossaryOpenId) {
          setGlossaryOpenId(null);
          return;
        }
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [card, convertingFinish, confirmUnlockFinish, lightboxPhase, glossaryOpenId, closeLightbox, onClose]);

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
  const cardKeywords = extractCardKeywords(card);
  const artSourceLabel = customArtUrl
    ? 'Arte personalizada (cache local)'
    : BUILTIN_CARD_ART[card.id]
    ? 'Arte pintada integrada'
    : 'Pendente de ilustração (vetorial provisória)';

  const availableFinishes = getCardAvailableFinishes(card.id);
  const canShowVariants = enableVariants && availableFinishes.length > 0;
  const activeDisplayFinish: ActiveCardFinish =
    previewFinish ?? (finishId && finishId !== 'normal' ? finishId : selectedFinish ?? 'normal');
  const ownsCard = ownedCount === undefined ? true : ownedCount >= 1;

  const handleConfirmUnlock = (targetFinish: CardFinishId) => {
    if (!onUnlockFinish || unlockGuardRef.current) return;
    unlockGuardRef.current = true;
    setVariantError(null);
    try {
      const res = onUnlockFinish(card.id, targetFinish);
      if (!res.ok) {
        setVariantError(res.error ?? 'Não foi possível desbloquear esta variante.');
        setConfirmUnlockFinish(null);
        return;
      }
      setConfirmUnlockFinish(null);
      setPreviewFinish(targetFinish);
      setConvertingFinish(targetFinish);
    } finally {
      window.setTimeout(() => {
        unlockGuardRef.current = false;
      }, 220);
    }
  };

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
          className={`relative my-auto w-full ${
            cardKeywords.length > 0 ? 'max-w-4xl lg:grid-cols-[260px_1fr_236px]' : 'max-w-2xl'
          } grid grid-cols-1 md:grid-cols-[260px_1fr] gap-5 bg-[#13161C] border border-white/15 p-6 shadow-2xl`}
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

          {/* Full inspect card (canonical 5:7.1 ratio) + VARIANTES toggle */}
          <div className="w-[260px] mx-auto shrink-0 flex flex-col gap-2.5">
            <div className="w-[260px] aspect-[5/7.1]">
              <GameCard
                card={card}
                size="inspect"
                customArtUrl={customArtUrl}
                finishId={activeDisplayFinish}
                allowLockedFinishPreview={canShowVariants && activeDisplayFinish !== 'normal'}
                reducedMotion={reducedMotion}
                currentAtk={currentAtk}
                combatAtkDelta={
                  fieldMonster && combatAtk !== undefined && combatAtk !== null && currentAtk !== null
                    ? combatAtk - currentAtk
                    : 0
                }
                counterGroups={fieldCounters}
                onArtClick={enableArtExpand ? openLightbox : undefined}
                artButtonRef={enableArtExpand ? artTriggerRef : undefined}
              />
            </div>

            {previewFinish && previewFinish !== selectedFinish && (
              <p className="text-center text-[10.5px] text-[#E6CFA0]">
                Prévia:{' '}
                <strong>
                  {previewFinish === 'normal' ? 'Normal' : CARD_FINISH_META[previewFinish].label}
                </strong>
                {previewFinish !== 'normal' && !unlockedFinishes.includes(previewFinish)
                  ? ' (bloqueada)'
                  : ''}
              </p>
            )}

            {canShowVariants && (
              <button
                type="button"
                data-testid="inspect-variants-toggle"
                onClick={() => {
                  soundFx.play('click');
                  setVariantsOpen((v) => !v);
                  setVariantError(null);
                }}
                className={`w-full inline-flex items-center justify-center gap-2 px-3 py-2 border text-[11px] font-display font-semibold uppercase tracking-[0.16em] transition-colors cursor-pointer ${
                  variantsOpen
                    ? 'bg-[#251D13] border-[#F2C97D] text-[#F5E0B5]'
                    : 'bg-[#171920] border-[#8D7856]/65 text-[#E5D7BC] hover:border-[#F2B45B]'
                }`}
              >
                <Sparkles size={12} className="text-[#F2C97D]" />
                <span>
                  Variantes ({unlockedFinishes.length}/{availableFinishes.length} UR)
                </span>
              </button>
            )}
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
                  <span className="font-medium text-[#E5DEC9]">{getCardFullTypeLine(card, false)}</span>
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
                      <strong className="font-semibold">Gatilho:</strong>{' '}
                      <KeywordText
                        text={card.triggerText}
                        interactive={true}
                        onOpenGlossary={(id) => setGlossaryOpenId(id)}
                      />
                    </span>
                  </p>
                )}
                <p>
                  <KeywordText
                    text={card.effectText}
                    interactive={true}
                    onOpenGlossary={(id) => setGlossaryOpenId(id)}
                  />
                </p>
                {card.downsideText && (
                  <p className="text-[#D99B8C] text-xs leading-relaxed">
                    <strong>Restrição:</strong>{' '}
                    <KeywordText
                      text={card.downsideText}
                      interactive={true}
                      onOpenGlossary={(id) => setGlossaryOpenId(id)}
                    />
                  </p>
                )}
                {(transformTarget || evolvesFrom || (card.counterRules && card.counterRules.length > 0)) && (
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
                    {card.counterRules?.map((rule) => {
                      const meta = getCounterTypeMeta(rule.typeId);
                      return (
                        <p key={rule.typeId}>
                          <strong className="text-[#C78BA7]">{meta.label}:</strong>{' '}
                          {rule.max !== undefined ? `máx. ${rule.max} marcadores` : 'marcadores acumuláveis'}
                        </p>
                      );
                    })}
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

              {fieldCounters && fieldCounters.some((g) => g.count > 0) && (
                <div
                  data-testid="inspect-active-counters"
                  className="border-t border-white/10 pt-3 space-y-1 text-xs text-[#C8C0B0]"
                >
                  <h3 className="font-semibold uppercase tracking-wider text-[11px] text-[#A8A092]">
                    Marcadores em Campo
                  </h3>
                  <div className="space-y-0.5">
                    {fieldCounters
                      .filter((g) => g.count > 0)
                      .map((g) => (
                        <p key={g.typeId} className="text-[#ECE6D8] tabular-nums">
                          {formatCounterGroupLabel(g, card)}
                        </p>
                      ))}
                  </div>
                </div>
              )}

              {fieldMonster && (
                <div className="border-t border-white/10 pt-3 space-y-1.5 text-xs text-[#C8C0B0]">
                  <h3 className="font-semibold uppercase tracking-wider text-[11px] text-[#A8A092]">
                    Estado em Campo & Detalhamento de ATK
                  </h3>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 tabular-nums">
                    <span>ATK Base: <strong className="text-[#F4EFE4]">{atkBreakdown?.baseAtk ?? card.baseAtk}</strong></span>
                    <span>·</span>
                    <span>ATK Atual: <strong className="text-[#F2B45B]">{atkBreakdown?.finalCurrentAtk ?? currentAtk}</strong></span>
                    {combatAtk !== null && combatAtk !== undefined && combatAtk !== (atkBreakdown?.finalCurrentAtk ?? currentAtk) && (
                      <>
                        <span>·</span>
                        <span>ATK de Combate: <strong className="text-[#F2B45B]">{combatAtk}</strong></span>
                      </>
                    )}
                  </div>
                  {(atkBreakdown?.currentClampedMax || atkBreakdown?.combatClampedMax) && (
                    <p className="text-[11px] text-[#E6B87A]">
                      Limite máximo aplicado: ATK limitado a 10 pelos parâmetros oficiais.
                    </p>
                  )}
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
                  {atkBreakdown && (atkBreakdown.normalModifiers.length > 0 || atkBreakdown.combatModifiers.length > 0 || atkBreakdown.situationalCombatBonus !== 0) && (
                    <div data-testid="inspect-atk-breakdown" className="space-y-1 pt-1 border-t border-white/6">
                      {atkBreakdown.normalModifiers.map((mod) => (
                        <div key={mod.id} className="flex items-center justify-between gap-2 text-[11px] tabular-nums">
                          <span className="text-[#D8CFC0] truncate">
                            {mod.sourceName} <span className="text-[#8E877A]">({mod.durationLabel})</span>
                          </span>
                          <span className={mod.value >= 0 ? 'text-[#F2B45B] font-semibold' : 'text-[#E06D58] font-semibold'}>
                            {mod.value >= 0 ? `+${mod.value}` : mod.value} ATK{mod.suppressed ? ' (suspenso)' : ''}
                          </span>
                        </div>
                      ))}
                      {atkBreakdown.combatModifiers.map((mod) => (
                        <div key={mod.id} className="flex items-center justify-between gap-2 text-[11px] tabular-nums">
                          <span className="text-[#C7D7D2] truncate">
                            {mod.sourceName} <span className="text-[#8E877A]">({mod.durationLabel})</span>
                          </span>
                          <span className={mod.value >= 0 ? 'text-[#81A7A0] font-semibold' : 'text-[#E06D58] font-semibold'}>
                            {mod.value >= 0 ? `+${mod.value}` : mod.value} Combate{mod.suppressed ? ' (suspenso)' : ''}
                          </span>
                        </div>
                      ))}
                      {atkBreakdown.situationalCombatBonus !== 0 && (
                        <div className="flex items-center justify-between gap-2 text-[11px] tabular-nums">
                          <span className="text-[#C7D7D2]">Bônus situacional de combate</span>
                          <span className="text-[#81A7A0] font-semibold">
                            {atkBreakdown.situationalCombatBonus >= 0 ? `+${atkBreakdown.situationalCombatBonus}` : atkBreakdown.situationalCombatBonus} Combate
                          </span>
                        </div>
                      )}
                    </div>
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
              {/* Cosmetic UR VARIANTES Panel (§8 & §11) — only for cataloged cards in Collection/Shop */}
              {canShowVariants && variantsOpen && (
                <div
                  data-testid="variants-panel"
                  className="border-t border-[#8D7856]/45 pt-3 space-y-2.5 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-display font-semibold uppercase tracking-[0.16em] text-[11px] text-[#F2D29B] flex items-center gap-1.5">
                      <Sparkles size={12} />
                      <span>Acabamentos Cosméticos (UR)</span>
                    </h3>
                    <span className="text-[10.5px] tabular-nums text-[#B4AA98]">
                      Saldo: <strong className="text-[#F4DDA8]">{points.toLocaleString('pt-BR')} pts</strong>
                    </span>
                  </div>

                  {!ownsCard && (
                    <p className="text-[11px] text-[#D9A99C] bg-[#241615] border border-[#9E5245]/45 px-2.5 py-1.5">
                      Você pode visualizar as prévias abaixo, mas precisa possuir ao menos 1 cópia
                      desta carta na coleção para desbloquear ou equipar variantes UR.
                    </p>
                  )}

                  {variantError && (
                    <p role="alert" className="text-[11px] text-[#F2B8AC] bg-[#2B1615] border border-[#B85746]/60 px-2.5 py-1.5">
                      {variantError}
                    </p>
                  )}

                  <div className="space-y-1.5">
                    {/* Normal finish row */}
                    <div
                      className={`flex items-center justify-between gap-2 p-2 border bg-[#0E1016] ${
                        activeDisplayFinish === 'normal'
                          ? 'border-[#C59B57]/75'
                          : 'border-white/10'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setPreviewFinish('normal')}
                        className="flex items-center gap-2.5 min-w-0 text-left flex-1 cursor-pointer"
                      >
                        <span className="w-6 h-6 shrink-0 border border-white/25 ur-swatch-normal" />
                        <div className="min-w-0">
                          <p className="text-[12px] font-medium text-[#F1EAE0]">Normal</p>
                          <p className="text-[10px] text-[#8F8779] truncate">
                            Acabamento clássico oficial
                          </p>
                        </div>
                      </button>
                      {selectedFinish === 'normal' ? (
                        <span className="inline-flex items-center gap-1 px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-[#9ECFC5]">
                          <Check size={11} />
                          Ativa
                        </span>
                      ) : (
                        <button
                          type="button"
                          data-testid="select-finish-normal"
                          disabled={!onSelectFinish}
                          onClick={() => {
                            soundFx.play('click');
                            onSelectFinish?.(card.id, 'normal');
                            setPreviewFinish('normal');
                          }}
                          className="px-2.5 py-1 bg-[#1B2028] border border-white/18 text-[10.5px] font-medium text-[#ECE4D4] hover:border-[#C59B57] cursor-pointer"
                        >
                          Selecionar
                        </button>
                      )}
                    </div>

                    {/* Cataloged UR finish rows */}
                    {availableFinishes.map((fid) => {
                      const fm = CARD_FINISH_META[fid];
                      const isUnlocked = unlockedFinishes.includes(fid);
                      const isActive = selectedFinish === fid && isUnlocked;
                      const isPreviewed = activeDisplayFinish === fid;
                      const canAfford = points >= CARD_FINISH_UNLOCK_COST;
                      const canUnlock = ownsCard && !isUnlocked && canAfford && Boolean(onUnlockFinish);

                      return (
                        <div
                          key={fid}
                          data-testid={`variant-row-${fid}`}
                          className={`flex flex-wrap items-center justify-between gap-2 p-2 border bg-[#0E1016] ${
                            isPreviewed ? 'border-[#F2C97D]/80' : 'border-white/10'
                          }`}
                        >
                          <button
                            type="button"
                            data-testid={`preview-finish-${fid}`}
                            onClick={() => {
                              soundFx.play('click');
                              setPreviewFinish(fid);
                            }}
                            className="flex items-center gap-2.5 min-w-[165px] text-left flex-1 cursor-pointer"
                          >
                            <span className={`w-6 h-6 shrink-0 border border-white/30 ${fm.swatchClass}`} />
                            <div className="min-w-0">
                              <p className="text-[12px] font-semibold text-[#F4EDE0] flex items-center gap-1.5 whitespace-nowrap">
                                <span>{fm.label}</span>
                                {!isUnlocked && <Lock size={10} className="text-[#9E9482] shrink-0" />}
                              </p>
                              <p className="text-[10px] text-[#9A9182] leading-snug">{fm.tagline}</p>
                            </div>
                          </button>

                          {isUnlocked ? (
                            isActive ? (
                              <span className="inline-flex items-center gap-1 px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-[#F2C97D]">
                                <Check size={11} />
                                Ativa
                              </span>
                            ) : (
                              <button
                                type="button"
                                data-testid={`select-finish-${fid}`}
                                disabled={!onSelectFinish}
                                onClick={() => {
                                  soundFx.play('click');
                                  onSelectFinish?.(card.id, fid);
                                  setPreviewFinish(fid);
                                }}
                                className="px-2.5 py-1 bg-[#221C12] border border-[#C59B57]/75 text-[10.5px] font-semibold text-[#F4DFB4] hover:border-[#F2C97D] cursor-pointer"
                              >
                                Selecionar
                              </button>
                            )
                          ) : (
                            <button
                              type="button"
                              data-testid={`unlock-finish-${fid}`}
                              disabled={!canUnlock}
                              onClick={() => {
                                soundFx.play('click');
                                setPreviewFinish(fid);
                                setVariantError(null);
                                setConfirmUnlockFinish(fid);
                              }}
                              title={
                                !ownsCard
                                  ? 'Requer possuir ao menos 1 cópia desta carta'
                                  : !canAfford
                                  ? `Necessário ${CARD_FINISH_UNLOCK_COST.toLocaleString('pt-BR')} Pontos`
                                  : `Desbloquear ${fm.label}`
                              }
                              className={`px-2.5 py-1 border text-[10.5px] font-semibold tabular-nums transition-colors ${
                                canUnlock
                                  ? 'bg-[#A85E32] border-[#F2B45B] text-[#0D0E11] hover:bg-[#BE6D3C] cursor-pointer'
                                  : 'bg-[#171920] border-white/12 text-[#7B7468] cursor-not-allowed'
                              }`}
                            >
                              Desbloquear (20.000 Pts)
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {/* Confirmation Panel before atomic 20.000-point charge */}
                  {confirmUnlockFinish && (
                    <div
                      data-testid="variant-unlock-confirm"
                      className="p-3 bg-[#19140E] border border-[#F2C97D]/80 space-y-2"
                    >
                      <p className="font-display text-[11px] font-semibold uppercase tracking-[0.16em] text-[#F4D28C]">
                        Confirmar Desbloqueio UR
                      </p>
                      <p className="text-[11.5px] text-[#EDE5D4] leading-snug">
                        Desbloquear <strong>{CARD_FINISH_META[confirmUnlockFinish].label}</strong>{' '}
                        para <strong>{card.name}</strong> por{' '}
                        <strong className="text-[#F4DDA8] tabular-nums">
                          {CARD_FINISH_UNLOCK_COST.toLocaleString('pt-BR')} Pontos
                        </strong>
                        ?
                      </p>
                      <div className="flex items-center justify-between text-[10.5px] tabular-nums text-[#BFB5A2] border-t border-white/10 pt-1.5">
                        <span>Saldo atual: {points.toLocaleString('pt-BR')} pts</span>
                        <span>
                          Após compra:{' '}
                          <strong className="text-[#F4DDA8]">
                            {Math.max(0, points - CARD_FINISH_UNLOCK_COST).toLocaleString('pt-BR')}{' '}
                            pts
                          </strong>
                        </span>
                      </div>
                      <div className="flex items-center justify-end gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => setConfirmUnlockFinish(null)}
                          className="px-3 py-1 bg-[#14171D] border border-white/15 text-[11px] text-[#CFC5B2] cursor-pointer"
                        >
                          Cancelar
                        </button>
                        <button
                          type="button"
                          data-testid="variant-unlock-confirm-btn"
                          onClick={() => handleConfirmUnlock(confirmUnlockFinish)}
                          className="px-3.5 py-1 bg-[#A85E32] border border-[#F2B45B] text-[11px] font-display font-semibold uppercase tracking-wider text-[#0D0E11] hover:bg-[#BE6D3C] cursor-pointer"
                        >
                          Confirmar · 20.000 Pts
                        </button>
                      </div>
                    </div>
                  )}

                  <p className="text-[10px] text-[#8A8274]">
                    Acabamento estritamente cosmético — não altera ATK, raridade ou regras e aplica-se
                    somente às suas cartas.
                  </p>
                </div>
              )}
            </div>

            <div className="border-t border-white/10 pt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-[11px] text-[#8E877A]">
              <span className="whitespace-nowrap">{artSourceLabel}</span>
              <span className="whitespace-nowrap">Conversão de duplicata: +{card.isHero ? 300 : rMeta.duplicatePoints} Pontos</span>
            </div>
          </div>

          {/* Hearthstone-style adjacent keyword explainer callout stack */}
          {cardKeywords.length > 0 && (
            <aside className="md:col-span-2 lg:col-span-1 border-t lg:border-t-0 lg:border-l border-[#C5A46D]/20 pt-3 lg:pt-8 lg:pl-4 space-y-2">
              <div className="flex items-baseline justify-between gap-2">
                <h3 className="text-[10.5px] font-semibold uppercase tracking-[0.12em] text-[#C5A46D] whitespace-nowrap">
                  Palavras-chave ({cardKeywords.length})
                </h3>
              </div>
              <KeywordCalloutStack
                keywords={cardKeywords}
                onOpenGlossary={(id) => setGlossaryOpenId(id)}
              />
            </aside>
          )}
        </div>
      </div>

      {/* Inline Glossary overlay opened from keyword tooltip inside inspection */}
      {glossaryOpenId && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Glossário oficial de palavras-chave"
          className="fixed inset-0 z-[70] flex items-center justify-center bg-[#06070A]/90 p-4"
          onClick={(e) => {
            e.stopPropagation();
            setGlossaryOpenId(null);
          }}
        >
          <div
            className="w-full max-w-3xl max-h-[84vh] flex flex-col bg-[#13161C] border border-[#C5A46D]/45 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-white/12">
              <div>
                <h3 className="font-display text-base font-bold text-[#F6DFB0]">
                  Glossário Oficial — Palavras-chave
                </h3>
                <p className="text-[11px] text-[#9E9687]">
                  Consulte definições curtas, completas, interações e exceções.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setGlossaryOpenId(null)}
                aria-label="Fechar glossário"
                className="p-1.5 text-[#A8A092] hover:text-[#F4EFE4] bg-[#1B1F27] border border-white/12 cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>
            <div className="p-5 overflow-y-auto">
              <GlossaryDirectory initialHighlightId={glossaryOpenId} />
            </div>
          </div>
        </div>
      )}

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
                {getCardFullTypeLine(card, true)}
                {!monsterClass && card.isHero ? ' · Herói' : ''}
              </p>
            </aside>
          </div>
        </div>
      )}
      {/* 2.1s Ceremonial UR Variant Conversion Overlay after atomic 20.000-point unlock */}
      {convertingFinish && (
        <VariantConversionOverlay
          card={card}
          finishId={convertingFinish}
          customArtUrl={customArtUrl}
          reducedMotion={reducedMotion}
          onComplete={() => {
            setConvertingFinish(null);
            setVariantsOpen(true);
          }}
        />
      )}
    </>
  );
};
