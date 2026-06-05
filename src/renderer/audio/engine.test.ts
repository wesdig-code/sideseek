import { describe, it, expect, vi, beforeEach } from 'vitest';

const seqInstances: any[] = [];
vi.mock('tone', () => {
  const nodeBase = () => ({ connect: vi.fn().mockReturnThis(), dispose: vi.fn(), chain: vi.fn() });
  class Sequence {
    callback: any; events: any; subdivision: any;
    constructor(cb: any, events: any, subdivision: any) {
      this.callback = cb; this.events = events; this.subdivision = subdivision;
      seqInstances.push(this);
    }
    start = vi.fn().mockReturnThis();
    stop = vi.fn().mockReturnThis();
    dispose = vi.fn();
  }
  class Gain {
    connect = vi.fn().mockReturnThis(); dispose = vi.fn(); chain = vi.fn();
    gain = { value: 1, cancelScheduledValues: vi.fn(), setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn() };
  }
  class Filter {
    connect = vi.fn().mockReturnThis(); dispose = vi.fn(); chain = vi.fn();
    frequency = { value: 0 }; Q = { value: 0 }; type = 'lowpass';
  }
  class Panner {
    connect = vi.fn().mockReturnThis(); dispose = vi.fn(); chain = vi.fn();
    pan = { value: 0 };
  }
  class Reverb {
    connect = vi.fn().mockReturnThis(); dispose = vi.fn(); chain = vi.fn();
    wet = { value: 0 };
    // Writable props used by FIX A; Tone.Reverb triggers async IR regen on set (fire-and-forget).
    decay = 2.1;
    preDelay = 0;
  }
  class PingPongDelay {
    connect = vi.fn().mockReturnThis(); dispose = vi.fn(); chain = vi.fn();
    wet = { value: 0 }; feedback = { value: 0 };
    // delayTime.value used by FIX B; Tone Time Param accepts notation strings at runtime.
    delayTime = { value: '' };
  }
  class Distortion {
    connect = vi.fn().mockReturnThis(); dispose = vi.fn(); chain = vi.fn();
  }
  class MembraneSynth {
    connect = vi.fn().mockReturnThis(); dispose = vi.fn(); chain = vi.fn();
    set = vi.fn(); triggerAttackRelease = vi.fn();
    oscillator = { frequency: { value: 0 } };
    envelope = { decay: 0 }; octaves = 6;
  }
  class NoiseSynth {
    connect = vi.fn().mockReturnThis(); dispose = vi.fn(); chain = vi.fn();
    triggerAttackRelease = vi.fn();
    envelope = { decay: 0 };
  }
  class MonoSynth {
    connect = vi.fn().mockReturnThis(); dispose = vi.fn(); chain = vi.fn();
    triggerAttackRelease = vi.fn();
    filter = { Q: { value: 0 } };
    filterEnvelope = { baseFrequency: 0, octaves: 0 };
    portamento = 0;
  }
  const Transport = { bpm: { value: 120 }, swing: 0, swingSubdivision: '16n', start: vi.fn(), stop: vi.fn(), position: 0 };
  return {
    Sequence,
    getTransport: () => Transport,
    Transport,
    start: vi.fn().mockResolvedValue(undefined),
    getDestination: () => nodeBase(),
    Distortion,
    MembraneSynth,
    NoiseSynth,
    MonoSynth,
    Filter,
    Panner,
    Reverb,
    PingPongDelay,
    Gain,
  };
});

import { AudioEngine } from './engine';
import { INITIAL_PATTERN } from '../store/initial-pattern';

beforeEach(() => { seqInstances.length = 0; });

describe('AudioEngine', () => {
  it('applique le bpm du pattern au transport', async () => {
    const Tone = await import('tone');
    const engine = new AudioEngine();
    await engine.start();
    engine.applyPattern(INITIAL_PATTERN);
    expect((Tone as any).Transport.bpm.value).toBe(150);
  });

  it('crée une Sequence de longueur numSteps', async () => {
    const engine = new AudioEngine();
    await engine.start();
    engine.applyPattern(INITIAL_PATTERN);
    expect(seqInstances.at(-1).events).toHaveLength(16);
  });
});
