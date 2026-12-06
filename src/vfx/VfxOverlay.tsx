import React, { useEffect, useImperativeHandle, useRef, useState } from 'react';
import { Archetype, Rarity, ResponseOutcomeVisual } from '../data/cards';
import { VisualEvent } from '../engine/types';
import {
  FEEDBACK_DURATIONS_MS,
  getArchetypeVfxPalette,
  HERO_VFX_DURATION_MS,
  MAX_SIMULTANEOUS_PARTICLES,
  RARITY_VFX_PARAMS,
} from './vfxConfig';

export interface Point2D {
  x: number;
  y: number;
}

export interface VfxTriggerPayload {
  id: string;
  event: VisualEvent;
  source: Point2D;
  target: Point2D;
  secondary?: Point2D;
}

export interface VfxMetricsSnapshot {
  canvasActive: boolean;
  activeParticles: number;
  activeEffects: number;
  lastDurationMs: number;
}

export interface VfxOverlayHandle {
  trigger: (payload: VfxTriggerPayload) => void;
  clear: () => void;
}

interface ActiveSvgEffect {
  id: string;
  kind:
    | 'monster'
    | 'spell'
    | 'response'
    | 'hero-colosso'
    | 'hero-arauto'
    | 'hero-tita'
    | 'hero-quimera'
    | 'hero-mestre'
    | 'hero-coracao'
    | 'transform'
    | 'attack'
    | 'impact'
    | 'destroy'
    | 'tie'
    | 'sacrifice'
    | 'move'
    | 'swap'
    | 'equip'
    | 'delta'
    | 'streak'
    | 'summon-wave';
  rarity: Rarity;
  archetype: Archetype;
  responseVisual: ResponseOutcomeVisual;
  source: Point2D;
  target: Point2D;
  secondary?: Point2D;
  elapsed: number;
  duration: number;
  waveRadius?: number;
  label?: string;
  deltaValue?: number;
  deltaTone?: 'atk_up' | 'atk_down' | 'pv_up' | 'pv_down';
}

interface PooledParticle {
  alive: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  gravity: number;
  drag: number;
  life: number;
  maxLife: number;
  size: number;
  rot: number;
  vrot: number;
  color: string;
  shape: 'spark' | 'ember' | 'polygon' | 'diamond' | 'shard' | 'ash' | 'smoke';
}

interface VfxOverlayProps {
  paused?: boolean;
  playbackSpeed?: number; // 1 = normal, 1.45 = fast, 0.74 = cinematic
  reducedMotion?: boolean;
  onMetrics?: (metrics: VfxMetricsSnapshot) => void;
  className?: string;
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function easeOutCubic(t: number): number {
  const k = 1 - clamp01(t);
  return 1 - k * k * k;
}

function easeOutBack(t: number): number {
  const c1 = 1.4;
  const c3 = c1 + 1;
  const x = clamp01(t) - 1;
  return 1 + c3 * x * x * x + c1 * x * x;
}

function createParticlePool(): PooledParticle[] {
  const pool: PooledParticle[] = [];
  for (let i = 0; i < MAX_SIMULTANEOUS_PARTICLES; i++) {
    pool.push({
      alive: false,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      gravity: 0,
      drag: 0.96,
      life: 0,
      maxLife: 1,
      size: 3,
      rot: 0,
      vrot: 0,
      color: '#F2B45B',
      shape: 'spark',
    });
  }
  return pool;
}

/**
 * Pure 2D VFX Overlay (React + Inline SVG + Canvas 2D only).
 * Zero external animation libraries. Stops rAF completely when idle.
 */
export const VfxOverlay = React.forwardRef<VfxOverlayHandle, VfxOverlayProps>(
  ({ paused = false, playbackSpeed = 1, reducedMotion = false, onMetrics, className = '' }, ref) => {
    const containerRef = useRef<HTMLDivElement | null>(null);
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const poolRef = useRef<PooledParticle[]>(createParticlePool());
    const effectsRef = useRef<ActiveSvgEffect[]>([]);
    const rafRef = useRef<number | null>(null);
    const lastFrameRef = useRef<number>(0);
    const lastDurationRef = useRef<number>(0);
    const pausedRef = useRef(paused);
    const speedRef = useRef(playbackSpeed);
    const reducedRef = useRef(reducedMotion);
    const onMetricsRef = useRef(onMetrics);

    const METRICS_THROTTLE_MS = 150;
    const hadSvgEffectsRef = useRef<boolean>(false);
    const canvasActiveRef = useRef<boolean>(false);
    const lastMetricsAtRef = useRef<number>(0);

    const [renderEffects, setRenderEffects] = useState<ActiveSvgEffect[]>([]);
    const [canvasActive, setCanvasActive] = useState(false);
    const [bounds, setBounds] = useState<{ w: number; h: number }>({ w: 1280, h: 720 });

    pausedRef.current = paused;
    speedRef.current = playbackSpeed;
    reducedRef.current = reducedMotion;
    onMetricsRef.current = onMetrics;

    // Resize canvas crisp DPR to match container
    useEffect(() => {
      const el = containerRef.current;
      if (!el) return;

      const syncSize = () => {
        const rect = el.getBoundingClientRect();
        const w = Math.max(1, Math.round(rect.width));
        const h = Math.max(1, Math.round(rect.height));
        setBounds({ w, h });
        const canvas = canvasRef.current;
        if (canvas) {
          const dpr = Math.min(window.devicePixelRatio || 1, 2);
          canvas.width = Math.round(w * dpr);
          canvas.height = Math.round(h * dpr);
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          }
        }
      };

      syncSize();
      const ro = new ResizeObserver(syncSize);
      ro.observe(el);
      return () => ro.disconnect();
    }, []);

    const spawnParticles = (
      x: number,
      y: number,
      count: number,
      colorA: string,
      colorB: string,
      shape: PooledParticle['shape'],
      opts?: {
        speedMin?: number;
        speedMax?: number;
        gravity?: number;
        lifeMin?: number;
        lifeMax?: number;
        sizeMin?: number;
        sizeMax?: number;
        angleMin?: number;
        angleMax?: number;
        spreadX?: number;
        spreadY?: number;
      }
    ) => {
      const targetCount = reducedRef.current ? Math.min(4, Math.ceil(count * 0.25)) : count;
      const pool = poolRef.current;
      let spawned = 0;

      const sMin = opts?.speedMin ?? 40;
      const sMax = opts?.speedMax ?? 165;
      const g = opts?.gravity ?? 40;
      const lMin = opts?.lifeMin ?? 0.35;
      const lMax = opts?.lifeMax ?? 0.85;
      const szMin = opts?.sizeMin ?? 2.2;
      const szMax = opts?.sizeMax ?? 5.5;
      const aMin = opts?.angleMin ?? 0;
      const aMax = opts?.angleMax ?? Math.PI * 2;
      const sx = opts?.spreadX ?? 8;
      const sy = opts?.spreadY ?? 8;

      for (let i = 0; i < pool.length && spawned < targetCount; i++) {
        const p = pool[i];
        if (p.alive) continue;
        const t = targetCount > 1 ? spawned / targetCount : 0;
        const jitter = (Math.sin((spawned + 1) * 12.9898 + x * 0.1) * 43758.5453) % 1;
        const rand = Math.abs(jitter);
        const angle = aMin + (aMax - aMin) * (t * 0.72 + rand * 0.28);
        const speed = sMin + (sMax - sMin) * rand;

        p.alive = true;
        p.x = x + (rand - 0.5) * 2 * sx;
        p.y = y + (Math.cos(angle) * 0.5) * sy;
        p.vx = Math.cos(angle) * speed;
        p.vy = Math.sin(angle) * speed;
        p.gravity = g;
        p.drag = shape === 'ash' || shape === 'ember' ? 0.975 : 0.94;
        p.life = 0;
        p.maxLife = lMin + (lMax - lMin) * rand;
        p.size = szMin + (szMax - szMin) * rand;
        p.rot = angle;
        p.vrot = (rand - 0.5) * 6;
        p.color = spawned % 3 === 0 ? colorB : colorA;
        p.shape = shape;
        spawned++;
      }
    };

    const hexToRgba = (hex: string, a: number): string => {
      if (!hex.startsWith('#')) return hex;
      const clean = hex.slice(1);
      const full = clean.length === 3
        ? clean[0] + clean[0] + clean[1] + clean[1] + clean[2] + clean[2]
        : clean;
      const num = parseInt(full, 16);
      if (Number.isNaN(num)) return `rgba(242,180,91,${a})`;
      const r = (num >> 16) & 255;
      const g = (num >> 8) & 255;
      const b = num & 255;
      return `rgba(${r},${g},${b},${clamp01(a).toFixed(3)})`;
    };

    const syncDomParticleCount = (count: number) => {
      const val = String(count);
      containerRef.current?.setAttribute('data-particle-count', val);
      canvasRef.current?.setAttribute('data-particle-count', val);
    };

    const drawCanvas = () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.restore();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const pool = poolRef.current;

      // Pass 1: Soft atmospheric smoke / dust / mineral flecks (source-over)
      ctx.globalCompositeOperation = 'source-over';
      for (let i = 0; i < pool.length; i++) {
        const p = pool[i];
        if (!p.alive) continue;
        if (p.shape === 'spark' || p.shape === 'ember' || p.shape === 'diamond') continue;

        const lifeT = clamp01(p.life / p.maxLife);
        const fade = Math.pow(1 - lifeT, 1.35);

        if (p.shape === 'smoke') {
          const radius = Math.max(2, p.size * (0.95 + lifeT * 1.85));
          const grad = ctx.createRadialGradient(p.x, p.y, radius * 0.08, p.x, p.y, radius);
          grad.addColorStop(0, hexToRgba(p.color, fade * 0.34));
          grad.addColorStop(0.55, hexToRgba(p.color, fade * 0.16));
          grad.addColorStop(1, hexToRgba(p.color, 0));
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
          ctx.fill();
        } else if (p.shape === 'ash') {
          const r = Math.max(1.2, p.size * (0.85 + lifeT * 0.55));
          const grad = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r * 1.6);
          grad.addColorStop(0, hexToRgba(p.color, fade * 0.62));
          grad.addColorStop(0.55, hexToRgba(p.color, fade * 0.25));
          grad.addColorStop(1, hexToRgba(p.color, 0));
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(p.x, p.y, r * 1.6, 0, Math.PI * 2);
          ctx.fill();
        } else {
          // Soft tapered mineral/metal dust sliver (replaces chunky flat polygon/shard)
          const speed = Math.hypot(p.vx, p.vy);
          const tail = Math.min(18, Math.max(p.size * 1.2, speed * 0.055));
          const ang = speed > 6 ? Math.atan2(p.vy, p.vx) : p.rot;
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(ang);
          const grad = ctx.createLinearGradient(-tail, 0, p.size * 0.9, 0);
          grad.addColorStop(0, hexToRgba(p.color, 0));
          grad.addColorStop(0.65, hexToRgba(p.color, fade * 0.48));
          grad.addColorStop(1, hexToRgba('#F6ECDA', fade * 0.72));
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.ellipse(0, 0, (tail + p.size) * 0.5, Math.max(0.9, p.size * 0.28), 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }

      // Pass 2: Additive luminous sparks, embers & energy motes (globalCompositeOperation = 'lighter')
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < pool.length; i++) {
        const p = pool[i];
        if (!p.alive) continue;
        if (p.shape !== 'spark' && p.shape !== 'ember' && p.shape !== 'diamond') continue;

        const lifeT = clamp01(p.life / p.maxLife);
        const fade = Math.pow(1 - lifeT, 1.18);
        const speed = Math.hypot(p.vx, p.vy);
        const velAngle = speed > 4 ? Math.atan2(p.vy, p.vx) : p.rot;

        if (p.shape === 'spark') {
          const tailLen = Math.min(34, Math.max(p.size * 2.2, speed * 0.115));
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(velAngle);

          const tailGrad = ctx.createLinearGradient(-tailLen, 0, p.size * 0.7, 0);
          tailGrad.addColorStop(0, hexToRgba(p.color, 0));
          tailGrad.addColorStop(0.55, hexToRgba(p.color, fade * 0.65));
          tailGrad.addColorStop(1, hexToRgba('#FFF4DF', fade * 0.95));

          ctx.strokeStyle = tailGrad;
          ctx.lineWidth = Math.max(1.1, p.size * 0.42 * (1 - lifeT * 0.35));
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(-tailLen, 0);
          ctx.lineTo(p.size * 0.5, 0);
          ctx.stroke();

          // Soft additive halo at spark tip
          const tipR = Math.max(2, p.size * 1.35);
          const tipGrad = ctx.createRadialGradient(0, 0, 0, 0, 0, tipR);
          tipGrad.addColorStop(0, hexToRgba('#FFF6E5', fade * 0.85));
          tipGrad.addColorStop(0.45, hexToRgba(p.color, fade * 0.35));
          tipGrad.addColorStop(1, hexToRgba(p.color, 0));
          ctx.fillStyle = tipGrad;
          ctx.beginPath();
          ctx.arc(0, 0, tipR, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        } else if (p.shape === 'ember') {
          const tailLen = Math.min(20, Math.max(p.size * 1.4, speed * 0.075));
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(velAngle);

          if (speed > 12) {
            const trail = ctx.createLinearGradient(-tailLen, 0, 0, 0);
            trail.addColorStop(0, hexToRgba(p.color, 0));
            trail.addColorStop(1, hexToRgba(p.color, fade * 0.55));
            ctx.strokeStyle = trail;
            ctx.lineWidth = Math.max(1, p.size * 0.52 * (1 - lifeT * 0.4));
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(-tailLen, 0);
            ctx.lineTo(0, 0);
            ctx.stroke();
          }

          const haloR = Math.max(2.2, p.size * (1.8 - lifeT * 0.45));
          const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, haloR);
          grad.addColorStop(0, hexToRgba('#FFF1D6', fade * 0.9));
          grad.addColorStop(0.38, hexToRgba(p.color, fade * 0.58));
          grad.addColorStop(1, hexToRgba(p.color, 0));
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(0, 0, haloR, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        } else {
          // diamond -> luminous soft astral gleam with velocity streak
          const tailLen = Math.min(22, Math.max(p.size * 1.5, speed * 0.08));
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(velAngle);
          const streak = ctx.createLinearGradient(-tailLen, 0, p.size * 1.2, 0);
          streak.addColorStop(0, hexToRgba(p.color, 0));
          streak.addColorStop(0.6, hexToRgba(p.color, fade * 0.52));
          streak.addColorStop(1, hexToRgba('#FFFFFF', fade * 0.78));
          ctx.strokeStyle = streak;
          ctx.lineWidth = Math.max(1, p.size * 0.36);
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(-tailLen, 0);
          ctx.lineTo(p.size * 0.9, 0);
          ctx.stroke();

          const r = Math.max(2, p.size * 1.55);
          const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
          g.addColorStop(0, hexToRgba('#FFFFFF', fade * 0.8));
          g.addColorStop(0.45, hexToRgba(p.color, fade * 0.42));
          g.addColorStop(1, hexToRgba(p.color, 0));
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(0, 0, r, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }
      ctx.globalCompositeOperation = 'source-over';
    };

    const stopLoopIfIdle = (aliveParticles: number) => {
      if (aliveParticles === 0 && effectsRef.current.length === 0) {
        if (rafRef.current !== null) {
          cancelAnimationFrame(rafRef.current);
          rafRef.current = null;
        }
        drawCanvas();
        syncDomParticleCount(0);
        if (canvasActiveRef.current) {
          canvasActiveRef.current = false;
          setCanvasActive(false);
        }
        if (hadSvgEffectsRef.current) {
          hadSvgEffectsRef.current = false;
          setRenderEffects([]);
        }
        lastMetricsAtRef.current = performance.now();
        onMetricsRef.current?.({
          canvasActive: false,
          activeParticles: 0,
          activeEffects: 0,
          lastDurationMs: lastDurationRef.current,
        });
        return true;
      }
      return false;
    };

    const tick = (now: number) => {
      if (lastFrameRef.current === 0) lastFrameRef.current = now;
      const rawDt = Math.min(0.05, Math.max(0, (now - lastFrameRef.current) / 1000));
      lastFrameRef.current = now;

      const dt = pausedRef.current ? 0 : rawDt * speedRef.current;

      // Update pooled particles imperatively (zero React setState when only Canvas 2D is active)
      const pool = poolRef.current;
      let aliveParticles = 0;
      for (let i = 0; i < pool.length; i++) {
        const p = pool[i];
        if (!p.alive) continue;
        if (dt > 0) {
          p.life += dt;
          if (p.life >= p.maxLife) {
            p.alive = false;
            continue;
          }
          const dragPow = Math.pow(p.drag, dt * 60);
          p.vx *= dragPow;
          p.vy = p.vy * dragPow + p.gravity * dt;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.rot += p.vrot * dt;
        }
        aliveParticles++;
      }

      // Update SVG active effects
      if (dt > 0 && effectsRef.current.length > 0) {
        const dtMs = dt * 1000;
        const next: ActiveSvgEffect[] = [];
        for (const fx of effectsRef.current) {
          fx.elapsed += dtMs;
          if (fx.elapsed < fx.duration) {
            next.push(fx);
          }
        }
        effectsRef.current = next;
      }

      drawCanvas();

      if (stopLoopIfIdle(aliveParticles)) {
        return;
      }

      // Only trigger React renders while SVG effects are actually active (plus one clear on drop to 0)
      const svgCount = effectsRef.current.length;
      if (svgCount > 0) {
        hadSvgEffectsRef.current = true;
        setRenderEffects(effectsRef.current.map((e) => ({ ...e })));
      } else if (hadSvgEffectsRef.current) {
        hadSvgEffectsRef.current = false;
        setRenderEffects([]);
      }

      // Throttle metrics callback & DOM attribute sync (~150 ms)
      if (now - lastMetricsAtRef.current >= METRICS_THROTTLE_MS) {
        lastMetricsAtRef.current = now;
        syncDomParticleCount(aliveParticles);
        onMetricsRef.current?.({
          canvasActive: true,
          activeParticles: aliveParticles,
          activeEffects: svgCount,
          lastDurationMs: lastDurationRef.current,
        });
      }

      rafRef.current = requestAnimationFrame(tick);
    };

    const ensureLoop = () => {
      const now = performance.now();
      if (rafRef.current === null) {
        lastFrameRef.current = now;
        if (!canvasActiveRef.current) {
          canvasActiveRef.current = true;
          setCanvasActive(true);
        }
        let aliveParticles = 0;
        for (const p of poolRef.current) if (p.alive) aliveParticles++;
        syncDomParticleCount(aliveParticles);
        lastMetricsAtRef.current = now;
        onMetricsRef.current?.({
          canvasActive: true,
          activeParticles: aliveParticles,
          activeEffects: effectsRef.current.length,
          lastDurationMs: lastDurationRef.current,
        });
        rafRef.current = requestAnimationFrame(tick);
      }
    };

    useEffect(() => {
      return () => {
        if (rafRef.current !== null) {
          cancelAnimationFrame(rafRef.current);
          rafRef.current = null;
        }
      };
    }, []);

    useImperativeHandle(ref, () => ({
      clear: () => {
        for (const p of poolRef.current) p.alive = false;
        effectsRef.current = [];
        stopLoopIfIdle(0);
      },
      trigger: ({ id, event, source, target, secondary }: VfxTriggerPayload) => {
        const rParams = RARITY_VFX_PARAMS[event.rarity];
        const pal = getArchetypeVfxPalette(event.archetype);
        const speedFactor = reducedRef.current ? 0.45 : 1;

        const pushEffect = (fx: ActiveSvgEffect) => {
          fx.duration = Math.max(180, Math.round(fx.duration * speedFactor));
          lastDurationRef.current = fx.duration;
          effectsRef.current.push(fx);
          // Safety cap on simultaneous SVG nodes
          if (effectsRef.current.length > 18) {
            effectsRef.current.shift();
          }
        };

        switch (event.eventType) {
          case 'hero-summoned': {
            const heroKind =
              event.heroAnimation === 'arauto-da-cinza'
                ? 'hero-arauto'
                : event.heroAnimation === 'tita-de-obsidiana'
                ? 'hero-tita'
                : event.heroAnimation === 'quimera-das-muitas-formas'
                ? 'hero-quimera'
                : event.heroAnimation === 'mestre-dos-lacos'
                ? 'hero-mestre'
                : event.heroAnimation === 'coracao-da-floresta'
                ? 'hero-coracao'
                : 'hero-colosso';
            pushEffect({
              id,
              kind: heroKind,
              rarity: 'legendary',
              archetype: event.archetype,
              responseVisual: 'block',
              source,
              target,
              elapsed: 0,
              duration: HERO_VFX_DURATION_MS,
              label: event.result,
            });
            // Board-spanning summon presence wave complements (never replaces) the 6 exclusive Hero sequences
            pushEffect({
              id: `${id}-wave`,
              kind: 'summon-wave',
              rarity: 'legendary',
              archetype: event.archetype,
              responseVisual: 'block',
              source,
              target,
              elapsed: 0,
              duration: 880,
              waveRadius: 820,
            });
            if (heroKind === 'hero-colosso') {
              spawnParticles(target.x, target.y, 28, '#F2B45B', '#A85E32', 'spark', {
                speedMin: 80,
                speedMax: 260,
                gravity: 140,
                lifeMin: 0.7,
                lifeMax: 1.45,
                sizeMin: 3,
                sizeMax: 6,
                spreadX: 28,
                spreadY: 16,
              });
            } else if (heroKind === 'hero-arauto') {
              spawnParticles(target.x, target.y + 20, 28, '#E58A43', '#C98A7A', 'ember', {
                speedMin: 40,
                speedMax: 160,
                gravity: -95,
                lifeMin: 0.9,
                lifeMax: 1.75,
                sizeMin: 2.5,
                sizeMax: 5.5,
                angleMin: -Math.PI * 0.85,
                angleMax: -Math.PI * 0.15,
                spreadX: 38,
                spreadY: 12,
              });
            } else if (heroKind === 'hero-quimera') {
              spawnParticles(target.x, target.y, 28, '#D2C4D9', '#51405F', 'diamond', {
                speedMin: 55,
                speedMax: 205,
                gravity: -35,
                lifeMin: 0.85,
                lifeMax: 1.65,
                sizeMin: 3,
                sizeMax: 6.5,
                spreadX: 40,
                spreadY: 28,
              });
            } else if (heroKind === 'hero-mestre') {
              spawnParticles(target.x, target.y, 28, '#C99B59', '#365B59', 'spark', {
                speedMin: 60,
                speedMax: 195,
                gravity: 40,
                lifeMin: 0.75,
                lifeMax: 1.5,
                sizeMin: 2.8,
                sizeMax: 5.8,
                spreadX: 36,
                spreadY: 20,
              });
            } else if (heroKind === 'hero-coracao') {
              spawnParticles(target.x, target.y, 28, '#C78BA7', '#D9C98F', 'ember', {
                speedMin: 35,
                speedMax: 150,
                gravity: -55,
                lifeMin: 0.95,
                lifeMax: 1.8,
                sizeMin: 2.8,
                sizeMax: 6,
                spreadX: 42,
                spreadY: 24,
              });
            } else {
              spawnParticles(target.x, target.y, 28, '#81A7A0', '#4A555E', 'polygon', {
                speedMin: 55,
                speedMax: 185,
                gravity: 65,
                lifeMin: 0.85,
                lifeMax: 1.65,
                sizeMin: 3.5,
                sizeMax: 7,
                spreadX: 34,
                spreadY: 22,
              });
            }
            break;
          }

          case 'monster-transformed': {
            pushEffect({
              id,
              kind: 'transform',
              rarity: event.rarity,
              archetype: event.archetype,
              responseVisual: 'return',
              source,
              target,
              elapsed: 0,
              duration: Math.max(950, rParams.durationMs),
            });
            spawnParticles(
              target.x,
              target.y,
              Math.min(24, rParams.particleCount + 4),
              pal.primary,
              event.archetype === 'seiva' ? '#D9C98F' : pal.secondary,
              'diamond',
              {
                speedMin: 45,
                speedMax: 165,
                gravity: -45,
                lifeMin: 0.45,
                lifeMax: 0.95,
                spreadX: 28,
                spreadY: 32,
              }
            );
            break;
          }

          case 'card-returned': {
            pushEffect({
              id,
              kind: 'move',
              rarity: event.rarity,
              archetype: event.archetype,
              responseVisual: 'return',
              source,
              target,
              elapsed: 0,
              duration: FEEDBACK_DURATIONS_MS.swap,
            });
            spawnParticles(source.x, source.y, 9, pal.primary, pal.secondary, 'diamond', {
              speedMin: 30,
              speedMax: 95,
              gravity: -30,
              lifeMin: 0.28,
              lifeMax: 0.48,
            });
            break;
          }

          case 'monster-summoned': {
            pushEffect({
              id,
              kind: 'monster',
              rarity: event.rarity,
              archetype: event.archetype,
              responseVisual: 'block',
              source,
              target,
              elapsed: 0,
              duration: rParams.durationMs,
            });
            if (event.rarity === 'rare' || event.rarity === 'epic' || event.rarity === 'legendary') {
              const waveSpec =
                event.rarity === 'legendary'
                  ? { duration: 880, radius: 820 }
                  : event.rarity === 'epic'
                  ? { duration: 700, radius: 620 }
                  : { duration: 560, radius: 430 };
              pushEffect({
                id: `${id}-wave`,
                kind: 'summon-wave',
                rarity: event.rarity,
                archetype: event.archetype,
                responseVisual: 'block',
                source,
                target,
                elapsed: 0,
                duration: waveSpec.duration,
                waveRadius: waveSpec.radius,
              });
            }
            spawnParticles(
              target.x,
              target.y,
              rParams.particleCount,
              pal.primary,
              rParams.ringColor,
              pal.particleShape,
              {
                speedMin: 45,
                speedMax: 145,
                gravity: event.archetype === 'vigilia' ? -60 : 50,
                lifeMin: 0.4,
                lifeMax: (rParams.durationMs / 1000) * 0.85,
                spreadX: 26,
                spreadY: 20,
              }
            );
            break;
          }

          case 'spell-activated': {
            pushEffect({
              id,
              kind: 'spell',
              rarity: event.rarity,
              archetype: event.archetype,
              responseVisual: 'block',
              source,
              target,
              secondary,
              elapsed: 0,
              duration: rParams.durationMs,
            });
            const originCount = Math.max(3, Math.floor(rParams.particleCount * 0.35));
            const targetCount = rParams.particleCount - originCount;
            spawnParticles(source.x, source.y, originCount, rParams.ringColor, pal.primary, pal.particleShape, {
              speedMin: 30,
              speedMax: 90,
              gravity: -15,
              lifeMin: 0.3,
              lifeMax: 0.65,
            });
            spawnParticles(target.x, target.y, targetCount, pal.primary, rParams.secondaryColor, pal.particleShape, {
              speedMin: 50,
              speedMax: 160,
              gravity: 25,
              lifeMin: 0.4,
              lifeMax: (rParams.durationMs / 1000) * 0.85,
            });
            break;
          }

          case 'response-activated': {
            pushEffect({
              id,
              kind: 'response',
              rarity: event.rarity,
              archetype: event.archetype,
              responseVisual: event.responseVisual ?? 'block',
              source,
              target,
              elapsed: 0,
              duration: rParams.durationMs,
            });
            const midX = (source.x + target.x) * 0.5 + (target.y > source.y ? -42 : 42);
            const midY = (source.y + target.y) * 0.5;
            spawnParticles(
              midX,
              midY,
              Math.floor(rParams.particleCount * 0.4),
              rParams.ringColor,
              pal.primary,
              'spark',
              { speedMin: 35, speedMax: 110, gravity: 0, lifeMin: 0.3, lifeMax: 0.65 }
            );
            spawnParticles(
              target.x,
              target.y,
              Math.ceil(rParams.particleCount * 0.6),
              pal.primary,
              rParams.secondaryColor,
              pal.particleShape,
              { speedMin: 60, speedMax: 175, gravity: 15, lifeMin: 0.35, lifeMax: 0.85 }
            );
            break;
          }

          case 'attack-declared': {
            pushEffect({
              id,
              kind: 'attack',
              rarity: event.rarity,
              archetype: event.archetype,
              responseVisual: 'block',
              source,
              target,
              elapsed: 0,
              duration: FEEDBACK_DURATIONS_MS.attack,
            });
            const angle = Math.atan2(target.y - source.y, target.x - source.x);
            const midX = (source.x + target.x) * 0.5;
            const midY = (source.y + target.y) * 0.5;
            if (event.archetype === 'ferruneos') {
              spawnParticles(midX, midY, 8, '#F2B45B', '#A85E32', 'spark', {
                speedMin: 70,
                speedMax: 165,
                gravity: 60,
                lifeMin: 0.18,
                lifeMax: 0.36,
                sizeMin: 2.2,
                sizeMax: 4,
                angleMin: angle - 0.55,
                angleMax: angle + 0.55,
              });
            } else if (event.archetype === 'vigilia') {
              spawnParticles(midX, midY, 8, '#E58A43', '#494047', 'ember', {
                speedMin: 45,
                speedMax: 125,
                gravity: -40,
                lifeMin: 0.24,
                lifeMax: 0.45,
                sizeMin: 2.4,
                sizeMax: 4.5,
                angleMin: angle - 0.7,
                angleMax: angle + 0.7,
              });
            } else if (event.archetype === 'orun') {
              spawnParticles(midX, midY, 7, '#81A7A0', '#38434A', 'polygon', {
                speedMin: 55,
                speedMax: 135,
                gravity: 85,
                lifeMin: 0.22,
                lifeMax: 0.42,
                sizeMin: 2.8,
                sizeMax: 5.2,
                angleMin: angle - 0.6,
                angleMax: angle + 0.6,
              });
            } else {
              spawnParticles(midX, midY, 6, '#D6C9A7', '#8F969A', 'shard', {
                speedMin: 60,
                speedMax: 145,
                gravity: 40,
                lifeMin: 0.18,
                lifeMax: 0.36,
                sizeMin: 2.4,
                sizeMax: 4.2,
                angleMin: angle - 0.5,
                angleMax: angle + 0.5,
              });
            }
            break;
          }

          case 'impact': {
            // Pure transparent refraction shockwave at contact point — zero generic spark/smoke burst (Frente 2 §A1)
            pushEffect({
              id,
              kind: 'impact',
              rarity: event.rarity,
              archetype: event.archetype,
              responseVisual: 'block',
              source,
              target,
              elapsed: 0,
              duration: FEEDBACK_DURATIONS_MS.impact,
            });
            break;
          }

          case 'monster-destroyed':
          case 'permanent-destroyed': {
            pushEffect({
              id,
              kind: 'destroy',
              rarity: event.rarity,
              archetype: event.archetype,
              responseVisual: 'cancel',
              source,
              target,
              elapsed: 0,
              duration: FEEDBACK_DURATIONS_MS.destroy,
            });
            // Restrained atmospheric dissolution wisps so the B&W dramatic pause reads clearly without fireball clutter
            spawnParticles(target.x, target.y, 3, pal.smoke, pal.dark, 'smoke', {
              speedMin: 12,
              speedMax: 44,
              gravity: event.archetype === 'vigilia' || event.archetype === 'seiva' ? -28 : 8,
              lifeMin: 0.42,
              lifeMax: 0.72,
              sizeMin: 9,
              sizeMax: 15,
              spreadX: 20,
              spreadY: 24,
            });
            spawnParticles(
              target.x,
              target.y,
              6,
              '#D8D4CC',
              pal.primary,
              event.archetype === 'vigilia' || event.archetype === 'seiva'
                ? 'ember'
                : 'diamond',
              {
                speedMin: 32,
                speedMax: 108,
                gravity: event.archetype === 'vigilia' ? -45 : 32,
                lifeMin: 0.36,
                lifeMax: 0.68,
                sizeMin: 1.8,
                sizeMax: 3.6,
                spreadX: 18,
                spreadY: 22,
              }
            );
            break;
          }

          case 'combat-tie': {
            pushEffect({
              id,
              kind: 'tie',
              rarity: event.rarity,
              archetype: event.archetype,
              responseVisual: 'cancel',
              source,
              target,
              elapsed: 0,
              duration: FEEDBACK_DURATIONS_MS.tie,
            });
            const isSinglePoint = Math.hypot(target.x - source.x, target.y - source.y) < 4;
            if (isSinglePoint) {
              // Engine emits one combat-tie event per destroyed combatant with target set (source omitted)
              spawnParticles(target.x, target.y, 3, '#4A3C3F', '#2B2426', 'smoke', {
                speedMin: 12,
                speedMax: 42,
                gravity: -12,
                lifeMin: 0.4,
                lifeMax: 0.68,
                sizeMin: 8,
                sizeMax: 14,
                spreadX: 18,
                spreadY: 22,
              });
              spawnParticles(target.x, target.y, 5, '#E2DDD4', '#C98A7A', 'diamond', {
                speedMin: 28,
                speedMax: 96,
                gravity: 22,
                lifeMin: 0.34,
                lifeMax: 0.62,
                sizeMin: 1.8,
                sizeMax: 3.4,
                spreadX: 16,
                spreadY: 20,
              });
            } else {
              const midX = (source.x + target.x) * 0.5;
              const midY = (source.y + target.y) * 0.5;
              spawnParticles(source.x, source.y, 3, '#4A3C3F', '#2B2426', 'smoke', {
                speedMin: 12,
                speedMax: 42,
                gravity: -12,
                lifeMin: 0.38,
                lifeMax: 0.65,
                sizeMin: 8,
                sizeMax: 14,
              });
              spawnParticles(target.x, target.y, 3, '#4A3C3F', '#2B2426', 'smoke', {
                speedMin: 12,
                speedMax: 42,
                gravity: -12,
                lifeMin: 0.38,
                lifeMax: 0.65,
                sizeMin: 8,
                sizeMax: 14,
              });
              spawnParticles(midX, midY, 6, '#F2E4C8', '#C98A7A', 'diamond', {
                speedMin: 40,
                speedMax: 125,
                gravity: 28,
                lifeMin: 0.3,
                lifeMax: 0.56,
                sizeMin: 1.8,
                sizeMax: 3.4,
              });
            }
            break;
          }

          case 'monster-sacrificed': {
            pushEffect({
              id,
              kind: 'sacrifice',
              rarity: event.rarity,
              archetype: event.archetype,
              responseVisual: 'return',
              source,
              target,
              elapsed: 0,
              duration: FEEDBACK_DURATIONS_MS.sacrifice,
            });
            spawnParticles(target.x, target.y, 12, '#D6C9A7', '#F2B45B', 'ash', {
              speedMin: 35,
              speedMax: 110,
              gravity: -120,
              lifeMin: 0.35,
              lifeMax: 0.65,
              angleMin: -Math.PI * 0.85,
              angleMax: -Math.PI * 0.15,
              spreadX: 24,
              spreadY: 16,
            });
            break;
          }

          case 'monster-moved': {
            pushEffect({
              id,
              kind: 'move',
              rarity: event.rarity,
              archetype: event.archetype,
              responseVisual: 'deflect',
              source,
              target,
              elapsed: 0,
              duration: FEEDBACK_DURATIONS_MS.move,
            });
            spawnParticles(target.x, target.y, 8, pal.primary, '#AEB6B7', 'ash', {
              speedMin: 25,
              speedMax: 85,
              gravity: 0,
              lifeMin: 0.22,
              lifeMax: 0.4,
            });
            break;
          }

          case 'monsters-swapped': {
            pushEffect({
              id,
              kind: 'swap',
              rarity: event.rarity,
              archetype: event.archetype,
              responseVisual: 'return',
              source,
              target,
              elapsed: 0,
              duration: FEEDBACK_DURATIONS_MS.swap,
            });
            spawnParticles((source.x + target.x) * 0.5, (source.y + target.y) * 0.5, 10, '#81A7A0', '#F2B45B', 'diamond', {
              speedMin: 35,
              speedMax: 105,
              gravity: 0,
              lifeMin: 0.25,
              lifeMax: 0.45,
            });
            break;
          }

          case 'equipment-attached': {
            pushEffect({
              id,
              kind: 'equip',
              rarity: event.rarity,
              archetype: event.archetype,
              responseVisual: 'block',
              source,
              target,
              elapsed: 0,
              duration: FEEDBACK_DURATIONS_MS.equip,
            });
            spawnParticles(target.x, target.y, 10, '#F2B45B', '#A85E32', 'spark', {
              speedMin: 40,
              speedMax: 120,
              gravity: 30,
              lifeMin: 0.25,
              lifeMax: 0.48,
            });
            break;
          }

          case 'atk-changed':
          case 'pv-changed': {
            const val = event.value ?? 0;
            if (val === 0) break;
            const isPv = event.eventType === 'pv-changed';
            pushEffect({
              id,
              kind: 'delta',
              rarity: event.rarity,
              archetype: event.archetype,
              responseVisual: 'block',
              source,
              target,
              elapsed: 0,
              duration: FEEDBACK_DURATIONS_MS.delta,
              deltaValue: val,
              deltaTone: isPv
                ? val > 0
                  ? 'pv_up'
                  : 'pv_down'
                : val > 0
                ? 'atk_up'
                : 'atk_down',
              label: `${val > 0 ? '+' : ''}${val} ${isPv ? 'PV' : 'ATK'}`,
            });
            break;
          }

          case 'card-drawn':
          case 'card-discarded':
          case 'counter-added': {
            pushEffect({
              id,
              kind: 'streak',
              rarity: event.rarity,
              archetype: event.archetype,
              responseVisual: 'block',
              source,
              target,
              elapsed: 0,
              duration: FEEDBACK_DURATIONS_MS.cardStreak,
            });
            break;
          }
        }

        ensureLoop();
      },
    }));

    return (
      <div
        ref={containerRef}
        data-testid="vfx-overlay"
        data-canvas-active={canvasActive ? 'true' : 'false'}
        data-particle-count="0"
        className={`pointer-events-none absolute inset-0 overflow-hidden z-40 ${className}`}
        aria-hidden="true"
      >
        {/* Canvas 2D pooled additive particle & atmospheric smoke plane */}
        <canvas
          ref={canvasRef}
          data-canvas-active={canvasActive ? 'true' : 'false'}
          data-particle-count="0"
          className="absolute inset-0 w-full h-full"
        />

        {/* Inline SVG geometric seals, trajectories, curved return arrows, and abstract Hero sequences */}
        {renderEffects.length > 0 && (
          <svg
            width={bounds.w}
            height={bounds.h}
            viewBox={`0 0 ${bounds.w} ${bounds.h}`}
            className="absolute inset-0 w-full h-full"
          >
            {renderEffects.map((fx) => renderSvgEffect(fx))}
          </svg>
        )}
      </div>
    );
  }
);

VfxOverlay.displayName = 'VfxOverlay';

function sanitizeSvgId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, '');
}

/**
 * Translucent atmospheric shockwave built with a soft <radialGradient> (transparent center
 * so card ATK and text stay crisp) plus a thin luminous rim with easeOutCubic decay.
 */
function renderShockwave(
  id: string,
  radius: number,
  progress: number,
  primary: string,
  core: string,
  opts?: { rimWidth?: number; bodyOpacity?: number; innerRipple?: boolean; fadeOverride?: number }
): React.ReactNode {
  const t = clamp01(progress);
  const fade = opts?.fadeOverride !== undefined ? clamp01(opts.fadeOverride) : clamp01(1 - Math.pow(t, 1.45));
  const rimW = (opts?.rimWidth ?? 2.6) * (0.28 + fade * 0.72);
  const bodyOp = (opts?.bodyOpacity ?? 0.42) * fade;
  const r = Math.max(2, radius);
  const innerR = Math.max(1, r * 0.74);

  return (
    <g>
      <defs>
        <radialGradient id={id} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor={core} stopOpacity="0" />
          <stop offset="52%" stopColor={primary} stopOpacity={(bodyOp * 0.16).toFixed(3)} />
          <stop offset="80%" stopColor={primary} stopOpacity={(bodyOp * 0.78).toFixed(3)} />
          <stop offset="93%" stopColor={core} stopOpacity={(bodyOp * 0.96).toFixed(3)} />
          <stop offset="100%" stopColor={primary} stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle r={r} fill={`url(#${id})`} />
      <circle
        r={r * 0.93}
        fill="none"
        stroke={core}
        strokeWidth={rimW}
        opacity={fade * 0.88}
      />
      {opts?.innerRipple !== false && (
        <circle
          r={innerR}
          fill="none"
          stroke={primary}
          strokeWidth={Math.max(0.8, rimW * 0.58)}
          opacity={fade * 0.56}
        />
      )}
    </g>
  );
}

/**
 * Optical refraction-wave approximation for combat impact (Frente 2 §A1).
 * Uses transparent center gradients, ring-only SVG displacement (feTurbulence + feDisplacementMap),
 * double crest/trough contours, subtle chromatic dispersion rims, and caustic specular crescents.
 * Note: this is a native SVG optical illusion on the wave itself, not pixel-level DOM displacement.
 */
function renderRefractionWave(
  id: string,
  radius: number,
  progress: number,
  tint: string,
  angleDeg: number
): React.ReactNode {
  const t = clamp01(progress);
  const fade = clamp01(1 - Math.pow(t, 1.38));
  const r = Math.max(6, radius);
  const crestR = r * 0.92;
  const troughR = Math.max(4, r * 0.72);
  const dispScale = (1 - t) * 4.2 + 0.8;
  const gradId = `rf-grad-${id}`;
  const filtId = `rf-disp-${id}`;

  const arcSpan = (rad: number, startRad: number, endRad: number) => {
    const x1 = Math.cos(startRad) * rad;
    const y1 = Math.sin(startRad) * rad;
    const x2 = Math.cos(endRad) * rad;
    const y2 = Math.sin(endRad) * rad;
    return `M ${x1.toFixed(1)} ${y1.toFixed(1)} A ${rad.toFixed(1)} ${rad.toFixed(1)} 0 0 1 ${x2.toFixed(1)} ${y2.toFixed(1)}`;
  };

  return (
    <g data-vfx-kind="refraction-wave">
      <defs>
        <radialGradient id={gradId} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0" />
          <stop offset="56%" stopColor="#FFFFFF" stopOpacity="0" />
          <stop offset="70%" stopColor="#090D12" stopOpacity={(fade * 0.2).toFixed(3)} />
          <stop offset="82%" stopColor="#B8E0EA" stopOpacity={(fade * 0.16).toFixed(3)} />
          <stop offset="91%" stopColor="#F8F1E2" stopOpacity={(fade * 0.42).toFixed(3)} />
          <stop offset="96%" stopColor={tint} stopOpacity={(fade * 0.18).toFixed(3)} />
          <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
        </radialGradient>
        <filter id={filtId} x="-22%" y="-22%" width="144%" height="144%">
          <feTurbulence
            type="fractalNoise"
            baseFrequency="0.065"
            numOctaves={1}
            seed={7}
            result="rippleNoise"
          />
          <feDisplacementMap
            in="SourceGraphic"
            in2="rippleNoise"
            scale={dispScale}
            xChannelSelector="R"
            yChannelSelector="G"
          />
        </filter>
      </defs>

      {/* Transparent lens pressure band (interior 0..56% stays completely clear for ATK/text) */}
      <circle r={r} fill={`url(#${gradId})`} />

      {/* Organic displaced double refraction rims + subtle chromatic dispersion edges */}
      <g filter={`url(#${filtId})`}>
        {/* Cool cyan-teal leading dispersion rim */}
        <circle
          r={crestR + 2.1 * fade}
          fill="none"
          stroke="#A6DDE8"
          strokeWidth={Math.max(0.7, 1.5 * fade)}
          opacity={fade * 0.56}
        />
        {/* Main luminous refraction crest */}
        <circle
          r={crestR}
          fill="none"
          stroke="#F9F4EA"
          strokeWidth={Math.max(0.9, 2.5 * fade)}
          opacity={fade * 0.86}
        />
        {/* Warm pearl-amber trailing dispersion rim */}
        <circle
          r={Math.max(3, crestR - 2.2 * fade)}
          fill="none"
          stroke="#F7E2BC"
          strokeWidth={Math.max(0.65, 1.35 * fade)}
          opacity={fade * 0.5}
        />
        {/* Inner shadow trough contour (simulates dipped air/water wall) */}
        <circle
          r={troughR}
          fill="none"
          stroke="#10151C"
          strokeWidth={Math.max(0.7, 2.2 * fade)}
          opacity={fade * 0.34}
        />
        <circle
          r={Math.max(3, troughR + 1.4)}
          fill="none"
          stroke={tint}
          strokeWidth={Math.max(0.6, 1.15 * fade)}
          opacity={fade * 0.42}
        />
      </g>

      {/* Specular caustic crescent arcs along the wave crest */}
      <g transform={`rotate(${angleDeg.toFixed(1)})`}>
        <path
          d={arcSpan(crestR, -0.78, 0.78)}
          fill="none"
          stroke="#FFFFFF"
          strokeWidth={Math.max(0.9, 2.8 * fade)}
          strokeLinecap="round"
          opacity={fade * 0.82}
        />
        <path
          d={arcSpan(crestR, Math.PI - 0.58, Math.PI + 0.58)}
          fill="none"
          stroke="#DCEEF2"
          strokeWidth={Math.max(0.7, 1.7 * fade)}
          strokeLinecap="round"
          opacity={fade * 0.48}
        />
      </g>
    </g>
  );
}

function renderSvgEffect(fx: ActiveSvgEffect): React.ReactNode {
  const p = clamp01(fx.elapsed / fx.duration);
  const fadeOut = p > 0.68 ? clamp01(1 - (p - 0.68) / 0.32) : 1;
  const fadeIn = p < 0.14 ? clamp01(p / 0.14) : 1;
  const alpha = fadeIn * fadeOut;
  const pal = getArchetypeVfxPalette(fx.archetype);
  const rParams = RARITY_VFX_PARAMS[fx.rarity];
  const { x: tx, y: ty } = fx.target;
  const { x: sx, y: sy } = fx.source;
  const uid = sanitizeSvgId(fx.id);

  switch (fx.kind) {
    // 1. MONSTER SUMMONING SEAL (distinct by archetype + integrated 5-tier rarity layers)
    case 'monster': {
      const scale = 0.52 + easeOutBack(Math.min(1, p * 1.9)) * 0.56;
      const wave2 = p > 0.14 ? easeOutCubic((p - 0.14) / 0.86) : 0;
      const rot = p * (fx.archetype === 'ferruneos' ? 28 : fx.archetype === 'vigilia' ? -36 : 16);
      const rBase = 52;
      const glowId = `mon-glow-${uid}`;
      return (
        <g key={fx.id} transform={`translate(${tx}, ${ty})`} opacity={alpha}>
          <defs>
            <radialGradient id={glowId} cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor={pal.primary} stopOpacity="0.02" />
              <stop offset="68%" stopColor={pal.primary} stopOpacity="0.2" />
              <stop offset="100%" stopColor={pal.secondary} stopOpacity="0" />
            </radialGradient>
          </defs>
          {/* Soft translucent contrast halo (leaves card text/ATK clear) */}
          <circle r={rBase * scale * 1.25} fill={`url(#${glowId})`} opacity={fadeOut} />
          {wave2 > 0 &&
            (fx.rarity === 'rare' || fx.rarity === 'epic' || fx.rarity === 'legendary') &&
            renderShockwave(
              `mon-sw-${uid}`,
              rBase * (0.68 + wave2 * (fx.rarity === 'legendary' ? 1.25 : 0.95)),
              wave2,
              rParams.ringColor,
              rParams.secondaryColor,
              { rimWidth: fx.rarity === 'legendary' ? 2.4 : 1.7, bodyOpacity: 0.24 }
            )}

          {/* Archetype structural base seal */}
          <g transform={`scale(${scale}) rotate(${rot})`}>
            {fx.archetype === 'ferruneos' && (
              <>
                <circle r={rBase} fill="none" stroke={pal.primary} strokeWidth={rParams.strokeWidth} strokeDasharray="34 10" />
                {[0, 90, 180, 270].map((deg) => (
                  <g key={deg} transform={`rotate(${deg})`}>
                    <rect x={rBase - 6} y={-4} width={12} height={8} fill={pal.secondary} stroke={rParams.ringColor} strokeWidth={1.1} />
                    <circle cx={rBase} cy={0} r={1.8} fill="#FCE0A8" />
                  </g>
                ))}
              </>
            )}
            {fx.archetype === 'vigilia' && (
              <>
                <path
                  d={`M ${-rBase} 0 C ${-rBase * 0.6} ${-rBase * 1.05}, ${rBase * 0.7} ${-rBase * 0.95}, ${rBase} ${-rBase * 0.15}`}
                  fill="none"
                  stroke={pal.primary}
                  strokeWidth={rParams.strokeWidth + 0.6}
                  strokeLinecap="round"
                />
                <path
                  d={`M ${rBase} ${rBase * 0.1} C ${rBase * 0.55} ${rBase * 1.02}, ${-rBase * 0.65} ${rBase * 0.9}, ${-rBase * 0.92} ${rBase * 0.15}`}
                  fill="none"
                  stroke={pal.secondary}
                  strokeWidth={rParams.strokeWidth}
                  strokeDasharray="18 8"
                />
              </>
            )}
            {fx.archetype === 'orun' && (
              <>
                <polygon
                  points="0,-56 48,-24 38,44 -38,44 -48,-24"
                  fill="none"
                  stroke={pal.primary}
                  strokeWidth={rParams.strokeWidth + 0.3}
                />
                <path d="M0,-56 L0,-34 M48,-24 L29,-14 M-48,-24 L-29,-14 M38,44 L22,26 M-38,44 L-22,26" stroke={rParams.ringColor} strokeWidth={1.3} />
              </>
            )}
            {fx.archetype === 'miriades' && (
              <>
                <path
                  d={`M ${-rBase} -6 C ${-rBase * 0.45} ${-rBase}, ${rBase * 0.45} ${-rBase}, ${rBase} -6 C ${rBase * 0.45} ${rBase * 0.88}, ${-rBase * 0.45} ${rBase * 0.88}, ${-rBase} -6 Z`}
                  fill="none"
                  stroke={pal.primary}
                  strokeWidth={rParams.strokeWidth}
                />
                <circle r={rBase * 0.62} fill="none" stroke={pal.secondary} strokeWidth={1.6} strokeDasharray="14 7" />
              </>
            )}
            {fx.archetype === 'companhia' && (
              <>
                <circle cx={-12} cy={0} r={rBase * 0.72} fill="none" stroke={pal.primary} strokeWidth={rParams.strokeWidth} />
                <circle cx={12} cy={0} r={rBase * 0.72} fill="none" stroke="#5EA19B" strokeWidth={rParams.strokeWidth} />
                <circle r={8} fill="none" stroke={pal.primary} strokeWidth={1.4} />
              </>
            )}
            {fx.archetype === 'seiva' && (
              <>
                {[0, 60, 120, 180, 240, 300].map((deg) => (
                  <path
                    key={deg}
                    d={`M 0 ${-rBase * 0.3} Q 14 ${-rBase * 0.75} 0 ${-rBase} Q -14 ${-rBase * 0.75} 0 ${-rBase * 0.3}`}
                    transform={`rotate(${deg})`}
                    fill="none"
                    stroke={deg % 120 === 0 ? pal.primary : '#D9C98F'}
                    strokeWidth={1.4}
                  />
                ))}
                <circle r={rBase * 0.42} fill="none" stroke={pal.secondary} strokeWidth={1.8} />
              </>
            )}
            {fx.archetype === 'independent' && (
              <>
                <polygon points="0,-54 54,0 0,54 -54,0" fill="none" stroke={pal.primary} strokeWidth={rParams.strokeWidth} />
                <circle r={34} fill="none" stroke={rParams.ringColor} strokeWidth={1.1} strokeDasharray="8 6" />
              </>
            )}
          </g>

          {/* Integrated Rarity Layer — Uncommon+: 4 crisp cardinal ticks & frame flash */}
          {fx.rarity !== 'common' && (
            <g transform={`scale(${0.92 + easeOutCubic(p) * 0.25})`} opacity={fadeOut}>
              {[0, 90, 180, 270].map((deg) => (
                <line
                  key={deg}
                  x1={0}
                  y1={-rBase - 4}
                  x2={0}
                  y2={-rBase - 14}
                  transform={`rotate(${deg})`}
                  stroke={rParams.ringColor}
                  strokeWidth={2}
                />
              ))}
              <rect
                x={-38}
                y={-52}
                width={76}
                height={104}
                rx={4}
                fill="none"
                stroke={rParams.secondaryColor}
                strokeWidth={1.6}
                opacity={clamp01(1 - p * 1.9)}
              />
            </g>
          )}

          {/* Integrated Rarity Layer — Rare+: counter-rotating 2nd ring + inner glyph */}
          {(fx.rarity === 'rare' || fx.rarity === 'epic' || fx.rarity === 'legendary') && (
            <g transform={`scale(${scale * 1.18}) rotate(${-rot * 1.25})`}>
              <circle r={rBase * 0.72} fill="none" stroke={rParams.ringColor} strokeWidth={1.5} strokeDasharray="12 6 3 6" />
              <polygon points="0,-24 20,0 0,24 -20,0" fill="none" stroke={rParams.secondaryColor} strokeWidth={1.3} opacity={0.85} />
            </g>
          )}

          {/* Integrated Rarity Layer — Epic+: overlapping secondary pressure wave */}
          {(fx.rarity === 'epic' || fx.rarity === 'legendary') && wave2 > 0 && (
            <circle
              r={rBase * (0.65 + wave2 * 1.05)}
              fill="none"
              stroke={rParams.secondaryColor}
              strokeWidth={2.2 * (1 - wave2)}
              opacity={(1 - wave2) * 0.9}
            />
          )}

          {/* Integrated Rarity Layer — Legendary: 3rd concentric star geometry */}
          {fx.rarity === 'legendary' && (
            <g transform={`scale(${0.8 + easeOutCubic(p) * 0.45}) rotate(${rot * 0.6})`} opacity={fadeOut * 0.9}>
              <polygon
                points="0,-72 16,-16 72,0 16,16 0,72 -16,16 -72,0 -16,-16"
                fill="none"
                stroke="#F2B45B"
                strokeWidth={1.4}
              />
            </g>
          )}
        </g>
      );
    }

    // 2. SPELL ACTIVATION (origin focus + profile glyph + vector trajectory + target impact)
    case 'spell': {
      const dx = tx - sx;
      const dy = ty - sy;
      const mx = (sx + tx) * 0.5 + (dy >= 0 ? 28 : -28);
      const my = (sy + ty) * 0.5 - Math.abs(dx) * 0.14;
      const pathD = `M ${sx} ${sy} Q ${mx} ${my} ${tx} ${ty}`;
      const travel = easeOutCubic(Math.min(1, p * 1.65));
      const impactP = p > 0.32 ? easeOutCubic((p - 0.32) / 0.68) : 0;
      const qx = (1 - travel) * (1 - travel) * sx + 2 * (1 - travel) * travel * mx + travel * travel * tx;
      const qy = (1 - travel) * (1 - travel) * sy + 2 * (1 - travel) * travel * my + travel * travel * ty;

      return (
        <g key={fx.id} opacity={alpha}>
          {/* Origin focus rune */}
          <g transform={`translate(${sx}, ${sy}) scale(${0.6 + Math.min(1, p * 2.5) * 0.5})`} opacity={clamp01(1 - p * 1.25)}>
            <polygon points="0,-22 19,0 0,22 -19,0" fill="none" stroke={rParams.ringColor} strokeWidth={1.7} />
            <circle r={8} fill={pal.primary} opacity={0.55} />
          </g>

          {/* Trajectory arc */}
          <path d={pathD} fill="none" stroke={pal.glow} strokeWidth={rParams.strokeWidth * 4.5} strokeLinecap="round" opacity={0.55 * fadeOut} />
          <path
            d={pathD}
            fill="none"
            stroke={pal.primary}
            strokeWidth={rParams.strokeWidth + 0.8}
            strokeLinecap="round"
            pathLength={100}
            strokeDasharray={`${Math.max(8, travel * 100)} 120`}
          />
          {(fx.rarity === 'rare' || fx.rarity === 'epic' || fx.rarity === 'legendary') && (
            <path
              d={pathD}
              fill="none"
              stroke={rParams.secondaryColor}
              strokeWidth={1.2}
              strokeDasharray="6 8"
              opacity={0.85 * fadeOut}
            />
          )}

          {/* Moving spell head */}
          {p < 0.72 && (
            <g transform={`translate(${qx}, ${qy})`}>
              <circle r={6.5} fill={rParams.secondaryColor} />
              <circle r={13} fill={pal.primary} opacity={0.35} />
            </g>
          )}

          {/* Target translucent impact shockwave + rarity finishes */}
          {impactP > 0 && (
            <g transform={`translate(${tx}, ${ty})`}>
              {renderShockwave(
                `spell-sw-${uid}`,
                20 + impactP * (fx.rarity === 'legendary' ? 76 : fx.rarity === 'epic' ? 62 : 48),
                impactP,
                pal.primary,
                rParams.secondaryColor,
                { rimWidth: 2.2, bodyOpacity: 0.28 }
              )}
              {(fx.rarity === 'epic' || fx.rarity === 'legendary') && (
                <circle r={12 + impactP * 68} fill="none" stroke={rParams.ringColor} strokeWidth={1.3 * (1 - impactP)} opacity={(1 - impactP) * 0.72} />
              )}
              {fx.rarity === 'legendary' && (
                <circle r={6 + impactP * 88} fill="none" stroke="#FCE0A8" strokeWidth={1.1 * (1 - impactP)} opacity={(1 - impactP) * 0.6} />
              )}
            </g>
          )}
        </g>
      );
    }

    // 3. RESPONSE CARD (MANDATORY curved vector path + SETA CURVA DE RETORNO + outcome visual — NEVER summoning circle!)
    case 'response': {
      const sideOffset = tx >= sx ? -78 : 78;
      const cx1 = sx + sideOffset;
      const cy1 = sy - 54;
      const cx2 = tx + sideOffset * 0.72;
      const cy2 = ty + (sy > ty ? 44 : -44);
      const curveD = `M ${sx} ${sy} C ${cx1} ${cy1}, ${cx2} ${cy2}, ${tx} ${ty}`;
      const drawT = easeOutCubic(Math.min(1, p * 2.0));
      const interceptP = p > 0.25 ? easeOutCubic((p - 0.25) / 0.75) : 0;

      // Tangent angle at target endpoint (tx - cx2, ty - cy2)
      const angleDeg = (Math.atan2(ty - cy2, tx - cx2) * 180) / Math.PI;

      return (
        <g key={fx.id} opacity={alpha}>
          {/* Curved return shaft glow */}
          <path
            d={curveD}
            fill="none"
            stroke={pal.glow}
            strokeWidth={rParams.strokeWidth * 5.2}
            strokeLinecap="round"
            pathLength={100}
            strokeDasharray={`${drawT * 100} 110`}
          />
          {/* Primary curved return arrow shaft */}
          <path
            d={curveD}
            fill="none"
            stroke={rParams.ringColor}
            strokeWidth={rParams.strokeWidth + 1.6}
            strokeLinecap="round"
            pathLength={100}
            strokeDasharray={`${drawT * 100} 110`}
          />
          {/* Secondary braided ribbon for Uncommon+ */}
          {fx.rarity !== 'common' && (
            <path
              d={curveD}
              fill="none"
              stroke={rParams.secondaryColor}
              strokeWidth={1.2}
              strokeDasharray="10 6"
              pathLength={100}
              strokeDashoffset={-p * 40}
              opacity={0.9}
            />
          )}

          {/* Mandatory Seta Curva de Retorno arrowhead */}
          {drawT > 0.25 && (
            <g transform={`translate(${tx}, ${ty}) rotate(${angleDeg}) scale(${0.75 + drawT * 0.45})`}>
              <polygon
                points="10,0 -16,-11 -10,0 -16,11"
                fill={rParams.ringColor}
                stroke="#0D0E11"
                strokeWidth={1.2}
              />
              {(fx.rarity === 'rare' || fx.rarity === 'epic' || fx.rarity === 'legendary') && (
                <polygon points="18,0 -8,-16 -3,0 -8,16" fill="none" stroke={rParams.secondaryColor} strokeWidth={1.4} opacity={0.85} />
              )}
            </g>
          )}

          {/* Outcome-specific interception glyph (block / deflect / cancel / return) */}
          {interceptP > 0 && (
            <g transform={`translate(${tx}, ${ty})`} opacity={clamp01(1 - interceptP * 0.85)}>
              {fx.responseVisual === 'block' && (
                <>
                  <path d="M -42 -10 L 0 -22 L 42 -10 L 34 22 L 0 34 L -34 22 Z" fill="none" stroke={pal.primary} strokeWidth={2.6} transform={`scale(${0.7 + interceptP * 0.4})`} />
                  <line x1={-48} y1={0} x2={48} y2={0} stroke={rParams.secondaryColor} strokeWidth={3} />
                </>
              )}
              {fx.responseVisual === 'deflect' && (
                <>
                  <path d="M -38 20 Q 0 -30 38 20" fill="none" stroke={pal.primary} strokeWidth={2.8} transform={`scale(${0.75 + interceptP * 0.45})`} />
                  <path d="M -26 30 Q 0 -10 26 30" fill="none" stroke={rParams.secondaryColor} strokeWidth={1.8} />
                </>
              )}
              {fx.responseVisual === 'cancel' && (
                <g transform={`scale(${0.65 + interceptP * 0.5})`}>
                  <line x1={-32} y1={-32} x2={32} y2={32} stroke="#E06D58" strokeWidth={3.6} strokeLinecap="round" />
                  <line x1={32} y1={-32} x2={-32} y2={32} stroke="#F2B45B" strokeWidth={3.6} strokeLinecap="round" />
                </g>
              )}
              {fx.responseVisual === 'return' && (
                <g transform={`scale(${0.7 + interceptP * 0.45})`}>
                  <path d="M 32 16 C 36 -20, -14 -34, -30 -4" fill="none" stroke={pal.primary} strokeWidth={2.8} strokeLinecap="round" />
                  <polygon points="-36,6 -32,-12 -18,-3" fill={pal.primary} />
                </g>
              )}
              {(fx.rarity === 'epic' || fx.rarity === 'legendary') && (
                <path
                  d="M -54 -24 L 0 -46 L 54 -24"
                  fill="none"
                  stroke={rParams.secondaryColor}
                  strokeWidth={1.8}
                  transform={`scale(${0.8 + interceptP * 0.5})`}
                  opacity={1 - interceptP}
                />
              )}
            </g>
          )}
        </g>
      );
    }

    // 4A. EXCLUSIVE HERO: COLOSSO DA BIGORNA (2.2s, abstract armor plates + forged rails + shockwave)
    case 'hero-colosso': {
      const converge = easeOutCubic(clamp01(p / 0.38));
      const lockFlash = p >= 0.36 && p <= 0.56 ? Math.sin(((p - 0.36) / 0.2) * Math.PI) : 0;
      const shock = p > 0.38 ? easeOutCubic((p - 0.38) / 0.55) : 0;
      const dissolve = p > 0.72 ? clamp01(1 - (p - 0.72) / 0.28) : 1;
      const offset = (1 - converge) * 110;

      return (
        <g key={fx.id} transform={`translate(${tx}, ${ty})`} opacity={dissolve}>
          {/* 4 converging metallic rail lines */}
          {[
            [-180, 0, -46, 0],
            [180, 0, 46, 0],
            [0, -165, 0, -60],
            [0, 165, 0, 60],
          ].map(([x1, y1, x2, y2], idx) => (
            <line
              key={idx}
              x1={x1}
              y1={y1}
              x2={x2}
              y2={y2}
              stroke="#A85E32"
              strokeWidth={2.2}
              strokeDasharray="14 6"
              opacity={0.75 * dissolve}
            />
          ))}

          {/* 4 sliding abstract riveted armor plates locking into angular frame */}
          <g transform={`translate(${-offset}, ${-offset * 0.8})`}>
            <polygon points="-58,-74 -12,-74 -22,-54 -44,-54 -44,-22 -58,-12" fill="#2A3238" stroke="#F2B45B" strokeWidth={2} />
            <circle cx={-48} cy={-64} r={2.6} fill="#F2B45B" />
          </g>
          <g transform={`translate(${offset}, ${-offset * 0.8})`}>
            <polygon points="58,-74 12,-74 22,-54 44,-54 44,-22 58,-12" fill="#2A3238" stroke="#F2B45B" strokeWidth={2} />
            <circle cx={48} cy={-64} r={2.6} fill="#F2B45B" />
          </g>
          <g transform={`translate(${-offset}, ${offset * 0.8})`}>
            <polygon points="-58,74 -12,74 -22,54 -44,54 -44,22 -58,12" fill="#2A3238" stroke="#F2B45B" strokeWidth={2} />
            <circle cx={-48} cy={64} r={2.6} fill="#F2B45B" />
          </g>
          <g transform={`translate(${offset}, ${offset * 0.8})`}>
            <polygon points="58,74 12,74 22,54 44,54 44,22 58,12" fill="#2A3238" stroke="#F2B45B" strokeWidth={2} />
            <circle cx={48} cy={64} r={2.6} fill="#F2B45B" />
          </g>

          {/* Anvil lock frame & localized forge flash */}
          {lockFlash > 0 && (
            <rect x={-56} y={-72} width={112} height={144} fill="#F2B45B" opacity={lockFlash * 0.34} />
          )}
          <rect
            x={-52}
            y={-68}
            width={104}
            height={136}
            fill="none"
            stroke="#FCE0A8"
            strokeWidth={2.4 * converge}
            opacity={converge * dissolve}
          />

          {/* Heavy concentric translucent forge shockwaves */}
          {shock > 0 && (
            <>
              {renderShockwave(`hero-col-sw-${uid}`, 44 + shock * 128, shock, '#F2B45B', '#FFF0D2', {
                rimWidth: 3.4,
                bodyOpacity: 0.34,
              })}
              <circle
                r={58 + shock * 86}
                fill="none"
                stroke="#A85E32"
                strokeWidth={1.8 * (1 - shock)}
                opacity={(1 - shock) * 0.65}
              />
            </>
          )}
        </g>
      );
    }

    // 4B. EXCLUSIVE HERO: ARAUTO DA CINZA (2.2s, twin bottom ash arcs + ember ring + amber flame column)
    case 'hero-arauto': {
      const arcP = easeOutCubic(clamp01(p / 0.42));
      const colP = p > 0.25 ? easeOutCubic(clamp01((p - 0.25) / 0.45)) : 0;
      const sealClose = p > 0.58 ? easeOutCubic(clamp01((p - 0.58) / 0.42)) : 0;
      const dissolve = p > 0.74 ? clamp01(1 - (p - 0.74) / 0.26) : 1;

      return (
        <g key={fx.id} transform={`translate(${tx}, ${ty})`} opacity={dissolve}>
          {/* Vertical abstract amber column */}
          {colP > 0 && (
            <>
              <rect
                x={-34 * (1 - sealClose * 0.5)}
                y={-180 * colP}
                width={68 * (1 - sealClose * 0.5)}
                height={320 * colP}
                fill="#9E3D2E"
                opacity={0.28 * (1 - sealClose * 0.75)}
              />
              <rect
                x={-14 * (1 - sealClose * 0.5)}
                y={-195 * colP}
                width={28 * (1 - sealClose * 0.5)}
                height={340 * colP}
                fill="#E58A43"
                opacity={0.42 * (1 - sealClose * 0.8)}
              />
            </>
          )}

          {/* Twin opposing bottom ash arcs */}
          <path
            d="M -118 58 C -72 92, -18 90, 0 58"
            fill="none"
            stroke="#C98A7A"
            strokeWidth={3.2}
            pathLength={100}
            strokeDasharray={`${arcP * 100} 105`}
          />
          <path
            d="M 118 58 C 72 92, 18 90, 0 58"
            fill="none"
            stroke="#E58A43"
            strokeWidth={3.2}
            pathLength={100}
            strokeDasharray={`${arcP * 100} 105`}
          />

          {/* Incomplete ash ring rotating and closing briefly at finale */}
          <g transform={`rotate(${p * 75})`}>
            <circle
              r={68 + colP * 24 - sealClose * 18}
              fill="none"
              stroke="#E58A43"
              strokeWidth={2.6}
              pathLength={100}
              strokeDasharray={`${42 + sealClose * 58} ${58 - sealClose * 58}`}
            />
            <circle
              r={84 + colP * 18}
              fill="none"
              stroke="#9E3D2E"
              strokeWidth={1.6}
              strokeDasharray="24 14"
              opacity={0.8}
            />
          </g>

          {/* Controlled translucent ember shockwave */}
          {colP > 0 && (
            <>
              {renderShockwave(`hero-ara-sw-${uid}`, 40 + colP * 118, colP, '#E58A43', '#FFE4C2', {
                rimWidth: 2.8,
                bodyOpacity: 0.3,
              })}
              <path
                d="M -78 24 C -24 -48, 24 -48, 78 24"
                fill="none"
                stroke="#FCE0A8"
                strokeWidth={2.4 * (1 - colP * 0.45)}
                strokeLinecap="round"
                transform={`scale(${0.7 + colP * 0.9})`}
                opacity={1 - colP * 0.85}
              />
            </>
          )}
        </g>
      );
    }

    // 4C. EXCLUSIVE HERO: TITÃ DE OBSIDIANA (2.2s, branching fractures + elevated flat polygons + sequential runes)
    case 'hero-tita': {
      const crackP = easeOutCubic(clamp01(p / 0.35));
      const liftP = p > 0.22 ? easeOutBack(clamp01((p - 0.22) / 0.42)) : 0;
      const runeP = p > 0.38 ? clamp01((p - 0.38) / 0.36) : 0;
      const waveP = p > 0.5 ? easeOutCubic((p - 0.5) / 0.48) : 0;
      const dissolve = p > 0.74 ? clamp01(1 - (p - 0.74) / 0.26) : 1;

      const fractures = [
        'M 0 0 L -56 -48 L -112 -36',
        'M 0 0 L 62 -44 L 118 -76',
        'M 0 0 L -48 52 L -108 82',
        'M 0 0 L 54 48 L 112 64',
        'M 0 0 L 0 -92 L -24 -128',
        'M 0 0 L 0 94 L 28 124',
      ];

      return (
        <g key={fx.id} transform={`translate(${tx}, ${ty})`} opacity={dissolve}>
          {/* Branching polygonal fractures with mineral-teal glow */}
          {fractures.map((d, i) => (
            <g key={i}>
              <path
                d={d}
                fill="none"
                stroke="rgba(129,167,160,0.45)"
                strokeWidth={5.5}
                pathLength={100}
                strokeDasharray={`${crackP * 100} 105`}
              />
              <path
                d={d}
                fill="none"
                stroke="#81A7A0"
                strokeWidth={2}
                pathLength={100}
                strokeDasharray={`${crackP * 100} 105`}
              />
            </g>
          ))}

          {/* Flat 2D angular obsidian polygons elevating into monumental frame */}
          <g transform={`translate(0, ${(1 - liftP) * 18}) scale(${0.7 + liftP * 0.35})`} opacity={clamp01(liftP * 1.4)}>
            <polygon points="-66,-68 -18,-86 -26,-52 -54,-36" fill="#182127" stroke="#81A7A0" strokeWidth={1.8} />
            <polygon points="66,-68 18,-86 26,-52 54,-36" fill="#182127" stroke="#81A7A0" strokeWidth={1.8} />
            <polygon points="-68,58 -48,18 -26,48 -14,82" fill="#182127" stroke="#81A7A0" strokeWidth={1.8} />
            <polygon points="68,58 48,18 26,48 14,82" fill="#182127" stroke="#81A7A0" strokeWidth={1.8} />
            <polygon points="0,-84 62,-42 54,52 0,86 -54,52 -62,-42" fill="none" stroke="#B8DCE6" strokeWidth={2} />
          </g>

          {/* Sequential SVG rune illumination */}
          {runeP > 0 &&
            [
              { x: 0, y: -74, th: 0.0 },
              { x: 56, y: -32, th: 0.2 },
              { x: 50, y: 38, th: 0.4 },
              { x: 0, y: 76, th: 0.55 },
              { x: -50, y: 38, th: 0.7 },
              { x: -56, y: -32, th: 0.82 },
            ].map((pt, idx) => (
              <polygon
                key={idx}
                points="0,-9 7,0 0,9 -7,0"
                transform={`translate(${pt.x}, ${pt.y})`}
                fill={runeP >= pt.th ? '#B8DCE6' : 'none'}
                stroke="#81A7A0"
                strokeWidth={1.6}
                opacity={runeP >= pt.th ? 0.95 : 0.25}
              />
            ))}

          {/* Mineral translucent pressure shockwave */}
          {waveP > 0 && (
            <>
              {renderShockwave(`hero-tita-sw-${uid}`, 48 + waveP * 126, waveP, '#81A7A0', '#DFF2EE', {
                rimWidth: 3.1,
                bodyOpacity: 0.32,
              })}
              <circle
                r={64 + waveP * 78}
                fill="none"
                stroke="#4D7F90"
                strokeWidth={1.6 * (1 - waveP)}
                opacity={(1 - waveP) * 0.65}
              />
            </>
          )}
        </g>
      );
    }

    // 4D. EXCLUSIVE HERO: QUIMERA DAS MUITAS FORMAS (2.2s, converging organic wing/horn arcs around whole card)
    case 'hero-quimera': {
      const conv = easeOutCubic(clamp01(p / 0.44));
      const bloom = p > 0.4 ? easeOutCubic((p - 0.4) / 0.56) : 0;
      const dissolve = p > 0.74 ? clamp01(1 - (p - 0.74) / 0.26) : 1;
      const dist = (1 - conv) * 96;
      return (
        <g key={fx.id} transform={`translate(${tx}, ${ty})`} opacity={dissolve}>
          <ellipse rx={78 + bloom * 48} ry={92 + bloom * 38} fill="rgba(81,64,95,0.28)" opacity={dissolve} />
          {/* Converging twin wing/horn silhouettes */}
          <path
            d={`M ${-22 - dist} 18 C ${-88 - dist} -68, ${-118 - dist} -14, ${-46 - dist} 52`}
            fill="none"
            stroke="#D2C4D9"
            strokeWidth={3}
            strokeLinecap="round"
          />
          <path
            d={`M ${22 + dist} 18 C ${88 + dist} -68, ${118 + dist} -14, ${46 + dist} 52`}
            fill="none"
            stroke="#D2C4D9"
            strokeWidth={3}
            strokeLinecap="round"
          />
          <g transform={`rotate(${p * 42}) scale(${0.65 + conv * 0.52})`}>
            <polygon points="0,-76 58,-18 42,64 -42,64 -58,-18" fill="none" stroke="#9B82B0" strokeWidth={1.8} strokeDasharray="16 8" />
          </g>
          <g transform={`rotate(${-p * 34}) scale(${0.55 + conv * 0.45})`}>
            <circle r={62} fill="none" stroke="#D2C4D9" strokeWidth={2.2} strokeDasharray="24 10" />
          </g>
          {bloom > 0 &&
            renderShockwave(`hero-qui-sw-${uid}`, 46 + bloom * 116, bloom, '#D2C4D9', '#F4ECFA', {
              rimWidth: 2.8,
              bodyOpacity: 0.3,
            })}
        </g>
      );
    }

    // 4E. EXCLUSIVE HERO: MESTRE DOS LAÇOS (2.2s, trail lines & interlocking brass/teal bond rings)
    case 'hero-mestre': {
      const bind = easeOutBack(clamp01(p / 0.48));
      const pulse = p > 0.46 ? easeOutCubic((p - 0.46) / 0.5) : 0;
      const dissolve = p > 0.74 ? clamp01(1 - (p - 0.74) / 0.26) : 1;
      const sep = (1 - clamp01(p / 0.42)) * 78;
      return (
        <g key={fx.id} transform={`translate(${tx}, ${ty})`} opacity={dissolve}>
          {/* Ground trail arcs converging to card */}
          {[-140, 140].map((ox) => (
            <path
              key={ox}
              d={`M ${ox} 64 Q ${ox * 0.58} 18 ${ox * 0.25} 0`}
              fill="none"
              stroke="#C99B59"
              strokeWidth={1.9}
              strokeLinecap="round"
              opacity={0.65}
            />
          ))}
          <g transform={`scale(${0.65 + bind * 0.35})`}>
            <circle cx={-26 - sep} cy={0} r={54} fill="none" stroke="#C99B59" strokeWidth={2.8} />
            <circle cx={26 + sep} cy={0} r={54} fill="none" stroke="#5EA19B" strokeWidth={2.8} />
            <circle r={66} fill="none" stroke="#E6C286" strokeWidth={1.3} opacity={0.55} />
          </g>
          {pulse > 0 &&
            renderShockwave(`hero-mes-sw-${uid}`, 44 + pulse * 112, pulse, '#C99B59', '#FAECD4', {
              rimWidth: 2.8,
              bodyOpacity: 0.3,
            })}
        </g>
      );
    }

    // 4F. EXCLUSIVE HERO: CORAÇÃO DA FLORESTA (2.2s, expanding vector roots & opening rose petals)
    case 'hero-coracao': {
      const rootP = easeOutCubic(clamp01(p / 0.42));
      const petalP = p > 0.25 ? easeOutBack(clamp01((p - 0.25) / 0.45)) : 0;
      const pollenP = p > 0.5 ? easeOutCubic((p - 0.5) / 0.48) : 0;
      const dissolve = p > 0.74 ? clamp01(1 - (p - 0.74) / 0.26) : 1;
      const roots = [
        'M 0 18 Q -42 52 -118 76',
        'M 0 18 Q 42 52 118 76',
        'M 0 0 Q -68 -12 -124 -48',
        'M 0 0 Q 68 -12 124 -48',
        'M 0 -22 Q -24 -76 -16 -122',
        'M 0 -22 Q 24 -76 16 -122',
      ];
      return (
        <g key={fx.id} transform={`translate(${tx}, ${ty})`} opacity={dissolve}>
          {roots.map((d, i) => (
            <path
              key={i}
              d={d}
              fill="none"
              stroke={i < 2 ? '#4C7A5C' : '#31533D'}
              strokeWidth={3.2}
              strokeLinecap="round"
              pathLength={100}
              strokeDasharray={`${rootP * 100} 105`}
            />
          ))}
          {petalP > 0 && (
            <g transform={`scale(${0.4 + petalP * 0.72}) rotate(${p * 22})`}>
              {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
                <path
                  key={deg}
                  d="M 0 -28 C 22 -52, 24 -80, 0 -92 C -24 -80, -22 -52, 0 -28 Z"
                  transform={`rotate(${deg})`}
                  fill="rgba(199,139,167,0.12)"
                  stroke={deg % 90 === 0 ? '#C78BA7' : '#D9C98F'}
                  strokeWidth={1.6}
                />
              ))}
            </g>
          )}
          {pollenP > 0 &&
            renderShockwave(`hero-cor-sw-${uid}`, 48 + pollenP * 112, pollenP, '#C78BA7', '#F7E3EC', {
              rimWidth: 2.6,
              bodyOpacity: 0.28,
            })}
        </g>
      );
    }

    // 4G. WHOLE-CARD TRANSFORMATION VEIL (organic translucent metamorphosis wave)
    case 'transform': {
      const expand = easeOutCubic(p);
      const rot = p * 85;
      return (
        <g key={fx.id} transform={`translate(${tx}, ${ty})`} opacity={alpha}>
          {renderShockwave(`tr-sw-${uid}`, 32 + expand * 72, expand, pal.primary, pal.core, {
            rimWidth: 2.3,
            bodyOpacity: 0.28,
          })}
          <g transform={`rotate(${rot}) scale(${0.62 + expand * 0.52})`}>
            <circle r={48} fill="none" stroke={pal.primary} strokeWidth={1.8} strokeDasharray="28 14" strokeLinecap="round" opacity={0.8} />
          </g>
          <g transform={`rotate(${-rot * 1.15}) scale(${0.48 + expand * 0.64})`}>
            <circle r={36} fill="none" stroke={pal.core} strokeWidth={1.4} strokeDasharray="16 12" strokeLinecap="round" opacity={0.72} />
          </g>
        </g>
      );
    }

    // 5. SHARED FUNCTIONAL FEEDBACKS — Translucent shockwaves & refined gradient slashes (zero flat polygons)
    case 'attack': {
      const t = easeOutCubic(p);
      const dx = tx - sx;
      const dy = ty - sy;
      const dist = Math.max(1, Math.hypot(dx, dy));
      const deg = (Math.atan2(dy, dx) * 180) / Math.PI;
      const fade = p > 0.64 ? clamp01(1 - (p - 0.64) / 0.36) : 1;
      const headDist = dist * Math.min(1, t * 1.06);
      const arcCurve =
        fx.archetype === 'vigilia'
          ? -24
          : fx.archetype === 'orun'
          ? -10
          : fx.archetype === 'miriades'
          ? 22
          : -18;
      const beamGradId = `atk-beam-${uid}`;
      const coreGradId = `atk-core-${uid}`;
      const headGradId = `atk-head-${uid}`;
      const slashD =
        fx.archetype === 'vigilia'
          ? `M 0 0 C ${dist * 0.32} ${arcCurve}, ${dist * 0.68} ${-arcCurve * 0.8}, ${dist} 0`
          : `M 0 0 Q ${dist * 0.5} ${arcCurve} ${dist} 0`;
      const slashSweep = Math.min(100, t * 118);
      const tailOffset = p > 0.38 ? ((p - 0.38) / 0.62) * 72 : 0;
      const tipWaveP = p > 0.48 ? easeOutCubic((p - 0.48) / 0.52) : 0;

      // Approximate head y along quadratic curve for luminous tip glow
      const u = Math.min(1, headDist / dist);
      const headY =
        fx.archetype === 'vigilia'
          ? 3 * (1 - u) * (1 - u) * u * arcCurve + 3 * (1 - u) * u * u * (-arcCurve * 0.8)
          : 2 * (1 - u) * u * arcCurve;

      return (
        <g
          key={fx.id}
          transform={`translate(${sx}, ${sy}) rotate(${deg})`}
          opacity={fade}
        >
          <defs>
            <linearGradient id={beamGradId} x1="0" y1="0" x2={dist} y2="0" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor={pal.secondary} stopOpacity="0" />
              <stop offset="48%" stopColor={pal.primary} stopOpacity="0.68" />
              <stop offset="92%" stopColor={pal.core} stopOpacity="0.95" />
              <stop offset="100%" stopColor={pal.core} stopOpacity="0" />
            </linearGradient>
            <linearGradient id={coreGradId} x1="0" y1="0" x2={dist} y2="0" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor={pal.core} stopOpacity="0" />
              <stop offset="55%" stopColor={pal.core} stopOpacity="0.88" />
              <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0.96" />
            </linearGradient>
            <radialGradient id={headGradId} cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.92" />
              <stop offset="42%" stopColor={pal.primary} stopOpacity="0.55" />
              <stop offset="100%" stopColor={pal.secondary} stopOpacity="0" />
            </radialGradient>
          </defs>

          {/* Soft atmospheric wake aura */}
          <path
            d={slashD}
            fill="none"
            stroke={`url(#${beamGradId})`}
            strokeWidth={13 * (1 - p * 0.45)}
            strokeLinecap="round"
            pathLength={100}
            strokeDasharray={`${Math.max(4, slashSweep - tailOffset)} 140`}
            strokeDashoffset={-tailOffset}
            opacity={0.34}
          />
          {/* Primary curved slash arc */}
          <path
            d={slashD}
            fill="none"
            stroke={`url(#${beamGradId})`}
            strokeWidth={4.6 * (1 - p * 0.35)}
            strokeLinecap="round"
            pathLength={100}
            strokeDasharray={`${Math.max(4, slashSweep - tailOffset)} 140`}
            strokeDashoffset={-tailOffset}
          />
          {/* Thin incandescent inner edge */}
          <path
            d={slashD}
            fill="none"
            stroke={`url(#${coreGradId})`}
            strokeWidth={1.8 * (1 - p * 0.25)}
            strokeLinecap="round"
            pathLength={100}
            strokeDasharray={`${Math.max(3, slashSweep - tailOffset - 4)} 140`}
            strokeDashoffset={-tailOffset}
          />
          {/* Soft companion counter-arc gleam */}
          <path
            d={`M ${dist * 0.12} 0 Q ${dist * 0.56} ${-arcCurve * 0.45} ${dist} 0`}
            fill="none"
            stroke={pal.primary}
            strokeWidth={1.3 * (1 - p * 0.4)}
            strokeLinecap="round"
            pathLength={100}
            strokeDasharray={`${Math.max(2, slashSweep * 0.85 - tailOffset)} 140`}
            strokeDashoffset={-tailOffset}
            opacity={0.45}
          />

          {/* Soft luminous leading crest (no flat polygon head) */}
          {p < 0.82 && (
            <ellipse
              cx={headDist}
              cy={headY}
              rx={16 * (1 - p * 0.35)}
              ry={7 * (1 - p * 0.35)}
              fill={`url(#${headGradId})`}
              opacity={fade * 0.92}
            />
          )}

          {/* Contact prelude crescent wave at target tip */}
          {tipWaveP > 0 && (
            <g transform={`translate(${dist}, 0)`}>
              <path
                d={`M ${-8 - tipWaveP * 6} ${-16 - tipWaveP * 18} Q ${10 + tipWaveP * 12} 0 ${-8 - tipWaveP * 6} ${16 + tipWaveP * 18}`}
                fill="none"
                stroke={pal.core}
                strokeWidth={2.2 * (1 - tipWaveP)}
                strokeLinecap="round"
                opacity={(1 - tipWaveP) * 0.75}
              />
            </g>
          )}
        </g>
      );
    }

    case 'impact': {
      const t = easeOutCubic(p);
      const tTrail = easeOutCubic(clamp01((p - 0.08) / 0.92));
      const fade = clamp01(1 - Math.pow(p, 1.38));
      const trailFade = p > 0.08 ? clamp01(1 - Math.pow((p - 0.08) / 0.92, 1.35)) : 0;
      const deg = (Math.atan2(ty - sy, tx - sx) * 180) / Math.PI;
      return (
        <g key={fx.id} transform={`translate(${tx}, ${ty})`}>
          {/* Primary transparent optical refraction wave (no solid center flash, ATK/text stays clear) */}
          {renderRefractionWave(uid, 12 + t * 88, p, pal.core, deg)}

          {/* Subtle trailing second water/air ring */}
          {p > 0.08 && (
            <circle
              r={10 + tTrail * 58}
              fill="none"
              stroke="#E9F2F5"
              strokeWidth={Math.max(0.6, 1.4 * trailFade)}
              opacity={trailFade * 0.46}
            />
          )}

          {/* Crisp minimal contact glint strictly on the outer pressure edge in the first frames */}
          {p < 0.34 && (
            <g transform={`rotate(${deg})`}>
              <path
                d={`M ${-4 - t * 6} ${-16 - t * 18} Q ${10 + t * 14} 0 ${-4 - t * 6} ${16 + t * 18}`}
                fill="none"
                stroke="#FAF5EB"
                strokeWidth={2.1 * (1 - p / 0.34)}
                strokeLinecap="round"
                opacity={(1 - p / 0.34) * 0.62 * fade}
              />
            </g>
          )}
        </g>
      );
    }

    case 'summon-wave': {
      // Wide board-spanning energy ripple for rare/epic/legendary/hero summons (distinct from combat refraction)
      const t = easeOutCubic(p);
      const tInner = easeOutCubic(clamp01((p - 0.1) / 0.9));
      const maxR = fx.waveRadius ?? 540;
      const r = 30 + t * maxR;
      const innerR = 18 + tInner * maxR * 0.8;
      const isHeroWave = fx.rarity === 'legendary';
      const isStrongWave = fx.rarity === 'epic' || isHeroWave;
      const baseOp = isHeroWave ? 0.5 : fx.rarity === 'epic' ? 0.38 : 0.25;
      const fade = clamp01(1 - Math.pow(p, 1.25));
      const innerFade = p > 0.1 ? clamp01(1 - Math.pow((p - 0.1) / 0.9, 1.3)) : 0;
      const swGradId = `sum-wave-${uid}`;
      const strokeW = (isHeroWave ? 3.2 : fx.rarity === 'epic' ? 2.4 : 1.7) * (0.28 + fade * 0.72);

      return (
        <g key={fx.id} data-vfx-kind="summon-wave" transform={`translate(${tx}, ${ty})`}>
          <defs>
            <radialGradient id={swGradId} cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor={pal.primary} stopOpacity="0" />
              <stop offset="74%" stopColor={pal.primary} stopOpacity="0" />
              <stop offset="88%" stopColor={rParams.ringColor} stopOpacity={(baseOp * fade * 0.45).toFixed(3)} />
              <stop offset="95%" stopColor={pal.core} stopOpacity={(baseOp * fade * 0.78).toFixed(3)} />
              <stop offset="100%" stopColor={pal.primary} stopOpacity="0" />
            </radialGradient>
          </defs>
          <circle r={r} fill={`url(#${swGradId})`} />
          <circle
            r={r * 0.95}
            fill="none"
            stroke={isHeroWave ? pal.core : rParams.ringColor}
            strokeWidth={strokeW}
            opacity={fade * (isHeroWave ? 0.78 : isStrongWave ? 0.62 : 0.44)}
          />
          {isStrongWave && p > 0.1 && (
            <circle
              r={innerR}
              fill="none"
              stroke={pal.primary}
              strokeWidth={Math.max(0.7, strokeW * 0.56)}
              strokeDasharray={isHeroWave ? '26 14 8 14' : '18 16'}
              opacity={innerFade * (isHeroWave ? 0.54 : 0.38)}
            />
          )}
        </g>
      );
    }

    case 'destroy': {
      // Synchronized with 760ms fatal sequence: 0..22% impact snap, 22..54% dramatic B&W hold, 54..100% dissolution
      const tHit = easeOutCubic(clamp01(p / 0.28));
      const inExit = p > 0.52 ? clamp01((p - 0.52) / 0.48) : 0;
      const tExit = easeOutCubic(inExit);
      const hitFade = p < 0.36 ? clamp01(1 - Math.pow(p / 0.36, 1.4)) : 0;
      const frameOp =
        p < 0.16
          ? p / 0.16
          : p <= 0.54
          ? 0.78
          : clamp01(0.78 * (1 - inExit));
      const veilId = `des-veil-${uid}`;
      return (
        <g key={fx.id} transform={`translate(${tx}, ${ty})`}>
          <defs>
            <radialGradient id={veilId} cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#08090B" stopOpacity="0" />
              <stop offset="62%" stopColor="#14161A" stopOpacity={((1 - tExit) * 0.24 * (p > 0.48 ? 1 : 0.45)).toFixed(3)} />
              <stop offset="100%" stopColor="#08090B" stopOpacity="0" />
            </radialGradient>
          </defs>

          {/* Subtle dark vignette framing the monochrome card during its dramatic pause */}
          <ellipse rx={36 + tExit * 34} ry={48 + tExit * 32} fill={`url(#${veilId})`} />

          {/* Initial sharp contact refraction ring */}
          {p < 0.36 && (
            <circle
              r={18 + tHit * 58}
              fill="none"
              stroke="#ECE8DF"
              strokeWidth={Math.max(0.8, 2.4 * hitFade)}
              opacity={hitFade * 0.78}
            />
          )}

          {/* High-contrast monochrome contour holding steady through the pause, then dissolving outward */}
          <rect
            x={-35}
            y={-50}
            width={70}
            height={100}
            rx={4}
            fill="none"
            stroke={p <= 0.54 ? '#EAE6DE' : pal.primary}
            strokeWidth={p <= 0.54 ? 1.8 : Math.max(0.6, 1.8 * (1 - tExit))}
            transform={`scale(${(1 + tExit * 0.18).toFixed(3)})`}
            opacity={frameOp * 0.72}
          />

          {/* Soft dissolution ring on exit */}
          {inExit > 0 &&
            renderShockwave(`des-sw-${uid}`, 28 + tExit * 62, inExit, '#CFCBC2', pal.core, {
              rimWidth: 2.0,
              bodyOpacity: 0.24,
              innerRipple: false,
              fadeOverride: clamp01(1 - Math.pow(inExit, 1.25)),
            })}
        </g>
      );
    }

    case 'tie': {
      const tHit = easeOutCubic(clamp01(p / 0.3));
      const inExit = p > 0.52 ? clamp01((p - 0.52) / 0.48) : 0;
      const tExit = easeOutCubic(inExit);
      const hitFade = p < 0.38 ? clamp01(1 - Math.pow(p / 0.38, 1.4)) : 0;
      const frameOp =
        p < 0.16
          ? p / 0.16
          : p <= 0.54
          ? 0.8
          : clamp01(0.8 * (1 - inExit));
      const singlePoint = Math.hypot(tx - sx, ty - sy) < 4;

      if (singlePoint) {
        return (
          <g key={fx.id} data-vfx-tie="single" transform={`translate(${tx}, ${ty})`}>
            {p < 0.38 && (
              <circle
                r={18 + tHit * 60}
                fill="none"
                stroke="#F4E6DC"
                strokeWidth={Math.max(0.8, 2.5 * hitFade)}
                opacity={hitFade * 0.82}
              />
            )}
            <rect
              x={-34}
              y={-48}
              width={68}
              height={96}
              rx={4}
              fill="none"
              stroke={p <= 0.54 ? '#EFE9E1' : '#D98574'}
              strokeWidth={p <= 0.54 ? 1.9 : Math.max(0.6, 1.8 * (1 - tExit))}
              transform={`scale(${(1 + tExit * 0.17).toFixed(3)})`}
              opacity={frameOp * 0.78}
            />
            {inExit > 0 &&
              renderShockwave(`tie-s-${uid}`, 26 + tExit * 58, inExit, '#D98574', '#F8EDE4', {
                rimWidth: 2.1,
                bodyOpacity: 0.26,
                innerRipple: false,
                fadeOverride: clamp01(1 - Math.pow(inExit, 1.25)),
              })}
          </g>
        );
      }

      // Twin-point preview (used by VisualFxLab when both source and target zones are supplied)
      const t = easeOutCubic(p);
      const fade = clamp01(1 - Math.pow(p, 1.38));
      const mx = (sx + tx) * 0.5;
      const my = (sy + ty) * 0.5;
      return (
        <g key={fx.id} data-vfx-tie="twin">
          {[
            { x: sx, y: sy, tag: 'a' },
            { x: tx, y: ty, tag: 'b' },
          ].map((pt) => (
            <g key={pt.tag} transform={`translate(${pt.x}, ${pt.y})`}>
              {p < 0.38 && (
                <circle
                  r={18 + tHit * 54}
                  fill="none"
                  stroke="#F4E6DC"
                  strokeWidth={Math.max(0.8, 2.2 * hitFade)}
                  opacity={hitFade * 0.78}
                />
              )}
              <rect
                x={-31}
                y={-44}
                width={62}
                height={88}
                rx={4}
                fill="none"
                stroke={p <= 0.54 ? '#EFE9E1' : '#D98574'}
                strokeWidth={p <= 0.54 ? 1.8 : Math.max(0.6, 1.7 * (1 - tExit))}
                transform={`scale(${(1 + tExit * 0.16).toFixed(3)})`}
                opacity={frameOp * 0.76}
              />
            </g>
          ))}
          <g transform={`translate(${mx}, ${my})`}>
            {renderShockwave(`tie-mid-${uid}`, 18 + t * 62, p, '#D98574', '#FAF0E6', {
              rimWidth: 2.6,
              bodyOpacity: 0.32,
              fadeOverride: fade,
            })}
            <path
              d={`M ${-44 * t - 10} 0 Q 0 ${-8 * fade} ${44 * t + 10} 0`}
              fill="none"
              stroke="#FAF0E6"
              strokeWidth={2.0 * fade}
              strokeLinecap="round"
              opacity={fade * 0.8}
            />
          </g>
        </g>
      );
    }

    case 'sacrifice': {
      const t = easeOutCubic(p);
      const fade = clamp01(1 - Math.pow(p, 1.4));
      const gradId = `sac-grad-${uid}`;
      return (
        <g key={fx.id} transform={`translate(${tx}, ${ty})`}>
          <defs>
            <linearGradient id={gradId} x1="0" y1="42" x2="0" y2="-68" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#F2B45B" stopOpacity="0" />
              <stop offset="45%" stopColor="#F2B45B" stopOpacity={(fade * 0.34).toFixed(3)} />
              <stop offset="100%" stopColor="#FFF0D2" stopOpacity="0" />
            </linearGradient>
          </defs>
          {/* Ascending translucent ritual column */}
          <rect
            x={-28 * (1 - t * 0.35)}
            y={-60 - t * 30}
            width={56 * (1 - t * 0.35)}
            height={104}
            rx={18}
            fill={`url(#${gradId})`}
          />
          {renderShockwave(`sac-sw-${uid}`, 22 + t * 50, p, '#D6C9A7', '#FFF0D2', {
            rimWidth: 2.2,
            bodyOpacity: 0.34,
            innerRipple: false,
            fadeOverride: fade,
          })}
          {/* Gentle ascending double arc */}
          <path
            d={`M -22 ${12 - t * 48} Q 0 ${-10 - t * 52} 22 ${12 - t * 48}`}
            fill="none"
            stroke="#FCE0A8"
            strokeWidth={2.2 * fade}
            strokeLinecap="round"
            opacity={fade * 0.88}
          />
          <path
            d={`M -16 ${26 - t * 56} Q 0 ${8 - t * 60} 16 ${26 - t * 56}`}
            fill="none"
            stroke="#D6C9A7"
            strokeWidth={1.6 * fade}
            strokeLinecap="round"
            opacity={fade * 0.72}
          />
        </g>
      );
    }

    case 'move': {
      const t = easeOutCubic(p);
      const fade = clamp01(1 - p * 0.92);
      const gradId = `mov-grad-${uid}`;
      const mx = (sx + tx) * 0.5;
      const my = (sy + ty) * 0.5 - 12;
      const pathD = `M ${sx} ${sy} Q ${mx} ${my} ${tx} ${ty}`;
      return (
        <g key={fx.id} opacity={fade}>
          <defs>
            <linearGradient id={gradId} x1={sx} y1={sy} x2={tx} y2={ty} gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor={pal.secondary} stopOpacity="0" />
              <stop offset="65%" stopColor={pal.primary} stopOpacity="0.58" />
              <stop offset="100%" stopColor={pal.core} stopOpacity="0.88" />
            </linearGradient>
          </defs>
          <path
            d={pathD}
            fill="none"
            stroke={`url(#${gradId})`}
            strokeWidth={8 * (1 - t * 0.45)}
            strokeLinecap="round"
            pathLength={100}
            strokeDasharray={`${t * 100} 120`}
            opacity={0.28}
          />
          <path
            d={pathD}
            fill="none"
            stroke={`url(#${gradId})`}
            strokeWidth={2.4 * (1 - t * 0.3)}
            strokeLinecap="round"
            pathLength={100}
            strokeDasharray={`${t * 100} 120`}
          />
          {t > 0.45 && (
            <g transform={`translate(${tx}, ${ty})`}>
              <circle
                r={12 + (t - 0.45) * 48}
                fill="none"
                stroke={pal.core}
                strokeWidth={1.6 * (1 - t)}
                opacity={(1 - t) * 0.72}
              />
            </g>
          )}
        </g>
      );
    }

    case 'swap': {
      const t = easeOutCubic(p);
      const fade = clamp01(1 - p * 0.9);
      const mx = (sx + tx) * 0.5;
      const my = (sy + ty) * 0.5;
      const gA = `swp-a-${uid}`;
      const gB = `swp-b-${uid}`;
      return (
        <g key={fx.id} opacity={fade}>
          <defs>
            <linearGradient id={gA} x1={sx} y1={sy} x2={tx} y2={ty} gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#81A7A0" stopOpacity="0.08" />
              <stop offset="100%" stopColor="#DFF2EE" stopOpacity="0.85" />
            </linearGradient>
            <linearGradient id={gB} x1={tx} y1={ty} x2={sx} y2={sy} gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#F2B45B" stopOpacity="0.08" />
              <stop offset="100%" stopColor="#FFF0D2" stopOpacity="0.85" />
            </linearGradient>
          </defs>
          <path
            d={`M ${sx} ${sy} Q ${mx} ${my - 40} ${tx} ${ty}`}
            fill="none"
            stroke={`url(#${gA})`}
            strokeWidth={2.6 * (1 - t * 0.35)}
            strokeLinecap="round"
            pathLength={100}
            strokeDasharray={`${t * 100} 115`}
          />
          <path
            d={`M ${tx} ${ty} Q ${mx} ${my + 40} ${sx} ${sy}`}
            fill="none"
            stroke={`url(#${gB})`}
            strokeWidth={2.6 * (1 - t * 0.35)}
            strokeLinecap="round"
            pathLength={100}
            strokeDasharray={`${t * 100} 115`}
          />
        </g>
      );
    }

    case 'equip': {
      const t = easeOutCubic(p);
      const mx = (sx + tx) * 0.5;
      const my = Math.min(sy, ty) - 42;
      const gradId = `eq-grad-${uid}`;
      return (
        <g key={fx.id} opacity={alpha}>
          <defs>
            <linearGradient id={gradId} x1={sx} y1={sy} x2={tx} y2={ty} gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#A85E32" stopOpacity="0.08" />
              <stop offset="70%" stopColor="#F2B45B" stopOpacity="0.72" />
              <stop offset="100%" stopColor="#FFF0D2" stopOpacity="0.95" />
            </linearGradient>
          </defs>
          <path
            d={`M ${sx} ${sy} Q ${mx} ${my} ${tx} ${ty}`}
            fill="none"
            stroke={`url(#${gradId})`}
            strokeWidth={2.5}
            strokeLinecap="round"
            pathLength={100}
            strokeDasharray={`${t * 100} 115`}
          />
          <g transform={`translate(${tx}, ${ty})`}>
            {renderShockwave(`eq-sw-${uid}`, 16 + t * 44, t, '#F2B45B', '#FFF0D2', {
              rimWidth: 1.9,
              bodyOpacity: 0.24,
              innerRipple: false,
            })}
            <rect
              x={-34}
              y={-46}
              width={68}
              height={92}
              rx={4}
              fill="none"
              stroke="#FCE0A8"
              strokeWidth={2 * (1 - t)}
              opacity={1 - t}
            />
          </g>
        </g>
      );
    }

    case 'delta': {
      const rise = easeOutCubic(p) * 34;
      const color =
        fx.deltaTone === 'atk_up'
          ? '#F2B45B'
          : fx.deltaTone === 'pv_up'
          ? '#81A7A0'
          : '#E06D58';
      return (
        <g key={fx.id} transform={`translate(${tx}, ${ty - 14 - rise})`} opacity={alpha}>
          <rect x={-38} y={-14} width={76} height={24} rx={3} fill="rgba(13,14,17,0.9)" stroke={color} strokeWidth={1.2} />
          <text
            x={0}
            y={3}
            textAnchor="middle"
            fill={color}
            fontSize="12"
            fontWeight="700"
            fontFamily="Plus Jakarta Sans, sans-serif"
            style={{ fontVariantNumeric: 'tabular-nums' }}
          >
            {fx.label}
          </text>
        </g>
      );
    }

    case 'streak': {
      const t = easeOutCubic(p);
      const gradId = `stk-grad-${uid}`;
      const hx = sx + (tx - sx) * t;
      const hy = sy + (ty - sy) * t;
      const mx = (sx + tx) * 0.5;
      const my = (sy + ty) * 0.5 - 14;
      return (
        <g key={fx.id} opacity={clamp01(1 - t * 0.92)}>
          <defs>
            <linearGradient id={gradId} x1={sx} y1={sy} x2={hx} y2={hy} gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor={pal.primary} stopOpacity="0" />
              <stop offset="100%" stopColor={pal.core} stopOpacity="0.82" />
            </linearGradient>
          </defs>
          <path
            d={`M ${sx} ${sy} Q ${mx} ${my} ${tx} ${ty}`}
            fill="none"
            stroke={`url(#${gradId})`}
            strokeWidth={2.1 * (1 - t * 0.4)}
            strokeLinecap="round"
            pathLength={100}
            strokeDasharray={`${t * 100} 115`}
          />
        </g>
      );
    }
  }
}
