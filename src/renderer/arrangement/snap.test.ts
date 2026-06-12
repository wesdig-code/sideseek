import { describe, it, expect } from 'vitest';
import { snapToGrid } from './snap';

describe('snapToGrid', () => {
  it('snap 1 = arrondi à la mesure', () => {
    expect(snapToGrid(2.4, 1)).toBe(2);
    expect(snapToGrid(2.6, 1)).toBe(3);
  });
  it('snap 2 = multiples de 2 mesures', () => {
    expect(snapToGrid(3, 2)).toBe(4);
    expect(snapToGrid(2.9, 2)).toBe(2);
  });
  it('snap 4 = multiples de 4 mesures', () => {
    expect(snapToGrid(5, 4)).toBe(4);
    expect(snapToGrid(7, 4)).toBe(8);
  });
});
