import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, FastForward, PackageOpen, Sparkles } from 'lucide-react';
import { CardDefinition, getCard, Rarity, RARITY_META } from '../data/cards';
import { PACK_SPECS, PackOpenResult, PackSpec, PackType } from '../engine/economy';
import { PackTransactionLog } from '../utils/storage';
import { CardBack, GameCard } from './GameCard';
import { ArchetypeCrest, PointsCoinIcon, RaritySealIcon } from './GameIcons';
import { CardInspectModal } from './CardInspectModal';
import { soundFx } from '../utils/audio';

interface PacksViewProps {
  points: number;
  collection: Record<number, number>;
  packHistory: PackTransactionLog[];
  customArtMap: Record<number, string>;
  reducedMotion?: boolean;
  onPurchasePack: (packType: PackType) => PackOpenResult | null;
  onBack: () => void;
}

const RARITY_RANK: Record<Rarity, number> = {
  common: 0,
  uncommon: 1,
  rare: 2,
  epic: 3,
  legendary: 4,
};

interface BoosterTheme {
  accent: string;
  bodyBg: string;
  foilEdge: string;
  sealColor: string;
  stripeColor: string;
  tagline: string;
  emblemTint: string;
}

const BOOSTER_THEMES: Record<PackType, BoosterTheme> = {
  general: {
    accent: '#F2D399',
    bodyBg: 'linear-gradient(160deg, #1E1A15 0%, #111318 48%, #1C1611 100%)',
    foilEdge: '#8A7348',
    sealColor: '#D6B676',
    stripeColor: 'rgba(214, 182, 118, 0.22)',
    tagline: 'Catálogo Completo · 01–126',
    emblemTint: '#E5CA90',
  },
  independent: {
    accent: '#E6DFD1',
    bodyBg: 'linear-gradient(160deg, #21252B 0%, #12151A 52%, #1E2024 100%)',
    foilEdge: '#7D8489',
    sealColor: '#D6C9A7',
    stripeColor: 'rgba(214, 201, 167, 0.2)',
    tagline: 'Fronteira & Relíquias',
    emblemTint: '#D6C9A7',
  },
  ferruneos: {
    accent: '#F2B45B',
    bodyBg: 'linear-gradient(160deg, #2B1E17 0%, #15181D 48%, #261912 100%)',
    foilEdge: '#A85E32',
    sealColor: '#F2B45B',
    stripeColor: 'rgba(242, 180, 91, 0.22)',
    tagline: 'Forjadores do Impossível',
    emblemTint: '#F2B45B',
  },
  vigilia: {
    accent: '#F09075',
    bodyBg: 'linear-gradient(160deg, #2B1718 0%, #171317 50%, #241512 100%)',
    foilEdge: '#9E3D2E',
    sealColor: '#E58A43',
    stripeColor: 'rgba(229, 138, 67, 0.22)',
    tagline: 'Herdeiros das Cinzas',
    emblemTint: '#E58A43',
  },
  orun: {
    accent: '#9AC9C0',
    bodyBg: 'linear-gradient(160deg, #162228 0%, #10161B 50%, #172025 100%)',
    foilEdge: '#4F726C',
    sealColor: '#81A7A0',
    stripeColor: 'rgba(129, 167, 160, 0.22)',
    tagline: 'Ecos da Primeira Era',
    emblemTint: '#81A7A0',
  },
  miriades: {
    accent: '#D2C4D9',
    bodyBg: 'linear-gradient(160deg, #2B2233 0%, #141219 50%, #231C2A 100%)',
    foilEdge: '#6E5880',
    sealColor: '#D2C4D9',
    stripeColor: 'rgba(210, 196, 217, 0.22)',
    tagline: 'Povos de Muitas Formas',
    emblemTint: '#D2C4D9',
  },
  companhia: {
    accent: '#C99B59',
    bodyBg: 'linear-gradient(160deg, #1E2F2E 0%, #151415 50%, #27201A 100%)',
    foilEdge: '#365B59',
    sealColor: '#C99B59',
    stripeColor: 'rgba(201, 155, 89, 0.22)',
    tagline: 'Guardiões do Vínculo',
    emblemTint: '#C99B59',
  },
  seiva: {
    accent: '#D9A5BE',
    bodyBg: 'linear-gradient(160deg, #1C2E22 0%, #111814 50%, #241C21 100%)',
    foilEdge: '#4A7358',
    sealColor: '#C78BA7',
    stripeColor: 'rgba(199, 139, 167, 0.22)',
    tagline: 'Guardiões do Florescimento',
    emblemTint: '#C78BA7',
  },
};

type RevealPhase = 'idle' | 'sealed' | 'tearing' | 'revealing' | 'summary';

/** Physical dark-fantasy sealed foil/parchment booster pouch component. */
const PhysicalBoosterPouch: React.FC<{
  spec: PackSpec;
  size?: 'shelf' | 'spotlight';
  active?: boolean;
  tearing?: boolean;
  affordable?: boolean;
}> = ({ spec, size = 'shelf', active = false, tearing = false, affordable = true }) => {
  const theme = BOOSTER_THEMES[spec.type];
  const isSpot = size === 'spotlight';

  return (
    <div
      className={`relative mx-auto select-none transition-transform duration-200 ${
        isSpot
          ? 'w-[196px] h-[290px]'
          : `w-full max-w-[144px] aspect-[5/7.4] ${active ? '-translate-y-1' : 'group-hover:-translate-y-0.5'}`
      } ${!affordable && !isSpot ? 'opacity-60 saturate-50' : ''}`}
    >
      {/* Top crimped foil flap (tears away during opening!) */}
      <div
        className={`relative z-20 w-full ${isSpot ? 'h-[30px]' : 'h-[18px]'} border-x border-t overflow-hidden ${
          tearing ? 'anim-pack-tear-top' : ''
        }`}
        style={{
          borderColor: active || isSpot ? theme.sealColor : theme.foilEdge,
          background: `repeating-linear-gradient(90deg, rgba(0,0,0,0.42) 0px, rgba(0,0,0,0.42) 2px, rgba(255,255,255,0.08) 2px, rgba(255,255,255,0.08) 4px), linear-gradient(180deg, ${theme.foilEdge} 0%, #191B20 100%)`,
          boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.22)',
        }}
      >
        {/* Subtle tear notch indicator */}
        <div
          className="absolute bottom-0 inset-x-0 h-[1px]"
          style={{
            backgroundImage: `repeating-linear-gradient(90deg, ${theme.sealColor} 0 4px, transparent 4px 8px)`,
            opacity: 0.7,
          }}
        />
      </div>

      {/* Main sealed booster body */}
      <div
        className={`relative z-10 w-full ${
          isSpot ? 'h-[234px]' : 'h-[calc(100%-34px)]'
        } border-x overflow-hidden flex flex-col justify-between ${
          tearing ? 'anim-pack-body-open' : ''
        }`}
        style={{
          borderColor: active || isSpot ? theme.sealColor : theme.foilEdge,
          background: theme.bodyBg,
          boxShadow:
            active || isSpot
              ? `inset 0 0 24px rgba(0,0,0,0.65), 0 14px 28px rgba(0,0,0,0.68), 0 0 18px ${theme.stripeColor}`
              : 'inset 0 0 18px rgba(0,0,0,0.6), 0 8px 18px rgba(0,0,0,0.52)',
        }}
      >
        {/* Vertical foil crease reflection simulating physical pouch curvature */}
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              'linear-gradient(90deg, rgba(0,0,0,0.38) 0%, rgba(255,255,255,0.06) 14%, rgba(0,0,0,0.05) 36%, rgba(255,255,255,0.09) 50%, rgba(0,0,0,0.08) 64%, rgba(255,255,255,0.05) 86%, rgba(0,0,0,0.42) 100%)',
          }}
        />

        {/* Engraved geometric border lines */}
        <svg
          viewBox="0 0 120 160"
          preserveAspectRatio="none"
          className="absolute inset-0 w-full h-full pointer-events-none opacity-65"
          aria-hidden="true"
        >
          <rect
            x="6"
            y="6"
            width="108"
            height="148"
            fill="none"
            stroke={theme.sealColor}
            strokeWidth="0.9"
            strokeOpacity="0.45"
          />
          <path
            d="M6 20 L18 6 M114 20 L102 6 M6 140 L18 154 M114 140 L102 154"
            stroke={theme.sealColor}
            strokeWidth="0.9"
            strokeOpacity="0.55"
          />
          <line
            x1="14"
            y1="30"
            x2="106"
            y2="30"
            stroke={theme.sealColor}
            strokeWidth="0.6"
            strokeOpacity="0.35"
          />
          <line
            x1="14"
            y1="130"
            x2="106"
            y2="130"
            stroke={theme.sealColor}
            strokeWidth="0.6"
            strokeOpacity="0.35"
          />
        </svg>

        {/* Top micro label */}
        <div className={`relative z-10 text-center ${isSpot ? 'pt-3 px-3' : 'pt-2 px-1.5'}`}>
          <span
            className={`font-display uppercase tracking-[0.2em] block ${
              isSpot ? 'text-[9px]' : 'text-[6.5px]'
            }`}
            style={{ color: theme.sealColor }}
          >
            Estrela Oca
          </span>
        </div>

        {/* Center wax/metal crest emblem */}
        <div className="relative z-10 flex flex-col items-center justify-center px-2">
          <div
            className={`flex items-center justify-center border rotate-45 ${
              isSpot ? 'w-[74px] h-[74px]' : 'w-[44px] h-[44px]'
            }`}
            style={{
              borderColor: theme.sealColor,
              background:
                'radial-gradient(circle, rgba(255,255,255,0.08) 0%, rgba(10,12,16,0.88) 72%)',
              boxShadow: `0 0 18px ${theme.stripeColor}`,
            }}
          >
            <div className="-rotate-45">
              <ArchetypeCrest
                archetype={spec.archetype ?? 'independent'}
                size={isSpot ? 38 : 22}
              />
            </div>
          </div>

          <h3
            className={`font-display font-bold text-center leading-tight mt-3 ${
              isSpot ? 'text-base' : 'text-[10.5px]'
            }`}
            style={{ color: theme.accent }}
          >
            {spec.name.replace('Pacote ', '')}
          </h3>
          {isSpot && (
            <p className="text-[10px] text-[#BFB6A6] text-center mt-1 tracking-wide">
              {theme.tagline}
            </p>
          )}
        </div>

        {/* Bottom foil seal footer */}
        <div className={`relative z-10 text-center ${isSpot ? 'pb-3 px-3' : 'pb-1.5 px-1.5'}`}>
          <span
            className={`uppercase tracking-[0.14em] font-semibold tabular-nums text-[#C8C0B0] ${
              isSpot ? 'text-[9.5px]' : 'text-[7px]'
            }`}
          >
            4 Cartas · Selado
          </span>
        </div>
      </div>

      {/* Bottom crimped foil edge */}
      <div
        className={`relative z-10 w-full ${isSpot ? 'h-[26px]' : 'h-[16px]'} border-x border-b overflow-hidden`}
        style={{
          borderColor: active || isSpot ? theme.sealColor : theme.foilEdge,
          background: `repeating-linear-gradient(90deg, rgba(0,0,0,0.42) 0px, rgba(0,0,0,0.42) 2px, rgba(255,255,255,0.08) 2px, rgba(255,255,255,0.08) 4px), linear-gradient(0deg, ${theme.foilEdge} 0%, #14161B 100%)`,
          boxShadow: 'inset 0 -1px 0 rgba(0,0,0,0.65)',
        }}
      />
    </div>
  );
};

export const PacksView: React.FC<PacksViewProps> = ({
  points,
  collection,
  packHistory,
  customArtMap,
  reducedMotion = false,
  onPurchasePack,
  onBack,
}) => {
  const [selectedPack, setSelectedPack] = useState<PackSpec>(PACK_SPECS[0]);
  const [activeResult, setActiveResult] = useState<PackOpenResult | null>(null);
  const [revealPhase, setRevealPhase] = useState<RevealPhase>('idle');
  const [revealedCount, setRevealedCount] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [inspectCard, setInspectCard] = useState<CardDefinition | null>(null);
  const openingRef = useRef(false);
  const timerRef = useRef<number | null>(null);

  const clearPendingTimer = () => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  useEffect(() => () => clearPendingTimer(), []);

  const canAfford = points >= selectedPack.price;
  const isBusy = revealPhase === 'sealed' || revealPhase === 'tearing';

  // Determine highest-rarity card(s) pulled for special spotlight (handles ties coherently!)
  const highestRarityIndices = useMemo(() => {
    if (!activeResult) return new Set<number>();
    let bestRank = -1;
    for (const item of activeResult.cards) {
      const rank = RARITY_RANK[getCard(item.cardId).rarity];
      if (rank > bestRank) bestRank = rank;
    }
    const set = new Set<number>();
    // Only spotlight when at least Uncommon+ (or all tied high rarity)
    if (bestRank >= 1) {
      activeResult.cards.forEach((item, idx) => {
        if (RARITY_RANK[getCard(item.cardId).rarity] === bestRank) set.add(idx);
      });
    }
    return set;
  }, [activeResult]);

  const highestRarityLabel = useMemo(() => {
    if (!activeResult || highestRarityIndices.size === 0) return null;
    const firstIdx = Array.from(highestRarityIndices)[0];
    const r = getCard(activeResult.cards[firstIdx].cardId).rarity;
    return {
      rarity: r,
      label: RARITY_META[r].label,
      color: RARITY_META[r].color,
      count: highestRarityIndices.size,
    };
  }, [activeResult, highestRarityIndices]);

  // Execute atomic purchase ONCE, then play sequential physical opening
  const handleBuyAndOpen = () => {
    if (openingRef.current || isBusy) return;
    if (!canAfford) {
      setErrorMsg(`Pontos insuficientes. Faltam ${selectedPack.price - points} Pontos.`);
      return;
    }
    openingRef.current = true;
    clearPendingTimer();
    setErrorMsg(null);

    const res = onPurchasePack(selectedPack.type);
    if (!res) {
      setErrorMsg('Não foi possível concluir a abertura do pacote.');
      openingRef.current = false;
      return;
    }

    soundFx.play('pack');
    setActiveResult(res);

    if (reducedMotion) {
      setRevealedCount(res.cards.length);
      setRevealPhase('summary');
      timerRef.current = window.setTimeout(() => {
        openingRef.current = false;
      }, 280);
      return;
    }

    // Step 1: tear open the sealed physical booster
    setRevealedCount(0);
    setRevealPhase('tearing');
    timerRef.current = window.setTimeout(() => {
      setRevealPhase('revealing');
      setRevealedCount(1);
      openingRef.current = false;
    }, 520);
  };

  const handleRevealNext = () => {
    if (!activeResult) return;
    clearPendingTimer();
    if (revealedCount < activeResult.cards.length) {
      const next = revealedCount + 1;
      setRevealedCount(next);
      soundFx.play('summon');
      if (next >= activeResult.cards.length) {
        timerRef.current = window.setTimeout(() => {
          setRevealPhase('summary');
        }, 360);
      }
    } else {
      setRevealPhase('summary');
    }
  };

  const handleSkipAnimation = () => {
    if (!activeResult) return;
    clearPendingTimer();
    openingRef.current = false;
    setRevealedCount(activeResult.cards.length);
    setRevealPhase('summary');
  };

  const handleCloseStage = () => {
    clearPendingTimer();
    openingRef.current = false;
    setActiveResult(null);
    setRevealPhase('idle');
    setRevealedCount(0);
  };

  const openedSpec = activeResult
    ? PACK_SPECS.find((s) => s.type === activeResult.packType) ?? selectedPack
    : selectedPack;

  return (
    <div className="min-h-screen w-full bg-[#0D0E11] text-[#ECE6D8] flex flex-col">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 px-6 py-4 border-b border-white/10 bg-[#12151A]">
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-2 px-3 py-1.5 bg-[#1B1F26] hover:bg-[#252A33] border border-white/15 text-sm cursor-pointer"
          >
            <ArrowLeft size={15} />
            <span>Menu</span>
          </button>
          <div>
            <h1 className="font-display text-xl font-bold text-[#F4EFE4]">Pacotes de Cartas</h1>
            <p className="text-xs text-[#9C9588]">
              4 cartas por booster selado · Probabilidades exatas antes da compra · Duplicatas excedentes viram Pontos
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 px-4 py-2 bg-[#1A1610] border border-[#F2B45B]/45 tabular-nums">
          <PointsCoinIcon size={18} />
          <span className="text-lg font-bold text-[#F2B45B]" data-testid="points-balance">
            {points}
          </span>
          <span className="text-xs text-[#C8C0B0]">Pontos</span>
        </div>
      </div>

      <div className="flex-1 max-w-7xl w-full mx-auto p-6 space-y-7">
        {/* Physical Booster Shelf */}
        <section
          aria-label="Seleção de pacotes selados"
          className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4"
        >
          {PACK_SPECS.map((spec) => {
            const active = selectedPack.type === spec.type;
            const theme = BOOSTER_THEMES[spec.type];
            const affordable = points >= spec.price;
            return (
              <button
                key={spec.type}
                type="button"
                data-pack-type={spec.type}
                onClick={() => {
                  setSelectedPack(spec);
                  setErrorMsg(null);
                }}
                className={`group p-3.5 text-left border transition-colors cursor-pointer flex flex-col justify-between gap-3 ${
                  active
                    ? 'bg-[#191D25] border-[#F2B45B]'
                    : 'bg-[#12151B] border-white/10 hover:border-white/28'
                }`}
              >
                <PhysicalBoosterPouch
                  spec={spec}
                  size="shelf"
                  active={active}
                  affordable={affordable}
                />

                <div className="space-y-1">
                  <h2
                    className="font-display text-xs font-bold leading-snug text-center"
                    style={{ color: active ? theme.accent : '#F4EFE4' }}
                  >
                    {spec.name}
                  </h2>
                  <div className="pt-1.5 border-t border-white/10 flex items-center justify-between tabular-nums">
                    <span
                      className={`inline-flex items-center gap-1 text-xs font-bold ${
                        affordable ? 'text-[#F2B45B]' : 'text-[#8C8578]'
                      }`}
                    >
                      <PointsCoinIcon size={13} color={affordable ? '#F2B45B' : '#8C8578'} />
                      {spec.price}
                    </span>
                    <span className="text-[10px] text-[#9C9588]">
                      {affordable ? 'Disponível' : 'Insuficiente'}
                    </span>
                  </div>
                </div>
              </button>
            );
          })}
        </section>

        {/* Active Opening / Reveal Stage (Sequential physical booster opening) */}
        {activeResult && revealPhase !== 'idle' && (
          <section
            data-testid="pack-reveal-stage"
            data-reveal-phase={revealPhase}
            className="bg-[#11151C] border border-[#F2B45B]/55 p-6 space-y-5 shadow-2xl"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
              <div>
                <h2 className="font-display text-lg font-bold text-[#F2B45B]">
                  {revealPhase === 'tearing'
                    ? `Rompendo selo — ${openedSpec.name}`
                    : revealPhase === 'revealing'
                    ? `Revelando cartas (${revealedCount}/4)`
                    : `Resumo da Abertura — ${openedSpec.name}`}
                </h2>
                <p className="text-xs text-[#BEB6A7] tabular-nums">
                  Compra confirmada: -{activeResult.pricePaid} Pontos
                  {revealPhase === 'summary' && (
                    <>
                      {' '}
                      · Conversões: +{activeResult.totalConvertedPoints} Pontos · Saldo atual:{' '}
                      {activeResult.nextPoints} Pontos
                    </>
                  )}
                </p>
              </div>

              <div className="flex items-center gap-2">
                {revealPhase !== 'summary' && (
                  <button
                    type="button"
                    data-testid="skip-pack-animation-btn"
                    onClick={handleSkipAnimation}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs bg-[#1E232D] hover:bg-[#2A3140] border border-white/20 text-[#ECE6D8] cursor-pointer"
                  >
                    <FastForward size={13} />
                    <span>Pular animação</span>
                  </button>
                )}
                {revealPhase === 'summary' && (
                  <>
                    <button
                      type="button"
                      disabled={points < selectedPack.price || isBusy}
                      onClick={handleBuyAndOpen}
                      className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold border ${
                        points >= selectedPack.price && !isBusy
                          ? 'bg-[#B36634] hover:bg-[#C6743E] border-[#F2B45B]/80 text-[#0D0E11] cursor-pointer'
                          : 'bg-[#1D2026] border-white/10 text-[#6F6A62] cursor-not-allowed'
                      }`}
                    >
                      <PackageOpen size={13} />
                      <span>Abrir outro ({selectedPack.price} Pts)</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleCloseStage}
                      className="px-3 py-1.5 text-xs bg-[#1C212A] hover:bg-[#252B36] border border-white/15 cursor-pointer"
                    >
                      Fechar
                    </button>
                  </>
                )}
              </div>
            </div>

            {revealPhase === 'tearing' ? (
              <div className="py-8 flex flex-col items-center justify-center gap-4">
                <PhysicalBoosterPouch spec={openedSpec} size="spotlight" active tearing />
                <p className="text-xs text-[#D6C9A7] tracking-wider uppercase font-display">
                  Selo rompido...
                </p>
              </div>
            ) : (
              <>
                {revealPhase === 'summary' && highestRarityLabel && (
                  <div
                    className="flex items-center justify-center gap-2 py-1.5 px-3 bg-[#171A21] border text-xs"
                    style={{
                      borderColor: `${highestRarityLabel.color}70`,
                      color: highestRarityLabel.color,
                    }}
                  >
                    <Sparkles size={13} />
                    <span>
                      Destaque do pacote:{' '}
                      <strong>
                        {highestRarityLabel.count > 1
                          ? `${highestRarityLabel.count} cartas de raridade ${highestRarityLabel.label}`
                          : `Raridade ${highestRarityLabel.label}`}
                      </strong>
                    </span>
                  </div>
                )}

                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 max-w-[820px] mx-auto items-start">
                  {activeResult.cards.map((item, idx) => {
                    const card = getCard(item.cardId);
                    const isRevealed = idx < revealedCount || revealPhase === 'summary';
                    const isNextToFlip = revealPhase === 'revealing' && idx === revealedCount;
                    const isSpotlight =
                      isRevealed &&
                      highestRarityIndices.has(idx) &&
                      (revealPhase === 'summary' || idx === revealedCount - 1);
                    const rMeta = RARITY_META[card.rarity];

                    return (
                      <div key={`${activeResult.transactionId}-${idx}`} className="space-y-1.5">
                        <div
                          className={`aspect-[5/7.1] w-full max-w-[186px] mx-auto relative ${
                            isRevealed ? 'anim-pack-reveal' : ''
                          }`}
                          style={
                            isSpotlight
                              ? {
                                  boxShadow: `0 0 24px ${rMeta.color}48`,
                                }
                              : undefined
                          }
                        >
                          {isRevealed &&
                            (card.rarity === 'rare' ||
                              card.rarity === 'epic' ||
                              card.rarity === 'legendary') && (
                              <div
                                aria-hidden="true"
                                className={`pack-reveal-halo pack-reveal-halo-${card.rarity}`}
                              />
                            )}
                          {isRevealed ? (
                            <div className="relative z-10 w-full h-full">
                              <GameCard
                                card={card}
                                size="grid"
                                customArtUrl={customArtMap[card.id]}
                                reducedMotion={reducedMotion}
                                onClick={() => setInspectCard(card)}
                              />
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={handleRevealNext}
                              data-testid={`reveal-slot-${idx}`}
                              className={`w-full h-full block p-0 border-0 bg-transparent cursor-pointer transition-transform ${
                                isNextToFlip
                                  ? 'ring-2 ring-[#F2B45B] hover:-translate-y-1'
                                  : 'opacity-70 hover:opacity-90'
                              }`}
                              aria-label={`Revelar carta ${idx + 1} de 4`}
                            >
                              <CardBack
                                label={isNextToFlip ? `Revelar ${idx + 1}/4` : `Carta ${idx + 1}`}
                              />
                            </button>
                          )}
                        </div>

                        <div className="text-center text-xs tabular-nums space-y-0.5 min-h-[34px]">
                          {isRevealed ? (
                            <>
                              <p className="text-[#9C9588] text-[10px]">
                                {item.slotLabel}
                                {isSpotlight && (
                                  <span style={{ color: rMeta.color }}> · Destaque</span>
                                )}
                              </p>
                              {item.isDuplicate ? (
                                <p className="font-semibold text-[#F2B45B]">
                                  Duplicata · +{item.convertedPoints} Pontos
                                </p>
                              ) : item.isNew ? (
                                <p className="font-semibold text-[#81A7A0]">
                                  Nova ({item.newOwnedCount}/{card.isHero ? 1 : 2})
                                </p>
                              ) : (
                                <p className="text-[#ECE6D8]">
                                  Cópia {item.newOwnedCount}/{card.isHero ? 1 : 2}
                                </p>
                              )}
                            </>
                          ) : (
                            <p className="text-[10px] text-[#7D766A]">
                              {isNextToFlip ? 'Clique para revelar' : 'Aguardando...'}
                            </p>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {revealPhase === 'revealing' && revealedCount < activeResult.cards.length && (
                  <div className="flex justify-center pt-1">
                    <button
                      type="button"
                      data-testid="reveal-next-card-btn"
                      onClick={handleRevealNext}
                      className="px-6 py-2.5 bg-[#B36634] hover:bg-[#C6743E] border border-[#F2B45B]/80 text-[#0D0E11] font-display font-bold text-xs uppercase tracking-wider cursor-pointer"
                    >
                      Revelar próxima carta ({revealedCount + 1}/4)
                    </button>
                  </div>
                )}
              </>
            )}
          </section>
        )}

        {/* Active Pack Spotlight + Mandatory Pre-Purchase Probability Table */}
        <section className="grid grid-cols-1 lg:grid-cols-[230px_1fr_1fr] gap-6 bg-[#13161C] border border-white/12 p-6 items-center">
          <div className="flex flex-col items-center justify-center">
            <PhysicalBoosterPouch
              spec={selectedPack}
              size="spotlight"
              active
              affordable={canAfford}
            />
          </div>

          <div className="space-y-4 flex flex-col justify-between h-full">
            <div className="space-y-2">
              <div className="flex items-center gap-2 text-xs text-[#A8A092]">
                <ArchetypeCrest archetype={selectedPack.archetype ?? 'independent'} size={16} />
                <span>{selectedPack.composition}</span>
              </div>
              <h2
                className="font-display text-2xl font-bold"
                style={{ color: BOOSTER_THEMES[selectedPack.type].accent }}
              >
                {selectedPack.name}
              </h2>
              <p className="text-sm text-[#CEC6B6] leading-relaxed">{selectedPack.description}</p>
              <p className="text-xs text-[#9C9588] leading-relaxed">
                Limites da coleção: até 2 cópias por carta comum/mágica/resposta e até 1 cópia por Herói. Cópias excedentes convertem na hora: Comum +15 · Incomum +25 · Rara +50 · Épica +90 · Lendária +150 · Herói +300 Pontos.
              </p>
              {selectedPack.poolNote && (
                <p className="text-xs text-[#81A7A0] leading-relaxed pt-1">
                  {selectedPack.poolNote}
                </p>
              )}
            </div>

            <div className="space-y-2 pt-3 border-t border-white/10">
              {errorMsg && <p className="text-xs text-[#E06D58]">{errorMsg}</p>}
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  data-testid="open-pack-button"
                  disabled={!canAfford || isBusy}
                  onClick={handleBuyAndOpen}
                  className={`inline-flex items-center gap-2 px-5 py-3 font-display font-bold text-sm uppercase tracking-wider border transition-colors ${
                    canAfford && !isBusy
                      ? 'bg-[#B36634] hover:bg-[#C6743E] border-[#F2B45B]/80 text-[#0D0E11] cursor-pointer'
                      : 'bg-[#1D2026] border-white/10 text-[#6F6A62] cursor-not-allowed'
                  }`}
                >
                  <PackageOpen size={17} />
                  <span>
                    {isBusy
                      ? 'Abrindo...'
                      : `Abrir Booster (${selectedPack.price} Pts)`}
                  </span>
                </button>
                <span className="text-xs text-[#9C9588] tabular-nums">
                  Após compra: {Math.max(0, points - selectedPack.price)} Pts
                </span>
              </div>
            </div>
          </div>

          {/* Exact probability table (Doc Complementar §16) */}
          <div className="bg-[#0F1216] border border-white/10 p-4 space-y-2 self-stretch flex flex-col justify-between">
            <div className="space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#D6C9A7]">
                Probabilidades Oficiais (antes da compra)
              </h3>
              <table className="w-full text-xs tabular-nums border-collapse">
                <thead>
                  <tr className="border-b border-white/10 text-[#9C9588] text-left">
                    <th className="py-2 font-medium">Raridade</th>
                    <th className="py-2 font-medium text-right">
                      {selectedPack.archetype ? 'Cartas 1–3' : 'Cada Carta (4)'}
                    </th>
                    {selectedPack.archetype && (
                      <th className="py-2 font-medium text-right">4.ª (Indep.)</th>
                    )}
                  </tr>
                </thead>
                <tbody>
                  {selectedPack.oddsRows.map((row) => (
                    <tr key={row.rarity} className="border-b border-white/5">
                      <td className="py-2">
                        <span
                          className="inline-flex items-center gap-1.5"
                          style={{ color: RARITY_META[row.rarity].color }}
                        >
                          <RaritySealIcon rarity={row.rarity} size={12} />
                          {RARITY_META[row.rarity].label}
                        </span>
                      </td>
                      <td className="py-2 text-right text-[#F1EBE0] font-medium">
                        {row.primaryPercent}
                      </td>
                      {selectedPack.archetype && (
                        <td className="py-2 text-right text-[#C8C0B0]">
                          {row.fourthSlotPercent}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="text-[11px] text-[#7D766A] pt-1">
              Sem garantia oculta (pity). Cada carta é sorteada de forma independente dentro da sua raridade.
            </p>
          </div>
        </section>

        {/* Recent pack log */}
        {packHistory.length > 0 && (
          <section className="space-y-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#A8A092]">
              Histórico Recente de Aberturas ({packHistory.length})
            </h3>
            <div className="divide-y divide-white/8 border border-white/10 bg-[#12151A]">
              {packHistory.slice(0, 8).map((entry) => (
                <div
                  key={entry.transactionId}
                  className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="text-[#F1EBE0] font-medium shrink-0">
                      {PACK_SPECS.find((s) => s.type === entry.packType)?.name ?? entry.packType}
                    </span>
                    <span className="text-[#9C9588] truncate">
                      {entry.cardIds.map((id) => getCard(id).name).join(', ')}
                    </span>
                  </div>
                  <div className="tabular-nums text-[#C8C0B0] shrink-0">
                    -{entry.pricePaid} Pts
                    {entry.convertedPoints > 0 && (
                      <span className="text-[#F2B45B]"> · +{entry.convertedPoints} conv.</span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>

      <CardInspectModal
        card={inspectCard}
        customArtUrl={inspectCard ? customArtMap[inspectCard.id] : undefined}
        ownedCount={inspectCard ? collection[inspectCard.id] ?? 0 : undefined}
        onClose={() => setInspectCard(null)}
      />
    </div>
  );
};
