# M0–M2 Boucle cœur jouable — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Transformer le mockup JSX statique en app Electron où l'on édite un pattern (pas, knobs, BPM, swing, 16↔32) et où **ça sonne** (kick/clap/hat/bass acid + filtres + sends reverb/delay + sidechain), sans LLM ni filesystem.

**Architecture:** App Electron via `electron-vite` (`src/main` · `src/preload` · `src/renderer`), fenêtre sécurisée (`contextIsolation:true`, `nodeIntegration:false`, `sandbox:true`). Source unique de l'état = store Zustand validé par un schéma Zod partagé (`src/shared`). L'AudioEngine (Tone.js, sans UI) s'abonne au store et joue ; la Sandbox UI (sans son) lit/écrit le store. Logique de scheduling extraite en fonctions pures testables.

**Tech Stack:** Electron, electron-vite, React 18, Vite 6, TypeScript, Tailwind, Zustand, Zod, Tone.js, Vitest.

---

## Toolchain WSL (rappel — vaut pour TOUTES les commandes de ce plan)

Le projet vit sur le FS WSL. **npm/node Windows échouent** sur le chemin UNC. Depuis l'agent (win32), préfixer chaque commande npm/node par WSL :

```
wsl -e bash -lic 'cd ~/dev/sideseek && <commande>'
```

Dans les steps ci-dessous, `Run:` donne la `<commande>` ; l'enrober systématiquement comme ci-dessus.

---

## Structure de fichiers (cible)

**Créés :**
- `electron.vite.config.ts` — config electron-vite (3 sections main/preload/renderer)
- `src/main/index.ts` — main process Electron, crée la BrowserWindow sécurisée
- `src/preload/index.ts` — preload minimal (`contextBridge` → `versions`)
- `src/preload/preload.d.ts` — typage de `window` exposé
- `src/shared/schema.ts` — schéma Zod Pattern/Track + types dérivés + clés synthParams par rôle
- `src/shared/schema.test.ts` — tests du schéma
- `src/renderer/store/initial-pattern.ts` — pattern hard-techno initial hardcodé
- `src/renderer/store/pattern-store.ts` — store Zustand + actions
- `src/renderer/store/pattern-store.test.ts` — tests du store
- `src/renderer/audio/scheduling.ts` — fonctions pures (events par step, steps kick)
- `src/renderer/audio/scheduling.test.ts` — tests des fonctions pures
- `src/renderer/audio/voices.ts` — factories de voix synthé Tone.js par rôle
- `src/renderer/audio/engine.ts` — AudioEngine (Tone.Transport + Sequence + voix + FX + abo store)
- `src/renderer/audio/engine.test.ts` — test fumée engine (Tone mocké)
- `src/renderer/audio/useAudioEngine.ts` — hook React branchant l'engine au cycle de vie
- `vitest.config.ts` — config Vitest (jsdom)

**Déplacés (M0) :**
- `index.html` → `src/renderer/index.html`
- `src/main.tsx` → `src/renderer/main.tsx`
- `src/App.tsx` → `src/renderer/App.tsx`
- `src/index.css` → `src/renderer/index.css`
- `src/vite-env.d.ts` → `src/renderer/vite-env.d.ts`

**Modifiés :**
- `package.json` — deps (electron, electron-vite, zustand, zod, tone, vitest, jsdom), scripts, champ `main`
- `src/renderer/screens/Screen2Sandbox.tsx` — câblage au store
- `src/renderer/components/primitives.tsx` — primitives rendues contrôlées (handlers)
- `tsconfig.*` — refléter la nouvelle structure
- `.gitignore` — ajouter `out/` (sortie electron-vite)

**Supprimés :** `vite.config.ts` (remplacé par `electron.vite.config.ts`).

---

# M0 — Fondation Electron

### Task 1: Initialiser git + installer les dépendances Electron

**Files:**
- Modify: `package.json`

- [ ] **Step 1: Initialiser le dépôt git (le dossier n'est pas encore un repo)**

Run: `git init && git add -A && git commit -m "chore: snapshot mockup UI avant migration Electron"`
Expected: un commit créé avec l'état actuel (mockups).

- [ ] **Step 2: Installer Electron + electron-vite**

Run: `npm install -D electron@^33 electron-vite@^2`
Expected: installation OK, `package.json` devtsDependencies mises à jour.

- [ ] **Step 3: Vérifier la version d'Electron**

Run: `npx electron --version`
Expected: affiche `v33.x.x` (ou la version installée), sans erreur.

- [ ] **Step 4: Commit**

Run: `git add -A && git commit -m ":heavy_plus_sign: add electron + electron-vite"`

---

### Task 2: Restructurer les fichiers selon la convention electron-vite

**Files:**
- Move: `index.html` → `src/renderer/index.html`
- Move: `src/main.tsx` → `src/renderer/main.tsx`
- Move: `src/App.tsx` → `src/renderer/App.tsx`
- Move: `src/index.css` → `src/renderer/index.css`
- Move: `src/vite-env.d.ts` → `src/renderer/vite-env.d.ts`

- [ ] **Step 1: Déplacer les fichiers du renderer**

Run: `mkdir -p src/renderer && git mv index.html src/renderer/index.html && git mv src/main.tsx src/renderer/main.tsx && git mv src/App.tsx src/renderer/App.tsx && git mv src/index.css src/renderer/index.css && git mv src/vite-env.d.ts src/renderer/vite-env.d.ts`
Expected: fichiers déplacés. `src/renderer/{screens,components,theme.ts}` déjà présents restent en place.

- [ ] **Step 2: Corriger le `<script>` de `src/renderer/index.html`**

Le `src` de l'entrée pointait sur `/src/main.tsx`. Le rendre relatif au nouveau dossier :

```html
    <script type="module" src="./main.tsx"></script>
```

(remplacer la ligne `<script type="module" src="/src/main.tsx"></script>`)

- [ ] **Step 3: Vérifier les imports relatifs de `main.tsx` et `App.tsx`**

`src/renderer/main.tsx` importe `./App.tsx` et `./index.css` → toujours corrects (même dossier).
`src/renderer/App.tsx` importe `./screens/...` et `./components/...` → toujours corrects (sous-dossiers de `src/renderer`).
Aucune modification attendue. Lire les deux fichiers pour confirmer.

- [ ] **Step 4: Commit**

Run: `git add -A && git commit -m ":truck: restructure renderer sous src/renderer (convention electron-vite)"`

---

### Task 3: Main process + preload sécurisés + config electron-vite

**Files:**
- Create: `src/main/index.ts`
- Create: `src/preload/index.ts`
- Create: `src/preload/preload.d.ts`
- Create: `electron.vite.config.ts`
- Delete: `vite.config.ts`

- [ ] **Step 1: Créer le main process `src/main/index.ts`**

```ts
import { app, BrowserWindow, shell } from 'electron';
import { join } from 'node:path';

function createWindow(): void {
  const win = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1100,
    minHeight: 720,
    backgroundColor: '#0a0a0f',
    show: false,
    autoHideMenuBar: true,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  win.on('ready-to-show', () => win.show());

  // Liens externes -> navigateur système, jamais dans l'app.
  win.webContents.setWindowOpenHandler(({ url }) => {
    void shell.openExternal(url);
    return { action: 'deny' };
  });

  // En dev, electron-vite expose l'URL du serveur Vite via cette variable.
  const devUrl = process.env['ELECTRON_RENDERER_URL'];
  if (devUrl) {
    void win.loadURL(devUrl);
  } else {
    void win.loadFile(join(__dirname, '../renderer/index.html'));
  }
}

app.whenReady().then(() => {
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
```

- [ ] **Step 2: Créer le preload `src/preload/index.ts`**

```ts
import { contextBridge } from 'electron';

// M0–M2 : aucun IPC métier (store + audio sont 100% renderer).
// On expose juste les versions, et on valide que contextBridge fonctionne.
const api = {
  versions: {
    electron: process.versions.electron,
    node: process.versions.node,
    chrome: process.versions.chrome,
  },
} as const;

contextBridge.exposeInMainWorld('sideseek', api);

export type SideseekApi = typeof api;
```

- [ ] **Step 3: Créer le typage `src/preload/preload.d.ts`**

```ts
import type { SideseekApi } from './index';

declare global {
  interface Window {
    sideseek: SideseekApi;
  }
}

export {};
```

- [ ] **Step 4: Créer `electron.vite.config.ts`**

```ts
import { resolve } from 'node:path';
import { defineConfig } from 'electron-vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  main: {
    build: { rollupOptions: { input: resolve(__dirname, 'src/main/index.ts') } },
  },
  preload: {
    build: { rollupOptions: { input: resolve(__dirname, 'src/preload/index.ts') } },
  },
  renderer: {
    root: resolve(__dirname, 'src/renderer'),
    build: {
      rollupOptions: { input: resolve(__dirname, 'src/renderer/index.html') },
    },
    plugins: [react()],
    server: {
      // joignable depuis un navigateur Windows même sans forwarding localhost WSL2
      host: true,
    },
  },
});
```

- [ ] **Step 5: Supprimer l'ancienne config Vite**

Run: `git rm vite.config.ts`
Expected: fichier supprimé (remplacé par `electron.vite.config.ts`).

- [ ] **Step 6: Commit**

Run: `git add -A && git commit -m ":sparkles: add electron main + preload sécurisés + config electron-vite"`

---

### Task 4: Scripts package.json + lancement de la fenêtre

**Files:**
- Modify: `package.json`
- Modify: `.gitignore`

- [ ] **Step 1: Mettre à jour `package.json` (champ `main` + scripts)**

Régler le champ `main` sur la sortie du build electron-vite et remplacer les scripts :

```json
  "main": "./out/main/index.js",
  "scripts": {
    "dev": "electron-vite dev",
    "build": "electron-vite build",
    "preview": "electron-vite preview",
    "typecheck": "tsc -b --noEmit",
    "test": "vitest run"
  },
```

- [ ] **Step 2: Ajouter `out/` au `.gitignore`**

Ajouter une ligne `out/` (sortie de build electron-vite) au fichier `.gitignore` existant.

- [ ] **Step 3: Lancer le dev et vérifier la fenêtre**

Run: `npm run dev`
Expected: une fenêtre Electron s'ouvre, fond sombre, affichant le sélecteur d'écran de `App.tsx` (mockups). Le renderer charge depuis le serveur Vite (HMR actif). Pas d'erreur `contextIsolation`/preload dans la console. Fermer la fenêtre (Ctrl+C dans le terminal) après vérification.

> NB pour l'agent : `npm run dev` est bloquant (ouvre une fenêtre GUI). Le lancer en background et vérifier l'absence d'erreur de démarrage dans les logs ; l'utilisateur valide visuellement.

- [ ] **Step 4: Vérifier le typecheck**

Run: `npm run typecheck`
Expected: PASS (la config tsconfig peut nécessiter d'inclure `src/main`, `src/preload`, `src/shared` — cf. Task 5 Step 0 si erreur de résolution).

- [ ] **Step 5: Commit**

Run: `git add -A && git commit -m ":sparkles: scripts electron-vite + fenêtre dev fonctionnelle (M0)"`

---

# M1 — Schéma partagé + PatternBridge

### Task 5: Outillage de test + schéma Zod (rôles, ranges)

**Files:**
- Modify: `package.json` (deps zod, vitest, jsdom)
- Create: `vitest.config.ts`
- Create: `src/shared/schema.ts`
- Test: `src/shared/schema.test.ts`

- [ ] **Step 0: Installer Zod + Vitest + jsdom**

Run: `npm install zod && npm install -D vitest jsdom @testing-library/react @testing-library/dom`
Expected: installation OK.

- [ ] **Step 1: Créer `vitest.config.ts`**

```ts
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.{ts,tsx}'],
  },
});
```

- [ ] **Step 2: Écrire le test du schéma (échoue d'abord)**

Create `src/shared/schema.test.ts` :

```ts
import { describe, it, expect } from 'vitest';
import { PatternSchema, SYNTH_PARAM_KEYS, makeEmptyTrack } from './schema';

const validTrack = (role: 'kick' | 'clap' | 'hat' | 'bass') => ({
  role,
  steps: Array(16).fill(false),
  velocities: Array(16).fill(0.8),
  synthParams: Object.fromEntries(SYNTH_PARAM_KEYS[role].map((k) => [k, 0.5])),
  level: 0.8,
  filter: { type: 'off' as const, cutoff: 1000, resonance: 0.2 },
  sends: { reverb: 0.2, delay: 0.1 },
});

const validPattern = {
  bpm: 150,
  swing: 0.26,
  numSteps: 16 as const,
  subGenre: 'hard-techno',
  tracks: [validTrack('kick'), validTrack('clap'), validTrack('hat'), validTrack('bass')],
  master: {
    sidechainAmount: 0.7,
    sidechainRelease: 120,
    reverbBus: { size: 0.4, decay: 2.1, mix: 0.28 },
    delayBus: { time: '3/8', feedback: 0.45, mix: 0.3 },
    level: 0.78,
  },
};

describe('PatternSchema', () => {
  it('accepte un pattern valide', () => {
    expect(PatternSchema.safeParse(validPattern).success).toBe(true);
  });

  it('rejette des steps de longueur != numSteps', () => {
    const bad = structuredClone(validPattern);
    bad.tracks[0].steps = Array(8).fill(false);
    expect(PatternSchema.safeParse(bad).success).toBe(false);
  });

  it('rejette un ordre de rôles incorrect', () => {
    const bad = structuredClone(validPattern);
    bad.tracks[0].role = 'bass';
    expect(PatternSchema.safeParse(bad).success).toBe(false);
  });

  it('rejette une clé synthParams inconnue pour le rôle', () => {
    const bad = structuredClone(validPattern);
    bad.tracks[0].synthParams = { cutoff: 0.5 }; // cutoff n'est pas une clé du kick
    expect(PatternSchema.safeParse(bad).success).toBe(false);
  });

  it('rejette un bpm hors borne', () => {
    const bad = structuredClone(validPattern);
    bad.bpm = 300;
    expect(PatternSchema.safeParse(bad).success).toBe(false);
  });

  it('makeEmptyTrack produit une piste valide de la bonne longueur', () => {
    const t = makeEmptyTrack('hat', 32);
    expect(t.steps).toHaveLength(32);
    expect(t.role).toBe('hat');
  });
});
```

- [ ] **Step 3: Lancer le test pour vérifier l'échec**

Run: `npx vitest run src/shared/schema.test.ts`
Expected: FAIL (`schema.ts` n'existe pas encore).

- [ ] **Step 4: Implémenter `src/shared/schema.ts`**

```ts
import { z } from 'zod';

export const ROLES = ['kick', 'clap', 'hat', 'bass'] as const;
export type Role = (typeof ROLES)[number];

// Clés de paramètres synthé valides par rôle (la "question ouverte" de la spec, tranchée).
export const SYNTH_PARAM_KEYS = {
  kick: ['tune', 'decay', 'punch', 'drive'],
  clap: ['tone', 'decay', 'spread', 'body'],
  hat: ['decay', 'tone', 'hpf', 'pan'],
  bass: ['cutoff', 'reso', 'glide', 'env'],
} as const satisfies Record<Role, readonly string[]>;

export const TrackSchema = z
  .object({
    role: z.enum(ROLES),
    steps: z.array(z.boolean()),
    velocities: z.array(z.number().min(0).max(1)),
    synthParams: z.record(z.number().min(0).max(1)),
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
  .superRefine((t, ctx) => {
    if (t.steps.length !== t.velocities.length) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'steps et velocities doivent avoir la même longueur' });
    }
    const allowed = new Set<string>(SYNTH_PARAM_KEYS[t.role]);
    for (const key of Object.keys(t.synthParams)) {
      if (!allowed.has(key)) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: `clé synthParams "${key}" invalide pour le rôle ${t.role}` });
      }
    }
  });

export const PatternSchema = z
  .object({
    bpm: z.number().min(60).max(250),
    swing: z.number().min(0).max(1),
    numSteps: z.union([z.literal(16), z.literal(32)]),
    subGenre: z.string(),
    tracks: z.tuple([TrackSchema, TrackSchema, TrackSchema, TrackSchema]),
    master: z.object({
      sidechainAmount: z.number().min(0).max(1),
      sidechainRelease: z.number().min(0).max(2000),
      reverbBus: z.object({ size: z.number(), decay: z.number(), mix: z.number().min(0).max(1) }),
      delayBus: z.object({ time: z.string(), feedback: z.number().min(0).max(1), mix: z.number().min(0).max(1) }),
      level: z.number().min(0).max(1),
    }),
  })
  .refine((p) => p.tracks.every((t) => t.steps.length === p.numSteps), {
    message: 'steps array length must match numSteps',
  })
  .refine((p) => p.tracks.map((t) => t.role).join() === 'kick,clap,hat,bass', {
    message: 'tracks must be ordered kick, clap, hat, bass',
  });

export type Track = z.infer<typeof TrackSchema>;
export type Pattern = z.infer<typeof PatternSchema>;

export function makeEmptyTrack(role: Role, numSteps: 16 | 32): Track {
  return {
    role,
    steps: Array(numSteps).fill(false),
    velocities: Array(numSteps).fill(0.8),
    synthParams: Object.fromEntries(SYNTH_PARAM_KEYS[role].map((k) => [k, 0.5])),
    level: 0.8,
    filter: { type: 'off', cutoff: 1000, resonance: 0.2 },
    sends: { reverb: 0, delay: 0 },
  };
}
```

- [ ] **Step 5: Lancer le test pour vérifier le succès**

Run: `npx vitest run src/shared/schema.test.ts`
Expected: PASS (6 tests verts).

- [ ] **Step 6: Commit**

Run: `git add -A && git commit -m ":sparkles: schéma Zod Pattern/Track (rôles fixes, synthParams par rôle)"`

---

### Task 6: Pattern initial hard-techno + validation au boot

**Files:**
- Create: `src/renderer/store/initial-pattern.ts`
- Test: ajout dans `src/shared/schema.test.ts`

- [ ] **Step 1: Écrire le test (le pattern initial doit passer Zod)**

Ajouter à `src/shared/schema.test.ts` :

```ts
import { INITIAL_PATTERN } from '../../renderer/store/initial-pattern';

describe('INITIAL_PATTERN', () => {
  it('est un pattern valide', () => {
    const res = PatternSchema.safeParse(INITIAL_PATTERN);
    expect(res.success).toBe(true);
  });
  it('fait 16 pas sur les 4 pistes', () => {
    expect(INITIAL_PATTERN.numSteps).toBe(16);
    INITIAL_PATTERN.tracks.forEach((t) => expect(t.steps).toHaveLength(16));
  });
});
```

- [ ] **Step 2: Lancer pour vérifier l'échec**

Run: `npx vitest run src/shared/schema.test.ts`
Expected: FAIL (`initial-pattern` n'existe pas).

- [ ] **Step 3: Implémenter `src/renderer/store/initial-pattern.ts`**

Reprend les steps/knobs du mockup `Screen2Sandbox.tsx` (hard techno 150 BPM). Les `synthParams` reprennent les valeurs `v` des knobs du mockup.

```ts
import type { Pattern, Track } from '../../shared/schema';

const s = (arr: number[]) => arr.map((n) => n === 1);
const vel = (n: number, v = 0.8) => Array(n).fill(v);

const kick: Track = {
  role: 'kick',
  steps: s([1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0]),
  velocities: vel(16, 0.9),
  synthParams: { tune: 0.28, decay: 0.55, punch: 0.65, drive: 0.3 },
  level: 0.82,
  filter: { type: 'off', cutoff: 1000, resonance: 0.2 },
  sends: { reverb: 0, delay: 0 },
};

const clap: Track = {
  role: 'clap',
  steps: s([0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0]),
  velocities: vel(16, 0.8),
  synthParams: { tone: 0.6, decay: 0.4, spread: 0.4, body: 0.55 },
  level: 0.6,
  filter: { type: 'off', cutoff: 1000, resonance: 0.2 },
  sends: { reverb: 0.4, delay: 0.25 },
};

const hat: Track = {
  role: 'hat',
  steps: s([1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1]),
  velocities: vel(16, 0.6),
  synthParams: { decay: 0.2, tone: 0.62, hpf: 0.7, pan: 0.5 },
  level: 0.48,
  filter: { type: 'off', cutoff: 1000, resonance: 0.2 },
  sends: { reverb: 0.1, delay: 0 },
};

const bass: Track = {
  role: 'bass',
  steps: s([1, 0, 1, 1, 0, 0, 1, 0, 1, 0, 1, 1, 0, 1, 0, 0]),
  velocities: vel(16, 0.85),
  synthParams: { cutoff: 0.5, reso: 0.62, glide: 0.25, env: 0.7 },
  level: 0.74,
  filter: { type: 'lp', cutoff: 740, resonance: 0.62 },
  sends: { reverb: 0, delay: 0.15 },
};

export const INITIAL_PATTERN: Pattern = {
  bpm: 150,
  swing: 0.26,
  numSteps: 16,
  subGenre: 'hard-techno',
  tracks: [kick, clap, hat, bass],
  master: {
    sidechainAmount: 0.7,
    sidechainRelease: 120,
    reverbBus: { size: 0.4, decay: 2.1, mix: 0.28 },
    delayBus: { time: '3/8', feedback: 0.45, mix: 0.3 },
    level: 0.78,
  },
};
```

- [ ] **Step 4: Lancer pour vérifier le succès**

Run: `npx vitest run src/shared/schema.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

Run: `git add -A && git commit -m ":sparkles: pattern hard-techno initial (repris du mockup)"`

---

### Task 7: Store Zustand + actions

**Files:**
- Create: `src/renderer/store/pattern-store.ts`
- Test: `src/renderer/store/pattern-store.test.ts`

- [ ] **Step 1: Installer Zustand**

Run: `npm install zustand`
Expected: installation OK.

- [ ] **Step 2: Écrire les tests du store (échoue d'abord)**

Create `src/renderer/store/pattern-store.test.ts` :

```ts
import { describe, it, expect, beforeEach } from 'vitest';
import { usePatternStore } from './pattern-store';
import { PatternSchema } from '../../shared/schema';

const reset = () => usePatternStore.getState().reset();

describe('patternStore', () => {
  beforeEach(reset);

  it('démarre sur un pattern valide', () => {
    expect(PatternSchema.safeParse(usePatternStore.getState().pattern).success).toBe(true);
  });

  it('toggleStep inverse une cellule', () => {
    const before = usePatternStore.getState().pattern.tracks[0].steps[1];
    usePatternStore.getState().toggleStep(0, 1);
    expect(usePatternStore.getState().pattern.tracks[0].steps[1]).toBe(!before);
  });

  it('setBpm clampe dans [60,250]', () => {
    usePatternStore.getState().setBpm(999);
    expect(usePatternStore.getState().pattern.bpm).toBe(250);
    usePatternStore.getState().setBpm(10);
    expect(usePatternStore.getState().pattern.bpm).toBe(60);
  });

  it('setNumSteps 16->32 complète les arrays', () => {
    usePatternStore.getState().setNumSteps(32);
    const p = usePatternStore.getState().pattern;
    expect(p.numSteps).toBe(32);
    p.tracks.forEach((t) => {
      expect(t.steps).toHaveLength(32);
      expect(t.velocities).toHaveLength(32);
    });
    expect(PatternSchema.safeParse(p).success).toBe(true);
  });

  it('setNumSteps 32->16 tronque à droite', () => {
    usePatternStore.getState().setNumSteps(32);
    usePatternStore.getState().toggleStep(0, 20); // pas au-delà de 16
    usePatternStore.getState().setNumSteps(16);
    expect(usePatternStore.getState().pattern.tracks[0].steps).toHaveLength(16);
  });

  it('setSynthParam met à jour la valeur', () => {
    usePatternStore.getState().setSynthParam(0, 'drive', 0.9);
    expect(usePatternStore.getState().pattern.tracks[0].synthParams.drive).toBe(0.9);
  });

  it('setFilter applique un patch partiel', () => {
    usePatternStore.getState().setFilter(3, { cutoff: 500 });
    expect(usePatternStore.getState().pattern.tracks[3].filter.cutoff).toBe(500);
  });

  it('setSend règle reverb/delay', () => {
    usePatternStore.getState().setSend(1, 'reverb', 0.9);
    expect(usePatternStore.getState().pattern.tracks[1].sends.reverb).toBe(0.9);
  });

  it('setSidechain règle le master', () => {
    usePatternStore.getState().setSidechain(0.33);
    expect(usePatternStore.getState().pattern.master.sidechainAmount).toBe(0.33);
  });

  it('setCurrentStep ne modifie pas le pattern', () => {
    usePatternStore.getState().setCurrentStep(5);
    expect(usePatternStore.getState().currentStep).toBe(5);
    expect(PatternSchema.safeParse(usePatternStore.getState().pattern).success).toBe(true);
  });
});
```

- [ ] **Step 3: Lancer pour vérifier l'échec**

Run: `npx vitest run src/renderer/store/pattern-store.test.ts`
Expected: FAIL (`pattern-store.ts` n'existe pas).

- [ ] **Step 4: Implémenter `src/renderer/store/pattern-store.ts`**

```ts
import { create } from 'zustand';
import type { Pattern, Track } from '../../shared/schema';
import { INITIAL_PATTERN } from './initial-pattern';

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

function resize<T>(arr: T[], len: number, fill: T): T[] {
  if (arr.length === len) return arr;
  if (arr.length > len) return arr.slice(0, len);
  return [...arr, ...Array(len - arr.length).fill(fill)];
}

interface PatternState {
  pattern: Pattern;
  isPlaying: boolean;
  currentStep: number;

  reset: () => void;
  toggleStep: (track: number, step: number) => void;
  setVelocity: (track: number, step: number, v: number) => void;
  setBpm: (v: number) => void;
  setSwing: (v: number) => void;
  setNumSteps: (n: 16 | 32) => void;
  setSynthParam: (track: number, key: string, v: number) => void;
  setFilter: (track: number, patch: Partial<Track['filter']>) => void;
  setSend: (track: number, kind: 'reverb' | 'delay', v: number) => void;
  setLevel: (track: number, v: number) => void;
  setSidechain: (amount: number) => void;
  setMaster: (patch: Partial<Pattern['master']>) => void;
  setPlaying: (p: boolean) => void;
  setCurrentStep: (i: number) => void;
}

// Immutabilité : on remplace toujours l'objet pattern (Zustand compare par référence).
const mutTrack = (p: Pattern, track: number, fn: (t: Track) => Track): Pattern => ({
  ...p,
  tracks: p.tracks.map((t, i) => (i === track ? fn(t) : t)) as Pattern['tracks'],
});

export const usePatternStore = create<PatternState>((set) => ({
  pattern: structuredClone(INITIAL_PATTERN),
  isPlaying: false,
  currentStep: 0,

  reset: () => set({ pattern: structuredClone(INITIAL_PATTERN), isPlaying: false, currentStep: 0 }),

  toggleStep: (track, step) =>
    set((s) => ({
      pattern: mutTrack(s.pattern, track, (t) => ({
        ...t,
        steps: t.steps.map((v, i) => (i === step ? !v : v)),
      })),
    })),

  setVelocity: (track, step, v) =>
    set((s) => ({
      pattern: mutTrack(s.pattern, track, (t) => ({
        ...t,
        velocities: t.velocities.map((x, i) => (i === step ? clamp(v, 0, 1) : x)),
      })),
    })),

  setBpm: (v) => set((s) => ({ pattern: { ...s.pattern, bpm: clamp(v, 60, 250) } })),
  setSwing: (v) => set((s) => ({ pattern: { ...s.pattern, swing: clamp(v, 0, 1) } })),

  setNumSteps: (n) =>
    set((s) => ({
      pattern: {
        ...s.pattern,
        numSteps: n,
        tracks: s.pattern.tracks.map((t) => ({
          ...t,
          steps: resize(t.steps, n, false),
          velocities: resize(t.velocities, n, 0.8),
        })) as Pattern['tracks'],
      },
    })),

  setSynthParam: (track, key, v) =>
    set((s) => ({
      pattern: mutTrack(s.pattern, track, (t) => ({
        ...t,
        synthParams: { ...t.synthParams, [key]: clamp(v, 0, 1) },
      })),
    })),

  setFilter: (track, patch) =>
    set((s) => ({ pattern: mutTrack(s.pattern, track, (t) => ({ ...t, filter: { ...t.filter, ...patch } })) })),

  setSend: (track, kind, v) =>
    set((s) => ({
      pattern: mutTrack(s.pattern, track, (t) => ({ ...t, sends: { ...t.sends, [kind]: clamp(v, 0, 1) } })),
    })),

  setLevel: (track, v) =>
    set((s) => ({ pattern: mutTrack(s.pattern, track, (t) => ({ ...t, level: clamp(v, 0, 1) })) })),

  setSidechain: (amount) =>
    set((s) => ({ pattern: { ...s.pattern, master: { ...s.pattern.master, sidechainAmount: clamp(amount, 0, 1) } } })),

  setMaster: (patch) => set((s) => ({ pattern: { ...s.pattern, master: { ...s.pattern.master, ...patch } } })),

  setPlaying: (p) => set({ isPlaying: p }),
  setCurrentStep: (i) => set({ currentStep: i }),
}));
```

- [ ] **Step 5: Lancer pour vérifier le succès**

Run: `npx vitest run src/renderer/store/pattern-store.test.ts`
Expected: PASS (toutes les assertions vertes).

- [ ] **Step 6: Commit**

Run: `git add -A && git commit -m ":sparkles: store Zustand PatternBridge + actions"`

---

### Task 8: Rendre les primitives contrôlées

Les primitives (`Knob`, `Fader`, `StepCell`) sont purement présentationnelles. On ajoute des callbacks **optionnels** (rétrocompat : les écrans non câblés continuent de marcher).

**Files:**
- Modify: `src/renderer/components/primitives.tsx`

- [ ] **Step 1: `Knob` — drag vertical → onChange**

Ajouter `onChange?: (v: number) => void` à `KnobProps`. Dans le composant, brancher un drag vertical (ns-resize) qui appelle `onChange`. Remplacer la `<div className="relative cursor-ns-resize" ...>` par une version avec handler :

```tsx
export interface KnobProps {
  value?: number;
  label: string;
  display: string;
  color?: string;
  size?: number;
  onChange?: (v: number) => void;
}
export function Knob({ value = 0.5, label, display, color = ACID, size = 46, onChange }: KnobProps) {
  // ... (calculs A0/A1/ang/arc inchangés) ...

  const onPointerDown = (e: React.PointerEvent) => {
    if (!onChange) return;
    e.preventDefault();
    const startY = e.clientY;
    const startV = value;
    const move = (ev: PointerEvent) => {
      const dv = (startY - ev.clientY) / 150; // 150px = pleine course
      onChange(Math.max(0, Math.min(1, startV + dv)));
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };

  return (
    <div className="group flex flex-col items-center gap-1.5 select-none">
      <div className="relative cursor-ns-resize" style={{ width: size, height: size }} onPointerDown={onPointerDown}>
        {/* svg inchangé */}
      </div>
      {/* label/display inchangé */}
    </div>
  );
}
```

(garder le corps SVG existant à l'identique, n'ajouter que `onPointerDown` et la prop.)

- [ ] **Step 2: `Fader` — même mécanique de drag**

Ajouter `onChange?: (v: number) => void` à `FaderProps` et un `onPointerDown` identique (course = `height`) sur le conteneur de la piste du fader.

- [ ] **Step 3: `StepCell` — onClick**

Ajouter `onClick?: () => void` à `StepCellProps` et le câbler sur la `<div>` racine (`onClick={onClick}`).

- [ ] **Step 4: Vérifier le typecheck**

Run: `npm run typecheck`
Expected: PASS.

- [ ] **Step 5: Commit**

Run: `git add -A && git commit -m ":lipstick: primitives contrôlées (Knob/Fader/StepCell onChange)"`

---

### Task 9: Câbler la Sandbox au store

**Files:**
- Modify: `src/renderer/screens/Screen2Sandbox.tsx`

- [ ] **Step 1: Remplacer les constantes hardcodées par des lectures du store**

Dans `Screen2Sandbox.tsx` :
- Supprimer les constantes `LANES`, `TRACKS`, `PLAYHEAD` et la valeur `26%`/`150`/`16` en dur.
- `Transport` lit `pattern.bpm`, `pattern.swing`, `pattern.numSteps`, `pattern.subGenre` via `usePatternStore`, et appelle `setBpm`/`setSwing`/`setNumSteps`. Le gros chiffre BPM devient éditable (input ou molette). Le toggle 16/32 appelle `setNumSteps`.
- `StepGrid` itère `pattern.tracks`, génère les colonnes selon `pattern.numSteps` (4×4 si 16, 8×4 si 32), met `active={track.steps[idx]}`, `playhead={idx === currentStep}`, et `onClick={() => toggleStep(trackIndex, idx)}` sur chaque `StepCell`. Le label/couleur de piste vient d'un mapping `role → {name,color}` local (kick=MAGENTA, autres=ACID, comme le mockup).
- `TrackPanel` reçoit l'index de piste ; ses 4 `Knob` lisent `track.synthParams[key]` (clés = `SYNTH_PARAM_KEYS[role]`) et appellent `setSynthParam`. Les faders Rev/Dly lisent `track.sends` → `setSend`. Le knob Vol → `setLevel`.
- `MasterRack` : le knob sidechain Amount lit `master.sidechainAmount` → `setSidechain` ; les knobs reverb/delay → `setMaster`.

> Garder le rendu visuel identique : on ne change que la source des valeurs et on ajoute les handlers. Le `display` de chaque knob peut rester une string dérivée simple (ex. `${Math.round(v*100)}%`).

- [ ] **Step 2: Vérifier le typecheck**

Run: `npm run typecheck`
Expected: PASS.

- [ ] **Step 3: Vérifier en dev (manuel)**

Run: `npm run dev`
Expected: dans l'écran Sandbox, cliquer une cellule la (dé)allume ; tourner un knob bouge l'arc ; changer 16↔32 redimensionne la grille. (Pas encore de son — M2.)

- [ ] **Step 4: Commit**

Run: `git add -A && git commit -m ":sparkles: Sandbox UI câblée au store (M1 complet)"`

---

# M2 — AudioEngine (Tone.js)

### Task 10: Fonctions pures de scheduling (TDD)

**Files:**
- Create: `src/renderer/audio/scheduling.ts`
- Test: `src/renderer/audio/scheduling.test.ts`

- [ ] **Step 1: Écrire les tests (échoue d'abord)**

Create `src/renderer/audio/scheduling.test.ts` :

```ts
import { describe, it, expect } from 'vitest';
import { stepEvents, kickTriggers } from './scheduling';
import { INITIAL_PATTERN } from '../store/initial-pattern';

describe('stepEvents', () => {
  it('retourne une entrée par piste active au step donné', () => {
    // step 0 : kick(on) + hat(on) + bass(on), clap(off)
    const ev = stepEvents(INITIAL_PATTERN, 0);
    const roles = ev.map((e) => e.role).sort();
    expect(roles).toEqual(['bass', 'hat', 'kick']);
  });

  it('porte la vélocité de la piste', () => {
    const ev = stepEvents(INITIAL_PATTERN, 0).find((e) => e.role === 'kick');
    expect(ev?.velocity).toBeCloseTo(0.9);
  });

  it('au step 4 : kick + clap + hat (bass off)', () => {
    const roles = stepEvents(INITIAL_PATTERN, 4).map((e) => e.role).sort();
    expect(roles).toEqual(['clap', 'hat', 'kick']);
  });
});

describe('kickTriggers', () => {
  it('liste les steps où le kick tape', () => {
    expect(kickTriggers(INITIAL_PATTERN)).toEqual([0, 4, 8, 12]);
  });
});
```

- [ ] **Step 2: Lancer pour vérifier l'échec**

Run: `npx vitest run src/renderer/audio/scheduling.test.ts`
Expected: FAIL (`scheduling.ts` n'existe pas).

- [ ] **Step 3: Implémenter `src/renderer/audio/scheduling.ts`**

```ts
import type { Pattern, Role } from '../../shared/schema';

export interface StepEvent {
  role: Role;
  trackIndex: number;
  velocity: number;
}

/** Pistes actives (step allumé) à l'index donné, avec leur vélocité. */
export function stepEvents(pattern: Pattern, step: number): StepEvent[] {
  const events: StepEvent[] = [];
  pattern.tracks.forEach((t, trackIndex) => {
    if (t.steps[step]) {
      events.push({ role: t.role, trackIndex, velocity: t.velocities[step] ?? 0.8 });
    }
  });
  return events;
}

/** Indices de step où le kick (piste 0) déclenche — pour le sidechain. */
export function kickTriggers(pattern: Pattern): number[] {
  const kick = pattern.tracks[0];
  return kick.steps.map((on, i) => (on ? i : -1)).filter((i) => i >= 0);
}
```

- [ ] **Step 4: Lancer pour vérifier le succès**

Run: `npx vitest run src/renderer/audio/scheduling.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

Run: `git add -A && git commit -m ":sparkles: fonctions pures de scheduling audio (testées)"`

---

### Task 11: Voix synthé par rôle (Tone.js)

**Files:**
- Create: `src/renderer/audio/voices.ts`

- [ ] **Step 1: Installer Tone.js**

Run: `npm install tone`
Expected: installation OK.

- [ ] **Step 2: Implémenter `src/renderer/audio/voices.ts`**

Une voix = un nœud d'entrée (où brancher le filtre/sends) + une méthode `trigger(time, velocity)` + `setParam(key, value)`. Les params normalisés [0,1] sont mappés vers des valeurs Tone.

```ts
import * as Tone from 'tone';
import type { Role } from '../../shared/schema';

export interface Voice {
  /** Nœud de sortie de la voix (à connecter au filtre de piste). */
  out: Tone.ToneAudioNode;
  trigger: (time: number, velocity: number) => void;
  setParam: (key: string, value: number) => void;
  dispose: () => void;
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export function createVoice(role: Role): Voice {
  switch (role) {
    case 'kick': {
      const dist = new Tone.Distortion(0.3);
      const synth = new Tone.MembraneSynth({ octaves: 6, pitchDecay: 0.05 }).connect(dist);
      let note = 36; // fréquence de base en Hz (~C1), pilotée par "tune"
      return {
        out: dist,
        trigger: (time, vel) => synth.triggerAttackRelease(note, '8n', time, vel),
        setParam: (key, v) => {
          if (key === 'tune') note = lerp(36, 80, v);
          if (key === 'decay') synth.set({ envelope: { decay: lerp(0.1, 0.8, v) } });
          if (key === 'punch') synth.set({ octaves: lerp(3, 10, v) });
          if (key === 'drive') dist.distortion = v;
        },
        dispose: () => { synth.dispose(); dist.dispose(); },
      };
    }
    case 'clap': {
      const filter = new Tone.Filter(1500, 'bandpass');
      const noise = new Tone.NoiseSynth({ noise: { type: 'white' }, envelope: { attack: 0.001, decay: 0.18, sustain: 0 } }).connect(filter);
      return {
        out: filter,
        trigger: (time, vel) => {
          // "spread" : 3 trigs rapprochés simulant le clap
          noise.triggerAttackRelease(0.02, time, vel);
          noise.triggerAttackRelease(0.02, time + 0.01, vel * 0.7);
          noise.triggerAttackRelease(0.02, time + 0.02, vel * 0.5);
        },
        setParam: (key, v) => {
          if (key === 'tone') filter.frequency.value = lerp(800, 4000, v);
          if (key === 'decay') noise.envelope.decay = lerp(0.05, 0.4, v);
          if (key === 'body') filter.Q.value = lerp(0.5, 4, v);
        },
        dispose: () => { noise.dispose(); filter.dispose(); },
      };
    }
    case 'hat': {
      const filter = new Tone.Filter(8000, 'highpass');
      const noise = new Tone.NoiseSynth({ noise: { type: 'white' }, envelope: { attack: 0.001, decay: 0.05, sustain: 0 } }).connect(filter);
      return {
        out: filter,
        trigger: (time, vel) => noise.triggerAttackRelease(0.03, time, vel),
        setParam: (key, v) => {
          if (key === 'decay') noise.envelope.decay = lerp(0.02, 0.2, v);
          if (key === 'hpf') filter.frequency.value = lerp(4000, 12000, v);
        },
        dispose: () => { noise.dispose(); filter.dispose(); },
      };
    }
    case 'bass': {
      // MonoSynth + filtre LP résonant piloté par enveloppe -> acid
      const synth = new Tone.MonoSynth({
        oscillator: { type: 'sawtooth' },
        filter: { type: 'lowpass', rolloff: -24 },
        filterEnvelope: { attack: 0.005, decay: 0.2, sustain: 0.1, release: 0.2, baseFrequency: 200, octaves: 3 },
        envelope: { attack: 0.005, decay: 0.2, sustain: 0.6, release: 0.2 },
      });
      return {
        out: synth,
        trigger: (time, vel) => synth.triggerAttackRelease('C2', '16n', time, vel),
        setParam: (key, v) => {
          if (key === 'cutoff') synth.filterEnvelope.baseFrequency = lerp(80, 2000, v);
          if (key === 'reso') synth.filter.Q.value = lerp(1, 12, v);
          if (key === 'glide') synth.portamento = lerp(0, 0.1, v);
          if (key === 'env') synth.filterEnvelope.octaves = lerp(1, 5, v);
        },
        dispose: () => synth.dispose(),
      };
    }
  }
}
```

> Note implémenteur : les mappings exacts sont des points de départ raisonnables ; les valeurs fines se calent à l'oreille en test manuel (Task 13 Step 3). Si l'API Tone d'une propriété diffère selon la version installée, suivre l'autocomplétion TS / la doc Tone de la version résolue.

- [ ] **Step 3: Vérifier le typecheck**

Run: `npm run typecheck`
Expected: PASS (corriger les éventuelles signatures Tone selon la version installée).

- [ ] **Step 4: Commit**

Run: `git add -A && git commit -m ":sparkles: voix synthé Tone.js par rôle (kick/clap/hat/bass acid)"`

---

### Task 12: AudioEngine (transport + graphe FX + abo store)

**Files:**
- Create: `src/renderer/audio/engine.ts`
- Test: `src/renderer/audio/engine.test.ts`

- [ ] **Step 1: Écrire le test fumée (Tone mocké) — échoue d'abord**

Create `src/renderer/audio/engine.test.ts` :

```ts
import { describe, it, expect, vi, beforeEach } from 'vitest';

// Mock minimal de Tone : on vérifie que l'engine pilote le Transport et crée une Sequence.
const seqInstances: any[] = [];
vi.mock('tone', () => {
  const node = () => ({ connect: vi.fn().mockReturnThis(), dispose: vi.fn(), chain: vi.fn() });
  class Sequence {
    callback: any; events: any; subdivision: any;
    constructor(cb: any, events: any, subdivision: any) {
      this.callback = cb; this.events = events; this.subdivision = subdivision;
      seqInstances.push(this);
    }
    start = vi.fn().mockReturnThis();
    stop = vi.fn().mockReturnThis();
    dispose = vi.fn();
  }
  const Transport = { bpm: { value: 120 }, swing: 0, swingSubdivision: '16n', start: vi.fn(), stop: vi.fn(), position: 0 };
  return {
    Sequence,
    getTransport: () => Transport,
    Transport,
    start: vi.fn().mockResolvedValue(undefined),
    getDestination: () => node(),
    Distortion: vi.fn(node), MembraneSynth: vi.fn(() => ({ ...node(), set: vi.fn(), triggerAttackRelease: vi.fn(), oscillator: { frequency: { value: 0 } } })),
    NoiseSynth: vi.fn(() => ({ ...node(), triggerAttackRelease: vi.fn(), envelope: { decay: 0 } })),
    MonoSynth: vi.fn(() => ({ ...node(), triggerAttackRelease: vi.fn(), filter: { Q: { value: 0 } }, filterEnvelope: { baseFrequency: 0, octaves: 0 }, portamento: 0 })),
    Filter: vi.fn(() => ({ ...node(), frequency: { value: 0 }, Q: { value: 0 } })),
    Reverb: vi.fn(() => ({ ...node() })),
    PingPongDelay: vi.fn(() => ({ ...node() })),
    Gain: vi.fn(() => ({ ...node(), gain: { value: 1, cancelScheduledValues: vi.fn(), setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn() } })),
  };
});

import { AudioEngine } from './engine';
import { INITIAL_PATTERN } from '../store/initial-pattern';

beforeEach(() => { seqInstances.length = 0; });

describe('AudioEngine', () => {
  it('applique le bpm du pattern au transport', async () => {
    const Tone = await import('tone');
    const engine = new AudioEngine();
    engine.applyPattern(INITIAL_PATTERN);
    expect((Tone as any).Transport.bpm.value).toBe(150);
  });

  it('crée une Sequence de longueur numSteps', () => {
    const engine = new AudioEngine();
    engine.applyPattern(INITIAL_PATTERN);
    expect(seqInstances[0].events).toHaveLength(16);
  });
});
```

- [ ] **Step 2: Lancer pour vérifier l'échec**

Run: `npx vitest run src/renderer/audio/engine.test.ts`
Expected: FAIL (`engine.ts` n'existe pas).

- [ ] **Step 3: Implémenter `src/renderer/audio/engine.ts`**

```ts
import * as Tone from 'tone';
import type { Pattern, Role } from '../../shared/schema';
import { createVoice, type Voice } from './voices';
import { stepEvents } from './scheduling';

const ROLES: Role[] = ['kick', 'clap', 'hat', 'bass'];

export class AudioEngine {
  private voices: Voice[] = [];
  private filters: Tone.Filter[] = [];
  private trackGains: Tone.Gain[] = [];
  private sendReverb: Tone.Gain[] = [];
  private sendDelay: Tone.Gain[] = [];
  private reverb!: Tone.Reverb;
  private delay!: Tone.PingPongDelay;
  private duck!: Tone.Gain; // sidechain : gain ducké appliqué aux pistes non-kick
  private master!: Tone.Gain;
  private seq: Tone.Sequence | null = null;
  private pattern: Pattern | null = null;
  private onStep?: (i: number) => void;
  private built = false;

  setOnStep(cb: (i: number) => void) { this.onStep = cb; }

  private build() {
    if (this.built) return;
    this.master = new Tone.Gain(0.78).connect(Tone.getDestination());
    this.reverb = new Tone.Reverb({ decay: 2.1, wet: 1 }).connect(this.master);
    this.delay = new Tone.PingPongDelay({ delayTime: '8n.', feedback: 0.45, wet: 1 }).connect(this.master);
    this.duck = new Tone.Gain(1).connect(this.master);

    ROLES.forEach((role, i) => {
      const voice = createVoice(role);
      const filter = new Tone.Filter(20000, 'lowpass');
      const gain = new Tone.Gain(0.8);
      voice.out.connect(filter);
      filter.connect(gain);
      // chemin sec : kick -> master direct (pas de duck) ; autres -> duck (sidechain)
      gain.connect(role === 'kick' ? this.master : this.duck);
      // sends parallèles vers les bus FX (niveau réglé par pattern.sends)
      const sr = new Tone.Gain(0).connect(this.reverb);
      const sd = new Tone.Gain(0).connect(this.delay);
      gain.connect(sr);
      gain.connect(sd);
      this.voices[i] = voice;
      this.filters[i] = filter;
      this.trackGains[i] = gain;
      this.sendReverb[i] = sr;
      this.sendDelay[i] = sd;
    });
    this.built = true;
  }

  /** À appeler sur interaction user (premier Play). */
  async start() {
    await Tone.start();
    this.build();
    if (this.pattern) this.applyPattern(this.pattern);
    Tone.getTransport().start();
  }

  stop() {
    Tone.getTransport().stop();
  }

  applyPattern(pattern: Pattern) {
    this.pattern = pattern;
    const transport = Tone.getTransport();
    transport.bpm.value = pattern.bpm;
    transport.swing = pattern.swing;
    transport.swingSubdivision = '16n';

    if (!this.built) return; // graphe pas encore créé (avant premier Play)

    // params / fx par piste
    pattern.tracks.forEach((t, i) => {
      Object.entries(t.synthParams).forEach(([k, v]) => this.voices[i].setParam(k, v));
      this.trackGains[i].gain.value = t.level;
      this.sendReverb[i].gain.value = t.sends.reverb;
      this.sendDelay[i].gain.value = t.sends.delay;
      const f = this.filters[i];
      if (t.filter.type === 'off') f.frequency.value = 20000;
      else { f.type = t.filter.type === 'hp' ? 'highpass' : 'lowpass'; f.frequency.value = t.filter.cutoff; f.Q.value = t.filter.resonance * 12; }
    });

    // master fx
    this.reverb.wet.value = pattern.master.reverbBus.mix;
    this.delay.feedback.value = pattern.master.delayBus.feedback;
    this.delay.wet.value = pattern.master.delayBus.mix;
    this.master.gain.value = pattern.master.level;

    // (ré)installer la séquence
    this.seq?.stop().dispose();
    const indices = Array.from({ length: pattern.numSteps }, (_, i) => i);
    this.seq = new Tone.Sequence(
      (time, step: number) => {
        const events = stepEvents(pattern, step);
        for (const e of events) {
          this.voices[e.trackIndex].trigger(time, e.velocity);
          if (e.role === 'kick') this.applyDuck(time, pattern.master.sidechainAmount, pattern.master.sidechainRelease);
        }
        this.onStep?.(step);
      },
      indices,
      '16n',
    ).start(0);
  }

  /** Ducking sidechain : coupe le gain `duck` puis le ramène en `release` ms. */
  private applyDuck(time: number, amount: number, releaseMs: number) {
    const g = this.duck.gain;
    g.cancelScheduledValues(time);
    g.setValueAtTime(1 - amount, time);
    g.linearRampToValueAtTime(1, time + releaseMs / 1000);
  }

  dispose() {
    this.seq?.dispose();
    this.voices.forEach((v) => v.dispose());
    this.filters.forEach((f) => f.dispose());
    this.trackGains.forEach((g) => g.dispose());
    this.sendReverb.forEach((g) => g.dispose());
    this.sendDelay.forEach((g) => g.dispose());
    this.reverb?.dispose(); this.delay?.dispose(); this.duck?.dispose(); this.master?.dispose();
  }
}
```

- [ ] **Step 4: Lancer pour vérifier le succès**

Run: `npx vitest run src/renderer/audio/engine.test.ts`
Expected: PASS (bpm appliqué, Sequence de 16 events).

- [ ] **Step 5: Commit**

Run: `git add -A && git commit -m ":sparkles: AudioEngine Tone.js (transport + voix + filtres + sidechain)"`

---

### Task 13: Brancher l'engine au store + Play/Stop + playhead

**Files:**
- Create: `src/renderer/audio/useAudioEngine.ts`
- Modify: `src/renderer/screens/Screen2Sandbox.tsx`

- [ ] **Step 1: Implémenter le hook `src/renderer/audio/useAudioEngine.ts`**

```ts
import { useEffect, useRef } from 'react';
import { AudioEngine } from './engine';
import { usePatternStore } from '../store/pattern-store';

export function useAudioEngine() {
  const engineRef = useRef<AudioEngine | null>(null);

  // instancie une fois
  if (!engineRef.current) {
    engineRef.current = new AudioEngine();
    engineRef.current.setOnStep((i) => usePatternStore.getState().setCurrentStep(i));
  }

  // ré-applique le pattern à chaque changement du store
  useEffect(() => {
    const engine = engineRef.current!;
    const unsub = usePatternStore.subscribe((s) => engine.applyPattern(s.pattern));
    engine.applyPattern(usePatternStore.getState().pattern);
    return () => unsub();
  }, []);

  // dispose au démontage
  useEffect(() => () => engineRef.current?.dispose(), []);

  const play = async () => {
    await engineRef.current!.start();
    usePatternStore.getState().setPlaying(true);
  };
  const stop = () => {
    engineRef.current!.stop();
    usePatternStore.getState().setPlaying(false);
  };

  return { play, stop };
}
```

- [ ] **Step 2: Câbler Play/Stop dans `Screen2Sandbox.tsx`**

Dans le composant `Transport` (ou le parent), appeler `const { play, stop } = useAudioEngine()` et brancher le bouton Play sur `play`, Stop sur `stop`. Lire `isPlaying` du store pour l'état visuel. Le surlignage playhead utilise déjà `currentStep` (Task 9) — il s'anime maintenant pendant la lecture.

- [ ] **Step 3: Vérification manuelle audio (le cœur de M2)**

Run: `npm run dev`
Expected :
- Clic sur Play → l'AudioContext démarre, **le pattern hard-techno joue** : kick four-on-the-floor, hats, clap sur les contretemps 5/13, bassline acid.
- Le playhead avance sur la grille.
- Tourner le knob Cutoff de la BASS → on entend le filtre balayer.
- Bouger le sidechain Amount → le ducking sur les éléments non-kick varie.
- Stop → l'audio s'arrête.

> NB : c'est la validation "à l'oreille" de la spec. Caler les mappings de `voices.ts` ici si un son est faux (kick trop aigu, hats trop longs, etc.).

- [ ] **Step 4: Lancer toute la suite de tests**

Run: `npm test`
Expected: tous les fichiers `*.test.ts` PASS (schéma, store, scheduling, engine).

- [ ] **Step 5: Vérifier le typecheck + build**

Run: `npm run typecheck && npm run build`
Expected: typecheck PASS, build electron-vite produit `out/` sans erreur.

- [ ] **Step 6: Commit**

Run: `git add -A && git commit -m ":sparkles: engine branché au store + Play/Stop + playhead — boucle cœur jouable (M2 complet)"`

---

## Definition of Done (tranche M0–M2)

- [ ] L'app se lance en Electron (`npm run dev`) avec une fenêtre sécurisée.
- [ ] La Sandbox édite le pattern (pas, knobs, BPM, swing, 16↔32) via le store Zustand.
- [ ] Play → **ça sonne** : kick/clap/hat/bass acid + filtres + sidechain.
- [ ] Playhead animé pendant la lecture.
- [ ] `npm test` vert (schéma, store, scheduling, engine).
- [ ] `npm run typecheck` et `npm run build` verts.
- [ ] Aucune dépendance LLM / filesystem introduite (reporté M3–M5).
