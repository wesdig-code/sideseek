import { ipcMain, app } from 'electron';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import {
  listProjects,
  readProject,
  writeProject,
  deleteProject,
  readSession,
  writeSession,
} from '../storage/storage';
import { ProjectSchema, SessionSchema, type Project, type ProjectMeta, type Session } from '../../shared/project-schema';
import type { Song } from '../../shared/song-schema';

const patternsDir = (): string => join(app.getPath('userData'), 'patterns');
const sessionPath = (): string => join(app.getPath('userData'), 'session.json');

// id filename-safe : slug du nom + suffixe court (unicité). app-généré -> pas de path traversal.
function makeId(name: string): string {
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'projet';
  return `${slug}-${randomUUID().slice(0, 8)}`;
}

export function registerStorageHandlers(): void {
  ipcMain.handle('projects:list', (): ProjectMeta[] => {
    try {
      return listProjects(patternsDir());
    } catch {
      return [];
    }
  });

  ipcMain.handle('projects:open', (_e, id: string): Project | null => {
    try {
      return readProject(patternsDir(), id);
    } catch {
      return null;
    }
  });

  ipcMain.handle(
    'projects:save',
    (_e, payload: { name: string; pattern: unknown; song?: Song | null; id?: string }): { ok: true; meta: ProjectMeta } | { error: string } => {
      try {
        const id = payload.id ?? makeId(payload.name);
        const savedAt = new Date().toISOString();
        const project = ProjectSchema.parse({ id, name: payload.name, savedAt, pattern: payload.pattern, song: payload.song ?? null });
        writeProject(patternsDir(), project);
        return { ok: true, meta: { id, name: project.name, savedAt } };
      } catch (e) {
        return { error: e instanceof Error ? e.message : String(e) };
      }
    },
  );

  ipcMain.handle('projects:delete', (_e, id: string): { ok: true } | { error: string } => {
    try {
      deleteProject(patternsDir(), id);
      return { ok: true };
    } catch (e) {
      return { error: e instanceof Error ? e.message : String(e) };
    }
  });

  ipcMain.handle('session:load', (): Session | null => {
    try {
      return readSession(sessionPath());
    } catch {
      return null;
    }
  });

  ipcMain.handle('session:save', (_e, raw: unknown): void => {
    writeSession(sessionPath(), SessionSchema.parse(raw));
  });

  ipcMain.on('session:saveSync', (event, raw: unknown) => {
    try {
      writeSession(sessionPath(), SessionSchema.parse(raw));
      event.returnValue = { ok: true };
    } catch (e) {
      event.returnValue = { error: e instanceof Error ? e.message : String(e) };
    }
  });
}
