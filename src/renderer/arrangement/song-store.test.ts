import { describe, it, expect, beforeEach } from 'vitest';
import { useSongStore } from './song-store';
import { SongSchema } from '../../shared/song-schema';
import { INITIAL_PATTERN } from '../store/initial-pattern';

const reset = () => useSongStore.getState().reset();

describe('songStore', () => {
  beforeEach(reset);

  it('démarre sur un song valide à 32 mesures, sans clip', () => {
    const { song } = useSongStore.getState();
    expect(SongSchema.safeParse(song).success).toBe(true);
    expect(song.lanes.every((l) => l.clips.length === 0)).toBe(true);
  });

  it('addClipsFromPattern pose un clip par voix à la mesure donnée', () => {
    useSongStore.getState().addClipsFromPattern(INITIAL_PATTERN, 4);
    const { song } = useSongStore.getState();
    expect(song.lanes[0].clips).toHaveLength(1);
    expect(song.lanes[0].clips[0].startBar).toBe(4);
    expect(song.lanes[0].clips[0].steps).toEqual(INITIAL_PATTERN.tracks[0].steps);
    expect(song.lead?.clips[0].startBar).toBe(4);
    expect(SongSchema.safeParse(song).success).toBe(true);
  });

  it('addClipsFromPattern snappe un atBar fractionnaire à la mesure entière', () => {
    // Le playhead est désormais une position sous-mesure (float) ; l'insertion doit rester
    // sur une frontière de mesure (startBar entier), sinon Zod rejette le clip (#19).
    useSongStore.getState().addClipsFromPattern(INITIAL_PATTERN, 2.5);
    const { song } = useSongStore.getState();
    expect(song.lanes[0].clips[0].startBar).toBe(2);
    expect(SongSchema.safeParse(song).success).toBe(true);
  });

  it('moveClip déplace en snappant à la mesure et clampant aux limites', () => {
    useSongStore.getState().addClipsFromPattern(INITIAL_PATTERN, 0);
    useSongStore.getState().moveClip(0, 0, 10);
    expect(useSongStore.getState().song.lanes[0].clips[0].startBar).toBe(10);
    useSongStore.getState().moveClip(0, 0, 999);
    expect(useSongStore.getState().song.lanes[0].clips[0].startBar).toBe(31); // 32 - 1
  });

  it('moveClip refuse un chevauchement (no-op)', () => {
    const st = useSongStore.getState();
    st.addClipsFromPattern(INITIAL_PATTERN, 0); // clip kick à 0 (len 1)
    st.duplicateClip(0, 0); // copie posée à 1 (startBar+len)
    const before = useSongStore.getState().song.lanes[0].clips[1].startBar;
    useSongStore.getState().moveClip(0, 1, 0); // ramener sur 0 → chevauche l'original
    expect(useSongStore.getState().song.lanes[0].clips[1].startBar).toBe(before);
  });

  it('deleteClip retire le clip ciblé', () => {
    useSongStore.getState().addClipsFromPattern(INITIAL_PATTERN, 0);
    useSongStore.getState().deleteClip(0, 0);
    expect(useSongStore.getState().song.lanes[0].clips).toHaveLength(0);
  });

  it('toggleMute inverse muted sur la lane ciblée', () => {
    useSongStore.getState().toggleMute(1);
    expect(useSongStore.getState().song.lanes[1].muted).toBe(true);
  });

  it('duplicateClip est un no-op si aucune place libre après le clip', () => {
    const st = useSongStore.getState();
    st.addClipsFromPattern(INITIAL_PATTERN, 0);           // clip kick len 1 à la mesure 0
    st.moveClip(0, 0, 31);                                 // pousse le clip kick à la dernière mesure (song 32 mesures)
    const before = useSongStore.getState().song.lanes[0].clips.length;
    useSongStore.getState().duplicateClip(0, 0);
    expect(useSongStore.getState().song.lanes[0].clips.length).toBe(before); // aucune place après → no-op
  });

  it('setLevel clampe la valeur dans [0,1]', () => {
    useSongStore.getState().setLevel(0, 2);
    expect(useSongStore.getState().song.lanes[0].level).toBe(1);
    useSongStore.getState().setLevel(0, -1);
    expect(useSongStore.getState().song.lanes[0].level).toBe(0);
  });

  it("toggleMute('lead') bascule le mute du lead", () => {
    expect(useSongStore.getState().song.lead?.muted).toBe(false);
    useSongStore.getState().toggleMute('lead');
    expect(useSongStore.getState().song.lead?.muted).toBe(true);
  });
});

describe('clips des lanes aux', () => {
  beforeEach(reset);

  it('addDefaultClip pose un clip valide sur une lane aux (rumble)', () => {
    useSongStore.getState().addDefaultClip({ aux: 0 }, 0);
    expect(useSongStore.getState().song.aux[0].clips).toHaveLength(1);
  });
  it('addDefaultClip refuse le chevauchement', () => {
    const s = useSongStore.getState();
    s.addDefaultClip({ aux: 0 }, 0);
    s.addDefaultClip({ aux: 0 }, 0); // même mesure → no-op
    expect(useSongStore.getState().song.aux[0].clips).toHaveLength(1);
  });
  it('moveClip déplace un clip aux avec snap mesure', () => {
    const s = useSongStore.getState();
    s.addDefaultClip({ aux: 0 }, 0);
    s.moveClip({ aux: 0 }, 0, 4);
    expect(useSongStore.getState().song.aux[0].clips[0].startBar).toBe(4);
  });
  it('toggleMute coupe une lane aux', () => {
    useSongStore.getState().toggleMute({ aux: 1 });
    expect(useSongStore.getState().song.aux[1].muted).toBe(true);
  });
  it('deleteClip retire un clip aux', () => {
    const s = useSongStore.getState();
    s.addDefaultClip({ aux: 2 }, 0);
    s.deleteClip({ aux: 2 }, 0);
    expect(useSongStore.getState().song.aux[2].clips).toHaveLength(0);
  });
});
