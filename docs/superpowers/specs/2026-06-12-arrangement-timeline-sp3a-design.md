# SP3a — Outils & navigation de l'arrangement (Timeline)

## Résumé

- **Impact** — La vue **Arrangement** gagne ses outils d'édition de placement : **crayon** (dessiner un clip), **ciseaux** (couper un clip), **main** (défilement), **snap configurable** (1/2/4 mesures), **zoom** fonctionnel, et **création de région loop** par glisser sur la règle. Les 4 boutons d'outils (présents mais `disabled` depuis SP1) deviennent actifs.
- **Modèle de données** — `Aucun` changement de schéma persisté. Ajout d'état **transient UI** dans `ui-store` (`tool`, `snapBars`, `zoom`). Nouvelle action store song `splitClip` (logique pure, pas de nouveau champ). Les clips restent **alignés à la mesure** (`startBar`/`lengthBars` entiers) — décision validée : pas de résolution sous-mesure en SP3a.
- **Scripts** — `Aucun` (cycles habituels : `npm run typecheck` · `test` · `dev`).
- **⚠ Sécurité** — `Aucun` (UI pure renderer ; pas de réseau, pas de persistance nouvelle).
- **Librairies** — `Aucun`.
- **Changements majeurs** — `Aucun` breaking. Refacto **contenue à `arrangement/`** : la largeur de mesure passe de la constante `BAR_W` à une valeur **dynamique** `barW = BAR_W * zoom` (lue via le store) dans `Ruler`/`Lane`/`Clip`/`ArrangementView`.

> Issue GitHub #15 (Arrangement/Timeline SP3). Suite de #4. SP1+SP2 mergés ; #17 (resize) et
> #18 (drag temps réel), qui faisaient partie de SP3, sont **déjà livrés**. Maquette : bundle
> `perso-music-design`, `Écran 7 - Timeline.html`. SP3 est découpé : **SP3a** (ce doc, outils +
> navigation) puis **SP3b** (éditeur de pas/notes par clip).

## Contexte et intention

SP1/SP2 ont livré une timeline 8 lanes jouable : créer des clips (« Envoyer la boucle » /
double-clic aux), les sélectionner, déplacer (drag live), redimensionner (poignées), supprimer,
dupliquer. La toolbar montre des outils **désactivés** (crayon/ciseaux/main), un chip de snap
**visuel** (« 1/4 ») et un zoom **visuel**. SP3a les rend fonctionnels, plus la création de
région loop par glisser sur la règle.

**Décisions de brainstorming (validées) :**
1. **Découpe** : SP3a (outils + navigation) d'abord, SP3b (éditeur de contenu par clip) ensuite.
2. **Snap** : les clips restent **alignés à la mesure** (modèle inchangé) ; le snap est
   configurable en **multiples de mesure** (1 / 2 / 4). Le sous-mesure (1/4, 1/8) est reporté
   (nécessiterait des clips en résolution pas — plus gros, à coupler avec SP3b si besoin).

## 1. État UI (`src/renderer/store/ui-store.ts`)

`ui-store` porte déjà `view` (onglet Sandbox/Arrangement). On y ajoute l'état transient
d'édition (hors persistance — propre à la session de travail) :

```ts
export type ArrangeTool = 'select' | 'draw' | 'cut' | 'hand';
export type SnapBars = 1 | 2 | 4;

// dans l'état :
tool: ArrangeTool;     // défaut 'select'
snapBars: SnapBars;    // défaut 1
zoom: number;          // défaut 1 (plage [0.5, 2])

setTool: (t: ArrangeTool) => void;
setSnapBars: (n: SnapBars) => void;
setZoom: (z: number) => void; // clampé à [0.5, 2]
```

## 2. Largeur de mesure dynamique (zoom)

`constants.ts` garde `BAR_W` comme **largeur de base** (renommée conceptuellement en base ; la
constante reste exportée pour le calcul). La largeur effective est `barW = BAR_W * zoom`.

- Sélecteur pratique : `useBarW = () => useUiStore((s) => BAR_W * s.zoom)` (dans `arrangement/`,
  p. ex. un petit `useBarW.ts`, ou exporté depuis `constants`/un hook).
- Composants à adapter pour lire `barW` au lieu d'importer `BAR_W` directement :
  `Ruler`, `Lane` (rendu + math px↔mesure du drag/resize/draw), `Clip` (left/width),
  `ArrangementView` (largeur timeline, position playhead, `HEADER_W` inchangé).
- Le zoom **ne change pas** le modèle (startBar/lengthBars en mesures) — seulement le rendu px.
- Toolbar : boutons `−`/`+` (pas de 0.25, clampé) + slider lié à `zoom`.

## 3. Outils

État `tool` lu par `Lane`/`Clip`/`ArrangeZone`. Comportements :

### 3.1 Sélection (`select`, défaut)
Comportement actuel inchangé : sélection au clic, déplacement live (drag), resize (poignées).

### 3.2 Crayon (`draw`)
Sur une **zone vide** d'une lane (pas sur un clip), un **clic-glisser horizontal** crée un clip :
- `startBar` = mesure de début (snappée), `lengthBars` = nombre de mesures tirées (snappé, **min 1**).
- Contenu par défaut selon la lane :
  - **drum / lead** : clip **vide** (steps `false` / notes `[]`, velocities 0.8) — structure à
    remplir via l'éditeur (SP3b). Réutilise des fabriques `makeEmptyDrumClip(len)` /
    `makeEmptyLeadClip(len)` (à ajouter dans `song-schema.ts`, à côté de `makeDefaultAuxClip`).
  - **aux** : `makeDefaultAuxClip(kind, atBar, song)` (cohérent avec le double-clic SP2),
    longueur tirée si > défaut.
- Refus si chevauchement (réutilise `overlaps`). Action store `drawClip(lane, startBar, lengthBars)`
  (clamp + anti-chevauchement + contenu par défaut) + tests.
- En mode `draw`, le double-clic aux (SP2) reste accessible OU est redondant — on garde le clic-glisser
  comme affordance principale ; le double-clic existant n'est pas retiré.

### 3.3 Ciseaux (`cut`)
Clic sur un clip → le coupe à la **frontière de mesure** sous le curseur en deux clips adjacents.
Action store `splitClip(lane, index, atBar)` :
- `atBar` = mesure de coupe ; valide ssi `clip.startBar < atBar < clip.startBar + clip.lengthBars`
  (chaque moitié ≥ 1 mesure), sinon no-op.
- Gauche = `[startBar, atBar)`, droite = `[atBar, startBar+lengthBars)`.
- Contenu réparti par index de pas (frontière `(atBar - startBar) * 16`) :
  - **drum/rumble** (`steps`/`velocities`) : `slice` à la frontière.
  - **lead** (`notes`/`velocities`) : `slice` à la frontière.
  - **pad** (`chord`) / **fx** (`fxKind`) : **dupliqué** dans les deux moitiés (l'accord/one-shot
    se rejoue au début de chaque moitié).
- Remplace le clip par les deux nouveaux dans le tableau de la lane. + tests.

### 3.4 Main (`hand`)
Glisser dans la zone de travail → **défilement horizontal** (`scrollLeft` du conteneur
`ArrangeZone`). En mode `hand`, les clips ne réagissent pas au drag (pointer-events neutralisés
ou gardes dans les handlers). Curseur `grab`/`grabbing` sur la zone.

## 4. Snap configurable

État `snapBars` (1/2/4). Le snap s'applique **côté UI** au calcul des deltas en mesures, avant
de commiter au store (qui continue de clamper/valider) :

```ts
const snap = (bars: number, snapBars: number) => Math.round(bars / snapBars) * snapBars;
```

- **Déplacement** (`Lane.begin` move) : `deltaBars` snappé en multiples de `snapBars`.
- **Resize** : la longueur/position cible snappée en multiples de `snapBars` (en gardant min 1 mesure).
- **Crayon** : `startBar` et `lengthBars` snappés.
- Le chip toolbar ouvre un petit menu (1 / 2 / 4 mesures), libellé « 1 mes. / 2 mes. / 4 mes. ».
- Le store reste **inchangé** sur le snap (toujours `Math.round` en mesure entière) : c'est l'UI
  qui produit des valeurs déjà multiples.

## 5. Région loop par drag sur la règle (`Ruler`)

- **Glisser** horizontalement sur la `Ruler` → définit une région `loop {start, end}` (bornes
  snappées à la mesure, `start < end`, dans le morceau) via `setLoop` (action existante).
- **Clic simple** sur la règle (sans déplacement significatif) → **efface** la région (`setLoop(null)`).
- Le moteur lit déjà `song.loop` pour boucler la lecture (SP1) ; le chip toolbar « Loop n–m »
  et la surbrillance (Ruler + lanes) existent déjà.

## 6. Découpage des fichiers

| Fichier | Rôle | Action |
|---|---|---|
| `ui-store.ts` | `tool`/`snapBars`/`zoom` + setters | Modifier |
| `arrangement/useBarW.ts` (ou util) | sélecteur `barW = BAR_W * zoom` | Créer |
| `song-schema.ts` | `makeEmptyDrumClip`, `makeEmptyLeadClip` | Modifier |
| `song-store.ts` | actions `drawClip`, `splitClip` | Modifier |
| `ArrangeToolbar.tsx` | activer outils, menu snap, slider zoom | Modifier |
| `Lane.tsx` | comportement par `tool`, snap, `barW`, draw | Modifier |
| `Clip.tsx` | `barW` au lieu de `BAR_W` | Modifier |
| `Ruler.tsx` | `barW` + drag loop / clic efface | Modifier |
| `ArrangementView.tsx` (`ArrangeZone`) | `barW`, défilement outil main | Modifier |
| `*.test.ts(x)` | tests des actions + UI | Créer/Modifier |

## 7. Tests

**Vitest :**
- `song-store.test.ts` : `splitClip` (découpe drum/lead par index, pad/fx dupliqués, bornes ≥1
  mesure, no-op hors clip) ; `drawClip` (contenu par défaut par type, clamp, anti-chevauchement) ;
  snap helper (arrondi aux multiples de 1/2/4).
- `ui-store.test.ts` : `setTool`/`setSnapBars`/`setZoom` (clamp [0.5,2]).
- `song-schema.test.ts` : `makeEmptyDrumClip`/`makeEmptyLeadClip` (longueurs de tableaux = len*16).

**Validation navigateur (chrome-devtools) :** sélection de chaque outil (surbrillance) ; crayon
crée un clip ; ciseaux coupe en deux ; main défile ; snap 2/4 fait sauter les déplacements ;
zoom change la largeur des mesures ; drag sur la règle crée une loop, clic l'efface. Console propre
(hors bridges attendus).

## 8. Hors scope SP3a

Éditeur de pas/notes par clip (double-clic → grille/piano-roll) → **SP3b**. Résolution sous-mesure
des clips (snap 1/4 réel) → reporté. Onglet Mixage / solo audible / tuteur sur le song / BPM
unifié / sauvegarde du song nommé → **SP4 (#16)**.

## 9. Découpage d'implémentation (pour la phase plan)

1. `ui-store` : `tool`/`snapBars`/`zoom` + tests.
2. Zoom : `barW` dynamique dans `Ruler`/`Lane`/`Clip`/`ArrangementView` + slider/boutons toolbar.
3. Store : `makeEmptyDrumClip`/`makeEmptyLeadClip` + `drawClip` + `splitClip` + tests.
4. Outils : modèle `tool` câblé dans la toolbar (activer les 4 boutons) + comportements
   `Lane`/`ArrangeZone` (draw, cut, hand) + snap appliqué aux interactions.
5. Région loop : drag sur `Ruler` + clic efface.
6. Validation navigateur + à l'écran.
