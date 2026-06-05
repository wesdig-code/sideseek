import { describe, it, expect } from 'vitest';
import { stepEvents, kickTriggers } from './scheduling';
import { INITIAL_PATTERN } from '../store/initial-pattern';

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
