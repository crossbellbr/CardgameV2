import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronUp,
  CopyPlus,
  Eye,
  Plus,
  Save,
  Search,
  Sparkles,
  Swords,
  Trash2,
  Trophy,
} from 'lucide-react';
import {
  Archetype,
  ARCHETYPE_META,
  CardCategory,
  CardClass,
  CardDefinition,
  CARDS,
  DeckDefinition,
  getCard,
  getMonsterClass,
  Rarity,
  RARITY_META,
  STARTER_DECKS,
} from '../data/cards';
import { validateDeck } from '../engine/economy';
import { canAddCardToDraft } from '../engine/deckBuilderRules';
import {
  cardHasFinishes,
  CardFinishId,
  getCardAvailableFinishes,
  getCollectorProgress,
  getUnlockedFinishesForCard,
  resolvePlayerCardFinish,
} from '../data/cardFinishes';
import { GameCard } from './GameCard';
import { ArchetypeCrest, HeroCrownIcon, HollowStarEmblem, RaritySealIcon } from './GameIcons';
import { CardInspectModal } from './CardInspectModal';

interface CollectionAndDecksViewProps {
  points?: number;
  collection: Record<number, number>;
  unlockedCardFinishes?: Record<number, CardFinishId[]>;
  selectedCardFinishes?: Record<number, CardFinishId>;
  customDecks: DeckDefinition[];
  selectedPlayerDeckId: string;
  customArtMap: Record<number, string>;
  reducedMotion?: boolean;
  onSelectCardFinish?: (cardId: number, finishId: CardFinishId | 'normal') => void;
  onUnlockCardFinish?: (cardId: number, finishId: CardFinishId) => { ok: boolean; error?: string };
  onSelectActiveDeck: (deckId: string) => void;
  onSaveCustomDeck: (deck: DeckDefinition) => void;
  onDeleteCustomDeck: (deckId: string) => void;
  onPlayWithDeck: (deckId: string) => void;
  onBack: () => void;
}

export const CollectionAndDecksView: React.FC<CollectionAndDecksViewProps> = ({
  points = 0,
  collection,
  unlockedCardFinishes = {},
  selectedCardFinishes = {},
  customDecks,
  selectedPlayerDeckId,
  customArtMap,
  reducedMotion = false,
  onSelectCardFinish,
  onUnlockCardFinish,
  onSelectActiveDeck,
  onSaveCustomDeck,
  onDeleteCustomDeck,
  onPlayWithDeck,
  onBack,
}) => {
  const [tab, setTab] = useState<'collection' | 'builder'>('collection');
  const [archFilter, setArchFilter] = useState<Archetype | 'all'>('all');
  const [catFilter, setCatFilter] = useState<CardCategory | 'all'>('all');
  const [classFilter, setClassFilter] = useState<CardClass | 'all'>('all');
  const [rarityFilter, setRarityFilter] = useState<Rarity | 'all'>('all');
  const [ownFilter, setOwnFilter] = useState<'all' | 'owned' | 'missing' | 'ur_eligible' | 'ur_unlocked'>('all');
  const [showCollectorBars, setShowCollectorBars] = useState(false);
  const [query, setQuery] = useState('');
  const [inspectCard, setInspectCard] = useState<CardDefinition | null>(null);

  const allDecks = useMemo(() => [...STARTER_DECKS, ...customDecks], [customDecks]);

  // Deck builder draft state
  const initialDeck =
    allDecks.find((d) => d.id === selectedPlayerDeckId) ?? STARTER_DECKS[0];
  const [editingDeckId, setEditingDeckId] = useState<string>(initialDeck.id);
  const [draftName, setDraftName] = useState<string>(initialDeck.name);
  const [draftCards, setDraftCards] = useState<number[]>([...initialDeck.cards]);
  const [isStarterSelected, setIsStarterSelected] = useState<boolean>(
    STARTER_DECKS.some((d) => d.id === initialDeck.id)
  );
  const [builderNotice, setBuilderNotice] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const loadDeckIntoBuilder = (deck: DeckDefinition) => {
    setEditingDeckId(deck.id);
    setDraftName(deck.name);
    setDraftCards([...deck.cards]);
    setIsStarterSelected(STARTER_DECKS.some((d) => d.id === deck.id));
    setBuilderNotice(null);
    setConfirmDeleteId(null);
  };

  const startNewDeck = () => {
    const id = `custom-${Date.now()}`;
    setEditingDeckId(id);
    setDraftName(`Deck Personalizado ${customDecks.length + 1}`);
    setDraftCards([]);
    setIsStarterSelected(false);
    setBuilderNotice('Novo deck iniciado. Adicione 30 cartas da sua coleção.');
  };

  const duplicateCurrentDeck = () => {
    const id = `custom-${Date.now()}`;
    const check = validateDeck(draftCards, collection);
    setEditingDeckId(id);
    setDraftName(`${draftName} (Cópia)`);
    setDraftCards([...draftCards]);
    setIsStarterSelected(false);
    setBuilderNotice(
      check.missingCards.length > 0
        ? `Cópia criada. ${check.missingCards.length} carta(s) excedem sua coleção atual — ajuste ou remova as cópias não possuídas para salvar.`
        : 'Cópia editável criada. Faça seus ajustes e clique em Salvar.'
    );
  };

  const handleStripUnownedCopies = () => {
    if (isStarterSelected) return;
    const kept: number[] = [];
    const seen: Record<number, number> = {};
    for (const id of draftCards) {
      const owned = Math.max(0, Math.floor(collection[id] ?? 0));
      const used = seen[id] ?? 0;
      if (used < owned) {
        kept.push(id);
        seen[id] = used + 1;
      }
    }
    const removed = draftCards.length - kept.length;
    setDraftCards(kept);
    setBuilderNotice(
      removed > 0
        ? `${removed} cópia${removed > 1 ? 's' : ''} não possuída${removed > 1 ? 's' : ''} removida${removed > 1 ? 's' : ''}. Complete até 30 cartas com sua coleção.`
        : 'Todas as cartas do rascunho pertencem à sua coleção.'
    );
  };

  const draftCounts = useMemo(() => {
    const map: Record<number, number> = {};
    for (const id of draftCards) map[id] = (map[id] ?? 0) + 1;
    return map;
  }, [draftCards]);

  const validation = useMemo(
    () => validateDeck(draftCards, isStarterSelected ? undefined : collection),
    [draftCards, isStarterSelected, collection]
  );

  const collectorProgress = useMemo(
    () => getCollectorProgress(collection, unlockedCardFinishes),
    [collection, unlockedCardFinishes]
  );
  const ownedUnique = collectorProgress.ownedUnique;
  const totalCopiesOwned = collectorProgress.ownedCopies;
  const maxPossibleCopies = collectorProgress.maxCopies;

  const filteredCards = useMemo(() => {
    const q = query.trim().toLowerCase();
    return CARDS.filter((c) => {
      if (archFilter !== 'all' && c.archetype !== archFilter) return false;
      if (catFilter !== 'all' && c.category !== catFilter) return false;
      if (classFilter !== 'all' && getMonsterClass(c) !== classFilter) return false;
      if (rarityFilter !== 'all' && c.rarity !== rarityFilter) return false;
      const owned = collection[c.id] ?? 0;
      if (ownFilter === 'owned' && owned <= 0) return false;
      if (ownFilter === 'missing' && owned > 0) return false;
      if (ownFilter === 'ur_eligible' && !cardHasFinishes(c.id)) return false;
      if (
        ownFilter === 'ur_unlocked' &&
        getUnlockedFinishesForCard(c.id, unlockedCardFinishes).length === 0
      ) {
        return false;
      }
      if (
        q &&
        !c.name.toLowerCase().includes(q) &&
        !c.code.includes(q) &&
        !c.effectText.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [archFilter, catFilter, classFilter, rarityFilter, ownFilter, query, collection, unlockedCardFinishes]);

  const handleAddCardToDraft = (card: CardDefinition) => {
    const eligibility = canAddCardToDraft(card, draftCards, collection, isStarterSelected);
    if (!eligibility.allowed) {
      // Blocked cards are already disabled in the UI; ignore silently without mutating draft.
      return;
    }
    setBuilderNotice(null);
    setDraftCards((prev) => [...prev, card.id].sort((a, b) => a - b));
  };

  const handleRemoveCardFromDraft = (cardId: number) => {
    if (isStarterSelected) return;
    setDraftCards((prev) => {
      const idx = prev.indexOf(cardId);
      if (idx === -1) return prev;
      const copy = [...prev];
      copy.splice(idx, 1);
      return copy;
    });
    setBuilderNotice(null);
  };

  const handleSaveDraft = () => {
    if (isStarterSelected) return;
    if (!validation.valid) {
      setBuilderNotice(validation.errors[0] ?? 'Corrija os erros do deck antes de salvar.');
      return;
    }
    const cleanName = draftName.trim() || 'Deck sem nome';
    const dominantArch = ([
      'ferruneos',
      'vigilia',
      'orun',
      'miriades',
      'companhia',
      'seiva',
      'independent',
    ] as Archetype[]).reduce(
      (best, curr) => (archDistribution[curr] > archDistribution[best] ? curr : best),
      'independent' as Archetype
    );
    const deck: DeckDefinition = {
      id: editingDeckId,
      name: cleanName,
      archetypeFocus: dominantArch,
      description: 'Deck personalizado montado a partir da sua coleção local.',
      isStarter: false,
      cards: [...draftCards].sort((a, b) => a - b),
    };
    onSaveCustomDeck(deck);
    setBuilderNotice(`Deck "${cleanName}" salvo com sucesso.`);
  };

  const uniqueDraftEntries = useMemo(() => {
    return Object.entries(draftCounts)
      .map(([idStr, count]) => ({ card: getCard(Number(idStr)), count }))
      .sort((a, b) => {
        if (a.card.isHero !== b.card.isHero) return a.card.isHero ? -1 : 1;
        return a.card.id - b.card.id;
      });
  }, [draftCounts]);

  const archDistribution = useMemo(() => {
    const counts: Record<Archetype, number> = {
      ferruneos: 0,
      vigilia: 0,
      orun: 0,
      miriades: 0,
      companhia: 0,
      seiva: 0,
      independent: 0,
    };
    for (const id of draftCards) counts[getCard(id).archetype]++;
    return counts;
  }, [draftCards]);

  return (
    <div className="min-h-[100dvh] w-full overflow-x-hidden bg-[#0D0E11] text-[#ECE6D8] flex flex-col">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-3.5 border-b border-white/10 bg-[#12151A]">
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-2 px-3 py-1.5 bg-[#1B1F26] hover:bg-[#252A33] border border-white/15 text-sm cursor-pointer"
          >
            <ArrowLeft size={15} />
            <span>Menu</span>
          </button>
          <HollowStarEmblem size={24} className="hidden sm:inline-block shrink-0" />
          <div className="flex items-center gap-1 border border-white/12 bg-[#0E1115] p-0.5">
            <button
              type="button"
              onClick={() => setTab('collection')}
              className={`px-4 py-1.5 text-xs font-semibold cursor-pointer ${
                tab === 'collection'
                  ? 'bg-[#B36634] text-[#0D0E11]'
                  : 'text-[#C8C0B0] hover:text-[#F4EFE4]'
              }`}
            >
              Coleção ({CARDS.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('builder')}
              className={`px-4 py-1.5 text-xs font-semibold cursor-pointer ${
                tab === 'builder'
                  ? 'bg-[#B36634] text-[#0D0E11]'
                  : 'text-[#C8C0B0] hover:text-[#F4EFE4]'
              }`}
            >
              Construtor de Decks
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs tabular-nums text-[#C8C0B0]">
          <span>
            Únicas: <strong className="text-[#F4EFE4]">{ownedUnique}/{CARDS.length}</strong>
          </span>
          <span>·</span>
          <span>
            Cópias: <strong className="text-[#F2B45B]">{totalCopiesOwned}/{maxPossibleCopies}</strong>
          </span>
          <span>·</span>
          <span>
            Heróis:{' '}
            <strong className="text-[#F2C97D]">
              {collectorProgress.heroesOwned}/{collectorProgress.heroesTotal}
            </strong>
          </span>
          <span>·</span>
          <span>
            UR:{' '}
            <strong className="text-[#E6D4F0]">
              {collectorProgress.urUnlocked}/{collectorProgress.urTotal}
            </strong>
          </span>
          <button
            type="button"
            onClick={() => setShowCollectorBars((v) => !v)}
            className="inline-flex items-center gap-1 text-[10.5px] uppercase tracking-wider text-[#B8AC96] hover:text-[#F2C97D] cursor-pointer"
          >
            <span>Arquétipos</span>
            {showCollectorBars ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
          </button>
        </div>
      </div>

      {showCollectorBars && (
        <div className="px-6 py-2.5 border-b border-white/10 bg-[#0E1116] grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
          {collectorProgress.byArchetype.map((row) => {
            const pct = row.totalUnique > 0 ? (row.ownedUnique / row.totalUnique) * 100 : 0;
            return (
              <div
                key={row.archetype}
                className="bg-[#13161E] border border-white/10 px-2.5 py-1.5 flex flex-col gap-1"
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[10px] font-medium text-[#E8DFCE] truncate">
                    {row.label}
                  </span>
                  {row.complete && <Trophy size={11} className="text-[#F2B45B] shrink-0" />}
                </div>
                <div className="h-1 w-full bg-[#20242E] overflow-hidden">
                  <div
                    className="h-full"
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

      {/* Filters bar */}
      <div className="px-4 sm:px-6 py-2.5 border-b border-white/10 bg-[#101318] flex flex-wrap items-center gap-2 text-xs">
        <div className="relative min-w-[190px] flex-1 max-w-xs">
          <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[#8E877A]" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar nome, código ou efeito..."
            className="w-full pl-8 pr-2.5 py-1.5 bg-[#161A21] border border-white/15 text-xs text-[#F4EFE4] focus:border-[#F2B45B] focus:outline-none"
          />
        </div>

        <select
          aria-label="Filtrar arquétipo"
          value={archFilter}
          onChange={(e) => setArchFilter(e.target.value as Archetype | 'all')}
          className="px-2.5 py-1.5 bg-[#161A21] border border-white/15 text-[#ECE6D8] cursor-pointer"
        >
          <option value="all">Todos os Arquétipos</option>
          <option value="ferruneos">Ferrúneos</option>
          <option value="vigilia">Vigília de Véspera</option>
          <option value="orun">Despertos de Orun</option>
          <option value="miriades">Miríades</option>
          <option value="companhia">Companhia do Elo</option>
          <option value="seiva">Círculo da Seiva</option>
          <option value="independent">Independentes</option>
        </select>

        <select
          aria-label="Filtrar tipo"
          value={catFilter}
          onChange={(e) => setCatFilter(e.target.value as CardCategory | 'all')}
          className="px-2.5 py-1.5 bg-[#161A21] border border-white/15 text-[#ECE6D8] cursor-pointer"
        >
          <option value="all">Todos os Tipos</option>
          <option value="monster">Invocações</option>
          <option value="spell">Magias / Equip.</option>
          <option value="response">Cartas Resposta</option>
        </select>

        <select
          aria-label="Filtrar classe"
          value={classFilter}
          onChange={(e) => setClassFilter(e.target.value as CardClass | 'all')}
          className="px-2.5 py-1.5 bg-[#161A21] border border-white/15 text-[#ECE6D8] cursor-pointer"
        >
          <option value="all">Todas as Classes</option>
          <option value="Guerreiro">Guerreiro</option>
          <option value="Mago">Mago</option>
          <option value="Guardião">Guardião</option>
          <option value="Ladino">Ladino</option>
          <option value="Monstro">Monstro</option>
          <option value="Arqueiro">Arqueiro</option>
        </select>

        <select
          aria-label="Filtrar raridade"
          value={rarityFilter}
          onChange={(e) => setRarityFilter(e.target.value as Rarity | 'all')}
          className="px-2.5 py-1.5 bg-[#161A21] border border-white/15 text-[#ECE6D8] cursor-pointer"
        >
          <option value="all">Todas as Raridades</option>
          <option value="common">Comum</option>
          <option value="uncommon">Incomum</option>
          <option value="rare">Rara</option>
          <option value="epic">Épica</option>
          <option value="legendary">Lendária</option>
        </select>

        <select
          aria-label="Filtrar posse"
          value={ownFilter}
          onChange={(e) =>
            setOwnFilter(
              e.target.value as 'all' | 'owned' | 'missing' | 'ur_eligible' | 'ur_unlocked'
            )
          }
          className="px-2.5 py-1.5 bg-[#161A21] border border-white/15 text-[#ECE6D8] cursor-pointer"
        >
          <option value="all">Todas ({CARDS.length})</option>
          <option value="owned">Possuídas ({ownedUnique})</option>
          <option value="missing">Faltando ({CARDS.length - ownedUnique})</option>
          <option value="ur_eligible">Com variante UR (23)</option>
          <option value="ur_unlocked">
            UR desbloqueada ({collectorProgress.urUnlocked})
          </option>
        </select>

        <span className="ml-auto text-[11px] text-[#8E877A] tabular-nums">
          Exibindo {filteredCards.length} cartas
        </span>
      </div>

      {/* Main Content */}
      {tab === 'collection' ? (
        <main className="flex-1 p-4 sm:p-6 max-w-[1640px] w-full mx-auto">
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3 sm:gap-4">
            {filteredCards.map((card) => {
              const owned = collection[card.id] ?? 0;
              const totalUr = getCardAvailableFinishes(card.id).length;
              const unlockedUr =
                totalUr > 0 ? getUnlockedFinishesForCard(card.id, unlockedCardFinishes).length : 0;
              const activeFinish = resolvePlayerCardFinish(
                card.id,
                selectedCardFinishes,
                unlockedCardFinishes
              );
              return (
                <div key={card.id} className="relative aspect-[5/7.1] w-full">
                  <GameCard
                    card={card}
                    size="grid"
                    customArtUrl={customArtMap[card.id]}
                    ownedCount={owned}
                    finishId={activeFinish}
                    locked={owned === 0}
                    reducedMotion={reducedMotion}
                    onClick={() => setInspectCard(card)}
                  />
                  {totalUr > 0 && (
                    <span
                      title={`${unlockedUr}/${totalUr} variantes UR desbloqueadas`}
                      className={`pointer-events-none absolute top-7 left-1.5 z-20 inline-flex items-center gap-0.5 px-1 py-0.5 border text-[8px] font-semibold tabular-nums leading-none ${
                        unlockedUr > 0
                          ? 'bg-[#19140E]/92 border-[#E6C27A]/75 text-[#F4DDA8]'
                          : 'bg-[#0C0E13]/84 border-white/18 text-[#ABA190]'
                      }`}
                    >
                      <Sparkles size={8} />
                      {unlockedUr}/{totalUr}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </main>
      ) : (
        <div className="flex-1 grid grid-cols-1 lg:grid-cols-[1fr_340px] items-start min-h-0">
          {/* Card Pool */}
          <main className="p-4 sm:p-5 min-w-0">
            <p className="text-[11px] text-[#9C9588] mb-3">
              {isStarterSelected
                ? 'Deck Pronto · Gratuito para jogar (somente leitura). Você pode inspecionar as cartas ou clicar em Duplicar para montar sua versão.'
                : 'Clique em cartas disponíveis para adicionar ao deck. Cartas não possuídas ou esgotadas ficam bloqueadas — use o ícone de lupa ou clique direito para inspecionar.'}
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 gap-3">
              {filteredCards.map((card) => {
                const eligibility = canAddCardToDraft(
                  card,
                  draftCards,
                  collection,
                  isStarterSelected
                );
                const isAddDisabled = !isStarterSelected && !eligibility.allowed;
                return (
                  <div
                    key={card.id}
                    className="relative aspect-[5/7.1] w-full group"
                    data-builder-card-id={card.id}
                    data-builder-disabled={isAddDisabled ? 'true' : 'false'}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      setInspectCard(card);
                    }}
                  >
                    <GameCard
                      card={card}
                      size="grid"
                      customArtUrl={customArtMap[card.id]}
                      ownedCount={eligibility.owned}
                      deckCount={eligibility.inDeck}
                      finishId={resolvePlayerCardFinish(
                        card.id,
                        selectedCardFinishes,
                        unlockedCardFinishes
                      )}
                      locked={eligibility.owned === 0}
                      disabled={isAddDisabled}
                      dimmed={isAddDisabled && eligibility.owned > 0}
                      statusTag={
                        !isStarterSelected && eligibility.badgeLabel && eligibility.owned > 0
                          ? eligibility.badgeLabel
                          : undefined
                      }
                      reducedMotion={reducedMotion}
                      ariaLabel={
                        isStarterSelected
                          ? `Inspecionar ${card.name}`
                          : eligibility.allowed
                          ? `Adicionar ${card.name} ao deck (${eligibility.inDeck}/${eligibility.maxAllowed})`
                          : `${card.name} indisponível: ${eligibility.tooltip}`
                      }
                      onClick={() =>
                        isStarterSelected
                          ? setInspectCard(card)
                          : handleAddCardToDraft(card)
                      }
                    />
                    {/* Dedicated unobtrusive inspect button — lets players view blocked cards without triggering add */}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setInspectCard(card);
                      }}
                      title={`Inspecionar ${card.name}`}
                      aria-label={`Inspecionar ${card.name}`}
                      className="absolute top-1 left-1 z-30 p-1 bg-[#0C0E12]/88 hover:bg-[#1E242E] border border-white/20 text-[#C8C0B0] hover:text-[#F2B45B] opacity-0 group-hover:opacity-100 focus-visible:opacity-100 transition-opacity cursor-pointer"
                    >
                      <Eye size={11} />
                    </button>
                  </div>
                );
              })}
            </div>
          </main>

          {/* Deck Editor Rail */}
          <aside className="border-t lg:border-t-0 lg:border-l border-white/10 bg-[#111419] flex flex-col min-h-0 lg:sticky lg:top-0 lg:max-h-[100dvh]">
            <div className="p-4 border-b border-white/10 space-y-3">
              <div className="flex items-center gap-1.5">
                <select
                  aria-label="Selecionar deck"
                  value={editingDeckId}
                  onChange={(e) => {
                    const found = allDecks.find((d) => d.id === e.target.value);
                    if (found) loadDeckIntoBuilder(found);
                  }}
                  className="flex-1 min-w-0 px-2.5 py-1.5 bg-[#171B22] border border-white/15 text-xs text-[#F4EFE4] cursor-pointer"
                >
                  <optgroup label="Decks Prontos · Gratuitos para jogar">
                    {STARTER_DECKS.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name} (Pronto)
                      </option>
                    ))}
                  </optgroup>
                  {customDecks.length > 0 && (
                    <optgroup label="Seus Decks">
                      {customDecks.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.name}
                        </option>
                      ))}
                    </optgroup>
                  )}
                </select>
                <button
                  type="button"
                  onClick={startNewDeck}
                  title="Criar novo deck"
                  className="p-1.5 bg-[#1B2028] hover:bg-[#252C37] border border-white/15 cursor-pointer"
                >
                  <Plus size={14} />
                </button>
                <button
                  type="button"
                  onClick={duplicateCurrentDeck}
                  title="Duplicar deck"
                  className="p-1.5 bg-[#1B2028] hover:bg-[#252C37] border border-white/15 cursor-pointer"
                >
                  <CopyPlus size={14} />
                </button>
              </div>

              <input
                type="text"
                disabled={isStarterSelected}
                value={draftName}
                onChange={(e) => setDraftName(e.target.value)}
                maxLength={40}
                className="w-full px-2.5 py-1.5 bg-[#0E1115] border border-white/15 text-sm font-display font-semibold text-[#F4EFE4] disabled:opacity-75 focus:border-[#F2B45B] focus:outline-none"
              />

              {/* Live deck metrics & validation */}
              <div className="flex items-center justify-between text-xs tabular-nums">
                <span className={draftCards.length === 30 ? 'text-[#81A7A0] font-semibold' : 'text-[#F2B45B] font-semibold'}>
                  Cartas: {draftCards.length}/30
                </span>
                <span className={validation.heroCount <= 1 ? 'text-[#C8C0B0]' : 'text-[#E06D58]'}>
                  Herói: {validation.heroCount}/1
                </span>
                <span className={validation.valid ? 'text-[#81A7A0]' : 'text-[#E06D58]'}>
                  {validation.valid ? 'Válido' : 'Incompleto'}
                </span>
              </div>

              {/* Archetype bar */}
              <div className="h-1.5 w-full bg-[#1B1F27] flex overflow-hidden">
                {([
                  'ferruneos',
                  'vigilia',
                  'orun',
                  'miriades',
                  'companhia',
                  'seiva',
                  'independent',
                ] as Archetype[]).map((a) => {
                  const pct = draftCards.length > 0 ? (archDistribution[a] / draftCards.length) * 100 : 0;
                  if (pct <= 0) return null;
                  return (
                    <div
                      key={a}
                      style={{ width: `${pct}%`, backgroundColor: ARCHETYPE_META[a].primary }}
                      title={`${ARCHETYPE_META[a].label}: ${archDistribution[a]}`}
                    />
                  );
                })}
              </div>

              {isStarterSelected && (
                <p className="text-[10.5px] text-[#81A7A0] leading-snug">
                  Deck Pronto · Gratuito para jogar (não concede propriedade das cartas não possuídas).
                </p>
              )}

              {builderNotice && (
                <p className="text-[11px] text-[#F2B45B] leading-snug">{builderNotice}</p>
              )}
              {!validation.valid && validation.errors.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-[11px] text-[#D99B8C] leading-snug">{validation.errors[0]}</p>
                  {!isStarterSelected && validation.missingCards.length > 0 && (
                    <button
                      type="button"
                      data-testid="strip-unowned-btn"
                      onClick={handleStripUnownedCopies}
                      className="w-full py-1.5 px-2.5 bg-[#2B1917] hover:bg-[#3A211E] border border-[#E06D58]/70 text-[11px] font-semibold text-[#F4D8D2] cursor-pointer"
                    >
                      Remover cópias não possuídas ({validation.missingCards.reduce((s, m) => s + (m.required - m.owned), 0)})
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Decklist entries */}
            <div className="flex-1 overflow-y-auto divide-y divide-white/6">
              {uniqueDraftEntries.length === 0 ? (
                <p className="p-6 text-center text-xs text-[#8E877A]">
                  Nenhuma carta adicionada ainda.
                </p>
              ) : (
                uniqueDraftEntries.map(({ card, count }) => {
                  const owned = collection[card.id] ?? 0;
                  const isMissing = !isStarterSelected && count > owned;
                  return (
                    <button
                      key={card.id}
                      type="button"
                      onClick={() =>
                        isStarterSelected
                          ? setInspectCard(card)
                          : handleRemoveCardFromDraft(card.id)
                      }
                      className={`w-full px-3.5 py-2 flex items-center justify-between gap-2 text-left text-xs cursor-pointer ${
                        isMissing
                          ? 'bg-[#2A1615]/70 hover:bg-[#381D1C]'
                          : 'hover:bg-[#1A1F27]'
                      }`}
                      title={
                        isStarterSelected
                          ? 'Clique para inspecionar'
                          : isMissing
                          ? `Possui ${owned}/${count} na coleção — clique para remover 1 cópia`
                          : 'Clique para remover 1 cópia'
                      }
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <ArchetypeCrest archetype={card.archetype} size={13} className="shrink-0" />
                        <div className="min-w-0">
                          <span className={`block truncate ${isMissing ? 'text-[#F2C3BA]' : 'text-[#ECE6D8]'}`}>
                            {card.name}
                          </span>
                          {isMissing && (
                            <span className="block text-[9.5px] text-[#E06D58] tabular-nums">
                              Possui {owned}/{count} · Faltando
                            </span>
                          )}
                        </div>
                        {card.isHero && <HeroCrownIcon size={11} className="shrink-0" />}
                      </div>
                      <div className="flex items-center gap-2 shrink-0 tabular-nums">
                        <RaritySealIcon rarity={card.rarity} size={11} />
                        <span className={`font-bold w-5 text-right ${isMissing ? 'text-[#E06D58]' : 'text-[#F2B45B]'}`}>
                          ×{count}
                        </span>
                      </div>
                    </button>
                  );
                })
              )}
            </div>

            {/* Footer actions */}
            <div className="p-3.5 border-t border-white/10 space-y-2 bg-[#0F1216]">
              <div className="grid grid-cols-2 gap-2">
                {!isStarterSelected ? (
                  <button
                    type="button"
                    disabled={!validation.valid}
                    onClick={handleSaveDraft}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-[#1D2A24] hover:bg-[#25372F] border border-[#81A7A0]/60 text-xs font-semibold text-[#D6EAE5] disabled:opacity-40 cursor-pointer"
                  >
                    <Save size={13} />
                    <span>Salvar</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={duplicateCurrentDeck}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-[#1B2028] hover:bg-[#252C37] border border-white/15 text-xs font-semibold cursor-pointer"
                  >
                    <CopyPlus size={13} />
                    <span>Duplicar</span>
                  </button>
                )}

                <button
                  type="button"
                  disabled={!allDecks.some((d) => d.id === editingDeckId)}
                  onClick={() => {
                    onSelectActiveDeck(editingDeckId);
                    setBuilderNotice('Definido como seu deck ativo.');
                  }}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-[#1B2028] hover:bg-[#252C37] border border-white/15 text-xs font-semibold disabled:opacity-40 cursor-pointer"
                >
                  <Check size={13} />
                  <span>{selectedPlayerDeckId === editingDeckId ? 'Ativo' : 'Usar Ativo'}</span>
                </button>
              </div>

              <button
                type="button"
                disabled={!allDecks.some((d) => d.id === editingDeckId)}
                onClick={() => onPlayWithDeck(editingDeckId)}
                className="w-full inline-flex items-center justify-center gap-2 px-3 py-2.5 bg-[#B36634] hover:bg-[#C6743E] border border-[#F2B45B]/80 text-xs font-display font-bold uppercase tracking-wider text-[#0D0E11] disabled:opacity-40 cursor-pointer"
              >
                <Swords size={14} />
                <span>Duelo com este Deck</span>
              </button>

              {!isStarterSelected && customDecks.some((d) => d.id === editingDeckId) && (
                confirmDeleteId === editingDeckId ? (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        onDeleteCustomDeck(editingDeckId);
                        loadDeckIntoBuilder(STARTER_DECKS[0]);
                      }}
                      className="flex-1 py-1.5 bg-[#7A2F26] border border-[#E06D58] text-[11px] font-semibold cursor-pointer"
                    >
                      Confirmar exclusão
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(null)}
                      className="px-3 py-1.5 bg-[#1B2028] border border-white/15 text-[11px] cursor-pointer"
                    >
                      Cancelar
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(editingDeckId)}
                    className="w-full inline-flex items-center justify-center gap-1 py-1 text-[11px] text-[#D99B8C] hover:text-[#E06D58] cursor-pointer"
                  >
                    <Trash2 size={12} />
                    <span>Excluir deck salvo</span>
                  </button>
                )
              )}
            </div>
          </aside>
        </div>
      )}

      <CardInspectModal
        card={inspectCard}
        customArtUrl={inspectCard ? customArtMap[inspectCard.id] : undefined}
        ownedCount={inspectCard ? collection[inspectCard.id] ?? 0 : undefined}
        finishId={
          inspectCard
            ? resolvePlayerCardFinish(
                inspectCard.id,
                selectedCardFinishes,
                unlockedCardFinishes
              )
            : 'normal'
        }
        enableVariants={Boolean(onSelectCardFinish && onUnlockCardFinish)}
        unlockedFinishes={
          inspectCard ? getUnlockedFinishesForCard(inspectCard.id, unlockedCardFinishes) : []
        }
        selectedFinish={
          inspectCard
            ? resolvePlayerCardFinish(
                inspectCard.id,
                selectedCardFinishes,
                unlockedCardFinishes
              )
            : 'normal'
        }
        points={points}
        onSelectFinish={onSelectCardFinish}
        onUnlockFinish={onUnlockCardFinish}
        enableArtExpand
        reducedMotion={reducedMotion}
        onClose={() => setInspectCard(null)}
      />
    </div>
  );
};
