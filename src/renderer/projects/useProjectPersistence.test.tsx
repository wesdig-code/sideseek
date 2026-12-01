import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, cleanup } from '@testing-library/react';

vi.mock('./client', () => ({
  loadSession: vi.fn().mockResolvedValue(null),
  openProject: vi.fn(),
  saveSession: vi.fn().mockResolvedValue(undefined),
  saveSessionSync: vi.fn().mockReturnValue({ ok: true }),
}));

import { loadSession, openProject as loadProject, saveSession, saveSessionSync } from './client';
import { useProjectPersistence } from './useProjectPersistence';
import { usePatternStore } from '../store/pattern-store';
import { useProjectStore } from '../store/project-store';
import { consumeSuppressDirty, newProject, openProject } from './actions';

function Harness() {
  useProjectPersistence();
  return null;
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.mocked(loadSession).mockClear();
  vi.mocked(saveSession).mockClear();
  vi.mocked(saveSessionSync).mockReset().mockReturnValue({ ok: true });
  usePatternStore.getState().reset();
  useProjectStore.getState().newProject();
  consumeSuppressDirty();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('useProjectPersistence', () => {
  it('tente de charger la session au montage', () => {
    render(<Harness />);
    expect(loadSession).toHaveBeenCalledOnce();
  });

  it('une modif de pattern marque dirty et déclenche un save session débouncé', () => {
    render(<Harness />);
    usePatternStore.getState().setBpm(140);
    expect(useProjectStore.getState().isDirty).toBe(true);
    expect(saveSession).not.toHaveBeenCalled();
    vi.advanceTimersByTime(500);
    expect(saveSession).toHaveBeenCalledOnce();
  });

  it('sauvegarde la dernière modification à la fermeture avant le délai', () => {
    const { unmount } = render(<Harness />);
    usePatternStore.getState().setBpm(140);
    window.dispatchEvent(new Event('beforeunload', { cancelable: true }));
    expect(saveSessionSync).toHaveBeenCalledWith(expect.objectContaining({ pattern: expect.objectContaining({ bpm: 140 }) }));
    unmount();
  });

  it("un nouveau projet est sauvegardé sans être marqué dirty", () => {
    useProjectStore.getState().setSaved({ id: 'a-1', name: 'Alpha' });
    render(<Harness />);
    newProject();
    expect(useProjectStore.getState().isDirty).toBe(false);
    vi.advanceTimersByTime(500);
    expect(saveSession).toHaveBeenCalledWith(expect.objectContaining({ currentProject: null }));
  });

  it('sauvegarde le rattachement au projet après une sauvegarde nommée', () => {
    render(<Harness />);
    useProjectStore.getState().setSaved({ id: 'a-1', name: 'Alpha' });
    vi.advanceTimersByTime(500);
    expect(saveSession).toHaveBeenCalledWith(expect.objectContaining({ currentProject: { id: 'a-1', name: 'Alpha' } }));
  });

  it('sauvegarde le projet ouvert sans le marquer modifié', async () => {
    vi.mocked(loadProject).mockResolvedValueOnce({ id: 'a-1', name: 'Alpha', savedAt: '2026-01-01', pattern: { ...usePatternStore.getState().pattern, bpm: 160 }, song: null });
    render(<Harness />);
    await openProject('a-1');
    vi.advanceTimersByTime(500);
    expect(useProjectStore.getState().isDirty).toBe(false);
    expect(saveSession).toHaveBeenCalledWith(expect.objectContaining({ currentProject: { id: 'a-1', name: 'Alpha' }, pattern: expect.objectContaining({ bpm: 160 }) }));
  });

  it('empêche la fermeture si la sauvegarde échoue', () => {
    vi.mocked(saveSessionSync).mockReturnValue({ error: 'disque plein' });
    render(<Harness />);
    usePatternStore.getState().setBpm(140);
    const event = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
    expect(useProjectStore.getState().sessionError).toContain('disque plein');
  });

  it('ne remplace pas une modification par une session chargée tardivement', async () => {
    let finishLoad!: (value: Awaited<ReturnType<typeof loadSession>>) => void;
    vi.mocked(loadSession).mockReturnValueOnce(new Promise((resolve) => { finishLoad = resolve; }));
    render(<Harness />);
    usePatternStore.getState().setBpm(140);
    finishLoad({ pattern: { ...usePatternStore.getState().pattern, bpm: 120 }, song: null, currentProject: null });
    await Promise.resolve();
    await Promise.resolve();
    expect(usePatternStore.getState().pattern.bpm).toBe(140);
  });

  it('signale un échec de sauvegarde automatique', async () => {
    vi.mocked(saveSession).mockRejectedValueOnce(new Error('disque plein'));
    render(<Harness />);
    usePatternStore.getState().setBpm(140);
    await vi.advanceTimersByTimeAsync(500);
    expect(useProjectStore.getState().sessionError).toContain('disque plein');
  });

  it('efface l’erreur après une sauvegarde réussie', async () => {
    vi.mocked(saveSession).mockRejectedValueOnce(new Error('disque plein')).mockResolvedValueOnce(undefined);
    render(<Harness />);
    usePatternStore.getState().setBpm(140);
    await vi.advanceTimersByTimeAsync(500);
    expect(useProjectStore.getState().sessionError).toContain('disque plein');
    usePatternStore.getState().setBpm(141);
    await vi.advanceTimersByTimeAsync(500);
    expect(useProjectStore.getState().sessionError).toBeNull();
  });

  it('ne remplace pas la session pendant son chargement si rien n’a changé', () => {
    vi.mocked(loadSession).mockReturnValueOnce(new Promise(() => {}));
    render(<Harness />);
    window.dispatchEvent(new Event('beforeunload', { cancelable: true }));
    expect(saveSessionSync).not.toHaveBeenCalled();
  });
});
