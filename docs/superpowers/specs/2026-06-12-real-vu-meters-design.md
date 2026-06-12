# VU-mètres reliés au signal audio réel (#22)

## Résumé

- **Impact** — Les VU-mètres du Mixage et des en-têtes de pistes (Arrangement) affichent le **vrai niveau de sortie** (post-fader, reflétant mute/solo/volume) au lieu de la position du fader ; ils ne s'allument plus à vide et retombent au silence à l'arrêt.
- **Modèle de données** — Aucun schéma persisté modifié. Nouveau store **transient** `useMeterStore` (niveaux runtime, non sauvegardés).
- **Scripts** — Aucun.
- **⚠ Sécurité** — Aucun (renderer/audio uniquement, pas de réseau ni de persistance).
- **Librairies** — Aucun (utilise `Tone.Meter`, déjà fourni par `tone`).
- **Changements majeurs** — Aucun. Ajout non destructif (taps de metering) ; les `VuMeter` changent de source de données.

## Problème

`VuMeter` reçoit aujourd'hui la position du fader comme niveau
(`MixerView.tsx:55` et `TrackHeader.tsx:71` passent `level={lane.level}` /
`level={level}`). Conséquences : les mètres s'allument même quand rien ne joue
et ne reflètent pas le contenu réel. L'AudioEngine n'expose aucun metering.

Parti-pris (brainstorming) : metering **réel post-fader**, périmètre **Mixage +
Arrangement** (même plomberie). Alternative écartée : partager l'instance engine
via contexte React (plus invasif, casse l'encapsulation).

## Conception

### 1. AudioEngine — taps de metering (non destructifs)

Un `Tone.Meter` branché *après le gain* de chaque lane (donc post mute/solo/volume) :
`trackGains[0..3]` (drums), `leadGain` (lead), `auxGains[0..2]` (aux), `master`.
`node.connect(meter)` tape le signal sans altérer le graphe. Créés dans `build()`
(et pour les aux, à leur création paresseuse dans `applySong`), libérés dans `dispose()`.

Méthode publique `getLevels(): { lanes: number[]; master: number }` (8 lanes +
master), valeurs **normalisées 0..1**. Avant `build()` (pas de graphe) → renvoie
des zéros.

Mapping dB→0..1 dans une fonction **pure exportée** `dbToNorm(db, floorDb = -48)` :
`−Infinity → 0`, `floorDb → 0`, `0 dB → 1`, linéaire entre les deux, clampé [0,1].
`Tone.Meter` applique déjà un lissage (`smoothing`).

### 2. Plomberie — store + boucle rAF

`useMeterStore` (Zustand, transient) : `{ lanes: number[]; master: number }`,
init à zéro, action `setLevels`.

La boucle `requestAnimationFrame` vit dans `useAudioEngine` (seul détenteur de
l'engine — respecte l'invariant « AudioEngine sans UI »). Elle démarre à la
lecture (`play`), lit `engine.getLevels()` chaque frame et appelle
`setLevels`, s'arrête à `stop` en écrivant une dernière fois des zéros. Pas de
boucle quand rien ne joue.

### 3. Consommateurs

Mapping index de lane centralisé (drums 0-3, lead 4, aux 5-7 — même logique que
`soloIndex`). 

- `MixerView` (`LaneStrip`) : `level` lu depuis `useMeterStore` à l'index de la
  lane ; `peak = min(1, level + 0.05)`.
- `TrackHeader` : idem à l'index de piste.

Au repos, le store contient des zéros → mètres éteints (corrige « s'allument à vide »).

## Tests

- **Vitest**
  - `dbToNorm` (pur) : `-Infinity→0`, `-48→0`, `0→1`, `-24→0.5`, clamp au-delà.
  - `useMeterStore` : init zéros, `setLevels` met à jour.
  - `engine.getLevels()` (Tone mocké) : forme `{ lanes:8, master }`, zéros avant build.
  - `MixerView` / `TrackHeader` : en seedant `useMeterStore`, le `VuMeter` rendu
    reflète la valeur du store (segments allumés en conséquence) et **non** le fader.
- **Navigateur** (chrome-devtools) : Play en Mixage → les mètres bougent avec
  l'audio (Tone tourne dans le navigateur), retombent à l'arrêt, réagissent au
  mute/solo. Vérifier l'absence d'erreur console nouvelle.

## Hors scope

Pré-fader. Peak-hold balistique sophistiqué (offset simple). Panneau master
enrichi / metering général (#23 option C, déjà écarté). Persistance des niveaux.
