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
  | 'defeat';

class AudioEngine {
  private ctx: AudioContext | null = null;
  private enabled = true;
  private volume = 0.45;

  configure(enabled: boolean, volume: number): void {
    this.enabled = enabled;
    this.volume = Math.max(0, Math.min(1, volume));
  }

  private ensureContext(): AudioContext | null {
    if (!this.enabled || this.volume <= 0) return null;
    if (typeof window === 'undefined') return null;
    try {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return null;
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  play(cue: SoundCue): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const gainMaster = this.volume * 0.22;

    try {
      switch (cue) {
        case 'click':
          this.tone(ctx, 'triangle', 320, 210, 0.05, gainMaster * 0.35, now);
          break;
        case 'summon':
          this.tone(ctx, 'triangle', 120, 68, 0.22, gainMaster * 0.9, now);
          this.tone(ctx, 'sine', 240, 180, 0.14, gainMaster * 0.4, now + 0.03);
          break;
        case 'hero':
          this.tone(ctx, 'sawtooth', 85, 55, 0.75, gainMaster * 0.65, now);
          this.tone(ctx, 'triangle', 170, 255, 0.55, gainMaster * 0.5, now + 0.12);
          this.tone(ctx, 'sine', 340, 510, 0.6, gainMaster * 0.35, now + 0.35);
          break;
        case 'spell':
          this.tone(ctx, 'sine', 280, 520, 0.26, gainMaster * 0.55, now);
          this.tone(ctx, 'triangle', 420, 310, 0.2, gainMaster * 0.3, now + 0.08);
          break;
        case 'response':
          this.tone(ctx, 'triangle', 540, 290, 0.14, gainMaster * 0.75, now);
          this.tone(ctx, 'sine', 640, 480, 0.22, gainMaster * 0.45, now + 0.07);
          break;
        case 'attack':
          this.tone(ctx, 'sawtooth', 210, 110, 0.15, gainMaster * 0.45, now);
          break;
        case 'impact':
          this.tone(ctx, 'triangle', 115, 42, 0.2, gainMaster * 1.0, now);
          break;
        case 'destroy':
          this.tone(ctx, 'sawtooth', 140, 48, 0.32, gainMaster * 0.7, now);
          this.tone(ctx, 'triangle', 92, 36, 0.3, gainMaster * 0.6, now + 0.05);
          break;
        case 'move':
          this.tone(ctx, 'sine', 190, 240, 0.12, gainMaster * 0.4, now);
          break;
        case 'equip':
          this.tone(ctx, 'triangle', 440, 660, 0.16, gainMaster * 0.5, now);
          break;
        case 'pack':
          this.tone(ctx, 'triangle', 260, 390, 0.2, gainMaster * 0.5, now);
          this.tone(ctx, 'sine', 520, 780, 0.35, gainMaster * 0.45, now + 0.12);
          break;
        case 'victory':
          [220, 277.18, 329.63, 440].forEach((f, i) => {
            this.tone(ctx, 'triangle', f, f, 0.5, gainMaster * 0.45, now + i * 0.11);
          });
          break;
        case 'defeat':
          [220, 196, 174.61, 130.81].forEach((f, i) => {
            this.tone(ctx, 'triangle', f, f * 0.96, 0.55, gainMaster * 0.45, now + i * 0.14);
          });
          break;
      }
    } catch {
      // Optional audio must never disrupt gameplay
    }
  }

  private tone(
    ctx: AudioContext,
    type: OscillatorType,
    startFreq: number,
    endFreq: number,
    duration: number,
    peakGain: number,
    startTime: number
  ): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(startFreq, startTime);
    if (startFreq !== endFreq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(24, endFreq), startTime + duration);
    }
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(peakGain, startTime + Math.min(0.02, duration * 0.2));
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
  }
}

export const soundFx = new AudioEngine();
