export type SoundCue =
  | 'click'
  | 'summon'
  | 'hero'
  | 'spell'
  | 'response'
  | 'attack'
  | 'impact'
  | 'destroy'
  | 'move'
  | 'equip'
  | 'pack'
  | 'victory'
  | 'defeat'
  // Shop, physical display box, organic booster & UR collector cues
  | 'box_select'
  | 'box_open'
  | 'booster_pick'
  | 'booster_handle'
  | 'seal_tension'
  | 'seal_tear'
  | 'card_slide'
  | 'card_flip'
  | 'card_new'
  | 'rarity_rare'
  | 'rarity_epic'
  | 'rarity_legendary'
  | 'ur_unlock'
  | 'variant_convert'
  | 'duplicate_convert';

interface CachedBuffers {
  whiteNoise: AudioBuffer;
  pinkNoise: AudioBuffer;
  foilCrinkle: AudioBuffer;
}

export interface AudioDiagnostics {
  bufferBuildCount: number;
  hasContext: boolean;
  enabled: boolean;
  volume: number;
}

const CUE_COOLDOWN_SEC: Partial<Record<SoundCue, number>> = {
  click: 0.025,
  booster_handle: 0.045,
  seal_tension: 0.045,
  card_slide: 0.03,
  card_flip: 0.03,
  duplicate_convert: 0.035,
  card_new: 0.04,
  rarity_rare: 0.045,
  rarity_epic: 0.05,
  rarity_legendary: 0.06,
  ur_unlock: 0.08,
};

/**
 * Deterministic PRNG (Mulberry32) used solely to pre-build natural-sounding
 * reusable noise & foil-crinkle buffers once per AudioContext.
 */
function createBufferRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private outputNode: AudioNode | null = null;
  private masterGain: GainNode | null = null;
  private buffers: CachedBuffers | null = null;
  private bufferBuildCount = 0;
  private enabled = true;
  private volume = 0.45;
  private lastCueTime = new Map<string, number>();
  private lastDragProgress = -1;
  private lastDragTime = -1;

  configure(enabled: boolean, volume: number): void {
    this.enabled = enabled;
    this.volume = Math.max(0, Math.min(1, volume));
    if (this.masterGain && this.ctx) {
      try {
        const target = this.enabled ? this.volume * 0.28 : 0;
        this.masterGain.gain.setValueAtTime(target, this.ctx.currentTime);
      } catch {
        // Ignore transient Web Audio state errors
      }
    }
  }

  getDiagnostics(): AudioDiagnostics {
    return {
      bufferBuildCount: this.bufferBuildCount,
      hasContext: this.ctx !== null,
      enabled: this.enabled,
      volume: this.volume,
    };
  }

  private resolveAudioContextCtor(): (new () => AudioContext) | null {
    const g = globalThis as unknown as {
      window?: {
        AudioContext?: new () => AudioContext;
        webkitAudioContext?: new () => AudioContext;
      };
      AudioContext?: new () => AudioContext;
    };
    return g.window?.AudioContext || g.window?.webkitAudioContext || g.AudioContext || null;
  }

  private ensureContext(): AudioContext | null {
    if (!this.enabled || this.volume <= 0) return null;
    try {
      if (!this.ctx) {
        const AudioCtx = this.resolveAudioContextCtor();
        if (!AudioCtx) return null;
        this.ctx = new AudioCtx();
        this.setupMasterChain(this.ctx);
        this.buffers = this.buildReusableBuffers(this.ctx);
        this.bufferBuildCount += 1;
      }
      if (this.ctx.state === 'suspended' && typeof this.ctx.resume === 'function') {
        void this.ctx.resume().catch(() => {});
      }
      if (this.masterGain) {
        this.masterGain.gain.setValueAtTime(this.volume * 0.28, this.ctx.currentTime);
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  private setupMasterChain(ctx: AudioContext): void {
    const master = ctx.createGain();
    master.gain.setValueAtTime(this.volume * 0.28, ctx.currentTime);
    master.connect(ctx.destination);
    this.masterGain = master;

    if (typeof ctx.createDynamicsCompressor === 'function') {
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.setValueAtTime(-14, ctx.currentTime);
      comp.knee.setValueAtTime(12, ctx.currentTime);
      comp.ratio.setValueAtTime(6, ctx.currentTime);
      comp.attack.setValueAtTime(0.004, ctx.currentTime);
      comp.release.setValueAtTime(0.14, ctx.currentTime);
      comp.connect(master);
      this.outputNode = comp;
    } else {
      this.outputNode = master;
    }
  }

  private buildReusableBuffers(ctx: AudioContext): CachedBuffers {
    const sampleRate = Math.max(8000, ctx.sampleRate || 44100);
    const length = Math.floor(sampleRate * 1.4);
    const rng = createBufferRng(0x5e7a10ca);

    // 1. White noise buffer (broadband air, crisp transients)
    const whiteNoise = ctx.createBuffer(1, length, sampleRate);
    const whiteData = whiteNoise.getChannelData(0);
    for (let i = 0; i < length; i++) {
      whiteData[i] = rng() * 2 - 1;
    }

    // 2. Pink noise buffer (Paul Kellet approximation — warm paper/cardboard/wood friction)
    const pinkNoise = ctx.createBuffer(1, length, sampleRate);
    const pinkData = pinkNoise.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    let b3 = 0;
    let b4 = 0;
    let b5 = 0;
    let b6 = 0;
    for (let i = 0; i < length; i++) {
      const w = rng() * 2 - 1;
      b0 = 0.99886 * b0 + w * 0.0555179;
      b1 = 0.99332 * b1 + w * 0.0750759;
      b2 = 0.96900 * b2 + w * 0.1538520;
      b3 = 0.86650 * b3 + w * 0.3104856;
      b4 = 0.55000 * b4 + w * 0.5329522;
      b5 = -0.7616 * b5 - w * 0.0168980;
      const sample = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.14;
      b6 = w * 0.115926;
      pinkData[i] = Math.max(-1, Math.min(1, sample));
    }

    // 3. Foil crinkle buffer (sparse micro-impulse bursts resembling laminated metallic pouch snaps)
    const foilCrinkle = ctx.createBuffer(1, length, sampleRate);
    const foilData = foilCrinkle.getChannelData(0);
    let env = 0;
    for (let i = 0; i < length; i++) {
      if (rng() < 0.0085) {
        env = Math.min(1, env + 0.35 + rng() * 0.65);
      }
      const grain = (rng() * 2 - 1) * (0.12 + env * 1.15);
      foilData[i] = Math.max(-1, Math.min(1, grain));
      env *= 0.945;
    }

    return { whiteNoise, pinkNoise, foilCrinkle };
  }

  private allowCue(key: string, now: number, minGap: number): boolean {
    if (minGap <= 0) return true;
    const prev = this.lastCueTime.get(key);
    if (prev !== undefined && now >= prev && now - prev < minGap) {
      return false;
    }
    this.lastCueTime.set(key, now);
    return true;
  }

  private connectOutput(ctx: AudioContext, node: AudioNode, pan = 0): void {
    const dest = this.outputNode ?? ctx.destination;
    if (pan !== 0 && typeof ctx.createStereoPanner === 'function') {
      const panner = ctx.createStereoPanner();
      panner.pan.setValueAtTime(Math.max(-1, Math.min(1, pan)), ctx.currentTime);
      node.connect(panner);
      panner.connect(dest);
      return;
    }
    node.connect(dest);
  }

  play(cue: SoundCue): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const cooldown = CUE_COOLDOWN_SEC[cue] ?? 0;
    if (!this.allowCue(cue, now, cooldown)) return;

    const g = 0.85;

    try {
      switch (cue) {
        // ── Existing core duel & UI cues (preserved) ─────────────────────────
        case 'click':
          this.tone(ctx, 'triangle', 320, 210, 0.05, g * 0.35, now);
          break;
        case 'summon':
          this.tone(ctx, 'triangle', 120, 68, 0.22, g * 0.9, now);
          this.tone(ctx, 'sine', 240, 180, 0.14, g * 0.4, now + 0.03);
          break;
        case 'hero':
          this.tone(ctx, 'sawtooth', 85, 55, 0.75, g * 0.65, now);
          this.tone(ctx, 'triangle', 170, 255, 0.55, g * 0.5, now + 0.12);
          this.tone(ctx, 'sine', 340, 510, 0.6, g * 0.35, now + 0.35);
          break;
        case 'spell':
          this.tone(ctx, 'sine', 280, 520, 0.26, g * 0.55, now);
          this.tone(ctx, 'triangle', 420, 310, 0.2, g * 0.3, now + 0.08);
          break;
        case 'response':
          this.tone(ctx, 'triangle', 540, 290, 0.14, g * 0.75, now);
          this.tone(ctx, 'sine', 640, 480, 0.22, g * 0.45, now + 0.07);
          break;
        case 'attack':
          this.tone(ctx, 'sawtooth', 210, 110, 0.15, g * 0.45, now);
          break;
        case 'impact':
          this.tone(ctx, 'triangle', 115, 42, 0.2, g * 1.0, now);
          break;
        case 'destroy':
          this.tone(ctx, 'sawtooth', 140, 48, 0.32, g * 0.7, now);
          this.tone(ctx, 'triangle', 92, 36, 0.3, g * 0.6, now + 0.05);
          break;
        case 'move':
          this.tone(ctx, 'sine', 190, 240, 0.12, g * 0.4, now);
          break;
        case 'equip':
          this.tone(ctx, 'triangle', 440, 660, 0.16, g * 0.5, now);
          break;
        case 'pack':
          this.tone(ctx, 'triangle', 260, 390, 0.2, g * 0.5, now);
          this.tone(ctx, 'sine', 520, 780, 0.35, g * 0.45, now + 0.12);
          break;
        case 'victory':
          [220, 277.18, 329.63, 440].forEach((f, i) => {
            this.tone(ctx, 'triangle', f, f, 0.5, g * 0.45, now + i * 0.11);
          });
          break;
        case 'defeat':
          [220, 196, 174.61, 130.81].forEach((f, i) => {
            this.tone(ctx, 'triangle', f, f * 0.96, 0.55, g * 0.45, now + i * 0.14);
          });
          break;

        // ── Physical Display Box & Booster Shop Cues ─────────────────────────
        case 'box_select':
          // Weighted darkened-wood / brass detent
          this.tone(ctx, 'triangle', 135, 62, 0.11, g * 0.45, now);
          this.tone(ctx, 'sine', 740, 480, 0.045, g * 0.14, now + 0.008);
          this.noiseBurst(ctx, 'pinkNoise', {
            startTime: now,
            duration: 0.075,
            offset: 0.1,
            filterType: 'bandpass',
            startFreq: 520,
            endFreq: 280,
            q: 2.2,
            peakGain: g * 0.26,
          });
          break;

        case 'box_open':
          // Latch click + cardboard/wood friction + articulated lid sweep + hollow knock
          this.tone(ctx, 'triangle', 460, 290, 0.04, g * 0.18, now);
          this.noiseBurst(ctx, 'pinkNoise', {
            startTime: now + 0.02,
            duration: 0.28,
            offset: 0.22,
            filterType: 'bandpass',
            startFreq: 380,
            endFreq: 960,
            q: 1.6,
            peakGain: g * 0.48,
            attack: 0.05,
          });
          this.noiseBurst(ctx, 'whiteNoise', {
            startTime: now + 0.08,
            duration: 0.18,
            offset: 0.4,
            filterType: 'bandpass',
            startFreq: 1400,
            endFreq: 750,
            q: 1.2,
            peakGain: g * 0.14,
            attack: 0.04,
          });
          this.tone(ctx, 'triangle', 105, 58, 0.16, g * 0.52, now + 0.24);
          this.tone(ctx, 'sine', 190, 120, 0.12, g * 0.22, now + 0.25);
          break;

        case 'booster_pick':
          // Flexible laminated foil rustle + sliding film shift
          this.noiseBurst(ctx, 'foilCrinkle', {
            startTime: now,
            duration: 0.2,
            offset: 0.15,
            filterType: 'bandpass',
            startFreq: 2900,
            endFreq: 4200,
            q: 1.4,
            peakGain: g * 0.42,
            attack: 0.015,
          });
          this.noiseBurst(ctx, 'pinkNoise', {
            startTime: now + 0.03,
            duration: 0.15,
            offset: 0.5,
            filterType: 'highpass',
            startFreq: 1100,
            endFreq: 1650,
            q: 0.8,
            peakGain: g * 0.16,
          });
          this.tone(ctx, 'sine', 240, 340, 0.09, g * 0.1, now + 0.02);
          break;

        case 'booster_handle':
          this.triggerCrinkle(ctx, now, 0.55, 0);
          break;

        case 'seal_tension':
          // Taut crimped foil stretching before snap
          this.noiseBurst(ctx, 'foilCrinkle', {
            startTime: now,
            duration: 0.11,
            offset: 0.35,
            filterType: 'bandpass',
            startFreq: 3400,
            endFreq: 5200,
            q: 2.4,
            peakGain: g * 0.28,
            attack: 0.012,
          });
          this.tone(ctx, 'triangle', 190, 260, 0.09, g * 0.08, now);
          break;

        case 'seal_tear':
          // Multi-stage organic laminated foil tear (NOT flat white noise):
          // 1. Brief tension build
          this.noiseBurst(ctx, 'foilCrinkle', {
            startTime: now,
            duration: 0.085,
            offset: 0.08,
            filterType: 'bandpass',
            startFreq: 2600,
            endFreq: 4400,
            q: 2.2,
            peakGain: g * 0.32,
            attack: 0.02,
            pan: -0.25,
          });
          // 2. Crisp notch initial snap
          this.tone(ctx, 'triangle', 1120, 290, 0.032, g * 0.28, now + 0.068, -0.22);
          this.noiseBurst(ctx, 'whiteNoise', {
            startTime: now + 0.068,
            duration: 0.042,
            offset: 0.62,
            filterType: 'highpass',
            startFreq: 3200,
            endFreq: 1900,
            q: 1.0,
            peakGain: g * 0.46,
            attack: 0.002,
            pan: -0.22,
          });
          // 3. Irregular serrated amplitude-modulated broadband rip sweeping L -> R
          [
            { t: 0.095, d: 0.09, f0: 2400, f1: 3900, gain: 0.44, pan: -0.18, off: 0.14 },
            { t: 0.155, d: 0.11, f0: 1950, f1: 3450, gain: 0.56, pan: -0.05, off: 0.48 },
            { t: 0.225, d: 0.085, f0: 2900, f1: 4700, gain: 0.49, pan: 0.1, off: 0.76 },
            { t: 0.285, d: 0.105, f0: 2100, f1: 3600, gain: 0.52, pan: 0.22, off: 0.29 },
          ].forEach((seg) => {
            this.noiseBurst(ctx, 'foilCrinkle', {
              startTime: now + seg.t,
              duration: seg.d,
              offset: seg.off,
              filterType: 'bandpass',
              startFreq: seg.f0,
              endFreq: seg.f1,
              q: 1.5,
              peakGain: g * seg.gain,
              attack: 0.006,
              pan: seg.pan,
            });
            this.noiseBurst(ctx, 'whiteNoise', {
              startTime: now + seg.t + 0.008,
              duration: seg.d * 0.85,
              offset: (seg.off + 0.31) % 0.9,
              filterType: 'highpass',
              startFreq: 1850,
              endFreq: 2600,
              q: 0.9,
              peakGain: g * seg.gain * 0.34,
              attack: 0.008,
              pan: seg.pan,
            });
          });
          // 4. Tension release & backward flap curl
          this.noiseBurst(ctx, 'pinkNoise', {
            startTime: now + 0.36,
            duration: 0.16,
            offset: 0.55,
            filterType: 'bandpass',
            startFreq: 1450,
            endFreq: 540,
            q: 1.1,
            peakGain: g * 0.32,
            attack: 0.012,
            pan: 0.28,
          });
          // 5. Soft resting settle thud
          this.tone(ctx, 'triangle', 128, 62, 0.13, g * 0.26, now + 0.41, 0.08);
          break;

        case 'card_slide':
          this.triggerCardDeal(ctx, now, 1);
          break;

        case 'card_flip':
          // Short crisp cardstock whoosh + tactile snap-in
          this.noiseBurst(ctx, 'pinkNoise', {
            startTime: now,
            duration: 0.14,
            offset: 0.24,
            filterType: 'bandpass',
            startFreq: 720,
            endFreq: 2250,
            q: 1.3,
            peakGain: g * 0.42,
            attack: 0.02,
          });
          this.tone(ctx, 'triangle', 260, 420, 0.065, g * 0.16, now + 0.04);
          this.tone(ctx, 'sine', 180, 95, 0.06, g * 0.22, now + 0.1);
          break;

        case 'card_new':
          // Subtle warm discovery chime
          this.tone(ctx, 'sine', 523.25, 523.25, 0.28, g * 0.22, now);
          this.tone(ctx, 'triangle', 659.25, 659.25, 0.34, g * 0.18, now + 0.065);
          this.tone(ctx, 'sine', 783.99, 783.99, 0.38, g * 0.14, now + 0.13);
          break;

        case 'rarity_rare':
          // Short crystalline shimmer
          this.tone(ctx, 'sine', 587.33, 587.33, 0.32, g * 0.24, now, -0.1);
          this.tone(ctx, 'triangle', 880, 882, 0.38, g * 0.2, now + 0.045, 0.1);
          this.tone(ctx, 'sine', 1174.66, 1174.66, 0.42, g * 0.12, now + 0.095, 0.15);
          break;

        case 'rarity_epic':
          // Deeper harmonic bronze chordal strike
          this.tone(ctx, 'triangle', 146.83, 145, 0.56, g * 0.38, now);
          this.tone(ctx, 'triangle', 220, 220, 0.52, g * 0.28, now + 0.02, -0.16);
          this.tone(ctx, 'sine', 329.63, 329.63, 0.55, g * 0.22, now + 0.055, 0.16);
          this.tone(ctx, 'sine', 523.25, 520, 0.48, g * 0.15, now + 0.09, 0.08);
          this.noiseBurst(ctx, 'whiteNoise', {
            startTime: now,
            duration: 0.09,
            offset: 0.72,
            filterType: 'bandpass',
            startFreq: 2100,
            endFreq: 900,
            q: 1.8,
            peakGain: g * 0.14,
          });
          break;

        case 'rarity_legendary':
          // Rich layered dark-fantasy ceremonial chord swell
          this.tone(ctx, 'sawtooth', 73.42, 73.42, 0.95, g * 0.26, now);
          this.tone(ctx, 'triangle', 146.83, 146.83, 0.92, g * 0.36, now + 0.02, -0.18);
          this.tone(ctx, 'triangle', 220.0, 220.0, 0.88, g * 0.28, now + 0.08, 0.18);
          this.tone(ctx, 'sine', 293.66, 293.66, 0.9, g * 0.24, now + 0.14, -0.1);
          this.tone(ctx, 'sine', 369.99, 369.99, 0.85, g * 0.2, now + 0.21, 0.12);
          this.tone(ctx, 'sine', 587.33, 587.33, 0.95, g * 0.17, now + 0.28, 0.22);
          this.tone(ctx, 'triangle', 880, 884, 0.72, g * 0.11, now + 0.36, -0.2);
          this.noiseBurst(ctx, 'pinkNoise', {
            startTime: now + 0.04,
            duration: 0.52,
            offset: 0.12,
            filterType: 'bandpass',
            startFreq: 420,
            endFreq: 1850,
            q: 1.4,
            peakGain: g * 0.18,
            attack: 0.16,
          });
          break;

        case 'ur_unlock':
          // Exclusive unmistakable signature: ascending crystalline harmonics, metallic bell,
          // L -> R stereo sparkle movement, resolving resonance
          this.tone(ctx, 'triangle', 110, 110, 1.05, g * 0.28, now);
          [
            { f: 440, t: 0.0, pan: -0.35, gain: 0.2, d: 0.55 },
            { f: 554.37, t: 0.075, pan: -0.2, gain: 0.21, d: 0.58 },
            { f: 659.25, t: 0.15, pan: -0.04, gain: 0.22, d: 0.62 },
            { f: 880, t: 0.225, pan: 0.14, gain: 0.22, d: 0.72 },
            { f: 1108.73, t: 0.31, pan: 0.28, gain: 0.18, d: 0.82 },
            { f: 1318.51, t: 0.39, pan: 0.38, gain: 0.16, d: 0.95 },
          ].forEach((n) => {
            this.tone(ctx, 'sine', n.f, n.f * 1.003, n.d, g * n.gain, now + n.t, n.pan);
            this.tone(ctx, 'triangle', n.f * 2, n.f * 1.997, n.d * 0.55, g * n.gain * 0.22, now + n.t + 0.01, -n.pan * 0.5);
          });
          // Metallic bell overtone & resolving shimmer
          this.tone(ctx, 'sine', 1760, 1756, 0.88, g * 0.1, now + 0.44, 0.0);
          this.noiseBurst(ctx, 'foilCrinkle', {
            startTime: now + 0.2,
            duration: 0.55,
            offset: 0.33,
            filterType: 'highpass',
            startFreq: 4200,
            endFreq: 6800,
            q: 1.5,
            peakGain: g * 0.16,
            attack: 0.12,
            pan: 0.18,
          });
          break;

        case 'variant_convert':
          // 20.000 pts unlock ceremony: lift whoosh -> spin pass -> rising metallic sheen -> final lock strike
          this.noiseBurst(ctx, 'pinkNoise', {
            startTime: now,
            duration: 0.32,
            offset: 0.18,
            filterType: 'bandpass',
            startFreq: 340,
            endFreq: 1450,
            q: 1.2,
            peakGain: g * 0.3,
            attack: 0.08,
          });
          // Vertical spin pass
          this.noiseBurst(ctx, 'pinkNoise', {
            startTime: now + 0.42,
            duration: 0.38,
            offset: 0.51,
            filterType: 'bandpass',
            startFreq: 900,
            endFreq: 2600,
            q: 1.6,
            peakGain: g * 0.34,
            attack: 0.08,
            pan: -0.2,
          });
          // Rising metallic sheen
          this.tone(ctx, 'sine', 220, 660, 0.72, g * 0.18, now + 0.36, -0.15);
          this.tone(ctx, 'triangle', 330, 880, 0.68, g * 0.14, now + 0.45, 0.15);
          // Final conversion resonance strike at ~1.12s
          this.tone(ctx, 'triangle', 146.83, 146.83, 0.78, g * 0.34, now + 1.08);
          this.tone(ctx, 'sine', 587.33, 587.33, 0.85, g * 0.24, now + 1.08, -0.2);
          this.tone(ctx, 'sine', 880, 880, 0.9, g * 0.22, now + 1.13, 0.2);
          this.tone(ctx, 'sine', 1318.51, 1318.51, 0.86, g * 0.15, now + 1.19, 0.0);
          this.noiseBurst(ctx, 'foilCrinkle', {
            startTime: now + 1.08,
            duration: 0.38,
            offset: 0.6,
            filterType: 'highpass',
            startFreq: 3800,
            endFreq: 6000,
            q: 1.4,
            peakGain: g * 0.18,
            attack: 0.01,
          });
          break;

        case 'duplicate_convert':
          // Distinct dry metallic fragment / brass token seal conversion (clearly distinct from card_new)
          this.tone(ctx, 'triangle', 980, 740, 0.055, g * 0.22, now, -0.08);
          this.tone(ctx, 'triangle', 1240, 1080, 0.08, g * 0.2, now + 0.065, 0.08);
          this.noiseBurst(ctx, 'whiteNoise', {
            startTime: now + 0.01,
            duration: 0.035,
            offset: 0.82,
            filterType: 'bandpass',
            startFreq: 3600,
            endFreq: 2400,
            q: 3.0,
            peakGain: g * 0.14,
          });
          break;
      }
    } catch {
      // Optional audio must never disrupt gameplay
    }
  }

  /** Subtle intensity- & pan-aware flexible foil crinkle during hover/handling. */
  playBoosterCrinkle(intensity = 0.5, pan = 0): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    if (!this.allowCue('booster_crinkle', now, 0.055)) return;
    try {
      this.triggerCrinkle(ctx, now, Math.max(0.15, Math.min(1, intensity)), pan);
    } catch {
      // Optional audio
    }
  }

  /** Progressive throttled serrated rip ticks while the player drags across the booster seal. */
  playSealDrag(progress: number): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const clamped = Math.max(0, Math.min(1, progress));
    if (
      this.lastDragTime >= 0 &&
      now >= this.lastDragTime &&
      now - this.lastDragTime < 0.042 &&
      Math.abs(clamped - this.lastDragProgress) < 0.08
    ) {
      return;
    }
    this.lastDragTime = now;
    this.lastDragProgress = clamped;
    try {
      const pan = -0.32 + clamped * 0.64;
      const baseFreq = 2200 + clamped * 1900;
      this.noiseBurst(ctx, 'foilCrinkle', {
        startTime: now,
        duration: 0.062,
        offset: (clamped * 0.85) % 0.9,
        filterType: 'bandpass',
        startFreq: baseFreq,
        endFreq: baseFreq + 900,
        q: 1.9,
        peakGain: 0.28 + clamped * 0.18,
        attack: 0.004,
        pan,
      });
      this.tone(ctx, 'triangle', 380 + clamped * 260, 220 + clamped * 140, 0.025, 0.08, now, pan);
    } catch {
      // Optional audio
    }
  }

  /** Stereo-panned cardstock deal whoosh + soft tap with subtle variation per card index (0..3). */
  playCardDeal(index: number): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    if (!this.allowCue(`card_deal_${index}`, now, 0.025)) return;
    try {
      this.triggerCardDeal(ctx, now, index);
    } catch {
      // Optional audio
    }
  }

  private triggerCrinkle(ctx: AudioContext, now: number, intensity: number, pan: number): void {
    this.noiseBurst(ctx, 'foilCrinkle', {
      startTime: now,
      duration: 0.095 + intensity * 0.06,
      offset: ((now * 0.73) % 0.7),
      filterType: 'bandpass',
      startFreq: 2700 + intensity * 1200,
      endFreq: 3800 + intensity * 1000,
      q: 1.8,
      peakGain: 0.16 + intensity * 0.22,
      attack: 0.01,
      pan,
    });
  }

  private triggerCardDeal(ctx: AudioContext, now: number, index: number): void {
    const safeIdx = Math.max(0, Math.min(3, index));
    const pans = [-0.36, -0.12, 0.12, 0.36];
    const pitches = [1.0, 1.06, 1.11, 1.17];
    const offsets = [0.06, 0.29, 0.54, 0.77];
    const pan = pans[safeIdx];
    const pitch = pitches[safeIdx];

    this.noiseBurst(ctx, 'pinkNoise', {
      startTime: now,
      duration: 0.15,
      offset: offsets[safeIdx],
      filterType: 'bandpass',
      startFreq: 680 * pitch,
      endFreq: 1820 * pitch,
      q: 1.25,
      peakGain: 0.36,
      attack: 0.018,
      pan,
    });
    // Soft resting card tap
    this.tone(ctx, 'triangle', 165 * pitch, 82 * pitch, 0.055, 0.16, now + 0.11, pan);
  }

  private noiseBurst(
    ctx: AudioContext,
    kind: keyof CachedBuffers,
    opts: {
      startTime: number;
      duration: number;
      offset?: number;
      filterType: BiquadFilterType;
      startFreq: number;
      endFreq?: number;
      q?: number;
      peakGain: number;
      attack?: number;
      pan?: number;
    }
  ): void {
    if (!this.buffers) return;
    const buffer = this.buffers[kind];
    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = opts.filterType;
    filter.frequency.setValueAtTime(Math.max(40, opts.startFreq), opts.startTime);
    if (opts.endFreq !== undefined && opts.endFreq !== opts.startFreq) {
      filter.frequency.exponentialRampToValueAtTime(
        Math.max(40, opts.endFreq),
        opts.startTime + opts.duration
      );
    }
    if (opts.q !== undefined) {
      filter.Q.setValueAtTime(opts.q, opts.startTime);
    }

    const gain = ctx.createGain();
    const atk = Math.min(opts.attack ?? 0.01, opts.duration * 0.35);
    gain.gain.setValueAtTime(0.0001, opts.startTime);
    gain.gain.linearRampToValueAtTime(Math.max(0.0002, opts.peakGain), opts.startTime + atk);
    gain.gain.exponentialRampToValueAtTime(0.0001, opts.startTime + opts.duration);

    src.connect(filter);
    filter.connect(gain);
    this.connectOutput(ctx, gain, opts.pan ?? 0);

    const maxOffset = Math.max(0, buffer.duration - opts.duration - 0.05);
    const startOffset = Math.min(maxOffset, Math.max(0, opts.offset ?? 0));
    src.start(opts.startTime, startOffset, opts.duration + 0.03);
    src.stop(opts.startTime + opts.duration + 0.03);
  }

  private tone(
    ctx: AudioContext,
    type: OscillatorType,
    startFreq: number,
    endFreq: number,
    duration: number,
    peakGain: number,
    startTime: number,
    pan = 0
  ): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(24, startFreq), startTime);
    if (startFreq !== endFreq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(24, endFreq), startTime + duration);
    }
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(
      Math.max(0.0002, peakGain),
      startTime + Math.min(0.02, duration * 0.25)
    );
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
    osc.connect(gain);
    this.connectOutput(ctx, gain, pan);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
  }
}

export const soundFx = new AudioEngine();
