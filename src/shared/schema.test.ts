import { describe, it, expect } from 'vitest';
import { PatternSchema, TrackSchema, SYNTH_PARAM_KEYS, makeEmptyTrack, LeadTrackSchema, makeEmptyLead, LEAD_PARAM_KEYS, trackVoiceType, trackParamKeys, LEAD_VOICE_TYPES } from './schema';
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

describe('LeadTrackSchema', () => {
  const base = makeEmptyLead(16);

  it('makeEmptyLead produit un lead valide de longueur numSteps', () => {
    expect(LeadTrackSchema.safeParse(base).success).toBe(true);
    expect(base.notes).toHaveLength(16);
    expect(base.velocities).toHaveLength(16);
    expect(Object.keys(base.synthParams).sort()).toEqual([...LEAD_PARAM_KEYS.supersaw].sort());
  });

  it('makeEmptyLead a un voiceType supersaw par défaut', () => {
    expect(base.voiceType).toBe('supersaw');
  });

  it('applique voiceType supersaw par défaut quand absent (rétro-compat)', () => {
    const { voiceType, ...withoutType } = base;
    const parsed = LeadTrackSchema.parse(withoutType);
    expect(parsed.voiceType).toBe('supersaw');
  });

  it('accepte un lead fmPiano avec ses clés de params', () => {
    const fm = {
      ...base,
      voiceType: 'fmPiano' as const,
      synthParams: { cutoff: 0.5, brightness: 0.5, bell: 0.5, release: 0.5 },
    };
    expect(LeadTrackSchema.safeParse(fm).success).toBe(true);
  });

  it('rejette des clés supersaw sur un lead fmPiano', () => {
    const bad = {
      ...base,
      voiceType: 'fmPiano' as const,
      synthParams: { cutoff: 0.5, reso: 0.5, detune: 0.5, release: 0.5 },
    };
    expect(LeadTrackSchema.safeParse(bad).success).toBe(false);
  });

  it('rejette notes/velocities de longueurs différentes', () => {
    const bad = { ...base, velocities: base.velocities.slice(0, 8) };
    expect(LeadTrackSchema.safeParse(bad).success).toBe(false);
  });

  it('rejette une hauteur invalide', () => {
    const bad = { ...base, notes: base.notes.map((c, i) => (i === 0 ? ['H9'] : c)) };
    expect(LeadTrackSchema.safeParse(bad).success).toBe(false);
  });

  it('accepte un accord (plusieurs notes sur un pas)', () => {
    const ok = { ...base, notes: base.notes.map((c, i) => (i === 0 ? ['C4', 'D#4', 'G4'] : c)) };
    expect(LeadTrackSchema.safeParse(ok).success).toBe(true);
  });

  it('rejette une clé synthParams inconnue', () => {
    const bad = { ...base, synthParams: { ...base.synthParams, wobble: 0.5 } };
    expect(LeadTrackSchema.safeParse(bad).success).toBe(false);
  });
});

describe('Pattern.lead', () => {
  it('un pattern sans clé lead reste valide (rétro-compat) et lead vaut null', () => {
    const { lead, ...rest } = INITIAL_PATTERN as typeof INITIAL_PATTERN & { lead: unknown };
    const parsed = PatternSchema.parse(rest);
    expect(parsed.lead).toBeNull();
  });

  it('accepte un pattern avec lead complet', () => {
    const p = { ...INITIAL_PATTERN, lead: makeEmptyLead(16) };
    expect(PatternSchema.safeParse(p).success).toBe(true);
  });

  it('rejette un lead dont notes.length ≠ numSteps', () => {
    const p = { ...INITIAL_PATTERN, lead: makeEmptyLead(32) }; // pattern 16 pas
    expect(PatternSchema.safeParse(p).success).toBe(false);
  });
});

describe('timbre acid303', () => {
  it('acid303 est un type de lead avec ses 4 clés de params', () => {
    expect(LEAD_VOICE_TYPES).toContain('acid303');
    expect(LEAD_PARAM_KEYS.acid303).toEqual(['cutoff', 'reso', 'env', 'decay']);
  });
});

describe('LeadTrackSchema legato', () => {
  const base = {
    notes: Array.from({ length: 16 }, () => [] as string[]),
    velocities: Array(16).fill(0.8),
    key: { root: 'C', scale: 'minor' },
    voiceType: 'supersaw',
    synthParams: { cutoff: 0.5, reso: 0.5, detune: 0.5, release: 0.5 },
    level: 0.7,
    filter: { type: 'lp', cutoff: 4000, resonance: 0.2 },
    sends: { reverb: 0.2, delay: 0.1 },
  };

  it('defaults legato to false when absent', () => {
    expect(LeadTrackSchema.parse(base).legato).toBe(false);
  });

  it('preserves legato true', () => {
    expect(LeadTrackSchema.parse({ ...base, legato: true }).legato).toBe(true);
  });
});

describe('Track voiceType', () => {
  const baseKick = {
    role: 'kick' as const,
    steps: Array(16).fill(false),
    velocities: Array(16).fill(0.8),
    synthParams: { tune: 0.5, decay: 0.5, punch: 0.5, drive: 0.5 },
    level: 0.8,
    filter: { type: 'lp' as const, cutoff: 20000, resonance: 0.1 },
    sends: { reverb: 0, delay: 0 },
  };

  it('trackVoiceType defaults to the first type of the role', () => {
    expect(trackVoiceType({ role: 'kick' })).toBe('909');
    expect(trackVoiceType({ role: 'bass' })).toBe('sub');
    expect(trackVoiceType({ role: 'kick', voiceType: '808' })).toBe('808');
  });

  it('trackParamKeys returns per-engine keys, default keys match SYNTH_PARAM_KEYS', () => {
    expect(trackParamKeys('kick', '909')).toEqual(['tune', 'decay', 'punch', 'drive']);
    expect(trackParamKeys('kick', '808')).toEqual(['tune', 'decay', 'sub', 'drive']);
    expect(trackParamKeys('bass', 'reese')).toEqual(['cutoff', 'reso', 'detune', 'env']);
  });

  it('a track without voiceType is valid (back-compat)', () => {
    expect(TrackSchema.safeParse(baseKick).success).toBe(true);
  });

  it('accepts a valid voiceType with matching synthParams keys', () => {
    const k808 = { ...baseKick, voiceType: '808', synthParams: { tune: 0.5, decay: 0.5, sub: 0.5, drive: 0.5 } };
    expect(TrackSchema.safeParse(k808).success).toBe(true);
  });

  it('rejects a voiceType not allowed for the role', () => {
    expect(TrackSchema.safeParse({ ...baseKick, voiceType: 'reese' }).success).toBe(false);
  });

  it('rejects synthParams keys that do not match the voiceType', () => {
    const bad = { ...baseKick, voiceType: '808' }; // still has punch, missing sub
    expect(TrackSchema.safeParse(bad).success).toBe(false);
  });
});
