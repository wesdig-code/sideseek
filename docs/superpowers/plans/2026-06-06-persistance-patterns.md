# Persistance des patterns (projets) — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Persister les patterns : auto-buffer de session (restauré au lancement) + bibliothèque de projets nommés (sauver/ouvrir/supprimer), pilotée depuis un menu projet dans la TopBar.

**Architecture:** Cœur de stockage testable dans le main (`storage.ts`, écriture atomique), exposé par IPC (`storage-handler.ts` + preload). Côté renderer : un `project-store` Zustand léger (currentProject + isDirty), un module d'orchestration `actions.ts`, un client IPC, et un hook racine `useProjectPersistence` qui restaure la session au montage et auto-sauve (débouncé) à chaque modif. La TopBar gagne un `ProjectMenu`.

**Tech Stack:** Electron (main IPC), React 18 + TS, Zustand, Zod, Vitest + @testing-library/react (jsdom).

Spec : `docs/superpowers/specs/2026-06-06-persistance-patterns-design.md`.

---

## Notes transverses (à lire avant de commencer)

- **npm via WSL uniquement** : `wsl -e bash -lic 'cd ~/dev/sideseek && npm <cmd>'` (node Windows échoue sur le chemin UNC). Édition des fichiers à \\wsl.localhost\Ubuntu\home\wesdi\dev\sideseek.
- **Tests** : Vitest, jsdom. Imports `describe/it/expect/vi/beforeEach/afterEach` depuis `'vitest'` (pas de globals). Pour les tests de composants : `cleanup()` en `afterEach`, assertions natives (pas de jest-dom).
- **Patterns de référence existants** (à imiter) : écriture atomique `src/main/settings/store.ts` ; IPC handler `src/main/ipc/settings-handler.ts` ; client renderer + test `src/renderer/settings/client.ts` (+ `.test.ts`) ; le `pattern-store` (`src/renderer/store/pattern-store.ts`) a déjà `loadPattern(p)` et `reset()`.
- **Stores Zustand = singletons module** : remettre à zéro en `beforeEach` (`usePatternStore.getState().reset()`, `useProjectStore.getState().newProject()`).
- **On commite directement sur `main`** (sujet de commit en ASCII).
- **Ordre des tâches** : 1 schéma → 2 storage core → 3 IPC/preload → 4 client → 5 store → 6 actions → 7 hook+App → 8 TopBar menu → 9 vérif. Les tâches 4-8 dépendent des précédentes.

---

## File Structure

**Créés :**
- `src/shared/project-schema.ts` — schémas Zod `ProjectMetaSchema`/`ProjectSchema`/`SessionSchema` + types. Source de vérité de la forme persistée.
- `src/shared/project-schema.test.ts`
- `src/main/storage/storage.ts` — cœur pur (prend chemins en params) : list/read/write/delete projets + read/write session. Écriture atomique.
- `src/main/storage/storage.test.ts`
- `src/main/ipc/storage-handler.ts` — endpoints IPC, résout les chemins userData, génère id/savedAt.
- `src/renderer/projects/client.ts` — wrappers IPC typés.
- `src/renderer/projects/client.test.ts`
- `src/renderer/store/project-store.ts` — état projet courant (currentProject, isDirty).
- `src/renderer/store/project-store.test.ts`
- `src/renderer/projects/actions.ts` — orchestration open/save/new/delete/restore + drapeau suppress-dirty.
- `src/renderer/projects/actions.test.ts`
- `src/renderer/projects/useProjectPersistence.ts` — hook racine (restore + autosave débouncé).
- `src/renderer/projects/useProjectPersistence.test.tsx`
- `src/renderer/components/ProjectMenu.tsx` — menu projet (nom + pastille + Nouveau/Sauver/Sauver sous…/Ouvrir).
- `src/renderer/components/ProjectMenu.test.tsx`

**Modifiés :**
- `src/preload/index.ts` — expose `projects` + `session`.
- `src/main/index.ts` — `registerStorageHandlers()`.
- `src/renderer/App.tsx` — monte `useProjectPersistence()`.
- `src/renderer/App.test.tsx` — mocke le hook.
- `src/renderer/components/TopBar.tsx` — remplace le label projet statique par `<ProjectMenu />`.

---

## Task 1: Schéma projet/session (Zod partagé)

**Files:**
- Create: `src/shared/project-schema.ts`
- Test: `src/shared/project-schema.test.ts`

- [ ] **Step 1: Write the failing test**

Create `src/shared/project-schema.test.ts` :

```ts
import { describe, it, expect } from 'vitest';
import { ProjectSchema, SessionSchema, ProjectMetaSchema } from './project-schema';
import { INITIAL_PATTERN } from '../renderer/store/initial-pattern';

describe('project-schema', () => {
  it('ProjectSchema accepte un projet avec un pattern valide', () => {
    const r = ProjectSchema.safeParse({ id: 'a-1', name: 'Test', savedAt: '2026-06-06T00:00:00.000Z', pattern: INITIAL_PATTERN });
    expect(r.success).toBe(true);
  });

  it('ProjectSchema rejette un pattern invalide', () => {
    const r = ProjectSchema.safeParse({ id: 'a-1', name: 'Test', savedAt: 'x', pattern: {} });
    expect(r.success).toBe(false);
  });

  it('ProjectMetaSchema exige id/name/savedAt', () => {
    expect(ProjectMetaSchema.safeParse({ id: 'a', name: 'b', savedAt: 'c' }).success).toBe(true);
    expect(ProjectMetaSchema.safeParse({ id: 'a' }).success).toBe(false);
  });

  it('SessionSchema accepte currentProject null', () => {
    const r = SessionSchema.safeParse({ pattern: INITIAL_PATTERN, currentProject: null });
    expect(r.success).toBe(true);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `wsl -e bash -lic 'cd ~/dev/sideseek && npm test -- project-schema'`
Expected: FAIL — cannot resolve `./project-schema`.

- [ ] **Step 3: Create `src/shared/project-schema.ts`**

```ts
import { z } from 'zod';
import { PatternSchema } from './schema';

// Métadonnées légères (liste de projets, sans le pattern complet).
export const ProjectMetaSchema = z.object({
  id: z.string(),
  name: z.string(),
  savedAt: z.string(), // ISO, posé par le main au write
});
export type ProjectMeta = z.infer<typeof ProjectMetaSchema>;

// Projet complet sur disque.
export const ProjectSchema = ProjectMetaSchema.extend({
  pattern: PatternSchema,
});
export type Project = z.infer<typeof ProjectSchema>;

// Buffer de travail : pattern courant + rattachement éventuel à un projet nommé.
export const SessionSchema = z.object({
  pattern: PatternSchema,
  currentProject: z.object({ id: z.string(), name: z.string() }).nullable(),
});
export type Session = z.infer<typeof SessionSchema>;
```

- [ ] **Step 4: Run test to verify it passes**

Run: `wsl -e bash -lic 'cd ~/dev/sideseek && npm test -- project-schema'`
Expected: 4 tests PASS. (Si `INITIAL_PATTERN` n'est pas accepté par `PatternSchema`, c'est un bug pré-existant à signaler — ne pas contourner.)

- [ ] **Step 5: Commit**

```bash
wsl -e bash -lic 'cd ~/dev/sideseek && git add src/shared/project-schema.ts src/shared/project-schema.test.ts && git commit -m ":sparkles: schema projet/session (Zod partage)"'
```

---

## Task 2: Cœur de stockage (main, testable)

**Files:**
- Create: `src/main/storage/storage.ts`
- Test: `src/main/storage/storage.test.ts`

- [ ] **Step 1: Write the failing test**

Create `src/main/storage/storage.test.ts` :

```ts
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
  id, name, savedAt, pattern: INITIAL_PATTERN,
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
    expect(() => deleteProject(dir, 'a-1')).not.toThrow(); // déjà absent
  });

  it('listProjects sur dossier absent renvoie []', () => {
    expect(listProjects(join(dir, 'nope'))).toEqual([]);
  });

  it('session round-trip + corrompue -> null', () => {
    const path = join(dir, 'session.json');
    expect(readSession(path)).toBeNull(); // absent
    writeSession(path, { pattern: INITIAL_PATTERN, currentProject: { id: 'a-1', name: 'Alpha' } });
    expect(readSession(path)?.currentProject?.id).toBe('a-1');
    writeFileSync(path, 'corrompu', 'utf-8');
    expect(readSession(path)).toBeNull();
  });

  it('write atomique ne laisse pas de .tmp', () => {
    writeProject(dir, project('a-1'));
    expect(readdirSync(dir).some((n) => n.endsWith('.tmp'))).toBe(false);
    expect(existsSync(join(dir, 'a-1.json'))).toBe(true);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `wsl -e bash -lic 'cd ~/dev/sideseek && npm test -- storage'`
Expected: FAIL — cannot resolve `./storage`.

- [ ] **Step 3: Create `src/main/storage/storage.ts`**

```ts
import { readFileSync, writeFileSync, renameSync, readdirSync, unlinkSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { ProjectSchema, SessionSchema, type Project, type ProjectMeta, type Session } from '../../shared/project-schema';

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
```

- [ ] **Step 4: Run test to verify it passes**

Run: `wsl -e bash -lic 'cd ~/dev/sideseek && npm test -- storage'`
Expected: 6 tests PASS.

- [ ] **Step 5: Commit**

```bash
wsl -e bash -lic 'cd ~/dev/sideseek && git add src/main/storage/storage.ts src/main/storage/storage.test.ts && git commit -m ":sparkles: storage core projets/session (write atomique, skip invalides)"'
```

---

## Task 3: IPC handler + preload + enregistrement

**Files:**
- Create: `src/main/ipc/storage-handler.ts`
- Modify: `src/main/index.ts`, `src/preload/index.ts`

Pas de test unitaire dédié : les handlers sont des wrappers minces autour du cœur (déjà testé Task 2) ; la validation se fait par typecheck + build + les tests renderer (client mocké). Tester ipcMain/app demanderait un mock Electron lourd, hors-proportion ici.

- [ ] **Step 1: Create `src/main/ipc/storage-handler.ts`**

```ts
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
    (_e, payload: { name: string; pattern: unknown; id?: string }): { ok: true; meta: ProjectMeta } | { error: string } => {
      try {
        const id = payload.id ?? makeId(payload.name);
        const savedAt = new Date().toISOString();
        const project = ProjectSchema.parse({ id, name: payload.name, savedAt, pattern: payload.pattern });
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

  // Best-effort : ne jamais remonter d'exception au renderer (autosave silencieux mais logué).
  ipcMain.handle('session:save', (_e, raw: unknown): void => {
    try {
      writeSession(sessionPath(), SessionSchema.parse(raw));
    } catch (e) {
      console.error('session:save', e);
    }
  });
}
```

- [ ] **Step 2: Enregistrer dans `src/main/index.ts`**

Ajouter l'import en tête (à côté des autres `registerXxxHandlers`) :

```ts
import { registerStorageHandlers } from './ipc/storage-handler';
```

Et dans `app.whenReady().then(() => { ... })`, ajouter l'appel à côté des autres :

```ts
  registerStorageHandlers();
```

(Le bloc devient : `registerPresetHandlers(); registerChatHandlers(); registerSettingsHandlers(); registerStorageHandlers(); createWindow();`.)

- [ ] **Step 3: Exposer dans `src/preload/index.ts`**

Ajouter les imports de types en tête :

```ts
import type { Project, ProjectMeta, Session } from '../shared/project-schema';
import type { Pattern } from '../shared/schema';
```

Ajouter ces deux clés dans l'objet `api` (après `presets`) :

```ts
  projects: {
    list: (): Promise<ProjectMeta[]> => ipcRenderer.invoke('projects:list'),
    open: (id: string): Promise<Project | null> => ipcRenderer.invoke('projects:open', id),
    save: (
      payload: { name: string; pattern: Pattern; id?: string },
    ): Promise<{ ok: true; meta: ProjectMeta } | { error: string }> => ipcRenderer.invoke('projects:save', payload),
    delete: (id: string): Promise<{ ok: true } | { error: string }> => ipcRenderer.invoke('projects:delete', id),
  },
  session: {
    load: (): Promise<Session | null> => ipcRenderer.invoke('session:load'),
    save: (session: Session): Promise<void> => ipcRenderer.invoke('session:save', session),
  },
```

(`window.sideseek` est typé `SideseekApi = typeof api` → ces clés deviennent disponibles automatiquement.)

- [ ] **Step 4: Vérifier**

Run: `wsl -e bash -lic 'cd ~/dev/sideseek && npm run typecheck && npm run build'`
Expected: typecheck clean ; build OK.

- [ ] **Step 5: Commit**

```bash
wsl -e bash -lic 'cd ~/dev/sideseek && git add src/main/ipc/storage-handler.ts src/main/index.ts src/preload/index.ts && git commit -m ":electric_plug: IPC projets/session + preload (6 canaux)"'
```

---

## Task 4: Client renderer (wrappers IPC typés)

**Files:**
- Create: `src/renderer/projects/client.ts`
- Test: `src/renderer/projects/client.test.ts`

- [ ] **Step 1: Write the failing test**

Create `src/renderer/projects/client.test.ts` :

```ts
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
    await saveSession({ pattern: INITIAL_PATTERN, currentProject: null });
    expect(session.load).toHaveBeenCalledOnce();
    expect(session.save).toHaveBeenCalledWith({ pattern: INITIAL_PATTERN, currentProject: null });
  });

  it('lève si le bridge est absent (hors Electron)', async () => {
    (globalThis as unknown as { window: unknown }).window = {};
    await expect(listProjects()).rejects.toThrow(/bridge projects indisponible/);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `wsl -e bash -lic 'cd ~/dev/sideseek && npm test -- projects/client'`
Expected: FAIL — cannot resolve `./client`.

- [ ] **Step 3: Create `src/renderer/projects/client.ts`**

```ts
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

export const listProjects = (): Promise<ProjectMeta[]> => bridge().list();
export const openProject = (id: string): Promise<Project | null> => bridge().open(id);
export const saveProject = (
  p: { name: string; pattern: Pattern; id?: string },
): Promise<{ ok: true; meta: ProjectMeta } | { error: string }> => bridge().save(p);
export const deleteProject = (id: string): Promise<{ ok: true } | { error: string }> => bridge().delete(id);
export const loadSession = (): Promise<Session | null> => sessionBridge().load();
export const saveSession = (s: Session): Promise<void> => sessionBridge().save(s);
```

- [ ] **Step 4: Run test to verify it passes**

Run: `wsl -e bash -lic 'cd ~/dev/sideseek && npm test -- projects/client'`
Expected: 6 tests PASS.

- [ ] **Step 5: Commit**

```bash
wsl -e bash -lic 'cd ~/dev/sideseek && git add src/renderer/projects/client.ts src/renderer/projects/client.test.ts && git commit -m ":sparkles: client renderer projets/session (wrappers IPC types)"'
```

---

## Task 5: project-store (état projet courant)

**Files:**
- Create: `src/renderer/store/project-store.ts`
- Test: `src/renderer/store/project-store.test.ts`

- [ ] **Step 1: Write the failing test**

Create `src/renderer/store/project-store.test.ts` :

```ts
import { describe, it, expect, beforeEach } from 'vitest';
import { useProjectStore } from './project-store';

beforeEach(() => useProjectStore.getState().newProject());

describe('project-store', () => {
  it('markDirty passe isDirty à true', () => {
    useProjectStore.getState().markDirty();
    expect(useProjectStore.getState().isDirty).toBe(true);
  });

  it('setSaved pose currentProject et éteint isDirty', () => {
    useProjectStore.getState().markDirty();
    useProjectStore.getState().setSaved({ id: 'a-1', name: 'Alpha' });
    expect(useProjectStore.getState().currentProject).toEqual({ id: 'a-1', name: 'Alpha' });
    expect(useProjectStore.getState().isDirty).toBe(false);
  });

  it('newProject réinitialise', () => {
    useProjectStore.getState().setSaved({ id: 'a-1', name: 'Alpha' });
    useProjectStore.getState().markDirty();
    useProjectStore.getState().newProject();
    expect(useProjectStore.getState().currentProject).toBeNull();
    expect(useProjectStore.getState().isDirty).toBe(false);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `wsl -e bash -lic 'cd ~/dev/sideseek && npm test -- project-store'`
Expected: FAIL — cannot resolve `./project-store`.

- [ ] **Step 3: Create `src/renderer/store/project-store.ts`**

```ts
import { create } from 'zustand';

export interface ProjectRef {
  id: string;
  name: string;
}

interface ProjectState {
  currentProject: ProjectRef | null;
  isDirty: boolean;
  markDirty: () => void;
  setSaved: (project: ProjectRef) => void;
  newProject: () => void;
}

// État léger du projet courant (le pattern lui-même reste dans usePatternStore).
export const useProjectStore = create<ProjectState>((set) => ({
  currentProject: null,
  isDirty: false,
  markDirty: () => set({ isDirty: true }),
  setSaved: (project) => set({ currentProject: project, isDirty: false }),
  newProject: () => set({ currentProject: null, isDirty: false }),
}));
```

- [ ] **Step 4: Run test to verify it passes**

Run: `wsl -e bash -lic 'cd ~/dev/sideseek && npm test -- project-store'`
Expected: 3 tests PASS.

- [ ] **Step 5: Commit**

```bash
wsl -e bash -lic 'cd ~/dev/sideseek && git add src/renderer/store/project-store.ts src/renderer/store/project-store.test.ts && git commit -m ":sparkles: project-store (currentProject + isDirty)"'
```

---

## Task 6: actions.ts (orchestration open/save/new/restore)

**Files:**
- Create: `src/renderer/projects/actions.ts`
- Test: `src/renderer/projects/actions.test.ts`

- [ ] **Step 1: Write the failing test**

Create `src/renderer/projects/actions.test.ts` :

```ts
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
```

- [ ] **Step 2: Run test to verify it fails**

Run: `wsl -e bash -lic 'cd ~/dev/sideseek && npm test -- projects/actions'`
Expected: FAIL — cannot resolve `./actions`.

- [ ] **Step 3: Create `src/renderer/projects/actions.ts`**

```ts
import { usePatternStore } from '../store/pattern-store';
import { useProjectStore } from '../store/project-store';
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
  const project = await client.openProject(id);
  if (!project) return;
  suppressNext = true;
  usePatternStore.getState().loadPattern(project.pattern);
  useProjectStore.getState().setSaved({ id: project.id, name: project.name });
}

// name fourni = "Sauver sous…" (nouvel id) ; sinon réécrit le projet courant.
export async function saveProject(name?: string): Promise<{ ok: true; meta: ProjectMeta } | { error: string }> {
  const { currentProject } = useProjectStore.getState();
  const finalName = (name ?? currentProject?.name ?? '').trim();
  if (!finalName) return { error: 'Nom de projet requis' };
  const pattern = usePatternStore.getState().pattern;
  const res = await client.saveProject({ id: name ? undefined : currentProject?.id, name: finalName, pattern });
  if ('error' in res) return res;
  useProjectStore.getState().setSaved(res.meta);
  return res;
}

export async function removeProject(id: string): Promise<{ ok: true } | { error: string }> {
  const res = await client.deleteProject(id);
  if ('ok' in res && useProjectStore.getState().currentProject?.id === id) {
    useProjectStore.getState().newProject();
  }
  return res;
}

export function newProject(): void {
  suppressNext = true;
  usePatternStore.getState().reset();
  useProjectStore.getState().newProject();
}

export async function restoreSession(): Promise<void> {
  const session = await client.loadSession();
  if (!session) return;
  suppressNext = true;
  usePatternStore.getState().loadPattern(session.pattern);
  if (session.currentProject) useProjectStore.getState().setSaved(session.currentProject);
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `wsl -e bash -lic 'cd ~/dev/sideseek && npm test -- projects/actions'`
Expected: 7 tests PASS.

- [ ] **Step 5: Commit**

```bash
wsl -e bash -lic 'cd ~/dev/sideseek && git add src/renderer/projects/actions.ts src/renderer/projects/actions.test.ts && git commit -m ":sparkles: actions projets (open/save/new/delete/restore + suppress-dirty)"'
```

---

## Task 7: Hook de persistance + montage dans App

**Files:**
- Create: `src/renderer/projects/useProjectPersistence.ts`
- Test: `src/renderer/projects/useProjectPersistence.test.tsx`
- Modify: `src/renderer/App.tsx`, `src/renderer/App.test.tsx`

- [ ] **Step 1: Write the failing test**

Create `src/renderer/projects/useProjectPersistence.test.tsx` :

```tsx
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, cleanup } from '@testing-library/react';

vi.mock('./client', () => ({
  loadSession: vi.fn().mockResolvedValue(null),
  saveSession: vi.fn().mockResolvedValue(undefined),
}));

import { loadSession, saveSession } from './client';
import { useProjectPersistence } from './useProjectPersistence';
import { usePatternStore } from '../store/pattern-store';
import { useProjectStore } from '../store/project-store';

function Harness() {
  useProjectPersistence();
  return null;
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.mocked(loadSession).mockClear();
  vi.mocked(saveSession).mockClear();
  usePatternStore.getState().reset();
  useProjectStore.getState().newProject();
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
    expect(saveSession).not.toHaveBeenCalled(); // débounce pas encore écoulé
    vi.advanceTimersByTime(500);
    expect(saveSession).toHaveBeenCalledOnce();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `wsl -e bash -lic 'cd ~/dev/sideseek && npm test -- useProjectPersistence'`
Expected: FAIL — cannot resolve `./useProjectPersistence`.

- [ ] **Step 3: Create `src/renderer/projects/useProjectPersistence.ts`**

```ts
import { useEffect } from 'react';
import { usePatternStore } from '../store/pattern-store';
import { useProjectStore } from '../store/project-store';
import { consumeSuppressDirty, restoreSession } from './actions';
import { saveSession } from './client';

const DEBOUNCE_MS = 500;

// Monté une seule fois à la racine (App). Restaure la session au montage, puis auto-sauve
// (débouncé) à chaque modif du pattern et marque le projet "dirty".
export function useProjectPersistence(): void {
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    void restoreSession();

    // Style identique à useAudioEngine : on suit le pattern via une variable capturée.
    let lastPattern = usePatternStore.getState().pattern;
    const unsub = usePatternStore.subscribe((s) => {
      if (s.pattern === lastPattern) return;
      lastPattern = s.pattern;
      if (consumeSuppressDirty()) return; // changement induit par open/new/restore
      useProjectStore.getState().markDirty();
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        void saveSession({
          pattern: usePatternStore.getState().pattern,
          currentProject: useProjectStore.getState().currentProject,
        }).catch((e) => console.error('session:save', e));
      }, DEBOUNCE_MS);
    });

    return () => {
      if (timer) clearTimeout(timer);
      unsub();
    };
  }, []);
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `wsl -e bash -lic 'cd ~/dev/sideseek && npm test -- useProjectPersistence'`
Expected: 2 tests PASS.

- [ ] **Step 5: Monter le hook dans `src/renderer/App.tsx`**

Ajouter l'import :

```ts
import { useProjectPersistence } from './projects/useProjectPersistence';
```

Et l'appeler en tête du composant `App`, juste après `useAudioEngine` :

```ts
  const { play, stop } = useAudioEngine();
  useProjectPersistence();
```

- [ ] **Step 6: Mettre à jour `src/renderer/App.test.tsx`**

Le hook accède aux IPC (absentes en jsdom) → le mocker comme `useAudioEngine`. Ajouter ce mock à côté du mock existant (en haut du fichier, avant `import App`) :

```ts
vi.mock('./projects/useProjectPersistence', () => ({
  useProjectPersistence: () => {},
}));
```

- [ ] **Step 7: Vérifier**

Run: `wsl -e bash -lic 'cd ~/dev/sideseek && npm run typecheck && npm test -- App && npm test -- useProjectPersistence'`
Expected: App 4/4 toujours verts, hook 2/2 verts, typecheck clean.

- [ ] **Step 8: Commit**

```bash
wsl -e bash -lic 'cd ~/dev/sideseek && git add src/renderer/projects/useProjectPersistence.ts src/renderer/projects/useProjectPersistence.test.tsx src/renderer/App.tsx src/renderer/App.test.tsx && git commit -m ":sparkles: hook de persistance (restore session + autosave debounce), monte dans App"'
```

---

## Task 8: Menu projet dans la TopBar

**Files:**
- Create: `src/renderer/components/ProjectMenu.tsx`
- Test: `src/renderer/components/ProjectMenu.test.tsx`
- Modify: `src/renderer/components/TopBar.tsx`

- [ ] **Step 1: Write the failing test**

Create `src/renderer/components/ProjectMenu.test.tsx` :

```tsx
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';

vi.mock('../projects/client', () => ({
  listProjects: vi.fn().mockResolvedValue([]),
}));
vi.mock('../projects/actions', () => ({
  newProject: vi.fn(),
  saveProject: vi.fn().mockResolvedValue({ ok: true, meta: { id: 'a', name: 'A', savedAt: 't' } }),
  openProject: vi.fn(),
  removeProject: vi.fn(),
}));

import { ProjectMenu } from './ProjectMenu';
import { newProject } from '../projects/actions';
import { useProjectStore } from '../store/project-store';

beforeEach(() => useProjectStore.getState().newProject());
afterEach(() => cleanup());

describe('ProjectMenu', () => {
  it("affiche 'untitled' par défaut, sans pastille", () => {
    render(<ProjectMenu />);
    expect(screen.getByText('untitled')).toBeTruthy();
    expect(screen.queryByTitle('Modifications non sauvegardées')).toBeNull();
  });

  it('affiche le nom du projet et la pastille quand dirty', () => {
    useProjectStore.getState().setSaved({ id: 'a-1', name: 'Warehouse' });
    useProjectStore.getState().markDirty();
    render(<ProjectMenu />);
    expect(screen.getByText('Warehouse')).toBeTruthy();
    expect(screen.getByTitle('Modifications non sauvegardées')).toBeTruthy();
  });

  it('ouvre le menu et "Nouveau" appelle actions.newProject', () => {
    render(<ProjectMenu />);
    fireEvent.click(screen.getByLabelText('Menu projet'));
    fireEvent.click(screen.getByText('Nouveau'));
    expect(newProject).toHaveBeenCalledOnce();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `wsl -e bash -lic 'cd ~/dev/sideseek && npm test -- ProjectMenu'`
Expected: FAIL — cannot resolve `./ProjectMenu`.

- [ ] **Step 3: Create `src/renderer/components/ProjectMenu.tsx`**

```tsx
import { useState } from 'react';
import { useProjectStore } from '../store/project-store';
import { listProjects } from '../projects/client';
import { newProject, saveProject, openProject, removeProject } from '../projects/actions';
import type { ProjectMeta } from '../../shared/project-schema';
import { IconChevron } from './icons';

export function ProjectMenu() {
  const currentProject = useProjectStore((s) => s.currentProject);
  const isDirty = useProjectStore((s) => s.isDirty);
  const [open, setOpen] = useState(false);
  const [projects, setProjects] = useState<ProjectMeta[] | null>(null);
  const [naming, setNaming] = useState(false);
  const [nameInput, setNameInput] = useState('');
  const [error, setError] = useState<string | null>(null);

  const name = currentProject?.name ?? 'untitled';

  const refresh = () => {
    listProjects()
      .then(setProjects)
      .catch(() => setProjects([]));
  };

  const toggle = () => {
    setOpen((v) => {
      const next = !v;
      if (next) {
        setError(null);
        setNaming(false);
        setNameInput('');
        refresh();
      }
      return next;
    });
  };

  const doSave = async () => {
    setError(null);
    if (currentProject) {
      const res = await saveProject();
      if ('error' in res) {
        setError(res.error);
        return;
      }
      setOpen(false);
    } else {
      setNaming(true);
    }
  };

  const submitName = async () => {
    const n = nameInput.trim();
    if (!n) return;
    const res = await saveProject(n);
    if ('error' in res) {
      setError(res.error);
      return;
    }
    setNameInput('');
    setNaming(false);
    setOpen(false);
  };

  return (
    <div className="relative">
      <button
        onClick={toggle}
        aria-label="Menu projet"
        className="flex items-center gap-2 text-sm text-muted hover:text-txt transition"
      >
        {isDirty && (
          <span className="w-1.5 h-1.5 rounded-full bg-magenta" title="Modifications non sauvegardées" />
        )}
        <span className="text-txt/90 max-w-[160px] truncate">{name}</span>
        <IconChevron s={12} />
      </button>

      {open && (
        <div className="absolute left-0 top-full mt-2 w-64 rounded-lg bg-surface border border-edge shadow-xl z-50 p-1.5 text-[13px]">
          <button
            onClick={() => {
              newProject();
              setOpen(false);
            }}
            className="w-full text-left px-2.5 h-8 rounded-md text-txt/90 hover:bg-elevated transition"
          >
            Nouveau
          </button>
          <button
            onClick={() => void doSave()}
            className="w-full text-left px-2.5 h-8 rounded-md text-txt/90 hover:bg-elevated transition"
          >
            Sauver
          </button>
          <button
            onClick={() => {
              setNaming(true);
              setError(null);
            }}
            className="w-full text-left px-2.5 h-8 rounded-md text-txt/90 hover:bg-elevated transition"
          >
            Sauver sous…
          </button>

          {naming && (
            <div className="px-1.5 py-1.5">
              <input
                autoFocus
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void submitName();
                }}
                placeholder="Nom du projet…"
                aria-label="Nom du projet"
                className="w-full bg-deep border border-acid/40 rounded-md px-2 h-8 text-txt outline-none"
              />
            </div>
          )}

          {error && <div className="px-2.5 py-1.5 text-[12px] text-danger/90">{error}</div>}

          <div className="my-1.5 h-px bg-edge" />
          <div className="px-2.5 pb-1 font-mono text-[10px] uppercase tracking-wide text-muted">Ouvrir</div>
          <div className="max-h-48 overflow-y-auto">
            {projects === null ? (
              <div className="px-2.5 py-1.5 text-muted text-[12px]">…</div>
            ) : projects.length === 0 ? (
              <div className="px-2.5 py-1.5 text-muted text-[12px]">Aucun projet sauvegardé.</div>
            ) : (
              projects.map((p) => (
                <div key={p.id} className="group flex items-center gap-1 rounded-md hover:bg-elevated transition">
                  <button
                    onClick={() => {
                      void openProject(p.id);
                      setOpen(false);
                    }}
                    className="flex-1 text-left px-2.5 h-8 text-txt/90 truncate"
                  >
                    {p.name}
                  </button>
                  <button
                    onClick={async () => {
                      await removeProject(p.id);
                      refresh();
                    }}
                    aria-label={`Supprimer ${p.name}`}
                    className="px-2 h-8 text-muted hover:text-danger transition"
                  >
                    ✕
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
```

- [ ] **Step 4: Brancher dans `src/renderer/components/TopBar.tsx`**

Ajouter l'import en tête :

```ts
import { ProjectMenu } from './ProjectMenu';
```

Remplacer le bloc du label projet statique :

```tsx
      {/* label projet : sous-genre courant (pas de pastille "non sauvegardé" — persistance = M5) */}
      <div className="flex items-center gap-2 text-sm text-muted">
        <span className="text-txt/90">Sandbox</span>
        <span className="font-mono text-[11px] text-acid">· {subGenre.replace(/-/g, ' ')}</span>
      </div>
```

par :

```tsx
      {/* menu projet (nom + pastille non-sauvegardé) + sous-genre courant */}
      <div className="flex items-center gap-2 text-sm text-muted">
        <ProjectMenu />
        <span className="font-mono text-[11px] text-acid">· {subGenre.replace(/-/g, ' ')}</span>
      </div>
```

(Le sélecteur `subGenre` reste utilisé — ne pas le retirer.)

- [ ] **Step 5: Run tests to verify they pass**

Run: `wsl -e bash -lic 'cd ~/dev/sideseek && npm test -- ProjectMenu && npm test -- TopBar && npm test -- App'`
Expected: ProjectMenu 3/3, TopBar 7/7 (inchangés), App 4/4 (inchangés) — tous verts.

- [ ] **Step 6: Commit**

```bash
wsl -e bash -lic 'cd ~/dev/sideseek && git add src/renderer/components/ProjectMenu.tsx src/renderer/components/ProjectMenu.test.tsx src/renderer/components/TopBar.tsx && git commit -m ":sparkles: menu projet TopBar (Nouveau/Sauver/Sauver sous/Ouvrir + pastille dirty)"'
```

---

## Task 9: Vérification globale + mémoire

**Files:** aucun (validation).

- [ ] **Step 1: Suite complète + typecheck + build**

Run: `wsl -e bash -lic 'cd ~/dev/sideseek && npm run typecheck && npm test && npm run build'`
Expected: typecheck clean ; suite verte (121 existants + ~24 nouveaux) ; build OK.

- [ ] **Step 2: Validation manuelle (Windows / Electron)**

`npm run dev` puis dans la fenêtre :
1. Faire un beat, fermer l'app, rouvrir → le beat est **restauré** (buffer de session).
2. Menu projet → **Sauver sous…** « warehouse_01 » → la pastille s'éteint, le nom s'affiche.
3. Modifier la grille → la **pastille « non sauvegardé »** réapparaît.
4. **Nouveau** → grille remise à zéro, nom `untitled`.
5. Menu projet → **Ouvrir** → « warehouse_01 » → le pattern revient.
6. **Supprimer** un projet depuis la liste → il disparaît.

- [ ] **Step 3: Mettre à jour la mémoire projet**

Mettre à jour `milestones-progress.md` : M5 persistance des **patterns** livrée (buffer session + bibliothèque de projets nommés, menu TopBar) ; reste de M5 = persistance historique chat (partie IA, reportée). Noter les fichiers clés (`storage.ts`, `storage-handler.ts`, `project-store.ts`, `projects/actions.ts`, `useProjectPersistence.ts`, `ProjectMenu.tsx`).

---

## Self-Review (effectuée à l'écriture)

- **Couverture spec** : buffer session + restore (T1 schéma, T2 storage, T6 restoreSession, T7 hook) ; bibliothèque nommée save/open/delete (T2/T3/T6/T8) ; pastille dirty (T5 store, T7 hook, T8 UI) ; écriture atomique (T2) ; gestion d'erreurs save explicite vs autosave best-effort (T3 handler, T8 UI error, T7 catch) ; skip JSON corrompu (T2) ; hors-Electron (T4 garde). Tests listés dans la spec → tous présents (storage core, schema, store, client, TopBar/ProjectMenu, hook). ✅
- **Placeholders** : aucun ; code complet partout. ✅
- **Cohérence des types/signatures** : `ProjectMeta`/`Project`/`Session` définis T1, réutilisés identiques en T2/T3/T4. Client (`listProjects/openProject/saveProject/deleteProject/loadSession/saveSession`) ↔ preload (`projects.{list,open,save,delete}` / `session.{load,save}`) ↔ handler (canaux `projects:*`/`session:*`) alignés. `actions.saveProject` appelle `client.saveProject({id,name,pattern})` conforme au type preload. `useProjectStore` API (`markDirty/setSaved/newProject` + `currentProject/isDirty`) identique entre T5 (déf), T6, T7, T8. `consumeSuppressDirty` exporté T6, consommé T7. Hook monté T7 dans App, mocké dans App.test T7. ✅
- **Collision de noms** : `actions.ts` importe le client via `import * as client` → pas de collision entre `actions.openProject` et `client.openProject`. ✅
