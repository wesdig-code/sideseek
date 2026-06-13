import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';
import { DEFAULT_SETTINGS } from '../../shared/settings-schema';

// Le composant tape sur l'IPC settings au montage : on mocke le client.
vi.mock('../settings/client', () => ({
  getSettings: vi.fn().mockResolvedValue({ ...DEFAULT_SETTINGS, provider: 'anthropic' }),
  setSettings: vi.fn().mockResolvedValue({ ok: true }),
  hasAnthropicKey: vi.fn().mockResolvedValue(false),
  setAnthropicKey: vi.fn().mockResolvedValue({ ok: true }),
  testConnection: vi.fn().mockResolvedValue({ ok: true, detail: 'ok' }),
  listOllamaModels: vi.fn().mockResolvedValue({ models: [] }),
}));

import Screen5Settings from './Screen5Settings';

afterEach(() => cleanup());

describe('Screen5Settings — fermeture', () => {
  it('Échap appelle onClose', async () => {
    const onClose = vi.fn();
    render(<Screen5Settings onClose={onClose} />);
    // attend la fin du chargement initial pour éviter un act() warning
    await waitFor(() => expect(screen.getByText('Paramètres')).toBeTruthy());
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('une autre touche ne ferme pas la modale', async () => {
    const onClose = vi.fn();
    render(<Screen5Settings onClose={onClose} />);
    await waitFor(() => expect(screen.getByText('Paramètres')).toBeTruthy());
    fireEvent.keyDown(window, { key: 'Enter' });
    expect(onClose).not.toHaveBeenCalled();
  });
});
