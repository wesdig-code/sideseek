import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { PianoRoll } from './PianoRoll';

afterEach(cleanup);

const baseProps = {
  numSteps: 16 as const,
  currentStep: -1,
  notes: Array.from({ length: 16 }, () => [] as string[]),
  keyInfo: { root: 'C', scale: 'minor' } as const,
  onToggle: vi.fn(),
  onAudition: vi.fn(),
};

describe('PianoRoll', () => {
  it('affiche une cellule active pour une note posée', () => {
    const notes = baseProps.notes.map((c, i) => (i === 0 ? ['C4'] : c));
    render(<PianoRoll {...baseProps} notes={notes} />);
    expect(screen.getByTestId('cell-C4-0')).toHaveAttribute('aria-pressed', 'true');
  });

  it('clic sur une cellule appelle onToggle(step, pitch, on)', () => {
    const onToggle = vi.fn();
    render(<PianoRoll {...baseProps} onToggle={onToggle} />);
    fireEvent.click(screen.getByTestId('cell-C4-0'));
    expect(onToggle).toHaveBeenCalledWith(0, 'C4', true);
  });

  it('marque les rangées dans la gamme', () => {
    render(<PianoRoll {...baseProps} />);
    expect(screen.getByTestId('row-C4')).toHaveAttribute('data-inscale', 'true'); // C in C minor
    expect(screen.getByTestId('row-C#4')).toHaveAttribute('data-inscale', 'false');
  });

  it('dessine une traîne legato sur les pas tenus (legato ON)', () => {
    // accord C4 au pas 0, suivant au pas 4 → C4 tenu sur les pas 1..3
    const notes = baseProps.notes.map((c, i) => (i === 0 ? ['C4'] : i === 4 ? ['E4'] : c));
    render(<PianoRoll {...baseProps} notes={notes} legato />);
    expect(screen.getByTestId('cell-C4-1')).toHaveAttribute('data-legato-tail', 'true');
    expect(screen.getByTestId('cell-C4-3')).toHaveAttribute('data-legato-tail', 'true');
    // le pas de l'accord lui-même n'est pas une traîne
    expect(screen.getByTestId('cell-C4-0')).not.toHaveAttribute('data-legato-tail');
  });

  it('aucune traîne quand legato OFF', () => {
    const notes = baseProps.notes.map((c, i) => (i === 0 ? ['C4'] : c));
    render(<PianoRoll {...baseProps} notes={notes} />);
    expect(screen.getByTestId('cell-C4-1')).not.toHaveAttribute('data-legato-tail');
  });

  it('la traîne legato ne boucle pas visuellement en fin de mesure', () => {
    // un seul accord au pas 12 (16 pas) : tenu jusqu'au bout, mais la traîne
    // ne doit PAS réapparaître sur les premiers pas (0..11).
    const notes = baseProps.notes.map((c, i) => (i === 12 ? ['C4'] : c));
    render(<PianoRoll {...baseProps} notes={notes} legato />);
    expect(screen.getByTestId('cell-C4-13')).toHaveAttribute('data-legato-tail', 'true');
    expect(screen.getByTestId('cell-C4-15')).toHaveAttribute('data-legato-tail', 'true');
    expect(screen.getByTestId('cell-C4-0')).not.toHaveAttribute('data-legato-tail');
    expect(screen.getByTestId('cell-C4-5')).not.toHaveAttribute('data-legato-tail');
  });

  it('rend un numSteps arbitraire (48) sans erreur — colonnes = numSteps par rangée', () => {
    const notes = Array.from({ length: 48 }, () => [] as string[]);
    render(
      <PianoRoll
        numSteps={48}
        currentStep={-1}
        notes={notes}
        keyInfo={{ root: 'C', scale: 'minor' }}
        onToggle={() => {}}
        onAudition={() => {}}
      />,
    );
    // Les cellules sont identifiées par data-testid="cell-{pitch}-{idx}".
    // On prend C4 (dans la gamme, toujours rendue) : il doit y avoir exactement 48 cellules sur cette rangée.
    const rowCells = document.querySelectorAll('[data-testid^="cell-C4-"]');
    expect(rowCells.length).toBe(48);
  });
});
