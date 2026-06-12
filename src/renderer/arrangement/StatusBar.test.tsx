import { describe, it, expect, afterEach, beforeEach } from 'vitest';
import { render, cleanup } from '@testing-library/react';
import { StatusBar } from './StatusBar';
import { useSongStore } from './song-store';
import { useUiStore } from '../store/ui-store';

afterEach(() => cleanup());
beforeEach(() => useSongStore.getState().reset());

describe('StatusBar — snap', () => {
  it('affiche le snap réel du ui-store en mesures', () => {
    useUiStore.getState().setSnapBars(2);
    render(<StatusBar />);
    expect(document.body.textContent).toContain('Snap 2 mes.');
  });

  it('réagit au changement de snap (1, 4 mes.) et n\'affiche pas « 1/4 »', () => {
    useUiStore.getState().setSnapBars(4);
    render(<StatusBar />);
    expect(document.body.textContent).toContain('Snap 4 mes.');
    expect(document.body.textContent).not.toContain('Snap 1/4');
  });
});
