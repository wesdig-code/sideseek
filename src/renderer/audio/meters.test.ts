import { describe, it, expect } from 'vitest';
import { dbToNorm } from './meters';

describe('dbToNorm', () => {
  it('mappe -Infinity (silence) à 0', () => {
    expect(dbToNorm(-Infinity)).toBe(0);
  });

  it('mappe le plancher (-48 dB) à 0', () => {
    expect(dbToNorm(-48)).toBe(0);
  });

  it('mappe 0 dB à 1', () => {
    expect(dbToNorm(0)).toBe(1);
  });

  it('mappe le milieu (-24 dB) à 0.5', () => {
    expect(dbToNorm(-24)).toBeCloseTo(0.5, 5);
  });

  it('clampe au-dessus de 0 dB et sous le plancher', () => {
    expect(dbToNorm(6)).toBe(1);
    expect(dbToNorm(-100)).toBe(0);
  });
});
