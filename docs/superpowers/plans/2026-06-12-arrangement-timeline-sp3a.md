# SP3a — Outils & navigation de l'arrangement — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rendre fonctionnels les outils d'édition de la timeline — crayon (dessiner un clip), ciseaux (couper), main (défilement) — plus snap configurable (1/2/4 mesures), zoom, et création de région loop par glisser sur la règle.

**Architecture:** État d'édition transient (`tool`/`snapBars`/`zoom`) dans `ui-store`. La largeur de mesure devient dynamique (`barW = BAR_W * zoom`) lue via un sélecteur ; les composants `arrangement/` la consomment au lieu de la constante. Deux actions store pures nouvelles (`drawClip`, `splitClip`) + fabriques de clips vides, testées en TDD. Le snap s'applique côté UI avant commit ; le modèle de clip reste aligné à la mesure (entiers).

**Tech Stack:** TypeScript, Zustand (stores), Zod (schéma song), React + Tailwind (UI), Vitest.

> Spec : `docs/superpowers/specs/2026-06-12-arrangement-timeline-sp3a-design.md`. Issue #15.
> Commandes (WSL) : `wsl -e bash -lic 'cd ~/dev/sideseek && npm <cmd>'` — `typecheck`, `test`, `dev`.
> Test ciblé : `npx vitest run <chemin>`. Si `.git/index.lock` existe : `rm -f .git/index.lock`. CRLF = bénin.

---

## File Structure

| Fichier | Responsabilité | Action |
|---|---|---|
| `src/renderer/store/ui-store.ts` | + `tool`/`snapBars`/`zoom` + setters | Modifier |
| `src/renderer/store/ui-store.test.ts` | tests des nouveaux setters | Modifier |
| `src/renderer/arrangement/snap.ts` | helper `snapToGrid(bars, snapBars)` | Créer |
| `src/renderer/arrangement/snap.test.ts` | tests snap | Créer |
| `src/renderer/arrangement/useBarW.ts` | sélecteur `barW = BAR_W * zoom` | Créer |
| `src/shared/song-schema.ts` | + `makeEmptyDrumClip`/`makeEmptyLeadClip`/`makeAuxClip` (ajout ; `makeDefaultAuxClip` inchangé) | Modifier |
| `src/shared/song-schema.test.ts` | tests fabriques | Modifier |
| `src/renderer/arrangement/song-store.ts` | actions `drawClip`, `splitClip` | Modifier |
| `src/renderer/arrangement/song-store.test.ts` | tests des actions | Modifier |
| `src/renderer/arrangement/ArrangeToolbar.tsx` | activer outils, menu snap, slider zoom | Modifier |
| `src/renderer/arrangement/Lane.tsx` | comportement par `tool`, snap, `barW`, draw/cut | Modifier |
| `src/renderer/arrangement/Clip.tsx` | `barW` au lieu de `BAR_W` | Modifier |
| `src/renderer/arrangement/Ruler.tsx` | `barW` + drag loop / clic efface | Modifier |
| `src/renderer/arrangement/ArrangementView.tsx` | `barW`, défilement outil main | Modifier |

---

## Task 1: État UI — tool / snapBars / zoom

**Files:**
- Modify: `src/renderer/store/ui-store.ts`
- Test: `src/renderer/store/ui-store.test.ts`

- [ ] **Step 1: Failing tests** — ajouter à `ui-store.test.ts` :
```ts
describe('uiStore — édition arrangement', () => {
  beforeEach(() => useUiStore.setState({ tool: 'select', snapBars: 1, zoom: 1 }));
  it('défauts : select / snap 1 / zoom 1', () => {
    const s = useUiStore.getState();
    expect(s.tool).toBe('select');
    expect(s.snapBars).toBe(1);
    expect(s.zoom).toBe(1);
  });
  it('setTool / setSnapBars changent l’état', () => {
    useUiStore.getState().setTool('draw');
    useUiStore.getState().setSnapBars(4);
    expect(useUiStore.getState().tool).toBe('draw');
    expect(useUiStore.getState().snapBars).toBe(4);
  });
  it('setZoom clampe à [0.5, 2]', () => {
    useUiStore.getState().setZoom(5);
    expect(useUiStore.getState().zoom).toBe(2);
    useUiStore.getState().setZoom(0.1);
    expect(useUiStore.getState().zoom).toBe(0.5);
  });
});
```

- [ ] **Step 2: Run → FAIL** — `wsl -e bash -lic 'cd ~/dev/sideseek && npx vitest run src/renderer/store/ui-store.test.ts'`

- [ ] **Step 3: Implement** — réécrire `ui-store.ts` :
```ts
import { create } from 'zustand';

export type AppView = 'sandbox' | 'arrangement';
export type ArrangeTool = 'select' | 'draw' | 'cut' | 'hand';
export type SnapBars = 1 | 2 | 4;

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

interface UiState {
  view: AppView;
  tool: ArrangeTool;
  snapBars: SnapBars;
  zoom: number;
  setView: (v: AppView) => void;
  setTool: (t: ArrangeTool) => void;
  setSnapBars: (n: SnapBars) => void;
  setZoom: (z: number) => void;
}

export const useUiStore = create<UiState>((set) => ({
  view: 'sandbox',
  tool: 'select',
  snapBars: 1,
  zoom: 1,
  setView: (view) => set({ view }),
  setTool: (tool) => set({ tool }),
  setSnapBars: (snapBars) => set({ snapBars }),
  setZoom: (zoom) => set({ zoom: clamp(zoom, 0.5, 2) }),
}));
```

- [ ] **Step 4: Run → PASS + typecheck** — `wsl -e bash -lic 'cd ~/dev/sideseek && npx vitest run src/renderer/store/ui-store.test.ts && npm run typecheck'`

- [ ] **Step 5: Commit**
```bash
wsl -e bash -lic 'cd ~/dev/sideseek && git add src/renderer/store/ui-store.ts src/renderer/store/ui-store.test.ts && git commit -m ":sparkles: ui-store — outil/snap/zoom de l'\''arrangement (#15)

Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>"'
```

---

## Task 2: Helper snap + sélecteur barW

**Files:**
- Create: `src/renderer/arrangement/snap.ts`, `src/renderer/arrangement/snap.test.ts`, `src/renderer/arrangement/useBarW.ts`

- [ ] **Step 1: Failing test** — `snap.test.ts` :
```ts
import { describe, it, expect } from 'vitest';
import { snapToGrid } from './snap';

describe('snapToGrid', () => {
  it('snap 1 = arrondi à la mesure', () => {
    expect(snapToGrid(2.4, 1)).toBe(2);
    expect(snapToGrid(2.6, 1)).toBe(3);
  });
  it('snap 2 = multiples de 2 mesures', () => {
    expect(snapToGrid(3, 2)).toBe(4);
    expect(snapToGrid(2.9, 2)).toBe(2);
  });
  it('snap 4 = multiples de 4 mesures', () => {
    expect(snapToGrid(5, 4)).toBe(4);
    expect(snapToGrid(7, 4)).toBe(8);
  });
});
```

- [ ] **Step 2: Run → FAIL** — `wsl -e bash -lic 'cd ~/dev/sideseek && npx vitest run src/renderer/arrangement/snap.test.ts'`

- [ ] **Step 3: Implement** — `snap.ts` :
```ts
// Arrondit un nombre de mesures au multiple de `snapBars` le plus proche (snap configurable, #15).
export function snapToGrid(bars: number, snapBars: number): number {
  return Math.round(bars / snapBars) * snapBars;
}
```
puis `useBarW.ts` :
```ts
import { useUiStore } from '../store/ui-store';
import { BAR_W } from './constants';

// Largeur de mesure effective en px (zoom appliqué). Le modèle reste en mesures ; seul le rendu varie.
export const useBarW = () => useUiStore((s) => BAR_W * s.zoom);

// Variante hors React (handlers d'événements) : lit le zoom courant.
export const currentBarW = () => BAR_W * useUiStore.getState().zoom;
```

- [ ] **Step 4: Run → PASS + typecheck** — `wsl -e bash -lic 'cd ~/dev/sideseek && npx vitest run src/renderer/arrangement/snap.test.ts && npm run typecheck'`

- [ ] **Step 5: Commit**
```bash
wsl -e bash -lic 'cd ~/dev/sideseek && git add src/renderer/arrangement/snap.ts src/renderer/arrangement/snap.test.ts src/renderer/arrangement/useBarW.ts && git commit -m ":sparkles: arrangement — helper snap + sélecteur barW (zoom) (#15)

Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>"'
```

---

## Task 3: Fabriques de clips (vide drum/lead + aux longueur-aware)

**Files:**
- Modify: `src/shared/song-schema.ts`
- Test: `src/shared/song-schema.test.ts`

Lire d'abord la fin de `song-schema.ts` (présence de `makeDefaultAuxClip`, `STEPS_PER_BAR`, `minorTriad`, `makeDefaultAuxLanes`, types `Clip`/`LeadClip`/`AuxClip`/`AuxKind`).

- [ ] **Step 1: Failing tests** — ajouter à `song-schema.test.ts` :
```ts
import { makeEmptyDrumClip, makeEmptyLeadClip, makeAuxClip, makeEmptySong } from './song-schema';

describe('fabriques de clips (SP3a)', () => {
  it('makeEmptyDrumClip : steps/velocities de longueur len*16, tous éteints', () => {
    const c = makeEmptyDrumClip(3, 2);
    expect(c.startBar).toBe(3);
    expect(c.lengthBars).toBe(2);
    expect(c.steps).toHaveLength(32);
    expect(c.steps.every((s) => s === false)).toBe(true);
    expect(c.velocities).toHaveLength(32);
  });
  it('makeEmptyLeadClip : notes vides de longueur len*16', () => {
    const c = makeEmptyLeadClip(0, 1);
    expect(c.notes).toHaveLength(16);
    expect(c.notes.every((n) => n.length === 0)).toBe(true);
    expect(c.velocities).toHaveLength(16);
  });
  it('makeAuxClip rumble : steps vides de len*16', () => {
    const c = makeAuxClip('rumble', 0, 2, makeEmptySong()) as { steps: boolean[] };
    expect(c.steps).toHaveLength(32);
  });
  it('makeAuxClip pad : accord mineur sur la racine du lead, longueur donnée', () => {
    const c = makeAuxClip('pad', 1, 4, makeEmptySong()) as { lengthBars: number; chord: string[] };
    expect(c.lengthBars).toBe(4);
    expect(c.chord).toEqual(['C3', 'D#3', 'G3']);
  });
  it('makeAuxClip fx : riser de la longueur donnée', () => {
    const c = makeAuxClip('fx', 0, 3, makeEmptySong()) as { lengthBars: number; fxKind: string };
    expect(c).toMatchObject({ lengthBars: 3, fxKind: 'riser' });
  });
});
```

- [ ] **Step 2: Run → FAIL** — `wsl -e bash -lic 'cd ~/dev/sideseek && npx vitest run src/shared/song-schema.test.ts'`

- [ ] **Step 3: Implement** — dans `song-schema.ts`, AJOUTER (après `makeDefaultAuxClip`) les 3 fabriques ci-dessous, sans toucher `makeDefaultAuxClip` :
```ts
export function makeEmptyDrumClip(startBar: number, lengthBars: number): Clip {
  const n = lengthBars * STEPS_PER_BAR;
  return { startBar, lengthBars, steps: Array(n).fill(false) as boolean[], velocities: Array(n).fill(0.8) as number[] };
}

export function makeEmptyLeadClip(startBar: number, lengthBars: number): LeadClip {
  const n = lengthBars * STEPS_PER_BAR;
  return { startBar, lengthBars, notes: Array.from({ length: n }, () => [] as string[]), velocities: Array(n).fill(0.8) as number[] };
}

import type { RootName } from './scales';

// Clip aux de longueur arbitraire : rumble = steps vides ; pad = accord (clé du lead) ; fx = riser.
export function makeAuxClip(kind: AuxKind, startBar: number, lengthBars: number, song: Song): AuxClip {
  if (kind === 'rumble') {
    const n = lengthBars * STEPS_PER_BAR;
    return { startBar, lengthBars, steps: Array(n).fill(false) as boolean[], velocities: Array(n).fill(0.8) as number[] };
  }
  if (kind === 'pad') {
    const root = (song.lead?.key.root ?? 'C') as RootName;
    return { startBar, lengthBars, chord: minorTriad(root) };
  }
  return { startBar, lengthBars, fxKind: 'riser' };
}
```
**Important : ne PAS modifier `makeDefaultAuxClip`.** Les deux coexistent volontairement —
`makeDefaultAuxClip` (double-clic SP2) garde son rumble par défaut en **roll** (un test SP2
l'assert) ; `makeAuxClip` (crayon SP3a) crée un rumble **vide**. Ce sont deux affordances distinctes.
> Si `RootName` est déjà importé dans le fichier, ne pas ré-importer ; sinon l'ajouter à l'import existant `./scales`.

- [ ] **Step 4: Run → PASS + suite complète + typecheck**
`wsl -e bash -lic 'cd ~/dev/sideseek && npx vitest run src/shared/song-schema.test.ts && npm run typecheck'`

- [ ] **Step 5: Commit**
```bash
wsl -e bash -lic 'cd ~/dev/sideseek && git add src/shared/song-schema.ts src/shared/song-schema.test.ts && git commit -m ":sparkles: song-schema — fabriques de clips vides (drum/lead) + aux longueur-aware (#15)

Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>"'
```

---

## Task 4: Actions store `drawClip` et `splitClip`

**Files:**
- Modify: `src/renderer/arrangement/song-store.ts`
- Test: `src/renderer/arrangement/song-store.test.ts`

Lire d'abord `song-store.ts` (helpers `readClips`/`writeClips`/`overlaps`/`clamp`, `isAux`, `LaneRef`, et les imports depuis `song-schema`).

- [ ] **Step 1: Failing tests** — ajouter à `song-store.test.ts` :
```ts
import { useSongStore } from './song-store';

describe('drawClip (crayon)', () => {
  beforeEach(() => useSongStore.getState().reset());
  it('dessine un clip vide sur une lane drum', () => {
    useSongStore.getState().drawClip(0, 2, 2);
    const clip = useSongStore.getState().song.lanes[0].clips[0];
    expect(clip.startBar).toBe(2);
    expect(clip.lengthBars).toBe(2);
    expect(clip.steps.every((s) => s === false)).toBe(true);
  });
  it('dessine un clip pad (accord) sur une lane aux', () => {
    useSongStore.getState().drawClip({ aux: 1 }, 0, 4);
    const clip = useSongStore.getState().song.aux[1].clips[0] as { chord: string[]; lengthBars: number };
    expect(clip.lengthBars).toBe(4);
    expect(clip.chord).toEqual(['C3', 'D#3', 'G3']);
  });
  it('refuse le chevauchement', () => {
    const s = useSongStore.getState();
    s.drawClip(0, 0, 2);
    s.drawClip(0, 1, 2); // chevauche → no-op
    expect(useSongStore.getState().song.lanes[0].clips).toHaveLength(1);
  });
});

describe('splitClip (ciseaux)', () => {
  beforeEach(() => useSongStore.getState().reset());
  it('coupe un clip drum de 2 mesures à la mesure 1 → deux clips de 1 mesure', () => {
    const s = useSongStore.getState();
    s.drawClip(0, 0, 2); // clip [0,2)
    s.splitClip(0, 0, 1); // coupe à la mesure 1
    const clips = useSongStore.getState().song.lanes[0].clips;
    expect(clips).toHaveLength(2);
    expect(clips.map((c) => [c.startBar, c.lengthBars])).toEqual([[0, 1], [1, 1]]);
    expect(clips[0].steps).toHaveLength(16);
    expect(clips[1].steps).toHaveLength(16);
  });
  it('no-op si la coupe n’est pas strictement à l’intérieur', () => {
    const s = useSongStore.getState();
    s.drawClip(0, 0, 2);
    s.splitClip(0, 0, 0); // au bord → no-op
    expect(useSongStore.getState().song.lanes[0].clips).toHaveLength(1);
  });
  it('coupe un clip pad : accord dupliqué dans les deux moitiés', () => {
    const s = useSongStore.getState();
    s.drawClip({ aux: 1 }, 0, 2);
    s.splitClip({ aux: 1 }, 0, 1);
    const clips = useSongStore.getState().song.aux[1].clips as { chord: string[] }[];
    expect(clips).toHaveLength(2);
    expect(clips[0].chord).toEqual(['C3', 'D#3', 'G3']);
    expect(clips[1].chord).toEqual(['C3', 'D#3', 'G3']);
  });
});
```

- [ ] **Step 2: Run → FAIL** — `wsl -e bash -lic 'cd ~/dev/sideseek && npx vitest run src/renderer/arrangement/song-store.test.ts'`

- [ ] **Step 3: Implement** — dans `song-store.ts` :
Ajouter aux imports : `makeEmptyDrumClip, makeEmptyLeadClip, makeAuxClip` (depuis `../../shared/song-schema`).
Déclarer dans l'interface `SongState` :
```ts
  drawClip: (lane: LaneRef, startBar: number, lengthBars: number) => void;
  splitClip: (lane: LaneRef, index: number, atBar: number) => void;
```
Ajouter un helper module-level (près de `resizeClipContent`) pour couper le contenu :
```ts
// Sépare le contenu d'un clip à la frontière de pas `cut` (local), en deux clips adjacents.
function splitClipContent(
  clip: { startBar: number; lengthBars: number; steps?: boolean[]; velocities?: number[]; notes?: string[][]; chord?: string[]; fxKind?: string },
  atBar: number,
): [unknown, unknown] {
  const leftLen = atBar - clip.startBar;
  const rightLen = clip.startBar + clip.lengthBars - atBar;
  const cut = leftLen * STEPS_PER_BAR;
  const baseL = { ...clip, startBar: clip.startBar, lengthBars: leftLen };
  const baseR = { ...clip, startBar: atBar, lengthBars: rightLen };
  if (clip.steps) {
    return [
      { ...baseL, steps: clip.steps.slice(0, cut), velocities: clip.velocities!.slice(0, cut) },
      { ...baseR, steps: clip.steps.slice(cut), velocities: clip.velocities!.slice(cut) },
    ];
  }
  if (clip.notes) {
    return [
      { ...baseL, notes: clip.notes.slice(0, cut), velocities: clip.velocities!.slice(0, cut) },
      { ...baseR, notes: clip.notes.slice(cut), velocities: clip.velocities!.slice(cut) },
    ];
  }
  return [baseL, baseR]; // pad (chord) / fx (fxKind) : dupliqués (champs copiés par le spread)
}
```
Ajouter les actions (après `resizeClip`) :
```ts
  drawClip: (lane, startBar, lengthBars) =>
    set((s) => {
      const len = Math.max(1, Math.round(lengthBars));
      const start = clamp(Math.round(startBar), 0, s.song.lengthBars - len);
      const clips = readClips(s.song, lane);
      if (overlaps(clips, start, len, -1)) return {};
      let clip: unknown;
      if (isAux(lane)) {
        const k = s.song.aux[lane.aux]?.kind;
        if (!k) return {};
        clip = makeAuxClip(k, start, len, s.song);
      } else if (lane === 'lead') {
        if (!s.song.lead) return {};
        clip = makeEmptyLeadClip(start, len);
      } else {
        clip = makeEmptyDrumClip(start, len);
      }
      return { song: writeClips(s.song, lane, [...clips, clip] as typeof clips) };
    }),

  splitClip: (lane, index, atBar) =>
    set((s) => {
      const clips = readClips(s.song, lane);
      const clip = clips[index] as Parameters<typeof splitClipContent>[0] | undefined;
      if (!clip) return {};
      const cut = Math.round(atBar);
      if (cut <= clip.startBar || cut >= clip.startBar + clip.lengthBars) return {}; // strictement à l'intérieur
      const [left, right] = splitClipContent(clip, cut);
      const next = clips.flatMap((c, i) => (i === index ? [left, right] : [c]));
      return { song: writeClips(s.song, lane, next as typeof clips), selectedClip: null };
    }),
```

- [ ] **Step 4: Run → PASS + suite complète + typecheck**
`wsl -e bash -lic 'cd ~/dev/sideseek && npx vitest run && npm run typecheck'`

- [ ] **Step 5: Commit**
```bash
wsl -e bash -lic 'cd ~/dev/sideseek && git add src/renderer/arrangement/song-store.ts src/renderer/arrangement/song-store.test.ts && git commit -m ":sparkles: song-store — actions drawClip (crayon) et splitClip (ciseaux) (#15)

Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>"'
```

---

## Task 5: Zoom — largeur de mesure dynamique dans le rendu

**Files:**
- Modify: `Clip.tsx`, `Ruler.tsx`, `ArrangementView.tsx`, `Lane.tsx` (rendu uniquement), `ArrangeToolbar.tsx` (contrôles zoom)

Objectif : remplacer l'usage de la constante `BAR_W` par la valeur dynamique `barW` (= `BAR_W * zoom`) dans le RENDU. (Le calcul du drag dans `Lane` est traité en Task 6.) Pas de TDD unitaire (rendu/visuel) → **validation navigateur**.

- [ ] **Step 1: `Clip.tsx`** — `Clip` prend la largeur en prop plutôt que d'importer `BAR_W`. Ajouter `barW: number` aux props partagées et remplacer les deux usages :
```ts
// dans SharedClipProps : barW: number;
// dans le composant :
const left = clip.startBar * barW;
const width = clip.lengthBars * barW;
```
Mettre à jour les appels `<Clip ... />` dans `Lane.tsx` pour passer `barW={barW}` (barW obtenu via `useBarW()` dans Lane).

- [ ] **Step 2: `Ruler.tsx`** — remplacer `import { BAR_W, RULER_H }` par `RULER_H` seul + `useBarW`, et utiliser `barW` pour `width`, `left`, et la largeur des cases de mesure :
```ts
import { useBarW } from './useBarW';
const barW = useBarW();
// width: barW * bars ; left: b * barW ; width des cases: barW ; loop: left/width via barW
```

- [ ] **Step 3: `ArrangementView.tsx` (`ArrangeZone`)** — `tlW = barW * lengthBars` ; position playhead `left: HEADER_W + playheadBar * barW` ; `gridTemplateColumns` et `width` via `barW`. `HEADER_W` inchangé. Utiliser `useBarW()`.

- [ ] **Step 4: `Lane.tsx` (rendu)** — `const barW = useBarW();` ; `LaneGrid` reçoit `barW` (lignes de mesure à `(b+1)*barW`, loop via `barW`) ; passer `barW` à chaque `<Clip>`. (Les handlers de drag liront `currentBarW()` en Task 6.)

- [ ] **Step 5: `ArrangeToolbar.tsx` — contrôles zoom fonctionnels** — remplacer le bloc zoom visuel par des contrôles liés à `useUiStore` :
```tsx
import { useUiStore } from '../store/ui-store';
// ...
const zoom = useUiStore((s) => s.zoom);
const setZoom = useUiStore((s) => s.setZoom);
// boutons : onClick={() => setZoom(zoom - 0.25)} / setZoom(zoom + 0.25)
// slider : <input type="range" min={0.5} max={2} step={0.25} value={zoom}
//            onChange={(e) => setZoom(Number(e.target.value))} aria-label="Zoom" />
// la pastille de position du slider peut être remplacée par l'input range stylé sobrement (thème sombre).
```

- [ ] **Step 6: typecheck + suite** — `wsl -e bash -lic 'cd ~/dev/sideseek && npm run typecheck && npx vitest run'`
Expected : vert (les tests existants n'asserttent pas la largeur px ; vérifier qu'aucun n'importe `BAR_W` de façon cassée).

- [ ] **Step 7: Validation navigateur** — dev server, onglet Arrangement : bouger le slider/±zoom → la largeur des mesures change (clips, règle, playhead cohérents). Pas d'erreur console.

- [ ] **Step 8: Commit**
```bash
wsl -e bash -lic 'cd ~/dev/sideseek && git add -A && git commit -m ":sparkles: arrangement — zoom fonctionnel (largeur de mesure dynamique) (#15)

Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>"'
```

---

## Task 6: Outils (crayon/ciseaux/main) + snap appliqué + région loop

**Files:**
- Modify: `ArrangeToolbar.tsx` (activer outils + menu snap), `Lane.tsx` (comportement par tool + snap), `ArrangementView.tsx` (défilement main), `Ruler.tsx` (drag loop)

Pas de TDD unitaire (interactions souris) → **validation navigateur** (les actions sous-jacentes `drawClip`/`splitClip`/`moveClip`/`resizeClip`/snap sont déjà testées).

- [ ] **Step 1: Toolbar — activer les outils + menu snap**
Dans `ArrangeToolbar.tsx`, lier les `ToolBtn` à `useUiStore` :
```tsx
const tool = useUiStore((s) => s.tool);
const setTool = useUiStore((s) => s.setTool);
// chaque ToolBtn : active={tool === 'select'|'draw'|'cut'|'hand'} onClick={() => setTool(...)} (retirer disabled)
```
`ToolBtn` doit accepter `onClick`. Menu snap : remplacer le bouton snap statique par un cycle 1→2→4 :
```tsx
const snapBars = useUiStore((s) => s.snapBars);
const setSnapBars = useUiStore((s) => s.setSnapBars);
const cycleSnap = () => setSnapBars(snapBars === 1 ? 2 : snapBars === 2 ? 4 : 1);
// libellé : `${snapBars} mes.` ; onClick={cycleSnap}
```

- [ ] **Step 2: `Lane.tsx` — comportement selon l'outil**
Lire `const tool = useUiStore((s) => s.tool);` et `const snapBars = useUiStore((s) => s.snapBars);`.
- Sur le **clic d'un clip** (`onMouseDown` du `Clip`) :
  - `tool === 'cut'` → `useSongStore.getState().splitClip(ref, i, barAtClientX(e))` (voir helper ci-dessous), pas de drag.
  - `tool === 'select'` ou `'draw'` → comportement actuel (select + move). (En `draw`, cliquer un clip le sélectionne ; dessiner se fait sur le vide.)
  - `tool === 'hand'` → ne rien faire (le drag de la zone gère le scroll).
- Sur le **mousedown du fond de lane** (zone vide) en `tool === 'draw'` → démarrer un tracé : enregistrer `startBar = barAtClientX`, suivre la souris, à la relâche `drawClip(ref, min, lengthSnapée)`.
- Helper de conversion (en px→mesure, zoom courant) :
```ts
import { currentBarW } from './useBarW';
import { snapToGrid } from './snap';
// mesure (float) sous le curseur, relative au début de la lane :
const barAtClientX = (e: React.MouseEvent | MouseEvent, rectLeft: number) => (e.clientX - rectLeft) / currentBarW();
```
- Appliquer le **snap** : dans `begin` (move/resize, Task #17/#18 existant) remplacer `Math.round((ev.clientX - startX) / BAR_W)` par `snapToGrid((ev.clientX - startX) / currentBarW(), snapBars)` (delta en mesures snappé). Pour le **draw**, snapper `startBar` et `lengthBars` via `snapToGrid(..., snapBars)` avec un minimum de 1 mesure.
> Note : `Lane` importe encore `BAR_W` ; remplacer par `currentBarW()` dans les handlers et `useBarW()` au rendu (cohérent Task 5).

- [ ] **Step 3: Dessin (draw) dans `Lane.tsx`**
Ajouter un handler `onMouseDown` sur le `div` racine de la lane (le fond) qui, si `tool === 'draw'` et que la cible est le fond (pas un clip), démarre un tracé :
```ts
const onLaneMouseDown = (e: React.MouseEvent) => {
  if (tool !== 'draw' || e.target !== e.currentTarget) return; // seulement le fond
  const rect = e.currentTarget.getBoundingClientRect();
  const startBar = Math.floor(barAtClientX(e, rect.left));
  const onUp = (ev: MouseEvent) => {
    window.removeEventListener('mouseup', onUp);
    const endBar = barAtClientX(ev, rect.left);
    const a = Math.min(startBar, endBar), b = Math.max(startBar, endBar);
    const start = snapToGrid(a, snapBars);
    const len = Math.max(1, snapToGrid(b - a, snapBars) || 1);
    useSongStore.getState().drawClip(ref, start, len);
  };
  window.addEventListener('mouseup', onUp);
};
```
(Brancher `onMouseDown={onLaneMouseDown}` sur le `div` racine ; il coexiste avec `onDoubleClick` aux.)

- [ ] **Step 4: Outil main (scroll) dans `ArrangementView.tsx`**
Dans `ArrangeZone`, si `tool === 'hand'`, un drag sur la zone ajuste `scrollLeft` :
```tsx
const tool = useUiStore((s) => s.tool);
const onMouseDown = (e: React.MouseEvent) => {
  if (tool !== 'hand') return;
  const el = e.currentTarget as HTMLDivElement;
  const startX = e.clientX, startScroll = el.scrollLeft;
  const onMove = (ev: MouseEvent) => { el.scrollLeft = startScroll - (ev.clientX - startX); };
  const onUp = () => { window.removeEventListener('mousemove', onMove); window.removeEventListener('mouseup', onUp); };
  window.addEventListener('mousemove', onMove); window.addEventListener('mouseup', onUp);
};
// sur le div .overflow-auto : onMouseDown={onMouseDown} + className conditionnelle cursor-grab quand tool==='hand'
```

- [ ] **Step 5: Région loop par drag sur `Ruler.tsx`**
```tsx
import { snapToGrid } from './snap';
import { currentBarW } from './useBarW';
const setLoop = useSongStore((s) => s.setLoop);
const onMouseDown = (e: React.MouseEvent) => {
  const rect = e.currentTarget.getBoundingClientRect();
  const startBar = Math.round((e.clientX - rect.left) / currentBarW());
  let moved = false;
  const onMove = (ev: MouseEvent) => {
    moved = true;
    const cur = Math.round((ev.clientX - rect.left) / currentBarW());
    const start = Math.max(0, Math.min(startBar, cur));
    const end = Math.min(bars, Math.max(startBar, cur));
    if (end > start) setLoop({ start, end });
  };
  const onUp = () => {
    window.removeEventListener('mousemove', onMove); window.removeEventListener('mouseup', onUp);
    if (!moved) setLoop(null); // clic simple = efface
  };
  window.addEventListener('mousemove', onMove); window.addEventListener('mouseup', onUp);
};
// brancher onMouseDown sur le div racine de la Ruler ; curseur ew-resize
```

- [ ] **Step 6: typecheck + suite** — `wsl -e bash -lic 'cd ~/dev/sideseek && npm run typecheck && npx vitest run'`

- [ ] **Step 7: Validation navigateur** — dev server, Arrangement :
  - Sélectionner chaque outil → surbrillance acide sur l'actif.
  - Crayon : glisser sur le fond d'une lane → crée un clip ; sur aux pad → clip accord.
  - Ciseaux : cliquer un clip de 2 mesures → deux clips.
  - Main : glisser la zone → défile horizontalement.
  - Snap : passer à « 2 mes. » → les déplacements sautent de 2 mesures.
  - Drag sur la règle → crée une région loop (chip « Loop n–m ») ; clic simple → efface.
  - Console propre (hors bridges attendus).

- [ ] **Step 8: Commit**
```bash
wsl -e bash -lic 'cd ~/dev/sideseek && git add -A && git commit -m ":sparkles: arrangement — outils crayon/ciseaux/main + snap configurable + loop par drag (#15)

Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>"'
```

---

## Notes d'exécution

- **TDD** sur le déterministe (ui-store, snap, fabriques de clips, drawClip/splitClip). Les interactions souris (outils, zoom, loop-drag) sont validées **au navigateur** (chrome-devtools), les actions sous-jacentes étant déjà couvertes par les tests.
- **YAGNI** : pas de résolution sous-mesure (clips restent en mesures entières) ; pas d'éditeur de contenu (SP3b).
- **Sécurité** : aucune (UI renderer pure).
- Travailler sur une branche dédiée `feat/arrangement-sp3a`.
