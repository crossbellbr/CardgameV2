import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { AudioEngine, SoundCue } from './audio';

interface StartedNodeRecord {
  kind: 'osc' | 'buffer';
  startTime: number;
  stopTime: number | null;
}

function createMockAudioContextClass() {
  const startedNodes: StartedNodeRecord[] = [];
  let createdCount = 0;

  class MockParam {
    value = 0;
    setValueAtTime(v: number) {
      this.value = v;
    }
    linearRampToValueAtTime(v: number) {
      this.value = v;
    }
    exponentialRampToValueAtTime(v: number) {
      this.value = v;
    }
  }

  class MockNode {
    connect() {}
  }

  class MockGainNode extends MockNode {
    gain = new MockParam();
  }

  class MockCompressorNode extends MockNode {
    threshold = new MockParam();
    knee = new MockParam();
    ratio = new MockParam();
    attack = new MockParam();
    release = new MockParam();
  }

  class MockFilterNode extends MockNode {
    type: BiquadFilterType = 'lowpass';
    frequency = new MockParam();
    Q = new MockParam();
  }

  class MockPannerNode extends MockNode {
    pan = new MockParam();
  }

  class MockOscillatorNode extends MockNode {
    type: OscillatorType = 'sine';
    frequency = new MockParam();
    private rec: StartedNodeRecord | null = null;
    start(when = 0) {
      this.rec = { kind: 'osc', startTime: when, stopTime: null };
      startedNodes.push(this.rec);
    }
    stop(when = 0) {
      if (this.rec) this.rec.stopTime = when;
    }
  }

  class MockBufferSourceNode extends MockNode {
    buffer: AudioBuffer | null = null;
    private rec: StartedNodeRecord | null = null;
    start(when = 0) {
      this.rec = { kind: 'buffer', startTime: when, stopTime: null };
      startedNodes.push(this.rec);
    }
    stop(when = 0) {
      if (this.rec) this.rec.stopTime = when;
    }
  }

  class MockAudioBuffer {
    readonly length: number;
    readonly sampleRate: number;
    readonly duration: number;
    private channel: Float32Array;
    constructor(length: number, sampleRate: number) {
      this.length = length;
      this.sampleRate = sampleRate;
      this.duration = length / sampleRate;
      this.channel = new Float32Array(length);
    }
    getChannelData() {
      return this.channel;
    }
  }

  class MockAudioContext {
    sampleRate = 24000;
    currentTime = 1.0;
    state: AudioContextState = 'running';
    destination = new MockNode();
    constructor() {
      createdCount += 1;
    }
    resume() {
      return Promise.resolve();
    }
    createGain() {
      return new MockGainNode();
    }
    createDynamicsCompressor() {
      return new MockCompressorNode();
    }
    createBiquadFilter() {
      return new MockFilterNode();
    }
    createStereoPanner() {
      return new MockPannerNode();
    }
    createOscillator() {
      return new MockOscillatorNode();
    }
    createBufferSource() {
      return new MockBufferSourceNode();
    }
    createBuffer(_channels: number, length: number, sampleRate: number) {
      return new MockAudioBuffer(length, sampleRate);
    }
  }

  return {
    MockAudioContext,
    startedNodes,
    getCreatedCount: () => createdCount,
  };
}

const ALL_CUES: SoundCue[] = [
  'click',
  'summon',
  'hero',
  'spell',
  'response',
  'attack',
  'impact',
  'destroy',
  'move',
  'equip',
  'pack',
  'victory',
  'defeat',
  'box_select',
  'box_open',
  'booster_pick',
  'booster_handle',
  'seal_tension',
  'seal_tear',
  'card_slide',
  'card_flip',
  'card_new',
  'rarity_rare',
  'rarity_epic',
  'rarity_legendary',
  'ur_unlock',
  'variant_convert',
  'duplicate_convert',
];

describe('Procedural Web Audio Engine (§13)', () => {
  it('never creates AudioContext or emits sound when muted or volume is 0', () => {
    const mock = createMockAudioContextClass();
    const g = globalThis as unknown as { AudioContext?: unknown };
    const prev = g.AudioContext;
    g.AudioContext = mock.MockAudioContext;
    try {
      const engine = new AudioEngine();
      engine.configure(false, 0.8);
      engine.play('seal_tear');
      engine.playBoosterCrinkle(0.5);
      engine.playSealDrag(0.5);
      engine.playCardDeal(0);
      assert.equal(mock.getCreatedCount(), 0);
      assert.equal(mock.startedNodes.length, 0);

      engine.configure(true, 0);
      engine.play('ur_unlock');
      assert.equal(mock.getCreatedCount(), 0);
      assert.equal(mock.startedNodes.length, 0);
    } finally {
      g.AudioContext = prev;
    }
  });

  it('plays every SoundCue and helper, reuses cached buffers once, and stops every node finitely', () => {
    const mock = createMockAudioContextClass();
    const g = globalThis as unknown as { AudioContext?: unknown };
    const prev = g.AudioContext;
    g.AudioContext = mock.MockAudioContext;
    try {
      const engine = new AudioEngine();
      engine.configure(true, 0.45);

      for (const cue of ALL_CUES) {
        assert.doesNotThrow(() => engine.play(cue), `Cue ${cue} threw unexpectedly`);
      }

      engine.configure(true, 1.0);
      engine.playBoosterCrinkle(0.7, -0.2);
      engine.playSealDrag(0.2);
      engine.playSealDrag(0.55);
      engine.playSealDrag(0.9);
      for (let i = 0; i < 4; i++) {
        engine.playCardDeal(i);
      }

      const diag = engine.getDiagnostics();
      assert.equal(diag.hasContext, true);
      assert.equal(diag.bufferBuildCount, 1, 'Noise & foil buffers must be built ONCE and reused');
      assert.equal(mock.getCreatedCount(), 1, 'Only one AudioContext should be instantiated');
      assert.ok(mock.startedNodes.length > ALL_CUES.length, 'Expected multi-layered audio nodes');

      for (const rec of mock.startedNodes) {
        assert.ok(
          rec.stopTime !== null && Number.isFinite(rec.stopTime) && rec.stopTime > rec.startTime,
          `Every ${rec.kind} node must receive an explicit finite stop() after start()`
        );
      }
    } finally {
      g.AudioContext = prev;
    }
  });
});
