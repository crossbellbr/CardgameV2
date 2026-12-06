import { Archetype, Rarity } from '../data/cards';

export interface RarityVfxParams {
  durationMs: number;
  particleCount: number;
  rings: number;
  ringColor: string;
  secondaryColor: string;
  strokeWidth: number;
  label: string;
}

/** Exact rarity timings & particle budgets (Direção Visual v1.1.0 §4.1). */
export const RARITY_VFX_PARAMS: Record<Rarity, RarityVfxParams> = {
  common: {
    durationMs: 850,
    particleCount: 9,
    rings: 1,
    ringColor: '#9DA4AB',
    secondaryColor: '#D6D2C8',
    strokeWidth: 1.5,
    label: 'Comum',
  },
  uncommon: {
    durationMs: 950,
    particleCount: 13,
    rings: 1,
    ringColor: '#C79B6E',
    secondaryColor: '#E5C097',
    strokeWidth: 1.8,
    label: 'Incomum',
  },
  rare: {
    durationMs: 1100,
    particleCount: 17,
    rings: 2,
    ringColor: '#7FB2C2',
    secondaryColor: '#B8DCE6',
    strokeWidth: 2.0,
    label: 'Rara',
  },
  epic: {
    durationMs: 1300,
    particleCount: 22,
    rings: 2,
    ringColor: '#C98A7A',
    secondaryColor: '#E58A43',
    strokeWidth: 2.3,
    label: 'Épica',
  },
  legendary: {
    durationMs: 1550,
    particleCount: 28,
    rings: 3,
    ringColor: '#F2B45B',
    secondaryColor: '#FCE0A8',
    strokeWidth: 2.6,
    label: 'Lendária',
  },
};

export const HERO_VFX_DURATION_MS = 2200;
export const MAX_SIMULTANEOUS_PARTICLES = 90;

export const FEEDBACK_DURATIONS_MS = {
  attack: 420,
  impact: 420,
  destroy: 540,
  tie: 620,
  sacrifice: 540,
  move: 380,
  swap: 440,
  equip: 460,
  delta: 760,
  cardStreak: 340,
} as const;

export interface ArchetypeVfxPalette {
  primary: string;
  secondary: string;
  core: string;
  smoke: string;
  glow: string;
  dark: string;
  particleShape: 'spark' | 'ember' | 'polygon' | 'diamond';
}

export function getArchetypeVfxPalette(archetype: Archetype): ArchetypeVfxPalette {
  switch (archetype) {
    case 'ferruneos':
      return {
        primary: '#F2B45B',
        secondary: '#A85E32',
        core: '#FFF0D2',
        smoke: '#4B443E',
        glow: 'rgba(242, 180, 91, 0.34)',
        dark: '#22282E',
        particleShape: 'spark',
      };
    case 'vigilia':
      return {
        primary: '#E58A43',
        secondary: '#9E3D2E',
        core: '#FFE4C2',
        smoke: '#43383C',
        glow: 'rgba(229, 138, 67, 0.34)',
        dark: '#2A2329',
        particleShape: 'ember',
      };
    case 'orun':
      return {
        primary: '#81A7A0',
        secondary: '#4D7F90',
        core: '#DFF2EE',
        smoke: '#2F3E44',
        glow: 'rgba(129, 167, 160, 0.32)',
        dark: '#182127',
        particleShape: 'diamond',
      };
    case 'miriades':
      return {
        primary: '#D2C4D9',
        secondary: '#6B5580',
        core: '#F4ECFA',
        smoke: '#372F40',
        glow: 'rgba(210, 196, 217, 0.32)',
        dark: '#221E28',
        particleShape: 'diamond',
      };
    case 'companhia':
      return {
        primary: '#C99B59',
        secondary: '#4A827E',
        core: '#FAECD4',
        smoke: '#3A3A38',
        glow: 'rgba(201, 155, 89, 0.32)',
        dark: '#232020',
        particleShape: 'spark',
      };
    case 'seiva':
      return {
        primary: '#C78BA7',
        secondary: '#4C7A5C',
        core: '#F7E3EC',
        smoke: '#2D3F34',
        glow: 'rgba(199, 139, 167, 0.32)',
        dark: '#1C2A22',
        particleShape: 'ember',
      };
    case 'independent':
      return {
        primary: '#D6C9A7',
        secondary: '#8F969A',
        core: '#F6F0E0',
        smoke: '#3B3F45',
        glow: 'rgba(214, 201, 167, 0.26)',
        dark: '#1D2024',
        particleShape: 'diamond',
      };
  }
}

export function getResponseVisualLabel(visual: 'block' | 'deflect' | 'cancel' | 'return'): string {
  switch (visual) {
    case 'block':
      return 'Bloqueio';
    case 'deflect':
      return 'Desvio';
    case 'cancel':
      return 'Cancelamento';
    case 'return':
      return 'Retorno';
  }
}
