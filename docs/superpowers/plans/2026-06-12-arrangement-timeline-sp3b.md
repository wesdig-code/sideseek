# SP3b — Éditeur de contenu par clip — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Double-clic sur un clip de l'arrangement → panneau bas docké éditant son contenu (grille de pas pour drum/rumble, piano-roll pour lead, choix d'accord pour pad, choix riser/impact/downlifter pour fx).

**Architecture:** État transient `editingClip` + 4 actions `setClip*` dans `song-store` (mutation immutable du clip ciblé via les helpers existants `readClips`/`writeClips`). Un composant `ClipEditor` (panneau bas) lit le clip ciblé et rend le sous-éditeur adapté, réutilisant `StepCell` et `PianoRoll` (ce dernier généralisé à un `numSteps` arbitraire).

**Tech Stack:** TypeScript, Zustand, Zod, React + Tailwind, Vitest + @testing-library/react.

> Spec : `docs/superpowers/specs/2026-06-12-arrangement-timeline-sp3b-design.md`. Issue #15 (SP3b, clôt l'épic).
> Commandes (WSL) : `wsl -e bash -lic 'cd ~/dev/sideseek && npm <cmd>'`. Test ciblé : `npx vitest run <chemin>`.
> Si `.git/index.lock` existe : `rm -f .git/index.lock`. CRLF = bénin.

---

## File Structure

| Fichier | Responsabilité | Action |
|---|---|---|
| `src/renderer/components/PianoRoll.tsx` | `numSteps: 16\|32` → `number` | Modifier |
| `src/renderer/components/PianoRoll.test.tsx` | test numSteps arbitraire | Modifier |
| `src/renderer/arrangement/song-store.ts` | `editingClip` + open/close + 4 `setClip*` + fermeture sur delete/split | Modifier |
| `src/renderer/arrangement/song-store.test.ts` | tests des actions | Modifier |
| `src/renderer/arrangement/Clip.tsx` | prop `onDoubleClick` (stopPropagation) | Modifier |
| `src/renderer/arrangement/Lane.tsx` | `onDoubleClick` → `openClipEditor(ref, i)` sur chaque Clip | Modifier |
| `src/renderer/arrangement/ClipEditor.tsx` | panneau bas + dispatch par type | Créer |
| `src/renderer/arrangement/ClipEditor.test.tsx` | test de dispatch léger | Créer |
| `src/renderer/arrangement/ArrangementView.tsx` | rendre `<ClipEditor/>` sous la zone | Modifier |

---

## Task 1: Généraliser `PianoRoll` à un `numSteps` arbitraire

**Files:** Modify `src/renderer/components/PianoRoll.tsx` + `src/renderer/components/PianoRoll.test.tsx`.

Read both first. `PianoRoll` currently types `numSteps: 16 | 32`. It computes `numGroups = numSteps / 4` and indexes `notes`/`tailCells` by step — works for any multiple of 4.

- [ ] **Step 1: Failing test** — add to `PianoRoll.test.tsx` (match its existing render setup, e.g. how it provides `keyInfo`/`notes`/`onToggle`/`onAudition`):
```tsx
it('rend un numSteps arbitraire (48) — 3 groupes de mesure par rangée', () => {
  const notes = Array.from({ length: 48 }, () => [] as string[]);
  render(
    <PianoRoll
      numSteps={48}
      currentStep={-1}
      notes={notes}
      keyInfo={{ root: 'C', scale: 'minor' }}
      onToggle={() => {}}
      onAudition={() => {}}
    />,
  );
  // chaque rangée de hauteur a numSteps cellules de pas (boutons aria-pressed)
  const cells = document.querySelectorAll('[aria-pressed]');
  // pitchRange(2,5) = 4 octaves * 12 = 48 hauteurs ; 48 hauteurs * 48 pas = 2304 cellules
  expect(cells.length).toBe(48 * 48);
});
```
> If the cell element/selector differs (the PianoRoll may not use `aria-pressed` on every cell), adapt the assertion to whatever marks a step cell (read the component), but assert a count proportional to `numSteps` (e.g. cells-per-row === numSteps). The point: numSteps=48 renders without throwing and produces 48 step columns.

- [ ] **Step 2: Run → FAIL (type error or wrong count)** — `wsl -e bash -lic 'cd ~/dev/sideseek && npx vitest run src/renderer/components/PianoRoll.test.tsx'`
(With the `16 | 32` type, passing `48` is a TS error caught at typecheck; the test file itself may fail to compile — that IS the red state.)

- [ ] **Step 3: Implement** — in `PianoRoll.tsx`, change the prop type:
```ts
interface PianoRollProps {
  numSteps: number; // N×16 pour un clip de N mesures (tout multiple de 4)
  // ...le reste inchangé
}
```
and the destructuring signature `numSteps,` stays. No other change needed (logic already generic). Verify nothing else constrains it to 16|32.

- [ ] **Step 4: Run → PASS + typecheck + full suite** — `wsl -e bash -lic 'cd ~/dev/sideseek && npx vitest run src/renderer/components/PianoRoll.test.tsx && npm run typecheck && npx vitest run'`
The Sandbox `MelodyEditor` passes 16/32 — still valid (subset of `number`). Full suite green.

- [ ] **Step 5: Commit**
```bash
wsl -e bash -lic 'cd ~/dev/sideseek && git add src/renderer/components/PianoRoll.tsx src/renderer/components/PianoRoll.test.tsx && git commit -m ":recycle: PianoRoll — numSteps arbitraire (réutilisable par clip N mesures) (#15)

Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>"'
```

---

## Task 2: État `editingClip` + open/close + fermeture sur delete/split

**Files:** Modify `src/renderer/arrangement/song-store.ts` + `src/renderer/arrangement/song-store.test.ts`.

Read `song-store.ts`: note the `SongState` interface, `reset`/`loadSong` (set `selectedClip: null`), `deleteClip` (returns `{..., selectedClip: null}`), `splitClip` (returns `{..., selectedClip: null}`).

- [ ] **Step 1: Failing tests** — add to `song-store.test.ts`:
```ts
describe('éditeur de clip (open/close)', () => {
  beforeEach(() => useSongStore.getState().reset());
  it('openClipEditor pose editingClip (et sélectionne le clip)', () => {
    useSongStore.getState().openClipEditor(0, 0);
    expect(useSongStore.getState().editingClip).toEqual({ lane: 0, index: 0 });
    expect(useSongStore.getState().selectedClip).toEqual({ lane: 0, index: 0 });
  });
  it('closeClipEditor remet à null', () => {
    const s = useSongStore.getState();
    s.openClipEditor(0, 0);
    s.closeClipEditor();
    expect(useSongStore.getState().editingClip).toBeNull();
  });
  it('deleteClip ferme l’éditeur', () => {
    const s = useSongStore.getState();
    s.drawClip(0, 0, 1);
    s.openClipEditor(0, 0);
    s.deleteClip(0, 0);
    expect(useSongStore.getState().editingClip).toBeNull();
  });
  it('splitClip ferme l’éditeur', () => {
    const s = useSongStore.getState();
    s.drawClip(0, 0, 2);
    s.openClipEditor(0, 0);
    s.splitClip(0, 0, 1);
    expect(useSongStore.getState().editingClip).toBeNull();
  });
});
```

- [ ] **Step 2: Run → FAIL** — `wsl -e bash -lic 'cd ~/dev/sideseek && npx vitest run src/renderer/arrangement/song-store.test.ts'`

- [ ] **Step 3: Implement** — in `song-store.ts`:
Add to `SongState` interface (after `selectedClip`):
```ts
  editingClip: { lane: LaneRef; index: number } | null;
```
and (near the clip actions):
```ts
  openClipEditor: (lane: LaneRef, index: number) => void;
  closeClipEditor: () => void;
```
Initial state + `reset` + `loadSong` add `editingClip: null` (alongside `selectedClip: null`).
Add the actions:
```ts
  openClipEditor: (lane, index) => set({ editingClip: { lane, index }, selectedClip: { lane, index } }),
  closeClipEditor: () => set({ editingClip: null }),
```
In `deleteClip` and `splitClip`, add `editingClip: null` to the returned object (next to the existing `selectedClip: null`).

- [ ] **Step 4: Run → PASS + typecheck** — `wsl -e bash -lic 'cd ~/dev/sideseek && npx vitest run src/renderer/arrangement/song-store.test.ts && npm run typecheck'`

- [ ] **Step 5: Commit**
```bash
wsl -e bash -lic 'cd ~/dev/sideseek && git add src/renderer/arrangement/song-store.ts src/renderer/arrangement/song-store.test.ts && git commit -m ":sparkles: song-store — état editingClip + open/close (ferme sur delete/split) (#15)

Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>"'
```

---

## Task 3: Actions d'édition de contenu `setClip*`

**Files:** Modify `src/renderer/arrangement/song-store.ts` + `src/renderer/arrangement/song-store.test.ts`.

Read the import line (it imports `FxKind`? No — `FxKind` is exported from `./voices` / `../../shared/song-schema`'s `FX_KINDS`). Use `FX_KINDS`/`FxClip`'s fxKind type. Import `FxKind` from `../audio/voices` OR type it inline as `'riser' | 'impact' | 'downlifter'`. Prefer importing the existing `FxKind` from `../audio/voices`.

- [ ] **Step 1: Failing tests** — add to `song-store.test.ts`:
```ts
import { SongSchema } from '../../shared/song-schema';

describe('édition du contenu de clip', () => {
  beforeEach(() => useSongStore.getState().reset());
  it('setClipStep toggle le bon pas du bon clip drum, song reste valide', () => {
    const s = useSongStore.getState();
    s.drawClip(0, 0, 1); // clip drum vide (16 pas)
    s.setClipStep(0, 0, 4, true);
    const clip = useSongStore.getState().song.lanes[0].clips[0];
    expect(clip.steps[4]).toBe(true);
    expect(clip.steps[3]).toBe(false);
    expect(clip.steps).toHaveLength(16); // longueur préservée
    expect(SongSchema.safeParse(useSongStore.getState().song).success).toBe(true);
  });
  it('setClipNote ajoute puis retire une note dans le lead', () => {
    const s = useSongStore.getState();
    s.drawClip('lead', 0, 1);
    s.setClipNote('lead', 0, 0, 'C4', true);
    expect(useSongStore.getState().song.lead!.clips[0].notes[0]).toContain('C4');
    s.setClipNote('lead', 0, 0, 'C4', false);
    expect(useSongStore.getState().song.lead!.clips[0].notes[0]).not.toContain('C4');
  });
  it('setClipChord remplace l’accord d’un clip pad', () => {
    const s = useSongStore.getState();
    s.drawClip({ aux: 1 }, 0, 1); // pad
    s.setClipChord({ aux: 1 }, 0, ['A3', 'C4', 'E4']);
    const clip = useSongStore.getState().song.aux[1].clips[0] as { chord: string[] };
    expect(clip.chord).toEqual(['A3', 'C4', 'E4']);
  });
  it('setClipFxKind change le type d’un clip fx', () => {
    const s = useSongStore.getState();
    s.drawClip({ aux: 2 }, 0, 2); // fx (riser par défaut)
    s.setClipFxKind({ aux: 2 }, 0, 'impact');
    const clip = useSongStore.getState().song.aux[2].clips[0] as { fxKind: string };
    expect(clip.fxKind).toBe('impact');
  });
});
```

- [ ] **Step 2: Run → FAIL** — `wsl -e bash -lic 'cd ~/dev/sideseek && npx vitest run src/renderer/arrangement/song-store.test.ts'`

- [ ] **Step 3: Implement** — in `song-store.ts`, import the fx kind type:
```ts
import type { FxKind } from '../audio/voices';
```
Add to `SongState` interface:
```ts
  setClipStep: (lane: LaneRef, index: number, step: number, on: boolean) => void;
  setClipNote: (lane: LaneRef, index: number, step: number, pitch: string, on: boolean) => void;
  setClipChord: (lane: LaneRef, index: number, chord: string[]) => void;
  setClipFxKind: (lane: LaneRef, index: number, fxKind: FxKind) => void;
```
Add the actions (after `setLevel` or near the clip actions):
```ts
  setClipStep: (lane, index, step, on) =>
    set((s) => {
      const clips = readClips(s.song, lane);
      const clip = clips[index] as { steps?: boolean[] } | undefined;
      if (!clip?.steps || step < 0 || step >= clip.steps.length) return {};
      const steps = clip.steps.map((v, i) => (i === step ? on : v));
      const next = clips.map((c, i) => (i === index ? { ...c, steps } : c));
      return { song: writeClips(s.song, lane, next as typeof clips) };
    }),

  setClipNote: (lane, index, step, pitch, on) =>
    set((s) => {
      const clips = readClips(s.song, lane);
      const clip = clips[index] as { notes?: string[][] } | undefined;
      if (!clip?.notes || step < 0 || step >= clip.notes.length) return {};
      const cell = clip.notes[step] ?? [];
      const nextCell = on
        ? (cell.includes(pitch) ? cell : [...cell, pitch])
        : cell.filter((p) => p !== pitch);
      const notes = clip.notes.map((c, i) => (i === step ? nextCell : c));
      const next = clips.map((c, i) => (i === index ? { ...c, notes } : c));
      return { song: writeClips(s.song, lane, next as typeof clips) };
    }),

  setClipChord: (lane, index, chord) =>
    set((s) => {
      const clips = readClips(s.song, lane);
      if (!clips[index]) return {};
      const next = clips.map((c, i) => (i === index ? { ...c, chord } : c));
      return { song: writeClips(s.song, lane, next as typeof clips) };
    }),

  setClipFxKind: (lane, index, fxKind) =>
    set((s) => {
      const clips = readClips(s.song, lane);
      if (!clips[index]) return {};
      const next = clips.map((c, i) => (i === index ? { ...c, fxKind } : c));
      return { song: writeClips(s.song, lane, next as typeof clips) };
    }),
```

- [ ] **Step 4: Run → PASS + full suite + typecheck** — `wsl -e bash -lic 'cd ~/dev/sideseek && npx vitest run && npm run typecheck'`

- [ ] **Step 5: Commit**
```bash
wsl -e bash -lic 'cd ~/dev/sideseek && git add src/renderer/arrangement/song-store.ts src/renderer/arrangement/song-store.test.ts && git commit -m ":sparkles: song-store — édition du contenu de clip (step/note/chord/fxKind) (#15)

Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>"'
```

---

## Task 4: Ouverture au double-clic (`Clip` + `Lane`)

**Files:** Modify `src/renderer/arrangement/Clip.tsx` + `src/renderer/arrangement/Lane.tsx`.

No unit test (interaction) — covered by Task 2 store tests + browser validation in Task 5.

- [ ] **Step 1: `Clip.tsx` — prop `onDoubleClick`**
Add `onDoubleClick?: (e: React.MouseEvent) => void;` to `SharedClipProps`. On the clip root `div`, add:
```tsx
onDoubleClick={(e) => { e.stopPropagation(); onDoubleClick?.(e); }}
```
(stopPropagation pour ne pas déclencher le double-clic « créer un clip » du fond de lane.)

- [ ] **Step 2: `Lane.tsx` — câbler `openClipEditor`**
Read `Lane.tsx`. Add `const openClipEditor = useSongStore((s) => s.openClipEditor);`. On each of the three `<Clip>` renders (aux, lead, drum branches), add the prop:
```tsx
onDoubleClick={() => openClipEditor(ref, i)}
```
(`ref` est la `LaneRef` de la lane, `i` l'index du clip — déjà en portée dans chaque `.map`.)

- [ ] **Step 3: typecheck + suite** — `wsl -e bash -lic 'cd ~/dev/sideseek && npm run typecheck && npx vitest run'` → green (les tests d'arrangement existants ne régressent pas).

- [ ] **Step 4: Commit**
```bash
wsl -e bash -lic 'cd ~/dev/sideseek && git add src/renderer/arrangement/Clip.tsx src/renderer/arrangement/Lane.tsx && git commit -m ":sparkles: arrangement — double-clic sur un clip ouvre l'\''éditeur (#15)

Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>"'
```

---

## Task 5: Panneau `ClipEditor` + rendu

**Files:** Create `src/renderer/arrangement/ClipEditor.tsx` + `src/renderer/arrangement/ClipEditor.test.tsx` ; Modify `src/renderer/arrangement/ArrangementView.tsx`.

Read for reference: `StepCell` props in `primitives.tsx` (`{ active, accent, color, playhead, dim, onClick, onRemove }`), `PianoRoll` props (Task 1), `LANES` in `lanes.ts` (to map `editingClip.lane` → meta name/color), `pitchRange` in `../../shared/scales`. The lead key is `song.lead.key`. `useAudioEngine` exposes `audition(trackIndex)` / `auditionLead(notes)` — but the engine instance lives at App root, not easily reachable here; **audition is optional**: if no easy hook is available from within `arrangement/`, omit audition (the spec lists it as "si peu coûteux"). Do NOT thread the engine through props just for this — omit audition rather than over-wire.

- [ ] **Step 1: Failing test** — `ClipEditor.test.tsx`:
```tsx
import { describe, it, expect, afterEach } from 'vitest';
import { render, cleanup } from '@testing-library/react';
import { ClipEditor } from './ClipEditor';
import { useSongStore } from './song-store';

afterEach(() => cleanup());

describe('ClipEditor', () => {
  it('ne rend rien quand aucun clip n’est en édition', () => {
    useSongStore.getState().reset();
    const { container } = render(<ClipEditor />);
    expect(container.firstChild).toBeNull();
  });
  it('rend la grille de pas pour un clip drum', () => {
    const s = useSongStore.getState();
    s.reset();
    s.drawClip(0, 0, 1); // clip drum 1 mesure
    s.openClipEditor(0, 0);
    render(<ClipEditor />);
    // 16 StepCell (cellules carrées) pour 1 mesure
    expect(document.querySelectorAll('.aspect-square').length).toBe(16);
  });
  it('rend le sélecteur de fxKind pour un clip fx', () => {
    const s = useSongStore.getState();
    s.reset();
    s.drawClip({ aux: 2 }, 0, 2);
    s.openClipEditor({ aux: 2 }, 0);
    render(<ClipEditor />);
    expect(document.body.textContent).toMatch(/Riser/i);
    expect(document.body.textContent).toMatch(/Impact/i);
  });
});
```
> `StepCell` uses `className="... aspect-square ..."` — that's the count anchor. If a different stable selector fits better after reading `StepCell`, adapt, but assert 16 step cells for a 1-bar drum clip.

- [ ] **Step 2: Run → FAIL** — `wsl -e bash -lic 'cd ~/dev/sideseek && npx vitest run src/renderer/arrangement/ClipEditor.test.tsx'`

- [ ] **Step 3: Implement `ClipEditor.tsx`**
```tsx
import { useSongStore } from './song-store';
import { LANES } from './lanes';
import { StepCell } from '../components/primitives';
import { PianoRoll } from '../components/PianoRoll';
import { pitchRange } from '../../shared/scales';
import { FX_KINDS } from '../../shared/song-schema';
import type { FxKind } from '../audio/voices';

const PAD_PITCHES = pitchRange(3, 4).reverse(); // 24 hauteurs chromatiques, aiguës en haut

export function ClipEditor() {
  const editingClip = useSongStore((s) => s.editingClip);
  const song = useSongStore((s) => s.song);
  const close = useSongStore((s) => s.closeClipEditor);
  const setClipStep = useSongStore((s) => s.setClipStep);
  const setClipNote = useSongStore((s) => s.setClipNote);
  const setClipChord = useSongStore((s) => s.setClipChord);
  const setClipFxKind = useSongStore((s) => s.setClipFxKind);

  if (!editingClip) return null;
  const { lane, index } = editingClip;
  const meta = LANES.find((l) =>
    typeof l.ref === 'object' && typeof lane === 'object' ? l.ref.aux === lane.aux : l.ref === lane,
  );
  // Récupère le clip ciblé selon le type de lane.
  const isAux = typeof lane === 'object';
  const clip = isAux ? song.aux[lane.aux]?.clips[index]
    : lane === 'lead' ? song.lead?.clips[index]
    : song.lanes[lane].clips[index];
  if (!clip || !meta) return null;

  const headerLabel = `${meta.name} · mesures ${clip.startBar + 1}–${clip.startBar + clip.lengthBars}`;
  const color = meta.color;

  return (
    <div className="shrink-0 h-[210px] border-t border-edge bg-surface flex flex-col">
      <div className="h-9 shrink-0 flex items-center justify-between px-4 border-b border-edge">
        <span className="font-mono text-[11px] tracking-wide" style={{ color }}>{headerLabel}</span>
        <button onClick={close} className="text-muted hover:text-txt text-[13px]" title="Fermer l'éditeur" aria-label="Fermer l'éditeur">✕</button>
      </div>
      <div className="flex-1 min-h-0 overflow-auto p-3">
        {/* drum / rumble : grille de pas */}
        {'steps' in clip && (
          <div className="flex gap-[3px]">
            {clip.steps.map((on, i) => (
              <div key={i} className={'flex-1 min-w-0' + ((i + 1) % 16 === 0 && i + 1 < clip.steps!.length ? ' mr-2' : (i + 1) % 4 === 0 ? ' mr-1' : '')}>
                <StepCell active={on} color={color} onClick={() => setClipStep(lane, index, i, !on)} />
              </div>
            ))}
          </div>
        )}
        {/* lead : piano-roll */}
        {'notes' in clip && song.lead && (
          <PianoRoll
            numSteps={clip.lengthBars * 16}
            currentStep={-1}
            notes={clip.notes}
            keyInfo={song.lead.key}
            onToggle={(step, pitch, on) => setClipNote(lane, index, step, pitch, on)}
            onAudition={() => {}}
          />
        )}
        {/* pad : choix d'accord (colonne chromatique) */}
        {'chord' in clip && (
          <div>
            <div className="font-mono text-[10px] text-muted mb-2">Accord : {clip.chord.join(' · ') || '—'}</div>
            <div className="flex flex-wrap gap-1.5">
              {PAD_PITCHES.map((p) => {
                const on = clip.chord.includes(p);
                return (
                  <button
                    key={p}
                    onClick={() => setClipChord(lane, index, on ? clip.chord.filter((x) => x !== p) : [...clip.chord, p])}
                    className={'px-2 h-7 rounded font-mono text-[11px] border transition ' + (on ? 'border-transparent text-deep' : 'border-edge text-muted hover:text-txt')}
                    style={on ? { background: color } : undefined}
                  >
                    {p}
                  </button>
                );
              })}
            </div>
          </div>
        )}
        {/* fx : type d'effet */}
        {'fxKind' in clip && (
          <div className="flex items-center gap-2">
            {FX_KINDS.map((k) => {
              const on = clip.fxKind === k;
              const labels: Record<FxKind, string> = { riser: 'Riser', impact: 'Impact', downlifter: 'Downlifter' };
              return (
                <button
                  key={k}
                  onClick={() => setClipFxKind(lane, index, k)}
                  className={'px-3 h-8 rounded-md font-mono text-[12px] border transition ' + (on ? 'border-transparent text-deep' : 'border-edge text-muted hover:text-txt')}
                  style={on ? { background: color } : undefined}
                >
                  {labels[k]}
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
```
> Notes : `clip` est un type union ; les gardes `'steps' in clip` / `'notes' in clip` / `'chord' in clip` / `'fxKind' in clip` discriminent. Si TypeScript ne narrow pas suffisamment le type union du clip via `in`, caster localement (`(clip as { steps: boolean[] }).steps`) — garder les casts minimaux. `StepCell` n'a pas de `aria-pressed` ; le test compte `.aspect-square`. Le `mr-2`/`mr-1` donne la séparation visuelle par mesure/temps.

- [ ] **Step 4: Rendre dans `ArrangementView.tsx`**
Read `ArrangementView` (le `default export` rend `<div className="h-full flex flex-col"><ArrangeToolbar /><ArrangeZone /><StatusBar /></div>`). Importer `ClipEditor` et l'insérer **entre `ArrangeZone` et `StatusBar`** :
```tsx
import { ClipEditor } from './ClipEditor';
// ...
return (
  <div className="h-full flex flex-col">
    <ArrangeToolbar />
    <ArrangeZone />
    <ClipEditor />
    <StatusBar />
  </div>
);
```
(`ClipEditor` rend `null` quand aucun clip n'est édité → aucun impact quand fermé.)

- [ ] **Step 5: Run → PASS + full suite + typecheck**
`wsl -e bash -lic 'cd ~/dev/sideseek && npx vitest run && npm run typecheck'`

- [ ] **Step 6: Validation navigateur**
Dev server (`npm run dev`, http://localhost:5173). Onglet Arrangement : « Envoyer la boucle » (crée des clips drum+lead), puis double-clic sur le clip KICK → panneau bas avec grille de 16 pas ; toggler un pas → `aria`/classe active change. Double-clic sur le clip ACID LEAD → piano-roll. Dessiner un clip pad (lane ATMOS PAD) puis double-clic → colonne d'accord. Idem fx → segmenté Riser/Impact/Downlifter. Fermer (✕). Console propre (hors bridges attendus). (Le contrôleur peut faire cette étape.)

- [ ] **Step 7: Commit**
```bash
wsl -e bash -lic 'cd ~/dev/sideseek && git add -A && git commit -m ":sparkles: arrangement — panneau éditeur de clip (grille/piano-roll/accord/fx) (#15)

Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>"'
```

---

## Notes d'exécution

- **TDD** sur le déterministe (PianoRoll numSteps, store editingClip + setClip*) et un test de rendu léger pour ClipEditor. Les interactions souris (double-clic, édition) sont validées au navigateur.
- **YAGNI** : toggle on/off des pas (pas de vélocité fine) ; audition omise si non trivialement accessible depuis `arrangement/` ; pas de drag de notes.
- **Sécurité** : aucune (UI renderer pure).
- Travailler sur une branche dédiée `feat/arrangement-sp3b`. Une fois mergé : **clôturer #15** (épic SP3 complet).
