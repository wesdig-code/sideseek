# Tuteur ↔ Song (SP4b) — design

## Résumé

- **Impact** — En vue Arrangement/Mixage, le tuteur IA « voit » le morceau (song) et peut l'arranger et le mixer via tool_use (poser/déplacer/supprimer des clips, BPM, niveaux/mute/solo/sends, master) ; en Sandbox, rien ne change.
- **Modèle de données** — Aucun changement du schéma `Song`/`Pattern`. Ajouts : `LANE_SLUGS`/`LaneSlug` dans `shared/song-schema.ts`, schémas Zod d'entrée des tools song dans `shared/chat-schema.ts`, champ `surface: 'pattern' | 'song'` dans le payload `chat:start`.
- **Scripts** — Aucun. (`npm run typecheck`, `npx vitest run` pour valider.)
- **⚠ Sécurité** — Aucun nouveau secret/réseau. Le LLM peut désormais muter l'arrangement : chaque tool_use est validé par Zod et les no-ops (chevauchement) renvoient un `tool_result` d'erreur explicite → pas de mutation silencieuse hors-schéma.
- **Librairies** — Aucune.
- **Changements majeurs** — `TOOLS` (main) renommé en `PATTERN_TOOLS` ; `chat:start` gagne un champ `surface` (payload élargi, rétrocompat assurée par défaut `'pattern'`).

## Objectif

Compléter l'épic #4 (issue #16, SP4b) : intégrer le tuteur au **song** (arrangement), en miroir
exact du couplage tuteur↔sandbox (pattern) existant. SP4a a déjà livré l'onglet Mixage, le solo
audible, le BPM par vue et la sauvegarde du song ; il **reste uniquement** l'intégration tuteur.

Critères d'acceptation couverts ici (issue #16) :
- [x] Le tuteur « voit » le song et peut le modifier via tool_use, validé par Zod.

Les autres critères (#16) sont déjà satisfaits par SP4a (Mixage/solo, BPM cohérent, save/restore song).

## Principe : tuteur view-aware

Le tuteur bascule de surface selon la **vue active** (`useUiStore().view`) :

| Vue | `surface` | Snapshot injecté | Jeu de tools |
|---|---|---|---|
| `sandbox` | `pattern` | `serializeSnapshot(pattern)` (inchangé) | `PATTERN_TOOLS` |
| `arrangement` / `mixage` | `song` | `serializeSongSnapshot(song)` (nouveau) | `SONG_TOOLS` |

- Le renderer (`TutorClient.oneTurn`) lit la vue, calcule `surface = view === 'sandbox' ? 'pattern' : 'song'`,
  construit le snapshot correspondant et passe `surface` dans `chat:start`.
- Le main sélectionne le jeu de tools et le **libellé** du snapshot selon `surface`.
- **Le system prompt décrit les DEUX surfaces** et reste stable d'un message à l'autre → le
  **prompt caching Anthropic** (system prompt volumineux) est préservé. C'est le snapshot +
  les tools disponibles qui signalent au LLM la surface active, pas un system prompt variable.

## Vocabulaire de lane (adressage LLM)

Les tools song adressent les lanes par **slug lisible** plutôt que par l'encodage interne
`LaneRef` (`number | 'lead' | { aux: number }`). Mapping dérivé 1:1 de `src/renderer/arrangement/lanes.ts` :

| slug | LaneRef | nom maquette |
|---|---|---|
| `kick` | `0` | KICK |
| `clap` | `1` | CLAP |
| `hats` | `2` | HATS |
| `sub_bass` | `3` | SUB BASS |
| `lead` | `'lead'` | ACID LEAD |
| `rumble` | `{ aux: 0 }` | RUMBLE |
| `pad` | `{ aux: 1 }` | ATMOS PAD |
| `fx` | `{ aux: 2 }` | FX / RISER |

- **Source de vérité** : `LANE_SLUGS: LaneSlug[]` dans `shared/song-schema.ts` (sans dépendance renderer),
  utilisée pour le Zod `z.enum(LANE_SLUGS)`.
- **Mapping slug→LaneRef** : dans le renderer (`song-tutor.ts`), réutilise `LANES` de `lanes.ts`.
- **Invariant testé** : `LANE_SLUGS` et les slugs portés par `LANES` sont alignés (même ensemble,
  même ordre) — un test échoue si l'un dérive de l'autre. (Ajout d'un champ `slug` à `LaneMeta`.)

## Tools song (granulaires, validés Zod)

Déclarés dans `SONG_TOOLS` (`src/main/llm/tools.ts`, ToolDef JSON-schema), entrées validées par
des schémas Zod dans `shared/chat-schema.ts`, dispatchés par `dispatchSongTool` (renderer).

| Tool | Entrée | Action song-store | No-op possible |
|---|---|---|---|
| `add_loop` | `{ atBar: int≥0 }` | `addClipsFromPattern(patternCourant, atBar)` | chevauchement (toutes lanes) |
| `add_clip` | `{ lane, atBar: int≥0, lengthBars: int≥1 }` | `drawClip(ref, atBar, lengthBars)` (clip vide) | chevauchement / pas de place |
| `move_clip` | `{ lane, index: int≥0, toBar: int≥0 }` | `moveClip(ref, index, toBar)` | chevauchement / index hors borne |
| `delete_clip` | `{ lane, index: int≥0 }` | `deleteClip(ref, index)` | index hors borne |
| `duplicate_clip` | `{ lane, index: int≥0 }` | `duplicateClip(ref, index)` | pas de place |
| `set_song_bpm` | `{ bpm: 60..250 }` | `setBpm(bpm)` | — |
| `set_lane_mix` | `{ lane, level?: 0..1, muted?: bool, solo?: bool, reverbSend?: 0..1, delaySend?: 0..1 }` | `setLevel` / `setMute` / `setSolo` / `setLaneSend(...,'reverb'/'delay')` | — |
| `set_master` | `{ sidechainAmount?: 0..1, sidechainRelease?: 0..1, level?: 0..1, reverbMix?: 0..1, delayMix?: 0..1 }` | `patchMaster` / `patchReverbBus({mix})` / `patchDelayBus({mix})` | — |
| `get_song_state` | `{}` | `serializeSongSnapshot(song)` | — |

Notes :
- `add_loop` pose la **boucle courante de la sandbox** (le pattern) sur toutes les lanes, comme le
  bouton « Envoyer la boucle ». `add_clip` crée un clip **vide** sur une seule lane (édition fine du
  contenu = en sandbox, hors scope tuteur — cf. décision de cadrage).
- `set_lane_mix` accepte plusieurs champs à la fois ; chaque champ présent déclenche l'action store
  correspondante. `muted`/`solo` sont des **set explicites idempotents**.

### Ajouts au song-store

Le store n'expose aujourd'hui que des **toggles** (`toggleMute`, `toggleSolo`) — risqué pour un LLM
(double bascule). Ajout de deux setters idempotents, utilisés par le dispatcher (les toggles UI restent) :

- `setMute(lane: LaneRef, on: boolean)` — fixe `muted` (drum/lead/aux).
- `setSolo(lane: LaneRef, on: boolean)` — fixe `soloed[idx]` (index transient : 0-3 drums, 4 lead, 5-7 aux).

### Feedback honnête (autocorrection)

Plusieurs actions du store sont des **no-ops silencieux** (chevauchement, pas de place, index
invalide → `return {}`). Pour respecter le principe CLAUDE.md « erreurs visibles, `tool_result`
d'erreur pour autocorrection », `dispatchSongTool` :

1. lit l'état pertinent **avant** l'action (nb de clips de la lane, ou présence du clip cible) ;
2. applique l'action ;
3. relit l'état **après** ; si rien n'a changé pour une action censée muter, renvoie
   `{ isError: true, content: "Clip non posé : chevauchement à la mesure N." }` (message ciblé selon le tool).

Les succès renvoient un `content` court (« Boucle posée à la mesure N. »).

## Snapshot du song

`serializeSongSnapshot(song: Song): string` — format texte compact (miroir de `serializeSnapshot`
du pattern), destiné au contexte LLM (pas à l'affichage) :

```
<subGenre> · <bpm> BPM · swing <swing> · <lengthBars> mesures[· loop <start>–<end>]
master: sidechain <amount>/rel <release> · niveau <level> · reverbBus mix <mix> · delayBus mix <mix>
<slug> [muté][solo] niveau <level> rev <send> dly <send>: <n> clips [mesures a–b (Lm), c–d (Lm)]
... (8 lanes ; une lane sans clip → « aucun clip »)
```

Les lanes sont nommées par **slug** (cohérent avec les tools). Le lead indique sa tonalité
(`key.root key.scale`). Inclut l'état de mute (persistant) et de solo (transient).

## Flux IPC (modifié)

- `shared/chat-schema.ts` : le type du payload `chat.start` gagne `surface: 'pattern' | 'song'`.
- `src/preload/index.ts` : `chat.start(payload)` transporte `surface` (type élargi).
- `src/main/ipc/chat-handler.ts` :
  - `StartPayload` gagne `surface` (défaut `'pattern'` si absent → rétrocompat).
  - `withSnapshot(messages, snapshot, surface)` : libellé `[État courant de la sandbox]` (pattern)
    ou `[État courant de l'arrangement]` (song).
  - `tools: surface === 'song' ? SONG_TOOLS : PATTERN_TOOLS`.

## System prompt

`PERSONA` (dans `system-prompt.ts`) gagne un paragraphe « arrangement / song » :
- modèle : 8 lanes nommées par slug (`kick, clap, hats, sub_bass, lead, rumble, pad, fx`), clips
  positionnés en **mesures** (1-indexées à l'oral, 0-indexées dans les tools via `atBar`), `index`
  = position du clip dans sa lane (cf. `get_song_state`) ;
- usage : `add_loop` pour poser la boucle courante, `add_clip` pour un emplacement vide, puis
  arranger (`move`/`duplicate`/`delete`) et mixer (`set_lane_mix`/`set_master`/`set_song_bpm`) ;
- rappel : l'édition fine du contenu (pas/notes) se fait dans la sandbox.

Le prompt décrit les deux surfaces ; `buildSystemPrompt()` reste sans argument (stable, cacheable).

## Fichiers touchés

**Shared**
- `src/shared/song-schema.ts` — `LANE_SLUGS` + type `LaneSlug`.
- `src/shared/chat-schema.ts` — Zod inputs des 9 tools song + `surface` dans le type payload.

**Main**
- `src/main/llm/tools.ts` — renomme `TOOLS` → `PATTERN_TOOLS` ; ajoute `SONG_TOOLS`.
- `src/main/llm/system-prompt.ts` — paragraphe arrangement.
- `src/main/ipc/chat-handler.ts` — `surface` (payload, libellé snapshot, sélection tools).

**Renderer**
- `src/renderer/arrangement/song-snapshot.ts` *(nouveau)* — `serializeSongSnapshot`.
- `src/renderer/arrangement/song-tutor.ts` *(nouveau)* — `dispatchSongTool` + map slug→LaneRef.
- `src/renderer/arrangement/song-store.ts` — `setMute`, `setSolo`.
- `src/renderer/arrangement/lanes.ts` — champ `slug` sur `LaneMeta`.
- `src/renderer/tutor/client.ts` — `oneTurn` view-aware ; `dispatchTool` délègue les tools song.
- `src/preload/index.ts` — `surface` dans `chat.start`.

## Tests (Vitest)

- **song-snapshot** : header (bpm/swing/mesures/loop), master, lanes nommées par slug, clips
  (mesures + longueur), lane vide, lane mutée, lane en solo, tonalité du lead.
- **song-tutor (dispatch)** :
  - chaque tool applique la bonne action store sur la bonne lane (les 8 slugs → bon `LaneRef`) ;
  - Zod rejette les entrées invalides (slug inconnu, `bpm` hors borne, `atBar` négatif) → `isError` ;
  - no-op détecté : `move_clip`/`add_*` en chevauchement → `isError` avec message ciblé ;
  - `set_lane_mix` multi-champs déclenche bien chaque action ; `set_master` mappe vers patch* ;
  - `get_song_state` renvoie le snapshot.
- **invariant lanes** : `LANE_SLUGS` ↔ slugs de `LANES` alignés.
- **client view-aware** (`chat.start` mockée) : `view='sandbox'` → snapshot pattern + `surface:'pattern'` ;
  `view='arrangement'`/`'mixage'` → snapshot song + `surface:'song'`.
- **chat-handler** : `surface:'song'` → `SONG_TOOLS` + libellé arrangement ; absent/`'pattern'` →
  `PATTERN_TOOLS` + libellé sandbox (rétrocompat).

**Hors scope tests** : e2e LLM réel (mocké ailleurs). Validation manuelle du tool_use réel dans la
fenêtre Electron via la skill `/sideseek-debug`.

## Hors scope (rappel)

- Édition fine du contenu des clips par le tuteur (pas/notes) — se fait en sandbox.
- `load_song` complet (remplacement global) — écarté au profit des tools granulaires.
- Nouveaux composants UI : aucun (la chat UI existante sert les deux surfaces).

## Références

- Issue #16 (épic #4). Spec SP1 : `docs/superpowers/specs/2026-06-11-arrangement-timeline-sp1-design.md`.
- Couplage existant à mirroir : `src/renderer/tutor/{client,snapshot}.ts`, `src/main/llm/tools.ts`,
  `src/main/ipc/chat-handler.ts`.
