# SP1 — Fondations d'arrangement jouables (Timeline)

## Résumé

- **Impact** — Nouvelle vue **Arrangement** (timeline) jouable, à côté de la Sandbox : enchaîner des clips par instrument pour composer un morceau (intro/build/drop…).
- **Modèle de données** — Nouveaux schémas Zod `Song/Lane/Clip` (+ `LeadLane/LeadClip`) ; refacto **additive** `DrumVoice`/`LeadVoice` (type `Track`/`LeadTrack` **inchangé**) ; champ `song` nullable ajouté à `Session` et `Project`.
- **Scripts** — `Aucun` (cycles habituels : `npm run typecheck` · `test` · `dev`).
- **⚠ Sécurité** — `Aucun` (pas de secret ni d'appel réseau ; écriture JSON dans `userData/` déjà existante, restauration rétro-compatible des projets/sessions sans `song`).
- **Librairies** — `Aucun` (Tone.js, Zustand, Zod déjà présents).
- **Changements majeurs** — Refacto de schéma **non-breaking** (`z.infer` identique, à vérifier au typecheck) ; nouveau **mode audio « arrangement »** partageant le graphe existant ; navigation par **onglets** Sandbox/Arrangement.

> Issue GitHub #4 — « Écran timeline pour composer un morceau complet ».
> Maquette source : bundle `perso-music-design`, `Écran 7 - Timeline.html` + `timeline.jsx`
> (claude.ai/design). Copie locale de travail : `.design-handoff/` (non commitée).

## Contexte et intention

L'app ne joue aujourd'hui qu'**un seul `Pattern`** (4 pistes kick/clap/hat/bass + lead
optionnel) en **boucle**. L'issue demande de passer « du pattern au morceau complet » en
**enchaînant plusieurs patterns dans le temps** (intro → build → drop → breakdown…).

La maquette montre une vue **Arrangement façon DAW** : des **lanes d'instruments**, chacune
portant des **clips** posés sur une timeline en mesures, avec règle, playhead, région bouclée,
toolbar et barre d'état. Modèle retenu (décision produit) : **clips par instrument** — la lane
porte l'**instrument** (sound-design), le clip porte le **contenu** (pas/notes sur N mesures).

Le chantier complet (8 lanes, nouveaux instruments, outils d'édition fins, mixage, tuteur) est
**découpé en sous-projets**. Ce document spécifie **SP1 uniquement**.

### Découpe d'ensemble (pour mémoire)

- **SP1 (ce doc)** — modèle `Song/Lane/Clip`, vue Arrangement (5 lanes), lecture séquencée,
  persistance, édition de placement (créer/bouger/supprimer/dupliquer).
- **SP2** — 3 instruments manquants (rumble, pad atmos, FX riser/impact) + timbre acid 303 du
  lead ⇒ généralisation à **8 lanes** comme la maquette.
- **SP3** — outils d'édition fins : crayon/dessin, ciseaux, resize, snap configurable, éditeur
  de pas par clip (double-clic → grille).
- **SP4** — onglet Mixage, intégration tuteur (snapshot + tool_use sur le song).

## Périmètre de SP1

**Inclus :**
1. Modèle `Song / Lane / Clip` partagé (Zod) dans `src/shared/`, par **refacto additive** :
   extraction de `DrumVoice` (le type `Track` reste inchangé).
2. Vue **Arrangement** fidèle à la maquette, à **5 lanes** (kick, clap, hat, bass, lead).
3. **Lecture séquencée** : l'`AudioEngine` joue le song le long de la timeline (changement de
   clip aux frontières de mesure), playhead en mesures, région bouclée optionnelle.
4. **Édition de placement** : envoyer la boucle Sandbox → clips ; sélection, déplacement
   (drag, snap mesure), suppression, duplication.
5. **Coexistence** Sandbox / Arrangement via **onglets** ; le modèle mono-`Pattern` survit.
6. **Persistance** du song (session + projet), rétro-compatible.

**Exclus de SP1 (→ SP2/SP3/SP4) :** nouveaux instruments et 8e lane, dessin/ciseaux/resize/snap
configurable, éditeur de pas par clip, onglet Mixage, automation, tuteur sur le song.

## Cartographie maquette → app

| Lane maquette | SP1 | Remarque |
|---|---|---|
| KICK (909) | `kick` | existant |
| SUB BASS (sub 150) | `bass` (voiceType `sub`) | existant |
| CLAP (analog) | `clap` | existant |
| HATS (closed 16e) | `hat` | existant |
| ACID LEAD (TB-303) | `lead` | existant (timbre 303 → SP2) |
| RUMBLE, ATMOS PAD, FX/RISER | — | **SP2** |

La vue affiche donc **5 lanes** en SP1. Toolbar, règle, clips, playhead, région bouclée, en-têtes
de lane et barre d'état sont portés fidèlement ; les outils inactifs en SP1 (crayon/ciseaux) sont
présents mais désactivés (cohérence visuelle, activés en SP3).

## 1. Modèle de données (`src/shared/schema.ts`)

Unité de temps : **`STEPS_PER_BAR = 16`** (4/4, doubles-croches) — cohérent avec le séquenceur
actuel. Une mesure = 16 pas ; un clip de `lengthBars` mesures a `lengthBars * 16` pas.

### 1.1 Refacto additive : `DrumVoice`

Extraire le sound-design d'une piste drum, sans changer le type `Track` :

```ts
// sound-design d'une voix drum (sans contenu rythmique)
export const DrumVoiceSchema = z.object({
  role: z.enum(ROLES),
  voiceType: z.string().optional(),
  synthParams: z.record(z.string(), z.number().min(0).max(1)),
  level: z.number().min(0).max(1),
  muted: z.boolean().default(false),
  filter: z.object({ type: z.enum(['lp','hp','off']), cutoff: …, resonance: … }),
  sends: z.object({ reverb: …, delay: … }),
});
// Track = DrumVoice + contenu. superRefine (longueurs + voiceType + clés synthParams) conservé.
export const TrackSchema = DrumVoiceSchema.extend({
  steps: z.array(z.boolean()),
  velocities: z.array(z.number().min(0).max(1)),
}).superRefine(/* identique à l'actuel */);
```

`z.infer<typeof TrackSchema>` est **identique** au type actuel → aucun appelant existant à
modifier. Idem pour le lead : extraire `LeadVoiceSchema` (sound-design) ; `LeadTrackSchema =
LeadVoiceSchema + {notes, velocities}`.

### 1.2 Clips

```ts
export const ClipSchema = z.object({
  startBar: z.number().int().min(0),
  lengthBars: z.number().int().min(1),
  steps: z.array(z.boolean()),
  velocities: z.array(z.number().min(0).max(1)),
}).superRefine((c, ctx) => {
  // steps.length === velocities.length === lengthBars * STEPS_PER_BAR
});

export const LeadClipSchema = z.object({
  startBar, lengthBars,
  notes: z.array(z.array(z.string())),   // length = lengthBars*16 ; hauteurs validées (parsePitch)
  velocities: z.array(z.number().min(0).max(1)),
}).superRefine(/* longueurs + hauteurs */);
```

### 1.3 Lanes & Song

```ts
export const LaneSchema     = DrumVoiceSchema.extend({ clips: z.array(ClipSchema) });
export const LeadLaneSchema = LeadVoiceSchema.extend({
  key: z.object({ root: z.enum(ROOT_NAMES), scale: z.enum(SCALE_NAMES) }),
  clips: z.array(LeadClipSchema),
});

export const SongSchema = z.object({
  bpm, swing, subGenre,                         // mêmes contraintes que Pattern
  lengthBars: z.number().int().min(1).max(64).default(32),
  loop: z.object({ start: z.number().int().min(0), end: z.number().int().min(1) }).nullable().default(null),
  master: /* réutilise le master de Pattern */,
  lanes: z.tuple([LaneSchema, LaneSchema, LaneSchema, LaneSchema]), // ordre kick,clap,hat,bass
  lead: LeadLaneSchema.nullable().default(null),
}).superRefine(/* clips dans [0,lengthBars] ; loop.end>loop.start ; loop dans [0,lengthBars] */);
```

Helpers : `makeEmptySong(numBars=32, subGenre)` ; `clipFromPattern(pattern)` → ensemble de clips
(un par voix) issus du pattern courant.

## 2. Store arrangement (`src/renderer/arrangement/song-store.ts`)

Zustand, miroir structurel de `pattern-store`. État : `song`, `playheadBar`, `selectedClip:
{lane, index} | null`, `soloed:boolean[5]` (transient, hors persistance).

Actions SP1 :
- `loadSong(song)`, `reset()`
- `addClipsFromPattern(pattern, atBar)` — pose un clip par voix (longueur `numSteps/16`)
- `moveClip(laneOrLead, index, toBar)` — snap mesure, clamp dans `[0, lengthBars-len]`,
  empêche le chevauchement (sinon refus / décalage — voir §4)
- `deleteClip(...)`, `duplicateClip(...)` (copie posée juste après, ou au prochain trou)
- `selectClip(...)`, `setPlayheadBar(i)`
- `setLoop(start,end | null)`
- mixer : `toggleMute(lane)`, `toggleSolo(lane)`, `setLevel(lane, v)` (réutilise la sémantique
  mute/solo de l'engine)

## 3. Lecture audio (`src/renderer/audio/engine.ts` + `scheduling.ts`)

**Un seul moteur, graphe partagé, deux modes.** Le graphe (5 voix + filtres + bus reverb/delay +
duck sidechain + master) est mutualisé. On ajoute :

- `applySong(song)` — applique bpm/swing/master + le sound-design de chaque lane (même logique
  de hot-swap de voiceType que `applyPattern`), puis (re)construit la séquence song.
- `setMode('sandbox' | 'arrangement')` — choisit la séquence active. Le changement d'onglet
  appelle `setMode` ; sur Play, le moteur lance la séquence du mode courant.

Séquence song : `Tone.Sequence` sur `lengthBars*16` pas absolus. À chaque pas absolu `s` :
- mesure courante `bar = floor(s/16)`, pas local `local = s%16` ;
- pour chaque lane, `clipAt(lane, bar)` = clip tel que `startBar ≤ bar < startBar+lengthBars` ;
  s'il existe, index dans le clip = `(bar-startBar)*16 + local` → trigger si `steps[idx]` ;
- kick → `applyDuck` (sidechain) comme aujourd'hui ; lead idem via les clips lead ;
- `onStep` rapporte le pas absolu → le store met `playheadBar`.

Région bouclée : `transport.loopStart/loopEnd = loop.start/end` (en `'Nm'` ou secondes), sinon
boucle sur toute la longueur. Fonctions pures testables dans `scheduling.ts` :
`songStepEvents(song, absStep)` et `songLeadEventAt(song, absStep)` (analogues à `stepEvents` /
`leadEventsAt`, sans Tone).

`applyPattern` (mode sandbox) reste **inchangé**.

## 4. Règles de placement des clips

- **Snap** : à la mesure (1 bar) en SP1 (snap fin = SP3).
- **Pas de chevauchement** sur une même lane : un déplacement/duplication qui chevaucherait un
  clip existant est refusé (no-op) — règle simple et prévisible ; le re-découpage viendra en SP3.
- `duplicateClip` pose la copie à `startBar+lengthBars` si libre, sinon au prochain trou ≥ cette
  position ; refus si aucun trou avant `lengthBars`.

## 5. Coexistence & navigation (`App.tsx`, TopBar, `ui-store`)

- `src/renderer/store/ui-store.ts` : `view: 'sandbox' | 'arrangement'`, `setView`.
- TopBar : onglets **Sandbox / Arrangement / Mixage** (Mixage `disabled`). Le toggle de `view`
  appelle aussi `engine.setMode`.
- `App.tsx` : si `view==='sandbox'` → 3 colonnes actuelles ; si `'arrangement'` → `ArrangementView`
  pleine largeur (les panneaux presets/tuteur restent masquables, hors-scope d'intégration en SP1).
- Transport Play/Stop : inchangé côté UI ; route vers le mode actif via le moteur.

## 6. UI Arrangement (`src/renderer/arrangement/`)

Composants portés 1:1 de la maquette (constantes `BAR_W=76`, `ROW_H=66`, `RULER_H=38`,
`HEADER_W=232`) :
- `ArrangementView.tsx` — toolbar + zone scrollable (en-têtes collants + règle + lanes) + barre d'état.
- `ArrangeToolbar.tsx` — outils (sélection active ; crayon/ciseaux/main présents, désactivés SP1),
  magnétisme (figé 1/4 visuel → snap mesure réel), région bouclée, longueur projet, zoom (visuel SP1).
- `Ruler.tsx`, `Lane.tsx`, `Clip.tsx` + `ClipWave.tsx` (générateur de hauteurs déterministe porté
  de `timeline.jsx`, dérivé des `steps` réels du clip plutôt qu'aléatoire), `TrackHeader.tsx`
  (réutilise `VuMeter` de `primitives.tsx`), `StatusBar.tsx`, playhead.
- `theme.ts` : ajout de `AMBER = '#f4c542'` (déjà dans les couleurs Tailwind du projet).

Le zoom et le magnétisme « 1/4 » de la maquette sont **visuels** en SP1 (snap réel = mesure) ;
leur câblage complet est en SP3.

## 7. Persistance (`src/shared/project-schema.ts`, `useProjectPersistence`)

- `SessionSchema` et `ProjectSchema` gagnent `song: SongSchema.nullable().default(null)`
  (rétro-compatible : projets/sessions sans song se chargent avec `song=null`).
- `useProjectPersistence` : la subscription suit aussi `song` ; auto-save débouncé inchangé.
- `storage.ts` (main) : aucun changement de logique (sérialise l'objet validé) ; les tests Zod
  couvrent la rétro-compatibilité.

## 8. Tests

**Vitest :**
- `schema` : `Song/Lane/Clip` valides/invalides (longueurs, chevauchement de bornes, loop,
  hauteurs lead) ; `Track` toujours identique après refacto.
- `scheduling` : `songStepEvents` / `songLeadEventAt` — clip couvrant, frontières de mesure,
  trous (silence), région bouclée.
- `song-store` : `addClipsFromPattern`, `moveClip` (snap/clamp/anti-chevauchement),
  `duplicateClip`, mute/solo/level.
- `engine` (Tone mocké) : `applySong` + `setMode` (séquence active, longueur, hot-swap voiceType).
- `clipFromPattern` : un pattern 16/32 pas donne des clips de longueur correcte.

**Validation navigateur (chrome-devtools)** : `npm run dev`, onglet Arrangement → screenshot
(5 lanes, clips, règle, playhead, région bouclée), `list_console_messages`, assertions DOM
(largeurs de clip = `lengthBars*BAR_W`, position playhead), drag d'un clip + relecture de l'état.

## Invariants respectés

- Schéma unique partagé renderer+main ; Zod valide avant le store.
- AudioEngine sans UI ; UI Arrangement sans son.
- Persistance = JSON dans `userData/`, rétro-compatible, pas de DB.
- Un seul accent néon par zone ; thème sombre ; pas d'emoji ; primitives VST réutilisées.

## Risques / points d'attention

- **Mode audio partagé** : bien stopper/resynchroniser la séquence au switch d'onglet pour
  éviter deux séquences actives. Test dédié.
- **Refacto `DrumVoice`** : vérifier que `z.infer` reste identique (typecheck vert sur tout le
  renderer/main) avant d'aller plus loin.
- **Longueur de boucle DnB (32 pas)** : 32 pas = 2 mesures ; `clipFromPattern` produit donc des
  clips de 2 mesures pour la famille DnB — cohérent avec `STEPS_PER_BAR=16`.

## Limites connues de SP1 (livrées telles quelles)

État réel de l'implémentation livrée, pour éviter toute ambiguïté avec les sous-projets suivants :

- **Édition de placement** : créer (« Envoyer la boucle »), sélectionner (clic), déplacer (drag,
  snap mesure), **supprimer** (Suppr / Backspace) et **dupliquer** (Ctrl/Cmd + D) sont câblés à
  l'UI (clavier pour suppr/dup, hint dans la barre d'état). Dessin libre, ciseaux, resize, snap
  configurable et éditeur de pas par clip restent en **SP3**.
- **Création de région bouclée** : la région s'affiche (règle + chip) si `song.loop` est défini,
  et le moteur la respecte, mais **aucune UI ne permet encore d'en créer une** (drag sur la règle
  → **SP3**, avec les autres outils).
- **Solo en arrangement** : l'état solo (`song-store.soloed`) bascule visuellement mais n'est
  **pas appliqué au gating audio** en mode arrangement (le mute, lui, fonctionne). Le solo audio
  arrivera avec l'onglet **Mixage (SP4)**.
- **BPM** : le contrôle BPM de la TopBar agit sur `pattern.bpm` ; en mode arrangement le transport
  utilise `song.bpm` (égaux par défaut). Unifier la source BPM selon la vue → ultérieur.
- **Sauvegarde projet nommé** : `saveProject` ne persiste **pas** le song (seule la **session**
  de travail le fait, via `saveSession`). Câbler le song dans les projets nommés → ultérieur.
- **Zoom / magnétisme « 1/4 »** : visuels en SP1 (snap réel = mesure).
