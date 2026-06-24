# Polish de l'éditeur de clip — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Enrichir l'éditeur de clip de l'arrangement (`ClipEditor.tsx`) avec l'édition de vélocité, l'audition au clic, des helpers (Clear / Fill / Copy / Paste) et un playhead pendant la lecture.

**Architecture:** Tout vit dans le renderer autour de `src/renderer/arrangement/`. Les actions de mutation sont ajoutées au `song-store` (Zustand) en miroir des setters existants (`setClipStep`, `setClipNote`). Un composant `VelocityLane` réutilisable est branché dans `ClipEditor` pour drums et lead. L'audition réutilise `engine.audition`/`auditionLead` (exposés par `useAudioEngine`, montés une seule fois dans `App.tsx`, props threadées jusqu'à `ClipEditor`). Le playhead réutilise `playheadBar` + `isPlaying` + `view`. **Aucun changement de schéma** : `velocities[]` existe déjà.

**Tech Stack:** React + TypeScript, Zustand, Zod (schéma figé), Tone.js (audition existante), Vitest + @testing-library/react.

## Global Constraints

- **Toolchain WSL** : toute commande node/npm/vitest passe par WSL — `wsl -e bash -lic 'cd ~/dev/sideseek && <cmd>'`. npm/node Windows échouent sur le chemin UNC.
- **Périmètre clips** : drums (lanes `0..3`), lead, et rumble (`{ aux: 0 }`) — les clips à `steps`/`notes`+`velocities`. Pad (`{ aux: 1 }`) et fx (`{ aux: 2 }`) sont **hors périmètre** (pas de steps) et ne sont pas modifiés.
- **Vélocité** : toujours clampée `[0, 1]` avant écriture (protège `ClipSchema`/`LeadClipSchema` qui valident `z.number().min(0).max(1)`).
- **Type cible** : `LaneRef = number | 'lead' | { aux: number }`, déjà exporté de `song-store.ts`.
- **No-op défensif** : toute nouvelle action store ne fait rien (`return {}`) si le clip est introuvable ou d'un type sans le champ visé — cohérent avec `setClipStep`/`setClipNote`.
- **Pas de régression** : les props ajoutées aux composants existants (`StepCell.velocity`, `ArrangementView`/`ClipEditor` audition) sont **optionnelles** ; sans elles, comportement identique.
- **Thème** : un seul accent néon (ACID), pas d'emoji décoratif (cf. CLAUDE.md).

---

### Task 1: Store — `setClipVelocity`

**Files:**
- Modify: `src/renderer/arrangement/song-store.ts` (interface `SongState` ~ligne 43 ; implémentation après `setClipStep` ~ligne 351)
- Test: `src/renderer/arrangement/song-store.test.ts`

**Interfaces:**
- Consumes: `readClips(song, lane)`, `writeClips(song, lane, clips)`, `clamp(v, lo, hi)` (déjà dans le module) ; type `LaneRef`.
- Produces: `setClipVelocity(lane: LaneRef, index: number, step: number, v: number): void` — écrit `velocities[step]` (clampé `[0,1]`) du clip ciblé ; no-op si le clip n'a pas de `velocities` (pad/fx) ou si `step` hors bornes.

- [ ] **Step 1: Write the failing test**

Ajouter dans `song-store.test.ts` (dans le `describe('songStore', …)`) :

```ts
it('setClipVelocity écrit la vélocité clampée du step ciblé (drum)', () => {
  const s = useSongStore.getState();
  s.drawClip(0, 0, 1); // clip kick 1 mesure → 16 steps, vélocités à 0.8
  s.setClipVelocity(0, 0, 3, 0.42);
  const clip = useSongStore.getState().song.lanes[0].clips[0];
  expect(clip.velocities[3]).toBeCloseTo(0.42);
  expect(clip.velocities[0]).toBeCloseTo(0.8); // les autres inchangés
});

it('setClipVelocity clampe hors [0,1] et reste un song Zod-valide', () => {
  const s = useSongStore.getState();
  s.drawClip(0, 0, 1);
  s.setClipVelocity(0, 0, 0, 5);
  s.setClipVelocity(0, 0, 1, -2);
  const clip = useSongStore.getState().song.lanes[0].clips[0];
  expect(clip.velocities[0]).toBe(1);
  expect(clip.velocities[1]).toBe(0);
  expect(SongSchema.safeParse(useSongStore.getState().song).success).toBe(true);
});

it('setClipVelocity est un no-op sur un clip sans velocities (fx) et hors bornes', () => {
  const s = useSongStore.getState();
  s.drawClip({ aux: 2 }, 0, 2); // fx : pas de velocities
  expect(() => s.setClipVelocity({ aux: 2 }, 0, 0, 0.5)).not.toThrow();
  s.drawClip(0, 0, 1);
  s.setClipVelocity(0, 0, 99, 0.5); // step hors bornes
  expect(SongSchema.safeParse(useSongStore.getState().song).success).toBe(true);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `wsl -e bash -lic 'cd ~/dev/sideseek && npx vitest run src/renderer/arrangement/song-store.test.ts -t setClipVelocity'`
Expected: FAIL — `setClipVelocity is not a function`.

- [ ] **Step 3: Add the action to the interface**

Dans l'interface `SongState`, sous la ligne `setClipStep: (...) => void;` :

```ts
  setClipVelocity: (lane: LaneRef, index: number, step: number, v: number) => void;
```

- [ ] **Step 4: Implement the action**

Dans le `create<SongState>(...)`, juste après l'implémentation de `setClipStep` :

```ts
  setClipVelocity: (lane, index, step, v) =>
    set((s) => {
      const clips = readClips(s.song, lane);
      const clip = clips[index] as { velocities?: number[] } | undefined;
      if (!clip?.velocities || step < 0 || step >= clip.velocities.length) return {};
      const velocities = clip.velocities.map((x, i) => (i === step ? clamp(v, 0, 1) : x));
      const next = clips.map((c, i) => (i === index ? { ...c, velocities } : c));
      return { song: writeClips(s.song, lane, next as typeof clips) };
    }),
```

- [ ] **Step 5: Run tests to verify they pass**

Run: `wsl -e bash -lic 'cd ~/dev/sideseek && npx vitest run src/renderer/arrangement/song-store.test.ts -t setClipVelocity'`
Expected: PASS (3 tests).

- [ ] **Step 6: Commit**

```bash
wsl -e bash -lic 'cd ~/dev/sideseek && git add src/renderer/arrangement/song-store.ts src/renderer/arrangement/song-store.test.ts && git commit -m ":sparkles: song-store : setClipVelocity (édition de vélocité par step) (#4)"'
```

---

### Task 2: Store — `clearClip` + `fillClipEveryN`

**Files:**
- Modify: `src/renderer/arrangement/song-store.ts`
- Test: `src/renderer/arrangement/song-store.test.ts`

**Interfaces:**
- Consumes: `readClips`, `writeClips`, `LaneRef`.
- Produces:
  - `clearClip(lane: LaneRef, index: number): void` — remet `steps` à `false` (clip drum/rumble) **ou** vide chaque cellule de `notes` (clip lead). Vélocités conservées. No-op pour pad/fx.
  - `fillClipEveryN(lane: LaneRef, index: number, n: number): void` — clip à `steps` : active 1 step sur `n` (indices `i % n === 0`), désactive les autres. No-op pour lead/pad/fx ou si `n < 1`.

- [ ] **Step 1: Write the failing test**

```ts
it('clearClip éteint tous les steps d’un clip drum (vélocités conservées)', () => {
  const s = useSongStore.getState();
  s.drawClip(0, 0, 1);
  s.setClipStep(0, 0, 0, true);
  s.setClipStep(0, 0, 4, true);
  s.clearClip(0, 0);
  const clip = useSongStore.getState().song.lanes[0].clips[0];
  expect(clip.steps.every((x) => x === false)).toBe(true);
  expect(clip.velocities).toHaveLength(16);
  expect(SongSchema.safeParse(useSongStore.getState().song).success).toBe(true);
});

it('clearClip vide les notes d’un clip lead', () => {
  const s = useSongStore.getState();
  s.drawClip('lead', 0, 1);
  s.setClipNote('lead', 0, 0, 'C3', true);
  s.clearClip('lead', 0);
  const clip = useSongStore.getState().song.lead!.clips[0];
  expect(clip.notes.every((cell) => cell.length === 0)).toBe(true);
});

it('fillClipEveryN active 1 step sur 4 (kick four-on-the-floor)', () => {
  const s = useSongStore.getState();
  s.drawClip(0, 0, 1);
  s.fillClipEveryN(0, 0, 4);
  const clip = useSongStore.getState().song.lanes[0].clips[0];
  expect(clip.steps.map((on, i) => (on ? i : -1)).filter((i) => i >= 0)).toEqual([0, 4, 8, 12]);
});

it('fillClipEveryN est un no-op sur un clip lead', () => {
  const s = useSongStore.getState();
  s.drawClip('lead', 0, 1);
  expect(() => s.fillClipEveryN('lead', 0, 4)).not.toThrow();
  expect(useSongStore.getState().song.lead!.clips[0].notes.every((c) => c.length === 0)).toBe(true);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `wsl -e bash -lic 'cd ~/dev/sideseek && npx vitest run src/renderer/arrangement/song-store.test.ts -t "clearClip|fillClipEveryN"'`
Expected: FAIL — `clearClip is not a function`.

- [ ] **Step 3: Add to the interface**

Sous `setClipVelocity` dans l'interface `SongState` :

```ts
  clearClip: (lane: LaneRef, index: number) => void;
  fillClipEveryN: (lane: LaneRef, index: number, n: number) => void;
```

- [ ] **Step 4: Implement the actions**

Après `setClipVelocity` dans le `create(...)` :

```ts
  clearClip: (lane, index) =>
    set((s) => {
      const clips = readClips(s.song, lane);
      const clip = clips[index] as { steps?: boolean[]; notes?: string[][] } | undefined;
      if (!clip) return {};
      let patch: object | null = null;
      if (clip.steps) patch = { steps: clip.steps.map(() => false) };
      else if (clip.notes) patch = { notes: clip.notes.map(() => [] as string[]) };
      if (!patch) return {}; // pad/fx : rien à vider
      const next = clips.map((c, i) => (i === index ? { ...c, ...patch } : c));
      return { song: writeClips(s.song, lane, next as typeof clips) };
    }),

  fillClipEveryN: (lane, index, n) =>
    set((s) => {
      if (n < 1) return {};
      const clips = readClips(s.song, lane);
      const clip = clips[index] as { steps?: boolean[] } | undefined;
      if (!clip?.steps) return {}; // lead/pad/fx : pas de steps à remplir
      const steps = clip.steps.map((_, i) => i % n === 0);
      const next = clips.map((c, i) => (i === index ? { ...c, steps } : c));
      return { song: writeClips(s.song, lane, next as typeof clips) };
    }),
```

- [ ] **Step 5: Run tests to verify they pass**

Run: `wsl -e bash -lic 'cd ~/dev/sideseek && npx vitest run src/renderer/arrangement/song-store.test.ts -t "clearClip|fillClipEveryN"'`
Expected: PASS (4 tests).

- [ ] **Step 6: Commit**

```bash
wsl -e bash -lic 'cd ~/dev/sideseek && git add src/renderer/arrangement/song-store.ts src/renderer/arrangement/song-store.test.ts && git commit -m ":sparkles: song-store : clearClip + fillClipEveryN (helpers d’édition de clip) (#4)"'
```

---

### Task 3: Store — presse-papier de clip (`copyClip` / `pasteClip`)

**Files:**
- Modify: `src/renderer/arrangement/song-store.ts`
- Test: `src/renderer/arrangement/song-store.test.ts`

**Interfaces:**
- Consumes: `readClips`, `writeClips`, `LaneRef`.
- Produces:
  - État `clipClipboard: ClipClipboard` (transient, non persisté) où
    `type ClipClipboard = { kind: 'steps'; steps: boolean[]; velocities: number[] } | { kind: 'lead'; notes: string[][]; velocities: number[] } | null`.
  - `copyClip(lane: LaneRef, index: number): void` — copie (deep) le contenu du clip ciblé dans `clipClipboard`, taggé `kind: 'steps'` (drum/rumble) ou `kind: 'lead'`. No-op pour pad/fx.
  - `pasteClip(lane: LaneRef, index: number): void` — écrase le contenu du clip cible **si** le `kind` du presse-papier est compatible (steps→steps, lead→lead) **et** de même longueur de pas ; sinon no-op.
- `clipClipboard` doit être remis à `null` dans `reset()` et `loadSong()` (cohérent avec les autres champs transients).

- [ ] **Step 1: Write the failing test**

```ts
it('copyClip puis pasteClip recopie steps+velocities sur un clip drum de même longueur', () => {
  const s = useSongStore.getState();
  s.drawClip(0, 0, 1);   // source : kick mesure 0
  s.drawClip(1, 0, 1);   // cible  : clap mesure 0 (autre lane)
  s.setClipStep(0, 0, 2, true);
  s.setClipVelocity(0, 0, 2, 0.33);
  s.copyClip(0, 0);
  s.pasteClip(1, 0);
  const target = useSongStore.getState().song.lanes[1].clips[0];
  expect(target.steps[2]).toBe(true);
  expect(target.velocities[2]).toBeCloseTo(0.33);
});

it('pasteClip refuse un coller cross-type (steps → lead)', () => {
  const s = useSongStore.getState();
  s.drawClip(0, 0, 1);   // source steps
  s.drawClip('lead', 0, 1);
  s.copyClip(0, 0);
  s.pasteClip('lead', 0); // incompatible → no-op
  expect(useSongStore.getState().song.lead!.clips[0].notes.every((c) => c.length === 0)).toBe(true);
});

it('pasteClip refuse un coller de longueur différente', () => {
  const s = useSongStore.getState();
  s.drawClip(0, 0, 1);   // 16 steps
  s.drawClip(1, 0, 2);   // 32 steps
  s.setClipStep(0, 0, 0, true);
  s.copyClip(0, 0);
  s.pasteClip(1, 0);     // longueurs ≠ → no-op
  expect(useSongStore.getState().song.lanes[1].clips[0].steps.every((x) => x === false)).toBe(true);
});

it('pasteClip est un no-op quand le presse-papier est vide', () => {
  const s = useSongStore.getState();
  s.drawClip(0, 0, 1);
  expect(() => s.pasteClip(0, 0)).not.toThrow();
  expect(useSongStore.getState().clipClipboard).toBeNull();
});

it('reset vide le presse-papier', () => {
  const s = useSongStore.getState();
  s.drawClip(0, 0, 1);
  s.copyClip(0, 0);
  s.reset();
  expect(useSongStore.getState().clipClipboard).toBeNull();
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `wsl -e bash -lic 'cd ~/dev/sideseek && npx vitest run src/renderer/arrangement/song-store.test.ts -t "copyClip|pasteClip|presse-papier"'`
Expected: FAIL — `copyClip is not a function`.

- [ ] **Step 3: Add the clipboard type + state + interface**

En haut du fichier, après `export type LaneRef = ...;` :

```ts
// Presse-papier de contenu de clip (transient, hors persistance). Copie entre clips de même type.
export type ClipClipboard =
  | { kind: 'steps'; steps: boolean[]; velocities: number[] }
  | { kind: 'lead'; notes: string[][]; velocities: number[] }
  | null;
```

Dans l'interface `SongState`, sous `soloed: boolean[];` :

```ts
  // Presse-papier transient (hors persistance) : contenu d'un clip copié, collable sur un clip de même type.
  clipClipboard: ClipClipboard;
```

Et sous `fillClipEveryN` (méthodes) :

```ts
  copyClip: (lane: LaneRef, index: number) => void;
  pasteClip: (lane: LaneRef, index: number) => void;
```

- [ ] **Step 4: Initialise the state + clear it in reset/loadSong**

Dans l'objet initial `create<SongState>((set) => ({ … })`, ajouter à côté de `soloed: Array(SOLOED_LENGTH).fill(false),` :

```ts
  clipClipboard: null,
```

Dans `reset:` et `loadSong:`, ajouter `clipClipboard: null,` au set (à côté des autres remises à zéro transientes).

- [ ] **Step 5: Implement copy/paste**

Après `fillClipEveryN` :

```ts
  copyClip: (lane, index) =>
    set((s) => {
      const clip = readClips(s.song, lane)[index] as
        | { steps?: boolean[]; notes?: string[][]; velocities?: number[] }
        | undefined;
      if (!clip?.velocities) return {}; // pad/fx : rien à copier
      if (clip.steps) return { clipClipboard: { kind: 'steps', steps: [...clip.steps], velocities: [...clip.velocities] } };
      if (clip.notes) return { clipClipboard: { kind: 'lead', notes: clip.notes.map((c) => [...c]), velocities: [...clip.velocities] } };
      return {};
    }),

  pasteClip: (lane, index) =>
    set((s) => {
      const cb = s.clipClipboard;
      if (!cb) return {};
      const clips = readClips(s.song, lane);
      const clip = clips[index] as { steps?: boolean[]; notes?: string[][]; velocities?: number[] } | undefined;
      if (!clip?.velocities) return {};
      let patch: object | null = null;
      if (cb.kind === 'steps' && clip.steps && clip.steps.length === cb.steps.length) {
        patch = { steps: [...cb.steps], velocities: [...cb.velocities] };
      } else if (cb.kind === 'lead' && clip.notes && clip.notes.length === cb.notes.length) {
        patch = { notes: cb.notes.map((c) => [...c]), velocities: [...cb.velocities] };
      }
      if (!patch) return {}; // type incompatible ou longueur ≠
      const next = clips.map((c, i) => (i === index ? { ...c, ...patch } : c));
      return { song: writeClips(s.song, lane, next as typeof clips) };
    }),
```

- [ ] **Step 6: Run tests to verify they pass**

Run: `wsl -e bash -lic 'cd ~/dev/sideseek && npx vitest run src/renderer/arrangement/song-store.test.ts -t "copyClip|pasteClip|presse-papier"'`
Expected: PASS (5 tests).

- [ ] **Step 7: Commit**

```bash
wsl -e bash -lic 'cd ~/dev/sideseek && git add src/renderer/arrangement/song-store.ts src/renderer/arrangement/song-store.test.ts && git commit -m ":sparkles: song-store : presse-papier de clip (copyClip/pasteClip) (#4)"'
```

---

### Task 4: `StepCell` — reflet de la vélocité

**Files:**
- Modify: `src/renderer/components/primitives.tsx:137-182`
- Test: `src/renderer/components/primitives.test.tsx` (créer si absent — vérifier avec `ls`)

**Interfaces:**
- Produces: `StepCell` accepte une prop optionnelle `velocity?: number` (`0..1`, défaut `1`). Quand `active`, l'opacité du fond vaut `0.4 + 0.6 * velocity` (sauf si `dim`, qui garde `0.45`). Sans la prop, opacité `1` → aucun changement visuel pour les appelants existants.

- [ ] **Step 1: Write the failing test**

Vérifier d'abord si le fichier existe :
Run: `wsl -e bash -lic 'cd ~/dev/sideseek && ls src/renderer/components/primitives.test.tsx 2>/dev/null || echo ABSENT'`

S'il est ABSENT, créer `src/renderer/components/primitives.test.tsx` avec :

```tsx
import { describe, it, expect, afterEach } from 'vitest';
import { render, cleanup } from '@testing-library/react';
import { StepCell } from './primitives';

afterEach(() => cleanup());

describe('StepCell velocity', () => {
  it('module l’opacité du fond actif selon la vélocité', () => {
    const { container } = render(<StepCell active velocity={0.5} color="#00ff9d" />);
    const styled = container.querySelector('[style*="opacity"]') as HTMLElement;
    // 0.4 + 0.6 * 0.5 = 0.7
    expect(styled.style.opacity).toBe('0.7');
  });
  it('sans prop velocity, un step actif reste à pleine opacité', () => {
    const { container } = render(<StepCell active color="#00ff9d" />);
    const styled = container.querySelector('[style*="opacity"]') as HTMLElement;
    expect(styled.style.opacity).toBe('1');
  });
});
```

S'il existe déjà, ajouter le `describe('StepCell velocity', …)` ci-dessus à la fin.

- [ ] **Step 2: Run test to verify it fails**

Run: `wsl -e bash -lic 'cd ~/dev/sideseek && npx vitest run src/renderer/components/primitives.test.tsx -t "StepCell velocity"'`
Expected: FAIL — l'opacité vaut `1` (vélocité ignorée) au lieu de `0.7`.

- [ ] **Step 3: Add the prop**

Dans `StepCellProps` (après `dim?: boolean;`) :

```ts
  /** Intensité du pas actif (0..1). 1 = plein. Sans effet sur un pas inactif. */
  velocity?: number;
```

Dans la signature de `StepCell`, ajouter `velocity = 1` au destructuring, et modifier le bloc `opacity` :

```ts
export function StepCell({ active, accent, color = ACID, playhead, dim, velocity = 1, onClick, onRemove }: StepCellProps) {
  let cls = 'border-edge bg-[#16161f] hover:bg-[#20202c] hover:border-[#3a3a52]';
  let style: React.CSSProperties = {};
  if (active) {
    cls = 'border-transparent';
    style = {
      background: color,
      boxShadow: `0 0 8px ${color}${accent ? 'cc' : '55'}, inset 0 0 0 1px ${color}`,
      opacity: dim ? 0.45 : 0.4 + 0.6 * velocity,
    };
  }
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `wsl -e bash -lic 'cd ~/dev/sideseek && npx vitest run src/renderer/components/primitives.test.tsx -t "StepCell velocity"'`
Expected: PASS (2 tests).

- [ ] **Step 5: Commit**

```bash
wsl -e bash -lic 'cd ~/dev/sideseek && git add src/renderer/components/primitives.tsx src/renderer/components/primitives.test.tsx && git commit -m ":sparkles: StepCell : reflet de la vélocité (opacité du pas actif) (#4)"'
```

---

### Task 5: Composant `VelocityLane`

**Files:**
- Create: `src/renderer/arrangement/VelocityLane.tsx`
- Test: `src/renderer/arrangement/VelocityLane.test.tsx`

**Interfaces:**
- Produces:
  - `velocityFromPointer(clientY: number, rect: { top: number; height: number }): number` — fonction pure exportée : `clamp(1 - (clientY - top) / height, 0, 1)` (haut = 1, bas = 0). Testable sans layout réel.
  - Composant `VelocityLane({ velocities, color, onChange, onCommit }: VelocityLaneProps)` où
    `interface VelocityLaneProps { velocities: number[]; color: string; onChange: (step: number, v: number) => void; onCommit?: (step: number, v: number) => void }`.
  - Rend une rangée de `velocities.length` barres verticales (une par step), `data-testid="velbar-<i>"`, hauteur ∝ vélocité. Drag vertical (pointer events) → `onChange` en continu, `onCommit` au relâchement. Mêmes séparateurs visuels que la grille de steps (espace tous les 4 pas, double tous les 16).

- [ ] **Step 1: Write the failing test**

```tsx
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, cleanup } from '@testing-library/react';
import { VelocityLane, velocityFromPointer } from './VelocityLane';

afterEach(() => cleanup());

describe('velocityFromPointer', () => {
  it('mappe le haut à 1 et le bas à 0', () => {
    const rect = { top: 100, height: 40 };
    expect(velocityFromPointer(100, rect)).toBeCloseTo(1);   // tout en haut
    expect(velocityFromPointer(140, rect)).toBeCloseTo(0);   // tout en bas
    expect(velocityFromPointer(120, rect)).toBeCloseTo(0.5); // milieu
  });
  it('clampe au-delà des bornes', () => {
    const rect = { top: 100, height: 40 };
    expect(velocityFromPointer(80, rect)).toBe(1);
    expect(velocityFromPointer(200, rect)).toBe(0);
  });
});

describe('VelocityLane', () => {
  it('rend une barre par step', () => {
    const { container } = render(
      <VelocityLane velocities={[0.2, 0.5, 0.8, 1]} color="#00ff9d" onChange={() => {}} />,
    );
    expect(container.querySelectorAll('[data-testid^="velbar-"]').length).toBe(4);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `wsl -e bash -lic 'cd ~/dev/sideseek && npx vitest run src/renderer/arrangement/VelocityLane.test.tsx'`
Expected: FAIL — module `./VelocityLane` introuvable.

- [ ] **Step 3: Create the component**

`src/renderer/arrangement/VelocityLane.tsx` :

```tsx
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

// Pure : position verticale du pointeur → vélocité (haut = 1, bas = 0), clampée [0,1].
export function velocityFromPointer(clientY: number, rect: { top: number; height: number }): number {
  if (rect.height <= 0) return 0;
  return clamp(1 - (clientY - rect.top) / rect.height, 0, 1);
}

export interface VelocityLaneProps {
  velocities: number[];
  color: string;
  onChange: (step: number, v: number) => void;
  onCommit?: (step: number, v: number) => void;
}

export function VelocityLane({ velocities, color, onChange, onCommit }: VelocityLaneProps) {
  const n = velocities.length;

  const handle = (step: number) => (e: React.PointerEvent<HTMLDivElement>) => {
    const track = e.currentTarget;
    track.setPointerCapture(e.pointerId);
    const rect = track.getBoundingClientRect();
    const apply = (clientY: number) => onChange(step, velocityFromPointer(clientY, rect));
    apply(e.clientY);
    const onMove = (ev: PointerEvent) => apply(ev.clientY);
    const onUp = (ev: PointerEvent) => {
      onCommit?.(step, velocityFromPointer(ev.clientY, rect));
      track.removeEventListener('pointermove', onMove);
      track.removeEventListener('pointerup', onUp);
    };
    track.addEventListener('pointermove', onMove);
    track.addEventListener('pointerup', onUp);
  };

  return (
    <div className="flex gap-[3px] h-10 mt-1 select-none">
      {velocities.map((v, i) => (
        <div
          key={i}
          data-testid={`velbar-${i}`}
          onPointerDown={handle(i)}
          className={
            'flex-1 min-w-0 relative bg-[#16161f] rounded-[2px] cursor-ns-resize flex items-end' +
            ((i + 1) % 16 === 0 && i + 1 < n ? ' mr-2' : (i + 1) % 4 === 0 ? ' mr-1' : '')
          }
        >
          <div className="w-full rounded-[2px]" style={{ height: `${v * 100}%`, background: color }} />
        </div>
      ))}
    </div>
  );
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `wsl -e bash -lic 'cd ~/dev/sideseek && npx vitest run src/renderer/arrangement/VelocityLane.test.tsx'`
Expected: PASS (3 tests).

- [ ] **Step 5: Commit**

```bash
wsl -e bash -lic 'cd ~/dev/sideseek && git add src/renderer/arrangement/VelocityLane.tsx src/renderer/arrangement/VelocityLane.test.tsx && git commit -m ":sparkles: VelocityLane : rangée de barres de vélocité draggables (#4)"'
```

---

### Task 6: `useAudioEngine` — audition à vélocité

**Files:**
- Modify: `src/renderer/audio/useAudioEngine.ts:136-147`
- Test: `src/renderer/audio/useAudioEngine.test.ts` (vérifier existence ; sinon test léger ci-dessous)

**Interfaces:**
- Consumes: `engine.audition(trackIndex, velocity?)` et `engine.auditionLead(notes, velocity?)` (déjà à vélocité optionnelle côté engine).
- Produces: le hook expose `audition(trackIndex: number, velocity?: number)` et `auditionLead(notes: string[], velocity?: number)` — `velocity` optionnel, transmis tel quel (si `undefined`, l'engine applique son défaut 0.9 / 0.8).

- [ ] **Step 1: Modify the hook signatures**

Remplacer les deux closures :

```ts
  // Audition d'une piste (preview au clic sur un pad), à la vélocité fournie (défaut moteur sinon).
  const audition = (trackIndex: number, velocity?: number) => {
    engineRef.current
      ?.audition(trackIndex, velocity)
      .catch((err) => console.error('AudioEngine: échec audition', err));
  };

  // Audition du lead (preview au clic sur une touche/cellule du piano-roll), à la vélocité fournie.
  const auditionLead = (notes: string[], velocity?: number) => {
    engineRef.current
      ?.auditionLead(notes, velocity)
      .catch((err) => console.error('AudioEngine: échec audition lead', err));
  };
```

- [ ] **Step 2: Verify typecheck passes**

Run: `wsl -e bash -lic 'cd ~/dev/sideseek && npm run typecheck'`
Expected: PASS (0 erreur). Les appelants existants (`audition(trackIndex)`) restent valides car `velocity` est optionnel.

- [ ] **Step 3: Run the existing audio/engine tests**

Run: `wsl -e bash -lic 'cd ~/dev/sideseek && npx vitest run src/renderer/audio'`
Expected: PASS (aucune régression).

- [ ] **Step 4: Commit**

```bash
wsl -e bash -lic 'cd ~/dev/sideseek && git add src/renderer/audio/useAudioEngine.ts && git commit -m ":sparkles: useAudioEngine : audition à vélocité optionnelle (#4)"'
```

---

### Task 7: Thread l'audition jusqu'à `ClipEditor` + audition au clic

**Files:**
- Modify: `src/renderer/App.tsx:53` (passer les props à `ArrangementView`)
- Modify: `src/renderer/arrangement/ArrangementView.tsx` (props sur les deux composants `ArrangementView` exporté + interne)
- Modify: `src/renderer/arrangement/ClipEditor.tsx`
- Test: `src/renderer/arrangement/ClipEditor.test.tsx`

**Interfaces:**
- Consumes: `audition(trackIndex, velocity?)`, `auditionLead(notes, velocity?)` (Task 6).
- Produces:
  - `ArrangementView` accepte `{ audition?: (t: number, v?: number) => void; auditionLead?: (notes: string[], v?: number) => void }` et les transmet à `<ClipEditor … />`.
  - `ClipEditor` accepte les mêmes props optionnelles. À l'activation d'un step **drum** (`typeof lane === 'number'`), appelle `audition(lane, clip.velocities[i])`. Pour le lead, branche `auditionLead([pitch])` sur `onAudition` du `PianoRoll` (le note-add déclenche déjà `onAudition`). Rumble : pas d'audition (décision spec).

- [ ] **Step 1: Write the failing test**

Ajouter dans `ClipEditor.test.tsx` :

```tsx
import { vi } from 'vitest';
import { fireEvent } from '@testing-library/react';

it('auditionne la lane drum à la vélocité du step quand on active un pas', () => {
  const audition = vi.fn();
  const s = useSongStore.getState();
  s.reset();
  s.drawClip(0, 0, 1);
  s.setClipVelocity(0, 0, 0, 0.6);
  s.openClipEditor(0, 0);
  const { container } = render(<ClipEditor audition={audition} />);
  const firstCell = container.querySelector('.aspect-square') as HTMLElement;
  fireEvent.click(firstCell);
  expect(audition).toHaveBeenCalledWith(0, 0.6);
});

it("n'auditionne pas en désactivant un pas déjà actif", () => {
  const audition = vi.fn();
  const s = useSongStore.getState();
  s.reset();
  s.drawClip(0, 0, 1);
  s.setClipStep(0, 0, 0, true);
  s.openClipEditor(0, 0);
  const { container } = render(<ClipEditor audition={audition} />);
  const firstCell = container.querySelector('.aspect-square') as HTMLElement;
  fireEvent.click(firstCell); // passe à OFF
  expect(audition).not.toHaveBeenCalled();
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `wsl -e bash -lic 'cd ~/dev/sideseek && npx vitest run src/renderer/arrangement/ClipEditor.test.tsx -t audition'`
Expected: FAIL — `ClipEditor` n'accepte pas `audition` / la fn n'est pas appelée.

- [ ] **Step 3: Add props to ClipEditor and wire drum audition**

Dans `ClipEditor.tsx`, modifier la signature et le handler de step. Définir l'interface props et destructurer :

```tsx
interface ClipEditorProps {
  audition?: (trackIndex: number, velocity?: number) => void;
  auditionLead?: (notes: string[], velocity?: number) => void;
}

export function ClipEditor({ audition, auditionLead }: ClipEditorProps = {}) {
```

Remplacer le `onClick` de la `StepCell` (bloc `steps && …`) par un handler qui auditionne à l'activation d'une lane drum :

```tsx
                <StepCell
                  active={on}
                  color={color}
                  velocity={(clip as { velocities: number[] }).velocities[i]}
                  onClick={() => {
                    const next = !on;
                    setClipStep(lane, index, i, next);
                    if (next && typeof lane === 'number') {
                      audition?.(lane, (clip as { velocities: number[] }).velocities[i]);
                    }
                  }}
                />
```

Brancher l'audition lead dans le `PianoRoll` (remplacer `onAudition={() => {}}`) :

```tsx
            onAudition={(pitch) => auditionLead?.([pitch])}
```

- [ ] **Step 4: Thread props through ArrangementView**

Dans `ArrangementView.tsx`, donner des props au composant exporté et les passer à `ClipEditor` :

```tsx
interface ArrangementViewProps {
  audition?: (trackIndex: number, velocity?: number) => void;
  auditionLead?: (notes: string[], velocity?: number) => void;
}

export default function ArrangementView({ audition, auditionLead }: ArrangementViewProps = {}) {
  useClipKeyboard();
  return (
    <div className="h-full flex flex-col">
      <ArrangeToolbar />
      <ArrangeZone />
      <ClipEditor audition={audition} auditionLead={auditionLead} />
      <StatusBar />
    </div>
  );
}
```

- [ ] **Step 5: Pass props from App**

Dans `App.tsx`, remplacer `<ArrangementView />` (ligne 53) par :

```tsx
            <ArrangementView audition={audition} auditionLead={auditionLead} />
```

- [ ] **Step 6: Run tests + typecheck**

Run: `wsl -e bash -lic 'cd ~/dev/sideseek && npx vitest run src/renderer/arrangement/ClipEditor.test.tsx && npm run typecheck'`
Expected: PASS (tests audition + anciens tests ClipEditor) ; typecheck 0 erreur.

- [ ] **Step 7: Commit**

```bash
wsl -e bash -lic 'cd ~/dev/sideseek && git add src/renderer/App.tsx src/renderer/arrangement/ArrangementView.tsx src/renderer/arrangement/ClipEditor.tsx src/renderer/arrangement/ClipEditor.test.tsx && git commit -m ":sparkles: ClipEditor : audition au clic (drums + lead) (#4)"'
```

---

### Task 8: `VelocityLane` dans `ClipEditor` (drums + lead)

**Files:**
- Modify: `src/renderer/arrangement/ClipEditor.tsx`
- Test: `src/renderer/arrangement/ClipEditor.test.tsx`

**Interfaces:**
- Consumes: `VelocityLane` (Task 5), `setClipVelocity` (Task 1), `audition`/`auditionLead` (Task 7).
- Produces: sous la grille de steps (drum/rumble) **et** sous le `PianoRoll` (lead), une `VelocityLane` câblée sur `setClipVelocity`. `onCommit` ré-auditionne : drum → `audition(lane, v)` ; lead → `auditionLead(clip.notes[step], v)` (si la cellule a des notes).

- [ ] **Step 1: Write the failing test**

```tsx
it('rend une velocity lane (1 barre par step) pour un clip drum', () => {
  const s = useSongStore.getState();
  s.reset();
  s.drawClip(0, 0, 1);
  s.openClipEditor(0, 0);
  const { container } = render(<ClipEditor />);
  expect(container.querySelectorAll('[data-testid^="velbar-"]').length).toBe(16);
});

it('rend une velocity lane pour un clip lead', () => {
  const s = useSongStore.getState();
  s.reset();
  s.drawClip('lead', 0, 1);
  s.openClipEditor('lead', 0);
  const { container } = render(<ClipEditor />);
  expect(container.querySelectorAll('[data-testid^="velbar-"]').length).toBe(16);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `wsl -e bash -lic 'cd ~/dev/sideseek && npx vitest run src/renderer/arrangement/ClipEditor.test.tsx -t "velocity lane"'`
Expected: FAIL — aucun `velbar-*` rendu.

- [ ] **Step 3: Import and wire VelocityLane**

Dans `ClipEditor.tsx`, ajouter l'import et `setClipVelocity` du store :

```tsx
import { VelocityLane } from './VelocityLane';
```
```tsx
  const setClipVelocity = useSongStore((s) => s.setClipVelocity);
```

Sous le bloc `steps && (…)` (juste après la `</div>` qui ferme la rangée de `StepCell`), ajouter pour les clips drum/rumble :

```tsx
        {steps && (
          <VelocityLane
            velocities={(clip as { velocities: number[] }).velocities}
            color={color}
            onChange={(step, v) => setClipVelocity(lane, index, step, v)}
            onCommit={(step, v) => {
              if (typeof lane === 'number') audition?.(lane, v);
            }}
          />
        )}
```

Sous le `PianoRoll` (dans le bloc `'notes' in clip && song.lead && (…)`), à l'intérieur d'un fragment englobant le PianoRoll, ajouter la velocity lane lead :

```tsx
        {'notes' in clip && song.lead && (
          <>
            <PianoRoll
              numSteps={(clip as { notes: string[][]; lengthBars: number }).lengthBars * 16}
              currentStep={-1}
              notes={(clip as { notes: string[][] }).notes}
              keyInfo={song.lead.key}
              onToggle={(step, pitch, on) => setClipNote(lane, index, step, pitch, on)}
              onAudition={(pitch) => auditionLead?.([pitch])}
            />
            <VelocityLane
              velocities={(clip as { velocities: number[] }).velocities}
              color={color}
              onChange={(step, v) => setClipVelocity(lane, index, step, v)}
              onCommit={(step, v) => {
                const cell = (clip as { notes: string[][] }).notes[step];
                if (cell && cell.length) auditionLead?.(cell, v);
              }}
            />
          </>
        )}
```

(Note : `currentStep={-1}` sera remplacé en Task 10. Laisser `-1` ici.)

- [ ] **Step 4: Run tests + typecheck**

Run: `wsl -e bash -lic 'cd ~/dev/sideseek && npx vitest run src/renderer/arrangement/ClipEditor.test.tsx && npm run typecheck'`
Expected: PASS (velocity lane drum + lead, + anciens tests) ; typecheck 0 erreur.

- [ ] **Step 5: Commit**

```bash
wsl -e bash -lic 'cd ~/dev/sideseek && git add src/renderer/arrangement/ClipEditor.tsx src/renderer/arrangement/ClipEditor.test.tsx && git commit -m ":sparkles: ClipEditor : velocity lane (drums + lead) + ré-audition au drag (#4)"'
```

---

### Task 9: Barre de helpers (Clear / Fill / Copy / Paste)

**Files:**
- Modify: `src/renderer/arrangement/ClipEditor.tsx`
- Test: `src/renderer/arrangement/ClipEditor.test.tsx`

**Interfaces:**
- Consumes: `clearClip`, `fillClipEveryN`, `copyClip`, `pasteClip`, `clipClipboard` (Tasks 2-3).
- Produces: dans le header de l'éditeur (avant le ✕), une barre de boutons rendue selon le type de clip :
  - clips à `steps` (drum/rumble) : **Clear**, **Fill /4**, **Copy**, **Paste**.
  - clip lead : **Clear**, **Copy**, **Paste** (pas de Fill).
  - pad/fx : aucun bouton helper.
  - **Paste** désactivé (`disabled`) si `clipClipboard` est `null`/incompatible (`kind` ≠ type du clip).

- [ ] **Step 1: Write the failing test**

```tsx
it('affiche Clear/Fill/Copy/Paste pour un clip drum et exécute Clear', () => {
  const s = useSongStore.getState();
  s.reset();
  s.drawClip(0, 0, 1);
  s.setClipStep(0, 0, 0, true);
  s.openClipEditor(0, 0);
  const { getByText } = render(<ClipEditor />);
  ['Clear', 'Fill /4', 'Copy', 'Paste'].forEach((t) => expect(getByText(t)).toBeTruthy());
  fireEvent.click(getByText('Clear'));
  expect(useSongStore.getState().song.lanes[0].clips[0].steps.every((x) => !x)).toBe(true);
});

it("n'affiche pas Fill pour un clip lead", () => {
  const s = useSongStore.getState();
  s.reset();
  s.drawClip('lead', 0, 1);
  s.openClipEditor('lead', 0);
  const { queryByText } = render(<ClipEditor />);
  expect(queryByText('Fill /4')).toBeNull();
});

it('Paste est désactivé tant que le presse-papier est vide', () => {
  const s = useSongStore.getState();
  s.reset();
  s.drawClip(0, 0, 1);
  s.openClipEditor(0, 0);
  const { getByText } = render(<ClipEditor />);
  expect((getByText('Paste') as HTMLButtonElement).disabled).toBe(true);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `wsl -e bash -lic 'cd ~/dev/sideseek && npx vitest run src/renderer/arrangement/ClipEditor.test.tsx -t "Clear|Fill|Paste"'`
Expected: FAIL — boutons absents.

- [ ] **Step 3: Wire the helper actions and the toolbar**

Dans `ClipEditor.tsx`, récupérer les actions + le presse-papier du store :

```tsx
  const clearClip = useSongStore((s) => s.clearClip);
  const fillClipEveryN = useSongStore((s) => s.fillClipEveryN);
  const copyClip = useSongStore((s) => s.copyClip);
  const pasteClip = useSongStore((s) => s.pasteClip);
  const clipClipboard = useSongStore((s) => s.clipClipboard);
```

Après `const steps = 'steps' in clip ? … : null;`, calculer les capacités du clip courant :

```tsx
  const isStepsClip = steps !== null;
  const isLeadClip = 'notes' in clip;
  const hasHelpers = isStepsClip || isLeadClip; // pad/fx : pas de helpers
  const pasteCompatible =
    !!clipClipboard &&
    ((clipClipboard.kind === 'steps' && isStepsClip) || (clipClipboard.kind === 'lead' && isLeadClip));
```

Dans le header, entre le `<span>` du label et le bouton ✕, insérer la barre (réutiliser un petit style de bouton commun) :

```tsx
        {hasHelpers && (
          <div className="flex items-center gap-1.5">
            <button onClick={() => clearClip(lane, index)} className="px-2 h-6 rounded font-mono text-[10px] border border-edge text-muted hover:text-txt transition">Clear</button>
            {isStepsClip && (
              <button onClick={() => fillClipEveryN(lane, index, 4)} className="px-2 h-6 rounded font-mono text-[10px] border border-edge text-muted hover:text-txt transition">Fill /4</button>
            )}
            <button onClick={() => copyClip(lane, index)} className="px-2 h-6 rounded font-mono text-[10px] border border-edge text-muted hover:text-txt transition">Copy</button>
            <button
              onClick={() => pasteClip(lane, index)}
              disabled={!pasteCompatible}
              className="px-2 h-6 rounded font-mono text-[10px] border border-edge text-muted hover:text-txt transition disabled:opacity-40 disabled:cursor-not-allowed"
            >
              Paste
            </button>
          </div>
        )}
```

Le header passe d'un `justify-between` (label · ✕) à trois zones : label · helpers · ✕. Garder le `justify-between` : envelopper label+helpers dans un `div className="flex items-center gap-3"` à gauche, le ✕ restant à droite.

- [ ] **Step 4: Run tests + typecheck**

Run: `wsl -e bash -lic 'cd ~/dev/sideseek && npx vitest run src/renderer/arrangement/ClipEditor.test.tsx && npm run typecheck'`
Expected: PASS (helpers + anciens tests) ; typecheck 0 erreur.

- [ ] **Step 5: Commit**

```bash
wsl -e bash -lic 'cd ~/dev/sideseek && git add src/renderer/arrangement/ClipEditor.tsx src/renderer/arrangement/ClipEditor.test.tsx && git commit -m ":sparkles: ClipEditor : barre de helpers (Clear/Fill/Copy/Paste) (#4)"'
```

---

### Task 10: Playhead dans l'éditeur pendant la lecture

**Files:**
- Modify: `src/renderer/arrangement/ClipEditor.tsx`
- Test: `src/renderer/arrangement/ClipEditor.test.tsx`

**Interfaces:**
- Consumes: `useSongStore(s => s.playheadBar)`, `usePatternStore(s => s.isPlaying)`, `useUiStore(s => s.view)`.
- Produces: dans `ClipEditor`, un `currentStep` calculé : `absStep = Math.floor(playheadBar * 16)`, `localStep = absStep - clip.startBar * 16`, valide seulement si `isPlaying && view === 'arrangement' && 0 <= localStep < clip.lengthBars * 16`, sinon `-1`. Passé en `playhead={i === currentStep}` aux `StepCell` (drum/rumble) et en `currentStep={currentStep}` au `PianoRoll` (lead).

- [ ] **Step 1: Write the failing test**

```tsx
import { usePatternStore } from '../store/pattern-store';
import { useUiStore } from '../store/ui-store';

it('affiche le playhead sur le bon step pendant la lecture en arrangement', () => {
  const s = useSongStore.getState();
  s.reset();
  s.drawClip(0, 1, 1);              // clip kick à la mesure 1 (steps 16..31)
  s.openClipEditor(0, 0);
  s.setPlayheadBar(1 + 2 / 16);     // step absolu 18 → step local 2
  usePatternStore.getState().setPlaying(true);
  useUiStore.setState({ view: 'arrangement' });
  const { container } = render(<ClipEditor />);
  const cells = container.querySelectorAll('.aspect-square');
  // le 3e step (index 2) porte le point de playhead (élément à box-shadow ACID en haut)
  const dot = cells[2].querySelector('.rounded-full');
  expect(dot).not.toBeNull();
  // remise à zéro de l'état partagé
  usePatternStore.getState().setPlaying(false);
  useUiStore.setState({ view: 'sandbox' });
});

it("n'affiche aucun playhead à l'arrêt", () => {
  const s = useSongStore.getState();
  s.reset();
  s.drawClip(0, 0, 1);
  s.openClipEditor(0, 0);
  s.setPlayheadBar(0);
  usePatternStore.getState().setPlaying(false);
  const { container } = render(<ClipEditor />);
  expect(container.querySelector('.aspect-square .rounded-full')).toBeNull();
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `wsl -e bash -lic 'cd ~/dev/sideseek && npx vitest run src/renderer/arrangement/ClipEditor.test.tsx -t playhead'`
Expected: FAIL — aucun point de playhead rendu (currentStep figé à -1).

- [ ] **Step 3: Compute currentStep and pass it down**

Dans `ClipEditor.tsx`, ajouter les imports et les lectures de store :

```tsx
import { usePatternStore } from '../store/pattern-store';
import { useUiStore } from '../store/ui-store';
```
```tsx
  const playheadBar = useSongStore((s) => s.playheadBar);
  const isPlaying = usePatternStore((s) => s.isPlaying);
  const view = useUiStore((s) => s.view);
```

Après la résolution de `clip` (et avant le `return`), calculer `currentStep` :

```tsx
  const absStep = Math.floor(playheadBar * 16);
  const localStep = absStep - clip.startBar * 16;
  const playing = isPlaying && view === 'arrangement' && localStep >= 0 && localStep < clip.lengthBars * 16;
  const currentStep = playing ? localStep : -1;
```

Passer `playhead` aux `StepCell` (ajouter la prop dans le bloc `steps && …`) :

```tsx
                <StepCell
                  active={on}
                  color={color}
                  velocity={(clip as { velocities: number[] }).velocities[i]}
                  playhead={i === currentStep}
                  onClick={() => {
                    const next = !on;
                    setClipStep(lane, index, i, next);
                    if (next && typeof lane === 'number') {
                      audition?.(lane, (clip as { velocities: number[] }).velocities[i]);
                    }
                  }}
                />
```

Et remplacer `currentStep={-1}` du `PianoRoll` par `currentStep={currentStep}`.

- [ ] **Step 4: Run tests + typecheck + full suite**

Run: `wsl -e bash -lic 'cd ~/dev/sideseek && npx vitest run src/renderer/arrangement/ClipEditor.test.tsx -t playhead && npm run typecheck'`
Expected: PASS (playhead) ; typecheck 0 erreur.

Run (suite complète, non-régression) : `wsl -e bash -lic 'cd ~/dev/sideseek && npx vitest run'`
Expected: PASS — tous les tests verts (≥ 526 + nouveaux).

- [ ] **Step 5: Commit**

```bash
wsl -e bash -lic 'cd ~/dev/sideseek && git add src/renderer/arrangement/ClipEditor.tsx src/renderer/arrangement/ClipEditor.test.tsx && git commit -m ":sparkles: ClipEditor : playhead pendant la lecture (drums + lead) (#4)"'
```

---

### Task 11: Validation visuelle dans Electron (WSLg)

**Files:** aucun (validation manuelle). Invoquer la skill `/sideseek-debug` pour la procédure.

Le DOM/jsdom ne couvre pas le drag réel, l'audio ni le défilé du playhead. Valider dans la vraie fenêtre Electron.

- [ ] **Step 1: Lancer l'app**

Run (arrière-plan) : `wsl -e bash -lic 'cd ~/dev/sideseek && npm run dev'`
La fenêtre Electron s'ouvre via WSLg (cf. CLAUDE.md). Réserves bénignes attendues : SwiftShader GL, AudioContext autoplay.

- [ ] **Step 2: Checklist d'observation (vue Arrangement)**

- [ ] Envoyer une boucle, double-cliquer un clip kick → l'éditeur s'ouvre.
- [ ] **Vélocité** : dragger une barre de la velocity lane → la barre suit le curseur, l'intensité du step correspondant change.
- [ ] **Audition** : activer un step joue le son à la bonne vélocité ; dragger la vélocité ré-audite ; cliquer une note dans le PianoRoll lead joue le son.
- [ ] **Helpers** : Clear vide le clip ; Fill /4 pose un step sur 4 ; Copy puis ouvrir un autre clip drum + Paste recopie ; Paste grisé sur un clip lead après un Copy de drum.
- [ ] **Playhead** : lancer la lecture → le point de playhead défile dans l'éditeur quand la tête traverse le clip édité, et disparaît hors du clip / à l'arrêt.
- [ ] Aucune erreur dans `list_console_messages` hors les réserves bénignes connues.

- [ ] **Step 3: Fermer le dev server**

Arrêter le process `npm run dev` en arrière-plan.

---

## Self-Review

**1. Spec coverage** — chaque section de la spec est couverte :
- Édition de vélocité → Tasks 1 (`setClipVelocity`), 4 (`StepCell`), 5 (`VelocityLane`), 8 (câblage).
- Audition au clic → Tasks 6 (hook), 7 (drums + lead), 8 (ré-audition au drag).
- Helpers (Clear/Fill/Copy/Paste) → Tasks 2, 3 (store), 9 (UI).
- Playhead → Task 10.
- Décision « pas d'audition rumble » → respectée (Task 7 : audition seulement si `typeof lane === 'number'`).
- Pad/fx inchangés → garanti par les gardes `isStepsClip`/`isLeadClip` et les no-op store.
- Tests Vitest + validation Electron → Tasks 1-10 (unit) + Task 11 (manuel).

**2. Placeholder scan** — aucun TODO/TBD ; chaque step de code montre le code complet.

**3. Type consistency** — `LaneRef`, `ClipClipboard`, signatures `audition(trackIndex, velocity?)` / `auditionLead(notes, velocity?)`, `VelocityLaneProps`, `velocityFromPointer` cohérents entre tasks. `setClipVelocity(lane, index, step, v)` identique partout. `ArrangementViewProps`/`ClipEditorProps` alignées sur les props d'App.

**Note d'ordre d'exécution** : Tasks 1→6 sont indépendantes (store + composants isolés) ; Tasks 7→10 modifient `ClipEditor.tsx` séquentiellement (mêmes fichiers) et doivent suivre l'ordre. Task 11 en dernier.
