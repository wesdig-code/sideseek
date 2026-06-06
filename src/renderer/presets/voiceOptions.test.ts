import { describe, it, expect } from 'vitest';
import { voiceOptionsForRole } from './voiceOptions';
import { SYNTH_PARAM_KEYS } from '../../shared/schema';
import type { Role } from '../../shared/schema';
import type { LoadedPreset, VoiceSound } from '../../shared/preset-schema';
import { INITIAL_PATTERN } from '../store/initial-pattern';

const voice = (role: Role): VoiceSound => ({
  role,
  synthParams: Object.fromEntries(SYNTH_PARAM_KEYS[role].map((k) => [k, 0.5])),
  level: 0.8,
  filter: { type: 'off', cutoff: 1000, resonance: 0.2 },
  sends: { reverb: 0, delay: 0 },
});

const kit: LoadedPreset = {
  source: 'shipped',
  preset: {
    id: 'k1', name: 'Hard Kit', subGenre: 'hard-techno', category: 'kit',
    voices: { kick: voice('kick'), clap: voice('clap'), hat: voice('hat') },
  },
};
const bass: LoadedPreset = {
  source: 'shipped',
  preset: { id: 'b1', name: 'Acid Bass', subGenre: 'hard-techno', category: 'bass', voice: voice('bass') },
};
const patt: LoadedPreset = {
  source: 'user',
  preset: { id: 'p1', name: 'Full Pattern', subGenre: 'forest', category: 'pattern', pattern: INITIAL_PATTERN },
};
const all = [kit, bass, patt];

describe('voiceOptionsForRole', () => {
  it('kick/clap/hat → les kits, avec la voix du rôle correspondant', () => {
    for (const role of ['kick', 'clap', 'hat'] as const) {
      const opts = voiceOptionsForRole(all, role);
      expect(opts.map((o) => o.id)).toEqual(['k1']);
      expect(opts[0].name).toBe('Hard Kit');
      expect(opts[0].voice.role).toBe(role);
    }
  });

  it('bass → les presets bass', () => {
    const opts = voiceOptionsForRole(all, 'bass');
    expect(opts.map((o) => o.id)).toEqual(['b1']);
    expect(opts[0].voice.role).toBe('bass');
  });

  it('ignore les presets pattern (pas de voix isolée)', () => {
    const ids = ['kick', 'clap', 'hat', 'bass'].flatMap((r) =>
      voiceOptionsForRole(all, r as Role).map((o) => o.id),
    );
    expect(ids).not.toContain('p1');
  });

  it('catalogue vide → aucune option', () => {
    expect(voiceOptionsForRole([], 'kick')).toEqual([]);
  });
});
