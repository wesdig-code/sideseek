# SP2 — Instruments rumble/pad/FX + acid 303 → 8 lanes (Timeline)

## Résumé

- **Impact** — La vue **Arrangement** passe de 5 à **8 lanes** comme la maquette : ajout des instruments **RUMBLE**, **ATMOS PAD**, **FX/RISER** (synthétisés) et du timbre **acid 303** pour le lead ; chaque lane produit du son en lecture séquencée, clips posables au double-clic.
- **Modèle de données** — Ajout **additif** à `SongSchema` d'un champ `aux: AuxLane[]` (défaut `[]`), union discriminée par `kind` (`rumble`/`pad`/`fx`) avec un type de clip par kind ; ajout de `'acid303'` à `LEAD_VOICE_TYPES` + `LEAD_PARAM_KEYS`. Le tuple 4-drums + `lead` reste inchangé.
- **Scripts** — `Aucun` (cycles habituels : `npm run typecheck` · `test` · `dev`).
- **⚠ Sécurité** — `Aucun` (pas de secret ni d'appel réseau ; persistance JSON `userData/` déjà existante, restauration rétro-compatible des songs sans `aux`).
- **Librairies** — `Aucun` (Tone.js, Zustand, Zod déjà présents).
- **Changements majeurs** — `Aucun` breaking : ajout `aux` rétro-compatible (`z.infer` du Song élargi mais songs SP1 valides) ; nouveau timbre lead partagé Sandbox+Arrangement ; nouveaux nœuds audio dans l'engine.

> Issue GitHub #14 — « Arrangement/Timeline SP2 — instruments rumble/pad/FX + acid 303 → 8 lanes ».
> Suite de #4. SP1 mergé dans `main`. Maquette : bundle `perso-music-design`,
> `Écran 7 - Timeline.html` + `timeline.jsx`. Spec SP1 : `2026-06-11-arrangement-timeline-sp1-design.md`.

## Contexte et intention

SP1 a livré le modèle `Song/Lane/Clip` et une vue Arrangement **5 lanes** (kick, clap, hat,
bass, lead) jouable. La maquette vise **8 lanes**. SP2 ajoute les 3 instruments manquants et le
timbre acid 303, en **généralisant le modèle aux nouvelles lanes** sans toucher au couplage
Sandbox↔Song existant.

Décisions de brainstorming (validées) :

1. **Création de clips des nouvelles lanes** — les instruments rumble/pad/fx ne sont pas dans la
   Sandbox (qui reste à 4 drums + lead) et l'outil crayon complet est SP3. En SP2, un
   **double-clic sur une lane vide pose un clip « par défaut »** (contenu pré-rempli propre à
   l'instrument) — suffisant pour prouver que chaque lane sonne et rendre l'arrangement
   manipulable, sans l'outillage fin de SP3.
2. **Modèle** — **lanes aux typées en union discriminée**, additives : on garde le tuple
   4-drums + lead intact (`Pattern↔Song` et « Envoyer la boucle » inchangés) et on ajoute
   `aux: AuxLane[]`.
3. **Acid 303** — nouveau **timbre lead** (au même rang que supersaw/fmPiano/soft), donc partagé
   Sandbox + Arrangement.

## Cartographie maquette → app (cible SP2)

| # | Lane maquette | Couleur | Source modèle | État |
|---|---|---|---|---|
| 1 | KICK (909 distordu) | MAGENTA | `lanes[0]` (kick) | SP1 |
| 2 | SUB BASS (sub 150) | ACID | `lanes[3]` (bass, voiceType `sub`) | SP1 |
| 3 | RUMBLE (kick tail) | ACID | `aux` kind `rumble` | **SP2** |
| 4 | CLAP (analog) | ACID | `lanes[1]` (clap) | SP1 |
| 5 | HATS (closed 16e) | ACID | `lanes[2]` (hat) | SP1 |
| 6 | ACID LEAD (TB-303) | MAGENTA | `lead` (voiceType `acid303`) | SP1 lane / **SP2 timbre** |
| 7 | ATMOS PAD (reverb pad) | **AMBER** | `aux` kind `pad` | **SP2** |
| 8 | FX / RISER (uplifters) | **AMBER** | `aux` kind `fx` | **SP2** |

L'ordre d'affichage interleave drums/lead/aux ; le descripteur `lanes.ts` porte cet ordre et le
mapping ligne → source. Le modèle, lui, range `lanes` (tuple), `lead`, puis `aux[]`.

## 1. Modèle de données (`src/shared/song-schema.ts`)

Unité de temps inchangée : `STEPS_PER_BAR = 16`. Un clip de `lengthBars` mesures = `lengthBars*16` pas.

### 1.1 Clips aux (un type par kind)

```ts
// rumble : grille de pas (identique à ClipSchema des drums)
export const RumbleClipSchema = ClipSchema; // { startBar, lengthBars, steps[], velocities[] }

// pad : un accord tenu sur toute la longueur du clip
export const PadClipSchema = z.object({
  startBar: z.number().int().min(0),
  lengthBars: z.number().int().min(1),
  chord: z.array(z.string()),            // hauteurs validées via parsePitch
}).superRefine((c, ctx) => {
  for (const p of c.chord)
    if (!parsePitch(p)) ctx.addIssue({ code: z.ZodIssueCode.custom, message: `hauteur invalide : "${p}"` });
});

// fx : one-shot déclenché au début du clip
export const FX_KINDS = ['riser', 'impact', 'downlifter'] as const;
export const FxClipSchema = z.object({
  startBar: z.number().int().min(0),
  lengthBars: z.number().int().min(1),
  fxKind: z.enum(FX_KINDS),
});
```

### 1.2 Lanes aux (union discriminée par `kind`)

Chaque aux lane porte le même sound-design de base que les autres lanes (`synthParams`, `level`,
`muted`, `filter`, `sends`) plus son `kind` et ses `clips` typés. Clés de `synthParams` validées
**exactement** par kind (réutilise `validateSynthParamKeys`).

```ts
export const AUX_PARAM_KEYS = {
  rumble: ['tune', 'decay', 'drive', 'tone'],
  pad:    ['cutoff', 'attack', 'release', 'shimmer'],
  fx:     ['sweep', 'tone', 'decay', 'drive'],
} as const;

const auxBase = {
  synthParams: z.record(z.string(), z.number().min(0).max(1)),
  level: z.number().min(0).max(1),
  muted: z.boolean().default(false),
  filter: z.object({ type: z.enum(['lp','hp','off']), cutoff: z.number().min(20).max(20000), resonance: z.number().min(0).max(1) }),
  sends: z.object({ reverb: z.number().min(0).max(1), delay: z.number().min(0).max(1) }),
};

export const AuxLaneSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('rumble'), ...auxBase, clips: z.array(RumbleClipSchema) }),
  z.object({ kind: z.literal('pad'),    ...auxBase, clips: z.array(PadClipSchema) }),
  z.object({ kind: z.literal('fx'),     ...auxBase, clips: z.array(FxClipSchema) }),
]).superRefine((l, ctx) =>
  validateSynthParamKeys(ctx, l.synthParams, AUX_PARAM_KEYS[l.kind], l.kind));
```

### 1.3 Insertion dans `SongSchema`

```ts
// dans SongSchema.object({...}) :
aux: z.array(AuxLaneSchema).default([]),
```

Le `superRefine` du Song vérifie aussi les bornes des clips aux (`startBar + lengthBars <= lengthBars`
du song), comme pour les lanes/lead.

`makeEmptySong` initialise `aux` avec **3 lanes vides** (rumble, pad, fx) — sound-design par défaut
(`synthParams` à 0.5, `clips: []`), pour que les 8 lanes s'affichent d'emblée. Sends par défaut :
pad/fx avec un `reverb` non nul (cohérent « reverb pad / uplifters »).

### 1.4 Rétro-compat persistance

`aux` a un `.default([])` → un `Song` SP1 (sans `aux`) reste valide et se restaure avec `aux: []`.
Le `clipFromPattern` (Sandbox → clips) est **inchangé** : la Sandbox ne produit pas d'aux.

## 2. Timbre acid 303 (`src/shared/schema.ts` + `voices.ts`)

```ts
export const LEAD_VOICE_TYPES = ['supersaw', 'fmPiano', 'soft', 'acid303'] as const;
export const LEAD_PARAM_KEYS = {
  /* … existants … */
  acid303: ['cutoff', 'reso', 'env', 'decay'],
} as const;
```

`createAcid303()` dans `voices.ts` (renvoie un `LeadVoice`) : `Tone.MonoSynth` sawtooth, filtre
lowpass très résonant, enveloppe de filtre percussive (le « miaulement » 303). `triggerChord`
joue la **note la plus grave** de l'accord (mono, monophonique 303). Mapping :

- `cutoff` → `filterEnvelope.baseFrequency` (≈ 80→2000 Hz)
- `reso` → `filter.Q` (≈ 1→18, résonance marquée)
- `env` → `filterEnvelope.octaves` (profondeur du balayage, ≈ 0→5)
- `decay` → `filterEnvelope.decay` + `envelope.decay` (longueur du miaulement)

Étant un timbre lead, il est sélectionnable dans la **Sandbox** (panneau lead) et dans
l'Arrangement (lane ACID LEAD). `voiceOptions.ts` l'expose si nécessaire.

## 3. Voix audio des nouveaux instruments (`voices.ts`)

Trois factories renvoyant un `Voice` (out / trigger / setParam / dispose). `trigger` adapté au
type d'instrument :

### 3.1 `createRumble()` — sub/kick-tail distordu
Sinus sub + légère distorsion, **longue chute** pour rouler entre les kicks. `trigger(time, vel)`
joue une note grave (≈ C1) de durée liée à `decay`. Params :
`tune` (hauteur sub) · `decay` (longueur du roulement) · `drive` (distorsion/grain) · `tone` (lowpass).
Routé dans le **duck** (sidechain kick) → il « pompe » sous le kick.

### 3.2 `createPad()` — nappe poly tenue
`Tone.PolySynth` (saws/triangle doux) + lowpass, attaque/relâche longs ; gros **send reverb**.
Comme c'est une nappe tenue, il expose un `triggerChord(notes, time, vel, duration)` interne ;
côté engine on déclenche l'accord du clip avec `duration = longueur du clip`. Params :
`cutoff` · `attack` · `release` · `shimmer` (détune/épaisseur ou dosage reverb). **Non ducké**
(la nappe doit rester continue) — ou duck très léger ; décision : non ducké en SP2.

### 3.3 `createFx()` — riser / impact / downlifter
Source bruit + oscillateur, filtre balayé. Un seul `Voice` paramétré par le `fxKind` du clip au
déclenchement :
- `riser` : filtre/pitch **montent** sur la durée du clip (uplifter).
- `downlifter` : **descendent** sur la durée.
- `impact` : court boom + reverse-ish, indépendant de la longueur.

`trigger(time, vel, fxKind, durationSec)` (signature étendue, voir engine). Params :
`sweep` (amplitude du balayage) · `tone` (couleur du filtre) · `decay` (longueur) · `drive`.
Send reverb par défaut non nul. Non ducké.

> Note d'interface : `createFx` a une signature de trigger différente (a besoin de `fxKind` et de
> la durée). On garde l'interface `Voice` commune pour rumble (drum-like) ; pour pad et fx,
> l'engine appelle des méthodes dédiées (`triggerChord` pour pad, `triggerFx` pour fx) plutôt que
> le `trigger` générique. Les factories pad/fx renvoient donc un type étendu documenté.

## 4. Engine (`src/renderer/audio/engine.ts`)

- **Voix aux** : tableau `auxVoices: AuxVoiceSlot[]` aligné sur `song.aux`, créé/hot-swappé dans
  `applySong` (même logique que les drums : recréer la voix si le `kind` change, sinon réappliquer
  `synthParams`/filtre/sends/level/mute). Chaque slot : voix → filtre de lane → gain de lane →
  (duck pour rumble | master direct pour pad/fx) → master, + sends reverb/delay.
- **Scheduling** (`scheduleSong`/boucle de pas) : pour chaque aux lane, repérer le clip actif à la
  mesure courante :
  - `rumble` : step-based — déclenche sur les pas actifs du clip (comme un drum), avec l'offset
    de pas dans le clip.
  - `pad` : au **premier pas du clip** (mesure de début), déclenche l'accord avec
    `duration = lengthBars` mesures ; ne re-déclenche pas tant qu'on est dans le clip.
  - `fx` : au **premier pas du clip**, `triggerFx(fxKind, durationSec)` une seule fois.
- Le solo n'est **pas** câblé en SP2 (reste SP4) ; seul `muted` force le gain à 0, comme les
  lanes existantes.

## 5. UI Arrangement (`src/renderer/arrangement/`)

### 5.1 Descripteur 8 lanes (`lanes.ts`)
`LANES` passe à 8 `LaneMeta` dans l'ordre maquette. `LaneRef` s'étend pour pointer une aux lane :

```ts
export type LaneRef = number | 'lead' | { aux: number }; // index dans song.aux
```

`LANES` (ordre maquette) : kick(0), bass(3) « SUB BASS », {aux:0} rumble, clap(1), hat(2),
'lead' « ACID LEAD », {aux:1} pad, {aux:2} fx. Couleur **AMBER** ajoutée pour pad/fx.

### 5.2 Couleur AMBER (`theme.ts`)
Ajout d'une constante `AMBER` (orange/ambre néon, cohérent thème sombre) à côté de `ACID`/`MAGENTA`,
avec ses dérivés (glow/box-shadow) comme les autres accents. Reste **un seul accent décoratif
dominant** (acid) ; amber/magenta servent à différencier les familles de lanes, comme déjà fait
pour magenta.

### 5.3 Double-clic → clip par défaut
Sur une lane (drum/lead/aux), double-clic sur une zone vide de la timeline pose un clip d'1 mesure
(rumble/pad/fx ; pour drums/lead, hors scope — déjà créables via « Envoyer la boucle ») à la mesure
snappée, avec contenu par défaut selon le kind :
- `rumble` : steps sur chaque temps (roll), velocities 0.8.
- `pad` : accord = triade mineure sur la racine de la clé du lead (défaut C → `['C3','Eb3','G3']`).
- `fx` : `fxKind: 'riser'`, longueur 2 mesures.

Action store dédiée `addDefaultClip(ref, atBar)` (validée Zod, anti-chevauchement comme `moveClip`).

### 5.4 Rendu clips
Réutilise `clip-wave` (variants `bass`/`pad`/`riser`/`impact`) pour la figure d'onde des clips aux.

## 6. Snapshot tuteur (`src/renderer/tutor/snapshot.ts`)

Hors scope tuteur↔song (SP4). Le snapshot **Pattern** existant n'est pas modifié. (Le timbre
acid303 apparaîtra naturellement dans le snapshot Pattern via `lead.voiceType`.)

## 7. Tests

**Vitest :**
- `song-schema.test.ts` : `AuxLaneSchema` valide par kind (clés synthParams exactes, clips du bon
  type), rejet d'un mauvais `fxKind`/hauteur pad, **rétro-compat** (Song sans `aux` → `aux: []`),
  bornes de clips aux.
- `voices.test.ts` : `createRumble/createPad/createFx/createAcid303` acceptent leurs clés de params,
  ignorent les clés inconnues, se disposent proprement (Tone mocké).
- `schema.test.ts` : `acid303` dans `LEAD_VOICE_TYPES`, clés `LEAD_PARAM_KEYS.acid303`.
- `engine.test.ts` : `applySong` crée/hot-swap les voix aux selon `song.aux` ; mute force le gain 0.
- `song-store.test.ts` : `addDefaultClip` pose un clip valide par kind, refuse le chevauchement.

**Validation navigateur (chrome-devtools)** : les 8 lanes s'affichent dans l'ordre maquette,
double-clic pose un clip, pas d'erreur console (hors bridges attendus).

**Manuel (Electron Windows, à l'oreille)** : rumble roule et pompe sous le kick ; pad tient une
nappe avec reverb ; riser monte puis impact ; acid303 « miaule » façon 303.

## 8. Hors scope SP2 (→ SP3/SP4)

Outil crayon/ciseaux complet, resize, snap configurable, éditeur de pas par clip, région loop par
drag (SP3) ; onglet Mixage, solo audible, intégration tuteur sur le song, BPM unifié, sauvegarde
projet nommé du song (SP4). Édition du contenu des clips aux au-delà du défaut (SP3).

## 9. Découpage d'implémentation (pour la phase plan)

1. Schéma : `acid303` (schema.ts) + clips/lanes aux + `aux` dans Song (song-schema.ts) + tests.
2. Voix : `createAcid303` + `createRumble/Pad/Fx` (voices.ts) + tests.
3. Engine : `auxVoices`, hot-swap dans `applySong`, scheduling rumble/pad/fx + tests.
4. UI : `AMBER` (theme.ts), `LANES` 8 + `LaneRef` (lanes.ts), rendu lanes aux.
5. Édition : `addDefaultClip` (song-store) + double-clic (ArrangementView) + tests.
6. Validation navigateur + à l'oreille.
