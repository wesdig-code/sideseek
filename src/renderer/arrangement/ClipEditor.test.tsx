import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, cleanup, fireEvent } from '@testing-library/react';
import { ClipEditor } from './ClipEditor';
import { useSongStore } from './song-store';
import { usePatternStore } from '../store/pattern-store';
import { useUiStore } from '../store/ui-store';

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

  it('auditionne la lane drum à la vélocité du step quand on active un pas', () => {
    const audition = vi.fn();
    const s = useSongStore.getState();
    s.reset();
    s.drawClip(0, 0, 1);
    s.setClipVelocity(0, 0, 0, 0.6);
    s.openClipEditor(0, 0);
    const { container } = render(<ClipEditor audition={audition} />);
    const firstCell = container.querySelector('.aspect-square') as HTMLElement;
    fireEvent.click(firstCell);
    expect(audition).toHaveBeenCalledWith(0, 0.6);
  });

  it("n'auditionne pas en désactivant un pas déjà actif", () => {
    const audition = vi.fn();
    const s = useSongStore.getState();
    s.reset();
    s.drawClip(0, 0, 1);
    s.setClipStep(0, 0, 0, true);
    s.openClipEditor(0, 0);
    const { container } = render(<ClipEditor audition={audition} />);
    const firstCell = container.querySelector('.aspect-square') as HTMLElement;
    fireEvent.click(firstCell); // passe à OFF
    expect(audition).not.toHaveBeenCalled();
  });

  it('rend une velocity lane (1 barre par step) pour un clip drum', () => {
    const s = useSongStore.getState();
    s.reset();
    s.drawClip(0, 0, 1);
    s.openClipEditor(0, 0);
    const { container } = render(<ClipEditor />);
    expect(container.querySelectorAll('[data-testid^="velbar-"]').length).toBe(16);
  });

  it('rend une velocity lane pour un clip lead', () => {
    const s = useSongStore.getState();
    s.reset();
    s.drawClip('lead', 0, 1);
    s.openClipEditor('lead', 0);
    const { container } = render(<ClipEditor />);
    expect(container.querySelectorAll('[data-testid^="velbar-"]').length).toBe(16);
  });

  it('affiche Clear/Fill/Copy/Paste pour un clip drum et exécute Clear', () => {
    const s = useSongStore.getState();
    s.reset();
    s.drawClip(0, 0, 1);
    s.setClipStep(0, 0, 0, true);
    s.openClipEditor(0, 0);
    const { getByText } = render(<ClipEditor />);
    ['Clear', 'Fill /4', 'Copy', 'Paste'].forEach((t) => expect(getByText(t)).toBeTruthy());
    fireEvent.click(getByText('Clear'));
    expect(useSongStore.getState().song.lanes[0].clips[0].steps.every((x) => !x)).toBe(true);
  });

  it("n'affiche pas Fill pour un clip lead", () => {
    const s = useSongStore.getState();
    s.reset();
    s.drawClip('lead', 0, 1);
    s.openClipEditor('lead', 0);
    const { queryByText } = render(<ClipEditor />);
    expect(queryByText('Fill /4')).toBeNull();
  });

  it('Paste est désactivé tant que le presse-papier est vide', () => {
    const s = useSongStore.getState();
    s.reset();
    s.drawClip(0, 0, 1);
    s.openClipEditor(0, 0);
    const { getByText } = render(<ClipEditor />);
    expect((getByText('Paste') as HTMLButtonElement).disabled).toBe(true);
  });

  it('affiche le playhead sur le bon step pendant la lecture en arrangement', () => {
    const s = useSongStore.getState();
    s.reset();
    s.drawClip(0, 1, 1);              // clip kick à la mesure 1 (steps 16..31)
    s.openClipEditor(0, 0);
    s.setPlayheadBar(1 + 2 / 16);     // step absolu 18 → step local 2
    usePatternStore.getState().setPlaying(true);
    useUiStore.setState({ view: 'arrangement' });
    const { container } = render(<ClipEditor />);
    const cells = container.querySelectorAll('.aspect-square');
    const dot = cells[2].querySelector('.rounded-full');
    expect(dot).not.toBeNull();
    usePatternStore.getState().setPlaying(false);
    useUiStore.setState({ view: 'sandbox' });
  });

  it("n'affiche aucun playhead à l'arrêt", () => {
    const s = useSongStore.getState();
    s.reset();
    s.drawClip(0, 0, 1);
    s.openClipEditor(0, 0);
    s.setPlayheadBar(0);
    usePatternStore.getState().setPlaying(false);
    const { container } = render(<ClipEditor />);
    expect(container.querySelector('.aspect-square .rounded-full')).toBeNull();
  });
});
