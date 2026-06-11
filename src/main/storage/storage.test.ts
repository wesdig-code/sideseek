import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtempSync, rmSync, writeFileSync, existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { listProjects, readProject, writeProject, deleteProject, readSession, writeSession } from './storage';
import { INITIAL_PATTERN } from '../../renderer/store/initial-pattern';
import type { Project } from '../../shared/project-schema';

let dir: string;
beforeEach(() => { dir = mkdtempSync(join(tmpdir(), 'sideseek-store-')); });
afterEach(() => { rmSync(dir, { recursive: true, force: true }); });

const project = (id: string, name = id, savedAt = '2026-01-01T00:00:00.000Z'): Project => ({
  id, name, savedAt, pattern: INITIAL_PATTERN, song: null,
});

describe('storage core', () => {
  it('write puis read round-trip', () => {
    writeProject(dir, project('a-1', 'Alpha'));
    const got = readProject(dir, 'a-1');
    expect(got?.name).toBe('Alpha');
    expect(got?.pattern.bpm).toBe(INITIAL_PATTERN.bpm);
  });

  it('listProjects trie par savedAt décroissant et ignore les JSON invalides', () => {
    writeProject(dir, project('a-1', 'Vieux', '2026-01-01T00:00:00.000Z'));
    writeProject(dir, project('b-2', 'Récent', '2026-02-01T00:00:00.000Z'));
    writeFileSync(join(dir, 'corrompu.json'), '{ pas du json', 'utf-8');
    const metas = listProjects(dir);
    expect(metas.map((m) => m.id)).toEqual(['b-2', 'a-1']);
  });

  it('deleteProject est idempotent', () => {
    writeProject(dir, project('a-1'));
    deleteProject(dir, 'a-1');
    expect(readProject(dir, 'a-1')).toBeNull();
    expect(() => deleteProject(dir, 'a-1')).not.toThrow();
  });

  it('listProjects sur dossier absent renvoie []', () => {
    expect(listProjects(join(dir, 'nope'))).toEqual([]);
  });

  it('session round-trip + corrompue -> null', () => {
    const path = join(dir, 'session.json');
    expect(readSession(path)).toBeNull();
    writeSession(path, { pattern: INITIAL_PATTERN, currentProject: { id: 'a-1', name: 'Alpha' }, song: null });
    expect(readSession(path)?.currentProject?.id).toBe('a-1');
    writeFileSync(path, 'corrompu', 'utf-8');
    expect(readSession(path)).toBeNull();
  });

  it('write atomique ne laisse pas de .tmp', () => {
    writeProject(dir, project('a-1'));
    expect(readdirSync(dir).some((n) => n.endsWith('.tmp'))).toBe(false);
    expect(existsSync(join(dir, 'a-1.json'))).toBe(true);
  });

  it('readProject/deleteProject refusent un id de traversal', () => {
    expect(readProject(dir, '../escape')).toBeNull();
    expect(() => deleteProject(dir, '../escape')).not.toThrow();
  });
});
