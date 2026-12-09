import React, { useEffect } from 'react';
import { HollowStarEmblem } from './GameIcons';

export type AppScreen =
  | 'prologue'
  | 'title'
  | 'duel'
  | 'roguelike'
  | 'collection'
  | 'packs'
  | 'art_studio'
  | 'tutorial'
  | 'history'
  | 'settings'
  | 'fx_lab'
  | 'balance_lab';

export const SCREEN_TRANSITION_LABELS: Record<AppScreen, string> = {
  prologue: 'Crônicas da Estrela Oca',
  title: 'Santuário da Estrela Oca',
  duel: 'Preparando o Duelo',
  roguelike: 'Iniciando Jornada',
  collection: 'Abrindo Coleção',
  packs: 'Preparando Pacotes',
  art_studio: 'Oficina de Artes',
  tutorial: 'Consultando o Tomo',
  history: 'Abrindo Crônicas',
  settings: 'Configurações',
  fx_lab: 'Laboratório Visual',
  balance_lab: 'Laboratório de Balanceamento',
};

export type TransitionPhase = 'idle' | 'exiting' | 'holding' | 'entering';

export interface TransitionDurations {
  exitMs: number;
  holdMs: number;
  enterMs: number;
  totalMs: number;
}

/**
 * Normal mode strictly obeys §3 durations (~250ms exit, >=1300ms hold, ~350ms enter, total 1900ms >= 1600ms).
 * Reduced motion eliminates emblem rotation and keeps a gentle, brief dark cross-fade.
 */
export function getScreenTransitionDurations(reducedMotion: boolean): TransitionDurations {
  if (reducedMotion) {
    return { exitMs: 140, holdMs: 420, enterMs: 180, totalMs: 740 };
  }
  return { exitMs: 250, holdMs: 1320, enterMs: 350, totalMs: 1920 };
}

export interface ScreenTransitionState {
  phase: TransitionPhase;
  targetScreen: AppScreen | null;
  label: string;
}

interface ScreenTransitionOverlayProps {
  state: ScreenTransitionState;
  reducedMotion: boolean;
}

/**
 * Full-screen dark-fantasy astrolabe transition veil using the official HollowStarEmblem.
 * Blocks ALL pointer, touch, drag, and keyboard input (capture phase) across every phase != 'idle'.
 */
export const ScreenTransitionOverlay: React.FC<ScreenTransitionOverlayProps> = ({
  state,
  reducedMotion,
}) => {
  const active = state.phase !== 'idle';

  useEffect(() => {
    if (!active) return;
    // Blur focused element so Enter/Space can never trigger underlying buttons
    const el = document.activeElement;
    if (el instanceof HTMLElement && typeof el.blur === 'function') {
      el.blur();
    }

    const blockKey = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
    };
    const blockDrag = (e: DragEvent) => {
      e.preventDefault();
      e.stopPropagation();
    };
    window.addEventListener('keydown', blockKey, { capture: true });
    window.addEventListener('keyup', blockKey, { capture: true });
    window.addEventListener('keypress', blockKey, { capture: true });
    window.addEventListener('dragstart', blockDrag, { capture: true });
    window.addEventListener('drop', blockDrag, { capture: true });
    return () => {
      window.removeEventListener('keydown', blockKey, { capture: true });
      window.removeEventListener('keyup', blockKey, { capture: true });
      window.removeEventListener('keypress', blockKey, { capture: true });
      window.removeEventListener('dragstart', blockDrag, { capture: true });
      window.removeEventListener('drop', blockDrag, { capture: true });
    };
  }, [active]);

  if (!active) return null;

  const durations = getScreenTransitionDurations(reducedMotion);
  const veilOpacity =
    state.phase === 'entering'
      ? 'opacity-0'
      : 'opacity-100';
  const emblemVisible = state.phase === 'holding';

  const swallowPointer = (e: React.SyntheticEvent) => {
    e.preventDefault();
    e.stopPropagation();
  };

  return (
    <div
      data-testid="screen-transition-overlay"
      data-transition-phase={state.phase}
      data-transition-target={state.targetScreen ?? ''}
      role="status"
      aria-live="polite"
      aria-busy="true"
      aria-label={state.label}
      onClick={swallowPointer}
      onDoubleClick={swallowPointer}
      onMouseDown={swallowPointer}
      onPointerDown={swallowPointer}
      onTouchStart={swallowPointer}
      onContextMenu={swallowPointer}
      onDragStart={swallowPointer}
      onDrop={swallowPointer}
      style={{
        transitionDuration: `${
          state.phase === 'exiting'
            ? durations.exitMs
            : state.phase === 'entering'
              ? durations.enterMs
              : 180
        }ms`,
      }}
      className={`fixed inset-0 z-[9999] flex flex-col items-center justify-center select-none pointer-events-auto transition-opacity ease-out ${veilOpacity} bg-[#090A0D]`}
    >
      {/* Subtle bronze radial astrolabe backdrop */}
      <div
        aria-hidden="true"
        className="absolute inset-0 pointer-events-none bg-[radial-gradient(circle_at_50%_48%,rgba(168,94,50,0.14)_0%,rgba(24,27,33,0.45)_38%,rgba(7,8,10,0.98)_76%)]"
      />

      {/* Hairline carved metallic rings */}
      <div
        aria-hidden="true"
        className={`relative flex flex-col items-center justify-center transition-all duration-300 ${
          emblemVisible ? 'opacity-100 scale-100' : 'opacity-0 scale-95'
        }`}
      >
        <div className="relative flex items-center justify-center w-36 h-36">
          <svg
            width="144"
            height="144"
            viewBox="0 0 144 144"
            fill="none"
            aria-hidden="true"
            className={`absolute inset-0 ${reducedMotion ? '' : 'anim-astrolabe-counter'}`}
          >
            <circle cx="72" cy="72" r="66" stroke="#D6C9A7" strokeOpacity="0.16" strokeWidth="1" />
            <circle
              cx="72"
              cy="72"
              r="56"
              stroke="#A85E32"
              strokeOpacity="0.32"
              strokeWidth="1"
              strokeDasharray="6 10"
            />
            <line x1="72" y1="2" x2="72" y2="12" stroke="#D6C9A7" strokeOpacity="0.35" strokeWidth="1" />
            <line x1="72" y1="132" x2="72" y2="142" stroke="#D6C9A7" strokeOpacity="0.35" strokeWidth="1" />
            <line x1="2" y1="72" x2="12" y2="72" stroke="#81A7A0" strokeOpacity="0.32" strokeWidth="1" />
            <line x1="132" y1="72" x2="142" y2="72" stroke="#81A7A0" strokeOpacity="0.32" strokeWidth="1" />
          </svg>

          <div className={reducedMotion ? '' : 'anim-hollow-star-spin'}>
            <HollowStarEmblem size={84} />
          </div>
        </div>

        {/* Carved divider line */}
        <div className="mt-5 flex items-center gap-3">
          <span className="h-px w-12 bg-gradient-to-r from-transparent to-[#A85E32]/60" />
          <span className="h-1.5 w-1.5 rotate-45 border border-[#D6C9A7]/50 bg-[#0D0E11]" />
          <span className="h-px w-12 bg-gradient-to-l from-transparent to-[#A85E32]/60" />
        </div>

        <p
          data-testid="screen-transition-label"
          className="mt-3 font-display text-lg sm:text-xl tracking-[0.14em] text-[#ECE6D8] text-center px-6 title-text-shadow"
        >
          {state.label}
        </p>
      </div>
    </div>
  );
};
