import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, SkipForward } from 'lucide-react';
import { ARCHETYPE_META } from '../data/cards';
import {
  getPrologueArchetypeColor,
  PROLOGUE_SCENES,
  PrologueScene,
} from '../data/prologue';
import { soundFx } from '../utils/audio';
import { HollowStarEmblem } from './GameIcons';

interface PrologueIntroProps {
  isReplayMode: boolean;
  reducedMotion: boolean;
  globalTransitionActive?: boolean;
  onComplete: () => void;
  onSkip: () => void;
}

type ScenePhase = 'contemplating' | 'typing' | 'complete';
type TextVisibility = 'visible' | 'fading-out' | 'hidden';

const BASE_CHAR_MS = 46;
const SCENE_CROSSFADE_MS = 840;
const TEXT_FADE_OUT_MS = 320;

function getCharDelayMs(prevChar: string): number {
  if (prevChar === '.') return BASE_CHAR_MS + 320;
  if (prevChar === '—' || prevChar === ';') return BASE_CHAR_MS + 220;
  if (prevChar === ',' || prevChar === ':') return BASE_CHAR_MS + 160;
  return BASE_CHAR_MS;
}

export const PrologueIntro: React.FC<PrologueIntroProps> = ({
  isReplayMode,
  reducedMotion,
  globalTransitionActive = false,
  onComplete,
  onSkip,
}) => {
  const prefersReducedMotion =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const effectiveReducedMotion = Boolean(reducedMotion || prefersReducedMotion);

  const [sceneIndex, setSceneIndex] = useState<number>(0);
  const totalScenes = PROLOGUE_SCENES.length;
  const scene: PrologueScene = PROLOGUE_SCENES[sceneIndex] ?? PROLOGUE_SCENES[0];
  const isLastScene = sceneIndex >= totalScenes - 1;

  // Outgoing visual layer kept underneath while the incoming scene cross-dissolves smoothly
  const [outgoingSceneIndex, setOutgoingSceneIndex] = useState<number | null>(null);
  const outgoingScene =
    outgoingSceneIndex !== null ? (PROLOGUE_SCENES[outgoingSceneIndex] ?? null) : null;

  // Decoupled text snapshot: holds outgoing scene text & revealedCount frozen while fading out,
  // swapping & resetting to 0 ONLY after opacity reaches 0 (never perceptible to the player)
  const [textSceneIndex, setTextSceneIndex] = useState<number>(0);
  const textScene: PrologueScene = PROLOGUE_SCENES[textSceneIndex] ?? PROLOGUE_SCENES[0];
  const textFullLength = textScene.narration.length;

  const [textVisibility, setTextVisibility] = useState<TextVisibility>(() =>
    effectiveReducedMotion ? 'visible' : 'hidden'
  );
  const textVisibilityRef = useRef<TextVisibility>(textVisibility);
  textVisibilityRef.current = textVisibility;

  const [phase, setPhase] = useState<ScenePhase>(() =>
    effectiveReducedMotion ? 'complete' : 'contemplating'
  );
  const [revealedCount, setRevealedCount] = useState<number>(() =>
    effectiveReducedMotion ? textFullLength : 0
  );
  const [curtainPhase, setCurtainPhase] = useState<'dark' | 'fading' | 'done'>(() =>
    effectiveReducedMotion ? 'done' : 'dark'
  );
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  const dissolveTimerRef = useRef<number | null>(null);
  const fadeOutTimerRef = useRef<number | null>(null);
  const contemplateTimerRef = useRef<number | null>(null);
  const hasStartedInitialBootRef = useRef<boolean>(false);

  const clearSceneTimers = useCallback(() => {
    if (dissolveTimerRef.current !== null) {
      window.clearTimeout(dissolveTimerRef.current);
      dissolveTimerRef.current = null;
    }
    if (fadeOutTimerRef.current !== null) {
      window.clearTimeout(fadeOutTimerRef.current);
      fadeOutTimerRef.current = null;
    }
    if (contemplateTimerRef.current !== null) {
      window.clearTimeout(contemplateTimerRef.current);
      contemplateTimerRef.current = null;
    }
  }, []);

  const clearContemplateTimer = useCallback(() => {
    if (contemplateTimerRef.current !== null) {
      window.clearTimeout(contemplateTimerRef.current);
      contemplateTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      clearSceneTimers();
    };
  }, [clearSceneTimers]);

  // Preload prologue images silently so every cross-dissolve starts with decoded textures
  useEffect(() => {
    if (typeof Image === 'undefined') return;
    const urls = new Set<string>();
    for (const s of PROLOGUE_SCENES) {
      if (s.imagePath) urls.add(s.imagePath);
      if (s.panels) {
        for (const p of s.panels) urls.add(p.imagePath);
      }
    }
    urls.forEach((url) => {
      const img = new Image();
      img.referrerPolicy = 'no-referrer';
      img.src = url;
    });
  }, []);

  const textSegmentOffsets = useMemo(() => {
    const offsets: number[] = [];
    let acc = 0;
    for (const seg of textScene.narrationSegments) {
      offsets.push(acc);
      acc += seg.text.length;
    }
    return offsets;
  }, [textScene.narrationSegments]);

  // Brief dark curtain entrance (~620ms fade from black) skipped under reducedMotion
  useEffect(() => {
    if (effectiveReducedMotion) {
      setCurtainPhase('done');
      return;
    }
    const startFade = window.setTimeout(() => {
      setCurtainPhase('fading');
    }, 60);
    const finishFade = window.setTimeout(() => {
      setCurtainPhase('done');
    }, 680);
    return () => {
      window.clearTimeout(startFade);
      window.clearTimeout(finishFade);
    };
  }, [effectiveReducedMotion]);

  // Honor reducedMotion dynamically if toggled mid-prologue
  useEffect(() => {
    if (!effectiveReducedMotion) return;
    clearSceneTimers();
    setOutgoingSceneIndex(null);
    setTextSceneIndex(sceneIndex);
    setTextVisibility('visible');
    textVisibilityRef.current = 'visible';
    setPhase('complete');
    setRevealedCount(PROLOGUE_SCENES[sceneIndex]?.narration.length ?? 0);
  }, [effectiveReducedMotion, sceneIndex, clearSceneTimers]);

  // Initial Cena I contemplation before narration softly appears
  useEffect(() => {
    if (hasStartedInitialBootRef.current || globalTransitionActive || effectiveReducedMotion) {
      return;
    }
    hasStartedInitialBootRef.current = true;
    const initialScene = PROLOGUE_SCENES[0];
    contemplateTimerRef.current = window.setTimeout(() => {
      contemplateTimerRef.current = null;
      setTextSceneIndex(0);
      setTextVisibility('visible');
      textVisibilityRef.current = 'visible';
      setPhase('typing');
      setRevealedCount(1);
    }, initialScene.contemplationMs);
  }, [globalTransitionActive, effectiveReducedMotion]);

  // Slow spoken-pace typewriter reveal (runs only once textSnapshot is visible for active scene)
  useEffect(() => {
    if (
      globalTransitionActive ||
      effectiveReducedMotion ||
      phase !== 'typing' ||
      textVisibility !== 'visible' ||
      textSceneIndex !== sceneIndex
    ) {
      return;
    }
    if (revealedCount >= textFullLength) {
      setPhase('complete');
      return;
    }
    const prevChar = revealedCount > 0 ? textScene.narration.charAt(revealedCount - 1) : '';
    const delay = getCharDelayMs(prevChar);
    const timer = window.setTimeout(() => {
      setRevealedCount((c) => Math.min(textFullLength, c + 1));
    }, delay);
    return () => window.clearTimeout(timer);
  }, [
    globalTransitionActive,
    effectiveReducedMotion,
    phase,
    textVisibility,
    textSceneIndex,
    sceneIndex,
    revealedCount,
    textFullLength,
    textScene.narration,
  ]);

  const markImageFailed = useCallback((path: string) => {
    setFailedImages((prev) => (prev[path] ? prev : { ...prev, [path]: true }));
  }, []);

  const goToScene = useCallback(
    (nextIndex: number) => {
      if (
        globalTransitionActive ||
        nextIndex === sceneIndex ||
        nextIndex < 0 ||
        nextIndex >= totalScenes
      ) {
        return;
      }

      hasStartedInitialBootRef.current = true;
      clearSceneTimers();

      if (effectiveReducedMotion) {
        setOutgoingSceneIndex(null);
        setSceneIndex(nextIndex);
        setTextSceneIndex(nextIndex);
        setTextVisibility('visible');
        textVisibilityRef.current = 'visible';
        setPhase('complete');
        setRevealedCount(PROLOGUE_SCENES[nextIndex].narration.length);
        return;
      }

      // 1. Begin optical visual cross-dissolve (outgoing stays underneath at 100%, incoming dissolves 0 -> 1)
      setOutgoingSceneIndex(sceneIndex);
      setSceneIndex(nextIndex);
      dissolveTimerRef.current = window.setTimeout(() => {
        dissolveTimerRef.current = null;
        setOutgoingSceneIndex(null);
      }, SCENE_CROSSFADE_MS + 40);

      // 2. Fade outgoing text out smoothly while keeping its content/progress intact;
      //    only switch textSceneIndex and reset revealedCount once opacity is strictly 0
      if (textVisibilityRef.current === 'hidden') {
        setTextSceneIndex(nextIndex);
        setPhase('contemplating');
        setRevealedCount(0);
      } else {
        setTextVisibility('fading-out');
        textVisibilityRef.current = 'fading-out';
        fadeOutTimerRef.current = window.setTimeout(() => {
          fadeOutTimerRef.current = null;
          setTextSceneIndex(nextIndex);
          setPhase('contemplating');
          setRevealedCount(0);
          setTextVisibility('hidden');
          textVisibilityRef.current = 'hidden';
        }, TEXT_FADE_OUT_MS);
      }

      // 3. After visual contemplation of the new scene, gently fade in title & begin spoken typing
      const targetScene = PROLOGUE_SCENES[nextIndex];
      contemplateTimerRef.current = window.setTimeout(() => {
        contemplateTimerRef.current = null;
        setTextSceneIndex(nextIndex);
        setTextVisibility('visible');
        textVisibilityRef.current = 'visible';
        setPhase('typing');
        setRevealedCount(1);
      }, targetScene.contemplationMs);
    },
    [clearSceneTimers, effectiveReducedMotion, globalTransitionActive, sceneIndex, totalScenes]
  );

  // Clicking the visual stage completes the current text reveal if still typing,
  // but NEVER changes the scene automatically — only "Próximo" advances scenes.
  const handleRevealCurrentText = useCallback(() => {
    if (globalTransitionActive || textVisibilityRef.current === 'fading-out') return;
    if (
      textSceneIndex === sceneIndex &&
      phase === 'complete' &&
      textVisibilityRef.current === 'visible'
    ) {
      return;
    }
    clearContemplateTimer();
    soundFx.play('click');
    setTextSceneIndex(sceneIndex);
    setTextVisibility('visible');
    textVisibilityRef.current = 'visible';
    setPhase('complete');
    setRevealedCount(PROLOGUE_SCENES[sceneIndex]?.narration.length ?? 0);
  }, [clearContemplateTimer, globalTransitionActive, phase, sceneIndex, textSceneIndex]);

  // Explicit "Próximo" button (or "Prosseguir" / "Voltar ao Menu" on Cena 09) advances scene
  const handleNextScene = useCallback(() => {
    if (globalTransitionActive) return;
    soundFx.play('click');
    if (isLastScene) {
      onComplete();
      return;
    }
    goToScene(sceneIndex + 1);
  }, [globalTransitionActive, goToScene, isLastScene, onComplete, sceneIndex]);

  const handlePrevious = useCallback(() => {
    if (globalTransitionActive || sceneIndex <= 0) return;
    soundFx.play('click');
    goToScene(sceneIndex - 1);
  }, [globalTransitionActive, goToScene, sceneIndex]);

  const handleSkip = useCallback(() => {
    if (globalTransitionActive) return;
    soundFx.play('click');
    onSkip();
  }, [globalTransitionActive, onSkip]);

  // Keyboard shortcuts: Esc skips; ArrowLeft goes back; Enter/Space completes slow typing (and focused buttons trigger naturally)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (globalTransitionActive) return;
      const target = e.target as HTMLElement | null;
      if (target && target.tagName === 'BUTTON' && (e.key === 'Enter' || e.key === ' ')) {
        return;
      }
      if (e.key === ' ' || e.key === 'Enter') {
        if (phase !== 'complete') {
          e.preventDefault();
          handleRevealCurrentText();
        }
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        handlePrevious();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        handleSkip();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [globalTransitionActive, handlePrevious, handleRevealCurrentText, handleSkip, phase]);

  const renderFallbackArtwork = (title: string, accent: string) => (
    <div
      className="w-full h-full flex flex-col items-center justify-center bg-[#0D0F14] relative overflow-hidden"
      style={{
        backgroundImage: `radial-gradient(circle at 50% 44%, ${accent}24 0%, rgba(16,18,24,0.92) 52%, #08090C 100%)`,
      }}
    >
      <HollowStarEmblem size={96} className="opacity-70" />
      <p className="mt-4 font-display text-sm tracking-[0.2em] uppercase text-[#C9BFA9]/75">
        {title}
      </p>
    </div>
  );

  const renderSceneArtwork = (targetScene: PrologueScene) => {
    if (targetScene.layout === 'triptych' && targetScene.panels) {
      // Three frameless illustrations with transparent-edged alpha masks blending seamlessly into one another — ZERO text on images
      const slicePositions = [
        'left-0 w-[42%] sm:w-[40%] z-10',
        'left-[29%] sm:left-[30%] w-[42%] sm:w-[40%] z-20',
        'right-0 w-[42%] sm:w-[40%] z-10',
      ];
      const maskByIndex = [
        'linear-gradient(to right, rgba(0,0,0,0.45) 0%, black 16%, black 66%, transparent 100%)',
        'linear-gradient(to right, transparent 0%, black 22%, black 78%, transparent 100%)',
        'linear-gradient(to right, transparent 0%, black 34%, black 84%, rgba(0,0,0,0.45) 100%)',
      ];

      return (
        <div className="relative w-full h-full overflow-hidden bg-[#08090C]">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_42%,rgba(81,64,95,0.20)_0%,rgba(14,17,22,0.72)_54%,#08090C_100%)]"
          />

          {targetScene.panels.map((panel, idx) => {
            const meta = ARCHETYPE_META[panel.archetype];
            const failed = Boolean(failedImages[panel.imagePath]);
            const maskStyle = maskByIndex[idx] ?? maskByIndex[1];
            return (
              <div
                key={panel.id}
                data-testid={`prologue-panel-${panel.id}`}
                style={{
                  WebkitMaskImage: maskStyle,
                  maskImage: maskStyle,
                }}
                className={`absolute inset-y-0 ${slicePositions[idx] ?? slicePositions[1]} overflow-hidden`}
              >
                {!failed ? (
                  <img
                    src={panel.imagePath}
                    alt={panel.imageAlt}
                    referrerPolicy="no-referrer"
                    onError={() => markImageFailed(panel.imagePath)}
                    className={`w-full h-full object-cover ${panel.cropClass}`}
                  />
                ) : (
                  renderFallbackArtwork(panel.factionName, meta.light)
                )}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#08090C]/75 via-transparent to-[#08090C]/88"
                />
              </div>
            );
          })}
        </div>
      );
    }

    const src = targetScene.imagePath ?? '';
    const imgFailed = !src || Boolean(failedImages[src]);

    return (
      <div className="relative w-full h-full overflow-hidden bg-[#08090C]">
        {!imgFailed ? (
          <img
            src={src}
            alt={targetScene.imageAlt ?? targetScene.title}
            referrerPolicy="no-referrer"
            onError={() => markImageFailed(src)}
            className={`w-full h-full object-cover ${targetScene.imagePositionClass ?? 'object-center'}`}
          />
        ) : (
          renderFallbackArtwork(targetScene.title, targetScene.accentColor)
        )}
      </div>
    );
  };

  const narrativeScrimVisible = textVisibility === 'visible' || effectiveReducedMotion;

  const textContainerClass = effectiveReducedMotion
    ? 'opacity-100 translate-y-0'
    : textVisibility === 'visible'
      ? 'opacity-100 translate-y-0 transition-[opacity,transform] duration-500 ease-out'
      : textVisibility === 'fading-out'
        ? 'opacity-0 translate-y-[3px] transition-[opacity,transform] duration-300 ease-out'
        : 'opacity-0 translate-y-[6px] transition-none';

  return (
    <section
      aria-label="Prólogo Narrativo de Estrela Oca"
      data-testid="prologue-screen"
      data-scene-id={scene.id}
      data-scene-index={scene.index}
      data-scene-phase={phase}
      className="relative h-[100dvh] w-full overflow-hidden bg-[#08090C] text-[#F4EFE4] select-none"
    >
      {/* Initial brief dark opening fade */}
      {curtainPhase !== 'done' && (
        <div
          aria-hidden="true"
          className={`pointer-events-none fixed inset-0 z-40 bg-[#050608] transition-opacity duration-[620ms] ease-out ${
            curtainPhase === 'fading' ? 'opacity-0' : 'opacity-100'
          }`}
        />
      )}

      {/* Main visual canvas with smooth optical cross-dissolve between scenes */}
      <div
        onClick={handleRevealCurrentText}
        className={`absolute inset-0 ${phase !== 'complete' ? 'cursor-pointer' : 'cursor-default'}`}
      >
        <div className="relative w-full h-full">
          {outgoingScene && (
            <div
              key={`out-${outgoingScene.id}`}
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 z-0"
            >
              {renderSceneArtwork(outgoingScene)}
            </div>
          )}

          <div
            key={`in-${scene.id}`}
            className={`absolute inset-0 z-10 ${
              outgoingScene && !effectiveReducedMotion ? 'prologue-scene-crossfade-in' : ''
            }`}
          >
            {renderSceneArtwork(scene)}
          </div>
        </div>

        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 z-20 h-24 bg-gradient-to-b from-[#07080B]/82 via-[#07080B]/35 to-transparent"
        />

        {/* Constant gentle lower edge vignette (keeps controls legible without height snaps) */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 z-20 h-[26%] min-h-[120px] bg-gradient-to-t from-[#060709]/85 via-[#07080B]/35 to-transparent"
        />

        {/* Narrative reading scrim transitions strictly by opacity for smooth bloom & dissolve */}
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-x-0 bottom-0 z-20 h-[44%] min-h-[220px] bg-gradient-to-t from-[#060709] via-[#07080B]/88 to-transparent transition-opacity duration-500 ease-in-out ${
            narrativeScrimVisible ? 'opacity-100' : 'opacity-0'
          }`}
        />

        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-20 shadow-[inset_0_0_96px_rgba(0,0,0,0.68)]"
        />
      </div>

      {/* Top Navigation & Progress Chrome */}
      <header className="relative z-30 flex flex-wrap items-center justify-between gap-3 px-4 sm:px-8 lg:px-12 pt-4 sm:pt-5">
        <div className="flex items-center gap-3 min-w-0">
          <HollowStarEmblem size={24} className="shrink-0" />
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="font-display text-xs sm:text-sm tracking-[0.18em] uppercase text-[#E7DAC0] truncate">
              Estrela Oca
            </span>
            <span className="text-[#8E7B5B]" aria-hidden="true">
              ·
            </span>
            <span
              data-testid="prologue-scene-counter"
              className="text-xs font-medium tabular-nums text-[#C8BFA9] whitespace-nowrap"
            >
              {scene.index} / {totalScenes}
            </span>
          </div>
        </div>

        {/* 9-step segmented scene rail */}
        <div
          aria-label="Progresso das cenas do prólogo"
          className="hidden md:flex items-center gap-1.5 flex-1 max-w-md mx-4"
        >
          {PROLOGUE_SCENES.map((s, idx) => {
            const isCurrent = idx === sceneIndex;
            const isPast = idx < sceneIndex;
            return (
              <button
                key={s.id}
                type="button"
                aria-label={`Ir para ${s.subtitle}: ${s.title}`}
                onClick={() => {
                  soundFx.play('click');
                  goToScene(idx);
                }}
                className="group py-2 flex-1 cursor-pointer focus-visible:outline-none"
              >
                <span
                  className={`block h-[3px] w-full rounded-[1px] transition-colors duration-500 ${
                    isCurrent
                      ? phase === 'complete'
                        ? 'bg-[#F2B45B]'
                        : 'bg-[#D6B06A]/75'
                      : isPast
                        ? 'bg-[#B99252]/75 group-hover:bg-[#E5B663]'
                        : 'bg-[#FFFFFF]/20 group-hover:bg-[#FFFFFF]/42'
                  }`}
                />
              </button>
            );
          })}
        </div>

        {/* Always-accessible Skip control (>=40px touch height) */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            data-testid="skip-prologue-btn"
            onClick={handleSkip}
            className="inline-flex items-center justify-center gap-1.5 min-h-[40px] px-3.5 py-2 rounded-[2px] border border-[#8E7B5B]/55 bg-[#12151C]/90 hover:bg-[#1E222D] hover:border-[#D49D4A] text-xs font-medium text-[#EAE2D3] transition-colors cursor-pointer"
          >
            <SkipForward size={13} className="text-[#D49D4A]" />
            <span>{isReplayMode ? 'Fechar prólogo' : 'Pular prólogo'}</span>
          </button>
        </div>
      </header>

      {/* Bottom Narration & Manual Advance Bar */}
      <footer className="pointer-events-none absolute inset-x-0 bottom-0 z-30 px-4 sm:px-8 lg:px-12 pb-5 sm:pb-7">
        <div className="max-w-6xl mx-auto flex flex-col lg:flex-row lg:items-end justify-between gap-4 sm:gap-6">
          {/* External Narrative Copy — frozen during fade-out and swapped invisibly at opacity 0 */}
          <div className={`max-w-3xl space-y-1.5 sm:space-y-2 ${textContainerClass}`}>
            <div className="flex items-center gap-2.5">
              <span
                className="text-[11px] font-display uppercase tracking-[0.22em]"
                style={{ color: textScene.accentColor }}
              >
                {textScene.subtitle}
              </span>
              <span className="h-px w-8 bg-[#8E7B5B]/50" aria-hidden="true" />
              <h1 className="font-display text-sm sm:text-base font-bold tracking-[0.08em] uppercase text-[#F2EAE0] title-text-shadow">
                {textScene.title}
              </h1>
            </div>

            <p
              data-testid="prologue-narration-text"
              aria-label={textScene.narration}
              className="text-sm sm:text-base lg:text-[18px] text-[#F3EDE0] leading-relaxed font-normal title-text-shadow"
            >
              {textScene.narrationSegments.map((seg, idx) => {
                const start = textSegmentOffsets[idx] ?? 0;
                const visibleLen = Math.max(
                  0,
                  Math.min(seg.text.length, revealedCount - start)
                );
                const shown = seg.text.slice(0, visibleLen);
                const hidden = seg.text.slice(visibleLen);
                const color = seg.archetype
                  ? getPrologueArchetypeColor(seg.archetype)
                  : undefined;
                const segmentClass = seg.archetype
                  ? 'font-display font-semibold tracking-[0.04em]'
                  : '';

                return (
                  <span
                    key={`${textScene.id}-seg-${idx}`}
                    className={segmentClass}
                    style={color ? { color } : undefined}
                  >
                    <span>{shown}</span>
                    {hidden && (
                      <span aria-hidden="true" className="opacity-0 select-none">
                        {hidden}
                      </span>
                    )}
                  </span>
                );
              })}
            </p>
          </div>

          {/* Interactive Manual Navigation Controls */}
          <div className="pointer-events-auto flex items-center justify-between sm:justify-end gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handlePrevious}
              disabled={sceneIndex === 0}
              className="inline-flex items-center justify-center gap-1 min-h-[42px] px-3.5 py-2 rounded-[2px] border border-[#746753]/50 bg-[#12141A]/90 hover:bg-[#1D212B] disabled:opacity-35 disabled:pointer-events-none text-xs font-medium text-[#D8CFBE] transition-all duration-300 cursor-pointer"
            >
              <ChevronLeft size={14} />
              <span>Anterior</span>
            </button>

            <button
              type="button"
              data-testid={isLastScene ? 'prologue-complete-btn' : 'prologue-next-btn'}
              onClick={handleNextScene}
              className={`inline-flex items-center justify-center gap-2 min-h-[42px] px-5 py-2 rounded-[2px] border text-xs sm:text-sm font-display font-bold tracking-[0.06em] uppercase transition-all duration-300 cursor-pointer ${
                isLastScene || phase === 'complete'
                  ? 'border-[#F2B45B] bg-gradient-to-b from-[#3A2916] to-[#23180D] hover:from-[#4C361D] hover:to-[#2D1F11] text-[#FCE6BE] shadow-[0_8px_24px_rgba(0,0,0,0.65)]'
                  : 'border-[#C89B54]/65 bg-[#1B1813]/92 hover:bg-[#2A2319] text-[#EAE0CC]'
              }`}
            >
              <span>
                {isLastScene
                  ? isReplayMode
                    ? 'Voltar ao Menu'
                    : 'Prosseguir'
                  : 'Próximo'}
              </span>
              <ChevronRight size={15} />
            </button>
          </div>
        </div>
      </footer>
    </section>
  );
};
