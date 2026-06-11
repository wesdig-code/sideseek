import { describe, it, expect, vi, beforeEach } from 'vitest';
import { listProjects, openProject, saveProject, deleteProject, loadSession, saveSession } from './client';
import { INITIAL_PATTERN } from '../store/initial-pattern';

const projects = { list: vi.fn(), open: vi.fn(), save: vi.fn(), delete: vi.fn() };
const session = { load: vi.fn(), save: vi.fn() };

beforeEach(() => {
  [...Object.values(projects), ...Object.values(session)].forEach((m) => m.mockReset());
  (globalThis as unknown as { window: unknown }).window = { sideseek: { projects, session } };
});

describe('projects client', () => {
  it('listProjects délègue à projects.list', async () => {
    projects.list.mockResolvedValue([]);
    expect(await listProjects()).toEqual([]);
    expect(projects.list).toHaveBeenCalledOnce();
  });

  it('openProject passe l\'id', async () => {
    projects.open.mockResolvedValue(null);
    await openProject('a-1');
    expect(projects.open).toHaveBeenCalledWith('a-1');
  });

  it('saveProject passe le payload', async () => {
    projects.save.mockResolvedValue({ ok: true, meta: { id: 'a-1', name: 'X', savedAt: 't' } });
    await saveProject({ name: 'X', pattern: INITIAL_PATTERN });
    expect(projects.save).toHaveBeenCalledWith({ name: 'X', pattern: INITIAL_PATTERN });
  });

  it('deleteProject passe l\'id', async () => {
    projects.delete.mockResolvedValue({ ok: true });
    await deleteProject('a-1');
    expect(projects.delete).toHaveBeenCalledWith('a-1');
  });

  it('loadSession / saveSession délèguent à session.*', async () => {
    session.load.mockResolvedValue(null);
    session.save.mockResolvedValue(undefined);
    await loadSession();
    await saveSession({ pattern: INITIAL_PATTERN, currentProject: null, song: null });
    expect(session.load).toHaveBeenCalledOnce();
    expect(session.save).toHaveBeenCalledWith({ pattern: INITIAL_PATTERN, currentProject: null, song: null });
  });

  it('lève si le bridge est absent (hors Electron)', async () => {
    (globalThis as unknown as { window: unknown }).window = {};
    await expect(listProjects()).rejects.toThrow(/bridge projects indisponible/);
  });

  it('lève si le bridge session est absent (hors Electron)', async () => {
    (globalThis as unknown as { window: unknown }).window = { sideseek: { projects } }; // session absent
    await expect(loadSession()).rejects.toThrow(/bridge session indisponible/);
  });
});
