import React, { useState } from 'react';
import { Check, Shield, Sparkles } from 'lucide-react';
import {
  ARCHETYPE_META,
  DeckDefinition,
  getCard,
  STARTER_DECKS,
} from '../data/cards';
import { GameCard } from './GameCard';
import { ArchetypeCrest, HollowStarEmblem } from './GameIcons';
import { INITIAL_POINTS } from '../utils/storage';

interface StarterOnboardingOverlayProps {
  customArtMap: Record<number, string>;
  onSelectStarter: (starterDeckId: string) => void;
  reducedMotion?: boolean;
}

const SIGNATURE_CARD_BY_DECK: Record<string, number> = {
  'starter-ferruneos': 1,
  'starter-vigilia': 14,
  'starter-orun': 25,
  'starter-errante': 46,
  'starter-miriades': 71,
  'starter-companhia': 78,
  'starter-seiva': 100,
};

const EXPANSION_STARTER_IDS = new Set([
  'starter-miriades',
  'starter-companhia',
  'starter-seiva',
]);

export const StarterOnboardingOverlay: React.FC<StarterOnboardingOverlayProps> = ({
  customArtMap,
  onSelectStarter,
  reducedMotion = false,
}) => {
  const [selectedId, setSelectedId] = useState<string>(STARTER_DECKS[0].id);

  const selectedDeck =
    STARTER_DECKS.find((d) => d.id === selectedId) ?? STARTER_DECKS[0];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#090B0E]/94 p-4 sm:p-6 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="starter-onboarding-title"
      data-testid="starter-onboarding-modal"
    >
      <div className="w-full max-w-6xl rounded-xl border border-[#8A744B]/55 bg-[#12151B] shadow-[0_28px_80px_rgba(0,0,0,0.88)] overflow-hidden">
        {/* Header */}
        <div className="px-6 py-5 border-b border-[#2F3742] bg-gradient-to-b from-[#1A1F28] to-[#12151B]">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-3.5">
                <HollowStarEmblem size={38} className="shrink-0 drop-shadow-[0_4px_12px_rgba(0,0,0,0.8)]" />
                <div>
                  <p className="text-[11px] uppercase tracking-[0.26em] text-[#B89A67] font-semibold">
                    Primeiro Acesso · Estrela Oca
                  </p>
                  <h1
                    id="starter-onboarding-title"
                    className="font-display text-2xl sm:text-3xl font-bold text-[#EFE6D2] tracking-wide mt-0.5"
                  >
                    Escolha seu Deck Inicial de Coleção
                  </h1>
                </div>
              </div>
              <p className="text-sm text-[#B7B0A2] mt-2 max-w-3xl leading-relaxed">
                Somente as cartas do deck escolhido passam a compor sua{' '}
                <span className="text-[#EFE6D2] font-medium">coleção inicial (18 cartas únicas · 30 cópias)</span>.
                Os demais {STARTER_DECKS.length - 1} decks iniciais continuam{' '}
                <span className="text-[#D9B675] font-medium">gratuitos como decks prontos para jogar</span>, mas sem
                conceder propriedade automática de suas cartas no construtor.
              </p>
            </div>
            <div className="shrink-0 rounded-lg border border-[#8A744B]/45 bg-[#181C24] px-3.5 py-2 text-right">
              <div className="text-[10px] uppercase tracking-[0.18em] text-[#9E9689]">
                Bônus inicial
              </div>
              <div className="text-lg font-display font-bold text-[#F2B45B]">
                {INITIAL_POINTS} Pontos
              </div>
              <div className="text-[10px] text-[#9E9689]">
                Abre 1 pacote na loja
              </div>
            </div>
          </div>
        </div>

        {/* Starter Deck cards (4 base + 3 expansion experimental) */}
        <div className="p-5 sm:p-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 max-h-[68vh] overflow-y-auto">
          {STARTER_DECKS.map((deck: DeckDefinition) => {
            const isSelected = deck.id === selectedId;
            const meta = ARCHETYPE_META[deck.archetypeFocus];
            const sigId = SIGNATURE_CARD_BY_DECK[deck.id] ?? deck.cards[0];
            const sigCard = getCard(sigId);
            const uniqueCount = new Set(deck.cards).size;
            const heroCard = deck.cards
              .map((id) => getCard(id))
              .find((c) => c.isHero);

            return (
              <button
                key={deck.id}
                type="button"
                onClick={() => setSelectedId(deck.id)}
                aria-pressed={isSelected}
                data-testid={`onboarding-deck-${deck.id}`}
                className={`group text-left rounded-xl border transition-all p-3.5 flex flex-col gap-3 cursor-pointer ${
                  isSelected
                    ? 'border-[#F2B45B] bg-[#1C2029] shadow-[0_0_0_1px_rgba(242,180,91,0.5),0_14px_34px_rgba(0,0,0,0.65)]'
                    : 'border-[#2D3440] bg-[#151920] hover:border-[#6E5C3E] hover:bg-[#191E26]'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <div
                      className="w-7 h-7 rounded-md flex items-center justify-center shrink-0 border"
                      style={{
                        borderColor: `${meta.light}66`,
                        backgroundColor: `${meta.primary}26`,
                      }}
                    >
                      <ArchetypeCrest archetype={deck.archetypeFocus} size={16} />
                    </div>
                    <div className="min-w-0">
                      <div className="text-[10px] uppercase tracking-[0.14em] text-[#A89E8E] leading-none mb-0.5 flex items-center gap-1.5">
                        <span>{meta.shortLabel}</span>
                        {EXPANSION_STARTER_IDS.has(deck.id) && (
                          <span className="text-[8.5px] text-[#D2C4D9] font-semibold">
                            · Expansão
                          </span>
                        )}
                      </div>
                      <h2 className="font-display text-[13px] font-bold text-[#EFE6D2] leading-tight">
                        {deck.name}
                      </h2>
                    </div>
                  </div>
                  <span
                    className={`w-5 h-5 rounded-full flex items-center justify-center border shrink-0 transition-colors ${
                      isSelected
                        ? 'border-[#F2B45B] bg-[#F2B45B] text-[#111318]'
                        : 'border-[#454E5E] text-transparent'
                    }`}
                    aria-hidden="true"
                  >
                    <Check className="w-3.5 h-3.5 stroke-[2.8]" />
                  </span>
                </div>

                {/* Signature card preview in canonical 5:7.1 ratio */}
                <div className="w-[164px] aspect-[5/7.1] mx-auto pointer-events-none">
                  <GameCard
                    card={sigCard}
                    size="grid"
                    customArtUrl={customArtMap[sigCard.id]}
                    reducedMotion={reducedMotion}
                    className="w-full h-full"
                  />
                </div>

                <p className="text-[12px] text-[#C5BEB0] leading-snug line-clamp-3 flex-1">
                  {deck.description}
                </p>

                <div className="pt-2 border-t border-[#2A313C] flex items-center justify-between text-[11px] text-[#A9A090]">
                  <span className="flex items-center gap-1">
                    <Shield className="w-3.5 h-3.5 text-[#C8A46B]" />
                    {uniqueCount} únicas · 30 cópias
                  </span>
                  <span className="text-[#D9B675] font-medium truncate max-w-[110px]">
                    {heroCard ? 'Com Herói' : 'Sem Herói'}
                  </span>
                </div>
              </button>
            );
          })}
        </div>

        {/* Footer confirmation */}
        <div className="px-6 py-4 border-t border-[#2F3742] bg-[#0F1217] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs text-[#B7B0A2]">
            <Sparkles className="w-4 h-4 text-[#D9B675] shrink-0" />
            <span>
              Selecionado:{' '}
              <strong className="text-[#EFE6D2]">{selectedDeck.name}</strong> — suas 18 cartas
              únicas serão desbloqueadas imediatamente.
            </span>
          </div>
          <button
            type="button"
            onClick={() => onSelectStarter(selectedDeck.id)}
            data-testid="confirm-starter-btn"
            className="px-6 py-2.5 rounded-lg bg-gradient-to-b from-[#D9B675] to-[#A77D3B] text-[#111318] font-display font-bold text-sm tracking-wide uppercase shadow-[0_6px_22px_rgba(217,182,117,0.28)] hover:brightness-110 active:scale-[0.99] transition cursor-pointer"
          >
            Confirmar Deck Inicial
          </button>
        </div>
      </div>
    </div>
  );
};
