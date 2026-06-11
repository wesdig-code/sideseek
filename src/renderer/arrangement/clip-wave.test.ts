import { describe, it, expect } from 'vitest';
import { clipHeights, leadClipHeights } from './clip-wave';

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
  it('un pas allumé à vélocité 1 atteint le plafond (1)', () => {
    expect(clipHeights([true], [1])[0]).toBeCloseTo(1);
  });
});

describe('leadClipHeights', () => {
  it('produit une hauteur par cellule (n = notes.length)', () => {
    const notes = [['C3'], [], ['E3', 'G3'], []];
    const h = leadClipHeights(notes, [0.8, 0, 0.9, 0]);
    expect(h).toHaveLength(notes.length);
  });
  it('cellule avec notes → hauteur > cellule vide', () => {
    const h = leadClipHeights([['C3'], []], [0.9, 0]);
    expect(h[0]).toBeGreaterThan(h[1]);
  });
  it('hauteurs bornées ≤ 1', () => {
    const h = leadClipHeights([['C3'], ['E3']], [1, 1]);
    for (const v of h) expect(v).toBeLessThanOrEqual(1);
  });
});
