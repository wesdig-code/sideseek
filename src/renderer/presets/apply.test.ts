import { describe, it, expect, beforeEach } from 'vitest';
import { applyPreset } from './apply';
import { usePatternStore } from '../store/pattern-store';
import { SYNTH_PARAM_KEYS, type Role } from '../../shared/schema';
import type { LoadedPreset, Preset } from '../../shared/preset-schema';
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

  it('kit → enregistre l’id du kit comme preset sélectionné des 3 pistes drum', () => {
    const kit: Preset = {
      id: 'k',
      name: 'Kit',
      subGenre: 'hard-techno',
      category: 'kit',
      voices: { kick: voice('kick', 0.11), clap: voice('clap', 0.22), hat: voice('hat', 0.33) },
    };
    applyPreset(kit);
    const sel = usePatternStore.getState().selectedPreset;
    expect(sel.kick).toBe('k');
    expect(sel.clap).toBe('k');
    expect(sel.hat).toBe('k');
    expect(sel.bass).toBeNull();
  });

  it('bass → enregistre l’id du preset bass comme sélection de la piste bass', () => {
    const bass: Preset = {
      id: 'b',
      name: 'Bass',
      subGenre: 'hard-techno',
      category: 'bass',
      voice: voice('bass', 0.44),
    };
    applyPreset(bass);
    expect(usePatternStore.getState().selectedPreset.bass).toBe('b');
  });

  it('pattern sans catalogue → réinitialise la sélection (aucun preset à retrouver)', () => {
    usePatternStore.getState().applyVoiceSound('bass', voice('bass', 0.5), 'b-prev');
    const next = structuredClone(INITIAL_PATTERN);
    const preset: Preset = { id: 'p', name: 'Pattern', subGenre: 'drum-and-bass', category: 'pattern', pattern: next };
    applyPreset(preset);
    expect(usePatternStore.getState().selectedPreset).toEqual({ kick: null, clap: null, hat: null, bass: null });
  });

  it('pattern → retrouve kit + bass du même sous-genre dans le catalogue et les sélectionne', () => {
    const kit: Preset = {
      id: 'tk', name: 'Trance Kit', subGenre: 'trance', category: 'kit',
      voices: { kick: voice('kick', 0.1), clap: voice('clap', 0.2), hat: voice('hat', 0.3) },
    };
    const bass: Preset = { id: 'tb', name: 'Trance Bass', subGenre: 'trance', category: 'bass', voice: voice('bass', 0.4) };
    const next = structuredClone(INITIAL_PATTERN);
    const pat: Preset = { id: 'tp', name: 'Trance Pattern', subGenre: 'trance', category: 'pattern', pattern: next };
    // catalogue avec un autre sous-genre pour vérifier que le filtre subGenre fonctionne
    const otherKit: Preset = {
      id: 'hk', name: 'HT Kit', subGenre: 'hard-techno', category: 'kit',
      voices: { kick: voice('kick', 0.9), clap: voice('clap', 0.9), hat: voice('hat', 0.9) },
    };
    const catalog: LoadedPreset[] = [kit, bass, pat, otherKit].map((preset) => ({ preset, source: 'shipped' as const }));
    applyPreset(pat, catalog);
    expect(usePatternStore.getState().selectedPreset).toEqual({ kick: 'tk', clap: 'tk', hat: 'tk', bass: 'tb' });
  });

  it('pattern d’un sous-genre sans kit/bass → sélection à null', () => {
    const next = structuredClone(INITIAL_PATTERN);
    const pat: Preset = { id: 'xp', name: 'X Pattern', subGenre: 'gabber', category: 'pattern', pattern: next };
    const catalog: LoadedPreset[] = [
      { preset: { id: 'tk', name: 'Trance Kit', subGenre: 'trance', category: 'kit', voices: { kick: voice('kick', 0.1), clap: voice('clap', 0.2), hat: voice('hat', 0.3) } }, source: 'shipped' },
    ];
    applyPreset(pat, catalog);
    expect(usePatternStore.getState().selectedPreset).toEqual({ kick: null, clap: null, hat: null, bass: null });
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

  it('progression → écrit les notes/key dans le lead, préserve le timbre', () => {
    usePatternStore.getState().setLeadVoiceType('soft');
    const prog: Preset = {
      id: 'pr', name: 'Prog', subGenre: 'trance', category: 'progression', numSteps: 16,
      notes: Array.from({ length: 16 }, (_, i) => (i % 4 === 0 ? ['A3', 'C4', 'E4'] : [])),
      velocities: Array(16).fill(0.8),
      key: { root: 'A', scale: 'minor' },
    };
    applyPreset(prog);
    const lead = usePatternStore.getState().pattern.lead!;
    expect(lead.notes[0]).toEqual(['A3', 'C4', 'E4']);
    expect(lead.key).toEqual({ root: 'A', scale: 'minor' });
    expect(lead.voiceType).toBe('soft'); // timbre préservé
  });

  it("progression incompatible (numSteps) → n'altère pas le lead", () => {
    usePatternStore.getState().reset();
    // pattern initial = 16 pas (INITIAL_PATTERN embarque déjà un lead) ; prog 32 → no-op.
    const before = usePatternStore.getState().pattern.lead;
    const prog: Preset = {
      id: 'pr32', name: 'Prog32', subGenre: 'drum-and-bass', category: 'progression', numSteps: 32,
      notes: Array.from({ length: 32 }, () => []),
      velocities: Array(32).fill(0.8),
      key: { root: 'D', scale: 'minor' },
    };
    applyPreset(prog);
    expect(usePatternStore.getState().pattern.lead).toBe(before); // référence inchangée
  });

  it('applyPreset lead applique le son et préserve notes/velocities/key', () => {
    usePatternStore.getState().reset();
    usePatternStore.getState().setLeadNote(0, 'C4', true);
    usePatternStore.getState().setLeadKey('A', 'minor');
    const before = usePatternStore.getState().pattern.lead!.notes[0];
    applyPreset({
      id: 'trance-lead', name: 'Supersaw', subGenre: 'trance', category: 'lead',
      voice: { voiceType: 'supersaw', synthParams: { cutoff: 0.9, reso: 0.2, detune: 0.8, release: 0.5 }, level: 0.7, filter: { type: 'lp', cutoff: 6000, resonance: 0.2 }, sends: { reverb: 0.4, delay: 0.2 } },
    } as any);
    const lead = usePatternStore.getState().pattern.lead!;
    expect(lead.synthParams.cutoff).toBe(0.9);
    expect(lead.notes[0]).toEqual(before); // rythme/notes préservés
    expect(lead.key).toEqual({ root: 'A', scale: 'minor' });
    expect(lead.voiceType).toBe('supersaw');
    expect(usePatternStore.getState().selectedLeadPreset).toBe('trance-lead');
  });
});
