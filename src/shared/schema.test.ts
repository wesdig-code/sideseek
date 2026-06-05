import { describe, it, expect } from 'vitest';
import { PatternSchema, TrackSchema, SYNTH_PARAM_KEYS, makeEmptyTrack } from './schema';
import { INITIAL_PATTERN } from '../renderer/store/initial-pattern';

const validTrack = (role: 'kick' | 'clap' | 'hat' | 'bass') => ({
  role,
  steps: Array(16).fill(false),
  velocities: Array(16).fill(0.8),
  synthParams: Object.fromEntries(SYNTH_PARAM_KEYS[role].map((k) => [k, 0.5])),
  level: 0.8,
  filter: { type: 'off' as const, cutoff: 1000, resonance: 0.2 },
  sends: { reverb: 0.2, delay: 0.1 },
});

const validPattern = {
  bpm: 150,
  swing: 0.26,
  numSteps: 16 as const,
  subGenre: 'hard-techno',
  tracks: [validTrack('kick'), validTrack('clap'), validTrack('hat'), validTrack('bass')],
  master: {
    sidechainAmount: 0.7,
    sidechainRelease: 120,
    reverbBus: { size: 0.4, decay: 2.1, mix: 0.28 },
    delayBus: { time: '3/8', feedback: 0.45, mix: 0.3 },
    level: 0.78,
  },
};

describe('PatternSchema', () => {
  it('accepte un pattern valide', () => {
    expect(PatternSchema.safeParse(validPattern).success).toBe(true);
  });
  it('rejette des steps de longueur != numSteps', () => {
    const bad = structuredClone(validPattern);
    bad.tracks[0].steps = Array(8).fill(false);
    expect(PatternSchema.safeParse(bad).success).toBe(false);
  });
  it('rejette un ordre de rôles incorrect', () => {
    const bad = structuredClone(validPattern);
    bad.tracks[0].role = 'bass';
    expect(PatternSchema.safeParse(bad).success).toBe(false);
  });
  it('rejette une clé synthParams inconnue pour le rôle', () => {
    const bad = structuredClone(validPattern);
    bad.tracks[0].synthParams = { cutoff: 0.5 };
    expect(PatternSchema.safeParse(bad).success).toBe(false);
  });
  it('rejette un bpm hors borne', () => {
    const bad = structuredClone(validPattern);
    bad.bpm = 300;
    expect(PatternSchema.safeParse(bad).success).toBe(false);
  });
  it('makeEmptyTrack produit une piste valide de la bonne longueur', () => {
    const t = makeEmptyTrack('hat', 32);
    expect(t.steps).toHaveLength(32);
    expect(t.role).toBe('hat');
    expect(TrackSchema.safeParse(t).success).toBe(true);
  });
});

describe('INITIAL_PATTERN', () => {
  it('est un pattern valide', () => {
    const res = PatternSchema.safeParse(INITIAL_PATTERN);
    expect(res.success).toBe(true);
  });
  it('fait 16 pas sur les 4 pistes', () => {
    expect(INITIAL_PATTERN.numSteps).toBe(16);
    INITIAL_PATTERN.tracks.forEach((t) => expect(t.steps).toHaveLength(16));
  });
});
