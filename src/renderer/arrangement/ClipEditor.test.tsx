import { describe, it, expect, afterEach } from 'vitest';
import { render, cleanup } from '@testing-library/react';
import { ClipEditor } from './ClipEditor';
import { useSongStore } from './song-store';

afterEach(() => cleanup());

describe('ClipEditor', () => {
  it("ne rend rien quand aucun clip n'est en édition", () => {
    useSongStore.getState().reset();
    const { container } = render(<ClipEditor />);
    expect(container.firstChild).toBeNull();
  });
  it('rend la grille de pas pour un clip drum (16 cellules pour 1 mesure)', () => {
    const s = useSongStore.getState();
    s.reset();
    s.drawClip(0, 0, 1);
    s.openClipEditor(0, 0);
    render(<ClipEditor />);
    expect(document.querySelectorAll('.aspect-square').length).toBe(16);
  });
  it('rend le sélecteur de fxKind pour un clip fx', () => {
    const s = useSongStore.getState();
    s.reset();
    s.drawClip({ aux: 2 }, 0, 2);
    s.openClipEditor({ aux: 2 }, 0);
    render(<ClipEditor />);
    expect(document.body.textContent).toMatch(/Riser/i);
    expect(document.body.textContent).toMatch(/Impact/i);
  });
  it('rend le sélecteur d\'accord pour un clip pad', () => {
    const s = useSongStore.getState();
    s.reset();
    s.drawClip({ aux: 1 }, 0, 1); // aux[1] = pad
    s.openClipEditor({ aux: 1 }, 0);
    render(<ClipEditor />);
    // 24 hauteurs chromatiques (octaves 3-4) en boutons
    expect(document.body.textContent).toMatch(/Accord/);
    // au moins une note de l'accord par défaut (triade mineure de C) est affichée
    expect(document.body.textContent).toMatch(/C3/);
  });
});
