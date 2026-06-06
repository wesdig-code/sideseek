# M4 — Tuteur IA — Spec de design

**Date :** 2026-06-06
**Auteur :** Fabrice Morin (brainstormé avec Claude)
**Statut :** Validé par l'utilisateur, prêt pour le plan d'implémentation
**Spec parente :** [`2026-06-05-techno-learning-app-design.md`](./2026-06-05-techno-learning-app-design.md)
**Tranches précédentes :** [`2026-06-05-m0-m2-boucle-coeur-jouable-design.md`](./2026-06-05-m0-m2-boucle-coeur-jouable-design.md) · [`2026-06-06-m3-presets-design.md`](./2026-06-06-m3-presets-design.md) (mergées)

---

## Contexte

M0–M3 sont mergés : app Electron, store Zustand `PatternBridge` validé par un schéma Zod
partagé, AudioEngine Tone.js (4 rôles fixes kick/clap/hat/bass), et la bibliothèque de presets
(premier IPC métier). **M4 ajoute le tuteur IA** : le chat LLM spécialisé prod électronique qui
répond, donne des exercices, et **pilote la sandbox via tool use**. C'est le second couplage
majeur du produit (le premier étant presets → sandbox).

Rappel du milestone restant après M4 : M5 Persistance (+ Settings UI + safeStorage, reportés ici).

## Objectif de la tranche

Discuter avec un tuteur qui (a) **voit** le pattern courant à chaque message (snapshot injecté en
contexte) et (b) **agit** sur la sandbox : charger un pattern complet, charger un preset, lister
les presets, lire l'état courant. Réponses en streaming, tool calls validés par Zod avant
application, erreurs visibles sans retry silencieux.

## Décisions de cadrage (validées au brainstorm)

1. **Providers : Ollama (défaut) + Anthropic.** OpenAI reporté. Le contract test unique tourne
   donc sur 2 adapters dès M4, garantissant qu'un swap de provider ne casse rien.
2. **Les 4 tools, dont `load_pattern`.** Générer un `Pattern` complet valide est exigeant pour un
   petit modèle local (cf. le gotcha `synthParams` ci-dessous) ; on s'appuie sur l'autocorrection
   via `tool_result` d'erreur plutôt que de retirer le tool.
3. **Settings UI + clé API chiffrée (`safeStorage`) reportés à M5.** M4 lit la config provider
   depuis un fichier hors-UI (`userData/settings.json`) et la clé Anthropic depuis l'environnement.
4. **System prompt sur les 17 sous-genres** dès M4 (conforme à la vision finale).
5. **Boucle agentique orchestrée côté renderer** (cf. § Architecture). Le main reste un endpoint
   de streaming sans état de conversation.

---

## Architecture — où vit la boucle agentique

**Décision : le `TutorClient` (renderer) orchestre la boucle ; le `ChatHandler` (main) est un
endpoint de streaming sans état.** Un appel = **un seul** `provider.chat()` qui streame un tour
d'assistant. Le renderer boucle :

```
TutorClient.send(userText)
  → snapshot du store courant
  → IPC chat:start (messages complets + snapshot)
  → main : provider.chat({ system, messages, tools }) → streame des ChatChunk
  → renderer accumule le tour d'assistant (texte + tool_use)
  → si stop_reason = 'tool_use' :
       pour chaque tool_use : exécution LOCALE (Zod → store / lecture)
       append un message user avec les tool_result
       → relance IPC chat:start (boucle)
     sinon (end_turn / refusal / max_tokens) :
       fin du tour, affichage final
```

Pourquoi cette répartition :
- **Respecte l'invariant** « les `tool_use` sont appliqués dans le renderer ; le main ne touche
  jamais au store » sans dupliquer l'état de conversation dans le main.
- **Main quasi sans état** : il ne garde qu'un `AbortController` par requête en vol (pour
  `chat:cancel`). L'historique du thread vit dans le renderer (`chat-store`).
- **Streaming naturel** : une connexion provider par tour, pas de pause/reprise côté main.

Conséquence : le renderer renvoie l'**historique complet** (`Message[]`, y compris les blocs
`tool_use`/`tool_result`) à chaque tour ; le main n'injecte que le system prompt + les défs de
tools + le snapshot dynamique.

## Schémas partagés (`src/shared/chat-schema.ts`, nouveau fichier)

Importe `PatternSchema` depuis `schema.ts`. Types provider-agnostiques, validés par Zod.

```ts
import { z } from 'zod';
import { PatternSchema } from './schema';

// --- Messages (provider-agnostiques) ---
export const TextBlockSchema = z.object({ type: z.literal('text'), text: z.string() });
export const ToolUseBlockSchema = z.object({
  type: z.literal('tool_use'),
  id: z.string(),
  name: z.string(),
  input: z.unknown(), // validé par le schéma du tool concerné au moment du dispatch
});
export const ToolResultBlockSchema = z.object({
  type: z.literal('tool_result'),
  toolUseId: z.string(),
  content: z.string(),
  isError: z.boolean().default(false),
});
export const ContentBlockSchema = z.discriminatedUnion('type', [
  TextBlockSchema, ToolUseBlockSchema, ToolResultBlockSchema,
]);
export const MessageSchema = z.object({
  role: z.enum(['user', 'assistant']),
  content: z.array(ContentBlockSchema),
});
export type Message = z.infer<typeof MessageSchema>;

// --- Chunks de streaming (ce que le provider émet) ---
export type ChatChunk =
  | { type: 'text_delta'; text: string }
  | { type: 'tool_use'; id: string; name: string; input: unknown }
  | { type: 'done'; stopReason: 'end_turn' | 'tool_use' | 'max_tokens' | 'refusal' }
  | { type: 'error'; message: string };

// --- Inputs des 4 tools (Zod) ---
export const LoadPatternInput = PatternSchema; // pattern complet
export const LoadPresetInput = z.object({ presetId: z.string() });
export const ListPresetsInput = z.object({
  subGenre: z.string().optional(),
  category: z.enum(['kit', 'bass', 'pattern']).optional(),
});
export const GetCurrentStateInput = z.object({}); // aucun argument
```

Notes :
- `load_pattern` valide son input contre **`PatternSchema` complet**. ⚠️ **Gotcha `synthParams`** :
  `TrackSchema` exige (via `superRefine`) que `synthParams` contienne **exactement** les clés du
  rôle (`SYNTH_PARAM_KEYS[role]`). Le LLM doit fournir le set complet par piste — un patch partiel
  est rejeté. La **description du tool** (dans `system-prompt.ts`) énumère ces clés par rôle pour
  guider le modèle, et un input invalide renvoie un `tool_result` `isError:true` détaillé pour
  autocorrection.
- `input` reste `z.unknown()` dans le message ; il est parsé/validé au **dispatch** (renderer)
  contre le schéma du tool nommé. Toujours `JSON.parse` (jamais de string-match) : les modèles
  4.6+ peuvent échapper l'Unicode/les slashes différemment.

## Définition des tools (`src/main/llm/system-prompt.ts`)

Format provider-agnostique (JSON Schema), traduit par chaque adapter vers son SDK :

| Tool | Input (JSON Schema) | Effet (renderer) |
|---|---|---|
| `load_pattern` | `Pattern` complet | `loadPattern(pattern)` après validation `PatternSchema`. |
| `load_preset` | `{ presetId }` | `apply(preset)` via `presets/apply.ts` (kit/bass/pattern de M3). |
| `list_presets` | `{ subGenre?, category? }` | retourne le catalogue filtré (via `presets/client.ts`). |
| `get_current_state` | `{}` | retourne le snapshot du store courant. |

`load_pattern` et `load_preset` **mutent** le store ; `list_presets` et `get_current_state` sont
en **lecture seule**. Tous sont exécutés dans le renderer (uniformité + invariant store).

## Main — couche LLM

### Interface (`src/main/llm/types.ts`)

```ts
import type { Message, ChatChunk } from '../../shared/chat-schema';
export interface ToolDef { name: string; description: string; inputSchema: object } // JSON Schema
export interface LLMProvider {
  chat(opts: { system: string; messages: Message[]; tools: ToolDef[] }): AsyncIterable<ChatChunk>;
  ping(): Promise<boolean>; // dispo / accessibilité
}
```

### Adapters (`src/main/llm/providers/*.ts`)

- **`ollama.ts`** (défaut) — SDK `ollama`, modèle par défaut `llama3.1:8b` (configurable ;
  cf. question ouverte). Streaming + function calling. `ping()` = requête HTTP sur
  `http://localhost:11434`. Traduit `tool_calls` → chunks `tool_use`.
- **`anthropic.ts`** — `@anthropic-ai/sdk`, `client.messages.stream()`. Contraintes du SDK
  (modèles Opus 4.x / Sonnet 4.x actuels) :
  - **`thinking: { type: 'adaptive' }`** ; **pas** de `budget_tokens`, `temperature`, `top_p`
    (retournent 400 sur les modèles récents).
  - Modèle par défaut **`claude-opus-4-8`** (configurable). `max_tokens` généreux car streaming.
  - **Prompt caching** : `cache_control: { type: 'ephemeral' }` sur le **dernier bloc system
    stable** (persona + 17 sous-genres + FL Studio + défs tools — le gros). Le **snapshot
    dynamique du pattern passe APRÈS ce breakpoint** (bloc system trailing sans `cache_control`,
    ou en tête du message user) — sinon il invalide le cache à chaque message.
  - Parser les inputs de tool en JSON. Mapper `stop_reason` → `ChatChunk.done.stopReason`
    (`tool_use` / `end_turn` / `max_tokens` / `refusal`).

### System prompt (`src/main/llm/system-prompt.ts`)

Persona tuteur prod électronique + idiomes FL Studio + fiches des **17 sous-genres** + les défs
JSON Schema des 4 tools (avec, pour `load_pattern`, l'énumération des clés `synthParams` par rôle).
Construit en **blocs** pour le caching : partie stable (persona/connaissances/tools) cachée, partie
dynamique (snapshot) hors cache.

### Config provider (`src/main/llm/config.ts`)

- Lit `userData/settings.json` ; défaut `{ provider: 'ollama', ollamaModel: 'llama3.1:8b',
  anthropicModel: 'claude-opus-4-8' }`. Fichier absent → défauts en mémoire (pas d'écriture en M4).
- Clé Anthropic : `process.env.ANTHROPIC_API_KEY` (dev). **`safeStorage` + saisie UI = M5.**
- Précurseur minimal du `Storage` de M5 ; pas de schéma de migration ici.

### IPC (`src/main/ipc/chat-handler.ts`)

Streaming **par events** (pas `invoke`, qui ne streame pas) :

```
Renderer (TutorClient)                    Main (ChatHandler)
  chat.start({ requestId, messages,        ipcMain.on('chat:start') →
    snapshot }) ──────send───────────▶       provider = resolve(config)
                                             if !await provider.ping(): emit error chunk
                                             system = buildSystemPrompt(snapshot)
                                             for await chunk of provider.chat(...):
  onChunk(cb) ◀────webContents.send──────      webContents.send('chat:chunk',{requestId,chunk})
  chat.cancel(requestId) ───send────────▶   ipcMain.on('chat:cancel') → AbortController.abort()
```

- Le main garde une `Map<requestId, AbortController>` (seul état). Aucune touche au store.
- **Preload** (`src/preload/index.ts`) — étend l'API M3 :
  `chat: { start, cancel, onChunk }` (`onChunk` retourne un disposer qui `removeListener`).
  Met à jour `preload.d.ts` (`window.sideseek.chat`). Canaux explicites, sécurité Electron
  (`contextIsolation`/`sandbox`) inchangée — **aucun appel réseau depuis le renderer**.

## Renderer

- **`src/renderer/store/chat-store.ts`** (Zustand, nouveau) — thread (`Message[]`), état de
  streaming (texte partiel du tour courant), flag `isStreaming`, dernière erreur. Actions :
  `appendUser`, `startAssistantTurn`, `pushDelta`, `commitAssistantTurn`, `setError`.
- **`src/renderer/tutor/client.ts`** — `TutorClient` : la boucle agentique (§ Architecture).
  S'abonne à `chat.onChunk`, accumule un tour, dispatch les `tool_use` :
  - `load_pattern` → `LoadPatternInput.safeParse` → succès `store.loadPattern` ; échec →
    `tool_result` `isError:true`.
  - `load_preset` → résout le preset puis `apply()` (`presets/apply.ts`).
  - `list_presets` → `presetsClient.list()` filtré → `tool_result`.
  - `get_current_state` → `snapshot()` → `tool_result`.
  Puis relance un tour avec les `tool_result` jusqu'à `end_turn`. **Ne connaît pas le provider.**
- **`src/renderer/tutor/snapshot.ts`** — sérialise le pattern courant du store en texte compact
  (bpm, swing, numSteps, sous-genre, par piste : on/off des pas + son + filtre + sends ; master
  sidechain). Injecté à chaque `chat.start`.
- **`Screen3ChatTutor.tsx`** (câblé) — remplace le JSX statique par le thread réel
  (`chat-store`), l'input (⏎ envoyer / ⇧⏎ nouvelle ligne), les cards « ▶ Charger » rendues à
  partir des `tool_use` du thread, la bulle d'erreur « Réessayer » (re-send du dernier message
  user bufferisé), le badge provider **en lecture seule** (depuis la config ; bascule = M5).

## Flux (rappel, conforme à la spec maîtresse)

- **① Tuteur → Sandbox** : message → snapshot + historique → main → stream texte + `tool_use:
  load_pattern/load_preset` → renderer valide (Zod) + applique au store → AudioEngine reflète →
  card « ▶ chargé » + explication.
- **② Sandbox → Tuteur** : chaque message embarque le snapshot du pattern courant en contexte ;
  `get_current_state` reste dispo pour les sessions longues.
- **③ Édition locale** : inchangé (boucle store/AudioEngine, sans LLM).

## Gestion d'erreurs

| Panne | Stratégie |
|---|---|
| Provider Ollama down | `ping()` avant chaque call. Échec → chunk `error` → bulle UI : « Ollama n'est pas accessible. Lance `ollama serve` ou change de provider dans les settings. » |
| LLM injoignable (réseau / 5xx / timeout) | Bulle d'erreur + « Réessayer ». Dernier message user bufferisé. **Pas de retry silencieux.** |
| Tool call mal formé (hallucination) | Zod rejette **avant** le store. `tool_result` `isError:true` détaillé renvoyé → le LLM se corrige. Le store n'est jamais touché. |
| `stop_reason: 'refusal'` | Affiché comme message normal ; pas de re-send automatique. |
| AudioContext bloqué | Si le tuteur charge un pattern avant le premier Play : appliqué au store mais **pas d'auto-play**. Bandeau « ▶ Clique pour entendre ». |
| Clé Anthropic absente (provider=anthropic) | Erreur claire au démarrage du call : « Définis `ANTHROPIC_API_KEY` ou reste sur Ollama. » (UI de saisie = M5.) |
| Stream interrompu (fenêtre fermée) | M4 : le tour en cours est perdu (historique en mémoire). Sauvegarde/restauration = **M5**. |

Principes : erreurs **visibles**, Zod protège le `PatternBridge` des hallucinations, coût LLM nul
par défaut (Ollama), sécurité Electron préservée.

## Stratégie de tests

### Unit (Vitest)
- **`chat-schema`** : `MessageSchema`/`ContentBlockSchema` valides + invalides ; inputs des 4 tools
  (notamment `LoadPatternInput` rejette un `synthParams` incomplet — le gotcha).
- **Contract test LLMProvider** (unique, réappliqué à chaque adapter) : SDK/HTTP mocké → mêmes
  séquences de `ChatChunk` (text_delta… tool_use… done) pour des réponses provider équivalentes.
  Garantit l'interchangeabilité Ollama/Anthropic.
- **`TutorClient`** (IPC mockée) : un `tool_use: load_pattern` valide déclenche `store.loadPattern`
  et renvoie un `tool_result` succès ; un pattern invalide → `tool_result` `isError:true` et store
  inchangé ; `load_preset`/`list_presets`/`get_current_state` dispatchés au bon endroit ; la boucle
  relance jusqu'à `end_turn`.
- **`snapshot.ts`** : sérialise un pattern connu en texte attendu (déterministe).
- **`config.ts`** : défauts quand `settings.json` absent ; lecture quand présent.

### Manuel
- **Golden conversations** : ~10 questions types **par famille** (techno, hardcore, psy, trance,
  DnB), lues et comparées entre Ollama et Anthropic. À refaire après modif du system prompt.
- Câblage : le tuteur charge un pattern → la grille/les FX reflètent ; un pattern DnB (32 pas)
  agrandit la grille.

### Hors scope
e2e Playwright (milestone ultérieur), couverture, régression visuelle, validation audio à l'oreille
(déjà couverte par M2/M3).

## Hors scope M4 (reporté)

Settings UI (choix provider + saisie clé) et chiffrement `safeStorage` · persistance de
l'historique de chat + restauration d'un stream interrompu (M5) · provider OpenAI · prompt caching
multi-breakpoint avancé · presets Tier-2 · bascule de provider depuis le badge du chat (lecture
seule en M4).

## Questions ouvertes pour le plan d'implémentation

- **Modèle Ollama par défaut** : `llama3.1:8b` à valider sur les 17 sous-genres + la fiabilité du
  function calling (`load_pattern` complet). Replis : `qwen2.5:14b`, `mistral-nemo`.
- Format exact du snapshot texte (compacité vs lisibilité pour le LLM) — à caler aux golden
  conversations.
- Détail du mapping `tool_calls` Ollama → `ChatChunk.tool_use` (le streaming de function calling
  varie selon le modèle).
