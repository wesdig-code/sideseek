import { describe, it, expect } from 'vitest';
import { clipHeights } from './clip-wave';

describe('clipHeights', () => {
  it('produit une hauteur par pas (n = steps.length)', () => {
    const steps = [true, false, true, false];
    const h = clipHeights(steps, [0.9, 0, 0.5, 0]);
    expect(h).toHaveLength(4);
  });
  it('pas allumé → hauteur ∝ vélocité ; pas éteint → minimum', () => {
    const h = clipHeights([true, false], [1, 0]);
    expect(h[0]).toBeGreaterThan(h[1]);
    expect(h[1]).toBeGreaterThanOrEqual(0.06);
    expect(h[0]).toBeLessThanOrEqual(1);
  });
});
