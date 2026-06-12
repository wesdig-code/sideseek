import { describe, it, expect, vi, beforeEach } from 'vitest';

const polyInstances: any[] = [];
const metalInstances: any[] = [];

// Stub AudioParam-like object with scheduling methods
const makeAudioParam = (initial = 0) => ({
  value: initial,
  cancelScheduledValues: vi.fn().mockReturnThis(),
  setValueAtTime: vi.fn().mockReturnThis(),
  linearRampToValueAtTime: vi.fn().mockReturnThis(),
  exponentialRampToValueAtTime: vi.fn().mockReturnThis(),
});

vi.mock('tone', () => {
  class Filter {
    connect = vi.fn().mockReturnThis(); dispose = vi.fn();
    frequency = makeAudioParam(0); Q = { value: 0 }; type = 'lowpass';
  }
  class Gain {
    connect = vi.fn().mockReturnThis(); dispose = vi.fn();
    gain = makeAudioParam(1);
  }
  class Panner { connect = vi.fn().mockReturnThis(); dispose = vi.fn(); pan = { value: 0 }; }
  class Distortion { connect = vi.fn().mockReturnThis(); dispose = vi.fn(); distortion = 0; }
  class MembraneSynth { connect = vi.fn().mockReturnThis(); dispose = vi.fn(); triggerAttackRelease = vi.fn(); envelope = { decay: 0 }; octaves = 6; pitchDecay = 0.05; }
  class NoiseSynth { connect = vi.fn().mockReturnThis(); dispose = vi.fn(); triggerAttackRelease = vi.fn(); envelope = { decay: 0 }; }
  class Noise { connect = vi.fn().mockReturnThis(); dispose = vi.fn(); start = vi.fn().mockReturnThis(); stop = vi.fn().mockReturnThis(); }
  class MonoSynth { connect = vi.fn().mockReturnThis(); dispose = vi.fn(); set = vi.fn(); triggerAttackRelease = vi.fn(); filter = { Q: { value: 0 } }; filterEnvelope = { baseFrequency: 0, octaves: 0, decay: 0 }; envelope = { decay: 0 }; portamento = 0; }
  class MetalSynth { connect = vi.fn().mockReturnThis(); dispose = vi.fn(); triggerAttackRelease = vi.fn(); frequency = { value: 0 }; envelope = { decay: 0 }; constructor() { metalInstances.push(this); } }
  class Synth { connect = vi.fn().mockReturnThis(); dispose = vi.fn(); triggerAttackRelease = vi.fn(); portamento = 0; envelope = { decay: 0 }; }
  class FMSynth { connect = vi.fn().mockReturnThis(); dispose = vi.fn(); }
  class PolySynth {
    connect = vi.fn().mockReturnThis(); dispose = vi.fn(); set = vi.fn();
    triggerAttackRelease = vi.fn();
    voiceClass: any;
    constructor(voiceClass?: any, ..._args: any[]) { this.voiceClass = voiceClass; polyInstances.push(this); }
  }
  const Frequency = vi.fn((_val: any, _unit?: string) => ({ toNote: vi.fn().mockReturnValue('C1') }));
  return { Filter, Gain, Panner, Distortion, MembraneSynth, NoiseSynth, Noise, MonoSynth, MetalSynth, Synth, FMSynth, PolySynth, Frequency };
});

import { createLeadVoice, createVoice, createRumble, createPad, createFx } from './voices';
import { ROLES, TRACK_VOICE_TYPES, trackParamKeys } from '../../shared/schema';
import { AUX_PARAM_KEYS } from '../../shared/song-schema';

beforeEach(() => { polyInstances.length = 0; metalInstances.length = 0; });

describe('createLeadVoice', () => {
  it('supersaw construit un PolySynth(Synth)', async () => {
    const Tone = await import('tone');
    createLeadVoice('supersaw');
    expect(polyInstances.at(-1).voiceClass).toBe((Tone as any).Synth);
  });

  it('fmPiano construit un PolySynth(FMSynth)', async () => {
    const Tone = await import('tone');
    createLeadVoice('fmPiano');
    expect(polyInstances.at(-1).voiceClass).toBe((Tone as any).FMSynth);
  });

  it('soft construit un PolySynth(Synth)', async () => {
    const Tone = await import('tone');
    createLeadVoice('soft');
    expect(polyInstances.at(-1).voiceClass).toBe((Tone as any).Synth);
  });

  it('setParam ne jette pas pour les clés du timbre', () => {
    const fm = createLeadVoice('fmPiano');
    expect(() => {
      fm.setParam('cutoff', 0.5); fm.setParam('brightness', 0.5);
      fm.setParam('bell', 0.5); fm.setParam('release', 0.5);
    }).not.toThrow();
  });

  it('expose une sortie connectable et un dispose', () => {
    const v = createLeadVoice('soft');
    expect(v.out).toBeDefined();
    expect(() => v.dispose()).not.toThrow();
  });
});

describe('LeadVoice triggerChord duration', () => {
  it('uses the per-voice default duration when none is passed', () => {
    const v = createLeadVoice('supersaw');
    v.triggerChord(['C4'], 0, 0.8);
    const synth = polyInstances.at(-1);
    expect(synth.triggerAttackRelease).toHaveBeenCalledWith(['C4'], '16n', 0, 0.8);
  });

  it('forwards an explicit duration', () => {
    const v = createLeadVoice('supersaw');
    v.triggerChord(['C4'], 0, 0.8, 1.5);
    const synth = polyInstances.at(-1);
    expect(synth.triggerAttackRelease).toHaveBeenCalledWith(['C4'], 1.5, 0, 0.8);
  });
});

it('createLeadVoice(acid303) accepte ses clés de params et se dispose', () => {
  const v = createLeadVoice('acid303');
  expect(() => {
    for (const k of ['cutoff', 'reso', 'env', 'decay']) v.setParam(k, 0.5);
  }).not.toThrow();
  expect(() => v.dispose()).not.toThrow();
});

describe('createVoice factory (defaults)', () => {
  it('builds the default engine for each role and exposes the Voice interface', () => {
    for (const role of ROLES) {
      const v = createVoice(role);
      expect(v.out).toBeDefined();
      expect(typeof v.trigger).toBe('function');
      expect(typeof v.setParam).toBe('function');
      expect(() => v.dispose()).not.toThrow();
    }
  });

  it('accepts an explicit default voiceType', () => {
    for (const role of ROLES) {
      const def = TRACK_VOICE_TYPES[role][0];
      const v = createVoice(role, def);
      expect(() => trackParamKeys(role, def).forEach((k) => v.setParam(k, 0.5))).not.toThrow();
      v.dispose();
    }
  });
});

describe('createVoice alternatives', () => {
  const alts: Array<[any, string]> = [['kick', '808'], ['clap', 'snare'], ['hat', 'metallic'], ['bass', 'reese']];
  it('builds each alternative engine and setParam handles its keys', () => {
    for (const [role, type] of alts) {
      const v = createVoice(role, type);
      expect(v.out).toBeDefined();
      expect(() => trackParamKeys(role, type).forEach((k) => v.setParam(k, 0.7))).not.toThrow();
      expect(() => v.trigger(0, 0.8)).not.toThrow();
      expect(() => v.dispose()).not.toThrow();
    }
  });

  it('hat metallic construit un MetalSynth (pas la voix closed)', () => {
    metalInstances.length = 0;
    createVoice('hat', 'metallic');
    expect(metalInstances.length).toBe(1);
    metalInstances.length = 0;
    createVoice('hat'); // closed → pas de MetalSynth
    expect(metalInstances.length).toBe(0);
  });
});

it('createRumble accepte ses params et se dispose', () => {
  const v = createRumble();
  expect(() => { for (const k of AUX_PARAM_KEYS.rumble) v.setParam(k, 0.5); }).not.toThrow();
  expect(() => v.dispose()).not.toThrow();
});

it('createPad accepte ses params, joue un accord et se dispose', () => {
  const v = createPad();
  expect(() => { for (const k of AUX_PARAM_KEYS.pad) v.setParam(k, 0.5); }).not.toThrow();
  expect(() => v.triggerChord(['C3', 'D#3', 'G3'], 0, 0.7, '1m')).not.toThrow();
  expect(() => v.dispose()).not.toThrow();
});

it('createFx accepte ses params, déclenche chaque fxKind et se dispose', () => {
  const v = createFx();
  expect(() => { for (const k of AUX_PARAM_KEYS.fx) v.setParam(k, 0.5); }).not.toThrow();
  for (const kind of ['riser', 'impact', 'downlifter'] as const)
    expect(() => v.triggerFx(kind, 0, 0.8, 1.5)).not.toThrow();
  expect(() => v.dispose()).not.toThrow();
});
