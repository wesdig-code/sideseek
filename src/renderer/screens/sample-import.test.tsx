import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

vi.mock('../audio/sample-cache', () => ({ loadSampleBuffer: vi.fn().mockResolvedValue({}) }));
import Screen2Sandbox from './Screen2Sandbox';
import { loadSampleBuffer } from '../audio/sample-cache';
import { usePatternStore } from '../store/pattern-store';

const sample = { id: 'a'.repeat(64), name: 'kick.wav' };
const pick = vi.fn();

beforeEach(() => {
  usePatternStore.getState().reset();
  pick.mockReset().mockResolvedValue(sample);
  vi.mocked(loadSampleBuffer).mockReset().mockResolvedValue({} as AudioBuffer);
  vi.stubGlobal('sideseek', { samples: { import: pick } });
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe('import WAV dans la sandbox', () => {
  it('importe le fichier sélectionné sur la piste et affiche son nom', async () => {
    render(<Screen2Sandbox />);
    fireEvent.click(screen.getByRole('button', { name: 'Importer un WAV pour KICK' }));
    await waitFor(() => expect(usePatternStore.getState().pattern.tracks[0].sample).toEqual(sample));
    expect(screen.getByText('kick.wav')).toBeInTheDocument();
  });

  it('affiche une erreur lorsque le fichier ne peut pas être décodé', async () => {
    vi.mocked(loadSampleBuffer).mockRejectedValueOnce(new Error('fichier illisible'));
    render(<Screen2Sandbox />);
    fireEvent.click(screen.getByRole('button', { name: 'Importer un WAV pour KICK' }));
    expect(await screen.findByText(/fichier illisible/)).toBeInTheDocument();
    expect(usePatternStore.getState().pattern.tracks[0].sample).toBeFalsy();
  });
});
