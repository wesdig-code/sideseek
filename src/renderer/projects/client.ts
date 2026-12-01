import type { Project, ProjectMeta, Session } from '../../shared/project-schema';
import type { Pattern } from '../../shared/schema';
import type { Song } from '../../shared/song-schema';

// Le bridge n'existe que dans le renderer Electron (preload). Hors Electron (revue navigateur),
// bridge()/sessionBridge() lèvent ; les wrappers sont `async` pour que ce throw synchrone
// devienne un rejet de promesse — les appelants utilisent .catch()/await de façon uniforme.
const bridge = () => {
  const api = window.sideseek?.projects;
  if (!api) throw new Error('bridge projects indisponible (hors Electron ?)');
  return api;
};
const sessionBridge = () => {
  const api = window.sideseek?.session;
  if (!api) throw new Error('bridge session indisponible (hors Electron ?)');
  return api;
};

export const listProjects = async (): Promise<ProjectMeta[]> => bridge().list();
export const openProject = async (id: string): Promise<Project | null> => bridge().open(id);
export const saveProject = async (
  p: { name: string; pattern: Pattern; song?: Song | null; id?: string },
): Promise<{ ok: true; meta: ProjectMeta } | { error: string }> => bridge().save(p);
export const deleteProject = async (id: string): Promise<{ ok: true } | { error: string }> => bridge().delete(id);
export const loadSession = async (): Promise<Session | null> => sessionBridge().load();
export const saveSession = async (s: Session): Promise<void> => sessionBridge().save(s);
export const saveSessionSync = (s: Session): { ok: true } | { error: string } => sessionBridge().saveSync(s);
