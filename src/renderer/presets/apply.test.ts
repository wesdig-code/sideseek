import { describe, it, expect, beforeEach } from 'vitest';
import { applyPreset } from './apply';
import { usePatternStore } from '../store/pattern-store';
import { SYNTH_PARAM_KEYS, type Role } from '../../shared/schema';
import type { Preset } from '../../shared/preset-schema';
import { INITIAL_PATTERN } from '../store/initial-pattern';

const voice = (role: Role, level: number) => ({
  role,
  synthParams: Object.fromEntries(SYNTH_PARAM_KEYS[role].map((k) => [k, level])),
  level,
  filter: { type: 'lp' as const, cutoff: 1000, resonance: 0.3 },
  sends: { reverb: 0.2, delay: 0.1 },
});

describe('applyPreset', () => {
  beforeEach(() => usePatternStore.getState().reset());

  it('kit → applique les 3 voix drum aux bons rôles, préserve le rythme', () => {
    const kickSteps = usePatternStore.getState().pattern.tracks[0].steps;
    const kit: Preset = {
      id: 'k',
      name: 'Kit',
      subGenre: 'hard-techno',
      category: 'kit',
      voices: { kick: voice('kick', 0.11), clap: voice('clap', 0.22), hat: voice('hat', 0.33) },
    };
    applyPreset(kit);
    const tracks = usePatternStore.getState().pattern.tracks;
    expect(tracks.find((t) => t.role === 'kick')!.level).toBe(0.11);
    expect(tracks.find((t) => t.role === 'clap')!.level).toBe(0.22);
    expect(tracks.find((t) => t.role === 'hat')!.level).toBe(0.33);
    // basse non touchée par un kit
    expect(tracks.find((t) => t.role === 'bass')!.level).toBe(INITIAL_PATTERN.tracks[3].level);
    // rythme du kick préservé
    expect(tracks[0].steps).toBe(kickSteps);
  });

  it('bass → applique la voix sur la piste bass uniquement', () => {
    const bass: Preset = {
      id: 'b',
      name: 'Bass',
      subGenre: 'hard-techno',
      category: 'bass',
      voice: voice('bass', 0.44),
    };
    applyPreset(bass);
    const tracks = usePatternStore.getState().pattern.tracks;
    expect(tracks.find((t) => t.role === 'bass')!.level).toBe(0.44);
    expect(tracks.find((t) => t.role === 'kick')!.level).toBe(INITIAL_PATTERN.tracks[0].level);
  });

  it('pattern → remplace le pattern complet', () => {
    const next = structuredClone(INITIAL_PATTERN);
    next.bpm = 174;
    const preset: Preset = {
      id: 'p',
      name: 'Pattern',
      subGenre: 'drum-and-bass',
      category: 'pattern',
      pattern: next,
    };
    applyPreset(preset);
    expect(usePatternStore.getState().pattern.bpm).toBe(174);
  });
});
