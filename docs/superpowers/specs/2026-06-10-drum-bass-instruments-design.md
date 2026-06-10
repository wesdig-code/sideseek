# Design — Instruments (voiceType) des pistes drum / bass

> Issue GitHub **#3** — « Changer les instruments des pistes drum / bass ».
> Aujourd'hui `createVoice(role)` est codé en dur (kick = MembraneSynth, clap = 3× NoiseSynth,
> hat = NoiseSynth, bass = sub sinus + scie). Aucun moyen de changer le *moteur* d'une piste.
> La piste **lead** a déjà le modèle voulu : enum `voiceType`, jeux de paramètres par type
> (`LEAD_PARAM_KEYS`), boutons de sélection + hot-swap dans l'`AudioEngine`. On l'étend aux drums/bass.

Date : 2026-06-10 · Statut : design validé, prêt pour plan d'implémentation.

## Décision produit (validée)

- **Les 4 pistes** (kick, clap, hat, bass) reçoivent une **palette curée de moteurs**, sélectionnables
  comme la voix du lead. **Défaut = le son actuel** (rétro-compatible).
- **Knobs par type de moteur** (chaque moteur expose ses propres paramètres, comme `LEAD_PARAM_KEYS`).
- **Palette v1 = défaut + 1 alternative par piste** (architecture extensible pour en ajouter ensuite) :

| Piste | Défaut (moteur actuel) | Alternative (nouvelle) | Knobs de l'alternative |
|---|---|---|---|
| Kick | `909` (MembraneSynth + disto) | `808` — sub long et rond, peu de clic | Tune · Decay · Sub · Drive |
| Clap | `analog` (3× bruit bandpass) | `snare` — bruit + corps tonal | Tone · Decay · Snap · Body |
| Hat | `closed` (bruit HPF) | `metallic` — `Tone.MetalSynth` → HPF | Decay · Tune · Tone · Pan |
| Bass | `sub` (sinus + scie) | `reese` — saws détunées → LPF | Cutoff · Reso · Detune · Env |

## Hors scope v1 (assumé, YAGNI)

- 2ᵉ alternative par piste (ex. kick Hard/gabber) — l'archi la rend incrémentale.
- Presets qui embarquent un `voiceType` (les presets de son actuels continuent d'agir sur le moteur courant).
- Changer le *rôle* d'une piste / assigner un moteur d'un rôle à un autre.

## Architecture

Rappel du modèle lead (à reproduire) : `voiceType` dans le schéma → `LEAD_PARAM_KEYS[voiceType]`
définit les knobs → `createLeadVoice(voiceType)` fabrique la voix → l'`AudioEngine` recrée la voix
(hot-swap) quand `voiceType` change. On applique le même patron aux pistes drum/bass.

### Composants touchés

| Unité | Fichier | Changement |
|---|---|---|
| Schéma | `src/shared/schema.ts` | `TRACK_VOICE_TYPES`, `TRACK_PARAM_KEYS`, helpers `trackVoiceType`/`trackParamKeys` ; champ `voiceType?` sur `TrackSchema` ; `superRefine` mis à jour. |
| Voix | `src/renderer/audio/voices.ts` | `createVoice(role, voiceType?)` en fabrique ; 4 moteurs actuels nommés + 4 nouveaux (808, snare, metallic, reese). |
| Moteur | `src/renderer/audio/engine.ts` | Hot-swap par piste quand `voiceType` change (mirroir du lead). |
| Store | `src/renderer/store/pattern-store.ts` | Action `setTrackVoiceType(track, voiceType)` (reset `synthParams` aux defaults du moteur). |
| UI | `src/renderer/screens/Screen2Sandbox.tsx` | Boutons de moteur par piste + grille de knobs lue depuis `trackParamKeys` ; labels/hints des nouveaux params. |
| Snapshot | `src/renderer/tutor/snapshot.ts` | Expose le `voiceType` de chaque piste (léger). |

### 1. Schéma (`schema.ts`)

```ts
export const TRACK_VOICE_TYPES = {
  kick: ['909', '808'],
  clap: ['analog', 'snare'],
  hat: ['closed', 'metallic'],
  bass: ['sub', 'reese'],
} as const satisfies Record<Role, readonly string[]>;

export const TRACK_PARAM_KEYS = {
  kick: { '909': ['tune', 'decay', 'punch', 'drive'], '808': ['tune', 'decay', 'sub', 'drive'] },
  clap: { analog: ['tone', 'decay', 'spread', 'body'], snare: ['tone', 'decay', 'snap', 'body'] },
  hat:  { closed: ['decay', 'tone', 'hpf', 'pan'], metallic: ['decay', 'tune', 'tone', 'pan'] },
  bass: { sub: ['cutoff', 'reso', 'glide', 'env'], reese: ['cutoff', 'reso', 'detune', 'env'] },
} as const;

/** voiceType effectif d'une piste (défaut = 1er type du rôle). */
export function trackVoiceType(t: { role: Role; voiceType?: string }): string {
  return t.voiceType ?? TRACK_VOICE_TYPES[t.role][0];
}
/** Clés de synthParams pour un (rôle, voiceType) ; fallback sur les clés par défaut du rôle. */
export function trackParamKeys(role: Role, voiceType: string): readonly string[] {
  const byType = TRACK_PARAM_KEYS[role] as Record<string, readonly string[]>;
  return byType[voiceType] ?? SYNTH_PARAM_KEYS[role];
}
```

Invariant garanti par construction : `TRACK_PARAM_KEYS[role][TRACK_VOICE_TYPES[role][0]]`
est **identique** à `SYNTH_PARAM_KEYS[role]` → les patterns existants (sans `voiceType`) restent valides.

`TrackSchema` : ajouter `voiceType: z.string().optional()`. Dans le `superRefine`, remplacer
`validateSynthParamKeys(ctx, t.synthParams, SYNTH_PARAM_KEYS[t.role], t.role)` par :

```ts
    if (t.voiceType != null && !(TRACK_VOICE_TYPES[t.role] as readonly string[]).includes(t.voiceType)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: `voiceType "${t.voiceType}" invalide pour ${t.role}` });
    }
    validateSynthParamKeys(ctx, t.synthParams, trackParamKeys(t.role, trackVoiceType(t)), t.role);
```

`SYNTH_PARAM_KEYS` reste exporté (utilisé par `initial-pattern.ts` et le fallback). Les pistes
initiales n'ont pas de `voiceType` (→ défaut), donc rien à changer dans `initial-pattern.ts`.

### 2. Voix (`voices.ts`)

`createVoice` devient une fabrique. Les 4 corps actuels sont extraits en fonctions nommées
(`createKick909`, `createClapAnalog`, `createHatClosed`, `createBassSub`) — **code inchangé**, juste
déplacé — puis :

```ts
export function createVoice(role: Role, voiceType?: string): Voice {
  switch (role) {
    case 'kick': return voiceType === '808' ? createKick808() : createKick909();
    case 'clap': return voiceType === 'snare' ? createSnare() : createClapAnalog();
    case 'hat':  return voiceType === 'metallic' ? createHatMetallic() : createHatClosed();
    case 'bass': return voiceType === 'reese' ? createBassReese() : createBassSub();
  }
}
```

Nouveaux moteurs (chacun renvoie `Voice { out, trigger, setParam, dispose }`, déclenché à hauteur
fixe comme les actuels — drums percussifs, basse à C2) :

- **`createKick808`** : `MembraneSynth({ octaves: 4, pitchDecay: 0.08 })` + légère `Distortion`.
  `tune`→fréquence de base (28–55 Hz, plus grave que le 909) ; `decay`→`envelope.decay` (0.3–1.4, boom long) ;
  `sub`→`pitchDecay` (0.02–0.25, longueur de la chute de pitch = rondeur du sub) ; `drive`→`distortion`.
- **`createSnare`** : `NoiseSynth` (white, bandpass) **+** un corps tonal court (`MembraneSynth` ou
  `Synth` triangle ~180 Hz), mixés via un `Gain` de sortie. `tone`→fréquence du filtre de bruit ;
  `decay`→decay du bruit ET du corps ; `snap`→niveau/attaque du bruit (le « tac ») ; `body`→niveau du corps tonal.
- **`createHatMetallic`** : `Tone.MetalSynth` → `Filter` highpass → `Panner`. `decay`→`envelope.decay`
  (0.02–0.25) ; `tune`→`frequency` (200–800) ; `tone`→`harmonicity`/HPF ; `pan`→`Panner.pan`.
- **`createBassReese`** : `MonoSynth({ oscillator: { type: 'fatsawtooth', count: 3, spread } })` → LPF.
  `cutoff`→`filterEnvelope.baseFrequency` ; `reso`→`filter.Q` ; `detune`→`oscillator.spread` (0–60) ;
  `env`→`filterEnvelope.octaves`.

`Tone.MetalSynth` est nouveau dans le code → les **mocks `'tone'`** des tests (`voices.test.ts`,
`engine.test.ts`) doivent ajouter une classe `MetalSynth` (connect/dispose/triggerAttackRelease,
+ champs écrits : `frequency`, `harmonicity`, `envelope`).

### 3. Moteur (`engine.ts`)

Mémoriser le voiceType courant par piste (`this.trackVoiceTypes: (string | undefined)[]`, rempli au
`build()`). Là où `applyPattern` applique les params par piste, **avant** d'appliquer les params,
détecter le changement et hot-swapper (mirroir exact du lead, engine.ts ~189-199) :

```ts
pattern.tracks.forEach((t, i) => {
  const vt = trackVoiceType(t);
  if (vt !== this.trackVoiceTypes[i]) {
    this.voices[i].dispose();
    this.voices[i] = createVoice(t.role, vt);
    this.voices[i].out.connect(this.filters[i]); // réutilise le filtre/gain/sends existants
    this.trackVoiceTypes[i] = vt;
  }
  // … application existante de synthParams / level / filter / sends sur this.voices[i] …
});
```

La voix se reconnecte au `filter` de piste déjà câblé (filtre → gain → master/duck + sends) ; aucune
recréation du routage. Les `synthParams` (réinitialisés par le store) sont réappliqués juste après.

### 4. Store (`pattern-store.ts`)

```ts
setTrackVoiceType: (track, voiceType) =>
  set((s) => ({
    pattern: mutTrack(s.pattern, track, (t) => ({
      ...t,
      voiceType,
      // Les clés de synthParams dépendent du moteur → defaults du nouveau (mirroir setLeadVoiceType).
      synthParams: Object.fromEntries(trackParamKeys(t.role, voiceType).map((k) => [k, 0.5])),
    })),
  })),
```

Déclaration dans l'interface `PatternState` : `setTrackVoiceType: (track: number, voiceType: string) => void;`.

### 5. UI (`Screen2Sandbox.tsx`)

Dans le panneau par piste (`PerTrackPanel`) :
- **Boutons de moteur** (style des boutons « voix » du lead) listant `TRACK_VOICE_TYPES[role]`,
  `aria-pressed` sur le type courant (`trackVoiceType(track)`), `onClick` → `setTrackVoiceType`.
  Placés entre l'en-tête et la grille de knobs.
- La **grille de knobs** lit `trackParamKeys(track.role, trackVoiceType(track))` au lieu de
  `SYNTH_PARAM_KEYS[role]`.
- Ajouter aux maps `SYNTH_LABELS` / `SYNTH_HINTS` les nouvelles clés : `sub`, `snap`, `detune`
  (`tune` existe déjà). Libellés : Sub / Snap / Detune. Hints courts orientés débutant.

### 6. Snapshot tuteur (`snapshot.ts`)

Inclure `voiceType: trackVoiceType(track)` par piste dans le snapshot, pour que le tuteur « voie » le
moteur courant. Léger ; aucune logique supplémentaire.

## Flux de données

```
boutons moteur (PerTrackPanel) → setTrackVoiceType(i, type) → pattern.tracks[i].voiceType + synthParams reset
  → AudioEngine.applyPattern : voiceType[i] changé → dispose + createVoice(role, type) → reconnecte au filtre → réapplique params
  → grille de knobs lit trackParamKeys(role, type) → affiche les bons knobs
  → snapshot expose voiceType (tuteur)
```

## Gestion d'erreurs

- `voiceType` absent → `trackVoiceType` renvoie le défaut → moteur actuel (rétro-compatible).
- `superRefine` rejette un `voiceType` inconnu pour le rôle et des clés `synthParams` incohérentes
  → protège des hallucinations LLM (tool `load_pattern`) comme le reste du schéma.
- Hot-swap : `dispose()` de l'ancienne voix avant de créer la nouvelle (pas de fuite de nœuds Tone).

## Tests

- **`schema.test.ts`** : `voiceType` valide accepté / invalide rejeté pour un rôle ; `synthParams`
  doit matcher `TRACK_PARAM_KEYS[role][type]` (ex. clés `808` acceptées, clés `909` rejetées sous `808`) ;
  `trackVoiceType`/`trackParamKeys` (défaut, fallback) ; pattern sans `voiceType` toujours valide.
- **`voices.test.ts`** : `createVoice(role, type)` aiguille vers le bon moteur (les 4 nouveaux
  construisent sans jeter, exposent `out`/`dispose`) ; `setParam` ne jette pas pour leurs clés ;
  ajout du mock `MetalSynth`.
- **`engine.test.ts`** : changer le `voiceType` d'une piste via `applyPattern` **recrée** la voix
  (ancienne `dispose` appelée, nouvelle connectée au filtre) ; voiceType inchangé → pas de recréation ;
  ajout du mock `MetalSynth`.
- **`pattern-store.test.ts`** : `setTrackVoiceType` pose le type et **réinitialise** `synthParams`
  aux clés du nouveau moteur (plus aucune clé étrangère).
- **`Screen2Sandbox.test.tsx`** : cliquer un bouton de moteur met à jour le store et fait apparaître
  les knobs du nouveau moteur (ex. label « Sub » après passage du kick en 808).
- **`snapshot.test.ts`** : le snapshot contient le `voiceType` par piste.
- **Vérif navigateur (Chrome DevTools, cf. CLAUDE.md)** : pour chaque piste, cliquer l'alternative →
  les boutons reflètent l'état, les knobs changent, pas d'erreur console nouvelle ; à l'oreille (manuel)
  le timbre change.

## Critères de succès

1. Chaque piste affiche ≥2 moteurs ; défaut = son actuel, rien ne change tant qu'on ne switch pas.
2. Changer de moteur modifie réellement le timbre (hot-swap audio) et la grille de knobs.
3. Les patterns existants (sans `voiceType`) restent valides et sonnent comme avant.
4. `typecheck` + suite Vitest au vert ; build OK ; validation navigateur OK.
