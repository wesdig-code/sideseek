import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';

afterEach(cleanup);
import { PianoRoll } from './PianoRoll';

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
});
