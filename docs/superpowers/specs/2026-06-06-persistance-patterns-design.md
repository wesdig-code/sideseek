# Persistance des patterns (projets) — design

> Date : 2026-06-06
> Spec parente : `docs/superpowers/specs/2026-06-05-techno-learning-app-design.md` (composant **Storage**)
> Contexte : fait suite au shell 3 colonnes (`2026-06-06-shell-principal-3-colonnes-design.md`).

## Contexte et objectif

Aujourd'hui tout l'état musical vit en mémoire (`usePatternStore`) : fermer l'app perd le
travail. La spec parente prévoit un **Storage** (`src/main/storage/storage.ts`) persistant les
patterns dans `userData/`. Cette tranche livre la **persistance des patterns uniquement**
(l'historique de chat / partie IA est explicitement reportée).

Trois décisions de cadrage validées :
1. **Bibliothèque nommée** : on sauvegarde un morceau sous un nom, dans une liste rechargeable.
2. **Concept « projets » séparé** des presets (presets = briques réutilisables ; projets = tes
   morceaux). Stockage distinct du `PresetLoader`.
3. **Auto-buffer + sauvegardes nommées** : l'état de travail est auto-enregistré en continu (le
   travail en cours survit toujours à la fermeture, même sans nom) ; en plus, des sauvegardes
   nommées explicites alimentent la bibliothèque.

## Modèle mental

- **Buffer de session** (`userData/session.json`) : auto-enregistré (débouncé) à chaque modif de
  pattern. Restauré au lancement → on reprend exactement où on s'était arrêté, **même sur un
  morceau jamais nommé**. C'est la protection « zéro perte ».
- **Bibliothèque de projets** (`userData/patterns/<id>.json`, un fichier par morceau) :
  sauvegardes nommées explicites, rechargeables et supprimables.
- **TopBar** : nom du projet courant (`untitled` si jamais nommé) + **pastille « non
  sauvegardé »** quand l'état diffère de la dernière sauvegarde nommée.

La distinction clé : le **buffer de session** protège le travail en cours en continu ; les
**projets nommés** sont des instantanés que l'utilisateur décide de garder.

## Architecture / composants

Chaque unité a une responsabilité claire et une interface testable indépendamment.

### `src/shared/project-schema.ts` (partagé renderer + main)

Réutilise le `PatternSchema` existant (`src/shared/schema.ts`).

```ts
// Métadonnées légères pour la liste (sans le pattern complet).
ProjectMetaSchema = { id: string, name: string, savedAt: string /* ISO */ }
// Projet complet sur disque.
ProjectSchema     = { id: string, name: string, savedAt: string, pattern: PatternSchema }
// Buffer de travail : pattern courant + rattachement éventuel à un projet nommé.
SessionSchema     = { pattern: PatternSchema, currentProject: { id: string, name: string } | null }
```

Types dérivés exportés : `Project`, `ProjectMeta`, `Session`. `id` = identifiant opaque généré
(slug du nom + suffixe court pour l'unicité). `savedAt` est une chaîne ISO posée par le main au
moment du write.

### `src/main/storage/storage.ts` (Main)

Cœur **testable** sans Electron (prend les chemins en paramètres), sur le modèle de `loader.ts`
et `settings/store.ts`. Écriture **atomique** (write `*.tmp` puis `rename`).

- `listProjects(dir): ProjectMeta[]` — lit tous les `*.json` du dossier, valide via
  `ProjectSchema`, **ignore** (sans throw) les fichiers absents/illisibles/invalides, renvoie les
  métadonnées triées par `savedAt` décroissant.
- `readProject(dir, id): Project | null`.
- `writeProject(dir, project): void` — write atomique de `<id>.json`.
- `deleteProject(dir, id): void` — suppression idempotente (id absent → no-op).
- `readSession(path): Session | null` — fichier absent/corrompu → `null`.
- `writeSession(path, session): void` — write atomique.

Un wrapper `scan`-like résout les chemins Electron via `import('electron')` dynamique :
`patternsDir = join(app.getPath('userData'), 'patterns')`, `sessionPath =
join(app.getPath('userData'), 'session.json')` ; crée `patternsDir` au besoin.

### `src/main/ipc/storage-handler.ts` (Main)

`registerStorageHandlers()` (enregistré dans `src/main/index.ts` aux côtés des autres) :
- `projects:list` → `ProjectMeta[]`
- `projects:open` (id) → `Project | null`
- `projects:save` (`{ name, pattern, id? }`) → `{ ok: true, meta: ProjectMeta } | { error: string }`
  (génère un `id` + `savedAt` si pas d'`id` fourni ; sinon réécrit le même `id`).
- `projects:delete` (id) → `{ ok: true } | { error: string }`
- `session:load` → `Session | null`
- `session:save` (`Session`) → `void` (best-effort ; les erreurs sont loguées côté main, jamais
  remontées en exception au renderer).

Tous les handlers `try/catch` : ne jamais crasher le renderer (renvoient une forme d'erreur).

### preload (`src/preload/index.ts`)

Expose `window.sideseek.projects` (`list/open/save/delete`) et `window.sideseek.session`
(`load/save`), typés.

### `src/renderer/projects/client.ts` (Renderer)

Wrappers IPC typés (sur le modèle de `presets/client.ts`), avec garde « bridge indisponible (hors
Electron) » qui remonte une erreur explicite.

### `src/renderer/store/project-store.ts` (Renderer)

État léger du projet courant, **séparé** du `pattern-store` (qui reste la source du pattern) :
- `currentProject: { id: string, name: string } | null`
- `isDirty: boolean`
- actions : `markDirty()`, `setSaved(meta)` (pose `currentProject` + `isDirty=false`),
  `newProject()` (`currentProject=null`, `isDirty=false`).

Le `pattern-store` ne change pas (il a déjà `loadPattern` et `reset`).

### `src/renderer/projects/useProjectPersistence.ts` (Renderer)

Hook monté **une fois à la racine** (`App`, comme `useAudioEngine`). Responsabilités :
1. **Au montage** : `session:load`. Si présent → `patternStore.loadPattern(session.pattern)` puis
   `projectStore.setSaved(...)` ou `newProject()` selon `session.currentProject`. Si absent → on
   reste sur l'`INITIAL_PATTERN` par défaut.
2. **Abonnement** aux changements de `pattern` (`usePatternStore.subscribe`) : marque
   `isDirty=true` et **auto-save session** (débounce ~500 ms) avec le pattern + `currentProject`
   courant. Le changement induit par la restauration initiale et par `loadPattern`/`reset` lors
   d'un Open/New ne doit pas re-marquer dirty : on **supprime le prochain flag** via un drapeau
   interne au hook (`suppressNextDirty`) posé par les opérations Open/New avant d'appeler
   `loadPattern`/`reset`.

> Mécanique du dirty retenue (pour lever toute ambiguïté) : le **hook** possède l'unique
> abonnement au `pattern`. Open/New posent `suppressNextDirty=true` juste avant de muter le
> pattern ; l'abonné consomme ce drapeau (return anticipé) puis reprend le marquage normal. Ainsi
> `isDirty` n'est jamais piloté depuis les actions de mutation du `pattern-store` (pas de
> modification des ~12 actions existantes).

### TopBar (existant — `src/renderer/components/TopBar.tsx`)

Le label projet actuel (`Sandbox · sous-genre`) devient un **menu projet** :
- Affiche `currentProject?.name ?? 'untitled'` + pastille néon si `isDirty`.
- Clic → menu déroulant : **Nouveau · Sauver · Sauver sous… · Ouvrir**.
  - *Sauver* : si `currentProject` existe → `projects:save({ id, name, pattern })` ; sinon se
    comporte comme *Sauver sous…*.
  - *Sauver sous…* : champ texte inline pour le nom → `projects:save({ name, pattern })`.
  - *Ouvrir* : liste des `ProjectMeta` (clic = ouvrir ; icône corbeille = supprimer).
  - *Nouveau* : `patternStore.reset()` + `projectStore.newProject()`.
- Le pattern courant est lu depuis `usePatternStore.getState().pattern` au moment du Save.

## Flux de données

```
Toute modif (grille, knobs, BPM, preset chargé, tool_use tuteur)
   → pattern-store (pattern change)
   → useProjectPersistence (abonné) → projectStore.markDirty() + session:save (débouncé)

Ouvrir : TopBar → projects:open(id) → patternStore.loadPattern(p) + projectStore.setSaved(meta)
Sauver : TopBar → projects:save(...) → {ok, meta} → projectStore.setSaved(meta)  (pastille éteinte)
Nouveau: TopBar → patternStore.reset() + projectStore.newProject()
Lancement: useProjectPersistence → session:load → restaure pattern + projectStore
```

## Gestion d'erreurs

- **Sauvegarde explicite** (write critique) : `projects:save`/`delete` renvoient `{ok}|{error}`.
  Le menu TopBar affiche un retour visible : succès → pastille éteinte ; échec → message d'erreur
  inline (pas de crash, pas de retry silencieux). Conforme à la spec parente.
- **Auto-save session** : best-effort. Échec → log côté main, l'édition continue sans
  interruption.
- **JSON corrompu** : un projet illisible est ignoré dans `listProjects` (comme le PresetLoader) ;
  une `session.json` corrompue → `null` → démarrage à blanc.
- **Hors Electron** (revue navigateur) : le client remonte « bridge indisponible » ; la TopBar
  dégrade proprement (menu projet désactivé / liste vide).

## Tests (Vitest)

- **`storage.ts`** (cœur, dossiers temp) : write→read round-trip d'un projet ; `listProjects` trie
  par `savedAt` et **ignore** un JSON invalide ; `deleteProject` idempotent ; session
  round-trip ; session corrompue → `null`. Write atomique (pas de `.tmp` résiduel).
- **`project-schema.ts`** : `ProjectSchema.parse` rejette un pattern invalide ; `SessionSchema`
  accepte `currentProject: null`.
- **`project-store.ts`** : `markDirty`→`isDirty true` ; `setSaved`→`currentProject` posé +
  `isDirty false` ; `newProject`→reset.
- **`client.ts`** : wrappers appellent les bons canaux IPC (IPC mockée) ; garde hors-Electron.
- **TopBar** : le menu projet rend Nouveau/Sauver/Ouvrir ; *Nouveau* appelle `reset` +
  `newProject` ; la pastille apparaît quand `isDirty`.
- **`useProjectPersistence`** (IPC mockée) : au montage, `session:load` non nul restaure le
  pattern ; une modif post-montage marque dirty et déclenche `session:save` (débounce simulé).
- Suite existante (121 tests) reste verte.

## Hors-scope (volontairement)

Historique de chat / persistance IA · export `.flp`/MIDI · dossiers/tags de projets · undo/
versions · renommer un projet existant (seulement « Sauver sous… ») · synchronisation multi-
device.
