# Spec — Export audio d'un morceau (issue #38)

## Résumé

- **Impact** — Un bouton « Exporter en audio » dans la vue Arrangement rend le morceau courant en un fichier **WAV** que l'utilisateur enregistre où il veut, pour l'écouter/partager hors de l'app.
- **Modèle de données** — `Aucun` (aucun schéma Zod modifié ; on lit le `Song` existant, on ne persiste rien de nouveau).
- **Scripts** — `Aucun` (pas de migration ni de build spécial ; tests via `npm run typecheck` + `npm test`).
- **⚠ Sécurité** — Écriture fichier sur disque via `dialog.showSaveDialog` (chemin choisi par l'utilisateur, dans le main). Pas de secret, pas d'appel réseau, pas de données personnelles. Bytes audio transmis renderer→main par IPC.
- **Librairies** — `Aucun` (encodeur WAV écrit à la main ; réutilise `tone` déjà présent).
- **Changements majeurs** — `Aucun`. L'`AudioEngine` de lecture n'est pas modifié ; le rendu offline vit dans un module dédié isolé.

## Objectif

Permettre d'exporter le **morceau composé en mode Arrangement** vers un fichier audio
**WAV** (PCM 16-bit, 44.1 kHz, stéréo), rendu **offline** via `Tone.Offline`, 100 %
synthétisé. Couvre les critères d'acceptation de l'issue #38 (bouton dans le transport,
rendu offline, WAV, écriture par le main, gestion d'erreur visible).

Périmètre confirmé au brainstorming :
- **Arrangement uniquement** (pas le pattern seul de la sandbox). Le song a une longueur
  définie (`lengthBars`), donc pas de choix de durée à demander.
- **WAV uniquement** pour l'instant (MP3 = évolution ultérieure, hors scope).
- **Solo et mute ignorés au rendu** : ce sont des outils d'édition/prod, pas des choix de
  mixdown. Toutes les lanes sont rendues à leur `level`.

## Contexte technique

- L'audio est **100 % renderer** (Tone.js). Le rendu offline se fait donc dans le renderer.
- Le **filesystem passe par le main** via IPC (invariant CLAUDE.md : aucun accès réseau/fs
  depuis le renderer). Flux : renderer rend + encode → envoie les octets → main écrit.
- L'`AudioEngine` (`src/renderer/audio/engine.ts`) est câblé sur le **transport et la
  destination globaux** de Tone. On ne le touche pas : le rendu offline reconstruit son
  propre graphe dans le contexte offline.
- Les **fonctions de scheduling sont pures** (`songStepEvents`, `songLeadEventAt`,
  `songAuxStepEvents`, `songAuxClipStart` dans `scheduling.ts`) et les **factories de voix**
  (`createVoice`, `createLeadVoice`, `createRumble`, `createPad`, `createFx` dans
  `voices.ts`) créent leurs nœuds au moment de l'appel → réutilisables telles quelles sous
  `Tone.Offline`, qui bascule le contexte global le temps du callback.

## Approche retenue

**Renderer offline dédié**, isolé de l'`AudioEngine` de lecture.

Alternatives écartées :
- *Refactor de l'`AudioEngine`* pour partager le câblage live/offline : moins de
  duplication mais touche le chemin de lecture chaud d'un moteur mature (526 tests verts)
  → risque de régression trop élevé pour le gain.
- *Capture temps réel* (MediaRecorder) : le critère d'acceptation demande un rendu
  offline ; le temps réel est aussi lent que le morceau et non déterministe.

Coût assumé : ~120 lignes de câblage de graphe dupliquées depuis `applySong`, mais isolées
dans un module testable seul, sans impact sur la lecture.

## Architecture & flux

```
[Vue Arrangement] bouton « Exporter en audio »
   └─ useSongStore.song ─► renderSongToWav(song)              (renderer, offline-render.ts)
          Tone.Offline(cb, durationSec, 2)
            ├─ await reverb.ready   ⚠ IR générée AVANT le run du transport
            ├─ rebuild graphe : voix → filtre → gain → duck/master ; sends reverb/delay ; sidechain
            ├─ Tone.Sequence sur (lengthBars*16) pas → triggers via fonctions de scheduling pures
            └─► AudioBuffer (stéréo)
          encodeWav(AudioBuffer) → Uint8Array                 (PCM 16-bit / 44.1 kHz / stéréo)
   └─ window.sideseek.export.saveWav({ bytes, defaultName })   (IPC invoke)
          main: dialog.showSaveDialog → fs.writeFile            (export-handler.ts)
          ► { ok: true; path } | { canceled: true } | { error: string }
   └─ feedback visible : succès (chemin) | annulé (retour idle) | erreur (message inline)
```

## Composants

| Élément | Fichier | Process | Rôle |
|---|---|---|---|
| `renderSongToWav(song): Promise<Uint8Array>` | `src/renderer/audio/offline-render.ts` **(nouveau)** | Renderer | Orchestration : `Tone.Offline` → rebuild graphe → `AudioBuffer` → `encodeWav`. |
| `encodeWav(buffer: AudioBuffer): Uint8Array` | `src/renderer/audio/wav.ts` **(nouveau)** | Renderer | `AudioBuffer` → octets WAV PCM16 stéréo (~40 lignes, 0 dépendance). |
| Bouton export + état UI | vue/transport Arrangement (composant existant) | Renderer | Déclenche render→encode→IPC ; états `idle`/`rendering`/`done`/`error` ; désactivé si morceau vide. |
| `export:saveWav` handler | `src/main/ipc/export-handler.ts` **(nouveau)** | Main | `dialog.showSaveDialog` (filtre `.wav`) + `fs.writeFile` ; renvoie chemin / annulation / erreur. |
| Enregistrement du handler | `src/main/index.ts` (ajout `registerExportHandlers()`) | Main | Câble le handler au démarrage, comme les autres. |
| Bridge | `src/preload/index.ts` (ajout namespace `export`) | Preload | Expose `export.saveWav` typé ; type ajouté à `SideseekApi`. |

## Détails de rendu

- **Durée** : `durationSec = lengthBars * 4 * (60 / bpm)` (4/4), + une **queue de fin**
  (`max(2s, reverbDecay)`) pour laisser mourir reverb/delay/release des voix. Le WAV final
  inclut cette queue.
- **Boucle** : `transport.loop = false` en offline — on rend **une passe complète** du
  morceau, indépendamment de la région de boucle d'édition (`song.loop`), qui n'est qu'un
  confort d'édition.
- **Câblage** : réplique fidèle de `applySong` — pistes drums (kick direct au master, les
  autres via `duck`), lead, lanes aux (rumble sidechainé, pad/fx directs), sends reverb/delay
  parallèles, sidechain sur trigger kick, params master (reverb decay/size, delay time/feedback,
  master level). **Pas de meters** (inutiles offline). **Pas de mute/solo** (rendu de toutes
  les lanes à leur `level`).
- **Scheduling** : réutilise `songStepEvents` / `songLeadEventAt` / `songAuxStepEvents` /
  `songAuxClipStart` — mêmes triggers que la lecture live, donc parité sonore.
- **Nom de fichier par défaut** : dérivé du nom du projet courant si dispo, sinon
  `sideseek-morceau.wav`.

## Gestion d'erreurs (visible, pas de retry silencieux)

- **Morceau vide** (aucune note sur aucune lane) → bouton désactivé + libellé « Rien à
  exporter » ; on ne lance pas le render.
- **Échec du render offline** (exception Tone) → message d'erreur inline, bouton réarmé.
- **`showSaveDialog` annulé** → retour silencieux à `idle` (annulation ≠ erreur).
- **Échec `fs.writeFile`** → handler renvoie `{ error: string }` (pattern des autres
  handlers) ; l'UI affiche le détail.

## Tests

- **Vitest `wav.test.ts`** : header RIFF correct (`RIFF`/`WAVE`/`fmt `/`data`, tailles,
  `audioFormat=1`, 2 canaux, 44100 Hz, 16 bits, byteRate/blockAlign) ; round-trip
  d'échantillons connus (float → int16 → float, tolérance quantification) ; entrelacement
  stéréo correct. Aucune dépendance à Tone.
- **Vitest `offline-render.test.ts`** : Tone mocké (même approche que `engine.test.ts`) —
  vérifie `durationSec` calculée, `loop=false`, `await reverb.ready` appelé avant le run,
  que toutes les catégories de lanes sont câblées (drums/lead/aux) et que mute/solo
  n'affectent pas le câblage. On ne teste pas le rendu sonore (hors scope = oreille WSLg).
- **Vitest `export-handler.test.ts`** : `dialog`/`fs` mockés → chemin heureux (writeFile
  appelé avec les bons octets), annulation (`canceled`), erreur d'écriture remontée.
- **Manuel (WSLg)** : composer un court morceau Tier 1, exporter, ouvrir le WAV hors app,
  vérifier durée attendue + contenu à l'oreille (parité avec la lecture live).

## Risques identifiés

1. **`Tone.Reverb` sous `Tone.Offline`** : l'IR de la reverb se génère via un render offline
   *interne* → il faut `await reverb.ready` (ou `await reverb.generate()`) **avant** de
   démarrer le transport, sinon reverb muette ou erreur de nested-offline. **Point de
   validation n°1.**
2. **Fidélité du câblage** : `Tone.Offline` repart d'un graphe vierge — toute lane oubliée
   dans la réplique de `applySong` (notamment les aux) est absente du rendu. Test de câblage
   + validation à l'oreille.
3. **Taille mémoire** : un morceau long en 44.1 kHz stéréo float32 tient largement en RAM ;
   pas de streaming nécessaire au vu des longueurs de morceaux visées.

## Hors scope

- Export MP3 / autres formats, choix de qualité/bitrate.
- Export du pattern seul de la sandbox (uniquement l'arrangement).
- Export MIDI / `.flp`, normalisation/limiteur de mastering, métadonnées ID3.
- Barre de progression fine du rendu (le rendu offline est rapide ; un simple état
  `rendering` suffit).
