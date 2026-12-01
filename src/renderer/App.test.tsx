import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';

// Le moteur audio (Tone.js) ne tourne pas en jsdom : on le mocke.
vi.mock('./audio/useAudioEngine', () => ({
  useAudioEngine: () => ({ play: vi.fn(), stop: vi.fn(), audition: vi.fn() }),
}));
vi.mock('./projects/useProjectPersistence', () => ({
  useProjectPersistence: () => {},
  saveCurrentSession: vi.fn(),
}));

import App from './App';
import { usePatternStore } from './store/pattern-store';
import { useProjectStore } from './store/project-store';
import { saveCurrentSession } from './projects/useProjectPersistence';

beforeEach(() => usePatternStore.getState().reset());
afterEach(() => cleanup());

describe('App shell', () => {
  it('rend la TopBar et les trois panneaux simultanément', () => {
    render(<App />);
    expect(screen.getByText('Sideseek')).toBeTruthy(); // TopBar
    expect(screen.getByText('Presets')).toBeTruthy(); // PresetBrowser (titre)
    expect(screen.getByText('Droit')).toBeTruthy(); // SandboxBar (centre) — preset de swing
    expect(
      screen.getByPlaceholderText('Demande un groove, un preset, un conseil…'),
    ).toBeTruthy(); // ChatTutor (input)
  });

  it('le toggle gauche masque le panneau presets', () => {
    render(<App />);
    expect(screen.getByText('Presets')).toBeTruthy();
    fireEvent.click(screen.getByLabelText('Basculer le panneau presets'));
    expect(screen.queryByText('Presets')).toBeNull();
  });

  it('le toggle droit masque le panneau tuteur', () => {
    render(<App />);
    fireEvent.click(screen.getByLabelText('Basculer le panneau tuteur'));
    expect(
      screen.queryByPlaceholderText('Demande un groove, un preset, un conseil…'),
    ).toBeNull();
  });

  it('le toggle des panneaux ne démonte pas la Sandbox', () => {
    render(<App />);
    fireEvent.click(screen.getByLabelText('Basculer le panneau presets'));
    fireEvent.click(screen.getByLabelText('Basculer le panneau tuteur'));
    expect(screen.getByText('Droit')).toBeTruthy(); // Sandbox (centre) toujours montée
  });

  it('affiche une erreur de sauvegarde et permet de réessayer', () => {
    useProjectStore.getState().setSessionError('disque plein');
    render(<App />);
    expect(screen.getByRole('alert')).toHaveTextContent('disque plein');
    fireEvent.click(screen.getByRole('button', { name: /réessayer la sauvegarde/i }));
    expect(saveCurrentSession).toHaveBeenCalledOnce();
    useProjectStore.getState().setSessionError(null);
  });
});
