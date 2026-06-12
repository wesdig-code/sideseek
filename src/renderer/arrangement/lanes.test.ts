import { describe, it, expect } from 'vitest';
import { LANES } from './lanes';

describe('LANES (8 pistes, ordre maquette)', () => {
  it('compte 8 lanes', () => {
    expect(LANES).toHaveLength(8);
  });
  it('ordre et noms conformes à la maquette', () => {
    expect(LANES.map((l) => l.name)).toEqual([
      'KICK', 'SUB BASS', 'RUMBLE', 'CLAP', 'HATS', 'ACID LEAD', 'ATMOS PAD', 'FX / RISER',
    ]);
  });
  it('les lanes aux référencent song.aux par index', () => {
    expect(LANES.find((l) => l.name === 'RUMBLE')!.ref).toEqual({ aux: 0 });
    expect(LANES.find((l) => l.name === 'ATMOS PAD')!.ref).toEqual({ aux: 1 });
    expect(LANES.find((l) => l.name === 'FX / RISER')!.ref).toEqual({ aux: 2 });
  });
});
