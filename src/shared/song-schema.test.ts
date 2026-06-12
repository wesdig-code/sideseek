import { describe, it, expect } from 'vitest';
import { SongSchema, ClipSchema, makeEmptySong, clipFromPattern, AuxLaneSchema, AUX_PARAM_KEYS, makeDefaultAuxClip, type PadClip, makeEmptyDrumClip, makeEmptyLeadClip, makeAuxClip } from './song-schema';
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

const auxBaseValues = (kind: 'rumble' | 'pad' | 'fx') => ({
  kind,
  synthParams: Object.fromEntries(AUX_PARAM_KEYS[kind].map((k) => [k, 0.5])),
  level: 0.6, muted: false,
  filter: { type: 'off' as const, cutoff: 1000, resonance: 0.2 },
  sends: { reverb: 0.2, delay: 0 },
  clips: [],
});

describe('AuxLaneSchema', () => {
  it('valide une lane rumble avec ses clés de params exactes', () => {
    expect(AuxLaneSchema.safeParse(auxBaseValues('rumble')).success).toBe(true);
  });
  it('rejette une clé de param étrangère au kind', () => {
    const bad = { ...auxBaseValues('pad'), synthParams: { ...auxBaseValues('pad').synthParams, tune: 0.5 } };
    expect(AuxLaneSchema.safeParse(bad).success).toBe(false);
  });
  it('rejette un fxKind inconnu dans un clip fx', () => {
    const bad = { ...auxBaseValues('fx'), clips: [{ startBar: 0, lengthBars: 2, fxKind: 'nope' }] };
    expect(AuxLaneSchema.safeParse(bad).success).toBe(false);
  });
  it('valide un clip pad avec un accord de hauteurs valides', () => {
    const ok = { ...auxBaseValues('pad'), clips: [{ startBar: 0, lengthBars: 1, chord: ['C3', 'D#3', 'G3'] }] };
    expect(AuxLaneSchema.safeParse(ok).success).toBe(true);
  });
});

describe('Song.aux', () => {
  it('makeEmptySong crée 3 lanes aux (rumble, pad, fx)', () => {
    const s = makeEmptySong();
    expect(s.aux.map((l) => l.kind)).toEqual(['rumble', 'pad', 'fx']);
  });
  it('rétro-compat : un song pré-SP2 sans aux backfille les 3 lanes aux (rumble/pad/fx)', () => {
    // Un song SP1 persisté n'a pas de champ `aux`. Il DOIT être migré vers les 8 lanes
    // (gagner les 3 instruments aux vides), sinon l'Ui Arrangement (qui référence aux[0..2])
    // accède à un index undefined → crash. Cf. bug "la vue arrangement crash".
    const s = makeEmptySong();
    const { aux: _drop, ...withoutAux } = s as Record<string, unknown>;
    const parsed = SongSchema.parse(withoutAux);
    expect(parsed.aux.map((l) => l.kind)).toEqual(['rumble', 'pad', 'fx']);
  });
  it('makeDefaultAuxClip(fx) → riser de 2 mesures', () => {
    const clip = makeDefaultAuxClip('fx', 4, makeEmptySong());
    expect(clip).toMatchObject({ startBar: 4, lengthBars: 2, fxKind: 'riser' });
  });
  it('makeDefaultAuxClip(pad) → accord mineur sur la racine du lead', () => {
    const song = makeEmptySong(); // lead key root = C
    const clip = makeDefaultAuxClip('pad', 0, song) as PadClip;
    expect(clip.chord).toEqual(['C3', 'D#3', 'G3']);
  });
});

describe('fabriques de clips (SP3a)', () => {
  it('makeEmptyDrumClip : steps/velocities de longueur len*16, tous éteints', () => {
    const c = makeEmptyDrumClip(3, 2);
    expect(c.startBar).toBe(3);
    expect(c.lengthBars).toBe(2);
    expect(c.steps).toHaveLength(32);
    expect(c.steps.every((s) => s === false)).toBe(true);
    expect(c.velocities).toHaveLength(32);
  });
  it('makeEmptyLeadClip : notes vides de longueur len*16', () => {
    const c = makeEmptyLeadClip(0, 1);
    expect(c.notes).toHaveLength(16);
    expect(c.notes.every((n) => n.length === 0)).toBe(true);
    expect(c.velocities).toHaveLength(16);
  });
  it('makeAuxClip rumble : steps vides de len*16', () => {
    const c = makeAuxClip('rumble', 0, 2, makeEmptySong()) as { steps: boolean[] };
    expect(c.steps).toHaveLength(32);
  });
  it('makeAuxClip pad : accord mineur sur la racine du lead, longueur donnée', () => {
    const c = makeAuxClip('pad', 1, 4, makeEmptySong()) as { lengthBars: number; chord: string[] };
    expect(c.lengthBars).toBe(4);
    expect(c.chord).toEqual(['C3', 'D#3', 'G3']);
  });
  it('makeAuxClip fx : riser de la longueur donnée', () => {
    const c = makeAuxClip('fx', 0, 3, makeEmptySong()) as { lengthBars: number; fxKind: string };
    expect(c).toMatchObject({ lengthBars: 3, fxKind: 'riser' });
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
