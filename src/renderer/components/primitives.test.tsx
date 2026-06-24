import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { PresetSelect, Knob, StepCell } from './primitives';

afterEach(cleanup);

describe('Knob', () => {
  it('expose le hint en tooltip (title)', () => {
    render(<Knob label="Cutoff" display="50%" hint="Ouverture du filtre" />);
    expect(screen.getByTitle('Ouverture du filtre')).toBeTruthy();
  });

  it('sans hint, pas de title parasite', () => {
    render(<Knob label="Cutoff" display="50%" />);
    expect(screen.queryByTitle('Ouverture du filtre')).toBeNull();
  });
});

describe('PresetSelect (dropdown)', () => {
  it('ouvre le menu et appelle onSelect avec l\'id choisi', () => {
    const onSelect = vi.fn();
    render(
      <PresetSelect
        value="—"
        options={[{ id: 'a', name: 'Alpha' }, { id: 'b', name: 'Beta' }]}
        onSelect={onSelect}
      />,
    );
    fireEvent.click(screen.getByText('—')); // ouvre
    fireEvent.click(screen.getByText('Beta'));
    expect(onSelect).toHaveBeenCalledWith('b');
  });

  it('affiche « Aucun preset » quand la liste est vide', () => {
    render(<PresetSelect value="—" options={[]} onSelect={() => {}} />);
    fireEvent.click(screen.getByText('—'));
    expect(screen.getByText('Aucun preset')).toBeTruthy();
  });

  it('reste statique (pas de menu) sans options/onSelect', () => {
    render(<PresetSelect value="Fixe" />);
    fireEvent.click(screen.getByText('Fixe'));
    expect(screen.queryByRole('listbox')).toBeNull();
  });
});

describe('StepCell velocity', () => {
  it('module l\'opacité du fond actif selon la vélocité', () => {
    const { container } = render(<StepCell active velocity={0.5} color="#00ff9d" />);
    const styled = container.querySelector('[style*="opacity"]') as HTMLElement;
    // 0.4 + 0.6 * 0.5 = 0.7
    expect(styled.style.opacity).toBe('0.7');
  });
  it('sans prop velocity, un step actif reste à pleine opacité', () => {
    const { container } = render(<StepCell active color="#00ff9d" />);
    const styled = container.querySelector('[style*="opacity"]') as HTMLElement;
    expect(styled.style.opacity).toBe('1');
  });
});
