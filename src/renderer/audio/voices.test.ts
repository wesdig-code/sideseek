import { describe, it, expect, vi, beforeEach } from 'vitest';

const polyInstances: any[] = [];
vi.mock('tone', () => {
  class Filter {
    connect = vi.fn().mockReturnThis(); dispose = vi.fn();
    frequency = { value: 0 }; Q = { value: 0 }; type = 'lowpass';
  }
  class Synth {}
  class FMSynth {}
  class PolySynth {
    connect = vi.fn().mockReturnThis(); dispose = vi.fn(); set = vi.fn();
    triggerAttackRelease = vi.fn();
    voiceClass: any;
    constructor(voiceClass: any, _opts?: any) { this.voiceClass = voiceClass; polyInstances.push(this); }
  }
  return { Filter, Synth, FMSynth, PolySynth, Distortion: class {}, MembraneSynth: class {}, NoiseSynth: class {}, MonoSynth: class {}, Panner: class {} };
});

import { createLeadVoice } from './voices';

beforeEach(() => { polyInstances.length = 0; });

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
