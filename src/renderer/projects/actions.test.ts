import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('./client', () => ({
  openProject: vi.fn(),
  saveProject: vi.fn(),
  deleteProject: vi.fn(),
  loadSession: vi.fn(),
}));

import * as client from './client';
import { openProject, saveProject, newProject, removeProject, restoreSession, consumeSuppressDirty } from './actions';
import { usePatternStore } from '../store/pattern-store';
import { useProjectStore } from '../store/project-store';
import { INITIAL_PATTERN } from '../store/initial-pattern';

beforeEach(() => {
  vi.mocked(client.openProject).mockReset();
  vi.mocked(client.saveProject).mockReset();
  vi.mocked(client.deleteProject).mockReset();
  vi.mocked(client.loadSession).mockReset();
  usePatternStore.getState().reset();
  useProjectStore.getState().newProject();
  consumeSuppressDirty(); // vide un éventuel drapeau résiduel
});

describe('projects actions', () => {
  it('openProject charge le pattern, pose currentProject et arme suppressDirty', async () => {
    const pattern = { ...INITIAL_PATTERN, bpm: 174 };
    vi.mocked(client.openProject).mockResolvedValue({ id: 'a-1', name: 'Alpha', savedAt: 't', pattern });
    await openProject('a-1');
    expect(usePatternStore.getState().pattern.bpm).toBe(174);
    expect(useProjectStore.getState().currentProject).toEqual({ id: 'a-1', name: 'Alpha' });
    expect(consumeSuppressDirty()).toBe(true);
  });

  it('saveProject(nom) appelle le client sans id et pose setSaved sur ok', async () => {
    vi.mocked(client.saveProject).mockResolvedValue({ ok: true, meta: { id: 'b-2', name: 'Beta', savedAt: 't' } });
    const res = await saveProject('Beta');
    expect(client.saveProject).toHaveBeenCalledWith({ id: undefined, name: 'Beta', pattern: usePatternStore.getState().pattern });
    expect('ok' in res && res.ok).toBe(true);
    expect(useProjectStore.getState().currentProject).toEqual({ id: 'b-2', name: 'Beta' });
  });

  it('saveProject() sans nom et sans projet courant renvoie une erreur', async () => {
    const res = await saveProject();
    expect('error' in res).toBe(true);
    expect(client.saveProject).not.toHaveBeenCalled();
  });

  it('saveProject() réécrit le projet courant (avec son id)', async () => {
    useProjectStore.getState().setSaved({ id: 'b-2', name: 'Beta' });
    vi.mocked(client.saveProject).mockResolvedValue({ ok: true, meta: { id: 'b-2', name: 'Beta', savedAt: 't2' } });
    await saveProject();
    expect(client.saveProject).toHaveBeenCalledWith({ id: 'b-2', name: 'Beta', pattern: usePatternStore.getState().pattern });
  });

  it('newProject reset le pattern, vide currentProject et arme suppressDirty', () => {
    useProjectStore.getState().setSaved({ id: 'b-2', name: 'Beta' });
    newProject();
    expect(useProjectStore.getState().currentProject).toBeNull();
    expect(consumeSuppressDirty()).toBe(true);
  });

  it('removeProject vide currentProject si on supprime le projet courant', async () => {
    useProjectStore.getState().setSaved({ id: 'b-2', name: 'Beta' });
    vi.mocked(client.deleteProject).mockResolvedValue({ ok: true });
    await removeProject('b-2');
    expect(useProjectStore.getState().currentProject).toBeNull();
  });

  it('restoreSession charge le pattern et le projet, et arme suppressDirty', async () => {
    const pattern = { ...INITIAL_PATTERN, bpm: 150 };
    vi.mocked(client.loadSession).mockResolvedValue({ pattern, currentProject: { id: 'a-1', name: 'Alpha' } });
    await restoreSession();
    expect(usePatternStore.getState().pattern.bpm).toBe(150);
    expect(useProjectStore.getState().currentProject).toEqual({ id: 'a-1', name: 'Alpha' });
    expect(consumeSuppressDirty()).toBe(true);
  });
});
