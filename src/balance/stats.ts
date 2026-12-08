import { CARDS, STARTER_DECKS } from '../data/cards';
import { BALANCE_LAB_VERSION, ConfidenceInterval } from './types';

export const MIN_SAMPLE_MATCHES = 20;
export const MIN_CARD_PLAY_SAMPLE = 10;
export const MIN_SYNERGY_SAMPLE = 8;
export const MIN_AB_PAIRED_SAMPLE = 20;

export function round4(n: number): number {
  return Math.round(n * 10000) / 10000;
}

export function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/**
 * Wilson score 95% confidence interval for a binomial proportion (z = 1.95996).
 * Well-behaved even for small samples or 0%/100% rates.
 */
export function wilsonCI95(successes: number, total: number): ConfidenceInterval {
  if (total <= 0) return { rate: 0, low: 0, high: 0, n: 0 };
  const p = Math.max(0, Math.min(1, successes / total));
  const z = 1.959963984540054;
  const z2 = z * z;
  const denom = 1 + z2 / total;
  const center = (p + z2 / (2 * total)) / denom;
  const margin = (z * Math.sqrt((p * (1 - p) + z2 / (4 * total)) / total)) / denom;
  return {
    rate: round4(p),
    low: round4(Math.max(0, center - margin)),
    high: round4(Math.min(1, center + margin)),
    n: total,
  };
}

/**
 * Deterministic FNV-1a 64-bit-ish (two 32-bit lanes) fingerprint over the official 150-card catalog,
 * starter decks, and simulator version so exported reports unambiguously identify the exact ruleset.
 */
export function computeCatalogFingerprint(): string {
  const payload = JSON.stringify({
    v: BALANCE_LAB_VERSION,
    count: CARDS.length,
    cards: CARDS.map((c) => [
      c.id,
      c.name,
      c.archetype,
      c.category,
      c.subType,
      c.cardClass ?? null,
      c.rarity,
      c.baseAtk ?? null,
      Boolean(c.isHero),
      Boolean(c.isEquipment),
      c.transformTargetCardId ?? null,
      c.growthCounterMax ?? null,
    ]),
    starters: STARTER_DECKS.map((d) => [d.id, d.cards]),
  });

  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < payload.length; i++) {
    const ch = payload.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193) >>> 0;
    h2 ^= ch + (i & 0xff);
    h2 = Math.imul(h2, 0x85ebca6b) >>> 0;
  }
  return `eo-${CARDS.length}-${h1.toString(16).padStart(8, '0')}${h2.toString(16).padStart(8, '0')}`;
}

export function formatPct(rate: number | null | undefined, digits = 1): string {
  if (rate === null || rate === undefined || !Number.isFinite(rate)) return '—';
  return `${(rate * 100).toFixed(digits)}%`;
}

export function formatSignedPct(diff: number | null | undefined, digits = 1): string {
  if (diff === null || diff === undefined || !Number.isFinite(diff)) return '—';
  const sign = diff > 0 ? '+' : '';
  return `${sign}${(diff * 100).toFixed(digits)} pp`;
}

export function formatDurationMs(ms: number): string {
  if (!Number.isFinite(ms) || ms < 0) return '0s';
  const totalSec = Math.floor(ms / 1000);
  if (totalSec < 60) return `${(ms / 1000).toFixed(ms < 10000 ? 1 : 0)}s`;
  const min = Math.floor(totalSec / 60);
  const sec = totalSec % 60;
  return `${min}m ${sec.toString().padStart(2, '0')}s`;
}

export function pctChange(baseline: number, experimental: number): number | null {
  if (Math.abs(baseline) < 1e-9) return null;
  return round4((experimental - baseline) / Math.abs(baseline));
}
