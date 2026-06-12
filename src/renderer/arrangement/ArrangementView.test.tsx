import { describe, it, expect, afterEach } from 'vitest';
import { render, cleanup } from '@testing-library/react';
import ArrangementView from './ArrangementView';
import { useSongStore } from './song-store';
import { makeEmptySong } from '../../shared/song-schema';

afterEach(() => cleanup());

describe('ArrangementView — robustesse aux manquantes', () => {
  it('ne crashe pas si le song chargé n’a pas (encore) ses 3 lanes aux', () => {
    // Reproduit le bug "la vue arrangement crash" : un song restauré (pré-SP2) pouvait
    // arriver avec moins de 3 lanes aux ; l'Ui référence aux[0..2] et crashait sur undefined.
    const legacy = { ...makeEmptySong(), aux: [] };
    useSongStore.getState().loadSong(legacy as ReturnType<typeof makeEmptySong>);
    expect(() => render(<ArrangementView />)).not.toThrow();
  });
});
