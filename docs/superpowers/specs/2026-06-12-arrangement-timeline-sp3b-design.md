# SP3b — Éditeur de contenu par clip (Timeline)

## Résumé

- **Impact** — Double-clic sur un **clip** de l'arrangement ouvre un **panneau bas docké** pour éditer son contenu : grille de pas (drum/rumble), piano-roll (lead), choix d'accord (pad), choix riser/impact/downlifter (fx). On édite enfin le contenu d'un clip **sans repasser par la Sandbox**. Clôt l'épic SP3 (#15).
- **Modèle de données** — `Aucun` changement de schéma persisté (les clips ont déjà steps/notes/chord/fxKind). Ajout d'état **transient** `editingClip: { lane, index } | null` dans `song-store`, et de 4 actions d'édition de contenu (`setClipStep`/`setClipNote`/`setClipChord`/`setClipFxKind`) qui mutent immutablement le clip ciblé (longueurs préservées → reste Zod-valide).
- **Scripts** — `Aucun` (cycles habituels : `npm run typecheck` · `test` · `dev`).
- **⚠ Sécurité** — `Aucun` (UI renderer pure).
- **Librairies** — `Aucun`.
- **Changements majeurs** — `Aucun` breaking. `PianoRoll` voit son type `numSteps: 16 | 32` **élargi à `number`** (réutilisable sur les `N×16` pas d'un clip) ; la Sandbox continue de passer 16/32.

> Issue GitHub #15 (Arrangement/Timeline SP3) — **SP3b** ; SP3a (outils/snap/zoom/loop) déjà
> mergé. Maquette : bundle `perso-music-design`, `Écran 7 - Timeline.html`. Réutilise les
> composants `StepCell` (`primitives.tsx`) et `PianoRoll` (`PianoRoll.tsx`).

## Contexte et intention

L'arrangement sait créer/déplacer/redimensionner/couper/dessiner des clips (SP1→SP3a), mais le
**contenu** d'un clip (quels pas sont allumés, quelles notes) n'est éditable que dans la Sandbox
puis « Envoyé » — pas directement sur la timeline. SP3b ajoute l'**édition du contenu par clip**
au double-clic, façon DAW (panneau d'édition en bas).

**Décisions de brainstorming (validées) :**
1. **Surface** : panneau bas docké (contexte timeline gardé au-dessus).
2. **Portée** : les **4 types** de clips sont éditables (drum/rumble, lead, pad, fx) ; pad/fx sont
   des mini-éditeurs triviaux.
3. `PianoRoll` généralisé à un `numSteps` arbitraire (multiple de 4).

## 1. État d'édition (`src/renderer/arrangement/song-store.ts`)

```ts
// dans SongState :
editingClip: { lane: LaneRef; index: number } | null; // transient, hors persistance
openClipEditor: (lane: LaneRef, index: number) => void;
closeClipEditor: () => void;
```
- `openClipEditor` pose `editingClip` (et peut aussi `selectClip` le même clip pour la cohérence visuelle).
- `closeClipEditor` remet `null`.
- `reset`/`loadSong` remettent `editingClip: null`.
- `deleteClip`/`splitClip` du clip édité doivent fermer l'éditeur s'il pointait ce clip (sinon
  `editingClip.index` devient invalide). Règle simple : ces deux actions remettent `editingClip: null`
  (elles remettent déjà `selectedClip: null`).

## 2. Actions d'édition de contenu (`song-store.ts`)

Quatre actions mutant **immutablement** le clip `editingClip`/ciblé via les helpers existants
`readClips`/`writeClips` (qui gèrent drum/lead/aux) :

```ts
setClipStep: (lane: LaneRef, index: number, step: number, on: boolean) => void;   // drum/rumble
setClipNote: (lane: LaneRef, index: number, step: number, pitch: string, on: boolean) => void; // lead
setClipChord: (lane: LaneRef, index: number, chord: string[]) => void;            // pad
setClipFxKind: (lane: LaneRef, index: number, fxKind: FxKind) => void;            // fx
```
- `setClipStep` : copie `steps`, met `steps[step] = on` (clamp index dans la longueur), conserve `velocities` (vélocité par défaut 0.8 déjà en place). Toggle on/off — **pas d'édition de vélocité fine** (hors scope).
- `setClipNote` : copie `notes`, ajoute/retire `pitch` dans `notes[step]` (accord possible, comme la Sandbox).
- `setClipChord` : remplace `chord` (tableau de hauteurs validées par `parsePitch` à l'usage ; l'UI ne propose que des hauteurs valides).
- `setClipFxKind` : remplace `fxKind`.
- Chaque action est un no-op si le clip n'existe pas / type incohérent (garde défensive).
- Le contenu reste **dans les bornes** (longueur des tableaux inchangée) → `SongSchema` reste valide.

## 3. Ouverture au double-clic (`Clip.tsx` + `Lane.tsx`)

- `Clip` reçoit un `onDoubleClick?: (e) => void` ; il appelle `e.stopPropagation()` puis le callback.
- Dans `Lane`, chaque `<Clip>` reçoit `onDoubleClick={() => openClipEditor(ref, i)}`.
- Le `onDoubleClick` **de fond de lane** (création de clip aux par défaut, SP2/SP3a) reste guardé sur
  le fond (`e.target === e.currentTarget`) — un double-clic sur un clip n'y déclenche donc pas de création.

## 4. Panneau `ClipEditor` (`src/renderer/arrangement/ClipEditor.tsx`)

Rendu en bas de la vue (dans `ArrangementView`, sous `ArrangeZone`, au-dessus de `StatusBar`),
**uniquement quand `editingClip !== null`**. Lit le clip ciblé et sa lane (via `LANES`/le store) ;
en-tête : nom de lane + « mesures a–b » + bouton fermer (✕). Hauteur fixe (≈ 200 px), thème sombre.

Dispatch par type (déduit de la `LaneRef` + du `kind` de la lane aux) :

### 4.1 drum / rumble → grille de pas
Une rangée de `N×16` `StepCell` (N = `lengthBars`), séparateur visuel toutes les 16 cases (frontière
de mesure). `active = steps[i]`, `onClick = setClipStep(lane, idx, i, !steps[i])`. Couleur = couleur
de lane. Audition au clic d'activation pour les lanes **drum** (0-3) via `audition(trackIndex)`.

### 4.2 lead → piano-roll
`<PianoRoll numSteps={lengthBars*16} notes={clip.notes} keyInfo={song.lead.key} currentStep={-1}
onToggle={(step, pitch, on) => setClipNote('lead', idx, step, pitch, on)} onAudition={auditionLead} />`.
(`currentStep={-1}` = pas de surbrillance de lecture dans l'éditeur.)

### 4.3 pad → choix d'accord
Une **colonne** des 24 notes **chromatiques** des octaves 3-4 (`pitchRange(3, 4)`, aiguës en haut) à
bascule ; une note est allumée ssi présente dans `chord`. Clic → ajoute/retire la hauteur via
`setClipChord(lane, idx, nextChord)`. Affiche l'accord courant (ex. « C3 · D#3 · G3 »). Pas de
contrainte de gamme (un pad peut tenir n'importe quel accord).

### 4.4 fx → type d'effet
Sélecteur segmenté **Riser / Impact / Downlifter** (`fxKind`), surbrillance de l'actif, clic →
`setClipFxKind`.

## 5. `PianoRoll` généralisé (`src/renderer/components/PianoRoll.tsx`)

Changer la prop `numSteps: 16 | 32` en `numSteps: number`. Le composant utilise `numSteps/4`
(groupes de 4 pas) et indexe `notes`/`tailCells` par pas — valide pour tout multiple de 4, donc
tout `N×16`. La Sandbox (`MelodyEditor`) passe toujours 16/32 → inchangée. Vérifier qu'aucune autre
hypothèse `16|32` n'existe dans le composant.

## 6. Découpage des fichiers

| Fichier | Rôle | Action |
|---|---|---|
| `song-store.ts` | `editingClip` + open/close + 4 `setClip*` | Modifier |
| `Clip.tsx` | prop `onDoubleClick` (stopPropagation) | Modifier |
| `Lane.tsx` | `onDoubleClick` → `openClipEditor(ref, i)` sur chaque Clip | Modifier |
| `ArrangementView.tsx` | rendre `<ClipEditor/>` sous la zone quand `editingClip` | Modifier |
| `ClipEditor.tsx` | panneau bas + dispatch par type | Créer |
| `PianoRoll.tsx` | `numSteps: number` | Modifier |
| `*.test.ts(x)` | tests des actions + dispatch | Créer/Modifier |

## 7. Tests

**Vitest :**
- `song-store.test.ts` : `setClipStep` (toggle le bon pas du bon clip, longueur préservée, song
  `SongSchema`-valide) ; `setClipNote` (ajoute/retire une note) ; `setClipChord` ; `setClipFxKind` ;
  `openClipEditor`/`closeClipEditor` ; `deleteClip`/`splitClip` ferment l'éditeur si ciblé.
- `PianoRoll.test.tsx` : rend un `numSteps` arbitraire (p. ex. 48) sans erreur (nombre de cellules /
  groupes correct).
- `ClipEditor.test.tsx` (optionnel léger) : rend le bon sous-éditeur selon le type de clip (drum →
  grille, lead → piano-roll, pad → notes, fx → segmenté).

**Validation navigateur (chrome-devtools) :** double-clic sur un clip de chaque type ouvre le panneau
avec le bon sous-éditeur ; éditer (toggle pas / note / accord / fxKind) met à jour le clip (vérifiable
DOM/aria-pressed) ; fermer le panneau ; pas d'erreur console (hors bridges attendus).

## 8. Hors scope SP3b

Édition de vélocité fine (toggle on/off au défaut 0.8) ; audition des voix aux (rumble/pad/fx) ;
SP4 (#16 : mixage, solo audible, tuteur sur le song, BPM unifié, sauvegarde du song nommé).

## 9. Découpage d'implémentation (pour la phase plan)

1. `PianoRoll` : `numSteps: number` + test d'un numSteps arbitraire.
2. Store : `editingClip` + `openClipEditor`/`closeClipEditor` + fermeture sur delete/split + tests.
3. Store : `setClipStep`/`setClipNote`/`setClipChord`/`setClipFxKind` + tests.
4. UI : `Clip.onDoubleClick` + `Lane` câblage `openClipEditor`.
5. UI : `ClipEditor` (panneau + dispatch 4 sous-éditeurs) + rendu dans `ArrangementView`.
6. Validation navigateur + à l'écran.
