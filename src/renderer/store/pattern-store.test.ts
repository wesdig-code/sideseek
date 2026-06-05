import { describe, it, expect, beforeEach } from 'vitest';
import { usePatternStore } from './pattern-store';
import { PatternSchema } from '../../shared/schema';

const reset = () => usePatternStore.getState().reset();

describe('patternStore', () => {
  beforeEach(reset);

  it('démarre sur un pattern valide', () => {
    expect(PatternSchema.safeParse(usePatternStore.getState().pattern).success).toBe(true);
  });
  it('toggleStep inverse une cellule', () => {
    const before = usePatternStore.getState().pattern.tracks[0].steps[1];
    usePatternStore.getState().toggleStep(0, 1);
    expect(usePatternStore.getState().pattern.tracks[0].steps[1]).toBe(!before);
  });
  it('setBpm clampe dans [60,250]', () => {
    usePatternStore.getState().setBpm(999);
    expect(usePatternStore.getState().pattern.bpm).toBe(250);
    usePatternStore.getState().setBpm(10);
    expect(usePatternStore.getState().pattern.bpm).toBe(60);
  });
  it('setNumSteps 16->32 complète les arrays', () => {
    usePatternStore.getState().setNumSteps(32);
    const p = usePatternStore.getState().pattern;
    expect(p.numSteps).toBe(32);
    p.tracks.forEach((t) => {
      expect(t.steps).toHaveLength(32);
      expect(t.velocities).toHaveLength(32);
    });
    expect(PatternSchema.safeParse(p).success).toBe(true);
  });
  it('setNumSteps 32->16 tronque à droite', () => {
    usePatternStore.getState().setNumSteps(32);
    usePatternStore.getState().toggleStep(0, 20);
    usePatternStore.getState().setNumSteps(16);
    expect(usePatternStore.getState().pattern.tracks[0].steps).toHaveLength(16);
  });
  it('setSynthParam met à jour la valeur', () => {
    usePatternStore.getState().setSynthParam(0, 'drive', 0.9);
    expect(usePatternStore.getState().pattern.tracks[0].synthParams.drive).toBe(0.9);
  });
  it('setFilter applique un patch partiel', () => {
    usePatternStore.getState().setFilter(3, { cutoff: 500 });
    expect(usePatternStore.getState().pattern.tracks[3].filter.cutoff).toBe(500);
  });
  it('setSend règle reverb/delay', () => {
    usePatternStore.getState().setSend(1, 'reverb', 0.9);
    expect(usePatternStore.getState().pattern.tracks[1].sends.reverb).toBe(0.9);
  });
  it('setSidechain règle le master', () => {
    usePatternStore.getState().setSidechain(0.33);
    expect(usePatternStore.getState().pattern.master.sidechainAmount).toBe(0.33);
  });
  it('setCurrentStep ne modifie pas le pattern', () => {
    usePatternStore.getState().setCurrentStep(5);
    expect(usePatternStore.getState().currentStep).toBe(5);
    expect(PatternSchema.safeParse(usePatternStore.getState().pattern).success).toBe(true);
  });
});
