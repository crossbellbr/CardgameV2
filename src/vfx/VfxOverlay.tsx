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
    | 'attack'
    | 'impact'
    | 'destroy'
    | 'tie'
    | 'sacrifice'
    | 'move'
    | 'swap'
    | 'equip'
    | 'delta'
    | 'streak';
  rarity: Rarity;
  archetype: Archetype;
  responseVisual: ResponseOutcomeVisual;
  source: Point2D;
  target: Point2D;
  secondary?: Point2D;
  elapsed: number;
  duration: number;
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
  playbackSpeed?: number; // 1 = normal, 1.5 = fast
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

    const [renderEffects, setRenderEffects] = useState<ActiveSvgEffect[]>([]);
    const [canvasActive, setCanvasActive] = useState(false);
    const [particleCount, setParticleCount] = useState(0);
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
      for (let i = 0; i < pool.length; i++) {
        const p = pool[i];
        if (!p.alive) continue;
        const alpha = clamp01(1 - p.life / p.maxLife);
        ctx.save();
        ctx.globalAlpha = alpha * 0.92;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        ctx.strokeStyle = p.color;

        switch (p.shape) {
          case 'spark':
            ctx.lineWidth = Math.max(1.2, p.size * 0.38);
            ctx.beginPath();
            ctx.moveTo(-p.size * 1.9, 0);
            ctx.lineTo(p.size * 1.9, 0);
            ctx.stroke();
            break;
          case 'ember':
            ctx.beginPath();
            ctx.arc(0, 0, p.size * 0.65, 0, Math.PI * 2);
            ctx.fill();
            break;
          case 'ash':
            ctx.fillRect(-p.size * 0.9, -p.size * 0.35, p.size * 1.8, p.size * 0.7);
            break;
          case 'polygon':
            ctx.beginPath();
            ctx.moveTo(0, -p.size);
            ctx.lineTo(p.size * 0.85, -p.size * 0.2);
            ctx.lineTo(p.size * 0.5, p.size * 0.9);
            ctx.lineTo(-p.size * 0.75, p.size * 0.6);
            ctx.lineTo(-p.size * 0.8, -p.size * 0.45);
            ctx.closePath();
            ctx.fill();
            break;
          case 'shard':
            ctx.beginPath();
            ctx.moveTo(-p.size * 1.3, -p.size * 0.45);
            ctx.lineTo(p.size * 1.4, 0);
            ctx.lineTo(-p.size * 0.35, p.size * 0.95);
            ctx.closePath();
            ctx.fill();
            break;
          case 'diamond':
            ctx.beginPath();
            ctx.moveTo(0, -p.size);
            ctx.lineTo(p.size * 0.7, 0);
            ctx.lineTo(0, p.size);
            ctx.lineTo(-p.size * 0.7, 0);
            ctx.closePath();
            ctx.fill();
            break;
          case 'smoke': {
            const grow = 1 + (p.life / p.maxLife) * 1.45;
            ctx.globalAlpha = alpha * 0.36;
            ctx.beginPath();
            ctx.arc(0, 0, p.size * grow, 0, Math.PI * 2);
            ctx.fill();
            break;
          }
        }
        ctx.restore();
      }
    };

    const stopLoopIfIdle = (aliveParticles: number) => {
      if (aliveParticles === 0 && effectsRef.current.length === 0) {
        if (rafRef.current !== null) {
          cancelAnimationFrame(rafRef.current);
          rafRef.current = null;
        }
        drawCanvas();
        setCanvasActive(false);
        setParticleCount(0);
        setRenderEffects([]);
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

      // Update pooled particles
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
      if (dt > 0) {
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

      setParticleCount(aliveParticles);
      setRenderEffects(effectsRef.current.map((e) => ({ ...e })));
      onMetricsRef.current?.({
        canvasActive: true,
        activeParticles: aliveParticles,
        activeEffects: effectsRef.current.length,
        lastDurationMs: lastDurationRef.current,
      });

      rafRef.current = requestAnimationFrame(tick);
    };

    const ensureLoop = () => {
      if (rafRef.current === null) {
        lastFrameRef.current = performance.now();
        setCanvasActive(true);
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
            const hitAngle = Math.atan2(target.y - source.y, target.x - source.x);
            spawnParticles(target.x, target.y, 12, pal.primary, pal.secondary, 'spark', {
              speedMin: 95,
              speedMax: 230,
              gravity: 110,
              lifeMin: 0.18,
              lifeMax: 0.38,
              sizeMin: 2.5,
              sizeMax: 4.8,
              angleMin: hitAngle - 1.05,
              angleMax: hitAngle + 1.05,
            });
            spawnParticles(target.x, target.y, 4, '#2A2D33', pal.secondary, 'smoke', {
              speedMin: 20,
              speedMax: 65,
              gravity: -25,
              lifeMin: 0.28,
              lifeMax: 0.5,
              sizeMin: 6,
              sizeMax: 11,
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
            // Material-authentic breakup per archetype (bounded within MAX_SIMULTANEOUS_PARTICLES = 90)
            if (event.archetype === 'ferruneos') {
              spawnParticles(target.x, target.y, 9, '#5A626A', '#A85E32', 'polygon', {
                speedMin: 70,
                speedMax: 190,
                gravity: 210,
                lifeMin: 0.34,
                lifeMax: 0.58,
                sizeMin: 4.2,
                sizeMax: 7.8,
                spreadX: 22,
                spreadY: 28,
              });
              spawnParticles(target.x, target.y, 8, '#F2B45B', '#E58A43', 'spark', {
                speedMin: 90,
                speedMax: 225,
                gravity: 130,
                lifeMin: 0.24,
                lifeMax: 0.46,
                sizeMin: 2.2,
                sizeMax: 4.4,
                spreadX: 16,
                spreadY: 20,
              });
            } else if (event.archetype === 'vigilia') {
              spawnParticles(target.x, target.y, 9, '#E58A43', '#9E3D2E', 'ember', {
                speedMin: 35,
                speedMax: 135,
                gravity: -95,
                lifeMin: 0.38,
                lifeMax: 0.68,
                sizeMin: 2.5,
                sizeMax: 5,
                spreadX: 24,
                spreadY: 28,
              });
              spawnParticles(target.x, target.y, 6, '#3C363B', '#6A6267', 'smoke', {
                speedMin: 22,
                speedMax: 72,
                gravity: -45,
                lifeMin: 0.42,
                lifeMax: 0.72,
                sizeMin: 8,
                sizeMax: 15,
                spreadX: 20,
                spreadY: 22,
              });
            } else if (event.archetype === 'orun') {
              spawnParticles(target.x, target.y, 10, '#28333B', '#4F5960', 'polygon', {
                speedMin: 55,
                speedMax: 170,
                gravity: 240,
                lifeMin: 0.36,
                lifeMax: 0.62,
                sizeMin: 5,
                sizeMax: 8.5,
                spreadX: 24,
                spreadY: 30,
              });
              spawnParticles(target.x, target.y, 6, '#81A7A0', '#B8D4CE', 'diamond', {
                speedMin: 50,
                speedMax: 145,
                gravity: 40,
                lifeMin: 0.3,
                lifeMax: 0.52,
                sizeMin: 2.8,
                sizeMax: 5.2,
                spreadX: 18,
                spreadY: 22,
              });
            } else {
              spawnParticles(target.x, target.y, 12, '#A8B0B2', '#4D5258', 'shard', {
                speedMin: 60,
                speedMax: 185,
                gravity: 175,
                lifeMin: 0.34,
                lifeMax: 0.56,
                sizeMin: 4,
                sizeMax: 7.5,
                spreadX: 22,
                spreadY: 28,
              });
            }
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
            spawnParticles(source.x, source.y, 9, '#C98A7A', '#565D66', 'polygon', {
              speedMin: 60,
              speedMax: 175,
              gravity: 165,
              lifeMin: 0.34,
              lifeMax: 0.58,
              sizeMin: 4,
              sizeMax: 7.5,
            });
            spawnParticles(target.x, target.y, 10, '#C98A7A', '#6E747D', 'shard', {
              speedMin: 55,
              speedMax: 170,
              gravity: 150,
              lifeMin: 0.35,
              lifeMax: 0.6,
              sizeMin: 4,
              sizeMax: 7.5,
            });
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
        data-particle-count={String(particleCount)}
        className={`pointer-events-none absolute inset-0 overflow-hidden z-40 ${className}`}
        aria-hidden="true"
      >
        {/* Canvas 2D pooled geometric particle plane */}
        <canvas
          ref={canvasRef}
          data-canvas-active={canvasActive ? 'true' : 'false'}
          data-particle-count={String(particleCount)}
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

function renderSvgEffect(fx: ActiveSvgEffect): React.ReactNode {
  const p = clamp01(fx.elapsed / fx.duration);
  const fadeOut = p > 0.68 ? clamp01(1 - (p - 0.68) / 0.32) : 1;
  const fadeIn = p < 0.14 ? clamp01(p / 0.14) : 1;
  const alpha = fadeIn * fadeOut;
  const pal = getArchetypeVfxPalette(fx.archetype);
  const rParams = RARITY_VFX_PARAMS[fx.rarity];
  const { x: tx, y: ty } = fx.target;
  const { x: sx, y: sy } = fx.source;

  switch (fx.kind) {
    // 1. MONSTER SUMMONING SEAL (distinct by archetype + integrated 5-tier rarity layers)
    case 'monster': {
      const scale = 0.52 + easeOutBack(Math.min(1, p * 1.9)) * 0.56;
      const wave2 = p > 0.18 ? easeOutCubic((p - 0.18) / 0.82) : 0;
      const rot = p * (fx.archetype === 'ferruneos' ? 28 : fx.archetype === 'vigilia' ? -36 : 16);
      const rBase = 52;
      return (
        <g key={fx.id} transform={`translate(${tx}, ${ty})`} opacity={alpha}>
          {/* Soft dark vignette contrast plate */}
          <ellipse rx={rBase * scale * 1.05} ry={rBase * scale * 0.85} fill={pal.glow} opacity={0.35 * fadeOut} />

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

          {/* Target impact ripple + rarity finishes */}
          {impactP > 0 && (
            <g transform={`translate(${tx}, ${ty})`}>
              <circle r={16 + impactP * 44} fill="none" stroke={pal.primary} strokeWidth={2.4 * (1 - impactP * 0.6)} opacity={1 - impactP} />
              {fx.rarity !== 'common' && (
                <polygon
                  points="0,-34 34,0 0,34 -34,0"
                  transform={`scale(${0.45 + impactP * 0.85}) rotate(${impactP * 35})`}
                  fill="none"
                  stroke={rParams.ringColor}
                  strokeWidth={1.6}
                  opacity={1 - impactP}
                />
              )}
              {(fx.rarity === 'epic' || fx.rarity === 'legendary') && (
                <circle r={10 + impactP * 64} fill="none" stroke={rParams.secondaryColor} strokeWidth={1.5} strokeDasharray="10 6" opacity={(1 - impactP) * 0.9} />
              )}
              {fx.rarity === 'legendary' && (
                <circle r={4 + impactP * 82} fill="none" stroke="#F2B45B" strokeWidth={1.2} opacity={(1 - impactP) * 0.75} />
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

          {/* Heavy concentric forge ring shockwaves */}
          {shock > 0 && (
            <>
              <circle r={42 + shock * 118} fill="none" stroke="#F2B45B" strokeWidth={4 * (1 - shock)} opacity={1 - shock} />
              <polygon
                points="0,-64 56,-32 56,32 0,64 -56,32 -56,-32"
                transform={`scale(${0.8 + shock * 1.4})`}
                fill="none"
                stroke="#A85E32"
                strokeWidth={2.2 * (1 - shock)}
                opacity={(1 - shock) * 0.9}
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

          {/* Controlled diagonal flame wave */}
          {colP > 0 && (
            <path
              d="M -78 24 C -24 -48, 24 -48, 78 24"
              fill="none"
              stroke="#F2B45B"
              strokeWidth={3 * (1 - colP * 0.4)}
              transform={`scale(${0.7 + colP * 0.9})`}
              opacity={1 - colP * 0.85}
            />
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

          {/* Mineral pressure wave */}
          {waveP > 0 && (
            <polygon
              points="0,-78 68,-38 68,38 0,78 -68,38 -68,-38"
              transform={`scale(${0.9 + waveP * 1.45})`}
              fill="none"
              stroke="#81A7A0"
              strokeWidth={3.2 * (1 - waveP)}
              opacity={1 - waveP}
            />
          )}
        </g>
      );
    }

    // 5. SHARED FUNCTIONAL FEEDBACKS — Archetype-authentic 2D combat craft (Direção Visual §8)
    case 'attack': {
      const t = easeOutCubic(p);
      const dx = tx - sx;
      const dy = ty - sy;
      const dist = Math.max(1, Math.hypot(dx, dy));
      const deg = (Math.atan2(dy, dx) * 180) / Math.PI;
      const fade = p > 0.72 ? clamp01(1 - (p - 0.72) / 0.28) : 1;
      const headDist = dist * t;

      return (
        <g
          key={fx.id}
          transform={`translate(${sx}, ${sy}) rotate(${deg})`}
          opacity={fade}
        >
          {/* Tapered dark-fantasy kinetic slipstream corridor */}
          <polygon
            points={`0,-3 ${headDist},${-11 * (1 - t * 0.25)} ${headDist + 14},0 ${headDist},${11 * (1 - t * 0.25)} 0,3`}
            fill={pal.secondary}
            opacity={0.22 * fade}
          />

          {fx.archetype === 'ferruneos' && (
            <>
              {/* Double-beveled forged cleave arc */}
              <path
                d={`M 0 -4 Q ${dist * 0.48} -24 ${dist} 0`}
                fill="none"
                stroke="#A85E32"
                strokeWidth={5.5 * (1 - p * 0.35)}
                strokeLinecap="round"
                pathLength={100}
                strokeDasharray={`${Math.min(100, t * 115)} 120`}
                opacity={0.75}
              />
              <path
                d={`M 0 -2 Q ${dist * 0.5} -16 ${dist} 0`}
                fill="none"
                stroke="#FCE0A8"
                strokeWidth={2.6 * (1 - p * 0.25)}
                strokeLinecap="round"
                pathLength={100}
                strokeDasharray={`${Math.min(100, t * 110)} 120`}
              />
              <polygon
                points={`${headDist - 22},-8 ${headDist + 10},0 ${headDist - 22},8 ${headDist - 12},0`}
                fill="#F2B45B"
                stroke="#FCE0A8"
                strokeWidth={1}
              />
            </>
          )}

          {fx.archetype === 'vigilia' && (
            <>
              {/* Scorched curving ash-and-ember lash */}
              <path
                d={`M 0 0 C ${dist * 0.3} -28, ${dist * 0.7} 26, ${dist} 0`}
                fill="none"
                stroke="#494047"
                strokeWidth={7 * (1 - p * 0.3)}
                strokeLinecap="round"
                pathLength={100}
                strokeDasharray={`${t * 105} 120`}
                opacity={0.62}
              />
              <path
                d={`M 0 0 C ${dist * 0.32} -22, ${dist * 0.68} 20, ${dist} 0`}
                fill="none"
                stroke="#E58A43"
                strokeWidth={3.1}
                strokeLinecap="round"
                pathLength={100}
                strokeDasharray={`${t * 108} 120`}
              />
              <path
                d={`M ${Math.max(0, headDist - 38)} -7 Q ${headDist - 8} 0 ${headDist + 8} 0 Q ${headDist - 8} 0 ${Math.max(0, headDist - 38)} 7`}
                fill="none"
                stroke="#FCE0A8"
                strokeWidth={1.6}
              />
            </>
          )}

          {fx.archetype === 'orun' && (
            <>
              {/* Heavy monolithic basalt seismic wedge */}
              <path
                d={`M 0 0 L ${dist * 0.34} -6 L ${dist * 0.68} 5 L ${dist} 0`}
                fill="none"
                stroke="#3A474F"
                strokeWidth={8 * (1 - p * 0.3)}
                pathLength={100}
                strokeDasharray={`${t * 105} 120`}
                opacity={0.68}
              />
              <path
                d={`M 0 0 L ${dist * 0.34} -6 L ${dist * 0.68} 5 L ${dist} 0`}
                fill="none"
                stroke="#81A7A0"
                strokeWidth={2.6}
                pathLength={100}
                strokeDasharray={`${t * 105} 120`}
              />
              <polygon
                points={`${headDist - 26},-13 ${headDist + 10},0 ${headDist - 26},13 ${headDist - 18},0`}
                fill="#1D272E"
                stroke="#81A7A0"
                strokeWidth={1.8}
              />
            </>
          )}

          {fx.archetype === 'independent' && (
            <>
              {/* Crisp steel-parchment crescent strike */}
              <path
                d={`M 0 2 Q ${dist * 0.5} -18 ${dist} 0`}
                fill="none"
                stroke="#AEB6B7"
                strokeWidth={4.2 * (1 - p * 0.3)}
                strokeLinecap="round"
                pathLength={100}
                strokeDasharray={`${t * 108} 120`}
              />
              <polygon
                points={`${headDist - 20},-7 ${headDist + 9},0 ${headDist - 20},7 ${headDist - 10},0`}
                fill="#EFE6D2"
              />
            </>
          )}
        </g>
      );
    }

    case 'impact': {
      const t = easeOutCubic(p);
      const tSlow = easeOutCubic(clamp01(p * 1.15));
      const coreFade = p < 0.2 ? 1 : clamp01(1 - (p - 0.2) / 0.65);
      const deg = (Math.atan2(ty - sy, tx - sx) * 180) / Math.PI;
      const gradId = `shock-grad-${fx.id.replace(/[^a-zA-Z0-9_-]/g, '')}`;
      return (
        <g key={fx.id} transform={`translate(${tx}, ${ty})`} opacity={clamp01(1 - t * 0.96)}>
          <defs>
            <radialGradient id={gradId} cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#F4E6CE" stopOpacity={coreFade * 0.42} />
              <stop offset="52%" stopColor={pal.primary} stopOpacity={(1 - t) * 0.22} />
              <stop offset="82%" stopColor={pal.secondary} stopOpacity={(1 - t) * 0.34} />
              <stop offset="100%" stopColor={pal.secondary} stopOpacity="0" />
            </radialGradient>
          </defs>

          {/* Soft atmospheric air-displacement wave */}
          <circle r={16 + t * 56} fill={`url(#${gradId})`} />

          {/* Directional compressed pressure crescent */}
          <g transform={`rotate(${deg})`}>
            <ellipse
              cx={8 + t * 18}
              cy={0}
              rx={Math.max(4, 12 + t * 18)}
              ry={18 + t * 38}
              fill="none"
              stroke="#ECE0CC"
              strokeWidth={2.2 * (1 - t)}
              opacity={(1 - t) * 0.48}
            />
          </g>

          {/* Concentric translucent shockwave ripples (zero cartoon stars/speed lines) */}
          <circle
            r={12 + t * 54}
            fill="none"
            stroke={pal.primary}
            strokeWidth={3.2 * (1 - t)}
            opacity={0.78 * (1 - t)}
          />
          <circle
            r={8 + tSlow * 38}
            fill="none"
            stroke="#F5E6CA"
            strokeWidth={1.6 * (1 - tSlow)}
            opacity={0.62 * (1 - tSlow)}
          />
          <circle
            r={5 + t * 24}
            fill="none"
            stroke={pal.secondary}
            strokeWidth={1.2 * (1 - t)}
            opacity={0.5 * (1 - t)}
          />

          {/* Compact circular impact core */}
          <circle r={11 * coreFade + 2} fill="#F7EAD4" opacity={coreFade * 0.65} />
        </g>
      );
    }

    case 'destroy': {
      const t = easeOutCubic(p);
      const fade = clamp01(1 - t);
      const spread = t * 28;
      return (
        <g key={fx.id} transform={`translate(${tx}, ${ty})`} opacity={fade}>
          {fx.archetype === 'ferruneos' && (
            <>
              {/* Heated riveted steel plates shearing apart */}
              <polygon
                points="-34,-46 -2,-46 -8,-4 -34,6"
                transform={`translate(${-spread * 0.8}, ${-spread * 0.5}) rotate(${-t * 18})`}
                fill="#262E34"
                stroke="#F2B45B"
                strokeWidth={1.8}
              />
              <polygon
                points="4,-46 34,-46 34,-2 8,8"
                transform={`translate(${spread * 0.9}, ${-spread * 0.4}) rotate(${t * 22})`}
                fill="#262E34"
                stroke="#A85E32"
                strokeWidth={1.8}
              />
              <polygon
                points="-34,12 2,2 -6,46 -34,46"
                transform={`translate(${-spread * 0.65}, ${spread * 0.85}) rotate(${t * 14})`}
                fill="#1D2328"
                stroke="#A85E32"
                strokeWidth={1.6}
              />
              <polygon
                points="6,10 34,4 34,46 0,46"
                transform={`translate(${spread * 0.75}, ${spread * 0.8}) rotate(${-t * 16})`}
                fill="#1D2328"
                stroke="#F2B45B"
                strokeWidth={1.6}
              />
              <path
                d="M -32 8 L 32 -6 M -2 -46 L 4 46"
                stroke="#FCE0A8"
                strokeWidth={2.4 * fade}
              />
            </>
          )}

          {fx.archetype === 'vigilia' && (
            <>
              {/* Billowing ash ribbons and scorched card contour */}
              <rect
                x={-34}
                y={-46}
                width={68}
                height={92}
                fill="#1A1517"
                fillOpacity={0.35 * fade}
                stroke="#E58A43"
                strokeWidth={2}
                strokeDasharray="12 8"
                transform={`scale(${1 - t * 0.14})`}
              />
              <path
                d={`M -28 ${32 - t * 52} C -8 ${8 - t * 56}, 12 ${18 - t * 48}, 28 ${-12 - t * 58}`}
                fill="none"
                stroke="#C98A7A"
                strokeWidth={4 * fade}
                strokeLinecap="round"
              />
              <path
                d={`M -18 ${42 - t * 62} C 10 ${14 - t * 60}, -14 ${-10 - t * 68}, 18 ${-38 - t * 64}`}
                fill="none"
                stroke="#E58A43"
                strokeWidth={2.5 * fade}
                strokeLinecap="round"
              />
              <circle r={18 + t * 34} fill="none" stroke="#9E3D2E" strokeWidth={2.2 * fade} strokeDasharray="18 10" />
            </>
          )}

          {fx.archetype === 'orun' && (
            <>
              {/* Cleaved angular obsidian slabs & mineral-teal fault lines */}
              <polygon
                points="-36,-48 6,-48 -14,-6 -36,-14"
                transform={`translate(${-spread * 0.75}, ${-spread * 0.35}) rotate(${-t * 14})`}
                fill="#182026"
                stroke="#81A7A0"
                strokeWidth={1.8}
              />
              <polygon
                points="10,-48 36,-48 36,12 0,2"
                transform={`translate(${spread * 0.85}, ${-spread * 0.2}) rotate(${t * 17})`}
                fill="#182026"
                stroke="#81A7A0"
                strokeWidth={1.8}
              />
              <polygon
                points="-36,-6 4,10 -12,48 -36,48"
                transform={`translate(${-spread * 0.6}, ${spread * 0.95}) rotate(${t * 11})`}
                fill="#12181D"
                stroke="#5A7270"
                strokeWidth={1.6}
              />
              <polygon
                points="8,14 36,18 36,48 -6,48"
                transform={`translate(${spread * 0.65}, ${spread * 1.0}) rotate(${-t * 12})`}
                fill="#12181D"
                stroke="#81A7A0"
                strokeWidth={1.6}
              />
              <path
                d="M -30 -36 L -4 -2 L 32 34 M 24 -40 L -10 12 L -28 42"
                stroke="#B8D8D2"
                strokeWidth={2.2 * fade}
                fill="none"
              />
            </>
          )}

          {fx.archetype === 'independent' && (
            <>
              {/* Sharp slate fracture shards */}
              <polygon
                points="-32,-44 4,-44 -10,0 -32,8"
                transform={`translate(${-spread * 0.8}, ${-spread * 0.45}) rotate(${-t * 20})`}
                fill="#24282E"
                stroke="#D6C9A7"
                strokeWidth={1.6}
              />
              <polygon
                points="8,-44 32,-44 32,4 -4,-2"
                transform={`translate(${spread * 0.8}, ${-spread * 0.35}) rotate(${t * 19})`}
                fill="#24282E"
                stroke="#AEB6B7"
                strokeWidth={1.6}
              />
              <polygon
                points="-30,14 30,10 18,46 -24,46"
                transform={`translate(0, ${spread * 0.9}) rotate(${t * 8})`}
                fill="#1A1D22"
                stroke="#D6C9A7"
                strokeWidth={1.5}
              />
            </>
          )}
        </g>
      );
    }

    case 'tie': {
      const t = easeOutCubic(p);
      const fade = clamp01(1 - t);
      const mx = (sx + tx) * 0.5;
      const my = (sy + ty) * 0.5;
      const spread = t * 20;
      return (
        <g key={fx.id} opacity={fade}>
          {[
            { x: sx, y: sy },
            { x: tx, y: ty },
          ].map((pt, i) => (
            <g key={i} transform={`translate(${pt.x}, ${pt.y})`}>
              <polygon
                points="-32,-42 2,-42 -8,2 -32,10"
                transform={`translate(${-spread}, ${-spread * 0.4}) rotate(${-t * 16})`}
                fill="#231D1E"
                stroke="#C98A7A"
                strokeWidth={1.7}
              />
              <polygon
                points="6,-42 32,-42 32,8 -2,-2"
                transform={`translate(${spread}, ${-spread * 0.3}) rotate(${t * 16})`}
                fill="#231D1E"
                stroke="#E06D58"
                strokeWidth={1.7}
              />
              <polygon
                points="-28,14 28,12 20,42 -22,42"
                transform={`translate(0, ${spread * 0.75})`}
                fill="#1B1718"
                stroke="#C98A7A"
                strokeWidth={1.5}
              />
            </g>
          ))}
          <circle cx={mx} cy={my} r={12 + t * 44} fill="none" stroke="#F2B45B" strokeWidth={2.8 * fade} />
          <line x1={mx - 36 * t} y1={my} x2={mx + 36 * t} y2={my} stroke="#FCE0A8" strokeWidth={2.2 * fade} />
        </g>
      );
    }

    case 'sacrifice': {
      const t = easeOutCubic(p);
      return (
        <g key={fx.id} transform={`translate(${tx}, ${ty})`} opacity={1 - t}>
          <circle r={30 + t * 22} fill="none" stroke="#D6C9A7" strokeWidth={2.2} strokeDasharray="10 6" />
          <path d={`M -20 ${10 - t * 48} L 0 ${-24 - t * 48} L 20 ${10 - t * 48}`} fill="none" stroke="#F2B45B" strokeWidth={2.4} />
        </g>
      );
    }

    case 'move': {
      const t = easeOutCubic(p);
      return (
        <g key={fx.id} opacity={alpha}>
          <line x1={sx} y1={sy} x2={tx} y2={ty} stroke={pal.primary} strokeWidth={3} strokeDasharray="10 6" opacity={0.85} />
          <circle cx={sx + (tx - sx) * t} cy={sy + (ty - sy) * t} r={8} fill="none" stroke={pal.primary} strokeWidth={2.4} />
        </g>
      );
    }

    case 'swap': {
      const t = easeOutCubic(p);
      const mx = (sx + tx) * 0.5;
      const my = (sy + ty) * 0.5;
      return (
        <g key={fx.id} opacity={alpha}>
          <path d={`M ${sx} ${sy} Q ${mx} ${my - 46} ${tx} ${ty}`} fill="none" stroke="#81A7A0" strokeWidth={2.8} pathLength={100} strokeDasharray={`${t * 100} 110`} />
          <path d={`M ${tx} ${ty} Q ${mx} ${my + 46} ${sx} ${sy}`} fill="none" stroke="#F2B45B" strokeWidth={2.8} pathLength={100} strokeDasharray={`${t * 100} 110`} />
        </g>
      );
    }

    case 'equip': {
      const t = easeOutCubic(p);
      const mx = (sx + tx) * 0.5;
      const my = Math.min(sy, ty) - 42;
      return (
        <g key={fx.id} opacity={alpha}>
          <path d={`M ${sx} ${sy} Q ${mx} ${my} ${tx} ${ty}`} fill="none" stroke="#F2B45B" strokeWidth={2.4} pathLength={100} strokeDasharray={`${t * 100} 110`} />
          <rect x={tx - 38} y={ty - 48} width={76} height={96} rx={4} fill="none" stroke="#F2B45B" strokeWidth={2.4} opacity={1 - t} />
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
      return (
        <g key={fx.id} opacity={1 - t}>
          <line x1={sx} y1={sy} x2={sx + (tx - sx) * t} y2={sy + (ty - sy) * t} stroke="#D6C9A7" strokeWidth={2} strokeDasharray="8 6" />
        </g>
      );
    }
  }
}
