import { usePatternStore } from '../store/pattern-store';
import { useProjectStore } from '../store/project-store';
import { useSongStore } from '../arrangement/song-store';
import * as client from './client';
import type { ProjectMeta } from '../../shared/project-schema';

// Drapeau partagé avec useProjectPersistence : les chargements (open/new/restore) mutent le
// pattern sans devoir marquer "dirty". L'abonné du hook consomme ce drapeau.
let suppressNext = false;
export function consumeSuppressDirty(): boolean {
  if (suppressNext) {
    suppressNext = false;
    return true;
  }
  return false;
}

export async function openProject(id: string): Promise<void> {
  let project;
  try {
    project = await client.openProject(id);
  } catch (e) {
    console.error('openProject', e);
    return;
  }
  if (!project) return;
  suppressNext = true;
  usePatternStore.getState().loadPattern(project.pattern);
  // Synchroniser le song-store avec le projet chargé (même logique que restoreSession).
  if (project.song) {
    suppressNext = true;
    useSongStore.getState().loadSong(project.song);
  } else {
    suppressNext = true;
    useSongStore.getState().reset();
  }
  useProjectStore.getState().setSaved({ id: project.id, name: project.name });
}

// name fourni = "Sauver sous…" (nouvel id) ; sinon réécrit le projet courant.
export async function saveProject(name?: string): Promise<{ ok: true; meta: ProjectMeta } | { error: string }> {
  const { currentProject } = useProjectStore.getState();
  const finalName = (name ?? currentProject?.name ?? '').trim();
  if (!finalName) return { error: 'Nom de projet requis' };
  const pattern = usePatternStore.getState().pattern;
  const song = useSongStore.getState().song;
  const res = await client.saveProject({ id: name ? undefined : currentProject?.id, name: finalName, pattern, song });
  if ('error' in res) return res;
  useProjectStore.getState().setSaved({ id: res.meta.id, name: res.meta.name });
  return res;
}

export async function removeProject(id: string): Promise<{ ok: true } | { error: string }> {
  const res = await client.deleteProject(id);
  if ('ok' in res && useProjectStore.getState().currentProject?.id === id) {
    // On efface le rattachement projet mais on garde le pattern courant audible (pas de reset).
    useProjectStore.getState().newProject();
  }
  return res;
}

export function newProject(): void {
  suppressNext = true;
  usePatternStore.getState().reset();
  suppressNext = true;
  useSongStore.getState().reset();
  useProjectStore.getState().newProject();
}

export async function restoreSession(shouldRestore: () => boolean = () => true): Promise<void> {
  let session;
  try {
    session = await client.loadSession();
  } catch (e) {
    console.error('restoreSession', e);
    return;
  }
  if (!session || !shouldRestore()) return;
  suppressNext = true;
  usePatternStore.getState().loadPattern(session.pattern);
  // Charger le song dans la même fenêtre de suppression : on réarme suppressNext pour que
  // l'abonné song du hook ne marque pas le projet dirty après un restore.
  if (session.song) {
    suppressNext = true;
    useSongStore.getState().loadSong(session.song);
  }
  if (session.currentProject) useProjectStore.getState().setSaved(session.currentProject);
}
