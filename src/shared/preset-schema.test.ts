import { describe, it, expect } from 'vitest';
import { PresetSchema, VoiceSoundSchema, LeadVoiceSoundSchema } from './preset-schema';
import { SYNTH_PARAM_KEYS, type Role } from './schema';
import { INITIAL_PATTERN } from '../renderer/store/initial-pattern';

const voice = (role: Role) => ({
  role,
  synthParams: Object.fromEntries(SYNTH_PARAM_KEYS[role].map((k) => [k, 0.5])),
  level: 0.8,
  filter: { type: 'lp' as const, cutoff: 1000, resonance: 0.3 },
  sends: { reverb: 0.2, delay: 0.1 },
});

const kit = () => ({
  id: 'hard-techno-kit',
  name: 'Industrial Kit',
  subGenre: 'hard-techno',
  category: 'kit' as const,
  voices: { kick: voice('kick'), clap: voice('clap'), hat: voice('hat') },
});

const bass = () => ({
  id: 'hard-techno-bass',
  name: 'Distorted Bass',
  subGenre: 'hard-techno',
  category: 'bass' as const,
  voice: voice('bass'),
});

const pattern = () => ({
  id: 'hard-techno-pattern',
  name: 'Banger 150',
  subGenre: 'hard-techno',
  category: 'pattern' as const,
  pattern: INITIAL_PATTERN,
});

describe('VoiceSoundSchema', () => {
  it('accepte une voix valide', () => {
    expect(VoiceSoundSchema.safeParse(voice('kick')).success).toBe(true);
  });
  it('rejette une clé synthParams inconnue pour le rôle', () => {
    const bad = { ...voice('kick'), synthParams: { cutoff: 0.5 } };
    expect(VoiceSoundSchema.safeParse(bad).success).toBe(false);
  });
  it('rejette une clé synthParams requise manquante', () => {
    const bad = voice('kick');
    delete (bad.synthParams as Record<string, number>).drive;
    expect(VoiceSoundSchema.safeParse(bad).success).toBe(false);
  });
});

describe('PresetSchema', () => {
  it('accepte un kit valide', () => {
    expect(PresetSchema.safeParse(kit()).success).toBe(true);
  });
  it('accepte un bass valide', () => {
    expect(PresetSchema.safeParse(bass()).success).toBe(true);
  });
  it('accepte un pattern valide', () => {
    expect(PresetSchema.safeParse(pattern()).success).toBe(true);
  });
  it('rejette une catégorie inconnue', () => {
    const bad = { ...kit(), category: 'lead' };
    expect(PresetSchema.safeParse(bad).success).toBe(false);
  });
  it('rejette un kit dont une voix a le mauvais rôle', () => {
    const bad = kit();
    bad.voices.kick = voice('clap');
    expect(PresetSchema.safeParse(bad).success).toBe(false);
  });
  it('rejette un bass dont la voix n\'est pas un rôle bass', () => {
    const bad = bass();
    bad.voice = voice('kick');
    expect(PresetSchema.safeParse(bad).success).toBe(false);
  });
  it('rejette un pattern mal formé', () => {
    const bad = pattern();
    (bad.pattern as { bpm: number }).bpm = 9999;
    expect(PresetSchema.safeParse(bad).success).toBe(false);
  });
});

const leadVoice = {
  synthParams: { cutoff: 0.6, reso: 0.4, detune: 0.5, release: 0.3 },
  level: 0.75,
  filter: { type: 'lp', cutoff: 5000, resonance: 0.3 },
  sends: { reverb: 0.3, delay: 0.2 },
};

describe('preset lead', () => {
  it('LeadVoiceSoundSchema accepte une voix lead valide', () => {
    expect(LeadVoiceSoundSchema.safeParse(leadVoice).success).toBe(true);
  });
  it('rejette une clé synthParams hors LEAD_PARAM_KEYS', () => {
    expect(LeadVoiceSoundSchema.safeParse({ ...leadVoice, synthParams: { ...leadVoice.synthParams, x: 0.5 } }).success).toBe(false);
  });
  it('rejette une clé synthParams requise manquante', () => {
    const { release, ...partial } = leadVoice.synthParams;
    expect(LeadVoiceSoundSchema.safeParse({ ...leadVoice, synthParams: partial }).success).toBe(false);
  });
  it('PresetSchema accepte un preset category lead', () => {
    const preset = { id: 'trance-lead', name: 'Supersaw', subGenre: 'trance', category: 'lead', voice: leadVoice };
    expect(PresetSchema.safeParse(preset).success).toBe(true);
  });
});
