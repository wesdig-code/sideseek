# M0–M2 — Boucle cœur jouable — Spec de design

**Date :** 2026-06-05
**Auteur :** Fabrice Morin (brainstormé avec Claude)
**Statut :** Validé par l'utilisateur, prêt pour le plan d'implémentation
**Spec parente :** [`2026-06-05-techno-learning-app-design.md`](./2026-06-05-techno-learning-app-design.md)

---

## Contexte

La spec parente décrit l'app complète (tuteur IA + sandbox couplés). Elle est trop grosse
pour un seul plan d'implémentation, donc elle est découpée en milestones livrables :

| # | Milestone | Dépend de |
|---|---|---|
| **M0** | Fondation Electron | — |
| **M1** | Schéma partagé + PatternBridge | M0 |
| **M2** | AudioEngine (Tone.js) | M1 |
| M3 | Presets (loader + browser) | M1 |
| M4 | Tuteur IA (LLM, chat, tool use) | M0, M1 |
| M5 | Persistance | M1, M4 |

**Cette spec couvre M0+M1+M2** : la *boucle cœur jouable*, sans aucune dépendance LLM ni
filesystem. État de départ du repo : mockups JSX statiques uniquement (cf. `CLAUDE.md`).

## Intention de la tranche

À la fin : on ouvre l'app Electron, on voit la Sandbox, on **clique des pas / tourne des
knobs / change le BPM / swing / 16↔32 pas**, on appuie **Play** et **ça sonne** —
kick / clap / hat + bass acid, avec filtres par piste, sends reverb/delay et sidechain master.

## Décisions de cadrage (validées au brainstorm)

- **Modèle de pistes : rôles fixes.** 4 pistes à rôle marqué `kick | clap | hat | bass`,
  chacune un synthé Tone.js dédié avec ses propres paramètres. Pas de pistes génériques.
- **Bass monophonique sur note racine fixe.** Le caractère acid vient du filtre LP résonant
  + enveloppe, pas d'une séquence de notes. **Pas de pitch par pas** (reporté).
- **Scaffolding via `electron-vite`** (conventions `src/main` · `src/preload` · `src/renderer`).
- **Pattern initial hardcodé** (hard techno 150 BPM, celui du mockup) → quelque chose à
  éditer/entendre immédiatement, sans le système de presets (M3).

---

## M0 — Fondation Electron

- Migration "Vite seul" → **Electron via `electron-vite`**. Restructuration :
  - `src/renderer/` — code React existant (`App.tsx`, `main.tsx` déplacés ici, plus
    `screens/`, `components/`, `theme.ts`, `index.css` déjà présents).
  - `src/main/index.ts` — main process : crée la `BrowserWindow`, charge le renderer.
  - `src/preload/index.ts` — preload minimal.
  - `src/shared/` — code partagé (schéma Zod, en M1).
- **Sécurité Electron obligatoire** sur la `BrowserWindow` :
  `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`.
- **Preload minimal** : expose seulement `versions` (electron/node/chrome) via
  `contextBridge.exposeInMainWorld`. Aucun IPC métier en M0–M2 : le store et l'audio sont
  100 % renderer, donc rien à faire transiter par le main pour l'instant.
- Scripts : `dev` (`electron-vite dev`, HMR renderer), `build` (`electron-vite build`),
  `typecheck` (`tsc -b --noEmit`). Toolchain WSL inchangée (cf. `CLAUDE.md`).
- `App.tsx` garde son sélecteur d'écran (outil de revue) ; la Sandbox est le seul écran *vivant*.

**Reporté hors M0 :** packaging `electron-builder` (concern release), auto-update, icônes.

## M1 — Schéma partagé + PatternBridge

### Schéma Zod (`src/shared/schema.ts`)

Le schéma de la spec parente, **adapté à la décision "rôles fixes"** :

```ts
const ROLE = z.enum(['kick', 'clap', 'hat', 'bass']);

// clés synthParams valides par rôle (validées par superRefine) :
//   kick → tune, decay, punch, drive
//   clap → tone, decay, spread, body
//   hat  → decay, tone, hpf, pan
//   bass → cutoff, reso, glide, env
const TrackSchema = z.object({
  role: ROLE,
  steps: z.array(z.boolean()),                 // length === pattern.numSteps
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
});

const PatternSchema = z.object({
  bpm: z.number().min(60).max(250),
  swing: z.number().min(0).max(1),
  numSteps: z.union([z.literal(16), z.literal(32)]),
  subGenre: z.string(),
  tracks: z.tuple([TrackSchema, TrackSchema, TrackSchema, TrackSchema]),
  master: z.object({
    sidechainAmount: z.number().min(0).max(1),
    sidechainRelease: z.number(),               // ms
    reverbBus: z.object({ size: z.number(), decay: z.number(), mix: z.number() }),
    delayBus: z.object({ time: z.string(), feedback: z.number(), mix: z.number() }),
    level: z.number().min(0).max(1),            // master out
  }),
})
.refine(p => p.tracks.every(t => t.steps.length === p.numSteps),
  { message: 'steps array length must match numSteps' })
.refine(p => p.tracks.map(t => t.role).join() === 'kick,clap,hat,bass',
  { message: 'tracks must be ordered kick, clap, hat, bass' });
```

Types auto-dérivés (`z.infer`). Le `PresetSchema` n'est **pas** défini ici (M3).

### Store (`src/renderer/store/pattern-store.ts`)

Store **Zustand**, source unique de l'état du track. Actions :

- `toggleStep(track, step)`, `setVelocity(track, step, v)`
- `setBpm(v)`, `setSwing(v)`, `setNumSteps(16|32)` (re-dimensionne les arrays `steps`/`velocities` de chaque piste — tronque à droite ou complète avec `false`/`0`)
- `setSynthParam(track, key, v)`, `setFilter(track, partial)`, `setSend(track, kind, v)`
- `setSidechain(amount)`, `setMaster(partial)`
- État éphémère de lecture : `isPlaying`, `currentStep` (poussé par l'AudioEngine, pas persisté)

**État initial** = pattern hard-techno hardcodé (150 BPM, 16 pas) repris du mockup
`Screen2Sandbox.tsx` (steps kick/clap/hat/bass, knobs par piste, sidechain 70 %, etc.).

### Câblage Sandbox UI

`Transport`, `StepGrid`, `TrackPanel`, `MasterRack` lisent le store au lieu des constantes
hardcodées du mockup, et leurs interactions appellent les actions. Le playhead (`currentStep`)
vient du store. Les primitives (`Knob`, `Fader`, `StepCell`…) deviennent contrôlées.

## M2 — AudioEngine (Tone.js)

`src/renderer/audio/engine.ts` — **sans UI**, s'abonne au store et joue.

- **Transport** : `Tone.Transport` (bpm, swing via `Tone.Transport.swing`), une
  `Tone.Sequence` de longueur `numSteps`. Le callback de tick pousse `currentStep` dans le
  store (surlignage grille).
- **Synthés par rôle** (100 % synthétisé, pas de samples) :
  - **kick** : `Tone.MembraneSynth` (tune → pitch base, decay, punch → pitchDecay/octaves) →
    `Tone.Distortion` (drive).
  - **clap** : `Tone.NoiseSynth` (white) → `Tone.Filter` bandpass (tone), enveloppe courte
    (decay), ré-trigs rapprochés (spread), gain (body).
  - **hat** : `Tone.NoiseSynth` très court (decay) → `Tone.Filter` HP (hpf), tone, pan.
  - **bass** : `Tone.MonoSynth` sur **note racine fixe**, `Tone.Filter` LP résonant
    (cutoff, reso) piloté par enveloppe (env), portamento (glide). → caractère acid.
- **Chaîne FX** :
  - **Filtre HP/LP par piste** (`Tone.Filter`) inséré avant les sends.
  - **Bus reverb** global (`Tone.Reverb`) + **bus delay** ping-pong global
    (`Tone.PingPongDelay`), alimentés par les `sends.{reverb,delay}` de chaque piste.
  - **Sidechain master** : ducking déclenché par le kick (gain modulé par une enveloppe
    re-triggée à chaque kick) appliqué au bus mélodique/master ; `amount` + `release` (ms).
  - **Master out** : gain final (`master.level`).
- **AudioContext** : initialisé **au premier Play uniquement** (`Tone.start()` sur interaction
  user). Jamais d'auto-play. Si un pattern est chargé avant init → bandeau "▶ Clique pour entendre".
- **Réactivité** : abonnement au store ; un changement ré-applique **juste la diff** concernée
  (toggle step → reprogramme la Sequence ; knob FX → set le param du nœud Tone visé). Flux ③.

---

## Architecture (rappel des invariants respectés)

- Le **schéma Pattern (Zod)** est défini une seule fois dans `src/shared/schema.ts`.
- **AudioEngine sans UI** ; **Sandbox UI sans son** → testables séparément.
- Tout est **renderer** sur cette tranche (pas d'IPC métier, pas de réseau, pas de filesystem).

## Gestion d'erreurs (sous-ensemble pertinent ici)

| Panne | Stratégie |
|---|---|
| **AudioContext bloqué** | Init au premier Play. Pattern chargé avant → stocké, pas joué. Bandeau "▶ Clique pour entendre". |
| **Pattern initial invalide** | Le pattern hardcodé est validé par Zod au boot (test) — un échec est un bug de dev, pas un cas runtime. |
| **`setNumSteps` 32→16** | Re-dimensionnement déterministe (tronque à droite), jamais de crash sur index hors borne. |

## Stratégie de tests

### Unit (Vitest)

- **Schéma Zod** — cas valides + invalides : `steps.length` cohérent avec `numSteps`, ranges,
  clés `synthParams` autorisées par rôle, ordre des rôles, master.
- **PatternBridge** — chaque action : `toggleStep`, `setVelocity`, `setBpm`, `setSwing`,
  `setNumSteps` (16→32 complète, 32→16 tronque), `setSynthParam`, `setFilter`, `setSend`,
  `setSidechain`. Vérifier que le pattern initial passe Zod.
- **AudioEngine (Tone mocké)** — scheduling (Sequence de bonne longueur, tick → `currentStep`),
  routing FX (filtre par piste branché, sends vers les bons bus, duck sidechain appliqué au
  trig kick) ; sans démarrer l'AudioContext.

### Manuel — audio (hors CI)

- Écoute du pattern hard-techno initial : kick net, sidechain audible, sweep filtre bass,
  sends reverb/delay perceptibles. Windows en priorité.

### Hors scope de cette tranche

Presets, chat tuteur, persistance, packaging, e2e Playwright (arrivent avec leurs milestones),
couverture de code, benchmarks perf audio, régression visuelle.

## Explicitement reporté (hors tranche)

PresetLoader/PresetBrowser fonctionnel (M3) · LLM/chat/IPC métier + system prompt + tools (M4) ·
persistance patterns/historique (M5) · **pitch par pas** · packaging `electron-builder` ·
écrans Onboarding/Settings *vivants* (restent mockups).
