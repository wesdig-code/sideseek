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
import { useSongStore } from '../arrangement/song-store';
import { makeEmptySong } from '../../shared/song-schema';
import { INITIAL_PATTERN } from '../store/initial-pattern';

beforeEach(() => {
  vi.mocked(client.openProject).mockReset();
  vi.mocked(client.saveProject).mockReset();
  vi.mocked(client.deleteProject).mockReset();
  vi.mocked(client.loadSession).mockReset();
  usePatternStore.getState().reset();
  useProjectStore.getState().newProject();
  useSongStore.getState().reset();
  consumeSuppressDirty(); // vide un éventuel drapeau résiduel
});

describe('projects actions', () => {
  it('openProject charge le pattern, pose currentProject et arme suppressDirty', async () => {
    const pattern = { ...INITIAL_PATTERN, bpm: 174 };
    vi.mocked(client.openProject).mockResolvedValue({ id: 'a-1', name: 'Alpha', savedAt: 't', pattern, song: null });
    await openProject('a-1');
    expect(usePatternStore.getState().pattern.bpm).toBe(174);
    expect(useProjectStore.getState().currentProject).toEqual({ id: 'a-1', name: 'Alpha' });
    expect(consumeSuppressDirty()).toBe(true);
    // song: null → le song-store doit être réinitialisé (aucun clip)
    const song = useSongStore.getState().song;
    expect(song.lanes.every((l) => l.clips.length === 0)).toBe(true);
  });

  it('openProject avec song non-null charge le song-store', async () => {
    const pattern = { ...INITIAL_PATTERN, bpm: 140 };
    const song = { ...makeEmptySong(), lengthBars: 64 };
    vi.mocked(client.openProject).mockResolvedValue({ id: 'a-2', name: 'Beta', savedAt: 't', pattern, song });
    await openProject('a-2');
    expect(useSongStore.getState().song.lengthBars).toBe(64);
    // Le projet ne doit pas être dirty (aucun arm résiduel non consommé)
    expect(consumeSuppressDirty()).toBe(true);
  });

  it('saveProject(nom) appelle le client sans id et pose setSaved sur ok', async () => {
    vi.mocked(client.saveProject).mockResolvedValue({ ok: true, meta: { id: 'b-2', name: 'Beta', savedAt: 't' } });
    const res = await saveProject('Beta');
    expect(client.saveProject).toHaveBeenCalledWith(expect.objectContaining({ id: undefined, name: 'Beta', pattern: usePatternStore.getState().pattern }));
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
    expect(client.saveProject).toHaveBeenCalledWith(expect.objectContaining({ id: 'b-2', name: 'Beta', pattern: usePatternStore.getState().pattern }));
  });

  it('newProject reset le pattern, vide currentProject et arme suppressDirty', () => {
    useProjectStore.getState().setSaved({ id: 'b-2', name: 'Beta' });
    newProject();
    expect(useProjectStore.getState().currentProject).toBeNull();
    expect(consumeSuppressDirty()).toBe(true);
    // Le song-store doit être vide (aucun clip)
    const song = useSongStore.getState().song;
    expect(song.lanes.every((l) => l.clips.length === 0)).toBe(true);
  });

  it('removeProject vide currentProject si on supprime le projet courant', async () => {
    useProjectStore.getState().setSaved({ id: 'b-2', name: 'Beta' });
    vi.mocked(client.deleteProject).mockResolvedValue({ ok: true });
    await removeProject('b-2');
    expect(useProjectStore.getState().currentProject).toBeNull();
  });

  it('restoreSession charge le pattern et le projet, et arme suppressDirty', async () => {
    const pattern = { ...INITIAL_PATTERN, bpm: 150 };
    vi.mocked(client.loadSession).mockResolvedValue({ pattern, currentProject: { id: 'a-1', name: 'Alpha' }, song: null });
    await restoreSession();
    expect(usePatternStore.getState().pattern.bpm).toBe(150);
    expect(useProjectStore.getState().currentProject).toEqual({ id: 'a-1', name: 'Alpha' });
    expect(consumeSuppressDirty()).toBe(true);
  });

  it('openProject sur projet introuvable (null) ne change rien et n\'arme pas suppress', async () => {
    vi.mocked(client.openProject).mockResolvedValue(null);
    await openProject('absent');
    expect(useProjectStore.getState().currentProject).toBeNull();
    expect(consumeSuppressDirty()).toBe(false);
  });

  it('openProject avale un rejet IPC sans throw', async () => {
    vi.mocked(client.openProject).mockRejectedValue(new Error('ipc down'));
    await expect(openProject('x')).resolves.toBeUndefined();
  });

  it('removeProject en erreur ne vide pas currentProject', async () => {
    useProjectStore.getState().setSaved({ id: 'b-2', name: 'Beta' });
    vi.mocked(client.deleteProject).mockResolvedValue({ error: 'fs error' });
    await removeProject('b-2');
    expect(useProjectStore.getState().currentProject).toEqual({ id: 'b-2', name: 'Beta' });
  });

  it('saveProject n\'arme pas suppressDirty', async () => {
    vi.mocked(client.saveProject).mockResolvedValue({ ok: true, meta: { id: 'b-2', name: 'Beta', savedAt: 't' } });
    await saveProject('Beta');
    expect(consumeSuppressDirty()).toBe(false);
  });

  it('saveProject transmet le song courant au client', async () => {
    vi.mocked(client.saveProject).mockResolvedValue({ ok: true, meta: { id: 'b-3', name: 'Gamma', savedAt: 't' } });
    const song = useSongStore.getState().song;
    await saveProject('Gamma');
    expect(client.saveProject).toHaveBeenCalledWith(
      expect.objectContaining({ song }),
    );
  });
});
