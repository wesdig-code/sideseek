import { describe, it, expect } from 'vitest';
import { stepEvents, kickTriggers, leadEventsAt } from './scheduling';
import { INITIAL_PATTERN } from '../store/initial-pattern';
import { makeEmptyLead } from '../../shared/schema';

describe('stepEvents', () => {
  it('retourne une entrée par piste active au step donné', () => {
    const ev = stepEvents(INITIAL_PATTERN, 0);
    const roles = ev.map((e) => e.role).sort();
    expect(roles).toEqual(['bass', 'hat', 'kick']);
  });
  it('porte la vélocité de la piste', () => {
    const ev = stepEvents(INITIAL_PATTERN, 0).find((e) => e.role === 'kick');
    expect(ev?.velocity).toBeCloseTo(0.9);
  });
  it('au step 4 : kick + clap + hat (bass off)', () => {
    const roles = stepEvents(INITIAL_PATTERN, 4).map((e) => e.role).sort();
    expect(roles).toEqual(['clap', 'hat', 'kick']);
  });
});

describe('kickTriggers', () => {
  it('liste les steps où le kick tape', () => {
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
  it('retourne les notes de l’accord + la vélocité', () => {
    const lead = makeEmptyLead(16);
    lead.notes[2] = ['C4', 'G4'];
    lead.velocities[2] = 0.6;
    const ev = leadEventsAt({ ...INITIAL_PATTERN, lead }, 2);
    expect(ev).toEqual({ notes: ['C4', 'G4'], velocity: 0.6 });
  });
});
