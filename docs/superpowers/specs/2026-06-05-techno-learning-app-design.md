# App d'apprentissage musique électronique — Spec de design

**Date :** 2026-06-05
**Auteur :** Fabrice Morin (brainstormé avec Claude)
**Statut :** Validé par l'utilisateur, prêt pour le plan d'implémentation

---

## Intention

Une app **desktop** personnelle qui aide Fabrice à apprendre la production de musique électronique (focus : techno, hardcore/rave, psy, trance, drum'n'bass). Fabrice est au niveau « débutant avec un DAW » (utilise FL Studio) : le DAW est installé, quelques essais faits, mais construire un vrai morceau reste flou. C'est aussi un projet de dev sérieux (long terme, potentiellement partageable).

L'app combine deux surfaces :

1. **Tuteur IA** — un chat avec un LLM spécialisé prod électronique qui répond aux questions, donne des exercices et connaît les idiomes FL Studio.
2. **Sandbox** — un petit step sequencer + synthés + FX + bibliothèque de presets par sous-genre, pour bidouiller patterns sans quitter l'app.

Les deux sont **couplés** (option B du brainstorm) : le tuteur peut générer/charger des patterns et presets dans la sandbox en un clic ; l'état de la sandbox est injecté en contexte dans chaque message au tuteur, qui « voit » donc toujours le morceau en cours.

## Périmètre

### Dans le scope (MVP)

- App **Electron** (Windows / Mac / Linux).
- Step sequencer **4 pistes × 16 ou 32 pas** (variable par pattern), BPM, swing.
- **Sons 100% synthétisés** (Tone.js) — pas de samples, marche offline.
- Panneau synthé par piste avec params (pilotés par presets).
- **FX intégrés** : send reverb global, send delay global, filtre HP/LP par piste, sidechain master (kick → bass/pads).
- **Bibliothèque de presets** organisée par sous-genre.
- **17 sous-genres** dans la connaissance du tuteur (voir tableau ci-dessous).
- **5 sous-genres avec presets shippés** (Tier 1) : hard techno, frenchcore, forest, trance, drum'n'bass. Les 12 autres ont des fiches tuteur, presets ajoutés au fil du temps (Tier 2).
- Chat tuteur avec system prompt prod électronique + FL Studio et tool use.
- Outils LLM : `load_pattern`, `load_preset`, `list_presets`, `get_current_state`.
- **Abstraction LLMProvider** : adaptateurs Anthropic + Ollama (défaut, local, gratuit), OpenAI optionnel.
- Persistance patterns/historique chat en local (fichiers JSON dans user data dir).
- App mono-utilisateur, pas d'auth, pas de DB.

### Sous-genres au MVP

| Famille | Sous-genres | Tier 1 (presets shippés) |
|---|---|---|
| **Techno** | techno (peak-time), hard techno, schranz, acid techno | **hard techno** |
| **Rave hardcore** | frenchcore, hardcore / gabber, hardstyle, mental, tribe | **frenchcore** |
| **Psy** | psytrance, forest, hi-tech | **forest** |
| **Trance / prog** | trance, progressive | **trance** |
| **DnB family** (32 pas) | drum'n'bass, drumstep, neurofunk | **drum'n'bass** |

### Explicitement hors scope (MVP)

- Samples audio (tout est synthétisé).
- EQ paramétrique fin, compresseurs séparés, distorsion par piste (v2).
- Export audio multi-piste, mixage complet.
- Upload + analyse de WAV (« écoute mon track »).
- Import/export de projet DAW (`.flp`), export MIDI.
- Sync multi-device, comptes, partage public de patterns.
- LLM-as-judge, benchmarks de perf, régression visuelle.
- Cursus structuré curé (Duolingo-style, non retenu).
- Presets pour les 12 sous-genres Tier 2 (ajoutés progressivement).

## Architecture

App Electron : un **main process** (Node.js, fait les appels LLM et accède au filesystem), un **renderer process** (React, gère l'UI et l'audio via Tone.js). Communication par IPC.

```
┌───────────────────────── ELECTRON RENDERER ──────────────────────────┐
│                         (React + Vite + TS)                          │
│                                                                       │
│   ┌──────────────────┐    ┌──────────────────┐    ┌──────────────┐  │
│   │  💬 ChatTutor UI │    │  🎛️ Sandbox UI   │    │ 📦 Preset    │  │
│   │                  │    │                   │    │   Browser     │  │
│   └────────┬─────────┘    └────────┬──────────┘    └──────┬───────┘  │
│            │                        │                      │           │
│            ▼                        ▼                      ▼           │
│   ┌──────────────────────────────────────────────────────────────┐   │
│   │  🌉 PatternBridge — store Zustand (source unique)            │   │
│   │     { bpm, swing, numSteps (16|32), tracks[],                │   │
│   │       synthParams, perTrackFilter, sends,                    │   │
│   │       sidechainAmount, ... }                                 │   │
│   └─────────────────────────────┬────────────────────────────────┘   │
│                                  ▼                                    │
│              ┌──────────────────────────────────┐                    │
│              │  🔊 AudioEngine (Tone.js)        │                    │
│              │   - Synthés par piste            │                    │
│              │   - Filtre HP/LP par piste       │                    │
│              │   - Bus reverb + bus delay       │                    │
│              │   - Sidechain master             │                    │
│              └──────────────────────────────────┘                    │
│                                                                       │
│   ┌──────────────────┐                                                │
│   │  📡 TutorClient  │  ← applique les tool_use localement           │
│   └────────┬─────────┘     sur le PatternBridge                       │
└────────────┼──────────────────────────────────────────────────────────┘
             │ IPC (electron contextBridge)
             ▼
┌─────────────────────────── ELECTRON MAIN ────────────────────────────┐
│  (Node.js)                                                            │
│                                                                       │
│   ┌──────────────────┐    ┌──────────────────────────────────────┐   │
│   │ ChatHandler      │    │ 🔌 LLMProvider (interface)           │   │
│   │ (IPC endpoint)   │───▶│  ├─ AnthropicProvider                │   │
│   └──────────────────┘    │  ├─ OllamaProvider  (par défaut)     │   │
│                            │  └─ OpenAIProvider  (optionnel)      │   │
│                            └──────────────────────────────────────┘   │
│                                                                       │
│   ┌──────────────────┐    ┌──────────────────────────────────────┐   │
│   │ PresetLoader     │    │ 💾 Storage (filesystem)              │   │
│   │ - resources/     │───▶│  patterns saved + chat history       │   │
│   │ - userData/      │    │  dans app.getPath('userData')        │   │
│   └──────────────────┘    └──────────────────────────────────────┘   │
└───────────────────────────────────────────────────────────────────────┘
```

### Pourquoi Electron

- Réutilise tout l'écosystème web (React, Tone.js, Zod, Tailwind, Zustand) — pas de refonte.
- Pas de proxy HTTP nécessaire pour le LLM : main process appelle Anthropic/Ollama directement, clé API stockée localement.
- Filesystem libre : presets/patterns en JSON éditables par l'utilisateur.
- Ollama (provider par défaut) tourne déjà localement → marriage naturel.

### Stack

- **Electron** — shell desktop.
- **React + Vite + TypeScript** — renderer, build rapide.
- **Tone.js** — Web Audio pour séquenceur, synthés, FX.
- **Zustand** — store léger pour le PatternBridge.
- **SDK LLM selon provider** : `@anthropic-ai/sdk`, `ollama`, `openai`.
- **Zod** — validation runtime tools + patterns + presets. Types auto-dérivés.
- **Tailwind CSS** — styling UI.
- **electron-builder** — packaging Windows/Mac/Linux.

### Choix du provider

Configuré dans les settings de l'app (UI). Par défaut : **ollama** (détecté en local). Bascule sur Anthropic dans les settings si l'utilisateur a une clé API. La clé est stockée chiffrée via `safeStorage` d'Electron.

```ts
interface LLMProvider {
  chat(opts: {
    messages: Message[];
    system: string;
    tools: ToolDef[];
  }): AsyncIterable<ChatChunk>; // streaming : text deltas, tool_use blocks, done
}
```

## Composants

| Composant | Fichier (approx.) | Process | Fait | Dépend de |
|---|---|---|---|---|
| **PatternBridge** | `src/renderer/store/pattern-store.ts` | Renderer | Garde l'état du track : pas (16 ou 32), synthés, filtres, sends, sidechain. Source unique. | Zustand seul |
| **AudioEngine** | `src/renderer/audio/engine.ts` | Renderer | Joue le PatternBridge. Synthés + filtres par piste + bus reverb/delay + sidechain. Pas d'UI. | Tone.js, PatternBridge |
| **Sandbox UI** | `src/renderer/components/sandbox/*` | Renderer | Step grid (auto-scale 16/32), panneau synthé par piste, knobs FX, fader sidechain, transport. | PatternBridge, AudioEngine |
| **PresetBrowser UI** | `src/renderer/components/presets/*` | Renderer | Drawer/panneau latéral avec filtres par sous-genre et catégorie. Double-clic pour charger. | PatternBridge, PresetLoader (via IPC) |
| **ChatTutor UI** | `src/renderer/components/chat/*` | Renderer | Thread, input, cards « ▶ Charger pattern/preset ». | TutorClient, PatternBridge |
| **TutorClient** | `src/renderer/tutor/client.ts` | Renderer | IPC vers main, gère streaming + `tool_use`, applique les tools localement. | PatternBridge, IPC bridge |
| **ChatHandler** | `src/main/ipc/chat-handler.ts` | Main | Endpoint IPC `chat:send`. Délègue à `LLMProvider`. Injecte system prompt + tool defs. Streame. | LLMProvider |
| **LLMProvider + adapters** | `src/main/llm/providers/*.ts` | Main | Interface `chat(...)` + adapters (Anthropic, Ollama, OpenAI). | SDK concerné |
| **SystemPrompt + Tools** | `src/main/llm/system-prompt.ts` | Main | Persona prod électronique, connaît FL Studio + 17 sous-genres. Définit `load_pattern`, `load_preset`, `list_presets`, `get_current_state`. | Schéma Pattern/Preset |
| **PresetLoader** | `src/main/presets/loader.ts` | Main | Scanne `resources/presets/` (shippé) + `userData/presets/` (user). Expose via IPC. | Filesystem |
| **Storage** | `src/main/storage/storage.ts` | Main | Persiste patterns sauvés + historique chat dans `userData/`. | Filesystem |

### Invariants clés

- Le **schéma Pattern/Preset** (Zod) est défini une fois (`src/shared/schema.ts`) et partagé renderer + main. Inclut `numSteps`, params FX, sends, sidechain.
- L'**AudioEngine n'a pas d'UI** et la **Sandbox UI n'émet pas de son** → testables séparément.
- Le **TutorClient applique les tool calls dans le renderer** — le main ne touche jamais au store.
- Le **TutorClient ne connaît pas le provider** — il fait juste une IPC `chat:send`. Changer de provider = settings UI.
- **Aucun appel réseau depuis le renderer** : tout passe par le main (sécurité Electron — `contextIsolation: true`, `nodeIntegration: false`).

### Schéma Pattern (esquisse Zod)

```ts
const TrackSchema = z.object({
  steps: z.array(z.boolean()),           // length === pattern.numSteps
  velocities: z.array(z.number().min(0).max(1)),
  preset: z.string(),                    // id du preset synthé
  synthParams: z.record(z.number()),     // overrides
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
  bpm: z.number().min(60).max(250),       // jusqu'à 250 pour frenchcore
  swing: z.number().min(0).max(1),
  numSteps: z.union([z.literal(16), z.literal(32)]),
  subGenre: z.string(),                   // ex. "hard-techno", "drum-and-bass"
  tracks: z.tuple([TrackSchema, TrackSchema, TrackSchema, TrackSchema]),
  master: z.object({
    sidechainAmount: z.number().min(0).max(1),
    reverbBus: z.object({ size: z.number(), decay: z.number() }),
    delayBus: z.object({ time: z.string(), feedback: z.number() }),
  }),
}).refine(p => p.tracks.every(t => t.steps.length === p.numSteps), {
  message: "steps array length must match numSteps",
});

const PresetSchema = z.discriminatedUnion('category', [
  z.object({
    id: z.string(), name: z.string(), subGenre: z.string(),
    category: z.literal('kit'),
    // un kit = un set de pistes drum (kick / clap / hat)
    tracks: z.object({
      kick: TrackSchema,
      clap: TrackSchema,
      hat: TrackSchema,
    }),
  }),
  z.object({
    id: z.string(), name: z.string(), subGenre: z.string(),
    category: z.enum(['bass', 'lead']),
    track: TrackSchema,                   // une seule piste
  }),
  z.object({
    id: z.string(), name: z.string(), subGenre: z.string(),
    category: z.literal('pattern'),
    pattern: PatternSchema,               // un pattern complet
  }),
]);
```

### Bibliothèque de presets — layout filesystem

```
resources/presets/                  (shippé avec l'app, read-only)
  hard-techno/
    kit-industrial.json             (kit : 3 tracks bundle — kick + clap + hat)
    bass-distorted-stab.json
    lead-hoover.json
    pattern-banger-150bpm.json
  frenchcore/
    kit-frenchkick.json
    bass-fast-stab.json
    pattern-200bpm.json
  forest/
    ...
  trance/
    ...
  drum-and-bass/
    kit-amen-feel.json              (NB : approximation 32 pas, pas un vrai Amen)
    bass-reese.json
    pattern-rolling-174bpm.json

userData/presets/                   (créé au runtime, user-editable)
  user-presets/                     (l'utilisateur dépose ses JSON ici)
```

Au démarrage, le PresetLoader scanne les deux dossiers et fusionne (les user presets surcouchent les shippés en cas de collision d'id).

## Flux de données

### Flux ① — Tuteur → Sandbox (le tuteur charge un pattern ou un preset)

```
User : « Donne-moi un groove frenchcore avec sidechain marqué »
  → ChatTutor UI → TutorClient.sendMessage(text)
  → IPC chat:send (messages + tools + system prompt + current snapshot)
  → ChatHandler délègue à LLMProvider.chat(...)
  → Provider streame : texte + tool_use: load_pattern({ subGenre: "frenchcore", ... })
  → IPC ramène les chunks au renderer
  → TutorClient valide avec Zod → patternBridge.loadPattern(json)
  → PatternBridge émet un changement
       ├─→ Sandbox UI re-render (grille + knobs FX)
       └─→ AudioEngine reprogramme Tone.Sequence + reconfigure FX
  → ChatTutor UI affiche card « ▶ Pattern frenchcore chargé » + explication
```

Variante : `tool_use: load_preset({ presetId: "frenchcore/bass-fast-stab", targetTrack: 3 })` → charge juste un preset de basse sur la piste 3 sans toucher au reste.

### Flux ② — Sandbox → Tuteur (le tuteur lit ce qui est chargé)

```
User bidouille le swing à 56% + ouvre le filtre HP à 200Hz sur la basse,
puis tape : « Pourquoi ça sonne plus humain ? »
  → TutorClient envoie le message AVEC snapshot du pattern courant en system context
  → LLM reçoit : « User a un pattern frenchcore, swing=56%, bpm=200,
    bass.filter.type=hp cutoff=200Hz, ... »
  → LLM répond contextuellement
```

`get_current_state` reste dispo comme tool pour sessions longues.

### Flux ③ — User édite dans la sandbox (boucle locale, pas de LLM)

```
User clique sur une cellule OU tourne un knob FX
  → Sandbox UI → patternBridge.{toggleStep, setFilterCutoff, setSend, ...}
  → PatternBridge update state
  → AudioEngine (abonné) ré-applique juste la diff
  → Au prochain tick : Tone.js reflète le changement
```

### Flux ④ — User parcourt la bibliothèque de presets

```
User ouvre le PresetBrowser, filtre sur "hard techno"
  → IPC presets:list({ subGenre: "hard-techno" })
  → PresetLoader retourne la liste
  → User double-clique sur "kit-industrial"
  → PresetBrowser → patternBridge.loadPreset(presetData, targetTrack)
  → PatternBridge émet le changement (cf. Flux ①)
```

## Gestion d'erreurs

| Panne | Stratégie |
|---|---|
| **LLM injoignable** (réseau / 5xx / timeout) | Bulle d'erreur dans le thread avec « Réessayer ». Dernier message user en buffer. Pas de retry silencieux. |
| **Provider Ollama down** | Le main détecte (ping HTTP au démarrage et avant chaque call). Message clair UI : « Ollama n'est pas accessible. Lance `ollama serve` ou change de provider dans les settings. » |
| **Tool call mal formé** (LLM hallucine un pattern/preset) | Validation Zod avant le PatternBridge. Échec : ne pas appliquer, renvoyer `tool_result` avec l'erreur pour que le LLM se corrige. |
| **Preset corrompu** (user a édité un JSON foireux) | PresetLoader skip le fichier, log avec le path, l'expose dans un panneau « Presets invalides » dans les settings. |
| **AudioContext bloqué** | Le premier Play initialise l'AudioContext. Si le tuteur charge un pattern avant, on stocke mais on n'auto-play pas. Bandeau : « ▶ Clique pour entendre ». |
| **Stream interrompu** (window fermée en cours de stream) | Message partiel sauvegardé en filesystem à chaque chunk. Au relancement : restauré avec marker `(interrompu)`. |
| **Filesystem error** (disque plein, permissions) | Erreur visible, pas de crash. Pour les writes critiques (sauvegarde pattern), confirmation success/fail. |
| **Coût Anthropic** | Si provider = anthropic, activer le **prompt caching** sur le system prompt (gros — connaissances 17 sous-genres + FL Studio) → ~10× moins cher en session longue. |

### Principes

- Erreurs visibles, pas de retry silencieux.
- Zod protège PatternBridge des hallucinations.
- Le coût LLM dépend du provider — par défaut **gratuit** (Ollama).
- Sécurité Electron : `contextIsolation: true`, `nodeIntegration: false`, IPC explicite via `contextBridge`.

## Stratégie de tests

### Unit (Vitest)

- **PatternBridge** — store pur (toggle step, set filter cutoff, set send, set sidechain, switch numSteps).
- **Schéma Zod** — cas valides + invalides (steps length cohérente avec numSteps, ranges, etc.).
- **AudioEngine** — scheduling + routing FX (sidechain duck appliqué, sends OK), sans démarrer Tone (mock).
- **TutorClient** — IPC mockée, asserter qu'un `tool_use` déclenche le bon appel.
- **PresetLoader** — fixture de presets valides + invalides, vérifier le merge user/shipped et le skip des corrompus.
- **LLMProvider** — **contract test** unique appliqué à chaque adapter : mêmes inputs → mêmes shapes de sortie. Garantit que swap de provider ne casse rien.

### Intégration (Playwright pour Electron, léger)

3-5 scénarios e2e avec LLM mocké :
- « Tuteur charge un pattern (16 pas) → grille reflète, FX appliqués »
- « Tuteur charge un pattern DnB (32 pas) → grille s'agrandit »
- « User édite la grille + bouge filtre → snapshot envoyé au tuteur »
- « Restart app → patterns sauvés rechargés »
- « PresetBrowser → double-clic → pattern chargé »

### Manuel — audio

- Patterns de référence à valider à l'oreille, **un par sous-genre Tier 1** : hard techno (150 BPM), frenchcore (200 BPM), forest (140 BPM), trance (138 BPM), DnB (174 BPM 32 pas).
- Vérifier sidechain, reverb send, delay send, filter sweep sur chacun.
- Windows en priorité (machine de l'utilisateur). Mac/Linux en best-effort.

### Manuel — qualité tuteur

- « Golden conversation » de ~10 questions types **par famille de genres** (techno, hardcore, psy, trance, DnB) → on lit et on compare entre providers.
- À refaire après modif du system prompt.

### Pas dans le scope

Couverture de code, benchmarks perf audio, régression visuelle.

## Questions ouvertes pour le plan d'implémentation

- Set exact de paramètres synthé exposés par piste (quels knobs survivent à l'UI).
- **Modèle Ollama par défaut** : `llama3.1:8b` raisonnable, à valider. Si trop faible pour 17 sous-genres, tester `qwen2.5:14b` ou `mistral-nemo`.
- Premier-lancement UX : onboarding si Ollama pas détecté + pas de clé Anthropic.
- Layout exact du PresetBrowser : drawer permanent à droite ? Modal ? À voir au moment de l'UI design.
- Mécanisme d'ajout user-friendly de nouveaux presets (juste éditer un JSON, ou wizard UI ?). MVP = éditer JSON, wizard en v2.

---

## Trail de décisions (brainstorm)

- **Type d'app :** Tuteur + Sandbox (rejeté : cursus Duolingo-style).
- **Couplage :** Option B — tuteur pilote la sandbox via tool use ; sandbox injecte son état (rejetés : A trop découplé, C Copilot ambiant trop coûteux).
- **Sons :** 100% synthétisés (rejeté : samples / hybride — alourdit le MVP).
- **FX :** sends reverb + delay, filtre par piste, sidechain master (essentiels au son rave).
- **LLM :** abstraction provider, défaut Ollama (gratuit local), Anthropic en swap.
- **Plateforme :** **Electron desktop** (rejeté : web app — utilisateur veut un client lourd ; rejeté : Tauri — courbe Rust et incohérences webview cross-OS).
- **Step count :** **variable 16 ou 32** par pattern (ajouté pour supporter DnB family).
- **Couverture genres :** 17 sous-genres dans la connaissance tuteur ; 5 (hard techno, frenchcore, forest, trance, DnB) avec presets shippés (Tier 1) ; 12 autres ajoutés au fil du temps (Tier 2).
- **DAW de référence :** FL Studio.
- **Profil cible :** débutant qui a le DAW ouvert mais ne sait pas construire un track.
- **Persistance :** filesystem JSON dans `userData/` (Electron). Pas de DB.
