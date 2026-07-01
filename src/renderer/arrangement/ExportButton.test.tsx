import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, cleanup, fireEvent, waitFor } from '@testing-library/react';
import { ExportButton } from './ExportButton';
import { useSongStore } from './song-store';
import { makeEmptySong, makeEmptyDrumClip } from '../../shared/song-schema';

// renderSongToWav est lourd (Tone.Offline) → mocké ; songHasContent reste réel.
vi.mock('../audio/offline-render', async (orig) => ({
  ...(await orig<typeof import('../audio/offline-render')>()),
  renderSongToWav: vi.fn(async () => new Uint8Array([1, 2, 3, 4])),
}));

const saveWav = vi.fn();

function songWithContent() {
  const song = makeEmptySong(8);
  const clip = makeEmptyDrumClip(0, 1);
  clip.steps[0] = true;
  song.lanes[0].clips.push(clip);
  return song;
}

beforeEach(() => {
  useSongStore.getState().reset();
  saveWav.mockReset();
  (window as unknown as { sideseek: unknown }).sideseek = { export: { saveWav } };
});
afterEach(() => cleanup());

describe('ExportButton', () => {
  it('est désactivé quand le morceau est vide', () => {
    const { getByRole } = render(<ExportButton />);
    const btn = getByRole('button');
    expect(btn).toBeDisabled();
    expect(btn.getAttribute('title')).toContain('Rien à exporter');
  });

  it('rend le morceau puis l\'enregistre, et confirme le succès', async () => {
    useSongStore.setState({ song: songWithContent() });
    saveWav.mockResolvedValue({ ok: true, path: '/out/morceau.wav' });
    const { getByRole } = render(<ExportButton />);
    fireEvent.click(getByRole('button'));
    await waitFor(() => expect(saveWav).toHaveBeenCalledTimes(1));
    const payload = saveWav.mock.calls[0][0] as { bytes: Uint8Array; defaultName: string };
    expect(payload.bytes).toBeInstanceOf(Uint8Array);
    expect(payload.defaultName).toMatch(/\.wav$/);
    await waitFor(() => expect(document.body.textContent).toContain('Exporté'));
  });

  it('affiche une erreur visible si l\'écriture échoue', async () => {
    useSongStore.setState({ song: songWithContent() });
    saveWav.mockResolvedValue({ error: 'EACCES: permission denied' });
    const { getByRole } = render(<ExportButton />);
    fireEvent.click(getByRole('button'));
    await waitFor(() => expect(document.body.textContent).toContain('Échec'));
  });

  it('revient à l\'état initial si l\'utilisateur annule (pas d\'erreur)', async () => {
    useSongStore.setState({ song: songWithContent() });
    saveWav.mockResolvedValue({ canceled: true });
    const { getByRole } = render(<ExportButton />);
    fireEvent.click(getByRole('button'));
    await waitFor(() => expect(saveWav).toHaveBeenCalled());
    await waitFor(() => expect(document.body.textContent).not.toContain('Échec'));
    expect(document.body.textContent).toContain('Exporter');
  });
});
