# Piste lead polyphonique + éditeur Mélodie — Design

> Spec issue du brainstorming du 2026-06-07. S'inscrit dans la roadmap après M5.
> Source de vérité du scope global : `2026-06-05-techno-learning-app-design.md`.

## Contexte et objectif

Aujourd'hui la Sandbox est une boucle unique de 4 pistes **figées** — `kick · clap · hat · bass` —
où chaque pas est un simple on/off + vélocité : **aucune hauteur de note**. La bass joue un C2 fixe
(le pitch par pas a été explicitement reporté en M0-M2). On veut désormais **créer des mélodies**.

Décision de cadrage (brainstorming) : ajouter une **5ᵉ piste « lead » polyphonique** (accords/notes
multiples par pas, `PolySynth`), éditée dans une **vue « Mélodie »** dédiée (piano-roll) qui bascule
avec la vue « Beat ». C'est ce que le design d'origine prévoyait (catégorie « Lead » retirée
provisoirement en M3/M4).

La demande utilisateur a deux temps : **① mélodies maintenant** (cette spec) et **② plus tard,
des pistes pour assembler mélodie + beat** (arrangement — spec séparée, voir §10).

## Décisions prises (brainstorming)

| Question | Décision |
|---|---|
| Où vit la mélodie ? | Nouvelle **5ᵉ piste lead** dédiée (pas la bass). |
| Richesse | **Polyphonique** (accords), `PolySynth`. |
| Éditeur | **Vue « Mélodie »** dédiée à bascule avec « Beat », piano-roll plein. |
| Architecture schéma | **Approche 1** : champ `Pattern.lead` séparé (le tuple des 4 pistes drum reste intact). |
| Durée de note | **1 pas** en v1 (notes tenues sur plusieurs pas = phase ②). |
| Aide gamme | Surlignage des rangées **dans la gamme** choisie ; pose de note libre quand même. |
| Presets lead | **2 presets lead Tier-1** shippés dès la v1. |

## Périmètre

**Dans la v1**
- 5ᵉ piste « lead » polyphonique (`PolySynth`), routée dans le sidechain comme les autres pistes non-kick.
- Vue « Mélodie » (piano-roll) à bascule avec « Beat ».
- Surlignage de gamme (root + scale), sélecteurs tonalité/gamme.
- Intégration mixer (5ᵉ canal level/mute/solo), FX (filtre + sends reverb/delay).
- Intégration tuteur : snapshot du lead + `load_pattern` qui porte la mélodie + system prompt.
- Catégorie de presets « lead » + **2 presets lead** Tier-1.

**Hors v1 (reporté phase ② / ultérieur)**
- Arrangement multi-blocs (chaîner mélodie + beat sur une timeline).
- Notes tenues sur plusieurs pas (durée variable).
- Tool tuteur dédié `set_melody` (en v1, `load_pattern` suffit).
- Generation/assistance d'accords avancée par le tuteur.
- Plus de 2 presets lead.

## 1. Schéma partagé (`src/shared/schema.ts`)

Ajouts :

```ts
export const LEAD_PARAM_KEYS = ['cutoff', 'reso', 'detune', 'release'] as const;
// cutoff/reso = filtre LP ; detune = épaisseur supersaw (spread des oscillateurs) ; release = queue d'enveloppe.

// Tonalité + gamme pour le surlignage pédagogique.
export const SCALE_NAMES = ['minor', 'major', 'dorian', 'phrygian', 'harmonicMinor'] as const;
export const ROOT_NAMES = ['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'] as const;
```

`LeadTrackSchema` (réutilise les champs communs pour la parité mixer/FX) :

```
LeadTrack = {
  notes:       string[][]   // longueur = numSteps ; notes[i] = hauteurs actives au pas i (ex. ['C4','D#4','G4'])
  velocities:  number[]     // longueur = numSteps ; une vélocité (0..1) par pas, partagée par l'accord
  key:         { root: RootName, scale: ScaleName }
  synthParams: Record<string, number>   // clés = exactement LEAD_PARAM_KEYS, valeurs 0..1
  level:  number (0..1)
  muted:  boolean (défaut false)
  filter: { type: 'lp'|'hp'|'off', cutoff: 20..20000, resonance: 0..1 }
  sends:  { reverb: 0..1, delay: 0..1 }
}
```

- `Pattern.lead: LeadTrackSchema.nullable()` — **optionnel/nullable** → tous les patterns et presets
  existants restent valides avec `lead: null` (rétro-compatibilité totale).
- `superRefine` du LeadTrack : `notes.length === velocities.length` ; chaque hauteur de `notes`
  parse en note valide (regex `^[A-G]#?-?\d$` + validation Tone) ; `synthParams` contient
  **exactement** les clés `LEAD_PARAM_KEYS` (mêmes invariants que `TrackSchema`).
- `refine` au niveau `Pattern` : si `lead !== null`, `lead.notes.length === numSteps`.
- `makeEmptyLead(numSteps)` : `notes` = tableau de `[]`, `velocities` = 0.8, `key = { root:'C', scale:'minor' }`,
  `synthParams` = chaque clé à 0.5, `filter` off, sends 0, level 0.8, muted false.

Helpers gamme (nouveau module `src/shared/scales.ts`, importable renderer + main) :

```ts
SCALES: Record<ScaleName, number[]>   // ex. minor: [0,2,3,5,7,8,10] (classes de hauteur)
isInScale(pitch: string, key: {root,scale}): boolean   // pour le surlignage piano-roll
```

## 2. Presets (`src/shared/preset-schema.ts`)

Nouvelle voix lead + nouvelle variante de la discriminated union :

```
LeadVoiceSoundSchema = {           // miroir de VoiceSoundSchema, params lead
  synthParams: Record<string, number>   // clés = LEAD_PARAM_KEYS
  level, filter, sends                   // identiques à VoiceSoundSchema
}
// 4ᵉ variante :
{ ...meta, category: z.literal('lead'), voice: LeadVoiceSoundSchema }
```

- `superRefine` global : pour `category === 'lead'`, valide les clés `synthParams` contre `LEAD_PARAM_KEYS`.
- `applyPreset` (`src/renderer/presets/apply.ts`) : un preset `lead` applique `synthParams`/`filter`/`sends`/`level`
  sur `Pattern.lead` **en préservant `notes`/`velocities`/`key`** (sound-design seulement, comme bass).
  Si `Pattern.lead === null` au moment du chargement, on l'initialise via `makeEmptyLead` puis on applique le son.
- **Contenu** : 2 fichiers `resources/presets/<sous-genre>/lead.json`, Tier-1 :
  - `trance/lead.json` — supersaw brillant (cutoff haut, detune via params, sends reverb).
  - `forest/lead.json` — lead psy plus sombre/résonant.
  - (Les valeurs précises se calent à l'oreille en test manuel, comme `voices.ts`.)

## 3. Audio (`src/renderer/audio/`)

- `voices.ts` : `createLeadVoice()` → `Tone.PolySynth` de `Tone.Synth` (oscillateur `fatsawtooth`,
  filtre LP, enveloppe ampli). `setParam` mappe les 4 knobs : `cutoff`/`reso` → filtre,
  `detune` → `oscillator.spread` (épaisseur supersaw), `release` → enveloppe.
  (Mappings exacts = points de départ, calés à l'oreille.)
- `engine.ts` : un nœud lead `voice → Tone.Filter → Tone.Gain → duck` (sidechain, comme clap/hat/bass),
  + sends parallèles vers les bus reverb/delay. `lead === null` → gain à 0, pas de trigger.
  La 5ᵉ piste entre dans la logique transient **mute/solo** existante (`soloed` passe à 5 entrées, `applyTrackGains`).
- `scheduling.ts` : `leadEventsAt(pattern, step)` → si `lead.notes[step]` non vide, renvoie
  `{ notes: string[], velocity }`. Le callback de la `Sequence` déclenche
  `polySynth.triggerAttackRelease(notes, '16n', time, velocity)`.
- `applyPattern` : applique `lead.synthParams`, filtre, sends, gain ; resync inchangé.

## 4. UI — vue « Mélodie » (`src/renderer/components/sandbox/`)

- Bascule **[ Beat ] [ Mélodie ]** dans la `SandboxBar`. État de vue local à la Sandbox (non persisté en v1).
- **Beat** = grille 4 pistes actuelle, inchangée.
- **Mélodie** = piano-roll :
  - Clavier vertical à gauche (noms de notes), colonnes = pas, séparateurs tous les 4 pas (cohérent grille).
  - Plage **C3 → C5** visible (2 octaves), scrollable **C2 → C6**.
  - Rangées **dans la gamme surlignées** (accent néon) ; hors-gamme en sourdine mais cliquables.
  - Clic cellule = pose/retire une note (polyphonie : plusieurs notes par colonne). Audition au clic.
  - Playhead partagé avec la grille (même `onStep`).
  - Sélecteurs **tonalité (root)** + **gamme (scale)** en tête de la vue.
  - Panneau synthé lead : 4 knobs (`Knob` existant) liés à `lead.synthParams`.
- Nouvelles primitives minimales si besoin (`PianoRoll`, `KeyLane`) dans `primitives.tsx` ou un sous-dossier.

## 5. Mixer

5ᵉ canal « lead » : fader `level`, bouton mute, bouton solo — branchés sur la logique transient
mute/solo de l'`AudioEngine` (le tableau `soloed` et `applyTrackGains` gèrent désormais 5 pistes).

## 6. Store (`src/renderer/store/pattern-store.ts`)

- Actions lead : `setLeadNote(step, pitch, on)`, `setLeadVelocity(step, v)`, `setLeadKey(root, scale)`,
  `setLeadParam(key, v)`, `setLeadLevel`/`toggleLeadMute`/`setLeadFilter`/`setLeadSend`.
- `loadPattern` accepte un `lead` (null ou LeadTrack). `applyVoiceSound`-équivalent pour le lead (preset).
- Initialisation paresseuse : `lead` reste `null` tant que l'utilisateur n'ouvre pas la vue Mélodie
  ou ne charge pas un preset/pattern lead ; la première édition appelle `makeEmptyLead`.

## 7. Tuteur IA (`src/main/llm/`, `src/renderer/tutor/`)

- **Snapshot** (`tutor/snapshot.ts`) : ajoute un résumé du lead — tonalité/gamme, liste des pas avec
  leurs notes, `synthParams` — pour que le tuteur « voie » la mélodie en cours.
- **`load_pattern`** (`llm/tools.ts`) : le schéma du pattern accepte un `lead` optionnel
  (notes/velocities/key/synthParams/level/filter/sends). Validé par Zod → échec = `tool_result`
  d'erreur (autocorrection, invariant existant).
- **system-prompt** (`llm/system-prompt.ts`) : remplacer « 4 pistes fixes : kick, clap, hat, bass.
  Pas de piste lead. » par la description de la piste lead polyphonique + gammes disponibles, et des
  conseils mélodiques par famille (supersaw/gate trance, galops psy/forest, stabs hardcore…).
- Pas de nouveau tool en v1 : `load_pattern` porte la mélodie complète.

## 8. Gestion d'erreurs

- Zod valide le `lead` avant le store (protège des hallucinations LLM ; échec → `tool_result` d'erreur).
- Note hors-gamme posée à la main = autorisée (pas une erreur) : le surlignage est une aide, pas une contrainte.
- `lead === null` est un état valide partout (rétro-compat).

## 9. Tests (Vitest)

- **Schéma** : `LeadTrack` valide/invalide (longueurs `notes`/`velocities`/`numSteps`, parsing notes,
  clés `synthParams`) ; `Pattern` avec `lead: null` (rétro-compat) et avec lead complet.
- **scales** : `SCALES` + `isInScale` (cas dans/hors gamme, plusieurs roots).
- **scheduling** : `leadEventsAt` (pas vide → rien ; accord → notes multiples ; vélocité).
- **engine** (Tone mocké) : voix lead créée, routée dans `duck`, `PolySynth.triggerAttackRelease`
  appelé avec les bonnes notes ; mute/solo sur 5 pistes.
- **presets** : variante `lead` valide/invalide ; `applyPreset` lead préserve `notes`/`velocities`/`key`.
- **snapshot** : inclut le résumé du lead (gamme + pas + params).
- **store** : actions lead (pose/retrait de note polyphonique, key, params).
- **UI** : composant piano-roll (toggle note, surlignage gamme, polyphonie par colonne).

## 10. Compatibilité phase ② (arrangement — hors v1)

Le lead modélisé en **champ séparé** + **notes par pas** se transpose directement en « blocs »
plus tard : un arrangement = une liste de patterns (beat) et de mélodies enchaînés sur une timeline.
Aucune décision de cette v1 ne bloque cette évolution ; au contraire, la séparation beat/mélodie
de la vue « Mélodie » la prépare.

## Invariants respectés

- Schéma Pattern/Preset (Zod) défini une seule fois dans `src/shared/`, partagé renderer + main.
- AudioEngine sans UI, Sandbox UI sans son.
- `tool_use` appliqués dans le renderer (TutorClient) ; le main ne touche pas au store.
- Persistance = fichiers JSON dans `userData/` (le `lead` nullable est sérialisé comme le reste).
- Thème sombre, un seul accent néon, pas d'emoji décoratif.
