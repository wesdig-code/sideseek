import { describe, it, expect } from 'vitest';
import { isInScale, parsePitch, pitchRange, SCALES, ROOT_NAMES, minorTriad } from './scales';

describe('parsePitch', () => {
  it('parse une hauteur valide', () => {
    expect(parsePitch('C4')).toEqual({ pc: 0, octave: 4 });
    expect(parsePitch('D#3')).toEqual({ pc: 3, octave: 3 });
  });
  it('rejette une hauteur invalide', () => {
    expect(parsePitch('H4')).toBeNull();
    expect(parsePitch('C')).toBeNull();
    expect(parsePitch('Db4')).toBeNull(); // on n'utilise que les dièses
  });
  it('accepte une octave négative ou à deux chiffres', () => {
    expect(parsePitch('C-1')).toEqual({ pc: 0, octave: -1 });
    expect(parsePitch('C10')).toEqual({ pc: 0, octave: 10 });
  });
});

describe('isInScale', () => {
  it('Do mineur : C, D, D#, F, G, G# in ; C# out', () => {
    const key = { root: 'C', scale: 'minor' } as const;
    expect(isInScale('C4', key)).toBe(true);
    expect(isInScale('D#5', key)).toBe(true);
    expect(isInScale('C#4', key)).toBe(false);
  });
  it('tient compte de la tonique', () => {
    expect(isInScale('A4', { root: 'A', scale: 'minor' })).toBe(true);
    expect(isInScale('A#4', { root: 'A', scale: 'minor' })).toBe(false);
  });
  it('Do majeur : B in, A# out', () => {
    const key = { root: 'C', scale: 'major' } as const;
    expect(isInScale('B4', key)).toBe(true);
    expect(isInScale('A#4', key)).toBe(false);
  });
});

describe('minorTriad', () => {
  it('C → triade mineure C/D#/G en octave 3', () => {
    expect(minorTriad('C')).toEqual(['C3', 'D#3', 'G3']);
  });
  it("A → A3/C4/E4 (wrap d'octave)", () => {
    expect(minorTriad('A')).toEqual(['A3', 'C4', 'E4']);
  });
});

describe('SCALES + pitchRange', () => {
  it('a 7 degrés par gamme', () => {
    expect(SCALES.minor).toHaveLength(7);
    expect(SCALES.major).toHaveLength(7);
  });
  it('pitchRange liste 12 notes par octave, graves→aigus', () => {
    const r = pitchRange(3, 4);
    expect(r).toHaveLength(24);
    expect(r[0]).toBe('C3');
    expect(r.at(-1)).toBe('B4');
  });
  it('ROOT_NAMES compte 12 entrées', () => {
    expect(ROOT_NAMES).toHaveLength(12);
  });
});
