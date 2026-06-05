# M3 — Presets — Spec de design

**Date :** 2026-06-06
**Auteur :** Fabrice Morin (brainstormé avec Claude)
**Statut :** Validé par l'utilisateur, prêt pour le plan d'implémentation
**Spec parente :** [`2026-06-05-techno-learning-app-design.md`](./2026-06-05-techno-learning-app-design.md)
**Tranche précédente :** [`2026-06-05-m0-m2-boucle-coeur-jouable-design.md`](./2026-06-05-m0-m2-boucle-coeur-jouable-design.md) (mergée)

---

## Contexte

M0–M2 (boucle cœur jouable) sont mergés : app Electron, store Zustand `PatternBridge`
validé par un schéma Zod partagé, AudioEngine Tone.js (4 rôles fixes kick/clap/hat/bass).
**M3 ajoute la bibliothèque de presets** : charger des presets dans la Sandbox. C'est le
**premier IPC métier** du projet (M0 n'en avait aucun : le PresetLoader tourne dans le main).

Rappel des milestones restants après M3 : M4 Tuteur IA · M5 Persistance.

## Objectif de la tranche

Parcourir une bibliothèque de presets filtrée (famille / catégorie / recherche), double-cliquer
sur un preset → il s'applique au store et l'AudioEngine le reflète immédiatement.

## Décisions de cadrage (validées au brainstorm)

1. **3 catégories : Kit · Bass · Pattern.** « Lead » du mockup est **retiré** (pas de voix lead
   dans le modèle M2 à 4 rôles fixes ; à revisiter si une 5e voix est ajoutée plus tard).
2. **Kit/Bass = son seul, pas de rythme.** Un Kit porte le sound-design des 3 voix drum ; un
   Bass celui de la basse. Charger échange les *sons*, garde le rythme courant. Seul un Pattern
   porte le rythme. → aucune réconciliation 16/32 pour les presets partiels.
3. **Contenu : les 5 sous-genres Tier 1 complets** (hard-techno, frenchcore, forest, trance,
   drum-and-bass), chacun Kit + Bass + Pattern (~15 JSON). À caler à l'oreille par l'utilisateur.

---

## Schéma de preset (`src/shared/preset-schema.ts`, nouveau fichier)

Importe `PatternSchema`, `ROLES`, `SYNTH_PARAM_KEYS` depuis `schema.ts`. Un preset de son =
une piste **sans** `steps`/`velocities`.

```ts
import { z } from 'zod';
import { ROLES, SYNTH_PARAM_KEYS, PatternSchema } from './schema';

// Sound-design d'une voix : tout sauf le rythme (steps/velocities).
export const VoiceSoundSchema = z
  .object({
    role: z.enum(ROLES),
    synthParams: z.record(z.string(), z.number().min(0).max(1)),
    level: z.number().min(0).max(1),
    filter: z.object({
      type: z.enum(['lp', 'hp', 'off']),
      cutoff: z.number().min(20).max(20000),
      resonance: z.number().min(0).max(1),
    }),
    sends: z.object({
      reverb: z.number().min(0).max(1),
      delay: z.number().min(0).max(1),
    }),
  })
  .superRefine((v, ctx) => {
    // mêmes invariants que TrackSchema : clés synthParams = exactement celles du rôle
    const allowed = new Set<string>(SYNTH_PARAM_KEYS[v.role]);
    for (const k of Object.keys(v.synthParams))
      if (!allowed.has(k)) ctx.addIssue({ code: z.ZodIssueCode.custom, message: `clé synthParams "${k}" invalide pour le rôle ${v.role}` });
    for (const k of SYNTH_PARAM_KEYS[v.role])
      if (!(k in v.synthParams)) ctx.addIssue({ code: z.ZodIssueCode.custom, message: `clé synthParams requise "${k}" manquante pour le rôle ${v.role}` });
  });

const meta = { id: z.string(), name: z.string(), subGenre: z.string() };

export const PresetSchema = z.discriminatedUnion('category', [
  z.object({
    ...meta,
    category: z.literal('kit'),
    voices: z.object({ kick: VoiceSoundSchema, clap: VoiceSoundSchema, hat: VoiceSoundSchema }),
  }),
  z.object({ ...meta, category: z.literal('bass'), voice: VoiceSoundSchema }),
  z.object({ ...meta, category: z.literal('pattern'), pattern: PatternSchema }),
]);

export type VoiceSound = z.infer<typeof VoiceSoundSchema>;
export type Preset = z.infer<typeof PresetSchema>;
```

Notes :
- Pour un Kit, chaque `VoiceSound` doit avoir le bon `role` (kick/clap/hat) ; pour un Bass,
  `voice.role === 'bass'`. Validé par un `.superRefine` au niveau de chaque variante (rôle attendu).
- `discriminatedUnion` sur `category` ne fonctionne qu'avec des variantes `z.object` non raffinées
  au niveau racine → mettre les `.superRefine` de cohérence de rôle **sur `PresetSchema` global**
  (un `.superRefine` après le `discriminatedUnion`) plutôt que sur chaque membre, pour ne pas
  casser le discriminant. (Détail d'implémentation à respecter : le discriminant `category` reste
  un `z.literal` direct.)

## Application au store

Deux actions ajoutées au PatternBridge (`src/renderer/store/pattern-store.ts`) :

- `loadPattern(p: Pattern)` → remplace `pattern` par `p`, remet `currentStep` à 0. (`isPlaying`
  inchangé ; l'AudioEngine, abonné, reflète via sa subscription existante.)
- `applyVoiceSound(role: Role, sound: VoiceSound)` → met à jour `synthParams`, `filter`, `sends`,
  `level` de la piste de ce rôle ; **préserve `steps` et `velocities`**.

`src/renderer/presets/apply.ts` mappe un `Preset` vers ces actions :
- `kit` → `applyVoiceSound('kick', …)`, `applyVoiceSound('clap', …)`, `applyVoiceSound('hat', …)`.
- `bass` → `applyVoiceSound('bass', preset.voice)`.
- `pattern` → `loadPattern(preset.pattern)`.

L'AudioEngine reflète automatiquement (rebuild de la `Tone.Sequence` seulement si `numSteps`
change, params/FX appliqués sur les nœuds vivants — comportement M2 déjà en place).

## IPC (premier IPC métier)

```
Renderer (PresetBrowser)                Main (Node)
  presets.list() ────────IPC──────────▶ ipcMain.handle('presets:list')
                                          └─ PresetLoader.scan() → { presets, invalid }
  presets.openUserDir() ──IPC──────────▶ ipcMain.handle('presets:openUserDir')
                                          └─ shell.openPath(userData/presets)
```

- **`src/main/presets/loader.ts`** — `scan(): Promise<{ presets: Preset[]; invalid: {path,error}[] }>` :
  - Dossiers : `resources/presets/<sous-genre>/*.json` (shippé, read-only) + `userData/presets/*.json` (user).
    Chemin shippé résolu via `app.isPackaged ? join(process.resourcesPath,'presets') : join(app.getAppPath(),'resources','presets')`.
    `userData` via `app.getPath('userData')`.
  - Chaque fichier : lecture, `JSON.parse`, `PresetSchema.safeParse`. Succès → ajouté ; échec
    (JSON ou Zod) → poussé dans `invalid` avec `path` + message, **jamais de throw**.
  - **Merge** : un preset user de même `id` qu'un shippé surcouche le shippé.
- **`src/main/ipc/preset-handler.ts`** — `registerPresetHandlers()` : `ipcMain.handle('presets:list', …)`
  et `ipcMain.handle('presets:openUserDir', …)`. Appelé depuis `src/main/index.ts` au démarrage.
- **Preload** (`src/preload/index.ts`) — étend l'API M0 :
  `presets: { list: () => ipcRenderer.invoke('presets:list'), openUserDir: () => ipcRenderer.invoke('presets:openUserDir') }`.
  Met à jour `preload.d.ts` (`window.sideseek.presets`).
- **`src/renderer/presets/client.ts`** — fin wrapper typé autour de `window.sideseek.presets`.

Sécurité Electron préservée (`contextIsolation`/`sandbox` inchangés ; canaux explicites,
read-only côté renderer).

## UI — `Screen4PresetBrowser.tsx` (câblé)

- Fetch `client.list()` au montage (état chargement → skeletons existants ; erreur → message).
- Filtres **famille** (Techno/Hardcore/Psy/Trance/DnB) via map `subGenre → famille`
  (`hard-techno→Techno`, `frenchcore→Hardcore`, `forest→Psy`, `trance→Trance`, `drum-and-bass→DnB`),
  **catégorie** (Tous/Kit/Bass/Pattern), et **recherche** texte sur le nom — tout côté client.
- Card « Charger » → `apply(preset)` (depuis `presets/apply.ts`). Visualizer : `GridMini` pour
  `pattern`, `WaveMini` pour `kit`/`bass` (cohérent mockup). Badge user/shipped depuis la source.
- Footer : `N presets · M invalides`. Bouton **Importer** → `client.openUserDir()`.
- **« Lead » retiré** des filtres catégorie.

## Contenu — 5 sous-genres Tier 1

`resources/presets/<sous-genre>/` avec, pour chacun, **un kit + un bass + un pattern** :

| Sous-genre | Famille | BPM | Pas | Fichiers |
|---|---|---|---|---|
| hard-techno | Techno | 150 | 16 | kit, bass, pattern |
| frenchcore | Hardcore | 200 | 16 | kit, bass, pattern |
| forest | Psy | 140 | 16 | kit, bass, pattern |
| trance | Trance | 138 | 16 | kit, bass, pattern |
| drum-and-bass | DnB | 174 | **32** | kit, bass, pattern |

Le pattern hard-techno réutilise/part de `INITIAL_PATTERN`. Chaque JSON valide `PresetSchema`.
⚠️ **Validation à l'oreille = utilisateur** (WSL headless) ; le dev valide la structure, pas le son.

## Gestion d'erreurs

| Panne | Stratégie |
|---|---|
| JSON corrompu / Zod invalide | Skippé par le loader, poussé dans `invalid` (compte en footer + `console.warn` du path). Panneau Settings dédié reporté (M5). |
| `presets:list` échoue (FS) | Ne throw pas ; retourne `{ presets:[], invalid:[…] }` ou remonte une erreur affichée dans le browser (message, pas de crash). |
| Preset cross-numSteps (pattern 32 sur app en 16) | `loadPattern` remplace tout y compris `numSteps` → cohérent (l'AudioEngine rebuild la Sequence). Kit/Bass = son seul → non concernés. |

## Stratégie de tests

### Unit (Vitest)
- **`PresetSchema`** : kit/bass/pattern valides + invalides (mauvais rôle dans un kit, clé
  synthParams manquante, pattern mal formé, catégorie inconnue).
- **`PresetLoader`** : fixtures presets valides + corrompus → vérifier le merge user>shipped (par
  `id`) et le skip des corrompus (présents dans `invalid`, absents de `presets`).
- **Actions store** : `loadPattern` remplace + reset currentStep ; `applyVoiceSound` met à jour le
  son **et préserve `steps`/`velocities`**.
- **`apply.ts`** : kit → 3 applyVoiceSound aux bons rôles ; bass → 1 ; pattern → loadPattern.
- **Presets Tier-1 réels** : un test charge les 15 JSON de `resources/presets/**` et asserte que
  tous passent `PresetSchema`.

### Manuel
- Câblage browser/IPC : double-clic charge bien dans la Sandbox (dev).
- **À l'oreille** : chaque preset Tier-1 sonne correct pour son sous-genre (utilisateur, Windows).

### Hors scope
Couverture, e2e Playwright (milestone ultérieur), régression visuelle.

## Hors scope M3 (reporté)

Wizard de création de preset (MVP = éditer le JSON à la main) · panneau « presets invalides »
dans Settings · `extraResources` electron-builder (packaging) · presets Tier 2 · sauvegarder un
pattern user comme preset (M5) · une vraie voix/rôle « lead ».
