import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { PresetSelect } from './primitives';

afterEach(cleanup);

describe('PresetSelect (dropdown)', () => {
  it('ouvre le menu et appelle onSelect avec l’id choisi', () => {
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
