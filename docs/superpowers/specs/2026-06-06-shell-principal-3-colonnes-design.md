# Shell principal 3 colonnes — design

> Date : 2026-06-06
> Spec parente : `docs/superpowers/specs/2026-06-05-techno-learning-app-design.md`
> Design brief (UI) : `docs/superpowers/design-briefs/2026-06-05-techno-app-design-brief.md` (§ « Layout général », Écran 1)

## Contexte et problème

L'app a aujourd'hui un **`App.tsx` de dev** : un sélecteur d'onglets qui affiche **un seul
écran à la fois** (Sandbox *ou* ChatTutor *ou* Presets). Le vrai écran principal 3 colonnes
(« Écran 1 » du design) était un mockup statique, **supprimé** au commit `ca7d550` et jamais
recâblé.

Deux symptômes remontés par l'utilisateur découlent de cette unique cause :

1. **« Panneaux gauche/droite absents »** — il n'existe aucun layout qui compose
   PresetBrowser (gauche) + Sandbox (centre) + ChatTutor (droite). On ne voit qu'un écran isolé.
2. **« Charger un preset ne fait rien »** — faux problème. `applyPreset` met **bien** à jour
   le store Zustand (vérifié dans `presets/apply.ts` + `pattern-store.ts`), mais comme on reste
   sur l'onglet Presets isolé de la Sandbox, **aucun retour visuel**. Le store est partagé :
   charger un preset puis basculer sur l'onglet Sandbox montre bien le changement.

**Bug architectural connexe** : `useAudioEngine()` est monté **dans** `Screen2Sandbox`. Dans le
tab-switcher, quitter l'onglet Sandbox **démonte le composant → `dispose()` du moteur audio →
la lecture s'arrête**. Monter le moteur à la racine corrige ça.

## Objectif

Construire le **shell réel** : `App.tsx` devient l'écran principal 3 colonnes avec une TopBar
globale, en composant les trois écrans déjà câblés. Le chargement de preset (gauche) et les
`tool_use` du tuteur (droite) deviennent **immédiatement visibles** au centre.

## Architecture cible

```
┌─ TopBar (h-14, border-b) ──────────────────────────────────────────┐
│ logo · label projet (sous-genre) │ ▶ Play / ■ Stop · BPM │ ⟨ ⟩ · ⚙ │
├──────────────┬───────────────────────────────────┬────────────────┤
│ PresetBrowser│            Sandbox                 │   ChatTutor    │
│   w-280px    │            flex-1                  │    w-400px     │
│  border-r    │  sous-barre : swing · 16/32 ·      │   border-l     │
│              │  tag sous-genre                    │                │
│  (collapsible)│  grille · panneaux piste · master │ (collapsible)  │
└──────────────┴───────────────────────────────────┴────────────────┘
```

- **`App.tsx`** (shell) : `flex flex-col h-full`. TopBar en haut (shrink-0), puis une rangée
  `flex flex-1 min-h-0` contenant les trois colonnes. Settings reste en **overlay** déclenché
  par le bouton ⚙ de la TopBar (mécanisme déjà en place, `settingsOpen` state).
- **Moteur audio monté une seule fois à la racine** : `App` appelle `useAudioEngine()` et passe
  `{ play, stop }` à la TopBar. Le moteur vit pour toute la session.
- **Source de vérité unique** : le store Zustand `usePatternStore`. Tous les panneaux lisent et
  écrivent ce store. Aucun état dupliqué entre colonnes.

## Composants

### `TopBar` — nouveau (`src/renderer/components/TopBar.tsx`)

Props : `{ play: () => void; stop: () => void; onOpenSettings: () => void; leftOpen: boolean; rightOpen: boolean; onToggleLeft: () => void; onToggleRight: () => void; }`.

Contenu (gauche → droite) :
- **Logo** Sideseek (carré + losange acide) — repris du mockup `Screen1Layout`.
- **Label projet** : tag du `subGenre` courant lu dans le store (ex. `hard-techno`). Titre
  neutre « Sandbox ». **Pas** de nom de projet en dur ni de pastille « non sauvegardé » (la
  persistance des patterns est hors-scope, viendra en M5).
- **Transport** : Play/Stop (câblés à `play`/`stop`, l'état `isPlaying` vient du store) + BPM
  éditable. La **logique de drag vertical du BPM est reprise telle quelle** de l'actuel
  composant `Transport` de `Screen2Sandbox` (pointer capture, 1px = 1 BPM, `setBpm`).
- **Toggles panneaux** : 2 boutons (icônes `IconPanelL`/`IconPanelR`) qui basculent la
  visibilité des colonnes gauche/droite.
- **Bouton ⚙** : ouvre l'overlay Settings.

**Pas de CPU meter** (présent dans le mockup) : ce serait de la fausse donnée ; un vrai
monitoring est hors-scope. À reconsidérer plus tard si besoin réel.

### Refactor des trois écrans en panneaux embarquables

Les composants restent dans `src/renderer/screens/` (déplacement vers `sandbox/`·`chat/`·
`presets/` = follow-up non couvert ici, pour limiter le diff). On retire leur **cadre autonome**
pour qu'ils remplissent une colonne.

- **`Screen2Sandbox`** (`h-full overflow-y-auto dotgrid` → inner `max-w-[1180px] mx-auto`) :
  - **Retirer le bloc `<Transport>`** (Play/Stop/BPM partent en TopBar).
  - **Scinder** l'actuel composant `Transport` : la partie **swing + sélecteur 16/32 + tag
    sous-genre** devient une **sous-barre Sandbox** (en tête de colonne) ; la partie
    **Play/Stop + BPM** alimente la `TopBar`. Extraire ces morceaux en sous-composants
    réutilisables pour éviter la duplication.
  - **Retirer le fil d'ariane factice** `untitled_warehouse_01` (fausse donnée) ; garder le
    résumé réel `{n} pistes · {numSteps} pas · {bpm} BPM` si utile, ou le déplacer dans la
    sous-barre.
  - Retirer `useAudioEngine()` d'ici (remonté à la racine).
  - Le centrage `max-w-[1180px] mx-auto` peut rester **à l'intérieur** de la colonne `flex-1`.
- **`Screen4PresetBrowser`** (`grid place-items-center` + carte `max-w-[380px]`) : retirer le
  centrage et la carte ; le contenu remplit une colonne `w-280px border-r bg-surface`. La
  largeur est imposée par le wrapper du shell.
- **`Screen3ChatTutor`** (`h-full flex flex-col bg-surface`) : déjà sous forme de panneau ;
  s'insère tel quel dans une colonne `w-400px border-l`. Le badge provider en dur dans l'en-tête
  est laissé en l'état (hors-scope).

### Collapse des panneaux

État **en mémoire** dans le shell (`useState` `leftOpen`/`rightOpen`, défaut `true`). Les toggles
de la TopBar masquent/affichent les colonnes gauche/droite (la colonne disparaît, la Sandbox
`flex-1` reprend l'espace). Persistance entre sessions = follow-up M5 (réglages).

## Flux de données

```
PresetBrowser (gauche)  ─ applyPreset ─┐
ChatTutor tool_use (droite) ─ dispatch ─┤→  usePatternStore (store unique)
TopBar transport ─ setBpm / play / stop ┘            │
                                                     ▼
                          Sandbox (centre) + TopBar lisent le store → re-render
                                                     │
                                          useAudioEngine (racine) ── subscribe ──▶ AudioEngine
```

- **Correctif du symptôme #2** : charger un preset à gauche met à jour le store → la grille et le
  master rack au centre, ainsi que le BPM/sous-genre en TopBar, se mettent à jour immédiatement.
- **Correctif du bug audio** : moteur monté à la racine → la lecture survit quel que soit l'état
  des panneaux (collapse compris).

## Gestion d'erreurs

- **AudioContext** : initialisé au premier Play (déjà géré dans `AudioEngine.start()`).
- **Bridge presets indisponible** (hors Electron) : déjà géré — bulle d'erreur dans le panneau
  PresetBrowser. Inchangé.
- Pas de nouvel appel réseau ni IPC introduit par le shell.

## Tests

Conformément à `CLAUDE.md` (Vitest unit ; pas de régression visuelle) :

- **Rendu du shell** : monte `App`, vérifie la présence de la TopBar et des trois panneaux
  (PresetBrowser, Sandbox, ChatTutor) simultanément.
- **Collapse** : cliquer le toggle gauche masque la colonne PresetBrowser ; idem droite.
- **Transport TopBar** : Play appelle `play`, Stop appelle `stop` ; l'icône reflète `isPlaying` ;
  le comportement de drag BPM extrait conserve son test (ou un test équivalent sur le
  sous-composant).
- **Non-régression** : tous les tests existants restent verts (le moteur audio, le store, les
  presets ne changent pas de contrat).
- **Manuel** : charger un preset Pattern à gauche → la grille centrale change ; Play depuis la
  TopBar → lecture ; collapse d'un panneau pendant la lecture → le son continue.

## Hors-scope

- Déplacement physique des fichiers vers `sandbox/`·`chat/`·`presets/` (follow-up).
- CPU meter réel.
- Persistance du nom de projet / pastille « non sauvegardé » (M5).
- Persistance de l'état collapse entre sessions (M5).
- Écran Onboarding (Screen6, supprimé).
- Raccourcis clavier (barre d'espace = Play, etc.) — possible follow-up.
