import { buildInitialCollection, DeckDefinition, STARTER_DECKS } from '../data/cards';
import { PackType } from '../engine/economy';

export const SAVE_STORAGE_KEY = 'estrela_oca_save_v1';
export const SAVE_SCHEMA_VERSION = 1;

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
}

export interface PackTransactionLog {
  transactionId: string;
  packType: PackType;
  openedAt: string;
  pricePaid: number;
  cardIds: number[];
  convertedPoints: number;
}

export interface UserSettings {
  audioEnabled: boolean;
  audioVolume: number; // 0..1
  animationSpeed: 'normal' | 'fast';
  reducedMotion: boolean;
}

export interface SaveData {
  version: number;
  points: number;
  collection: Record<number, number>;
  customDecks: DeckDefinition[];
  selectedPlayerDeckId: string;
  selectedAiDeckId: string;
  matchHistory: MatchHistoryRecord[];
  processedMatchIds: string[];
  packHistory: PackTransactionLog[];
  settings: UserSettings;
  recoveredFromCorruption?: boolean;
}

export const INITIAL_POINTS = 700; // Allows opening any 1 pack right away to explore progression

export function createDefaultSave(): SaveData {
  return {
    version: SAVE_SCHEMA_VERSION,
    points: INITIAL_POINTS,
    collection: buildInitialCollection(),
    customDecks: [],
    selectedPlayerDeckId: STARTER_DECKS[0].id,
    selectedAiDeckId: STARTER_DECKS[1].id,
    matchHistory: [],
    processedMatchIds: [],
    packHistory: [],
    settings: {
      audioEnabled: true,
      audioVolume: 0.45,
      animationSpeed: 'normal',
      reducedMotion: false,
    },
  };
}

function sanitizeSave(raw: unknown): SaveData | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (typeof obj.points !== 'number' || !Number.isFinite(obj.points) || obj.points < 0) return null;
  if (!obj.collection || typeof obj.collection !== 'object') return null;

  const base = createDefaultSave();
  const cleanCollection: Record<number, number> = { ...base.collection };
  for (const [k, v] of Object.entries(obj.collection as Record<string, unknown>)) {
    const id = Number(k);
    if (Number.isInteger(id) && id >= 1 && id <= 63 && typeof v === 'number' && v >= 0) {
      const cap = id === 1 || id === 14 || id === 25 ? 1 : 2;
      cleanCollection[id] = Math.min(cap, Math.floor(v));
    }
  }

  const rawSettings = (obj.settings ?? {}) as Partial<UserSettings>;
  const settings: UserSettings = {
    audioEnabled: typeof rawSettings.audioEnabled === 'boolean' ? rawSettings.audioEnabled : true,
    audioVolume:
      typeof rawSettings.audioVolume === 'number'
        ? Math.max(0, Math.min(1, rawSettings.audioVolume))
        : 0.45,
    animationSpeed: rawSettings.animationSpeed === 'fast' ? 'fast' : 'normal',
    reducedMotion: Boolean(rawSettings.reducedMotion),
  };

  return {
    version: SAVE_SCHEMA_VERSION,
    points: Math.floor(obj.points),
    collection: cleanCollection,
    customDecks: Array.isArray(obj.customDecks)
      ? (obj.customDecks as DeckDefinition[]).filter(
          (d) => d && typeof d.id === 'string' && typeof d.name === 'string' && Array.isArray(d.cards)
        )
      : [],
    selectedPlayerDeckId:
      typeof obj.selectedPlayerDeckId === 'string'
        ? obj.selectedPlayerDeckId
        : base.selectedPlayerDeckId,
    selectedAiDeckId:
      typeof obj.selectedAiDeckId === 'string' ? obj.selectedAiDeckId : base.selectedAiDeckId,
    matchHistory: Array.isArray(obj.matchHistory)
      ? (obj.matchHistory as MatchHistoryRecord[]).slice(0, 50)
      : [],
    processedMatchIds: Array.isArray(obj.processedMatchIds)
      ? (obj.processedMatchIds as string[]).slice(-100)
      : [],
    packHistory: Array.isArray(obj.packHistory)
      ? (obj.packHistory as PackTransactionLog[]).slice(0, 60)
      : [],
    settings,
  };
}

export function loadSaveData(): SaveData {
  try {
    const rawStr = window.localStorage.getItem(SAVE_STORAGE_KEY);
    if (!rawStr) return createDefaultSave();
    const parsed = JSON.parse(rawStr);
    const clean = sanitizeSave(parsed);
    if (!clean) {
      const fallback = createDefaultSave();
      fallback.recoveredFromCorruption = true;
      return fallback;
    }
    return clean;
  } catch {
    const fallback = createDefaultSave();
    fallback.recoveredFromCorruption = true;
    return fallback;
  }
}

export function persistSaveData(save: SaveData): boolean {
  try {
    const toStore: SaveData = { ...save, recoveredFromCorruption: undefined };
    window.localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify(toStore));
    return true;
  } catch {
    return false;
  }
}

export function parseImportedSave(jsonText: string): SaveData | null {
  try {
    const parsed = JSON.parse(jsonText);
    return sanitizeSave(parsed);
  } catch {
    return null;
  }
}
