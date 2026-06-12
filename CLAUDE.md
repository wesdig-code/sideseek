# sideseek — App d'apprentissage musique électronique

App **desktop Electron** mono-utilisateur qui aide un débutant (Fabrice, sur FL Studio)
à apprendre la production de musique électronique (techno, hardcore/rave, psy, trance, dnb).
Deux surfaces **couplées** :

1. **Tuteur IA** — chat avec un LLM spécialisé prod électronique. Connaît FL Studio et
   17 sous-genres. Peut charger patterns/presets dans la sandbox via tool use.
2. **Sandbox** — step sequencer 4 pistes × 16 ou 32 pas, synthés, FX, presets par sous-genre.

Couplage : le tuteur pilote la sandbox (tool use) ET reçoit en contexte un snapshot du
pattern courant à chaque message → il « voit » toujours le morceau en cours.

> Source de vérité du design : `docs/superpowers/specs/2026-06-05-techno-learning-app-design.md`
> (spec complète) et `docs/superpowers/design-briefs/2026-06-05-techno-app-design-brief.md` (UI).
> En cas de doute sur le scope ou l'architecture, ces fichiers priment.

## État du dépôt (UI)

Les **6 écrans du design** (claude.ai/design, bundle « perso-music-design ») sont implémentés
en React + Vite + TS + Tailwind, fidèles aux prototypes :

- `src/renderer/theme.ts` — constantes `ACID`/`MAGENTA` (valeurs SVG/box-shadow calculées en JS).
- `src/renderer/components/icons.tsx` — glyphes UI.
- `src/renderer/components/primitives.tsx` — primitives VST (`Knob`, `Fader`, `StepCell`,
  `WaveMini`, `GridMini`, `VuMeter`, `PresetSelect`), portées 1:1 du `components.jsx` du bundle.
- `src/renderer/screens/Screen{1..6}*.tsx` — Layout · Sandbox · ChatTutor · PresetBrowser · Settings · Onboarding.
- `src/App.tsx` — shell de dev avec un sélecteur d'écran (outil de revue, hors design).

C'est du **JSX statique** (mockups visuels) : aucune logique, store, audio ni IPC encore câblés.
L'écran 1 deviendra le shell réel ; les composants migreront vers `sandbox/`, `chat/`, `presets/`.

Commandes : `npm run dev` · `npm run build` · `npm run typecheck`.

> ⚠️ **Toolchain (WSL) :** le projet vit sur le FS WSL et **doit** utiliser le node de WSL
> (nvm, v24.x). **npm/node Windows échouent** (`RangeError: Maximum call stack size exceeded`
> dans arborist `realpath` sur le chemin UNC `\\wsl.localhost\…`).
> - **Depuis WSL** (cas normal de l'utilisateur, shell **zsh**) : `cd ~/dev/sideseek && npm <cmd>`.
>   nvm est chargé via `~/.zshrc` (et non `.bashrc`, que zsh ne lit pas) → `which npm` doit pointer
>   vers `~/.nvm/.../bin/npm`, pas `/mnt/c/Program Files/nodejs`.
> - **Depuis un process côté Windows** (ex. agent Claude Code en win32) : passer par WSL —
>   `wsl -e bash -lic 'cd ~/dev/sideseek && npm <cmd>'`.
>
> `vite` est lancé avec `server.host: true` → le dev server est joignable depuis un navigateur
> Windows sur `http://localhost:5173`.

## Stack

- **Electron** (Windows prioritaire, Mac/Linux best-effort) — `electron-builder` pour le packaging.
- **React + Vite + TypeScript** — renderer.
- **Tone.js** — Web Audio (séquenceur, synthés, FX). 100% synthétisé, **pas de samples**, marche offline.
- **Zustand** — store du PatternBridge.
- **Zod** — validation runtime (tools, patterns, presets) ; types auto-dérivés.
- **Tailwind CSS** — styling brut, **pas** de shadcn/MUI ni autre lib de composants.
- SDK LLM selon provider : `@anthropic-ai/sdk`, `ollama`, `openai`.

## Architecture Electron (main / renderer, IPC)

- **Main process** (Node) : appels LLM + filesystem. **Renderer** (React) : UI + audio.
- Sécurité obligatoire : `contextIsolation: true`, `nodeIntegration: false`,
  IPC explicite via `contextBridge`. **Aucun appel réseau depuis le renderer** — tout passe par le main.

### Composants (emplacements cibles)

| Composant | Fichier | Process | Rôle |
|---|---|---|---|
| PatternBridge | `src/renderer/store/pattern-store.ts` | Renderer | Source unique de l'état du track (Zustand). |
| AudioEngine | `src/renderer/audio/engine.ts` | Renderer | Joue le PatternBridge (synthés + filtres + bus reverb/delay + sidechain). **Pas d'UI.** |
| Sandbox UI | `src/renderer/components/sandbox/*` | Renderer | Grille, panneaux synthé, knobs FX, transport. **N'émet pas de son.** |
| PresetBrowser UI | `src/renderer/components/presets/*` | Renderer | Filtres par sous-genre/catégorie, double-clic pour charger. |
| ChatTutor UI | `src/renderer/components/chat/*` | Renderer | Thread, input, cards « ▶ Charger ». |
| TutorClient | `src/renderer/tutor/client.ts` | Renderer | IPC `chat:send`, streaming + applique les `tool_use` **localement** sur le store. |
| ChatHandler | `src/main/ipc/chat-handler.ts` | Main | Endpoint IPC, délègue au LLMProvider, injecte system prompt + tools, streame. |
| LLMProvider + adapters | `src/main/llm/providers/*.ts` | Main | Interface `chat(...)` + Anthropic / Ollama / OpenAI. |
| SystemPrompt + Tools | `src/main/llm/system-prompt.ts` | Main | Persona, 17 sous-genres + FL Studio. Tools : `load_pattern`, `load_preset`, `list_presets`, `get_current_state`. |
| PresetLoader | `src/main/presets/loader.ts` | Main | Scanne `resources/presets/` (shippé) + `userData/presets/` (user), merge. |
| Storage | `src/main/storage/storage.ts` | Main | Patterns sauvés + historique chat dans `app.getPath('userData')`. |

### Invariants (à respecter absolument)

- Le **schéma Pattern/Preset (Zod)** est défini une seule fois dans `src/shared/schema.ts`
  et partagé renderer + main.
- **AudioEngine sans UI** et **Sandbox UI sans son** → testables séparément.
- Les `tool_use` sont appliqués **dans le renderer** (TutorClient) ; le main ne touche jamais au store.
- Le TutorClient **ne connaît pas le provider** — il fait juste `chat:send`. Le choix du provider est dans les settings.
- Persistance = **fichiers JSON dans `userData/`**. Pas de DB, pas d'auth.

## Sous-genres

17 dans la connaissance du tuteur. **Tier 1** (presets shippés) : hard techno, frenchcore,
forest, trance, drum'n'bass. Les 12 autres (Tier 2) ont des fiches tuteur, presets ajoutés
progressivement. La **DnB family** utilise 32 pas ; les autres 16. BPM jusqu'à 250 (frenchcore).

## Design / UI

- **Thème sombre obligatoire**, esthétique club/industrielle/underground rave (cf. Resident Advisor, Bleep, plugin VST modulaire).
- **Un seul accent néon** (vert acide `#00ff9d` OU rose magenta `#ff2e6e`, pas les deux décoratifs).
- Palette de référence dans le design brief (`--bg-deep #0a0a0f`, etc.).
- Typo technique (Inter / IBM Plex Sans / JetBrains Mono pour les valeurs numériques).
- Knobs/faders visuellement crédibles (pas de slider HTML par défaut). Grille : cases carrées, séparation tous les 4 pas.
- **Pas d'emoji décoratif** dans l'UI finale. Pas de glassmorphism/neumorphism/pastel/Material générique.
- Layout principal : 3 colonnes — PresetBrowser (~280px) · Sandbox (flex-1) · ChatTutor (~400px), TopBar en haut.

## Gestion d'erreurs (principes)

- Erreurs **visibles**, pas de retry silencieux.
- Zod valide avant le PatternBridge → protège des hallucinations LLM (échec = renvoyer `tool_result` d'erreur pour autocorrection).
- Provider par défaut **Ollama** (local, gratuit) ; bascule Anthropic via settings. Clé API chiffrée via `safeStorage` d'Electron.
- Si provider = Anthropic, activer le **prompt caching** sur le system prompt (gros).
- AudioContext initialisé au premier Play (jamais d'auto-play avant interaction user).

## Tests

- **Unit (Vitest)** : PatternBridge, schéma Zod, AudioEngine (Tone mocké), TutorClient (IPC mockée),
  PresetLoader, et un **contract test** unique réappliqué à chaque adapter LLMProvider.
- **Intégration (Playwright Electron)** : 3-5 scénarios e2e avec LLM mocké.
- **Manuel** : patterns de référence par sous-genre Tier 1 (à l'oreille) + golden conversations par famille de genres.
- **Hors scope** : couverture de code, benchmarks perf audio, régression visuelle.

### Validation navigateur (Chrome DevTools MCP) — **par défaut, dès que c'est possible**

> Après tout changement renderer (UI, layout, audio, store), **valider dans un vrai navigateur**
> via le MCP `chrome-devtools`, en plus des tests Vitest. Le DOM réel attrape ce que jsdom rate
> (layout, valeurs calculées, événements souris natifs, erreurs console). C'est le réflexe par défaut.

Procédure :
1. Lancer le dev server : `wsl -e bash -lic 'cd ~/dev/sideseek && npm run dev'` (en arrière-plan).
   Le **renderer Vite est joignable** sur `http://localhost:5173` (ou 5174 si le port est pris).
   `npm run dev` ouvre **aussi** une vraie fenêtre Electron via WSLg (cf. plus bas) — pour le pur
   renderer, le navigateur suffit ; pour l'IPC, passer par la fenêtre Electron.
2. `chrome-devtools` : `new_page` / `navigate_page` vers `http://localhost:5173`, puis
   `take_screenshot` (vue d'ensemble), `list_console_messages` (erreurs), `evaluate_script`
   (assertions DOM précises : largeurs, attributs `title`, paths SVG…), `click` + `evaluate_script`
   pour rejouer une interaction et lire l'état résultant.
3. Pour les events React commités de façon asynchrone (clic, contextmenu), **attendre un `requestAnimationFrame`**
   avant de relire le DOM (sinon on lit avant le re-render).

Ce que le navigateur **peut** valider : tout le renderer pur — layout, primitives, grille, knobs/faders,
figures SVG, tooltips, comportement souris, graphe audio Tone (état du store).

Ce qu'il **ne peut pas** valider (→ nécessite la fenêtre Electron, cf. ci-dessous) : tout ce qui passe
par l'**IPC** (presets, chat/tuteur, persistance projets, settings). Dans le navigateur seul le bridge est
absent — l'erreur console `bridge … indisponible (hors Electron ?)` est **attendue**, de même que le warning
AudioContext (autoplay) et le `404 favicon.ico` (bénins, à ignorer).

### Validation Electron complète (fenêtre GUI via WSLg) — **pour tout ce qui touche l'IPC**

> WSLg (Windows 11) fournit un display (`DISPLAY=:0`, Wayland) **et** PulseAudio à WSL. `npm run dev`
> ouvre donc une **vraie fenêtre Electron** avec son audible jusqu'à Windows — l'app complète (chat tuteur,
> chargement presets, persistance projets, settings, audio) devient testable manuellement, pas seulement
> le renderer. La fenêtre est mappée par Weston (`appId:sideseek` dans `/mnt/wslg/weston.log`).

- Dès qu'un changement touche l'**IPC ou l'audio réel**, valider dans la fenêtre Electron, pas seulement
  dans le navigateur. La skill projet **`/sideseek-debug`** décrit la procédure complète (lancement, checks,
  pièges) — l'invoquer pour ce type de debug.
- Réserve bénigne : `Exiting GPU process … initialization` → Electron bascule sur SwiftShader (rendu GL
  logiciel). Normal sous WSLg, sans impact sur l'IPC ni l'audio.
- Repo **unique** sur le FS WSL — pas de clone Windows natif (la toolchain reste nvm v24 côté WSL).

## Hors scope MVP

Samples audio · EQ paramétrique / compresseurs / disto par piste · export audio/MIDI ·
import/export `.flp` · upload+analyse WAV · sync multi-device / comptes / partage public ·
cursus structuré type Duolingo · presets des 12 sous-genres Tier 2.
