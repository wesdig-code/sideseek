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
});
