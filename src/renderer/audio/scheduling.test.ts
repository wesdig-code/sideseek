import { describe, it, expect } from 'vitest';
import { stepEvents, kickTriggers, leadEventsAt, legatoDurationSteps } from './scheduling';
import { INITIAL_PATTERN } from '../store/initial-pattern';
import { makeEmptyLead } from '../../shared/schema';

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
