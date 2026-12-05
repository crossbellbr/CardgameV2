import React, { useEffect } from 'react';
import { X } from 'lucide-react';
import {
  ARCHETYPE_META,
  CardDefinition,
  getCard,
  getCardTypeLabel,
  getMonsterClass,
  RARITY_META,
} from '../data/cards';
import { BUILTIN_CARD_ART } from '../data/assets';
import { FieldMonster } from '../engine/types';
import { getCurrentAtk } from '../engine/engine';
import { GameCard } from './GameCard';
import { ArchetypeCrest, RaritySealIcon, ResponseReturnArrowIcon } from './GameIcons';

interface CardInspectModalProps {
  card: CardDefinition | null;
  fieldMonster?: FieldMonster | null;
  combatAtk?: number | null;
  customArtUrl?: string;
  ownedCount?: number;
  onClose: () => void;
}

export const CardInspectModal: React.FC<CardInspectModalProps> = ({
  card,
  fieldMonster,
  combatAtk,
  customArtUrl,
  ownedCount,
  onClose,
}) => {
  useEffect(() => {
    if (!card) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [card, onClose]);

  if (!card) return null;

  const arch = ARCHETYPE_META[card.archetype];
  const rMeta = RARITY_META[card.rarity];
  const currentAtk = fieldMonster ? getCurrentAtk(fieldMonster) : card.baseAtk;
  const monsterClass = getMonsterClass(card);
  const artSourceLabel = customArtUrl
    ? 'Arte personalizada (cache local)'
    : BUILTIN_CARD_ART[card.id]
    ? 'Arte pintada integrada'
    : 'Pendente de ilustração (vetorial provisória)';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Inspeção da carta ${card.name}`}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#07080B]/85 p-4"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-2xl grid grid-cols-1 md:grid-cols-[270px_1fr] gap-6 bg-[#13161C] border border-white/15 p-6 shadow-2xl"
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
            currentAtk={currentAtk}
            combatAtkDelta={
              fieldMonster && combatAtk !== undefined && combatAtk !== null && currentAtk !== null
                ? combatAtk - currentAtk
                : 0
            }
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
              {card.flavorText && (
                <blockquote className="border-t border-white/8 pt-2.5 mt-2.5 text-xs italic text-[#A9A090] leading-relaxed font-serif">
                  “{card.flavorText}”
                </blockquote>
              )}
            </div>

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
  );
};
