import {
  Archetype,
  buildStarterCollection,
  DeckDefinition,
  findCard,
  isStarterDeckId,
  STARTER_DECKS,
} from '../data/cards';
import { OpenedPackCard, PACK_PRICES, PackType, UnlockedPackFinishEntry, validateDeck } from '../engine/economy';
import { CardFinishId, isValidCardFinishForCard } from '../data/cardFinishes';
import {
  RoguelikeRunState,
  RoguelikeRunSummary,
  sanitizeRoguelikeRun,
} from '../engine/roguelike';

/** Storage key preserved across v1 -> v2 -> v3 -> v4 -> v5 so existing player saves migrate seamlessly in place. */
export const SAVE_STORAGE_KEY = 'estrela_oca_save_v1';
export const SAVE_SCHEMA_VERSION = 5;

export type AiOpponentMode = 'random' | 'fixed';

export interface MatchHistoryRecord {
  id: string;
  playedAt: string;
  outcome: 'win' | 'loss' | 'draw' | 'forfeit';
  playerDeckName: string;
  aiDeckName: string;
  turns: number;
  playerFinalPv: number;
  aiFinalPv: number;
  pointsAwarded: number;
  reason: string;
  mode?: 'quick' | 'roguelike';
  roguelikeStage?: number;
}

export interface PackTransactionLog {
  transactionId: string;
  packType: PackType;
  openedAt: string;
  pricePaid: number;
  cardIds: number[];
  convertedPoints: number;
  /** Optional list of UR finishes unlocked in this pack (compatible with pre-v4 logs). */
  unlockedFinishes?: Array<{ cardId: number; finishId: CardFinishId }>;
}

/**
 * Persisted presentation state for an already-charged booster transaction so page reloads
 * or interruptions resume the EXACT same 4 cards and UR results without re-rolling or re-charging.
 */
export interface PendingPackReveal {
  transactionId: string;
  packType: PackType;
  openedAt: string;
  pricePaid: number;
  cards: OpenedPackCard[];
  totalConvertedPoints: number;
  nextPoints: number;
  unlockedFinishes: UnlockedPackFinishEntry[];
  /** Card slot indices (0..3) already flipped face-up by the player */
  revealedIndices: number[];
  /** Whether the physical pouch seal has already been torn open */
  torn: boolean;
  /** Optional cosmetic slot index (0..4) picked inside the display box */
  selectedBoosterSlot?: number;
  /** Archetypes newly completed by this exact pack (for collector summary highlight) */
  completedArchetypes?: Archetype[];
}

export type AnimationSpeed = 'normal' | 'fast' | 'cinematic';

export interface UserSettings {
  audioEnabled: boolean;
  audioVolume: number; // 0..1
  animationSpeed: AnimationSpeed;
  reducedMotion: boolean;
}

export interface SaveData {
  version: number;
  prologueSeen: boolean;
  tutorialCompleted: boolean;
  onboardingCompleted: boolean;
  claimedStarterDeckId: string | null;
  points: number;
  collection: Record<number, number>;
  /** Cosmetic UR finishes unlocked by cardId (kept separate from active selection). */
  unlockedCardFinishes: Record<number, CardFinishId[]>;
  /** Active cosmetic UR finish chosen by the player per cardId (omitted = Normal). */
  selectedCardFinishes: Record<number, CardFinishId>;
  /** Active uncompleted booster reveal already paid and persisted atomically. */
  pendingPackReveal: PendingPackReveal | null;
  customDecks: DeckDefinition[];
  selectedPlayerDeckId: string;
  selectedAiDeckId: string;
  aiOpponentMode: AiOpponentMode;
  matchHistory: MatchHistoryRecord[];
  processedMatchIds: string[];
  packHistory: PackTransactionLog[];
  activeRoguelikeRun: RoguelikeRunState | null;
  claimedRoguelikeRunIds: string[];
  roguelikeHistory: RoguelikeRunSummary[];
  settings: UserSettings;
  recoveredFromCorruption?: boolean;
  migratedFromVersion?: number;
}

export interface ParsedSaveResult {
  save: SaveData;
  warnings: string[];
}

export const INITIAL_POINTS = 700; // Allows opening any 1 pack right away to explore progression

const VALID_ARCHETYPES: ReadonlySet<string> = new Set<Archetype>([
  'ferruneos',
  'vigilia',
  'orun',
  'miriades',
  'companhia',
  'seiva',
  'independent',
]);

function pickDefaultAiDeck(playerStarterId: string): string {
  const other = STARTER_DECKS.find((d) => d.id !== playerStarterId);
  return other ? other.id : STARTER_DECKS[1].id;
}

/**
 * Creates a fresh v3 save.
 * When `starterDeckId` is omitted, starts awaiting first-access starter selection
 * (`onboardingCompleted: false`, empty owned `collection: {}`).
 * When `starterDeckId` is supplied, seeds ONLY that starter deck's cards (18 unique / 30 copies).
 */
export function createDefaultSave(starterDeckId?: string): SaveData {
  const validStarter =
    starterDeckId && isStarterDeckId(starterDeckId) ? starterDeckId : undefined;

  return {
    version: SAVE_SCHEMA_VERSION,
    prologueSeen: Boolean(validStarter),
    tutorialCompleted: Boolean(validStarter),
    onboardingCompleted: Boolean(validStarter),
    claimedStarterDeckId: validStarter ?? null,
    points: INITIAL_POINTS,
    collection: validStarter ? buildStarterCollection(validStarter) : {},
    unlockedCardFinishes: {},
    selectedCardFinishes: {},
    pendingPackReveal: null,
    customDecks: [],
    selectedPlayerDeckId: validStarter ?? STARTER_DECKS[0].id,
    selectedAiDeckId: validStarter ? pickDefaultAiDeck(validStarter) : STARTER_DECKS[1].id,
    aiOpponentMode: 'random',
    matchHistory: [],
    processedMatchIds: [],
    packHistory: [],
    activeRoguelikeRun: null,
    claimedRoguelikeRunIds: [],
    roguelikeHistory: [],
    settings: {
      audioEnabled: true,
      audioVolume: 0.45,
      animationSpeed: 'normal',
      reducedMotion: false,
    },
  };
}

/**
 * Marks the narrative prologue as seen (completed or skipped on first access).
 * Idempotent: returns the existing save untouched if already marked.
 */
export function markPrologueSeen(save: SaveData): SaveData {
  if (save.prologueSeen) return save;
  return {
    ...save,
    prologueSeen: true,
  };
}

/**
 * Marks the initial guided tutorial as completed (or intentionally skipped by an experienced player).
 * Idempotent: returns the existing save untouched if already marked.
 */
export function markTutorialCompleted(save: SaveData): SaveData {
  if (save.tutorialCompleted && save.prologueSeen) return save;
  return {
    ...save,
    prologueSeen: true,
    tutorialCompleted: true,
  };
}

/**
 * Claims the initial starter deck collection on first access.
 * Idempotent: if onboarding was already completed, returns the existing save untouched.
 */
export function claimInitialStarterDeck(save: SaveData, starterDeckId: string): SaveData {
  if (save.onboardingCompleted) return save;
  const chosenId = isStarterDeckId(starterDeckId) ? starterDeckId : STARTER_DECKS[0].id;
  return {
    ...save,
    version: SAVE_SCHEMA_VERSION,
    prologueSeen: true,
    tutorialCompleted: true,
    onboardingCompleted: true,
    claimedStarterDeckId: chosenId,
    collection: buildStarterCollection(chosenId),
    selectedPlayerDeckId: chosenId,
    selectedAiDeckId: pickDefaultAiDeck(chosenId),
  };
}

export function sanitizeSaveWithWarnings(raw: unknown): ParsedSaveResult | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  if (typeof obj.points !== 'number' || !Number.isFinite(obj.points) || obj.points < 0) {
    return null;
  }
  if (!obj.collection || typeof obj.collection !== 'object' || Array.isArray(obj.collection)) {
    return null;
  }

  const warnings: string[] = [];
  const rawVersion =
    typeof obj.version === 'number' && Number.isFinite(obj.version) ? obj.version : 1;

  // Detect legacy v1 / v2 saves so we migrate 100% of owned cards, points, decks, and history losslessly.
  const isLegacyV1 =
    rawVersion === 1 || (obj.onboardingCompleted === undefined && rawVersion < 2);
  const wasMigrated = rawVersion < SAVE_SCHEMA_VERSION;

  // CRITICAL: Start from an empty map — never backfill unowned starter cards!
  const cleanCollection: Record<number, number> = {};
  let droppedCollectionEntries = 0;
  for (const [k, v] of Object.entries(obj.collection as Record<string, unknown>)) {
    const id = Number(k);
    const card = Number.isInteger(id) && String(id) === k.trim() ? findCard(id) : undefined;
    if (!card || typeof v !== 'number' || !Number.isFinite(v) || v < 0) {
      droppedCollectionEntries++;
      continue;
    }
    const cap = card.isHero ? 1 : 2;
    const clamped = Math.min(cap, Math.floor(v));
    if (clamped !== v) {
      warnings.push(
        `Quantidade ajustada para ${card.name}: ${String(v)} → ${clamped} (limite da coleção).`
      );
    }
    if (clamped > 0) {
      cleanCollection[id] = clamped;
    }
  }
  if (droppedCollectionEntries > 0) {
    warnings.push(
      `${droppedCollectionEntries} entrada${droppedCollectionEntries > 1 ? 's' : ''} inválida${droppedCollectionEntries > 1 ? 's' : ''} na coleção ${droppedCollectionEntries > 1 ? 'foram ignoradas' : 'foi ignorada'}.`
    );
  }

  const hasAnyOwnedCard = Object.keys(cleanCollection).length > 0;
  let onboardingCompleted: boolean;
  let claimedStarterDeckId: string | null;

  if (isLegacyV1) {
    onboardingCompleted = hasAnyOwnedCard;
    const prevSelected =
      typeof obj.selectedPlayerDeckId === 'string' && isStarterDeckId(obj.selectedPlayerDeckId)
        ? obj.selectedPlayerDeckId
        : STARTER_DECKS[0].id;
    claimedStarterDeckId = hasAnyOwnedCard ? prevSelected : null;
  } else {
    onboardingCompleted = Boolean(obj.onboardingCompleted);
    claimedStarterDeckId =
      typeof obj.claimedStarterDeckId === 'string' && isStarterDeckId(obj.claimedStarterDeckId)
        ? obj.claimedStarterDeckId
        : onboardingCompleted
        ? STARTER_DECKS[0].id
        : null;
  }

  const tutorialCompleted =
    onboardingCompleted ||
    (obj.tutorialCompleted !== undefined ? Boolean(obj.tutorialCompleted) : false);

  const prologueSeen =
    onboardingCompleted ||
    hasAnyOwnedCard ||
    (obj.prologueSeen !== undefined ? Boolean(obj.prologueSeen) : false);

  // Strictly validate every custom deck against GDD rules AND real owned collection.
  const validCustomDecks: DeckDefinition[] = [];
  const seenDeckIds = new Set<string>(STARTER_DECKS.map((d) => d.id));
  if (Array.isArray(obj.customDecks)) {
    for (const rawDeck of obj.customDecks) {
      if (!rawDeck || typeof rawDeck !== 'object' || Array.isArray(rawDeck)) {
        warnings.push('Um deck personalizado malformado foi descartado.');
        continue;
      }
      const d = rawDeck as Record<string, unknown>;
      const id = typeof d.id === 'string' ? d.id.trim() : '';
      const name = typeof d.name === 'string' ? d.name.trim() : '';
      if (!id || !name || !Array.isArray(d.cards)) {
        warnings.push(`Deck personalizado "${name || 'sem nome'}" descartado por estrutura inválida.`);
        continue;
      }
      if (isStarterDeckId(id) || seenDeckIds.has(id)) {
        warnings.push(`Deck personalizado "${name}" descartado por ID duplicado ou reservado.`);
        continue;
      }
      const check = validateDeck(d.cards, cleanCollection);
      if (!check.valid) {
        warnings.push(
          `Deck personalizado "${name}" rejeitado na validação: ${check.errors[0]}`
        );
        continue;
      }
      seenDeckIds.add(id);
      const focus: Archetype =
        typeof d.archetypeFocus === 'string' && VALID_ARCHETYPES.has(d.archetypeFocus)
          ? (d.archetypeFocus as Archetype)
          : 'independent';
      validCustomDecks.push({
        id,
        name: name.slice(0, 60),
        description:
          typeof d.description === 'string'
            ? d.description.slice(0, 160)
            : 'Deck personalizado.',
        archetypeFocus: focus,
        cards: (d.cards as number[]).map((n) => Math.floor(n)),
        isStarter: false,
      });
    }
  }

  const allDeckIds = new Set<string>([
    ...STARTER_DECKS.map((d) => d.id),
    ...validCustomDecks.map((d) => d.id),
  ]);

  const rawPlayerDeckId =
    typeof obj.selectedPlayerDeckId === 'string' ? obj.selectedPlayerDeckId : '';
  const selectedPlayerDeckId = allDeckIds.has(rawPlayerDeckId)
    ? rawPlayerDeckId
    : claimedStarterDeckId ?? STARTER_DECKS[0].id;
  if (rawPlayerDeckId && !allDeckIds.has(rawPlayerDeckId)) {
    warnings.push(
      'O deck selecionado anteriormente não é mais válido; restaurado para um deck inicial.'
    );
  }

  const rawAiDeckId = typeof obj.selectedAiDeckId === 'string' ? obj.selectedAiDeckId : '';
  const selectedAiDeckId = allDeckIds.has(rawAiDeckId)
    ? rawAiDeckId
    : pickDefaultAiDeck(selectedPlayerDeckId);

  const aiOpponentMode: AiOpponentMode =
    obj.aiOpponentMode === 'fixed' ? 'fixed' : 'random';

  const rawSettings =
    obj.settings && typeof obj.settings === 'object'
      ? (obj.settings as Partial<UserSettings>)
      : {};
  const settings: UserSettings = {
    audioEnabled: typeof rawSettings.audioEnabled === 'boolean' ? rawSettings.audioEnabled : true,
    audioVolume:
      typeof rawSettings.audioVolume === 'number' && Number.isFinite(rawSettings.audioVolume)
        ? Math.max(0, Math.min(1, rawSettings.audioVolume))
        : 0.45,
    animationSpeed:
      rawSettings.animationSpeed === 'fast'
        ? 'fast'
        : rawSettings.animationSpeed === 'cinematic'
        ? 'cinematic'
        : 'normal',
    reducedMotion: Boolean(rawSettings.reducedMotion),
  };

  const matchHistory = Array.isArray(obj.matchHistory)
    ? (obj.matchHistory as MatchHistoryRecord[])
        .filter((m) => m && typeof m === 'object' && typeof m.id === 'string')
        .slice(0, 50)
    : [];

  const processedMatchIds = Array.isArray(obj.processedMatchIds)
    ? (obj.processedMatchIds as unknown[])
        .filter((x): x is string => typeof x === 'string')
        .slice(-150)
    : [];

  const validPackTypes = new Set<string>(Object.keys(PACK_PRICES));

  const packHistory: PackTransactionLog[] = [];
  if (Array.isArray(obj.packHistory)) {
    for (const rawEntry of (obj.packHistory as unknown[]).slice(0, 60)) {
      if (!rawEntry || typeof rawEntry !== 'object' || Array.isArray(rawEntry)) continue;
      const p = rawEntry as Record<string, unknown>;
      if (typeof p.transactionId !== 'string') continue;
      const cleanEntry: PackTransactionLog = {
        transactionId: p.transactionId,
        packType:
          typeof p.packType === 'string' && validPackTypes.has(p.packType)
            ? (p.packType as PackType)
            : 'general',
        openedAt: typeof p.openedAt === 'string' ? p.openedAt : new Date(0).toISOString(),
        pricePaid:
          typeof p.pricePaid === 'number' && Number.isFinite(p.pricePaid) && p.pricePaid >= 0
            ? Math.floor(p.pricePaid)
            : 0,
        cardIds: Array.isArray(p.cardIds)
          ? (p.cardIds as unknown[]).filter(
              (id): id is number => typeof id === 'number' && Number.isInteger(id) && Boolean(findCard(id))
            )
          : [],
        convertedPoints:
          typeof p.convertedPoints === 'number' &&
          Number.isFinite(p.convertedPoints) &&
          p.convertedPoints >= 0
            ? Math.floor(p.convertedPoints)
            : 0,
      };
      if (Array.isArray(p.unlockedFinishes)) {
        const validUr = (p.unlockedFinishes as unknown[])
          .filter((item): item is { cardId: number; finishId: CardFinishId } => {
            if (!item || typeof item !== 'object' || Array.isArray(item)) return false;
            const rec = item as Record<string, unknown>;
            return (
              typeof rec.cardId === 'number' &&
              Number.isInteger(rec.cardId) &&
              isValidCardFinishForCard(rec.cardId, rec.finishId)
            );
          })
          .map((item) => ({ cardId: item.cardId, finishId: item.finishId }));
        if (validUr.length > 0) cleanEntry.unlockedFinishes = validUr;
      }
      packHistory.push(cleanEntry);
    }
  }

  // Sanitize unlocked UR card finishes (strictly validated against CARD_FINISH_CATALOG & deduplicated)
  const unlockedCardFinishes: Record<number, CardFinishId[]> = {};
  let droppedFinishEntries = 0;
  if (
    obj.unlockedCardFinishes &&
    typeof obj.unlockedCardFinishes === 'object' &&
    !Array.isArray(obj.unlockedCardFinishes)
  ) {
    for (const [k, rawList] of Object.entries(obj.unlockedCardFinishes as Record<string, unknown>)) {
      const id = Number(k);
      const validKey = Number.isInteger(id) && String(id) === k.trim() && Boolean(findCard(id));
      if (!validKey || !Array.isArray(rawList)) {
        droppedFinishEntries++;
        continue;
      }
      const seen = new Set<CardFinishId>();
      const validList: CardFinishId[] = [];
      for (const f of rawList) {
        if (!isValidCardFinishForCard(id, f)) {
          droppedFinishEntries++;
          continue;
        }
        if (!seen.has(f)) {
          seen.add(f);
          validList.push(f);
        }
      }
      if (validList.length > 0) {
        unlockedCardFinishes[id] = validList;
      }
    }
  }
  if (droppedFinishEntries > 0) {
    warnings.push(
      `${droppedFinishEntries} acabamento${droppedFinishEntries > 1 ? 's' : ''} UR inválido${droppedFinishEntries > 1 ? 's' : ''} ${droppedFinishEntries > 1 ? 'foram descartados' : 'foi descartado'}.`
    );
  }

  // Sanitize selected UR card finishes — MUST exist in catalog AND be unlocked in unlockedCardFinishes!
  const selectedCardFinishes: Record<number, CardFinishId> = {};
  let droppedSelectedFinishes = 0;
  if (
    obj.selectedCardFinishes &&
    typeof obj.selectedCardFinishes === 'object' &&
    !Array.isArray(obj.selectedCardFinishes)
  ) {
    for (const [k, rawFinish] of Object.entries(
      obj.selectedCardFinishes as Record<string, unknown>
    )) {
      const id = Number(k);
      if (rawFinish === 'normal' || rawFinish === null || rawFinish === undefined) continue;
      const validKey = Number.isInteger(id) && String(id) === k.trim() && Boolean(findCard(id));
      if (!validKey || !isValidCardFinishForCard(id, rawFinish)) {
        droppedSelectedFinishes++;
        continue;
      }
      const unlockedList = unlockedCardFinishes[id];
      if (!unlockedList || !unlockedList.includes(rawFinish)) {
        droppedSelectedFinishes++;
        continue;
      }
      selectedCardFinishes[id] = rawFinish;
    }
  }
  if (droppedSelectedFinishes > 0) {
    warnings.push(
      `${droppedSelectedFinishes} seleção${droppedSelectedFinishes > 1 ? 'ões' : ''} de acabamento UR não desbloqueada${droppedSelectedFinishes > 1 ? 's' : ''} ${droppedSelectedFinishes > 1 ? 'foram restauradas' : 'foi restaurada'} para Normal.`
    );
  }

  // Sanitize pendingPackReveal (resumable presentation of an already-charged booster)
  let pendingPackReveal: PendingPackReveal | null = null;
  if (obj.pendingPackReveal && typeof obj.pendingPackReveal === 'object' && !Array.isArray(obj.pendingPackReveal)) {
    const rawPending = obj.pendingPackReveal as Record<string, unknown>;
    const txId = typeof rawPending.transactionId === 'string' ? rawPending.transactionId.trim() : '';
    const pType = typeof rawPending.packType === 'string' && validPackTypes.has(rawPending.packType)
      ? (rawPending.packType as PackType)
      : null;
    const rawCards = Array.isArray(rawPending.cards) ? rawPending.cards : [];
    const cleanCards: OpenedPackCard[] = [];
    for (const rc of rawCards) {
      if (!rc || typeof rc !== 'object' || Array.isArray(rc)) break;
      const c = rc as Record<string, unknown>;
      const cid = typeof c.cardId === 'number' && Number.isInteger(c.cardId) ? c.cardId : -1;
      const cardDef = findCard(cid);
      if (!cardDef) break;
      const uFinish = isValidCardFinishForCard(cid, c.unlockedFinishId) ? c.unlockedFinishId : null;
      cleanCards.push({
        cardId: cid,
        rarity: cardDef.rarity,
        isDuplicate: Boolean(c.isDuplicate),
        isNew: Boolean(c.isNew),
        convertedPoints:
          typeof c.convertedPoints === 'number' && Number.isFinite(c.convertedPoints) && c.convertedPoints >= 0
            ? Math.floor(c.convertedPoints)
            : 0,
        newOwnedCount:
          typeof c.newOwnedCount === 'number' && Number.isFinite(c.newOwnedCount) && c.newOwnedCount >= 0
            ? Math.min(cardDef.isHero ? 1 : 2, Math.floor(c.newOwnedCount))
            : cleanCollection[cid] ?? 0,
        slotLabel: typeof c.slotLabel === 'string' ? c.slotLabel.slice(0, 40) : 'Carta',
        unlockedFinishId: uFinish,
      });
    }
    if (txId && pType && cleanCards.length === 4) {
      const cleanUr: UnlockedPackFinishEntry[] = cleanCards
        .map((cc, idx) =>
          cc.unlockedFinishId
            ? { cardId: cc.cardId, finishId: cc.unlockedFinishId, slotIndex: idx }
            : null
        )
        .filter((x): x is UnlockedPackFinishEntry => x !== null);
      const revealedSet = new Set<number>();
      if (Array.isArray(rawPending.revealedIndices)) {
        for (const r of rawPending.revealedIndices) {
          if (typeof r === 'number' && Number.isInteger(r) && r >= 0 && r < 4) {
            revealedSet.add(r);
          }
        }
      }
      const completedArchetypes = Array.isArray(rawPending.completedArchetypes)
        ? (rawPending.completedArchetypes as unknown[]).filter(
            (a): a is Archetype => typeof a === 'string' && VALID_ARCHETYPES.has(a)
          )
        : undefined;
      pendingPackReveal = {
        transactionId: txId,
        packType: pType,
        openedAt:
          typeof rawPending.openedAt === 'string' ? rawPending.openedAt : new Date().toISOString(),
        pricePaid:
          typeof rawPending.pricePaid === 'number' && Number.isFinite(rawPending.pricePaid) && rawPending.pricePaid >= 0
            ? Math.floor(rawPending.pricePaid)
            : PACK_PRICES[pType],
        cards: cleanCards,
        totalConvertedPoints:
          typeof rawPending.totalConvertedPoints === 'number' &&
          Number.isFinite(rawPending.totalConvertedPoints) &&
          rawPending.totalConvertedPoints >= 0
            ? Math.floor(rawPending.totalConvertedPoints)
            : cleanCards.reduce((s, cc) => s + cc.convertedPoints, 0),
        nextPoints:
          typeof rawPending.nextPoints === 'number' &&
          Number.isFinite(rawPending.nextPoints) &&
          rawPending.nextPoints >= 0
            ? Math.floor(rawPending.nextPoints)
            : Math.floor(obj.points),
        unlockedFinishes: cleanUr,
        revealedIndices: Array.from(revealedSet).sort((a, b) => a - b),
        torn: Boolean(rawPending.torn),
        selectedBoosterSlot:
          typeof rawPending.selectedBoosterSlot === 'number' &&
          Number.isInteger(rawPending.selectedBoosterSlot) &&
          rawPending.selectedBoosterSlot >= 0 &&
          rawPending.selectedBoosterSlot < 5
            ? rawPending.selectedBoosterSlot
            : 2,
        ...(completedArchetypes && completedArchetypes.length > 0 ? { completedArchetypes } : {}),
      };
    } else {
      warnings.push('Uma abertura de pacote pendente estava corrompida e foi descartada (suas cartas e pontos foram preservados).');
    }
  }

  let activeRoguelikeRun: RoguelikeRunState | null = null;
  if (obj.activeRoguelikeRun !== undefined && obj.activeRoguelikeRun !== null) {
    const cleaned = sanitizeRoguelikeRun(obj.activeRoguelikeRun);
    if (cleaned) {
      // Ensure referenced player deck still exists
      if (!allDeckIds.has(cleaned.playerDeckId)) {
        cleaned.playerDeckId = selectedPlayerDeckId;
      }
      activeRoguelikeRun = cleaned;
    } else {
      warnings.push('A jornada roguelike salva estava corrompida e foi reiniciada.');
    }
  }

  const claimedRoguelikeRunIds = Array.isArray(obj.claimedRoguelikeRunIds)
    ? Array.from(
        new Set(
          (obj.claimedRoguelikeRunIds as unknown[]).filter(
            (x): x is string => typeof x === 'string' && x.trim().length > 0
          )
        )
      ).slice(-200)
    : [];

  const roguelikeHistory = Array.isArray(obj.roguelikeHistory)
    ? (obj.roguelikeHistory as RoguelikeRunSummary[])
        .filter(
          (h) =>
            h &&
            typeof h === 'object' &&
            typeof h.runId === 'string' &&
            (h.status === 'completed' || h.status === 'failed')
        )
        .slice(0, 40)
    : [];

  const save: SaveData = {
    version: SAVE_SCHEMA_VERSION,
    prologueSeen,
    tutorialCompleted,
    onboardingCompleted,
    claimedStarterDeckId,
    points: Math.floor(obj.points),
    collection: cleanCollection,
    unlockedCardFinishes,
    selectedCardFinishes,
    pendingPackReveal,
    customDecks: validCustomDecks,
    selectedPlayerDeckId,
    selectedAiDeckId,
    aiOpponentMode,
    matchHistory,
    processedMatchIds,
    packHistory,
    activeRoguelikeRun,
    claimedRoguelikeRunIds,
    roguelikeHistory,
    settings,
    ...(wasMigrated ? { migratedFromVersion: rawVersion } : {}),
  };

  return { save, warnings };
}

export function loadSaveData(): SaveData {
  try {
    const rawStr = window.localStorage.getItem(SAVE_STORAGE_KEY);
    if (!rawStr) return createDefaultSave();
    const parsed = JSON.parse(rawStr);
    const result = sanitizeSaveWithWarnings(parsed);
    if (!result) {
      const fallback = createDefaultSave();
      fallback.recoveredFromCorruption = true;
      return fallback;
    }
    return result.save;
  } catch {
    const fallback = createDefaultSave();
    fallback.recoveredFromCorruption = true;
    return fallback;
  }
}

export function persistSaveData(save: SaveData): boolean {
  try {
    const toStore: SaveData = {
      ...save,
      version: SAVE_SCHEMA_VERSION,
      recoveredFromCorruption: undefined,
      migratedFromVersion: undefined,
    };
    window.localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify(toStore));
    return true;
  } catch {
    return false;
  }
}

export function parseImportedSaveDetailed(jsonText: string): ParsedSaveResult | null {
  try {
    const parsed = JSON.parse(jsonText);
    return sanitizeSaveWithWarnings(parsed);
  } catch {
    return null;
  }
}

export function parseImportedSave(jsonText: string): SaveData | null {
  const res = parseImportedSaveDetailed(jsonText);
  return res ? res.save : null;
}
