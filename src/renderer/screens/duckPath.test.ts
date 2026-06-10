import { describe, it, expect } from 'vitest';
import { duckPath } from './Screen2Sandbox';

// Extrait le creux (dipY) et la fin de remontée (rampEndX) du tracé
// "M0 4 L2 4 L2 <dipY> L<rampEndX> 4 L30 4".
function parse(d: string) {
  const m = d.match(/L2 ([\d.]+) L([\d.]+) 4/);
  if (!m) throw new Error(`tracé inattendu: ${d}`);
  return { dipY: parseFloat(m[1]), rampEndX: parseFloat(m[2]) };
}

describe('duckPath', () => {
  it('plonge plus bas quand amount augmente', () => {
    const low = parse(duckPath(0.2, 120, 130)).dipY;
    const high = parse(duckPath(0.9, 120, 130)).dipY;
    expect(high).toBeGreaterThan(low); // y plus grand = plus bas à l'écran
  });

  it('amount = 0 → pas de creux (reste sur la ligne gain = 1)', () => {
    expect(parse(duckPath(0, 120, 130)).dipY).toBeCloseTo(4, 5);
  });

  it('remonte plus largement (lentement) quand le release augmente', () => {
    const short = parse(duckPath(0.7, 60, 130)).rampEndX;
    const long = parse(duckPath(0.7, 300, 130)).rampEndX;
    expect(long).toBeGreaterThan(short);
  });

  it('borne la largeur de remontée à la cellule (≤ 30)', () => {
    const { rampEndX } = parse(duckPath(0.7, 5000, 60));
    expect(rampEndX).toBeLessThanOrEqual(30);
  });
});
