---
name: sideseek-debug
description: Use when debugging, running, or manually validating the sideseek app — especially anything through Electron IPC (chat tuteur, presets, persistance projets, settings) or real audio (Tone.js). Covers launching the dev app under WSL/WSLg, where to observe the GUI window, the browser-only fast path for pure renderer work, and the benign warnings to ignore.
---

# sideseek-debug

## Vue d'ensemble

Le projet vit sur le **FS WSL** et doit utiliser le **node de WSL** (nvm v24). Depuis un process
Windows (agent Claude Code en win32), toute commande npm passe par `wsl -e bash -lic '…'`.

Deux niveaux de debug, choisis selon ce qu'on touche :

1. **Renderer pur** (layout, primitives, grille, knobs/faders, SVG, souris, état du store/graphe Tone)
   → navigateur Windows sur le dev server Vite (rapide, MCP `chrome-devtools`).
2. **IPC + audio réel** (chat tuteur, presets, persistance projets, settings, son Tone.js)
   → **vraie fenêtre Electron** ouverte par WSLg.

## Quand utiliser quoi

```dot
digraph choose {
  "Le changement touche l'IPC ou le son réel ?" [shape=diamond];
  "Fenêtre Electron (WSLg)" [shape=box];
  "Navigateur + chrome-devtools" [shape=box];
  "Le changement touche l'IPC ou le son réel ?" -> "Fenêtre Electron (WSLg)" [label="oui"];
  "Le changement touche l'IPC ou le son réel ?" -> "Navigateur + chrome-devtools" [label="non (renderer pur)"];
}
```

- IPC = tout ce qui passe par le `contextBridge` : presets (`PresetLoader`), chat (`ChatHandler`/`TutorClient`),
  persistance (`Storage`), settings. Hors Electron le bridge est **absent** → console
  `bridge … indisponible (hors Electron ?)` (attendu dans le navigateur, pas un bug).
- Renderer pur = tout le reste (UI, audio en tant que graphe Tone observable via le store).

## Lancer l'app

Dev server + fenêtre Electron, en arrière-plan :

```bash
wsl -e bash -lic 'cd ~/dev/sideseek && npm run dev'
```

- `electron-vite dev` build main + preload + renderer, sert Vite sur `http://localhost:5173`
  (**5174** si 5173 est pris — lire la sortie), puis lance Electron.
- WSLg ouvre une **vraie fenêtre** `sideseek` (1440×900). Preuve qu'elle s'est mappée :
  `appId:sideseek` apparaît dans `/mnt/wslg/weston.log`.

## Validation renderer (navigateur, chemin rapide)

MCP `chrome-devtools` : `navigate_page` → `http://localhost:5173`, puis `take_screenshot`,
`list_console_messages`, `evaluate_script` (assertions DOM : largeurs, `title`, paths SVG, état du store).
Pour les events React asynchrones (clic, contextmenu), **attendre un `requestAnimationFrame`** avant de
relire le DOM, sinon on lit avant le re-render.

## Validation IPC / audio (fenêtre Electron)

- La fenêtre WSLg est interactive : tester chat, double-clic preset, save/load projet, settings, et
  **écouter** l'audio (PulseAudio WSLg → Windows).
- Pour confirmer côté terminal que l'app tourne : `pgrep -af "node_modules/electron/dist/electron"`
  doit montrer les process `renderer`, `gpu-process`, `audio.mojom.AudioService`.
- Logs main process : la sortie de `npm run dev` (rediriger vers un fichier `> /tmp/sideseek-dev.log 2>&1`
  si lancé détaché, puis `tail`).

## Warnings bénins (à ignorer)

| Message | Pourquoi c'est normal |
|---|---|
| `Exiting GPU process … initialization` | Fallback SwiftShader (GL logiciel) sous WSLg. Rend correctement. |
| `bridge … indisponible (hors Electron ?)` | **Uniquement** dans le navigateur (pas de bridge). Disparaît dans la fenêtre Electron. |
| Warning AudioContext (autoplay) | AudioContext démarre au premier Play (jamais d'auto-play). |
| `404 favicon.ico` | Sans incidence. |

## Pièges

- **node Windows échoue** sur le chemin UNC `\\wsl.localhost\…` (`RangeError: Maximum call stack size`
  dans arborist). Toujours passer par `wsl -e bash -lic`. Pas de clone Windows natif — repo unique sur WSL.
- nvm est chargé via `~/.zshrc` (zsh), pas `.bashrc`. En `bash -lic` le `-l` charge bien le profil ;
  vérifier au besoin que `which npm` pointe vers `~/.nvm/.../bin/npm`, pas `/mnt/c/Program Files/nodejs`.
- Nettoyer après un lancement de test détaché :
  `wsl -e bash -lic 'pkill -f "electron-vite dev"; pkill -f "node_modules/electron/dist/electron"'`.
