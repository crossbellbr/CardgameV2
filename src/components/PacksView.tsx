import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  Coins,
  Eye,
  FastForward,
  History,
  Layers,
  PackageOpen,
  Sparkles,
  Trophy,
  Wrench,
} from 'lucide-react';
import { ARCHETYPE_META, getCard, Rarity, RARITY_META } from '../data/cards';
import {
  CARD_FINISH_BOOSTER_CHANCE,
  CARD_FINISH_META,
  CardFinishId,
  getCollectorProgress,
  PACK_PACKAGING_CONFIG,
  resolvePlayerCardFinish,
} from '../data/cardFinishes';
import {
  calculatePackUrOdds,
  OpenedPackCard,
  PACK_SPECS,
  PackSpec,
  PackType,
} from '../engine/economy';
import { PackTransactionLog, PendingPackReveal } from '../utils/storage';
import { soundFx } from '../utils/audio';
import { BoosterDisplayBox3D } from './BoosterDisplayBox3D';
import { CardInspectModal } from './CardInspectModal';
import { CARD_ASPECT_CLASS, CardBack, GameCard } from './GameCard';
import { ArchetypeCrest, HollowStarEmblem, RaritySealIcon } from './GameIcons';
import { PackArtCollage } from './PackArtCollage';
import { PhysicalBoosterPouch } from './PhysicalBoosterPouch';
import { BoosterFoilSvgDefs } from './ShopVisualDefs';

interface PacksViewProps {
  points: number;
  collection: Record<number, number>;
  unlockedCardFinishes: Record<number, CardFinishId[]>;
  selectedCardFinishes: Record<number, CardFinishId>;
  pendingPackReveal: PendingPackReveal | null;
  packHistory: PackTransactionLog[];
  customArtMap?: Record<number, string>;
  reducedMotion?: boolean;
  onPurchasePack: (packType: PackType, selectedBoosterSlot?: number) => PendingPackReveal | null;
  onUpdatePendingReveal: (next: PendingPackReveal) => void;
  onClearPendingReveal: () => void;
  onSelectCardFinish?: (cardId: number, finishId: CardFinishId | 'normal') => void;
  onUnlockCardFinish?: (cardId: number, finishId: CardFinishId) => { ok: boolean; error?: string };
  onOpenCollection?: () => void;
  onBack: () => void;
  /** Strictly DEV-only callback; never passed or rendered in production builds. */
  onDevAddPoints?: (amount: number) => void;
}

type ShopStage = 'hall' | 'box_open' | 'booster_preview' | 'tearing' | 'dealing' | 'fan_reveal' | 'summary';

function formatPercentPt(prob: number): string {
  const pct = prob * 100;
  if (pct <= 0) return '0%';
  if (pct < 0.01) return '<0,01%';
  if (pct < 1) return `${pct.toFixed(2).replace('.', ',')}%`;
  return `${pct.toFixed(2).replace('.', ',')}%`;
}

function getRarityClueGlow(rarity: Rarity): string {
  switch (rarity) {
    case 'legendary':
      return '0 0 28px rgba(242, 180, 91, 0.58), 0 0 10px rgba(255, 224, 154, 0.45)';
    case 'epic':
      return '0 0 22px rgba(196, 114, 96, 0.48)';
    case 'rare':
      return '0 0 18px rgba(102, 174, 198, 0.42)';
    case 'uncommon':
      return '0 0 12px rgba(194, 148, 96, 0.28)';
    default:
      return '0 0 10px rgba(176, 184, 194, 0.16)';
  }
}

function getRarityClueBorder(rarity: Rarity): string {
  switch (rarity) {
    case 'legendary':
      return 'rgba(242, 180, 91, 0.85)';
    case 'epic':
      return 'rgba(198, 126, 110, 0.72)';
    case 'rare':
      return 'rgba(116, 182, 204, 0.65)';
    case 'uncommon':
      return 'rgba(196, 152, 102, 0.48)';
    default:
      return 'rgba(140, 146, 154, 0.35)';
  }
}

export const PacksView: React.FC<PacksViewProps> = ({
  points,
  collection,
  unlockedCardFinishes,
  selectedCardFinishes,
  pendingPackReveal,
  packHistory,
  customArtMap = {},
  reducedMotion = false,
  onPurchasePack,
  onUpdatePendingReveal,
  onClearPendingReveal,
  onSelectCardFinish,
  onUnlockCardFinish,
  onOpenCollection,
  onBack,
  ...devProps
}) => {
  const initialRecovered = useRef(Boolean(pendingPackReveal));
  const [selectedPackType, setSelectedPackType] = useState<PackType>(
    pendingPackReveal?.packType ?? 'general'
  );
  const [selectedBoosterSlot, setSelectedBoosterSlot] = useState<number>(
    pendingPackReveal?.selectedBoosterSlot ?? 2
  );
  const [stage, setStage] = useState<ShopStage>(() => {
    if (!pendingPackReveal) return 'hall';
    if (!pendingPackReveal.torn) return 'tearing';
    if (pendingPackReveal.revealedIndices.length >= pendingPackReveal.cards.length) return 'summary';
    return 'fan_reveal';
  });
  const [dealtCount, setDealtCount] = useState<number>(
    pendingPackReveal?.torn ? pendingPackReveal.cards.length : 0
  );
  const [hoveredFanIndex, setHoveredFanIndex] = useState<number | null>(null);
  const [focusedRevealIndex, setFocusedRevealIndex] = useState<number | null>(null);
  const [pendingLegendaryIndex, setPendingLegendaryIndex] = useState<number | null>(null);
  const [spotlightUrEntry, setSpotlightUrEntry] = useState<{
    cardId: number;
    finishId: CardFinishId;
  } | null>(null);
  const [showArchetypeProgress, setShowArchetypeProgress] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [inspectCardId, setInspectCardId] = useState<number | null>(null);
  const [inspectPreviewFinish, setInspectPreviewFinish] = useState<CardFinishId | undefined>(
    undefined
  );
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [devNotice, setDevNotice] = useState<string | null>(null);

  const buyingLockRef = useRef(false);
  const timersRef = useRef<number[]>([]);

  const clearScheduledTimers = useCallback(() => {
    for (const id of timersRef.current) window.clearTimeout(id);
    timersRef.current = [];
  }, []);

  useEffect(() => {
    return () => clearScheduledTimers();
  }, [clearScheduledTimers]);

  // Sync if an external pendingPackReveal changes (e.g. save imported while on screen)
  useEffect(() => {
    if (
      pendingPackReveal &&
      (stage === 'hall' || stage === 'box_open' || stage === 'booster_preview')
    ) {
      setSelectedPackType(pendingPackReveal.packType);
      setSelectedBoosterSlot(pendingPackReveal.selectedBoosterSlot ?? 2);
      if (!pendingPackReveal.torn) {
        setDealtCount(0);
        setStage('tearing');
      } else if (pendingPackReveal.revealedIndices.length >= pendingPackReveal.cards.length) {
        setDealtCount(pendingPackReveal.cards.length);
        setStage('summary');
      } else {
        setDealtCount(pendingPackReveal.cards.length);
        setStage('fan_reveal');
      }
    }
  }, [pendingPackReveal, stage]);

  const progress = useMemo(
    () => getCollectorProgress(collection, unlockedCardFinishes),
    [collection, unlockedCardFinishes]
  );

  const urOddsByPack = useMemo(() => {
    const map = {} as Record<PackType, ReturnType<typeof calculatePackUrOdds>>;
    for (const spec of PACK_SPECS) {
      map[spec.type] = calculatePackUrOdds(spec.type, unlockedCardFinishes);
    }
    return map;
  }, [unlockedCardFinishes]);

  const activeSpec: PackSpec = useMemo(
    () => PACK_SPECS.find((s) => s.type === selectedPackType) ?? PACK_SPECS[0],
    [selectedPackType]
  );

  const activeCfg = PACK_PACKAGING_CONFIG[selectedPackType];
  const activeUrOdds = urOddsByPack[selectedPackType];

  const getPoolOwnedLabel = useCallback(
    (type: PackType): string => {
      if (type === 'general') return `${progress.ownedUnique}/${progress.totalUnique} únicas`;
      const row = progress.byArchetype.find((b) => b.archetype === type);
      return row ? `${row.ownedUnique}/${row.totalUnique} únicas` : '5 boosters';
    },
    [progress]
  );

  const handleOpenBox = useCallback((spec: PackSpec) => {
    setErrorMsg(null);
    initialRecovered.current = false;
    setSelectedPackType(spec.type);
    setStage('box_open');
    soundFx.play('box_select');
    const t = window.setTimeout(() => soundFx.play('box_open'), 65);
    timersRef.current.push(t);
  }, []);

  const handlePickBooster = useCallback((slot: number) => {
    setErrorMsg(null);
    setSelectedBoosterSlot(slot);
    setStage('booster_preview');
    soundFx.play('booster_pick');
  }, []);

  const handleBuyAndOpen = useCallback(() => {
    if (buyingLockRef.current) return;
    if (points < activeSpec.price) {
      setErrorMsg(
        `Pontos insuficientes: necessário ${activeSpec.price} pts, disponível ${points} pts.`
      );
      return;
    }
    buyingLockRef.current = true;
    setErrorMsg(null);
    initialRecovered.current = false;
    setSpotlightUrEntry(null);
    setFocusedRevealIndex(null);
    setPendingLegendaryIndex(null);

    try {
      const created = onPurchasePack(activeSpec.type, selectedBoosterSlot);
      if (!created) {
        setErrorMsg('Não foi possível iniciar a abertura. Verifique seu saldo ou abertura pendente.');
        return;
      }
      setDealtCount(0);
      setStage('tearing');
      soundFx.play('booster_handle');
    } finally {
      window.setTimeout(() => {
        buyingLockRef.current = false;
      }, 180);
    }
  }, [activeSpec.price, activeSpec.type, onPurchasePack, points, selectedBoosterSlot]);

  const startDealSequence = useCallback(
    (reveal: PendingPackReveal) => {
      clearScheduledTimers();
      if (reducedMotion) {
        setDealtCount(reveal.cards.length);
        setStage('fan_reveal');
        return;
      }
      setStage('dealing');
      setDealtCount(0);
      reveal.cards.forEach((_, idx) => {
        const t = window.setTimeout(() => {
          setDealtCount(idx + 1);
          soundFx.playCardDeal(idx);
          if (idx === reveal.cards.length - 1) {
            const doneT = window.setTimeout(() => setStage('fan_reveal'), 220);
            timersRef.current.push(doneT);
          }
        }, 120 + idx * 165);
        timersRef.current.push(t);
      });
    },
    [clearScheduledTimers, reducedMotion]
  );

  const handleTearComplete = useCallback(() => {
    if (!pendingPackReveal) return;
    const updated: PendingPackReveal = pendingPackReveal.torn
      ? pendingPackReveal
      : { ...pendingPackReveal, torn: true };
    if (!pendingPackReveal.torn) {
      onUpdatePendingReveal(updated);
    }
    startDealSequence(updated);
  }, [onUpdatePendingReveal, pendingPackReveal, startDealSequence]);

  const playRevealAudioForCard = useCallback((entry: OpenedPackCard) => {
    soundFx.play('card_flip');
    if (entry.rarity === 'legendary') {
      soundFx.play('rarity_legendary');
    } else if (entry.rarity === 'epic') {
      soundFx.play('rarity_epic');
    } else if (entry.rarity === 'rare') {
      soundFx.play('rarity_rare');
    }
    if (entry.unlockedFinishId) {
      const t = window.setTimeout(() => soundFx.play('ur_unlock'), 170);
      timersRef.current.push(t);
    } else if (entry.isNew) {
      const t = window.setTimeout(() => soundFx.play('card_new'), 140);
      timersRef.current.push(t);
    } else if (entry.isDuplicate && entry.convertedPoints > 0) {
      const t = window.setTimeout(() => soundFx.play('duplicate_convert'), 140);
      timersRef.current.push(t);
    }
  }, []);

  const revealSingleCard = useCallback(
    (index: number) => {
      if (!pendingPackReveal) return;
      if (pendingPackReveal.revealedIndices.includes(index)) {
        // Clicking an already revealed card opens inspector modal cleanly
        const entry = pendingPackReveal.cards[index];
        if (entry) {
          setInspectCardId(entry.cardId);
          setInspectPreviewFinish(entry.unlockedFinishId ?? undefined);
        }
        return;
      }
      const entry = pendingPackReveal.cards[index];
      if (!entry) return;

      const commitFlip = () => {
        setPendingLegendaryIndex(null);
        const nextRevealed = Array.from(new Set([...pendingPackReveal.revealedIndices, index])).sort(
          (a, b) => a - b
        );
        onUpdatePendingReveal({
          ...pendingPackReveal,
          torn: true,
          revealedIndices: nextRevealed,
        });
        setFocusedRevealIndex(index);
        playRevealAudioForCard(entry);
        if (entry.unlockedFinishId) {
          setSpotlightUrEntry({ cardId: entry.cardId, finishId: entry.unlockedFinishId });
        }
      };

      // Subtle dark-fantasy anticipation pause for Legendary Hero reveals
      if (entry.rarity === 'legendary' && !reducedMotion) {
        setPendingLegendaryIndex(index);
        soundFx.play('seal_tension');
        const t = window.setTimeout(commitFlip, 260);
        timersRef.current.push(t);
      } else {
        commitFlip();
      }
    },
    [onUpdatePendingReveal, pendingPackReveal, playRevealAudioForCard, reducedMotion]
  );

  const handleRevealNext = useCallback(() => {
    if (!pendingPackReveal) return;
    const nextIdx = pendingPackReveal.cards.findIndex(
      (_, i) => !pendingPackReveal.revealedIndices.includes(i)
    );
    if (nextIdx >= 0) {
      revealSingleCard(nextIdx);
    }
  }, [pendingPackReveal, revealSingleCard]);

  const handleRevealAll = useCallback(
    (goDirectlyToSummary = false) => {
      if (!pendingPackReveal) return;
      clearScheduledTimers();
      setPendingLegendaryIndex(null);
      const allIndices = pendingPackReveal.cards.map((_, i) => i);
      const unrevealed = pendingPackReveal.cards.filter(
        (_, i) => !pendingPackReveal.revealedIndices.includes(i)
      );

      onUpdatePendingReveal({
        ...pendingPackReveal,
        torn: true,
        revealedIndices: allIndices,
      });
      setDealtCount(pendingPackReveal.cards.length);

      // Play crisp representative audio without overlapping CACOPHONY
      const hasUr = pendingPackReveal.unlockedFinishes.length > 0;
      const hasLeg = unrevealed.some((c) => c.rarity === 'legendary');
      const hasEpic = unrevealed.some((c) => c.rarity === 'epic');
      const hasRare = unrevealed.some((c) => c.rarity === 'rare');
      const hasDup = unrevealed.some((c) => c.isDuplicate && c.convertedPoints > 0);

      soundFx.play('card_flip');
      if (hasUr) {
        soundFx.play('ur_unlock');
        const firstUr = pendingPackReveal.unlockedFinishes[0];
        setSpotlightUrEntry({ cardId: firstUr.cardId, finishId: firstUr.finishId });
      } else if (hasLeg) {
        soundFx.play('rarity_legendary');
      } else if (hasEpic) {
        soundFx.play('rarity_epic');
      } else if (hasRare) {
        soundFx.play('rarity_rare');
      } else if (hasDup) {
        soundFx.play('duplicate_convert');
      }

      if (goDirectlyToSummary) {
        setStage('summary');
      } else {
        setStage('fan_reveal');
      }
    },
    [clearScheduledTimers, onUpdatePendingReveal, pendingPackReveal]
  );

  const handleFinishRevealTo = useCallback(
    (target: 'hall' | 'box_open' | 'booster_preview' | 'collection') => {
      clearScheduledTimers();
      initialRecovered.current = false;
      setSpotlightUrEntry(null);
      setFocusedRevealIndex(null);
      setPendingLegendaryIndex(null);
      const returnType = pendingPackReveal?.packType ?? selectedPackType;
      onClearPendingReveal();
      if (target === 'collection' && onOpenCollection) {
        onOpenCollection();
        return;
      }
      setSelectedPackType(returnType);
      setStage(target === 'collection' ? 'hall' : target);
    },
    [clearScheduledTimers, onClearPendingReveal, onOpenCollection, pendingPackReveal, selectedPackType]
  );

  const handleHeaderBack = useCallback(() => {
    soundFx.play('click');
    if (stage === 'box_open') {
      setStage('hall');
      return;
    }
    if (stage === 'booster_preview') {
      setStage('box_open');
      return;
    }
    if (stage === 'summary') {
      handleFinishRevealTo('hall');
      return;
    }
    // If tearing/dealing/fan_reveal is active, pendingPackReveal remains safely saved in storage!
    onBack();
  }, [handleFinishRevealTo, onBack, stage]);

  const activeReveal = pendingPackReveal;
  const allRevealed = Boolean(
    activeReveal && activeReveal.revealedIndices.length >= activeReveal.cards.length
  );

  const summaryStats = useMemo(() => {
    if (!activeReveal) return null;
    const newCards = activeReveal.cards.filter((c) => c.isNew).length;
    const newHeroes = activeReveal.cards.filter((c) => c.isNew && getCard(c.cardId).isHero).length;
    const duplicates = activeReveal.cards.filter((c) => c.isDuplicate).length;
    return {
      newCards,
      newHeroes,
      duplicates,
      converted: activeReveal.totalConvertedPoints,
      urCount: activeReveal.unlockedFinishes.length,
    };
  }, [activeReveal]);

  const inspectCard = inspectCardId !== null ? getCard(inspectCardId) : null;

  const generalAndIndep = PACK_SPECS.slice(0, 2);
  const archetypeSpecs = PACK_SPECS.slice(2);

  return (
    <div
      className="relative min-h-screen w-full text-[#ECE6D8] flex flex-col overflow-x-hidden"
      style={{
        background:
          'radial-gradient(ellipse 80% 48% at 50% 0%, rgba(112, 82, 46, 0.24) 0%, rgba(16, 17, 21, 0.96) 56%, #090A0D 100%)',
      }}
    >
      {/* Single shared SVG filter definitions for flexible booster foil wrinkles & tear edge */}
      <BoosterFoilSvgDefs />

      {/* Subtle architectural dark-stone texture vignette */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 opacity-35"
        style={{
          backgroundImage:
            'radial-gradient(circle at 20% 20%, rgba(212,174,108,0.06), transparent 42%), radial-gradient(circle at 80% 15%, rgba(129,167,160,0.05), transparent 38%)',
        }}
      />

      {/* ══ TOP EXHIBITION BAR ══ */}
      <header className="relative z-20 border-b border-[#5A4932]/50 bg-[#0D0E12]/90 backdrop-blur-sm">
        <div className="max-w-[1380px] mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={handleHeaderBack}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#15171D] border border-[#6E5C45]/55 text-[12px] font-medium text-[#E0D6C4] hover:border-[#F2B45B]/80 hover:text-[#F2C97D] transition-colors cursor-pointer"
            >
              <ArrowLeft size={14} />
              <span>
                {stage === 'box_open'
                  ? 'Salão'
                  : stage === 'booster_preview'
                  ? 'Expositor'
                  : stage === 'summary'
                  ? 'Salão'
                  : 'Menu'}
              </span>
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <HollowStarEmblem size={16} />
                <h1 className="font-display text-lg sm:text-xl font-semibold tracking-[0.06em] text-[#F5EFE2] truncate">
                  Câmara de Relíquias & Boosters
                </h1>
              </div>
              <p className="text-[11px] text-[#9E9482] hidden sm:block">
                Expositores selados de 4 cartas · Chance independente de 5% de acabamento UR em
                cartas elegíveis
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {onOpenCollection && (
              <button
                type="button"
                onClick={() => {
                  soundFx.play('click');
                  if (stage === 'summary') {
                    handleFinishRevealTo('collection');
                  } else {
                    onOpenCollection();
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#14171D] border border-white/12 text-[11.5px] font-medium text-[#D2C7B4] hover:border-[#C59B57]/70 hover:text-[#F2E6D0] transition-colors cursor-pointer"
              >
                <Layers size={13} />
                <span>Coleção</span>
              </button>
            )}
            <div
              data-testid="shop-points-balance"
              className="flex items-center gap-2 px-3.5 py-1.5 bg-[#17130E] border border-[#A88246]/65 shadow-inner"
            >
              <Coins size={15} className="text-[#F2B45B]" />
              <span className="font-display text-[15px] font-semibold tabular-nums text-[#F4DDA8]">
                {points.toLocaleString('pt-BR')}
              </span>
              <span className="text-[10px] uppercase tracking-[0.16em] text-[#A89678]">pts</span>
            </div>
          </div>
        </div>

        {/* Quiet unboxed Collector Progress Strip (§15) */}
        <div className="border-t border-white/8 bg-[#0A0B0F]/85">
          <div className="max-w-[1380px] mx-auto px-4 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-x-6 gap-y-1.5 text-[11px]">
            <div className="flex flex-wrap items-center gap-x-5 gap-y-1 tabular-nums">
              <span className="text-[#B8AE9A]">
                Únicas:{' '}
                <strong className="text-[#F1EAE0]">
                  {progress.ownedUnique}/{progress.totalUnique}
                </strong>
              </span>
              <span className="text-[#B8AE9A]">
                Cópias:{' '}
                <strong className="text-[#F1EAE0]">
                  {progress.ownedCopies}/{progress.maxCopies}
                </strong>
              </span>
              <span className="text-[#B8AE9A]">
                Heróis:{' '}
                <strong className="text-[#F2C97D]">
                  {progress.heroesOwned}/{progress.heroesTotal}
                </strong>
              </span>
              <span className="text-[#B8AE9A]">
                Variantes UR:{' '}
                <strong className="text-[#E6D4F0]">
                  {progress.urUnlocked}/{progress.urTotal}
                </strong>{' '}
                <span className="text-[#857D6E]">({progress.urLocked} bloqueadas)</span>
              </span>
            </div>
            <button
              type="button"
              onClick={() => setShowArchetypeProgress((v) => !v)}
              className="inline-flex items-center gap-1 text-[10.5px] uppercase tracking-[0.14em] text-[#B9AC94] hover:text-[#F2C97D] cursor-pointer"
            >
              <span>Progresso por Arquétipo</span>
              {showArchetypeProgress ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
            </button>
          </div>

          {showArchetypeProgress && (
            <div className="max-w-[1380px] mx-auto px-4 sm:px-6 pb-3 pt-1 grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5 border-t border-white/6">
              {progress.byArchetype.map((row) => {
                const pct = row.totalUnique > 0 ? (row.ownedUnique / row.totalUnique) * 100 : 0;
                return (
                  <div
                    key={row.archetype}
                    className="bg-[#111319] border border-white/10 px-2.5 py-2 flex flex-col gap-1"
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[10px] font-medium text-[#E4DBCA] truncate">
                        {row.label}
                      </span>
                      {row.complete && (
                        <Trophy
                          size={11}
                          className="text-[#F2B45B] shrink-0"
                          aria-label="Arquétipo completo"
                        />
                      )}
                    </div>
                    <div className="h-1 w-full bg-[#1F232C] overflow-hidden">
                      <div
                        className="h-full transition-all duration-300"
                        style={{ width: `${pct.toFixed(1)}%`, backgroundColor: row.accent }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-[9.5px] tabular-nums text-[#9B9180]">
                      <span>
                        {row.ownedUnique}/{row.totalUnique}
                      </span>
                      <span>
                        UR {row.urUnlocked}/{row.urTotal}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </header>

      {/* ══ MAIN STAGE ══ */}
      <main className="relative z-10 flex-1 max-w-[1380px] w-full mx-auto px-4 sm:px-6 py-6 flex flex-col gap-6">
        {errorMsg && (
          <div
            role="alert"
            className="px-4 py-2.5 bg-[#2A1616] border border-[#B05746]/70 text-[12px] text-[#F1C6BC] flex items-center justify-between"
          >
            <span>{errorMsg}</span>
            <button
              type="button"
              onClick={() => setErrorMsg(null)}
              className="text-[11px] uppercase tracking-wider text-[#F1C6BC]/80 hover:text-white cursor-pointer"
            >
              Fechar
            </button>
          </div>
        )}

        {/* Recovery banner if an already-paid reveal was restored after reload (§10.1) */}
        {initialRecovered.current && activeReveal && (
          <div
            data-testid="pending-reveal-recovery-banner"
            className="px-4 py-2 bg-[#1A1610] border border-[#C59B57]/60 text-[11.5px] text-[#E6D5B4] flex items-center justify-between gap-3"
          >
            <span>
              Abertura anterior retomada ({PACK_PACKAGING_CONFIG[activeReveal.packType].shortTitle} ·{' '}
              {activeReveal.revealedIndices.length}/{activeReveal.cards.length} reveladas). Nenhuma
              nova cobrança foi realizada.
            </span>
          </div>
        )}

        {/* ─────────────────────────────────────────────────────────────────
            STAGE 1: EXHIBITION HALL (8 Physical 3D Display Boxes on Shelves)
           ───────────────────────────────────────────────────────────────── */}
        {stage === 'hall' && (
          <div className="flex flex-col gap-8">
            {/* Shelf 1: Relíquias Universais (Geral & Independente) */}
            <section aria-label="Expositores Universais">
              <div className="flex flex-wrap items-baseline justify-between gap-2 mb-2 border-b border-[#5A4932]/45 pb-1.5">
                <div>
                  <h2 className="font-display text-sm sm:text-base uppercase tracking-[0.18em] text-[#E9DBC0]">
                    Expositores Universais
                  </h2>
                  <p className="text-[11px] text-[#988E7C]">
                    Selecione um expositor físico para abrir a tampa e escolher um dos 5 boosters —
                    a compra só ocorre ao confirmar o booster.
                  </p>
                </div>
                <span className="text-[10.5px] uppercase tracking-[0.16em] text-[#8E8371]">
                  2 Caixas Seladas
                </span>
              </div>

              <div className="relative rounded-[2px] border border-[#4E3F2C]/55 bg-gradient-to-b from-[#131214]/90 via-[#101013]/95 to-[#0C0A09] px-4 pt-3 pb-4 shadow-[inset_0_24px_48px_rgba(0,0,0,0.55)]">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 justify-items-center">
                  {generalAndIndep.map((spec) => {
                    const odds = urOddsByPack[spec.type];
                    return (
                      <BoosterDisplayBox3D
                        key={spec.type}
                        spec={spec}
                        urAtLeastOnePercent={formatPercentPt(odds.atLeastOneChance)}
                        lockedUrRemaining={odds.lockedFinishesRemaining}
                        ownedInPoolLabel={getPoolOwnedLabel(spec.type)}
                        canAfford={points >= spec.price}
                        isSelected={selectedPackType === spec.type}
                        reducedMotion={reducedMotion}
                        onOpenBox={handleOpenBox}
                      />
                    );
                  })}

                  {/* Editorial Archive Note filling right side on wide desktop */}
                  <div className="hidden lg:flex lg:col-span-2 flex-col justify-between self-stretch my-4 p-5 border border-[#4E3F2C]/45 bg-[#0D0E12]/75">
                    <div>
                      <p className="text-[10px] uppercase tracking-[0.22em] text-[#C9A86A]">
                        Protocolo da Câmara
                      </p>
                      <h3 className="mt-1 font-display text-lg font-semibold text-[#F2EADF]">
                        Acabamentos Ultra-Raros (UR)
                      </h3>
                      <p className="mt-2 text-[12px] text-[#B9AF9C] leading-relaxed">
                        Cada carta <strong>Rara, Épica ou Lendária</strong> obtida em qualquer
                        booster possui{' '}
                        <strong className="text-[#F2C97D]">
                          {(CARD_FINISH_BOOSTER_CHANCE * 100).toFixed(0)}% de chance independente
                        </strong>{' '}
                        de desbloquear uma variante cosmética UR ainda bloqueada — inclusive quando
                        a cópia for convertida em Pontos.
                      </p>
                    </div>
                    <div className="mt-4 pt-3 border-t border-white/10 grid grid-cols-3 gap-3 text-[11px]">
                      {(['prisma_estelar', 'gravura_astral', 'veu_cromatico'] as const).map(
                        (fid) => {
                          const fm = CARD_FINISH_META[fid];
                          return (
                            <div key={fid} className="flex items-center gap-2 min-w-0">
                              <span
                                className={`w-5 h-5 shrink-0 border border-white/25 ${fm.swatchClass}`}
                              />
                              <div className="min-w-0">
                                <p className="text-[10.5px] font-semibold text-[#ECE4D4] truncate">
                                  {fm.label}
                                </p>
                                <p className="text-[9px] text-[#8D8475] truncate">Cosmético UR</p>
                              </div>
                            </div>
                          );
                        }
                      )}
                    </div>
                  </div>
                </div>
                {/* Darkened wood & brass shelf ledge */}
                <div
                  aria-hidden="true"
                  className="mt-1 h-2 w-full border-t border-[#7B623D]/60 bg-gradient-to-b from-[#2B2116] to-[#120D08]"
                />
              </div>
            </section>

            {/* Shelf 2: Os Seis Arquétipos */}
            <section aria-label="Expositores de Arquétipo">
              <div className="flex flex-wrap items-baseline justify-between gap-2 mb-2 border-b border-[#5A4932]/45 pb-1.5">
                <div>
                  <h2 className="font-display text-sm sm:text-base uppercase tracking-[0.18em] text-[#E9DBC0]">
                    Expositores dos Seis Arquétipos
                  </h2>
                  <p className="text-[11px] text-[#988E7C]">
                    3 cartas do arquétipo + 1 carta da parcela independente · 700 pts por booster
                  </p>
                </div>
                <span className="text-[10.5px] uppercase tracking-[0.16em] text-[#8E8371]">
                  6 Caixas Seladas
                </span>
              </div>

              <div className="relative rounded-[2px] border border-[#4E3F2C]/55 bg-gradient-to-b from-[#131214]/90 via-[#101013]/95 to-[#0C0A09] px-4 pt-3 pb-4 shadow-[inset_0_24px_48px_rgba(0,0,0,0.55)]">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-4 gap-y-6 justify-items-center">
                  {archetypeSpecs.map((spec) => {
                    const odds = urOddsByPack[spec.type];
                    return (
                      <BoosterDisplayBox3D
                        key={spec.type}
                        spec={spec}
                        urAtLeastOnePercent={formatPercentPt(odds.atLeastOneChance)}
                        lockedUrRemaining={odds.lockedFinishesRemaining}
                        ownedInPoolLabel={getPoolOwnedLabel(spec.type)}
                        canAfford={points >= spec.price}
                        isSelected={selectedPackType === spec.type}
                        reducedMotion={reducedMotion}
                        onOpenBox={handleOpenBox}
                      />
                    );
                  })}
                </div>
                <div
                  aria-hidden="true"
                  className="mt-2 h-2 w-full border-t border-[#7B623D]/60 bg-gradient-to-b from-[#2B2116] to-[#120D08]"
                />
              </div>
            </section>

            {/* Recent Pack History (collapsible, shows UR unlocks cleanly) */}
            {packHistory.length > 0 && (
              <section className="border border-white/10 bg-[#0E1015]/85">
                <button
                  type="button"
                  onClick={() => setShowHistory((v) => !v)}
                  className="w-full px-4 py-2.5 flex items-center justify-between text-left hover:bg-white/[0.02] cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2 text-[11.5px] uppercase tracking-[0.16em] text-[#CFC4B0]">
                    <History size={13} className="text-[#C59B57]" />
                    <span>Registros Recentes de Abertura ({packHistory.length})</span>
                  </span>
                  {showHistory ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                </button>
                {showHistory && (
                  <div className="border-t border-white/8 divide-y divide-white/6 max-h-[260px] overflow-y-auto">
                    {packHistory.slice(0, 15).map((log) => {
                      const lCfg = PACK_PACKAGING_CONFIG[log.packType];
                      return (
                        <div
                          key={log.transactionId}
                          className="px-4 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px]"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className="w-1.5 h-4 shrink-0"
                              style={{ backgroundColor: lCfg.trimGold }}
                            />
                            <span className="font-medium text-[#ECE4D4]">{lCfg.shortTitle}</span>
                            <span className="text-[#857D6E] tabular-nums">
                              -{log.pricePaid} pts
                              {log.convertedPoints > 0 ? ` · +${log.convertedPoints} conv.` : ''}
                            </span>
                            {log.unlockedFinishes && log.unlockedFinishes.length > 0 && (
                              <span className="text-[#F2D29B] font-semibold">
                                · UR:{' '}
                                {log.unlockedFinishes
                                  .map(
                                    (u) =>
                                      `${getCard(u.cardId).name} (${CARD_FINISH_META[u.finishId].shortLabel})`
                                  )
                                  .join(', ')}
                              </span>
                            )}
                          </div>
                          <span className="text-[10px] text-[#7C7466] tabular-nums">
                            {new Date(log.openedAt).toLocaleString('pt-BR', {
                              day: '2-digit',
                              month: '2-digit',
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            )}
          </div>
        )}

        {/* ─────────────────────────────────────────────────────────────────
            STAGE 2: OPEN DISPLAY BOX (Articulated Lid + 5 Flexible Boosters)
           ───────────────────────────────────────────────────────────────── */}
        {stage === 'box_open' && (
          <section
            data-testid="open-box-stage"
            className="flex-1 flex flex-col items-center justify-center py-4 gap-6"
          >
            <div className="text-center max-w-2xl">
              <div className="inline-flex items-center gap-2 mb-1">
                {activeCfg.archetype ? (
                  <ArchetypeCrest archetype={activeCfg.archetype} size={18} />
                ) : (
                  <HollowStarEmblem size={18} />
                )}
                <span className="text-[10.5px] uppercase tracking-[0.24em] text-[#B8AB93]">
                  Expositor Aberto · Escolha Visual (Sem Cobrança)
                </span>
              </div>
              <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#F6EFE2]">
                {activeSpec.name}
              </h2>
              <p className="mt-1 text-[12.5px] text-[#B6AC99]">
                {activeSpec.composition} ·{' '}
                <strong className="text-[#F2C97D] tabular-nums">{activeSpec.price} pts</strong> por
                booster
              </p>
            </div>

            {/* Open 3D Display Tray with Articulated Standing Rear Lid + 5 Selectable Boosters */}
            <div className="relative w-full max-w-[960px] flex flex-col items-center">
              {/* Standing Rear Lid Header Board */}
              <div
                className="relative w-[92%] max-w-[780px] h-[94px] sm:h-[112px] overflow-hidden border-x-2 border-t-2 flex items-center justify-between px-6"
                style={{
                  borderColor: `${activeCfg.trimGold}88`,
                  backgroundColor: activeCfg.foilDark,
                  transform: 'perspective(900px) rotateX(10deg)',
                  transformOrigin: '50% 100%',
                  boxShadow: '0 -12px 34px rgba(0,0,0,0.65)',
                }}
              >
                <div className="absolute inset-0 opacity-42">
                  <PackArtCollage packType={activeSpec.type} surface="lid" />
                </div>
                <div className="relative z-10 flex items-center gap-3">
                  {activeCfg.archetype ? (
                    <ArchetypeCrest archetype={activeCfg.archetype} size={28} />
                  ) : (
                    <HollowStarEmblem size={28} />
                  )}
                  <div>
                    <p className="font-display text-[10px] uppercase tracking-[0.28em] text-[#E6D9BF]">
                      Estrela Oca · {activeCfg.editionCode}
                    </p>
                    <p className="font-display text-lg sm:text-xl font-semibold text-[#F7F1E5]">
                      {activeCfg.shortTitle}
                    </p>
                  </div>
                </div>
                <div className="relative z-10 text-right hidden sm:block">
                  <p className="text-[10px] uppercase tracking-[0.18em] text-[#C8BCA6]">
                    {activeCfg.finishLabel}
                  </p>
                  <p className="text-[12px] text-[#F2C97D] tabular-nums font-medium">
                    Chance UR atual: {formatPercentPt(activeUrOdds.atLeastOneChance)}
                  </p>
                </div>
              </div>

              {/* Recessed Tray Interior holding 5 Organic Boosters */}
              <div
                className="relative w-full max-w-[840px] border-2 px-4 sm:px-8 pt-6 pb-8 shadow-[0_24px_56px_rgba(0,0,0,0.82)]"
                style={{
                  borderColor: `${activeCfg.foilRim}AA`,
                  background: `radial-gradient(ellipse at 50% 0%, ${activeCfg.foilPrimary} 0%, ${activeCfg.innerLining} 48%, #07080B 100%)`,
                }}
              >
                <div className="flex flex-wrap sm:flex-nowrap items-end justify-center gap-3 sm:gap-4">
                  {[0, 1, 2, 3, 4].map((slot) => {
                    const angle = (slot - 2) * 3.2;
                    const liftY = Math.abs(slot - 2) * 6;
                    return (
                      <div
                        key={slot}
                        className="transition-transform duration-200 hover:-translate-y-4 hover:z-20"
                        style={{
                          transform: reducedMotion
                            ? undefined
                            : `translateY(${liftY}px) rotate(${angle}deg)`,
                        }}
                      >
                        <PhysicalBoosterPouch
                          packType={activeSpec.type}
                          slotIndex={slot}
                          mode="rack"
                          selected={selectedBoosterSlot === slot}
                          reducedMotion={reducedMotion}
                          onClick={() => handlePickBooster(slot)}
                        />
                        <p className="mt-2 text-center text-[10px] uppercase tracking-[0.16em] text-[#B3A896] tabular-nums">
                          Booster {slot + 1}
                        </p>
                      </div>
                    );
                  })}
                </div>

                {/* Front Cutout Tray Lip */}
                <div
                  className="mt-6 h-5 w-full border-t flex items-center justify-between px-4 text-[9.5px] uppercase tracking-[0.2em] text-[#C7B99F]"
                  style={{
                    borderColor: `${activeCfg.trimGold}55`,
                    background: `linear-gradient(180deg, ${activeCfg.foilPrimary} 0%, ${activeCfg.foilDark} 100%)`,
                  }}
                >
                  <span>Selecione qualquer booster acima</span>
                  <span className="tabular-nums">4 Cartas Seladas · {activeSpec.price} pts</span>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                soundFx.play('click');
                setStage('hall');
              }}
              className="px-4 py-2 bg-[#14171D] border border-white/15 text-[12px] text-[#D2C7B4] hover:border-[#C59B57]/70 cursor-pointer"
            >
              Voltar ao Salão de Expositores
            </button>
          </section>
        )}

        {/* ─────────────────────────────────────────────────────────────────
            STAGE 3: PICKED BOOSTER SPOTLIGHT & PRE-PURCHASE ODDS LEDGER
           ───────────────────────────────────────────────────────────────── */}
        {stage === 'booster_preview' && (
          <section
            data-testid="booster-preview-stage"
            className="flex-1 grid grid-cols-1 lg:grid-cols-[minmax(280px,420px)_1fr] gap-8 items-center py-4"
          >
            {/* Left: Interactive Flexible Booster Spotlight (Front & Back Flip) */}
            <div className="flex flex-col items-center justify-center relative py-4">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute w-[320px] h-[320px] rounded-full"
                style={{
                  background: `radial-gradient(circle, ${activeCfg.glowRgba} 0%, transparent 70%)`,
                }}
              />
              <PhysicalBoosterPouch
                packType={activeSpec.type}
                slotIndex={selectedBoosterSlot}
                mode="preview"
                selected
                reducedMotion={reducedMotion}
              />
              <p className="mt-12 text-[10.5px] uppercase tracking-[0.18em] text-[#9E9482]">
                Booster #{selectedBoosterSlot + 1} · {activeCfg.finishLabel}
              </p>
            </div>

            {/* Right: Transparent Pre-Purchase Ledger & Exact Odds (§7.1) */}
            <div className="border border-[#5A4932]/65 bg-[#0F1117]/92 p-5 sm:p-6 flex flex-col gap-5 shadow-2xl">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-white/10 pb-4">
                <div>
                  <div className="flex items-center gap-2">
                    {activeCfg.archetype ? (
                      <ArchetypeCrest archetype={activeCfg.archetype} size={18} />
                    ) : (
                      <HollowStarEmblem size={18} />
                    )}
                    <span className="text-[10.5px] uppercase tracking-[0.22em] text-[#C5AD82]">
                      {activeCfg.editionCode}
                    </span>
                  </div>
                  <h2 className="mt-1 font-display text-2xl font-semibold text-[#F6F0E3]">
                    {activeSpec.name}
                  </h2>
                  <p className="mt-1 text-[12.5px] text-[#BFB5A2]">{activeSpec.description}</p>
                  <p className="mt-1 text-[11.5px] text-[#9A907F]">{activeSpec.composition}</p>
                </div>
                <div className="px-4 py-2 bg-[#18140E] border border-[#A88246]/70 text-right shrink-0">
                  <p className="text-[9.5px] uppercase tracking-[0.18em] text-[#A99A80]">Preço</p>
                  <p className="font-display text-xl font-semibold tabular-nums text-[#F4DDA8]">
                    {activeSpec.price} pts
                  </p>
                </div>
              </div>

              {/* Exact Official Rarity Odds Table */}
              <div>
                <h3 className="text-[10.5px] uppercase tracking-[0.2em] text-[#C8BCA6] mb-2">
                  Probabilidades Oficiais por Espaço
                </h3>
                <div className="border border-white/10 overflow-hidden">
                  <table className="w-full text-[11.5px] tabular-nums">
                    <thead>
                      <tr className="bg-[#161922] text-[#A9A08E] border-b border-white/10 text-left">
                        <th className="py-1.5 px-3 font-medium">Raridade</th>
                        <th className="py-1.5 px-3 font-medium text-right">
                          {activeSpec.archetype ? 'Espaços 1–3' : 'Cada espaço (4)'}
                        </th>
                        {activeSpec.archetype && (
                          <th className="py-1.5 px-3 font-medium text-right">4º Espaço (Indep.)</th>
                        )}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/6">
                      {activeSpec.oddsRows.map((row) => {
                        const rm = RARITY_META[row.rarity];
                        return (
                          <tr key={row.rarity} className="bg-[#101218]">
                            <td className="py-1.5 px-3 flex items-center gap-2">
                              <RaritySealIcon rarity={row.rarity} size={12} />
                              <span style={{ color: rm.color }} className="font-medium">
                                {rm.label}
                              </span>
                            </td>
                            <td className="py-1.5 px-3 text-right text-[#E8E0D0]">
                              {row.primaryPercent}
                            </td>
                            {activeSpec.archetype && (
                              <td className="py-1.5 px-3 text-right text-[#CFC6B4]">
                                {row.fourthSlotPercent ?? '—'}
                              </td>
                            )}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                {activeSpec.poolNote && (
                  <p className="mt-1.5 text-[10.5px] text-[#9A907F] leading-snug">
                    {activeSpec.poolNote}
                  </p>
                )}
              </div>

              {/* Dynamic Independent UR Transparency Block (§7.1) */}
              <div
                data-testid="ur-odds-transparency"
                className="p-3.5 bg-[#15131B] border border-[#8D7856]/55 flex flex-col gap-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#F2D5A0]">
                    <Sparkles size={13} />
                    <span>Acabamento UR: 5% por carta Rara, Épica ou Lendária elegível.</span>
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1 text-[11px] tabular-nums">
                  <div className="bg-[#0E0F14] border border-white/8 px-2.5 py-1.5">
                    <span className="block text-[9.5px] uppercase tracking-wider text-[#9A907F]">
                      ≥ 1 UR neste booster
                    </span>
                    <strong className="text-[13px] text-[#F4DDA8]">
                      {formatPercentPt(activeUrOdds.atLeastOneChance)}
                    </strong>
                  </div>
                  <div className="bg-[#0E0F14] border border-white/8 px-2.5 py-1.5">
                    <span className="block text-[9.5px] uppercase tracking-wider text-[#9A907F]">
                      Por espaço principal
                    </span>
                    <strong className="text-[13px] text-[#E6DDD0]">
                      {formatPercentPt(activeUrOdds.perSlotPrimaryChance)}
                      {activeUrOdds.perSlotFourthChance !== null && (
                        <span className="text-[10px] font-normal text-[#9E9482]">
                          {' '}
                          (4º: {formatPercentPt(activeUrOdds.perSlotFourthChance)})
                        </span>
                      )}
                    </strong>
                  </div>
                  <div className="bg-[#0E0F14] border border-white/8 px-2.5 py-1.5">
                    <span className="block text-[9.5px] uppercase tracking-wider text-[#9A907F]">
                      Variantes restantes na pool
                    </span>
                    <strong className="text-[13px] text-[#E2D2EC]">
                      {activeUrOdds.lockedFinishesRemaining}/{activeUrOdds.totalFinishesInPool}
                    </strong>
                  </div>
                </div>
                <p className="text-[10px] text-[#9A907F]">
                  Calculado dinamicamente conforme suas variantes já desbloqueadas. Cópias
                  duplicadas convertidas em Pontos também concorrem. Variantes obtidas não são
                  equipadas automaticamente.
                </p>
              </div>

              {/* Purchase / Cancel Actions */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      soundFx.play('click');
                      setStage('box_open');
                    }}
                    className="px-3.5 py-2.5 bg-[#15181F] border border-white/15 text-[12px] text-[#D8CEBC] hover:border-[#C59B57]/70 cursor-pointer"
                  >
                    Escolher outro Booster
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      soundFx.play('click');
                      setStage('hall');
                    }}
                    className="px-3.5 py-2.5 bg-transparent border border-white/10 text-[12px] text-[#A89E8B] hover:text-[#ECE4D4] cursor-pointer"
                  >
                    Cancelar
                  </button>
                </div>

                <button
                  type="button"
                  data-testid="open-pack-button"
                  disabled={points < activeSpec.price}
                  onClick={handleBuyAndOpen}
                  className={`inline-flex items-center gap-2 px-6 py-2.5 border font-display text-[13px] font-semibold uppercase tracking-[0.14em] transition-colors ${
                    points >= activeSpec.price
                      ? 'bg-[#A85E32] border-[#F2B45B] text-[#0D0E11] hover:bg-[#BE6D3C] cursor-pointer shadow-lg'
                      : 'bg-[#1B1D22] border-white/12 text-[#7A7468] cursor-not-allowed'
                  }`}
                >
                  <PackageOpen size={15} />
                  <span>
                    {points >= activeSpec.price
                      ? `Comprar e Abrir · ${activeSpec.price} pts`
                      : `Saldo insuficiente (${activeSpec.price} pts)`}
                  </span>
                </button>
              </div>
            </div>
          </section>
        )}

        {/* ─────────────────────────────────────────────────────────────────
            STAGE 4: ORGANIC PHYSICAL TEAR STAGE
           ───────────────────────────────────────────────────────────────── */}
        {stage === 'tearing' && activeReveal && (
          <section
            data-testid="booster-tear-stage"
            className="flex-1 flex flex-col items-center justify-center py-6 gap-5"
          >
            <div className="text-center">
              <p className="text-[10.5px] uppercase tracking-[0.26em] text-[#C8B898]">
                Booster Adquirido · 4 Cartas Seladas
              </p>
              <h2 className="mt-1 font-display text-2xl font-semibold text-[#F6F0E3]">
                {PACK_PACKAGING_CONFIG[activeReveal.packType].shortTitle}
              </h2>
            </div>

            <div className="relative flex flex-col items-center justify-center py-2">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute w-[360px] h-[360px] rounded-full"
                style={{
                  background: `radial-gradient(circle, ${PACK_PACKAGING_CONFIG[activeReveal.packType].glowRgba} 0%, transparent 70%)`,
                }}
              />
              <PhysicalBoosterPouch
                packType={activeReveal.packType}
                slotIndex={activeReveal.selectedBoosterSlot ?? selectedBoosterSlot}
                mode="tear"
                reducedMotion={reducedMotion}
                initiallyTorn={activeReveal.torn}
                cardsInsideCount={4}
                onTearComplete={handleTearComplete}
              />
            </div>

            <button
              type="button"
              data-testid="skip-pack-animation"
              onClick={() => handleRevealAll(true)}
              className="mt-2 inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-transparent border border-white/12 text-[11px] uppercase tracking-[0.14em] text-[#A89F8D] hover:text-[#F2E6D0] hover:border-white/25 cursor-pointer"
            >
              <FastForward size={12} />
              <span>Pular Animação</span>
            </button>
          </section>
        )}

        {/* ─────────────────────────────────────────────────────────────────
            STAGE 5: DEAL & INTERACTIVE 4-CARD FAN REVEAL
           ───────────────────────────────────────────────────────────────── */}
        {(stage === 'dealing' || stage === 'fan_reveal') && activeReveal && (
          <section
            data-testid="booster-fan-stage"
            className="flex-1 flex flex-col items-center justify-between py-3 gap-5"
          >
            {/* Header & Exclusive UR Unlock Banner */}
            <div className="w-full max-w-3xl text-center flex flex-col items-center gap-2">
              <p className="text-[10.5px] uppercase tracking-[0.24em] text-[#BCAE94]">
                {stage === 'dealing'
                  ? 'Retirando 4 cartas do booster…'
                  : allRevealed
                  ? 'Todas as 4 cartas foram reveladas'
                  : `Toque ou clique nas cartas para revelar (${activeReveal.revealedIndices.length}/4)`}
              </p>

              {spotlightUrEntry && (
                <div
                  data-testid="ur-unlock-banner"
                  className="variant-seal-in w-full max-w-xl px-4 py-2.5 bg-[#19140E]/95 border border-[#F2C97D] flex flex-wrap items-center justify-center gap-3 shadow-[0_0_28px_rgba(242,180,91,0.28)]"
                >
                  <span
                    className={`w-6 h-6 border border-white/35 shrink-0 ${
                      CARD_FINISH_META[spotlightUrEntry.finishId].swatchClass
                    }`}
                  />
                  <div className="text-left">
                    <p className="font-display text-[11px] font-semibold uppercase tracking-[0.2em] text-[#F4D28C] flex items-center gap-1.5">
                      <Sparkles size={12} />
                      <span>Variante UR Desbloqueada</span>
                    </p>
                    <p className="text-[12px] text-[#F5EFE2]">
                      <strong>{getCard(spotlightUrEntry.cardId).name}</strong> ·{' '}
                      {CARD_FINISH_META[spotlightUrEntry.finishId].label}{' '}
                      <span className="text-[10.5px] text-[#B8AE9A]">
                        (disponível em Coleção → Variantes)
                      </span>
                    </p>
                  </div>
                </div>
              )}
            </div>

            {/* Interactive 4-Card Fan Stage */}
            <div className="relative w-full max-w-[1060px] flex flex-col items-center">
              <div className="relative w-full min-h-[300px] sm:min-h-[345px] flex items-center justify-center">
                <div className="grid grid-cols-2 sm:flex sm:items-center sm:justify-center gap-3 sm:gap-5 z-20">
                  {activeReveal.cards.map((entry, idx) => {
                    const card = getCard(entry.cardId);
                    const isDealt = idx < dealtCount;
                    const isRevealed = activeReveal.revealedIndices.includes(idx);
                    const isHovered = hoveredFanIndex === idx;
                    const isFocused = focusedRevealIndex === idx;
                    const isWaitingLeg = pendingLegendaryIndex === idx;
                    const fanAngle = (idx - 1.5) * 4.5;
                    const fanArcY = Math.abs(idx - 1.5) * 9;
                    const showcaseFinish: CardFinishId | 'normal' =
                      entry.unlockedFinishId ??
                      resolvePlayerCardFinish(
                        entry.cardId,
                        selectedCardFinishes,
                        unlockedCardFinishes
                      );

                    return (
                      <div
                        key={`${activeReveal.transactionId}-${idx}`}
                        className="fan-card-slot relative flex flex-col items-center"
                        style={{
                          width: 174,
                          opacity: isDealt ? 1 : 0,
                          transform: !isDealt
                            ? 'translate3d(0, 120px, 0) scale(0.58)'
                            : reducedMotion
                            ? 'none'
                            : isHovered && !isRevealed
                            ? `translate3d(0, ${fanArcY - 18}px, 0) rotate(${(fanAngle * 0.35).toFixed(
                                1
                              )}deg) scale(1.05)`
                            : isFocused && isRevealed
                            ? 'translate3d(0, -10px, 0) scale(1.04)'
                            : isRevealed
                            ? `translate3d(0, ${(fanArcY * 0.45).toFixed(1)}px, 0) rotate(${(
                                fanAngle * 0.25
                              ).toFixed(1)}deg)`
                            : `translate3d(0, ${fanArcY}px, 0) rotate(${fanAngle}deg)`,
                          zIndex: isHovered || isFocused ? 30 : 10 + idx,
                        }}
                      >
                        {/* Exclusive UR spotlight aura behind revealed UR unlock */}
                        {isRevealed && entry.unlockedFinishId && (
                          <div
                            aria-hidden="true"
                            className="pointer-events-none absolute -inset-5 rounded-full ur-reveal-spotlight -z-10"
                          />
                        )}

                        <div
                          role="button"
                          tabIndex={stage === 'fan_reveal' ? 0 : -1}
                          data-testid={`fan-card-${idx}`}
                          data-card-revealed={isRevealed ? 'true' : 'false'}
                          aria-label={
                            isRevealed
                              ? `Inspecionar ${card.name} (${RARITY_META[entry.rarity].label})`
                              : `Revelar carta ${idx + 1} de 4`
                          }
                          onClick={() => {
                            if (stage === 'fan_reveal') revealSingleCard(idx);
                          }}
                          onKeyDown={(e) => {
                            if (stage === 'fan_reveal' && (e.key === 'Enter' || e.key === ' ')) {
                              e.preventDefault();
                              revealSingleCard(idx);
                            }
                          }}
                          onPointerEnter={() => setHoveredFanIndex(idx)}
                          onPointerLeave={() =>
                            setHoveredFanIndex((prev) => (prev === idx ? null : prev))
                          }
                          className={`relative w-full ${CARD_ASPECT_CLASS} cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#F2B45B]`}
                        >
                          <div className={`fan-card-flipper ${isRevealed ? 'is-revealed' : ''}`}>
                            {/* Back Face with subtle non-identity rarity clue glow on hover */}
                            <div
                              className="fan-card-face rounded-[5px] transition-shadow duration-200"
                              style={{
                                boxShadow:
                                  isHovered || isWaitingLeg
                                    ? getRarityClueGlow(entry.rarity)
                                    : '0 10px 24px rgba(0,0,0,0.68)',
                                outline:
                                  isHovered || isWaitingLeg
                                    ? `1.5px solid ${getRarityClueBorder(entry.rarity)}`
                                    : 'none',
                              }}
                            >
                              <CardBack className="w-full h-full" />
                              {isWaitingLeg && (
                                <div className="absolute inset-0 flex items-center justify-center bg-[#F2B45B]/12 pointer-events-none">
                                  <span className="px-2 py-0.5 bg-[#090B0E]/92 border border-[#F2B45B] text-[9px] font-display uppercase tracking-[0.2em] text-[#F2C97D]">
                                    Lendária…
                                  </span>
                                </div>
                              )}
                            </div>

                            {/* Front Face (actual GameCard + UR finish showcase if unlocked) */}
                            <div className="fan-card-face fan-card-face-front">
                              <GameCard
                                card={card}
                                size="grid"
                                customArtUrl={customArtMap[card.id]}
                                finishId={showcaseFinish}
                                reducedMotion={reducedMotion}
                              />
                            </div>
                          </div>
                        </div>

                        {/* Quiet unboxed status caption below revealed card */}
                        <div className="mt-2 min-h-[34px] text-center text-[10px] leading-tight">
                          {isRevealed ? (
                            <div className="flex flex-col items-center gap-0.5">
                              {entry.unlockedFinishId && (
                                <span className="text-[#F4D28C] font-semibold uppercase tracking-[0.12em]">
                                  ★ UR: {CARD_FINISH_META[entry.unlockedFinishId].shortLabel}
                                </span>
                              )}
                              {entry.isNew ? (
                                <span className="text-[#9ECFC5] font-semibold uppercase tracking-[0.12em]">
                                  Nova na Coleção
                                </span>
                              ) : entry.isDuplicate ? (
                                <span className="text-[#C8B28A] tabular-nums">
                                  Duplicata · +{entry.convertedPoints} pts
                                </span>
                              ) : (
                                <span className="text-[#BDB4A2] tabular-nums">
                                  Cópia {entry.newOwnedCount}/{card.isHero ? 1 : 2}
                                </span>
                              )}
                            </div>
                          ) : (
                            <span className="text-[9.5px] uppercase tracking-[0.16em] text-[#7D7568]">
                              {isHovered ? 'Clique p/ virar' : `Carta ${idx + 1}`}
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Torn Organic Booster Remains Visibly Opened on Stage (§4 & §5) */}
              <div className="mt-2 flex items-center justify-center gap-4 opacity-92">
                <div className="transform -rotate-3 scale-[0.72] sm:scale-[0.78] origin-top -mb-14">
                  <PhysicalBoosterPouch
                    packType={activeReveal.packType}
                    slotIndex={activeReveal.selectedBoosterSlot ?? selectedBoosterSlot}
                    mode="opened_stage"
                    initiallyTorn
                    cardsInsideCount={Math.max(0, activeReveal.cards.length - dealtCount)}
                    reducedMotion={reducedMotion}
                  />
                </div>
              </div>
            </div>

            {/* Fan Reveal Action Controls */}
            <div className="relative z-30 flex flex-wrap items-center justify-center gap-3 pt-2">
              {!allRevealed ? (
                <>
                  <button
                    type="button"
                    data-testid="reveal-next-card"
                    disabled={stage === 'dealing'}
                    onClick={handleRevealNext}
                    className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#1B1711] border border-[#C59B57] font-display text-[12px] font-semibold uppercase tracking-[0.14em] text-[#F5E6C8] hover:bg-[#272015] disabled:opacity-50 cursor-pointer"
                  >
                    <Eye size={14} className="text-[#F2B45B]" />
                    <span>Revelar Próxima</span>
                  </button>
                  <button
                    type="button"
                    data-testid="reveal-all-cards"
                    onClick={() => handleRevealAll(false)}
                    className="px-4 py-2.5 bg-[#15181F] border border-white/18 text-[12px] font-medium text-[#E2D9C8] hover:border-[#C59B57]/70 cursor-pointer"
                  >
                    Revelar Todas
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRevealAll(true)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2.5 bg-transparent border border-white/10 text-[11px] uppercase tracking-[0.12em] text-[#A49A88] hover:text-[#ECE4D4] cursor-pointer"
                  >
                    <FastForward size={12} />
                    <span>Pular para Resumo</span>
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  data-testid="pack-view-summary"
                  onClick={() => {
                    soundFx.play('click');
                    setStage('summary');
                  }}
                  className="px-6 py-2.5 bg-[#A85E32] border border-[#F2B45B] font-display text-[13px] font-semibold uppercase tracking-[0.14em] text-[#0D0E11] hover:bg-[#BE6D3C] cursor-pointer shadow-lg"
                >
                  Concluir e Ver Resumo
                </button>
              )}
            </div>
          </section>
        )}

        {/* ─────────────────────────────────────────────────────────────────
            STAGE 6: OPENING SUMMARY
           ───────────────────────────────────────────────────────────────── */}
        {stage === 'summary' && activeReveal && summaryStats && (
          <section
            data-testid="pack-summary-stage"
            className="flex-1 flex flex-col gap-6 py-2"
          >
            <div className="border border-[#5A4932]/65 bg-[#0F1117]/95 p-5 flex flex-col gap-4">
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-4">
                <div>
                  <p className="text-[10px] uppercase tracking-[0.24em] text-[#C5AD82]">
                    Resumo da Abertura
                  </p>
                  <h2 className="font-display text-2xl font-semibold text-[#F6F0E3]">
                    {PACK_SPECS.find((s) => s.type === activeReveal.packType)?.name ??
                      PACK_PACKAGING_CONFIG[activeReveal.packType].shortTitle}
                  </h2>
                </div>

                {/* Unboxed Tabular Summary Metrics */}
                <div className="flex flex-wrap items-center gap-x-6 gap-y-2 tabular-nums text-[12px]">
                  <div>
                    <span className="block text-[9.5px] uppercase tracking-wider text-[#928876]">
                      Novas
                    </span>
                    <strong className="text-[16px] text-[#9ECFC5]">{summaryStats.newCards}</strong>
                  </div>
                  {summaryStats.newHeroes > 0 && (
                    <div>
                      <span className="block text-[9.5px] uppercase tracking-wider text-[#928876]">
                        Novos Heróis
                      </span>
                      <strong className="text-[16px] text-[#F2C97D]">
                        {summaryStats.newHeroes}
                      </strong>
                    </div>
                  )}
                  <div>
                    <span className="block text-[9.5px] uppercase tracking-wider text-[#928876]">
                      Duplicatas
                    </span>
                    <strong className="text-[16px] text-[#D8CEBC]">
                      {summaryStats.duplicates}
                    </strong>
                  </div>
                  <div>
                    <span className="block text-[9.5px] uppercase tracking-wider text-[#928876]">
                      Convertidos
                    </span>
                    <strong className="text-[16px] text-[#F4DDA8]">
                      +{summaryStats.converted} pts
                    </strong>
                  </div>
                  <div>
                    <span className="block text-[9.5px] uppercase tracking-wider text-[#928876]">
                      Variantes UR
                    </span>
                    <strong
                      className={`text-[16px] ${
                        summaryStats.urCount > 0 ? 'text-[#F4D28C]' : 'text-[#8C8475]'
                      }`}
                    >
                      {summaryStats.urCount}
                    </strong>
                  </div>
                </div>
              </div>

              {/* Distinct UR Unlock List (separated clearly from base card discoveries) */}
              {activeReveal.unlockedFinishes.length > 0 && (
                <div
                  data-testid="summary-ur-unlocks"
                  className="px-4 py-3 bg-[#1A150E] border border-[#F2C97D]/70 flex flex-col gap-1.5"
                >
                  <p className="font-display text-[11px] font-semibold uppercase tracking-[0.2em] text-[#F4D28C] flex items-center gap-1.5">
                    <Sparkles size={13} />
                    <span>
                      Acabamento{activeReveal.unlockedFinishes.length > 1 ? 's' : ''} UR
                      Desbloqueado{activeReveal.unlockedFinishes.length > 1 ? 's' : ''}
                    </span>
                  </p>
                  <div className="flex flex-wrap gap-3 text-[12px]">
                    {activeReveal.unlockedFinishes.map((u) => {
                      const c = getCard(u.cardId);
                      const fm = CARD_FINISH_META[u.finishId];
                      return (
                        <button
                          key={`${u.cardId}-${u.finishId}-${u.slotIndex}`}
                          type="button"
                          onClick={() => {
                            setInspectCardId(u.cardId);
                            setInspectPreviewFinish(u.finishId);
                          }}
                          className="inline-flex items-center gap-2 px-2.5 py-1 bg-[#100E0A] border border-[#C59B57]/60 hover:border-[#F2C97D] cursor-pointer"
                        >
                          <span className={`w-4 h-4 border border-white/30 ${fm.swatchClass}`} />
                          <span className="text-[#F5EFE2] font-medium">{c.name}</span>
                          <span style={{ color: fm.accentColor }}>{fm.label}</span>
                        </button>
                      );
                    })}
                  </div>
                  <p className="text-[10.5px] text-[#B8AE9A]">
                    Variantes UR obtidas em booster são desbloqueadas sem equipar automaticamente.
                    Clique na carta ou acesse Coleção → Variantes para ativá-las.
                  </p>
                </div>
              )}

              {/* Newly Completed Archetype Achievement (§15) */}
              {activeReveal.completedArchetypes && activeReveal.completedArchetypes.length > 0 && (
                <div className="px-4 py-2.5 bg-[#121C18] border border-[#81A7A0]/65 flex items-center gap-2.5 text-[12px] text-[#DCECE8]">
                  <Trophy size={16} className="text-[#F2C97D] shrink-0" />
                  <span>
                    <strong>Coleção de Arquétipo Completa!</strong>{' '}
                    {activeReveal.completedArchetypes
                      .map((a) => ARCHETYPE_META[a].label)
                      .join(', ')}
                    .
                  </span>
                </div>
              )}

              {/* 4 Opened Cards Showcase Grid */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 pt-1">
                {activeReveal.cards.map((entry, idx) => {
                  const card = getCard(entry.cardId);
                  const showcaseFinish: CardFinishId | 'normal' =
                    entry.unlockedFinishId ??
                    resolvePlayerCardFinish(
                      entry.cardId,
                      selectedCardFinishes,
                      unlockedCardFinishes
                    );
                  return (
                    <div
                      key={`${activeReveal.transactionId}-sum-${idx}`}
                      className="flex flex-col items-center gap-2 p-2.5 bg-[#0B0C10] border border-white/10"
                    >
                      <div className={`w-full max-w-[208px] ${CARD_ASPECT_CLASS}`}>
                        <GameCard
                          card={card}
                          size="grid"
                          customArtUrl={customArtMap[card.id]}
                          finishId={showcaseFinish}
                          reducedMotion={reducedMotion}
                          onClick={() => {
                            setInspectCardId(card.id);
                            setInspectPreviewFinish(entry.unlockedFinishId ?? undefined);
                          }}
                        />
                      </div>
                      <div className="w-full text-center text-[11px] flex flex-col gap-0.5">
                        <span className="text-[#9E9482] text-[9.5px] uppercase tracking-[0.14em]">
                          {entry.slotLabel}
                        </span>
                        {entry.isNew ? (
                          <span className="text-[#9ECFC5] font-semibold">
                            Nova · {entry.newOwnedCount}/{card.isHero ? 1 : 2}
                          </span>
                        ) : entry.isDuplicate ? (
                          <span className="text-[#E6CA8E] tabular-nums">
                            Duplicata · +{entry.convertedPoints} pts
                          </span>
                        ) : (
                          <span className="text-[#D2C7B4] tabular-nums">
                            Adicionada · {entry.newOwnedCount}/{card.isHero ? 1 : 2}
                          </span>
                        )}
                        {entry.unlockedFinishId && (
                          <span className="text-[#F4D28C] font-semibold text-[10.5px]">
                            UR Desbloqueada · {CARD_FINISH_META[entry.unlockedFinishId].label}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Updated Collection Line & Actions */}
              <div className="pt-3 border-t border-white/10 flex flex-wrap items-center justify-between gap-3">
                <p className="text-[11.5px] text-[#A89F8D] tabular-nums">
                  Coleção atual:{' '}
                  <strong className="text-[#ECE4D4]">
                    {progress.ownedUnique}/{progress.totalUnique} únicas
                  </strong>{' '}
                  · {progress.ownedCopies}/{progress.maxCopies} cópias ·{' '}
                  <strong className="text-[#E6D4F0]">
                    {progress.urUnlocked}/{progress.urTotal} UR
                  </strong>
                </p>

                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    data-testid="summary-return-box"
                    onClick={() => {
                      soundFx.play('click');
                      handleFinishRevealTo('box_open');
                    }}
                    className="px-4 py-2 bg-[#15181F] border border-white/18 text-[12px] text-[#E0D6C4] hover:border-[#C59B57]/75 cursor-pointer"
                  >
                    Voltar ao Expositor
                  </button>
                  {onOpenCollection && (summaryStats.newCards > 0 || summaryStats.urCount > 0) && (
                    <button
                      type="button"
                      data-testid="summary-open-collection"
                      onClick={() => {
                        soundFx.play('click');
                        handleFinishRevealTo('collection');
                      }}
                      className="px-4 py-2 bg-[#171B22] border border-[#81A7A0]/65 text-[12px] text-[#D8ECE8] hover:border-[#9ECFC5] cursor-pointer"
                    >
                      Ver Coleção
                    </button>
                  )}
                  <button
                    type="button"
                    data-testid="summary-open-another"
                    onClick={() => {
                      soundFx.play('click');
                      handleFinishRevealTo('booster_preview');
                    }}
                    className="px-5 py-2 bg-[#A85E32] border border-[#F2B45B] font-display text-[12px] font-semibold uppercase tracking-[0.14em] text-[#0D0E11] hover:bg-[#BE6D3C] cursor-pointer"
                  >
                    Abrir outro Booster
                  </button>
                </div>
              </div>
            </div>
          </section>
        )}
      </main>

      {/* ══ STRICTLY DEV-ONLY POINTS TESTING FOOTER (§14) ══
          Dead-code eliminated in production builds because Vite statically replaces import.meta.env.DEV with false. */}
      {import.meta.env.DEV && devProps.onDevAddPoints && (
        <footer
          data-testid="dev-tools-footer"
          className="relative z-10 mt-auto border-t border-dashed border-[#8E6A3A]/55 bg-[#0A0908]/95"
        >
          <div className="max-w-[1380px] mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-[10.5px] uppercase tracking-[0.2em] text-[#B8945E]">
              <Wrench size={12} />
              <span>FERRAMENTAS DE DESENVOLVIMENTO</span>
              {devNotice && (
                <span className="ml-2 normal-case tracking-normal text-[#9ECFC5]">{devNotice}</span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {[1_000, 10_000, 50_000, 100_000].map((amount) => (
                <button
                  key={amount}
                  type="button"
                  data-testid={`dev-add-points-${amount}`}
                  onClick={() => {
                    devProps.onDevAddPoints?.(amount);
                    setDevNotice(`+${amount.toLocaleString('pt-BR')} pontos adicionados`);
                    window.setTimeout(() => setDevNotice(null), 2200);
                  }}
                  className="px-2.5 py-1 bg-[#18130D] border border-[#8E6A3A]/60 text-[11px] font-medium tabular-nums text-[#E8CFA1] hover:border-[#F2B45B] hover:bg-[#231B12] cursor-pointer"
                >
                  +{amount.toLocaleString('pt-BR')} Pontos
                </button>
              ))}
            </div>
          </div>
        </footer>
      )}

      {/* Card Inspection Modal (with live VARIANTES toggle if unlocked/owned) */}
      {inspectCard && (
        <CardInspectModal
          card={inspectCard}
          customArtUrl={customArtMap[inspectCard.id]}
          ownedCount={collection[inspectCard.id] ?? 0}
          finishId={
            inspectPreviewFinish ??
            resolvePlayerCardFinish(inspectCard.id, selectedCardFinishes, unlockedCardFinishes)
          }
          enableVariants={Boolean(onSelectCardFinish && onUnlockCardFinish)}
          unlockedFinishes={unlockedCardFinishes[inspectCard.id] ?? []}
          selectedFinish={selectedCardFinishes[inspectCard.id] ?? 'normal'}
          points={points}
          onSelectFinish={onSelectCardFinish}
          onUnlockFinish={onUnlockCardFinish}
          reducedMotion={reducedMotion}
          onClose={() => {
            setInspectCardId(null);
            setInspectPreviewFinish(undefined);
          }}
        />
      )}
    </div>
  );
};
