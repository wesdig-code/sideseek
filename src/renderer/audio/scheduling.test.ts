import { describe, it, expect } from 'vitest';
import { stepEvents, kickTriggers, leadEventsAt, legatoDurationSteps, songStepEvents, songLeadEventAt, songAuxStepEvents, songAuxClipStart } from './scheduling';
import { INITIAL_PATTERN } from '../store/initial-pattern';
import { makeEmptyLead, STEPS_PER_BAR } from '../../shared/schema';
import { makeEmptySong, makeDefaultAuxClip } from '../../shared/song-schema';

describe('stepEvents', () => {
  it('retourne une entree par piste active au step donne', () => {
    const ev = stepEvents(INITIAL_PATTERN, 0);
    const roles = ev.map((e) => e.role).sort();
    expect(roles).toEqual(['bass', 'hat', 'kick']);
  });
  it('porte la velocite de la piste', () => {
    const ev = stepEvents(INITIAL_PATTERN, 0).find((e) => e.role === 'kick');
    expect(ev?.velocity).toBeCloseTo(0.9);
  });
  it('au step 4 : kick + clap + hat (bass off)', () => {
    const roles = stepEvents(INITIAL_PATTERN, 4).map((e) => e.role).sort();
    expect(roles).toEqual(['clap', 'hat', 'kick']);
  });
});

describe('kickTriggers', () => {
  it('liste les steps ou le kick tape', () => {
    expect(kickTriggers(INITIAL_PATTERN)).toEqual([0, 4, 8, 12]);
  });
});

describe('leadEventsAt', () => {
  it('retourne null si pas de lead', () => {
    expect(leadEventsAt({ ...INITIAL_PATTERN, lead: null }, 0)).toBeNull();
  });
  it('retourne null sur un pas vide', () => {
    const lead = makeEmptyLead(16);
    expect(leadEventsAt({ ...INITIAL_PATTERN, lead }, 0)).toBeNull();
  });
  it("retourne les notes de l'accord + la velocite", () => {
    const lead = makeEmptyLead(16);
    lead.notes[2] = ['C4', 'G4'];
    lead.velocities[2] = 0.6;
    const ev = leadEventsAt({ ...INITIAL_PATTERN, lead }, 2);
    expect(ev).toEqual({ notes: ['C4', 'G4'], velocity: 0.6 });
  });
});

const notesWith = (positions: Record<number, string[]>, len = 16) =>
  Array.from({ length: len }, (_, i) => positions[i] ?? []);

describe('legatoDurationSteps', () => {
  it('counts steps until the next note-bearing step', () => {
    const notes = notesWith({ 0: ['C4'], 8: ['E4'] });
    expect(legatoDurationSteps(notes, 0, 16)).toBe(8);
  });
  it('handles adjacent steps', () => {
    const notes = notesWith({ 0: ['C4'], 1: ['D4'] });
    expect(legatoDurationSteps(notes, 0, 16)).toBe(1);
  });
  it('wraps to the bar end for the last chord', () => {
    const notes = notesWith({ 0: ['C4'], 8: ['E4'] });
    expect(legatoDurationSteps(notes, 8, 16)).toBe(8); // 8 -> wraps to 0
  });
  it('a single chord in the bar holds the whole bar', () => {
    const notes = notesWith({ 4: ['C4'] });
    expect(legatoDurationSteps(notes, 4, 16)).toBe(16);
  });
  it('returns 0 for an empty step', () => {
    expect(legatoDurationSteps(notesWith({}), 3, 16)).toBe(0);
  });
  it('works for 32 steps', () => {
    const notes = notesWith({ 0: ['C4'], 16: ['E4'] }, 32);
    expect(legatoDurationSteps(notes, 0, 32)).toBe(16);
  });
});

describe('leadEventsAt durationSteps', () => {
  const pattern = (legato: boolean) => ({
    numSteps: 16,
    lead: {
      notes: notesWith({ 0: ['C4'], 8: ['E4'] }),
      velocities: Array(16).fill(0.8),
      legato,
    },
  }) as any;

  it('omits durationSteps when legato is off', () => {
    expect(leadEventsAt(pattern(false), 0)?.durationSteps).toBeUndefined();
  });
  it('sets durationSteps when legato is on', () => {
    expect(leadEventsAt(pattern(true), 0)?.durationSteps).toBe(8);
  });
});

describe('songStepEvents', () => {
  it('ne déclenche rien hors d\'un clip', () => {
    const song = makeEmptySong(8, 'hard-techno');
    expect(songStepEvents(song, 0)).toEqual([]);
  });
  it('déclenche la voix sur un pas allumé du clip couvrant', () => {
    const song = makeEmptySong(8, 'hard-techno');
    const steps = Array(16).fill(false); steps[0] = true;
    song.lanes[0].clips.push({ startBar: 2, lengthBars: 1, steps, velocities: Array(16).fill(0.9) });
    const ev = songStepEvents(song, 32); // mesure 2, pas local 0
    expect(ev.map((e) => e.role)).toEqual(['kick']);
    expect(ev[0].velocity).toBeCloseTo(0.9);
    expect(songStepEvents(song, 33)).toEqual([]); // pas local 1, éteint
  });
  it('respecte les frontières : juste après le clip, plus rien', () => {
    const song = makeEmptySong(8, 'hard-techno');
    const steps = Array(16).fill(true);
    song.lanes[0].clips.push({ startBar: 0, lengthBars: 1, steps, velocities: Array(16).fill(0.8) });
    expect(songStepEvents(song, 15).length).toBe(1);
    expect(songStepEvents(song, 16).length).toBe(0);
  });
});

describe('songLeadEventAt', () => {
  it('retourne null hors clip lead', () => {
    expect(songLeadEventAt(makeEmptySong(4, 'hard-techno'), 0)).toBeNull();
  });
  it('retourne les notes au bon pas absolu', () => {
    const song = makeEmptySong(4, 'hard-techno');
    const notes: string[][] = Array.from({ length: 16 }, () => []); notes[3] = ['C4', 'G4'];
    song.lead!.clips.push({ startBar: 1, lengthBars: 1, notes, velocities: Array(16).fill(0.7) });
    const ev = songLeadEventAt(song, 16 + 3);
    expect(ev?.notes).toEqual(['C4', 'G4']);
    expect(ev?.velocity).toBeCloseTo(0.7);
  });

  it('omet durationSteps quand le legato du lead est off (#34)', () => {
    const song = makeEmptySong(4, 'hard-techno');
    song.lead!.legato = false;
    const notes: string[][] = Array.from({ length: 16 }, () => []); notes[0] = ['C4']; notes[8] = ['E4'];
    song.lead!.clips.push({ startBar: 0, lengthBars: 1, notes, velocities: Array(16).fill(0.8) });
    expect(songLeadEventAt(song, 0)?.durationSteps).toBeUndefined();
  });

  it('renseigne durationSteps (intra-clip) quand le legato est on (#34)', () => {
    const song = makeEmptySong(4, 'hard-techno');
    song.lead!.legato = true;
    const notes: string[][] = Array.from({ length: 16 }, () => []); notes[0] = ['C4']; notes[8] = ['E4'];
    song.lead!.clips.push({ startBar: 0, lengthBars: 1, notes, velocities: Array(16).fill(0.8) });
    // tenue de C4 (pas 0) jusqu'au prochain accord (pas 8) → 8 pas.
    expect(songLeadEventAt(song, 0)?.durationSteps).toBe(8);
    // dernier accord (pas 8) : tenu jusqu'à la fin du clip (boucle sur la longueur du clip) → 8 pas.
    expect(songLeadEventAt(song, 8)?.durationSteps).toBe(8);
  });
});

function songWithAuxClips() {
  const s = makeEmptySong();
  s.aux[0].clips = [makeDefaultAuxClip('rumble', 0, s)] as never; // rumble : steps sur chaque temps
  s.aux[1].clips = [makeDefaultAuxClip('pad', 0, s)] as never;    // pad : accord tenu 1 mesure
  s.aux[2].clips = [makeDefaultAuxClip('fx', 0, s)] as never;     // fx : riser 2 mesures
  return s;
}

describe('scheduling aux', () => {
  it('rumble : événement de pas sur le 1er pas (step 0)', () => {
    expect(songAuxStepEvents(songWithAuxClips(), 0).some((e) => e.auxIndex === 0)).toBe(true);
  });
  it('rumble : pas d\'événement sur un pas éteint (step 1)', () => {
    expect(songAuxStepEvents(songWithAuxClips(), 1).some((e) => e.auxIndex === 0)).toBe(false);
  });
  it('pad : démarrage de clip détecté au 1er pas du clip uniquement', () => {
    const s = songWithAuxClips();
    expect(songAuxClipStart(s, 1, 0)).toMatchObject({ kind: 'pad' }); // aux[1], absStep 0
    expect(songAuxClipStart(s, 1, 1)).toBeNull();                      // pas le 1er pas
  });
  it('fx : démarrage de clip → fxKind + durée en pas', () => {
    expect(songAuxClipStart(songWithAuxClips(), 2, 0)).toMatchObject({ kind: 'fx', fxKind: 'riser', lengthSteps: 2 * STEPS_PER_BAR });
  });
});
