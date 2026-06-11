import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { render, fireEvent, cleanup } from '@testing-library/react';
import { useClipKeyboard } from './useClipKeyboard';
import { useSongStore } from './song-store';
import { INITIAL_PATTERN } from '../store/initial-pattern';

// Composant minimaliste qui monte uniquement le hook, sans dépendances Electron.
function Harness() {
  useClipKeyboard();
  return null;
}

beforeEach(() => {
  useSongStore.getState().reset();
});
afterEach(() => cleanup());

describe('useClipKeyboard', () => {
  it('Delete supprime le clip sélectionné', () => {
    useSongStore.getState().addClipsFromPattern(INITIAL_PATTERN, 0);
    useSongStore.getState().selectClip(0, 0);
    render(<Harness />);

    fireEvent.keyDown(window, { key: 'Delete' });

    expect(useSongStore.getState().song.lanes[0].clips).toHaveLength(0);
  });

  it('Backspace supprime également le clip sélectionné', () => {
    useSongStore.getState().addClipsFromPattern(INITIAL_PATTERN, 0);
    useSongStore.getState().selectClip(0, 0);
    render(<Harness />);

    fireEvent.keyDown(window, { key: 'Backspace' });

    expect(useSongStore.getState().song.lanes[0].clips).toHaveLength(0);
  });

  it('Ctrl+D duplique le clip sélectionné', () => {
    useSongStore.getState().addClipsFromPattern(INITIAL_PATTERN, 0);
    useSongStore.getState().selectClip(0, 0);
    render(<Harness />);

    fireEvent.keyDown(window, { key: 'd', ctrlKey: true });

    expect(useSongStore.getState().song.lanes[0].clips).toHaveLength(2);
  });

  it('Cmd+D duplique le clip sélectionné (macOS)', () => {
    useSongStore.getState().addClipsFromPattern(INITIAL_PATTERN, 0);
    useSongStore.getState().selectClip(0, 0);
    render(<Harness />);

    fireEvent.keyDown(window, { key: 'd', metaKey: true });

    expect(useSongStore.getState().song.lanes[0].clips).toHaveLength(2);
  });

  it('Delete est no-op quand aucun clip est sélectionné', () => {
    useSongStore.getState().addClipsFromPattern(INITIAL_PATTERN, 0);
    // selectedClip reste null (pas de selectClip appelé)
    render(<Harness />);

    fireEvent.keyDown(window, { key: 'Delete' });

    expect(useSongStore.getState().song.lanes[0].clips).toHaveLength(1);
  });

  it('Delete est ignoré si le focus est dans un input', () => {
    useSongStore.getState().addClipsFromPattern(INITIAL_PATTERN, 0);
    useSongStore.getState().selectClip(0, 0);
    render(<Harness />);

    const input = document.createElement('input');
    document.body.appendChild(input);
    input.focus();

    fireEvent.keyDown(input, { key: 'Delete' });

    // Le clip ne doit pas avoir été supprimé
    expect(useSongStore.getState().song.lanes[0].clips).toHaveLength(1);

    document.body.removeChild(input);
  });

  it('deleteClip vide selectedClip → un second Delete est no-op', () => {
    useSongStore.getState().addClipsFromPattern(INITIAL_PATTERN, 0);
    useSongStore.getState().selectClip(0, 0);
    render(<Harness />);

    fireEvent.keyDown(window, { key: 'Delete' });
    expect(useSongStore.getState().song.lanes[0].clips).toHaveLength(0);
    expect(useSongStore.getState().selectedClip).toBeNull();

    // Ajouter un nouveau clip pour vérifier que le second Delete ne le touche pas
    useSongStore.getState().addClipsFromPattern(INITIAL_PATTERN, 0);
    fireEvent.keyDown(window, { key: 'Delete' }); // selectedClip est null
    expect(useSongStore.getState().song.lanes[0].clips).toHaveLength(1);
  });
});
