# Design — Timbres du lead (sélecteur de voix)

> Date : 2026-06-08 · Statut : validé (design), en attente de plan d'implémentation

## Problème

Le lead sonne strident. Cause racine (investigation systématique) : la voix lead est câblée
en dur sur un **supersaw** (`PolySynth(Tone.Synth, fatsawtooth ×3)` dans `createLeadVoice()`),
oscillateur le plus riche en harmoniques, avec deux filtres lowpass résonants empilés dans la
bande 4–6 kHz (la zone où l'oreille perçoit la dureté). Dans les octaves hautes du piano-roll
(C2–C6), c'est perçant.

Ce n'est **pas** une limite de Tone.js : c'est un patch par défaut non dégrossi + l'absence de
tout autre timbre. Un piano acoustique réaliste reste hors de portée (territoire samples, hors
scope MVP), mais un piano électrique FM (Rhodes/DX7) et un timbre doux sont parfaitement
synthétisables.

## Objectif

Donner au lead un **type de voix (timbre)** choisissable, là où il n'y avait qu'un supersaw figé.
Le timbre devient une propriété de premier ordre du lead, avec ses propres réglages.

### Set de timbres v1

| `voiceType` | Moteur Tone.js | Knobs (4) |
|---|---|---|
| `supersaw` (actuel) | `PolySynth(Tone.Synth, { oscillator: fatsawtooth ×3 })` | Cutoff · Reso · Detune · Release |
| `fmPiano` (Rhodes/EP) | `PolySynth(Tone.FMSynth)` | Cutoff · Brillance · Cloche · Release |
| `soft` (nappe/keys) | `PolySynth(Tone.Synth, { oscillator: triangle })` | Cutoff · Reso · Attaque · Release |

## Décisions actées

- **Plusieurs timbres**, pas seulement un piano FM : architecture extensible.
- **Knobs adaptés au timbre** : chaque `voiceType` expose ses propres clés de params (calque le
  pattern drum `SYNTH_PARAM_KEYS[role]`), plutôt que 4 knobs génériques réinterprétés.
- **Sélecteur de voix dédié** dans le panneau lead, distinct de la dropdown de presets. Choisir
  une voix charge le timbre + ses réglages par défaut ; les presets restent des variations
  nommées par-dessus (et portent leur propre `voiceType`).
- **Approche schéma A** (champ `voiceType` + table de params par timbre), retenue contre l'union
  discriminée (B) : mêmes mécanismes que les pistes drum, perturbation minimale, helper de
  validation déjà présent.

## Architecture

### 1. Modèle de données — `src/shared/schema.ts`

- `export const LEAD_VOICE_TYPES = ['supersaw', 'fmPiano', 'soft'] as const` + `type LeadVoiceType`.
- `LEAD_PARAM_KEYS` passe d'un tuple plat à
  `Record<LeadVoiceType, readonly string[]>` :
  - `supersaw`: `['cutoff', 'reso', 'detune', 'release']`
  - `fmPiano`: `['cutoff', 'brightness', 'bell', 'release']`
  - `soft`: `['cutoff', 'reso', 'attack', 'release']`
- `LeadTrackSchema` gagne `voiceType: z.enum(LEAD_VOICE_TYPES).default('supersaw')`.
- Dans le `superRefine` du lead :
  `validateSynthParamKeys(ctx, l.synthParams, LEAD_PARAM_KEYS[l.voiceType], 'lead')`.
- `makeEmptyLead(numSteps)` : `voiceType: 'supersaw'`, `synthParams` dérivés de
  `LEAD_PARAM_KEYS['supersaw']` (0.5 chacun).

**Impact appelants** : tout code lisant `LEAD_PARAM_KEYS` comme un tuple (notamment
`MelodyEditor`) doit passer à `LEAD_PARAM_KEYS[voiceType]`.

### 2. Preset lead — `src/shared/preset-schema.ts`

- `LeadVoiceSoundSchema` gagne le même `voiceType: z.enum(LEAD_VOICE_TYPES).default('supersaw')`.
- Son `superRefine` valide via `LEAD_PARAM_KEYS[v.voiceType]`.

### 3. Moteurs de synthèse — `src/renderer/audio/voices.ts`

- `createLeadVoice(voiceType: LeadVoiceType): LeadVoice`. L'interface `LeadVoice`
  (`out` / `triggerChord` / `setParam` / `dispose`) est inchangée ; seul le moteur interne et le
  mapping `setParam` dépendent du type.
- Structure conservée pour les trois : `synth → filtre interne (lowpass) → out`. Le knob `cutoff`
  pilote le filtre interne ; le `leadFilter` de piste (dans l'engine) reste piloté séparément par
  le bloc `filter` du lead.
- Mapping des knobs (valeurs 0–1 → params Tone), par timbre :
  - **supersaw** : comme aujourd'hui (`cutoff`→fréq filtre interne, `reso`→Q, `detune`→spread
    oscillateurs, `release`→envelope.release). Defaults adoucis : cutoff/reso plus bas et Q max
    réduit, dans l'esprit du travail déjà fait sur la basse (commit `4e58773`).
  - **fmPiano** : `Tone.FMSynth`. `brightness`→`modulationIndex` (ex. lerp ~1→15), `bell`→
    `harmonicity` (ex. lerp ~0.5→4), `cutoff`→filtre interne, `release`→release. Enveloppe
    percussive (attaque courte, sustain bas) pour le caractère Rhodes/EP.
  - **soft** : `Tone.Synth` onde `triangle`. `attack`→`envelope.attack` (lerp court→long),
    `reso`→Q filtre interne, `cutoff`→fréq, `release`→release.
- Valeurs numériques exactes (plages de lerp) à fixer à l'oreille pendant l'implémentation ;
  le design fige les *mappings*, pas les constantes.

### 4. Bascule de timbre à chaud — store + engine

- **Store (`pattern-store.ts`)** :
  - Nouvelle action `setLeadVoiceType(type: LeadVoiceType)` : pose `lead.voiceType` ET
    réinitialise `lead.synthParams` aux defaults du nouveau timbre (les clés changent → on ne peut
    pas conserver l'ancien record). 
  - `applyLeadSound(voice, id)` apprend à poser `voiceType` depuis le preset (en plus de
    synthParams/filter/sends/level).
- **Engine (`engine.ts`)** :
  - Champ `private leadVoiceType?: LeadVoiceType`.
  - Dans `applyState` : si `pattern.lead.voiceType !== this.leadVoiceType` → `this.leadVoice.dispose()`,
    `this.leadVoice = createLeadVoice(nouveau)`, `this.leadVoice.out.connect(this.leadFilter)`,
    mise à jour de `this.leadVoiceType`. Puis application des `synthParams` comme aujourd'hui.
  - `build()` instancie la voix initiale avec le `voiceType` courant (défaut `supersaw`).

### 5. UI — `src/renderer/components/MelodyEditor.tsx`

- Nouveau sélecteur **« Voix »** dans la barre du lead : 3 boutons segmentés
  (Supersaw / Piano FM / Doux), accent `ACID`, style cohérent avec les contrôles existants.
  `onClick` → `setLeadVoiceType(type)`.
- La grille de knobs itère sur `LEAD_PARAM_KEYS[lead.voiceType]` (au lieu du tuple fixe).
- `LEAD_LABELS` / `LEAD_HINTS` étendus pour couvrir toutes les clés de tous les timbres :
  `cutoff`, `reso`, `detune`, `release`, `brightness` (« Brillance — richesse FM »),
  `bell` (« Cloche — caractère métallique »), `attack` (« Attaque — montée de la note »).

### 6. Tuteur — `src/renderer/tutor/snapshot.ts`

- Le snapshot du lead inclut `voiceType`, pour que le tuteur « voie » l'instrument courant.
- Pas de nouveau tool : les presets portant déjà leur `voiceType`, `load_preset` suffit pour que
  le tuteur change de timbre. (Une éventuelle mention des timbres dans le system prompt est
  optionnelle et hors périmètre de ce design.)

## Flux de données

```
Sélecteur « Voix » (MelodyEditor)
  → setLeadVoiceType(type)               [store]
  → pattern.lead.voiceType + synthParams réinit
  → applyState(pattern)                  [engine]
  → si type changé : dispose + createLeadVoice(type) + reconnect
  → setParam(...) pour chaque synthParam

Dropdown preset lead → applyLeadSound(voice, id) → pose voiceType + params → idem engine
```

## Gestion d'erreurs / rétro-compat

- Patterns & presets sauvés **sans** `voiceType` : `z.enum(...).default('supersaw')` au parse ;
  leurs `synthParams` correspondent déjà aux clés supersaw → aucune migration.
- Un preset dont les clés `synthParams` ne correspondent pas à son `voiceType` est **rejeté par
  Zod** (échec visible, pas de fallback silencieux), conforme à la politique d'erreurs du projet.

## Tests (Vitest)

- **schema** : `LEAD_PARAM_KEYS[voiceType]` valide les bonnes clés et rejette celles d'un autre
  timbre ; `default('supersaw')` appliqué sur un lead sans `voiceType`.
- **preset-schema** : `LeadVoiceSoundSchema` valide `voiceType` + clés par timbre.
- **voices** (Tone mocké) : `createLeadVoice(type)` instancie le bon moteur pour chaque type ;
  `setParam` route vers les bons params.
- **engine** (Tone mocké) : hot-swap au changement de `voiceType` (ancienne voix `dispose()`,
  nouvelle créée et reconnectée à `leadFilter`).
- **store** : `setLeadVoiceType` remplace `synthParams` par les defaults du nouveau timbre ;
  `applyLeadSound` pose `voiceType`.
- **snapshot** : le snapshot du lead contient `voiceType`.

## Hors scope v1

- Presets lead shippés supplémentaires (ex. un « Rhodes » livré dans `resources/presets/`).
- Plus de 3 timbres ; choix d'onde libre / synthèse modulaire.
- Piano acoustique réaliste (samples — hors scope MVP global).
