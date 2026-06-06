# sideseek

App **desktop Electron** mono-utilisateur pour apprendre la production de musique
électronique (techno, hardcore/rave, psy, trance, dnb) sur FL Studio.

Deux surfaces couplées :

- **Tuteur IA** — chat avec un LLM spécialisé prod électronique. Connaît FL Studio et
  17 sous-genres. Peut piloter la sandbox via tool use.
- **Sandbox** — step sequencer 4 pistes × 16 ou 32 pas, synthés, FX, presets par sous-genre.

Le tuteur reçoit en contexte un snapshot du pattern courant à chaque message : il « voit »
toujours le morceau en cours.

## Stack

- **Electron** + **electron-builder** (packaging)
- **React + Vite + TypeScript** (renderer)
- **Tone.js** — Web Audio, 100 % synthétisé, pas de samples, marche offline
- **Zustand** — store du pattern
- **Zod** — validation runtime (tools, patterns, presets)
- **Tailwind CSS** — styling
- SDK LLM selon provider : `@anthropic-ai/sdk`, `ollama`, `openai` (défaut : Ollama, local)

## Prérequis

> ⚠️ Le projet vit sur le FS WSL et **doit** utiliser le node de WSL (nvm, v24.x).
> npm/node Windows échouent sur le chemin UNC `\\wsl.localhost\…`.

```sh
cd ~/dev/sideseek   # depuis WSL (shell zsh, nvm chargé via ~/.zshrc)
```

## Commandes

```sh
npm run dev        # dev server (joignable sur http://localhost:5173)
npm run build      # build de production
npm run typecheck  # vérification des types
npm run test       # tests unitaires (Vitest)
```

## Architecture

- **Main process** (Node) : appels LLM + filesystem.
- **Renderer** (React) : UI + audio.
- Sécurité : `contextIsolation: true`, `nodeIntegration: false`, IPC via `contextBridge`.
  Aucun appel réseau depuis le renderer — tout passe par le main.

Le schéma Pattern/Preset (Zod) est défini une seule fois dans `src/shared/schema.ts` et
partagé renderer + main.

## Documentation

- Spec complète : `docs/superpowers/specs/2026-06-05-techno-learning-app-design.md`
- Design brief (UI) : `docs/superpowers/design-briefs/2026-06-05-techno-app-design-brief.md`
- Instructions projet : `CLAUDE.md`
