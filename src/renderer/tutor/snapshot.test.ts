import { describe, it, expect } from 'vitest';
import { serializeSnapshot } from './snapshot';
import { INITIAL_PATTERN } from '../store/initial-pattern';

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
});
