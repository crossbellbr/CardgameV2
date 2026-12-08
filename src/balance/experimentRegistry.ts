import { CARDS, getCard } from '../data/cards';

/**
 * State-scoped experimental overrides.
 * Never mutates global CARDS or getCard; attached strictly to experimental GameState instances.
 */
export interface ExperimentOverrides {
  /** Override baseAtk by cardId (Invocations only). */
  baseAtk?: Record<number, number>;
  /** Override registered numeric effect parameter values by parameter key. */
  params?: Record<string, number>;
}

export type ExperimentalParamCategory =
  | 'base_atk'
  | 'atk_bonus'
  | 'atk_penalty'
  | 'pv_damage'
  | 'pv_heal'
  | 'draw_search'
  | 'counter'
  | 'requirement';

export interface ExperimentalParamDef {
  key: string;
  cardId: number;
  label: string;
  description: string;
  category: ExperimentalParamCategory;
  unit: string;
  defaultValue: number;
  min: number;
  max: number;
  step: number;
}

export interface ExperimentDiffEntry {
  key: string;
  cardId: number;
  cardName: string;
  label: string;
  category: ExperimentalParamCategory;
  unit: string;
  original: number;
  experimental: number;
  delta: number;
}

export interface SavedExperimentPreset {
  id: string;
  name: string;
  notes?: string;
  createdAt: string;
  overrides: ExperimentOverrides;
}

export const EXPERIMENTAL_PARAM_REGISTRY: ExperimentalParamDef[] = [
  // Equipamentos & modificadores contínuos
  { key: 'c07_atk_bonus', cardId: 7, label: 'Bônus de ATK', description: 'ATK contínuo concedido ao portador equipado.', category: 'atk_bonus', unit: 'ATK', defaultValue: 2, min: 0, max: 6, step: 1 },
  { key: 'c13_max_bonus', cardId: 13, label: 'Teto de +ATK', description: 'Bônus máximo de ATK pelas zonas de Invocação vazias.', category: 'atk_bonus', unit: 'ATK', defaultValue: 3, min: 0, max: 6, step: 1 },
  { key: 'c18_atk_bonus', cardId: 18, label: 'Bônus sem permanentes', description: 'ATK contínuo enquanto você não controla permanentes.', category: 'atk_bonus', unit: 'ATK', defaultValue: 1, min: 0, max: 4, step: 1 },
  { key: 'c117_atk_bonus', cardId: 117, label: 'Bônus de ATK', description: 'ATK contínuo concedido pela Sela de Couro Lunar.', category: 'atk_bonus', unit: 'ATK', defaultValue: 1, min: 0, max: 5, step: 1 },

  // Bônus de combate & requisitos
  { key: 'c31_enemy_min_atk', cardId: 31, label: 'ATK mín. do alvo', description: 'ATK atual mínimo do defensor inimigo para ativar o bônus.', category: 'requirement', unit: 'ATK', defaultValue: 5, min: 1, max: 10, step: 1 },
  { key: 'c31_combat_bonus', cardId: 31, label: 'Bônus em combate', description: 'ATK extra ao atacar defensor elegível.', category: 'atk_bonus', unit: 'ATK', defaultValue: 1, min: 0, max: 5, step: 1 },
  { key: 'c42_combat_bonus', cardId: 42, label: 'Bônus sem Mover', description: 'ATK extra em combate se nenhum aliado usou Mover no turno.', category: 'atk_bonus', unit: 'ATK', defaultValue: 1, min: 0, max: 4, step: 1 },
  { key: 'c48_combat_bonus', cardId: 48, label: 'Bônus vs campo vazio', description: 'ATK extra ao atacar com o campo inimigo vazio.', category: 'atk_bonus', unit: 'ATK', defaultValue: 1, min: 0, max: 4, step: 1 },
  { key: 'c73_ally_max_base_atk', cardId: 73, label: 'ATK base máx. aliado', description: 'ATK base máximo do aliado Miríades adjacente.', category: 'requirement', unit: 'ATK', defaultValue: 3, min: 1, max: 8, step: 1 },
  { key: 'c73_combat_bonus', cardId: 73, label: 'Bônus ao defender', description: 'ATK extra defendendo perto de Miríades pequeno.', category: 'atk_bonus', unit: 'ATK', defaultValue: 1, min: 0, max: 4, step: 1 },
  { key: 'c128_combat_bonus', cardId: 128, label: 'Bônus equipado (defesa)', description: 'ATK extra ao defender estando equipado.', category: 'atk_bonus', unit: 'ATK', defaultValue: 1, min: 0, max: 4, step: 1 },
  { key: 'c132_orun_min_base_atk', cardId: 132, label: 'ATK base mín. Orun adj.', description: 'ATK base mínimo do aliado Orun adjacente.', category: 'requirement', unit: 'ATK', defaultValue: 5, min: 1, max: 10, step: 1 },
  { key: 'c132_combat_bonus', cardId: 132, label: 'Bônus ao defender', description: 'ATK extra defendendo ao lado de Orun elegível.', category: 'atk_bonus', unit: 'ATK', defaultValue: 1, min: 0, max: 4, step: 1 },
  { key: 'c138_tree_min_counters', cardId: 138, label: 'Crescimento mín. Árvore', description: 'Marcadores mínimos na Árvore próxima.', category: 'counter', unit: 'marc.', defaultValue: 2, min: 0, max: 3, step: 1 },
  { key: 'c138_combat_bonus', cardId: 138, label: 'Bônus ao defender', description: 'ATK extra ao defender perto de Árvore madura.', category: 'atk_bonus', unit: 'ATK', defaultValue: 1, min: 0, max: 4, step: 1 },

  // Proteções, gatilhos e parâmetros de Orun / Seiva
  { key: 'c25_self_pv_loss', cardId: 25, label: 'Perda de PV ao entrar', description: 'PV perdidos pelo invocador (sem Oferenda de Rocha).', category: 'pv_damage', unit: 'PV', defaultValue: 2, min: 0, max: 8, step: 1 },
  { key: 'c28_max_base_atk', cardId: 28, label: 'ATK base máx. protegido', description: 'ATK base máximo de Orun adjacente protegido de Mover.', category: 'requirement', unit: 'ATK', defaultValue: 4, min: 1, max: 10, step: 1 },
  { key: 'c29_orun_min_base_atk', cardId: 29, label: 'ATK base mín. Orun', description: 'ATK base mínimo de outro aliado Orun para comprar.', category: 'requirement', unit: 'ATK', defaultValue: 6, min: 1, max: 10, step: 1 },
  { key: 'c29_max_hand_size', cardId: 29, label: 'Mão máxima após entrar', description: 'Limite máximo de cartas na mão para ativar a compra.', category: 'requirement', unit: 'cartas', defaultValue: 3, min: 0, max: 10, step: 1 },
  { key: 'c29_draw_count', cardId: 29, label: 'Cartas compradas', description: 'Quantidade de cartas compradas quando a condição é cumprida.', category: 'draw_search', unit: 'cartas', defaultValue: 1, min: 0, max: 3, step: 1 },
  { key: 'c30_orun_min_base_atk', cardId: 30, label: 'ATK base mín. Orun', description: 'ATK base mínimo dos aliados Orun amortecidos.', category: 'requirement', unit: 'ATK', defaultValue: 6, min: 1, max: 10, step: 1 },
  { key: 'c30_penalty_reduction', cardId: 30, label: 'Redução de penalidade', description: 'Quanto cada penalidade inimiga de ATK é reduzida.', category: 'atk_penalty', unit: 'ATK', defaultValue: 1, min: 0, max: 4, step: 1 },
  { key: 'c33_max_target_atk', cardId: 33, label: 'ATK atual máx. do alvo', description: 'ATK atual máximo para sofrer Tremor de Terra na coluna.', category: 'requirement', unit: 'ATK', defaultValue: 3, min: 1, max: 10, step: 1 },
  { key: 'c33_atk_penalty', cardId: 33, label: 'Penalidade de ATK', description: 'Redução de ATK aplicada até o fim do turno (magnitude positiva).', category: 'atk_penalty', unit: '-ATK', defaultValue: 1, min: 0, max: 4, step: 1 },
  { key: 'c36_max_base_atk', cardId: 36, label: 'ATK base máx. do alvo', description: 'ATK base máximo da Invocação inimiga alvo.', category: 'requirement', unit: 'ATK', defaultValue: 4, min: 1, max: 10, step: 1 },
  { key: 'c103_protect_min_counters', cardId: 103, label: 'Crescimento mín. proteção', description: 'Marcadores mínimos para proteger Seiva contra Mover inimigo.', category: 'counter', unit: 'marc.', defaultValue: 2, min: 0, max: 3, step: 1 },

  // Magias Instantâneas
  { key: 'c20_pv_damage', cardId: 20, label: 'Dano direto em PV', description: 'PV perdidos pelo oponente ao ativar Fagulha de Ruptura.', category: 'pv_damage', unit: 'PV', defaultValue: 2, min: 0, max: 6, step: 1 },
  { key: 'c21_atk_penalty', cardId: 21, label: 'Penalidade de ATK', description: 'Redução de ATK até o fim do turno (magnitude positiva).', category: 'atk_penalty', unit: '-ATK', defaultValue: 2, min: 0, max: 5, step: 1 },
  { key: 'c51_atk_bonus', cardId: 51, label: 'Bônus de ATK', description: 'ATK concedido até o fim do turno a aliado Monstro.', category: 'atk_bonus', unit: 'ATK', defaultValue: 1, min: 0, max: 4, step: 1 },
  { key: 'c54_pv_heal', cardId: 54, label: 'PV restaurados', description: 'Cura concedida quando você não controla Herói.', category: 'pv_heal', unit: 'PV', defaultValue: 2, min: 0, max: 6, step: 1 },
  { key: 'c63_min_target_atk', cardId: 63, label: 'ATK atual mín. do alvo', description: 'ATK atual mínimo para destruir com Quebra-Rocha.', category: 'requirement', unit: 'ATK', defaultValue: 6, min: 2, max: 10, step: 1 },
  { key: 'c140_pv_heal_base', cardId: 140, label: 'Cura base de PV', description: 'PV restaurados sem Pira de Cinzas madura.', category: 'pv_heal', unit: 'PV', defaultValue: 2, min: 0, max: 6, step: 1 },
  { key: 'c140_pv_heal_pira', cardId: 140, label: 'Cura com Pira madura', description: 'PV restaurados com Pira atingindo o mínimo de Cinzas.', category: 'pv_heal', unit: 'PV', defaultValue: 3, min: 0, max: 8, step: 1 },
  { key: 'c140_pira_min_counters', cardId: 140, label: 'Cinzas mín. na Pira', description: 'Marcadores de Cinza exigidos para cura ampliada.', category: 'counter', unit: 'marc.', defaultValue: 2, min: 1, max: 3, step: 1 },
  { key: 'c142_max_base_atk', cardId: 142, label: 'ATK base máx. Miríades', description: 'ATK base máximo do aliado Miríades alvo.', category: 'requirement', unit: 'ATK', defaultValue: 3, min: 1, max: 8, step: 1 },
  { key: 'c142_combat_bonus', cardId: 142, label: 'Bônus próximo combate', description: 'ATK concedido somente no próximo combate do turno.', category: 'atk_bonus', unit: 'ATK', defaultValue: 2, min: 0, max: 5, step: 1 },
  { key: 'c143_peek_count', cardId: 143, label: 'Cartas vasculhadas', description: 'Quantidade de cartas reveladas do topo do deck.', category: 'draw_search', unit: 'cartas', defaultValue: 3, min: 1, max: 7, step: 1 },
  { key: 'c144_tree_min_counters', cardId: 144, label: 'Crescimento mín. Árvore', description: 'Marcadores mínimos na Árvore alvo para ativar.', category: 'counter', unit: 'marc.', defaultValue: 2, min: 1, max: 3, step: 1 },
  { key: 'c144_combat_bonus', cardId: 144, label: 'Bônus próximo combate', description: 'ATK concedido ao aliado Seiva próximo.', category: 'atk_bonus', unit: 'ATK', defaultValue: 2, min: 0, max: 5, step: 1 },

  // Cartas Resposta
  { key: 'c55_combat_bonus', cardId: 55, label: 'Bônus próximo combate', description: 'ATK concedido após cancelar Mover inimigo.', category: 'atk_bonus', unit: 'ATK', defaultValue: 2, min: 0, max: 5, step: 1 },
  { key: 'c56_combat_bonus', cardId: 56, label: 'Bônus de combate', description: 'ATK concedido ao defensor equipado.', category: 'atk_bonus', unit: 'ATK', defaultValue: 2, min: 0, max: 5, step: 1 },
  { key: 'c58_min_attacker_atk', cardId: 58, label: 'ATK atual mín. atacante', description: 'ATK atual mínimo do atacante inimigo.', category: 'requirement', unit: 'ATK', defaultValue: 6, min: 2, max: 10, step: 1 },
  { key: 'c58_atk_penalty', cardId: 58, label: 'Penalidade no atacante', description: 'Redução de ATK de combate (magnitude positiva; respeita #30).', category: 'atk_penalty', unit: '-ATK', defaultValue: 3, min: 0, max: 6, step: 1 },
  { key: 'c59_orun_min_base_atk', cardId: 59, label: 'ATK base mín. Orun', description: 'ATK base mínimo do aliado Orun alvo.', category: 'requirement', unit: 'ATK', defaultValue: 6, min: 1, max: 10, step: 1 },
  { key: 'c59_opp_pv_gain', cardId: 59, label: 'PV concedidos ao oponente', description: 'Contrapartida de PV restaurados ao adversário.', category: 'pv_heal', unit: 'PV', defaultValue: 2, min: 0, max: 6, step: 1 },
  { key: 'c60_orun_min_base_atk', cardId: 60, label: 'ATK base mín. Orun', description: 'ATK base mínimo do aliado Orun alvo de Mover.', category: 'requirement', unit: 'ATK', defaultValue: 6, min: 1, max: 10, step: 1 },
  { key: 'c61_damage_reduction', cardId: 61, label: 'Redução de dano', description: 'Redução de dano de ataque em coluna vazia.', category: 'pv_damage', unit: 'PV', defaultValue: 3, min: 0, max: 8, step: 1 },
  { key: 'c146_pira_min_counters', cardId: 146, label: 'Cinzas mín. na Pira', description: 'Marcadores mínimos na Pira da mesma coluna.', category: 'counter', unit: 'marc.', defaultValue: 1, min: 1, max: 3, step: 1 },
  { key: 'c146_combat_bonus', cardId: 146, label: 'Bônus de combate', description: 'ATK concedido ao defensor da Vigília.', category: 'atk_bonus', unit: 'ATK', defaultValue: 2, min: 0, max: 5, step: 1 },
  { key: 'c147_combat_bonus', cardId: 147, label: 'Bônus de combate', description: 'ATK concedido a Miríades entrado por Transformar.', category: 'atk_bonus', unit: 'ATK', defaultValue: 2, min: 0, max: 5, step: 1 },
  { key: 'c148_combat_bonus', cardId: 148, label: 'Bônus de combate', description: 'ATK concedido a Companhia isolada.', category: 'atk_bonus', unit: 'ATK', defaultValue: 2, min: 0, max: 5, step: 1 },
  { key: 'c149_tree_min_counters', cardId: 149, label: 'Crescimento mín. Árvore', description: 'Marcadores mínimos na Árvore próxima.', category: 'counter', unit: 'marc.', defaultValue: 2, min: 0, max: 3, step: 1 },
  { key: 'c150_max_base_atk', cardId: 150, label: 'ATK base máx. Orun', description: 'ATK base máximo do defensor Orun.', category: 'requirement', unit: 'ATK', defaultValue: 4, min: 1, max: 10, step: 1 },
  { key: 'c150_combat_bonus', cardId: 150, label: 'Bônus de combate', description: 'ATK concedido ao defensor Orun elegível.', category: 'atk_bonus', unit: 'ATK', defaultValue: 1, min: 0, max: 4, step: 1 },

  // Gatilhos de combate / saída
  { key: 'c39_pv_damage', cardId: 39, label: 'Dano ao ser destruído', description: 'PV perdidos pelo oponente quando Urso de Pedra morre em combate.', category: 'pv_damage', unit: 'PV', defaultValue: 1, min: 0, max: 4, step: 1 },
  { key: 'c130_pv_damage', cardId: 130, label: 'Dano ao destruir inimigo', description: 'PV perdidos pelo oponente ao destruir invocação inimiga em combate.', category: 'pv_damage', unit: 'PV', defaultValue: 1, min: 0, max: 4, step: 1 },
  { key: 'c136_combat_bonus', cardId: 136, label: 'Bônus ao sair de campo', description: 'ATK no próximo combate concedido a Companhia adjacente.', category: 'atk_bonus', unit: 'ATK', defaultValue: 1, min: 0, max: 4, step: 1 },
];

export const EXPERIMENTAL_PARAM_MAP: Record<string, ExperimentalParamDef> = Object.fromEntries(
  EXPERIMENTAL_PARAM_REGISTRY.map((p) => [p.key, p])
);

export const PARAMS_BY_CARD_ID: Record<number, ExperimentalParamDef[]> = (() => {
  const map: Record<number, ExperimentalParamDef[]> = {};
  for (const def of EXPERIMENTAL_PARAM_REGISTRY) {
    if (!map[def.cardId]) map[def.cardId] = [];
    map[def.cardId].push(def);
  }
  return map;
})();

export const BASE_ATK_MIN = 0;
export const BASE_ATK_MAX = 15;

export interface StateWithOverrides {
  experimentOverrides?: ExperimentOverrides;
}

/**
 * State-scoped baseAtk lookup.
 * For normal matches (no experimentOverrides), directly returns getCard(cardId).baseAtk ?? 0.
 */
export function getEffectiveBaseAtk(state: StateWithOverrides | undefined, cardId: number): number {
  const ov = state?.experimentOverrides?.baseAtk?.[cardId];
  if (typeof ov === 'number' && Number.isFinite(ov)) {
    return Math.max(BASE_ATK_MIN, Math.min(BASE_ATK_MAX, Math.round(ov)));
  }
  return getCard(cardId).baseAtk ?? 0;
}

/**
 * State-scoped numeric effect parameter lookup.
 * Always clamps to the parameter definition's safe [min, max] range when registered.
 */
export function getExperimentParam(
  state: StateWithOverrides | undefined,
  key: string,
  defaultValue: number
): number {
  const ov = state?.experimentOverrides?.params?.[key];
  if (typeof ov === 'number' && Number.isFinite(ov)) {
    const def = EXPERIMENTAL_PARAM_MAP[key];
    if (def) {
      return Math.max(def.min, Math.min(def.max, Math.round(ov / def.step) * def.step));
    }
    return ov;
  }
  return defaultValue;
}

export function sanitizeOverrides(raw?: ExperimentOverrides | null): ExperimentOverrides | undefined {
  if (!raw) return undefined;
  const cleanBase: Record<number, number> = {};
  const cleanParams: Record<string, number> = {};

  if (raw.baseAtk) {
    for (const [idStr, val] of Object.entries(raw.baseAtk)) {
      const id = Number(idStr);
      if (!Number.isInteger(id) || id < 1 || id > CARDS.length) continue;
      const card = getCard(id);
      if (card.category !== 'monster' || typeof card.baseAtk !== 'number') continue;
      if (typeof val !== 'number' || !Number.isFinite(val)) continue;
      const clamped = Math.max(BASE_ATK_MIN, Math.min(BASE_ATK_MAX, Math.round(val)));
      if (clamped !== card.baseAtk) cleanBase[id] = clamped;
    }
  }

  if (raw.params) {
    for (const [key, val] of Object.entries(raw.params)) {
      const def = EXPERIMENTAL_PARAM_MAP[key];
      if (!def || typeof val !== 'number' || !Number.isFinite(val)) continue;
      const clamped = Math.max(def.min, Math.min(def.max, Math.round(val / def.step) * def.step));
      if (clamped !== def.defaultValue) cleanParams[key] = clamped;
    }
  }

  const hasBase = Object.keys(cleanBase).length > 0;
  const hasParams = Object.keys(cleanParams).length > 0;
  if (!hasBase && !hasParams) return undefined;
  return {
    ...(hasBase ? { baseAtk: cleanBase } : {}),
    ...(hasParams ? { params: cleanParams } : {}),
  };
}

export function hasActiveOverrides(overrides?: ExperimentOverrides | null): boolean {
  return sanitizeOverrides(overrides) !== undefined;
}

export function diffOverrides(overrides?: ExperimentOverrides | null): ExperimentDiffEntry[] {
  const clean = sanitizeOverrides(overrides);
  if (!clean) return [];
  const list: ExperimentDiffEntry[] = [];

  if (clean.baseAtk) {
    for (const [idStr, val] of Object.entries(clean.baseAtk)) {
      const cardId = Number(idStr);
      const card = getCard(cardId);
      const orig = card.baseAtk ?? 0;
      list.push({
        key: `baseAtk:${cardId}`,
        cardId,
        cardName: card.name,
        label: 'ATK base',
        category: 'base_atk',
        unit: 'ATK',
        original: orig,
        experimental: val,
        delta: val - orig,
      });
    }
  }

  if (clean.params) {
    for (const [key, val] of Object.entries(clean.params)) {
      const def = EXPERIMENTAL_PARAM_MAP[key];
      if (!def) continue;
      const card = getCard(def.cardId);
      list.push({
        key,
        cardId: def.cardId,
        cardName: card.name,
        label: def.label,
        category: def.category,
        unit: def.unit,
        original: def.defaultValue,
        experimental: val,
        delta: val - def.defaultValue,
      });
    }
  }

  return list.sort((a, b) => a.cardId - b.cardId || a.key.localeCompare(b.key));
}

export function isCardExperimentallyEditable(cardId: number): {
  baseAtkEditable: boolean;
  paramCount: number;
  reasonIfLocked?: string;
} {
  const card = getCard(cardId);
  const baseAtkEditable = card.category === 'monster' && typeof card.baseAtk === 'number';
  const paramCount = (PARAMS_BY_CARD_ID[cardId] ?? []).length;
  if (!baseAtkEditable && paramCount === 0) {
    return {
      baseAtkEditable: false,
      paramCount: 0,
      reasonIfLocked: 'Efeito estrutural/posicional sem parâmetro numérico exposto com segurança no motor.',
    };
  }
  return { baseAtkEditable, paramCount };
}

// Isolated localStorage keys — NEVER touches official SaveData!
const PRESETS_STORAGE_KEY = 'estrela_oca_balance_lab_presets_v1';
const EXP_DECKS_STORAGE_KEY = 'estrela_oca_balance_lab_decks_v1';

export interface ExperimentalDeckRecord {
  id: string;
  name: string;
  cards: number[];
  notes?: string;
  updatedAt: string;
}

export function loadExperimentPresets(): SavedExperimentPreset[] {
  if (typeof window === 'undefined' || !window.localStorage) return [];
  try {
    const raw = window.localStorage.getItem(PRESETS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (p): p is SavedExperimentPreset =>
        Boolean(p && typeof p.id === 'string' && typeof p.name === 'string' && p.overrides)
    );
  } catch {
    return [];
  }
}

export function saveExperimentPresets(presets: SavedExperimentPreset[]): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(PRESETS_STORAGE_KEY, JSON.stringify(presets.slice(0, 40)));
  } catch {
    // Ignore storage quota errors in sandboxed frames
  }
}

export function loadExperimentalDecks(): ExperimentalDeckRecord[] {
  if (typeof window === 'undefined' || !window.localStorage) return [];
  try {
    const raw = window.localStorage.getItem(EXP_DECKS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (d): d is ExperimentalDeckRecord =>
        Boolean(d && typeof d.id === 'string' && typeof d.name === 'string' && Array.isArray(d.cards))
    );
  } catch {
    return [];
  }
}

export function saveExperimentalDecks(decks: ExperimentalDeckRecord[]): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(EXP_DECKS_STORAGE_KEY, JSON.stringify(decks.slice(0, 40)));
  } catch {
    // Ignore storage quota errors
  }
}
