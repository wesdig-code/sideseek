import { describe, it, expect, vi, beforeEach } from 'vitest';

const seqInstances: any[] = [];
const gainInstances: any[] = [];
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
    constructor() { gainInstances.push(this); }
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
    now: () => 0,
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

beforeEach(() => { seqInstances.length = 0; gainInstances.length = 0; });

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

  it('stop() coupe le master pour tuer les queues FX (pas d\'écho résiduel)', async () => {
    const engine = new AudioEngine();
    await engine.start();
    // gainInstances[0] = master (1er Gain construit dans build()).
    const master = gainInstances[0];
    engine.stop();
    expect(master.gain.linearRampToValueAtTime).toHaveBeenCalledWith(0, expect.any(Number));
  });

  it('mute une piste → son gain de piste est forcé à 0', async () => {
    const engine = new AudioEngine();
    await engine.start();
    const muted = {
      ...INITIAL_PATTERN,
      tracks: INITIAL_PATTERN.tracks.map((t, i) => (i === 0 ? { ...t, muted: true } : t)),
    } as typeof INITIAL_PATTERN;
    engine.applyPattern(muted);
    // Ordre de construction des Gain : master[0], duck[1], puis par piste (gain, sendRev, sendDly).
    // Le gain de la piste kick est donc gainInstances[2].
    expect(gainInstances[2].gain.value).toBe(0);
  });

  it('master rétabli au niveau du pattern en lecture', async () => {
    const engine = new AudioEngine();
    await engine.start();
    const master = gainInstances[0];
    engine.applyPattern(INITIAL_PATTERN);
    expect(master.gain.setValueAtTime).toHaveBeenCalledWith(INITIAL_PATTERN.master.level, expect.any(Number));
  });
});
