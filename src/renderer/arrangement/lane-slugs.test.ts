import { describe, it, expect } from 'vitest';
import { LANES } from './lanes';
import { LANE_SLUGS } from '../../shared/song-schema';

describe('vocabulaire de lane', () => {
  it('chaque lane de LANES porte un slug, et l\'ensemble == LANE_SLUGS', () => {
    const fromLanes = LANES.map((l) => l.slug).sort();
    expect(fromLanes).toEqual([...LANE_SLUGS].sort());
  });

  it('mapping slug → ref attendu', () => {
    const map = Object.fromEntries(LANES.map((l) => [l.slug, JSON.stringify(l.ref)]));
    expect(map.kick).toBe('0');
    expect(map.clap).toBe('1');
    expect(map.hats).toBe('2');
    expect(map.sub_bass).toBe('3');
    expect(map.lead).toBe('"lead"');
    expect(map.rumble).toBe('{"aux":0}');
    expect(map.pad).toBe('{"aux":1}');
    expect(map.fx).toBe('{"aux":2}');
  });
});
