import { describe, it, expect } from 'vitest';
import { SongSchema, ClipSchema, makeEmptySong, clipFromPattern } from './song-schema';
import { INITIAL_PATTERN } from '../renderer/store/initial-pattern';

const validClip = { startBar: 0, lengthBars: 1, steps: Array(16).fill(false), velocities: Array(16).fill(0.8) };

describe('ClipSchema', () => {
  it('accepte un clip valide (16 pas = 1 mesure)', () => {
    expect(ClipSchema.safeParse(validClip).success).toBe(true);
  });
  it('rejette une longueur steps != lengthBars*16', () => {
    expect(ClipSchema.safeParse({ ...validClip, steps: Array(8).fill(false), velocities: Array(8).fill(0.8) }).success).toBe(false);
  });
  it('accepte un clip de 2 mesures (32 pas)', () => {
    expect(ClipSchema.safeParse({ startBar: 4, lengthBars: 2, steps: Array(32).fill(false), velocities: Array(32).fill(0.8) }).success).toBe(true);
  });
});

describe('makeEmptySong', () => {
  it('produit un song valide à 32 mesures, 5 lanes, sans clip', () => {
    const song = makeEmptySong(32, 'hard-techno');
    expect(SongSchema.safeParse(song).success).toBe(true);
    expect(song.lengthBars).toBe(32);
    expect(song.lanes).toHaveLength(4);
    expect(song.lead).not.toBeNull();
    expect(song.lanes.every((l) => l.clips.length === 0)).toBe(true);
  });
});

describe('SongSchema', () => {
  it('rejette un clip qui dépasse lengthBars', () => {
    const song = makeEmptySong(8, 'hard-techno');
    song.lanes[0].clips.push({ startBar: 7, lengthBars: 4, steps: Array(64).fill(false), velocities: Array(64).fill(0.8) });
    expect(SongSchema.safeParse(song).success).toBe(false);
  });
  it('rejette une région loop avec end <= start', () => {
    const song = makeEmptySong(8, 'hard-techno');
    song.loop = { start: 4, end: 4 };
    expect(SongSchema.safeParse(song).success).toBe(false);
  });
});

describe('clipFromPattern', () => {
  it('crée 4 clips drum + 1 clip lead depuis le pattern initial (16 pas → 1 mesure)', () => {
    const r = clipFromPattern(INITIAL_PATTERN, 0);
    expect(r.lanes).toHaveLength(4);
    expect(r.lanes[0].startBar).toBe(0);
    expect(r.lanes[0].lengthBars).toBe(1);
    expect(r.lanes[0].steps).toEqual(INITIAL_PATTERN.tracks[0].steps);
    expect(r.lead?.lengthBars).toBe(1);
  });
});
