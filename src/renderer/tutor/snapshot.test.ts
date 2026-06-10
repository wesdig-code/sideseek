import { describe, it, expect } from 'vitest';
import { serializeSnapshot } from './snapshot';
import { INITIAL_PATTERN } from '../store/initial-pattern';
import { makeEmptyLead } from '../../shared/schema';

describe('serializeSnapshot', () => {
  it('inclut bpm, numSteps, sous-genre et les 4 rôles', () => {
    const s = serializeSnapshot(INITIAL_PATTERN);
    expect(s).toContain(`${INITIAL_PATTERN.bpm} BPM`);
    expect(s).toContain(`${INITIAL_PATTERN.numSteps} pas`);
    expect(s).toContain(INITIAL_PATTERN.subGenre);
    for (const role of ['kick', 'clap', 'hat', 'bass']) expect(s).toContain(role);
  });

  it('représente les pas actifs de façon compacte', () => {
    const s = serializeSnapshot(INITIAL_PATTERN);
    expect(s).toMatch(/[x.]{16,}/);
  });

  it('inclut un résumé du lead quand présent (gamme + pas + params)', () => {
    const lead = makeEmptyLead(16);
    lead.notes[0] = ['C4', 'G4'];
    lead.key = { root: 'A', scale: 'minor' };
    const txt = serializeSnapshot({ ...INITIAL_PATTERN, lead });
    expect(txt).toContain('lead');
    expect(txt).toContain('A minor');
    expect(txt).toContain('C4');
    expect(txt).toContain('filtre');
    expect(txt).toContain('rev=');
    expect(txt).toContain('dly=');
  });

  it('mentionne l\'absence de lead quand null', () => {
    const txt = serializeSnapshot({ ...INITIAL_PATTERN, lead: null });
    expect(txt).toContain('lead: aucun');
  });

  it('inclut le voiceType du lead', () => {
    const lead = makeEmptyLead(16);
    lead.voiceType = 'fmPiano';
    lead.synthParams = { cutoff: 0.5, brightness: 0.5, bell: 0.5, release: 0.5 };
    const txt = serializeSnapshot({ ...INITIAL_PATTERN, lead });
    expect(txt).toContain('fmPiano');
  });

  it('inclut le voiceType de chaque piste', () => {
    const s = serializeSnapshot(INITIAL_PATTERN);
    expect(s).toContain('909'); // kick par défaut
    const p = {
      ...INITIAL_PATTERN,
      tracks: INITIAL_PATTERN.tracks.map((t, i) =>
        i === 0 ? { ...t, voiceType: '808', synthParams: { tune: 0.5, decay: 0.5, sub: 0.5, drive: 0.5 } } : t,
      ),
    } as typeof INITIAL_PATTERN;
    expect(serializeSnapshot(p)).toContain('808');
  });
});
