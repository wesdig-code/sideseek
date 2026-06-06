import { readFileSync, writeFileSync, renameSync, readdirSync, unlinkSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { ProjectSchema, SessionSchema, type Project, type ProjectMeta, type Session } from '../../shared/project-schema';

// Défense en profondeur : un id sert de nom de fichier (`<id>.json`). On refuse tout id
// non filename-safe (séparateurs, "..") avant de construire un chemin.
function isSafeId(id: string): boolean {
  return /^[a-z0-9-]+$/.test(id);
}

// Écriture atomique : write tmp puis rename (évite un JSON tronqué si le disque lâche).
function atomicWrite(path: string, data: unknown): void {
  const tmp = path + '.tmp';
  writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf-8');
  renameSync(tmp, path);
}

// Liste les projets valides du dossier (ignore absent/illisible/invalide), triés savedAt desc.
export function listProjects(dir: string): ProjectMeta[] {
  let names: string[];
  try {
    names = readdirSync(dir);
  } catch {
    return [];
  }
  const metas: ProjectMeta[] = [];
  for (const n of names) {
    if (!n.endsWith('.json')) continue;
    try {
      const parsed = ProjectSchema.safeParse(JSON.parse(readFileSync(join(dir, n), 'utf-8')));
      if (parsed.success) metas.push({ id: parsed.data.id, name: parsed.data.name, savedAt: parsed.data.savedAt });
    } catch {
      /* skip illisible/non-JSON */
    }
  }
  return metas.sort((a, b) => (a.savedAt < b.savedAt ? 1 : -1));
}

export function readProject(dir: string, id: string): Project | null {
  if (!isSafeId(id)) return null;
  try {
    const parsed = ProjectSchema.safeParse(JSON.parse(readFileSync(join(dir, `${id}.json`), 'utf-8')));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export function writeProject(dir: string, project: Project): void {
  mkdirSync(dir, { recursive: true });
  atomicWrite(join(dir, `${project.id}.json`), ProjectSchema.parse(project));
}

// Idempotent : id absent -> no-op.
export function deleteProject(dir: string, id: string): void {
  if (!isSafeId(id)) return;
  try {
    unlinkSync(join(dir, `${id}.json`));
  } catch {
    /* déjà absent */
  }
}

export function readSession(path: string): Session | null {
  try {
    const parsed = SessionSchema.safeParse(JSON.parse(readFileSync(path, 'utf-8')));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export function writeSession(path: string, session: Session): void {
  atomicWrite(path, SessionSchema.parse(session));
}
