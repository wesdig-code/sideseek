import { describe, it, expect } from 'vitest';
import { useMeterStore } from './meter-store';

describe('useMeterStore', () => {
  it('initialise 8 lanes et le master à 0', () => {
    const s = useMeterStore.getState();
    expect(s.lanes).toHaveLength(8);
    expect(s.lanes.every((v) => v === 0)).toBe(true);
    expect(s.master).toBe(0);
  });

  it('setLevels met à jour les niveaux des lanes et du master', () => {
    const lanes = [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8];
    useMeterStore.getState().setLevels(lanes, 0.9);
    const s = useMeterStore.getState();
    expect(s.lanes).toEqual(lanes);
    expect(s.master).toBe(0.9);
  });
});
