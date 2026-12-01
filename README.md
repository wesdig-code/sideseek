# sideseek

App **desktop Electron** mono-utilisateur pour apprendre la production de musique
électronique (techno, hardcore/rave, psy, trance, dnb) sur FL Studio.

Deux surfaces couplées :

- **Tuteur IA** — chat avec un LLM spécialisé prod électronique. Connaît FL Studio et
  17 sous-genres. Pilote la sandbox via tool use (`load_pattern`, `load_preset`, …).
- **Sandbox** — step sequencer 4 pistes rythmiques (kick, clap, hat, bass) × 16 ou 32 pas
  + piste **lead** mélodique avec éditeur piano-roll, synthés, FX par piste, master rack
  (sidechain · reverb · delay), presets par sous-genre.

Le tuteur reçoit en contexte un snapshot du pattern courant à chaque message : il « voit »
toujours le morceau en cours.

## État

Boucle cœur **jouable** et systèmes principaux câblés (renderer + IPC) :

- ✅ Sandbox jouable — séquenceur, AudioEngine Tone.js (transport, synthés, FX, sidechain, playhead)
- ✅ Piste lead + éditeur Mélodie (piano-roll)
- ✅ Presets par sous-genre (Tier 1 shippés) + import de presets perso
- ✅ Tuteur IA câblé (streaming, tool use, boucle agentique côté renderer)
- ✅ Persistance des projets (buffer de session auto-sauvé + bibliothèque de patterns nommés)

Validation à l'oreille (Windows) et test live du tuteur (Ollama) encore en cours. Suivi des
améliorations ouvertes : voir les [issues GitHub](https://github.com/wesdig-code/sideseek/issues).

## Stack

- **Electron** + **electron-builder** (packaging)
- **React + Vite + TypeScript** (renderer)
- **Tone.js** — Web Audio, 100 % synthétisé, pas de samples, marche offline
- **Zustand** — store du pattern
- **Zod** — validation runtime (tools, patterns, presets)
- **Tailwind CSS** — styling
- SDK LLM selon provider : **Ollama** (local, gratuit, défaut) + **Anthropic** (`@anthropic-ai/sdk`)

## Prérequis

Node.js 24.15 ou plus récent dans la branche 24, ou Node.js 26 et plus.
Sur Windows, depuis un terminal PowerShell :

```powershell
cd C:\Project-Other\sideseek
npm ci
```

Le premier lancement télécharge le binaire Electron si nécessaire.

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
