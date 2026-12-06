import {
  Archetype,
  buildStarterCollection,
  DeckDefinition,
  findCard,
  isStarterDeckId,
  STARTER_DECKS,
} from '../data/cards';
import { PackType, validateDeck } from '../engine/economy';
import {
  RoguelikeRunState,
  RoguelikeRunSummary,
  sanitizeRoguelikeRun,
} from '../engine/roguelike';

/** Storage key preserved across v1 -> v2 -> v3 so existing player saves migrate seamlessly in place. */
export const SAVE_STORAGE_KEY = 'estrela_oca_save_v1';
export const SAVE_SCHEMA_VERSION = 3;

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
  onboardingCompleted: boolean;
  claimedStarterDeckId: string | null;
  points: number;
  collection: Record<number, number>;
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
    onboardingCompleted: Boolean(validStarter),
    claimedStarterDeckId: validStarter ?? null,
    points: INITIAL_POINTS,
    collection: validStarter ? buildStarterCollection(validStarter) : {},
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
 * Claims the initial starter deck collection on first access.
 * Idempotent: if onboarding was already completed, returns the existing save untouched.
 */
export function claimInitialStarterDeck(save: SaveData, starterDeckId: string): SaveData {
  if (save.onboardingCompleted) return save;
  const chosenId = isStarterDeckId(starterDeckId) ? starterDeckId : STARTER_DECKS[0].id;
  return {
    ...save,
    version: SAVE_SCHEMA_VERSION,
    onboardingCompleted: true,
    claimedStarterDeckId: chosenId,
    collection: buildStarterCollection(chosenId),
    selectedPlayerDeckId: chosenId,
    selectedAiDeckId: pickDefaultAiDeck(chosenId),
  };
}

function sanitizeSaveWithWarnings(raw: unknown): ParsedSaveResult | null {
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

  const packHistory = Array.isArray(obj.packHistory)
    ? (obj.packHistory as PackTransactionLog[])
        .filter((p) => p && typeof p === 'object' && typeof p.transactionId === 'string')
        .slice(0, 60)
    : [];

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
    onboardingCompleted,
    claimedStarterDeckId,
    points: Math.floor(obj.points),
    collection: cleanCollection,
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
