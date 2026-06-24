# Polish de l'éditeur de clip — Design (issue #4 / volet édition)

> **Résumé**
> - **Quoi** : enrichir l'éditeur de clip de l'arrangement (`ClipEditor.tsx`) avec 4 apports : édition de vélocité, audition au clic, helpers (Clear / Fill / Copy / Paste), et un playhead pendant la lecture.
> - **Pourquoi** : l'écran timeline (issue #4) est livré, mais l'édition fine du *contenu* des clips est pauvre — pas de dynamique (vélocité), pas de feedback sonore, pas de raccourcis d'édition, pas de repère de lecture.
> - **Périmètre** : clips à *steps* uniquement — **drums (lanes 0-3), lead, rumble (aux)**. Les clips **pad** et **fx** restent inchangés (pas de steps).
> - **Réutilisation** : `velocities[]` existe déjà au schéma ; `engine.audition()` / `auditionLead()` existent ; `playheadBar` existe ; `StepCell.playhead` et `PianoRoll.currentStep` existent. On câble l'existant, on n'invente pas d'infra.
> - **Nouveau** : un composant `VelocityLane`, une action `setClipVelocity`, des actions helpers (clear/fill/copy/paste) + un presse-papier transient dans le `song-store`.
> - **Tests** : actions store en Vitest ; validation visuelle (drag vélocité, audition, playhead) dans la fenêtre Electron (`/sideseek-debug`).

## Contexte

L'issue #4 (« écran timeline pour composer un morceau complet ») est en pratique livrée : le
`ArrangementView` permet d'enchaîner des clips sur 8 lanes, le transport (seek/RTZ/loop) joue
le morceau, le `MixerView` mixe. Ce qui reste faible, c'est l'**édition du contenu d'un clip** :
`ClipEditor.tsx` (panneau bas, 210px) ne fait aujourd'hui que :

- **drums / rumble** : toggler les steps on/off (`StepCell` cliquable) ;
- **lead** : éditer les notes via `PianoRoll`, mais `onAudition={() => {}}` (no-op) ;
- **pad** : choisir les hauteurs de l'accord ;
- **fx** : choisir le type (riser / impact / downlifter).

Ce design ajoute 4 apports d'édition, ciblés sur les clips à steps.

## Périmètre

| Type de clip | Steps ? | Concerné par ce design |
|---|---|---|
| drums (lanes 0-3) | ✅ `steps[]` + `velocities[]` | ✅ vélocité, audition, helpers, playhead |
| lead | ✅ `notes[][]` + `velocities[]` | ✅ vélocité, audition, helpers, playhead |
| rumble (aux) | ✅ `steps[]` + `velocities[]` | ✅ vélocité, helpers, playhead (audition best-effort, cf. plus bas) |
| pad (aux) | ❌ accord global | ❌ inchangé |
| fx (aux) | ❌ type global | ❌ inchangé |

Hors périmètre : automation, courbes de vélocité, micro-timing, édition multi-clip.

## Architecture

Tout vit dans le renderer, autour de `src/renderer/arrangement/`. Aucun changement de schéma
(les champs existent déjà). Pas de touche au main process ni à l'IPC.

### 1. Édition de vélocité — `VelocityLane`

**Schéma** : `velocities: number[]` (validé `0..1`, longueur = `steps.length` / nb de pas du lead)
existe déjà sur `ClipSchema` et `LeadClipSchema` (`src/shared/song-schema.ts`). Rien à changer.

**Nouvelle action store** (`song-store.ts`), miroir de `setClipStep` :

```ts
setClipVelocity(lane: LaneRef, index: number, step: number, v: number): void
```

- Clampe `v` dans `[0, 1]`.
- Met à jour `velocities[step]` du clip ciblé (drums / lead / rumble), de façon immuable,
  comme les autres setters de clip.
- No-op si le clip est introuvable ou n'a pas de `velocities` (pad/fx).

**Nouveau composant** `src/renderer/arrangement/VelocityLane.tsx` :

- Props : `{ velocities: number[]; color: string; numSteps: number; onChange(step, v): void; onCommit?(step, v): void }`.
- Rend une rangée de mini-barres verticales (une par step), hauteur ∝ vélocité, couleur de la lane.
- **Interaction** : drag vertical sur une barre règle la vélocité (haut = 1, bas = 0).
  Un simple clic règle aussi (pointe = valeur sous le curseur). Suit le pointeur via
  `pointerdown` + `pointermove` jusqu'au `pointerup` (capture pointeur).
- Mêmes séparateurs visuels que la rangée de steps (espace tous les 4 pas, double tous les 16).
- Réutilisé **à l'identique** pour drums (sous la rangée `StepCell`) et lead (sous le `PianoRoll`).
- `onChange` appelé pendant le drag (met à jour le store en continu) ; `onCommit` au relâchement
  (sert à l'audition, cf. §2).

**Reflet sur le step (drums)** : la `StepCell` active module son opacité/intensité selon la
vélocité. On étend `StepCell` avec une prop optionnelle `velocity?: number` (défaut 1) qui
atténue l'ombre/opacité du fond actif. Aucune régression : sans la prop, comportement identique.

### 2. Audition au clic

Infra existante (`engine.ts`, exposée par `useAudioEngine`) :

```ts
audition(trackIndex: number, velocity = 0.9): Promise<void>   // voix drum 0-3
auditionLead(notes: string[], velocity = 0.8): Promise<void>  // voix lead
```

Câblage dans `ClipEditor` :

- **drums (lanes 0-3)** : à l'activation d'un step (`setClipStep(..., true)`), appeler
  `audition(laneIndex, velocities[step])`. Pas d'audition à la désactivation.
- **lead** : remplacer `onAudition={() => {}}` par `auditionLead([pitch], velocities[step])`
  (le `PianoRoll` appelle déjà `onAudition(pitch)` à l'ajout d'une note et au clic clavier).
- **drag vélocité** : `onCommit(step, v)` ré-auditionne le step (drum ou lead) à la nouvelle
  vélocité — feedback immédiat du dosage.
- **rumble (aux)** : l'audition réutilise les voix drum du sandbox indexées 0-3 ; il n'y a pas
  de voix d'audition rumble dédiée. **Décision** : pas d'audition pour rumble dans ce volet
  (vélocité + helpers + playhead s'appliquent quand même). À documenter dans le code.

L'audition est non-bloquante (`Tone.now()` inline) et n'affecte pas la lecture en cours.

### 3. Helpers (Clear / Fill / Copy / Paste)

Petite barre de boutons dans le header de l'éditeur (à droite du label, avant le ✕). Actions
data-only dans `song-store`, opérant sur le clip en cours d'édition :

- **Clear** : `clearClip(lane, index)` — remet tous les `steps` à `false` (ou vide toutes les
  `notes` pour le lead). Les `velocities` ne sont pas effacées (un step éteint ignore sa vélocité).
- **Fill /4** : `fillClipEveryN(lane, index, n = 4)` — active 1 step sur `n` (kick four-on-the-floor
  pour les drums). Pour le lead, Fill n'a pas de sens évident → bouton masqué sur les clips lead.
- **Copy / Paste** : presse-papier transient dans le store.
  - État : `clipClipboard: { kind: 'steps' | 'lead'; payload } | null` (transient, non persisté).
  - `copyClip(lane, index)` : sérialise `steps+velocities` (drums/rumble) ou `notes+velocities`
    (lead) du clip dans `clipClipboard`, en taggant le `kind`.
  - `pasteClip(lane, index)` : si le `kind` du presse-papier est **compatible** avec le clip cible
    (steps→steps, lead→lead) **et** de même longueur en pas, écrase le contenu ; sinon no-op
    (bouton Paste désactivé/grisé quand incompatible ou presse-papier vide).
  - Pas de copie cross-type (steps ↔ lead) : géré par le garde de compatibilité.

Boutons rendus selon le type de clip (Fill caché pour lead ; tous masqués pour pad/fx puisque
ces éditeurs ne sont pas touchés).

### 4. Playhead pendant la lecture

`song-store.playheadBar` (fractionnaire, en mesures) est déjà mis à jour pendant la lecture
arrangement via `engine.setOnStep` → `setPlayheadBar(i / 16)`.

Dans `ClipEditor`, calculer le **step local** du clip en cours d'édition :

```ts
const absStep = Math.floor(playheadBar * 16);
const localStep = absStep - clip.startBar * 16;
const inClip = isPlaying && mode === 'arrangement'
  && localStep >= 0 && localStep < clip.lengthBars * 16;
const currentStep = inClip ? localStep : -1;
```

- **drums / rumble** : passer `playhead={i === currentStep}` à chaque `StepCell` (prop déjà
  supportée — rend le point en haut de la case).
- **lead** : passer `currentStep` au `PianoRoll` (prop déjà supportée — aujourd'hui figée à `-1`).
- Hors lecture ou hors du clip : `currentStep = -1` → aucun repère (comportement actuel).

Sources d'état (vérifiées) : `isPlaying` ← `usePatternStore(s => s.isPlaying)` ;
`mode === 'arrangement'` ← `useUiStore(s => s.view === 'arrangement')` ; `playheadBar` ←
`useSongStore(s => s.playheadBar)`.

## Layout de l'éditeur

Le panneau fait 210px. Ajouts :

- **header** : la barre de helpers s'insère entre le label et le ✕ (hauteur inchangée, 36px).
- **drums** : sous la rangée de `StepCell`, ajouter la `VelocityLane` (~40px). Tient dans la
  zone scrollable existante.
- **lead** : la `VelocityLane` se place sous le `PianoRoll`, alignée sur les colonnes de pas.
- Si la hauteur devient juste, la zone `overflow-auto` actuelle absorbe le dépassement (pas de
  changement de hauteur du panneau).

## Découpage des unités

| Unité | Fichier | Rôle |
|---|---|---|
| `VelocityLane` | `src/renderer/arrangement/VelocityLane.tsx` | Rangée de barres de vélocité draggables (drums + lead). Pur composant contrôlé. |
| `StepCell` (étendu) | `src/renderer/components/primitives.tsx` | Prop `velocity?` optionnelle pour moduler l'intensité du step actif. |
| Actions clip | `src/renderer/arrangement/song-store.ts` | `setClipVelocity`, `clearClip`, `fillClipEveryN`, `copyClip`, `pasteClip` + état `clipClipboard`. |
| `ClipEditor` (câblage) | `src/renderer/arrangement/ClipEditor.tsx` | Branche velocity lane, audition, helpers, playhead. |

## Gestion d'erreurs

- Toutes les nouvelles actions store sont **no-op défensif** si le clip est introuvable ou d'un
  type sans `steps`/`notes`/`velocities` (cohérent avec les setters existants).
- `pasteClip` ne fait rien si le presse-papier est vide, d'un `kind` incompatible, ou de longueur
  différente ; l'UI désactive le bouton dans ces cas (pas d'erreur silencieuse côté données).
- Vélocité toujours clampée `[0, 1]` avant écriture (protège le schéma Zod).

## Tests

**Unit (Vitest)** — `song-store` :

- `setClipVelocity` : clampe `[0,1]`, écrit le bon index, immutabilité, no-op si pad/fx.
- `clearClip` : steps→false / notes vidées ; vélocités conservées.
- `fillClipEveryN` : active bien 1/n steps ; bornes (n=4 sur 16 et 32 pas).
- `copyClip` / `pasteClip` : round-trip steps et lead ; refus cross-type ; refus longueur ≠ ;
  no-op presse-papier vide.

**Validation visuelle (fenêtre Electron, `/sideseek-debug`)** :

- Drag de la velocity lane (drums + lead) → barres et intensité des steps suivent ; valeurs
  écrites dans le store.
- Audition : activer un step joue le son à la bonne vélocité ; dragger la vélocité ré-audite.
- Helpers : Clear vide, Fill /4 pose un step sur 4, Copy puis Paste recopie dans un autre clip
  du même type ; Paste grisé sur type incompatible.
- Playhead : pendant la lecture arrangement, le repère défile dans l'éditeur quand la tête de
  lecture traverse le clip édité, et disparaît en dehors.

**Hors scope tests** : régression visuelle automatisée, perf audio (cf. CLAUDE.md).

## Hors scope

Automation/courbes, micro-timing, édition multi-clip simultanée, audition rumble dédiée,
édition de vélocité sur pad/fx (pas de steps), copier-coller cross-type.
