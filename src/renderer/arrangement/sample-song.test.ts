import { beforeEach, describe, expect, it } from 'vitest';
import { SongSchema } from '../../shared/song-schema';
import { usePatternStore } from '../store/pattern-store';
import { useSongStore } from './song-store';

beforeEach(() => {
  usePatternStore.getState().reset();
  useSongStore.getState().reset();
});

describe('envoi d’un sample vers l’arrangement', () => {
  it('conserve le sample associé à la piste et le sauvegarde dans le morceau', () => {
    usePatternStore.getState().setTrackSample(0, { id: 'a'.repeat(64), name: 'kick.wav' });
    useSongStore.getState().appendLoopFromPattern(usePatternStore.getState().pattern);
    const song = SongSchema.parse(JSON.parse(JSON.stringify(useSongStore.getState().song)));
    expect(song.lanes[0].sample?.name).toBe('kick.wav');
  });
});
