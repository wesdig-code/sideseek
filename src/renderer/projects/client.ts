import type { Project, ProjectMeta, Session } from '../../shared/project-schema';
import type { Pattern } from '../../shared/schema';

// Le bridge n'existe que dans le renderer Electron (preload). Hors Electron (revue navigateur),
// on lève une erreur explicite (rattrapée par les appelants) plutôt qu'un accès undefined.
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

export const listProjects = (): Promise<ProjectMeta[]> => {
  try { return bridge().list(); } catch (e) { return Promise.reject(e); }
};
export const openProject = (id: string): Promise<Project | null> => {
  try { return bridge().open(id); } catch (e) { return Promise.reject(e); }
};
export const saveProject = (
  p: { name: string; pattern: Pattern; id?: string },
): Promise<{ ok: true; meta: ProjectMeta } | { error: string }> => {
  try { return bridge().save(p); } catch (e) { return Promise.reject(e); }
};
export const deleteProject = (id: string): Promise<{ ok: true } | { error: string }> => {
  try { return bridge().delete(id); } catch (e) { return Promise.reject(e); }
};
export const loadSession = (): Promise<Session | null> => {
  try { return sessionBridge().load(); } catch (e) { return Promise.reject(e); }
};
export const saveSession = (s: Session): Promise<void> => {
  try { return sessionBridge().save(s); } catch (e) { return Promise.reject(e); }
};
