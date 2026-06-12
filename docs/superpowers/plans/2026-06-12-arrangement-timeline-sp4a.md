# SP4a — Mixage, solo & transport — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ajouter l'onglet/vue **Mixage** (console du morceau), rendre le **solo audible** en arrangement, unifier le **BPM** par vue, et persister le **song** dans les projets nommés.

**Architecture:** `AppView` gagne `'mixage'` (3e vue) ; un `MixerView` réutilise `Fader`/`Knob`/`VuMeter` pour éditer des champs **existants** du `Song` via de nouvelles actions store. Le moteur gate les gains d'arrangement par solo (en plus du mute) à partir du `soloed` du song-store. La TopBar lit le BPM selon la vue. `saveProject` transporte le `song` (renderer → preload → handler).

**Tech Stack:** TypeScript, Zustand, Zod, Tone.js, React + Tailwind, Vitest.

> Spec : `docs/superpowers/specs/2026-06-12-arrangement-timeline-sp4a-design.md`. Issue #16 (SP4a).
> WSL : `wsl -e bash -lic 'cd ~/dev/sideseek && npm <cmd>'`. Test ciblé : `npx vitest run <chemin>`.
> Si `.git/index.lock` : `rm -f .git/index.lock`. CRLF = bénin.

---

## File Structure

| Fichier | Responsabilité | Action |
|---|---|---|
| `src/renderer/store/ui-store.ts` | `AppView += 'mixage'` | Modifier |
| `src/renderer/store/ui-store.test.ts` | test vue mixage | Modifier |
| `src/renderer/components/TopBar.tsx` | onglet Mixage actif + BPM par vue | Modifier |
| `src/renderer/App.tsx` | router `MixerView` si `view==='mixage'` | Modifier |
| `src/renderer/audio/useAudioEngine.ts` | mode arrangement pour `mixage` + push solo song | Modifier |
| `src/renderer/arrangement/song-store.ts` | `setBpm`/`setLaneSend`/`patchMaster`/`patchReverbBus`/`patchDelayBus` | Modifier |
| `src/renderer/arrangement/song-store.test.ts` | tests des actions | Modifier |
| `src/renderer/audio/engine.ts` | `arrangementSoloed` + `setArrangementSolo` + gate solo `applySong` | Modifier |
| `src/renderer/audio/engine.test.ts` | test gate solo | Modifier |
| `src/renderer/arrangement/MixerView.tsx` | console (tranches lane + master) | Créer |
| `src/renderer/projects/{actions,client}.ts`, `src/preload/index.ts`, `src/main/ipc/storage-handler.ts` | `saveProject` transporte/persiste le song | Modifier |
| `src/renderer/projects/actions.test.ts` | test save inclut song | Modifier |

---

## Task 1: 3e vue `mixage` (state + onglet + route + mode moteur)

**Files:** Modify `ui-store.ts` (+test), `TopBar.tsx`, `App.tsx`, `useAudioEngine.ts`.

- [ ] **Step 1: Failing test** — add to `ui-store.test.ts`:
```ts
it("setView('mixage') bascule sur la vue mixage", () => {
  useUiStore.getState().setView('mixage');
  expect(useUiStore.getState().view).toBe('mixage');
});
```

- [ ] **Step 2: Run → FAIL** (type error: `'mixage'` not assignable) — `wsl -e bash -lic 'cd ~/dev/sideseek && npx vitest run src/renderer/store/ui-store.test.ts'`

- [ ] **Step 3: Implement** — `ui-store.ts`:
```ts
export type AppView = 'sandbox' | 'arrangement' | 'mixage';
```

- [ ] **Step 4: TopBar — activer l'onglet Mixage** — in `TopBar.tsx`, replace the disabled Mixage button:
```tsx
<button onClick={() => setView('mixage')} className={tabCls(view === 'mixage')}>
  Mixage
</button>
```

- [ ] **Step 5: App — router la vue mixage** — in `App.tsx`, import `MixerView` and change the routing (the `MixerView` component is created in Task 6; import it now and route to it). Replace the `view === 'sandbox' ? (...) : (<ArrangementView/>)` ternary so the else branch distinguishes arrangement vs mixage:
```tsx
import MixerView from './arrangement/MixerView';
// ...
{view === 'sandbox' ? (
  /* …bloc 3 colonnes inchangé… */
) : view === 'arrangement' ? (
  <div className="flex-1 min-h-0"><ArrangementView /></div>
) : (
  <div className="flex-1 min-h-0"><MixerView /></div>
)}
```
> `MixerView` n'existe pas encore (Task 6). Pour garder le build vert entre Task 1 et Task 6, créer un **stub minimal** `src/renderer/arrangement/MixerView.tsx` maintenant :
> ```tsx
> export default function MixerView() { return <div className="h-full grid place-items-center text-muted font-mono text-sm">Mixage — à venir</div>; }
> ```
> (Task 6 le remplacera par la vraie console.)

- [ ] **Step 6: useAudioEngine — mode moteur pour mixage** — in `useAudioEngine.ts`, the engine mode currently is `engine.setMode(view === 'arrangement' ? 'arrangement' : 'sandbox')` (init + the view subscription). Change BOTH spots to: `engine.setMode(s.view === 'sandbox' ? 'sandbox' : 'arrangement')` (init uses `lastView`/`useUiStore.getState().view`). Net effect: `mixage` plays the song like arrangement.

- [ ] **Step 7: Run → PASS + typecheck + full suite** — `wsl -e bash -lic 'cd ~/dev/sideseek && npx vitest run && npm run typecheck'`

- [ ] **Step 8: Commit**
```bash
wsl -e bash -lic 'cd ~/dev/sideseek && git add -A && git commit -m ":sparkles: shell — 3e vue Mixage (onglet actif, route, mode moteur arrangement) (#16)

Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>"'
```

---

## Task 2: Actions store (BPM, sends, master)

**Files:** Modify `song-store.ts` + `song-store.test.ts`.

Read `song-store.ts`: `clamp`, the `setLevel` action (drum/lead/aux branches via `isAux`), the `SongState` interface, `Song['master']` shape (`sidechainAmount`, `sidechainRelease`, `reverbBus {size,decay,mix}`, `delayBus {time,feedback,mix}`, `level`).

- [ ] **Step 1: Failing tests** — add to `song-store.test.ts`:
```ts
describe('mixage (SP4a)', () => {
  beforeEach(() => useSongStore.getState().reset());
  it('setBpm clampe 60-250', () => {
    useSongStore.getState().setBpm(300);
    expect(useSongStore.getState().song.bpm).toBe(250);
    useSongStore.getState().setBpm(10);
    expect(useSongStore.getState().song.bpm).toBe(60);
  });
  it('setLaneSend règle le send d’une lane drum', () => {
    useSongStore.getState().setLaneSend(0, 'reverb', 0.7);
    expect(useSongStore.getState().song.lanes[0].sends.reverb).toBeCloseTo(0.7);
  });
  it('setLaneSend règle le send d’une lane aux', () => {
    useSongStore.getState().setLaneSend({ aux: 0 }, 'delay', 0.3);
    expect(useSongStore.getState().song.aux[0].sends.delay).toBeCloseTo(0.3);
  });
  it('patchMaster / patchReverbBus / patchDelayBus fusionnent, song reste valide', () => {
    const s = useSongStore.getState();
    s.patchMaster({ level: 0.5, sidechainAmount: 0.9 });
    s.patchReverbBus({ mix: 0.4 });
    s.patchDelayBus({ feedback: 0.6 });
    const m = useSongStore.getState().song.master;
    expect(m.level).toBeCloseTo(0.5);
    expect(m.sidechainAmount).toBeCloseTo(0.9);
    expect(m.reverbBus.mix).toBeCloseTo(0.4);
    expect(m.delayBus.feedback).toBeCloseTo(0.6);
    expect(SongSchema.safeParse(useSongStore.getState().song).success).toBe(true);
  });
});
```
(Ensure `SongSchema` is imported in the test file — it already is from prior tasks.)

- [ ] **Step 2: Run → FAIL** — `wsl -e bash -lic 'cd ~/dev/sideseek && npx vitest run src/renderer/arrangement/song-store.test.ts'`

- [ ] **Step 3: Implement** — add to `SongState` interface:
```ts
  setBpm: (v: number) => void;
  setLaneSend: (lane: LaneRef, bus: 'reverb' | 'delay', v: number) => void;
  patchMaster: (patch: Partial<Pick<Song['master'], 'sidechainAmount' | 'sidechainRelease' | 'level'>>) => void;
  patchReverbBus: (patch: Partial<Song['master']['reverbBus']>) => void;
  patchDelayBus: (patch: Partial<Song['master']['delayBus']>) => void;
```
Add the actions (near `setLevel`):
```ts
  setBpm: (v) => set((s) => ({ song: { ...s.song, bpm: clamp(Math.round(v), 60, 250) } })),

  setLaneSend: (lane, bus, v) =>
    set((s) => {
      const val = clamp(v, 0, 1);
      if (isAux(lane)) {
        return { song: { ...s.song, aux: s.song.aux.map((l, i) => (i === lane.aux ? { ...l, sends: { ...l.sends, [bus]: val } } as AuxLane : l)) } };
      }
      if (lane === 'lead') {
        return s.song.lead ? { song: { ...s.song, lead: { ...s.song.lead, sends: { ...s.song.lead.sends, [bus]: val } } } } : {};
      }
      return { song: { ...s.song, lanes: s.song.lanes.map((l, i) => (i === lane ? { ...l, sends: { ...l.sends, [bus]: val } } : l)) as Song['lanes'] } };
    }),

  patchMaster: (patch) => set((s) => ({ song: { ...s.song, master: { ...s.song.master, ...patch } } })),
  patchReverbBus: (patch) => set((s) => ({ song: { ...s.song, master: { ...s.song.master, reverbBus: { ...s.song.master.reverbBus, ...patch } } } })),
  patchDelayBus: (patch) => set((s) => ({ song: { ...s.song, master: { ...s.song.master, delayBus: { ...s.song.master.delayBus, ...patch } } } })),
```

- [ ] **Step 4: Run → PASS + full suite + typecheck** — `wsl -e bash -lic 'cd ~/dev/sideseek && npx vitest run && npm run typecheck'`

- [ ] **Step 5: Commit**
```bash
wsl -e bash -lic 'cd ~/dev/sideseek && git add src/renderer/arrangement/song-store.ts src/renderer/arrangement/song-store.test.ts && git commit -m ":sparkles: song-store — setBpm/setLaneSend/patchMaster (mixage) (#16)

Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>"'
```

---

## Task 3: Solo audible en arrangement (engine)

**Files:** Modify `engine.ts` + `engine.test.ts` + `useAudioEngine.ts`.

Read `engine.ts`: the `applySong` method — the three gain assignment lines (`this.trackGains[i].gain.value = lane.muted ? 0 : lane.level;` for drums; `this.leadGain.gain.value = l.muted ? 0 : l.level;`; `this.auxGains[i].gain.value = lane.muted ? 0 : lane.level;`). Note existing test getters (e.g. tests read `(engine as any).trackGains[i].gain.value`).

- [ ] **Step 1: Failing test** — add to `engine.test.ts` (mirror the existing aux/solo test setup; `makeEmptySong`, `setMode('arrangement')`, `await engine.start()`):
```ts
it('applySong : un solo coupe les autres lanes (drums)', async () => {
  const engine = new AudioEngine();
  engine.setMode('arrangement');
  const song = makeEmptySong();
  await engine.start();
  engine.setArrangementSolo([false, true, false, false, false, false, false, false]); // solo lane 1 (clap)
  engine.applySong(song);
  expect((engine as any).trackGains[1].gain.value).toBeGreaterThan(0); // soloée audible
  expect((engine as any).trackGains[0].gain.value).toBe(0);            // les autres coupées
  expect((engine as any).trackGains[2].gain.value).toBe(0);
  engine.dispose();
});
it('applySong : sans solo, seules les lanes mutées sont coupées', async () => {
  const engine = new AudioEngine();
  engine.setMode('arrangement');
  const song = makeEmptySong();
  song.lanes[0].muted = true;
  await engine.start();
  engine.setArrangementSolo([false, false, false, false, false, false, false, false]);
  engine.applySong(song);
  expect((engine as any).trackGains[0].gain.value).toBe(0); // mutée
  expect((engine as any).trackGains[1].gain.value).toBeGreaterThan(0);
  engine.dispose();
});
```

- [ ] **Step 2: Run → FAIL** (`setArrangementSolo` undefined) — `wsl -e bash -lic 'cd ~/dev/sideseek && npx vitest run src/renderer/audio/engine.test.ts'`

- [ ] **Step 3: Implement in `engine.ts`**
Add field near the other state: `private arrangementSoloed: boolean[] = [];`
Add method (near `setSolo`):
```ts
  /** Solo d'arrangement (par index : 0-3 drums, 4 lead, 5-7 aux). Réapplique les gains du song. */
  setArrangementSolo(soloed: boolean[]) {
    this.arrangementSoloed = soloed;
    if (this.built && this.mode === 'arrangement' && this.song) this.applySong(this.song);
  }
```
In `applySong`, compute `const anySolo = this.arrangementSoloed.some(Boolean);` near the top of the lane application, and change the three gain lines:
- drums (in `song.lanes.forEach((lane, i) => ...`): 
  `this.trackGains[i].gain.value = !lane.muted && (!anySolo || this.arrangementSoloed[i]) ? lane.level : 0;`
- lead (`if (song.lead) { const l = song.lead; ... }`):
  `this.leadGain.gain.value = !l.muted && (!anySolo || this.arrangementSoloed[4]) ? l.level : 0;`
- aux (in `song.aux.forEach((lane, i) => ...`):
  `this.auxGains[i].gain.value = !lane.muted && (!anySolo || this.arrangementSoloed[5 + i]) ? lane.level : 0;`
(`arrangementSoloed` défaut `[]` → `anySolo=false` → comportement actuel quand aucun solo.)

- [ ] **Step 4: useAudioEngine — pousser le solo du song**
In `useAudioEngine.ts`, after the song subscription block, add a soloed subscription:
```ts
let lastSoloed = useSongStore.getState().soloed;
engine.setArrangementSolo(lastSoloed);
const unsubSolo = useSongStore.subscribe((s) => {
  if (s.soloed !== lastSoloed) {
    lastSoloed = s.soloed;
    engine.setArrangementSolo(s.soloed);
  }
});
```
and add `unsubSolo();` to the cleanup return.

- [ ] **Step 5: Run → PASS + full suite + typecheck** — `wsl -e bash -lic 'cd ~/dev/sideseek && npx vitest run && npm run typecheck'`
If the engine test mock lacks something, mirror the existing engine aux tests.

- [ ] **Step 6: Commit**
```bash
wsl -e bash -lic 'cd ~/dev/sideseek && git add src/renderer/audio/engine.ts src/renderer/audio/engine.test.ts src/renderer/audio/useAudioEngine.ts && git commit -m ":sparkles: engine — solo audible en arrangement (gate gains par solo du song) (#16)

Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>"'
```

---

## Task 4: BPM unifié par vue (TopBar)

**Files:** Modify `TopBar.tsx`.

No unit test (UI wiring; song-store `setBpm` tested in Task 2) — browser-validated in Task 6.

- [ ] **Step 1: Implement** — in `TopBar.tsx` `TransportControls` (and wherever BPM is read), read the view and pick the source:
```tsx
import { useUiStore } from '../store/ui-store';
import { useSongStore } from '../arrangement/song-store';
// inside TransportControls:
const view = useUiStore((s) => s.view);
const patternBpm = usePatternStore((s) => s.pattern.bpm);
const setPatternBpm = usePatternStore((s) => s.setBpm);
const songBpm = useSongStore((s) => s.song.bpm);
const setSongBpm = useSongStore((s) => s.setBpm);
const inArrangement = view !== 'sandbox';
const bpm = inArrangement ? songBpm : patternBpm;
const setBpm = inArrangement ? setSongBpm : setPatternBpm;
const nudge = (d: number) => setBpm(bpm + d);
```
Leave the JSX (`{bpm}`, the nudge buttons) unchanged — they now reflect the per-view source.

- [ ] **Step 2: typecheck + suite** — `wsl -e bash -lic 'cd ~/dev/sideseek && npm run typecheck && npx vitest run'`
(`TopBar.test.tsx` may exist and assert BPM in sandbox view — it should still pass since default view is sandbox. If a test breaks, read it and adjust only if it asserted the old cross-view behavior.)

- [ ] **Step 3: Commit**
```bash
wsl -e bash -lic 'cd ~/dev/sideseek && git add src/renderer/components/TopBar.tsx && git commit -m ":sparkles: topbar — BPM par vue (pattern en Sandbox, song en arrangement/mixage) (#16)

Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>"'
```

---

## Task 5: Sauvegarde du song nommé (renderer → preload → main)

**Files:** Modify `projects/client.ts`, `preload/index.ts`, `main/ipc/storage-handler.ts`, `projects/actions.ts` (+ `projects/actions.test.ts`).

Read the current `saveProject` chain: `actions.ts` calls `client.saveProject({ id?, name, pattern })`; `client.ts:20-22` types the payload `{ name; pattern; id? }`; `preload/index.ts:46-47` bridge `projects.save(payload: { name; pattern; id? })`; `storage-handler.ts:~46` does `ProjectSchema.parse({ id, name, savedAt, pattern })`. `ProjectSchema` already has `song: SongSchema.nullable().default(null)`.

- [ ] **Step 1: Failing test** — in `projects/actions.test.ts` (read how `client` is mocked there), add:
```ts
it('saveProject transmet le song courant au client', async () => {
  const { useSongStore } = await import('../arrangement/song-store');
  const song = useSongStore.getState().song;
  useProjectStore.getState().setSaved({ id: 'p1', name: 'Projet' }); // ou le setup existant
  await saveProject('Projet');
  // le mock client.saveProject doit avoir reçu { song }
  expect(savedPayload.song).toBe(song); // adapter au nom du spy/mock du fichier
});
```
> Adapter au mécanisme de mock du fichier (le test existant de `saveProject` montre comment `client.saveProject` est espionné — réutiliser ce spy et asserter qu'il reçoit `song`). Le point : `saveProject` passe `song`.

- [ ] **Step 2: Run → FAIL** — `wsl -e bash -lic 'cd ~/dev/sideseek && npx vitest run src/renderer/projects/actions.test.ts'`

- [ ] **Step 3: Implement — 4 points**
1. `src/renderer/projects/client.ts` (lines 20-22): widen the payload type:
```ts
export const saveProject = async (
  p: { name: string; pattern: Pattern; song?: Song | null; id?: string },
): Promise<{ ok: true; meta: ProjectMeta } | { error: string }> => bridge().save(p);
```
(add `import type { Song } from '../../shared/song-schema';`)
2. `src/preload/index.ts` (lines 46-48): widen the bridge payload type:
```ts
    save: (
      payload: { name: string; pattern: Pattern; song?: Song | null; id?: string },
    ): Promise<{ ok: true; meta: ProjectMeta } | { error: string }> => ipcRenderer.invoke('projects:save', payload),
```
(add `import type { Song } from '../shared/song-schema';`)
3. `src/main/ipc/storage-handler.ts` (the `projects:save` handler, ~line 46): include song in the parse:
```ts
const project = ProjectSchema.parse({ id, name: payload.name, savedAt, pattern: payload.pattern, song: payload.song ?? null });
```
(if `payload` is typed locally, widen its type to include `song?: Song | null`; import `Song` from `../../shared/song-schema` if needed.)
4. `src/renderer/projects/actions.ts` (line 46): pass the song:
```ts
const song = useSongStore.getState().song;
const res = await client.saveProject({ id: name ? undefined : currentProject?.id, name: finalName, pattern, song });
```
(`useSongStore` is already imported in actions.ts.)

- [ ] **Step 4: Run → PASS + full suite + typecheck + build** — `wsl -e bash -lic 'cd ~/dev/sideseek && npx vitest run && npm run typecheck'`
(Optionnel : `npm run build` pour valider le bundle main/preload si rapide.)

- [ ] **Step 5: Commit**
```bash
wsl -e bash -lic 'cd ~/dev/sideseek && git add -A && git commit -m ":sparkles: persistance — saveProject transporte et persiste le song (#16)

Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>"'
```

---

## Task 6: `MixerView` (console) + rendu réel

**Files:** Modify `src/renderer/arrangement/MixerView.tsx` (replace the Task 1 stub). No unit test required for the visual layout (the store actions are tested in Task 2) — a light render test is welcome; browser validation in Step 5.

Read for reference: `primitives.tsx` — `Fader({ value, label, color, height, hint, onChange })`, `Knob({ value, label, display, color, size, hint, onChange })`, `VuMeter({ level, peak, height, segs })`. `LANES` (`{ ref, name, inst, color }`). The song-store accessors (mirror `TrackHeader` for level/muted/soloed per lane) + the new Task-2 actions.

- [ ] **Step 1: Light render test** — `src/renderer/arrangement/MixerView.test.tsx`:
```tsx
import { describe, it, expect, afterEach } from 'vitest';
import { render, cleanup } from '@testing-library/react';
import MixerView from './MixerView';
import { useSongStore } from './song-store';

afterEach(() => cleanup());

describe('MixerView', () => {
  it('rend une tranche par lane (8) + une tranche master', () => {
    useSongStore.getState().reset();
    render(<MixerView />);
    // les 8 noms de lane de la maquette
    for (const name of ['KICK', 'SUB BASS', 'RUMBLE', 'CLAP', 'HATS', 'ACID LEAD', 'ATMOS PAD', 'FX / RISER'])
      expect(document.body.textContent).toContain(name);
    expect(document.body.textContent).toMatch(/Master/i);
  });
});
```

- [ ] **Step 2: Run → FAIL** (stub has no lanes) — `wsl -e bash -lic 'cd ~/dev/sideseek && npx vitest run src/renderer/arrangement/MixerView.test.tsx'`

- [ ] **Step 3: Implement `MixerView.tsx`** (replace the stub)
A flex row of channel strips + a master strip. Each lane strip reads its values from the song via the same per-lane access pattern used in `TrackHeader` (drum → `song.lanes[ref]`, lead → `song.lead`, aux → `song.aux[ref.aux]`), with `?.`-guards. Use `Fader` for level (`setLevel`), M/S buttons (`toggleMute`/`toggleSolo`), two small `Knob` for sends (`setLaneSend`), a `VuMeter`. The master strip uses `Knob`/`Fader` bound to `patchMaster`/`patchReverbBus`/`patchDelayBus`. Concrete skeleton:
```tsx
import { useSongStore } from './song-store';
import type { LaneRef } from './song-store';
import { LANES } from './lanes';
import { Fader, Knob, VuMeter } from '../components/primitives';

function laneState(song: ReturnType<typeof useSongStore.getState>['song'], ref: LaneRef) {
  if (typeof ref === 'object') return song.aux[ref.aux];
  if (ref === 'lead') return song.lead ?? undefined;
  return song.lanes[ref];
}

function LaneStrip({ ref, name, color }: { ref: LaneRef; name: string; color: string }) {
  const lane = useSongStore((s) => laneState(s.song, ref));
  const soloed = useSongStore((s) => s.soloed[typeof ref === 'object' ? 5 + ref.aux : ref === 'lead' ? 4 : ref]);
  const setLevel = useSongStore((s) => s.setLevel);
  const setLaneSend = useSongStore((s) => s.setLaneSend);
  const toggleMute = useSongStore((s) => s.toggleMute);
  const toggleSolo = useSongStore((s) => s.toggleSolo);
  if (!lane) return null;
  return (
    <div className="w-24 shrink-0 flex flex-col items-center gap-2 px-2 py-3 border-r border-edge">
      <div className="font-mono text-[10px] tracking-wide truncate w-full text-center" style={{ color }}>{name}</div>
      <div className="flex gap-2">
        <Knob value={lane.sends.reverb} label="Rev" size={32} color={color} onChange={(v) => setLaneSend(ref, 'reverb', v)} />
        <Knob value={lane.sends.delay} label="Dly" size={32} color={color} onChange={(v) => setLaneSend(ref, 'delay', v)} />
      </div>
      <div className="flex items-end gap-2">
        <Fader value={lane.level} color={color} height={120} onChange={(v) => setLevel(ref, v)} />
        <VuMeter level={lane.level} peak={Math.min(1, lane.level + 0.08)} height={120} />
      </div>
      <div className="flex gap-1">
        <button onClick={() => toggleMute(ref)} className={'w-6 h-6 rounded text-[10px] font-mono border border-edge ' + (lane.muted ? 'bg-danger/20 text-danger' : 'text-muted')}>M</button>
        <button onClick={() => toggleSolo(ref)} className={'w-6 h-6 rounded text-[10px] font-mono border border-edge ' + (soloed ? 'bg-acid/20 text-acid' : 'text-muted')}>S</button>
      </div>
    </div>
  );
}

function MasterStrip() {
  const m = useSongStore((s) => s.song.master);
  const patchMaster = useSongStore((s) => s.patchMaster);
  const patchReverbBus = useSongStore((s) => s.patchReverbBus);
  const patchDelayBus = useSongStore((s) => s.patchDelayBus);
  return (
    <div className="w-40 shrink-0 flex flex-col items-center gap-2 px-3 py-3 bg-surface">
      <div className="font-mono text-[10px] tracking-wide text-acid">MASTER</div>
      <div className="flex flex-wrap gap-2 justify-center">
        <Knob value={m.sidechainAmount} label="SC amt" size={34} onChange={(v) => patchMaster({ sidechainAmount: v })} />
        <Knob value={m.sidechainRelease / 2000} label="SC rel" size={34} onChange={(v) => patchMaster({ sidechainRelease: Math.round(v * 2000) })} />
        <Knob value={m.reverbBus.mix} label="Rev mix" size={34} onChange={(v) => patchReverbBus({ mix: v })} />
        <Knob value={m.reverbBus.size} label="Rev size" size={34} onChange={(v) => patchReverbBus({ size: v })} />
        <Knob value={m.delayBus.feedback} label="Dly fb" size={34} onChange={(v) => patchDelayBus({ feedback: v })} />
        <Knob value={m.delayBus.mix} label="Dly mix" size={34} onChange={(v) => patchDelayBus({ mix: v })} />
      </div>
      <Fader value={m.level} label="Master" height={120} onChange={(v) => patchMaster({ level: v })} />
    </div>
  );
}

export default function MixerView() {
  return (
    <div className="h-full flex overflow-auto bg-deep">
      {LANES.map((meta) => (
        <LaneStrip key={meta.name} ref={meta.ref} name={meta.name} color={meta.color} />
      ))}
      <MasterStrip />
    </div>
  );
}
```
> `sidechainRelease` est en ms (0-2000) ; le `Knob` (0-1) le mappe via `/2000` et `*2000`. `reverbBus.decay` (0.1-30) et `delayBus.time` (string) ne sont pas exposés ici pour rester simple (réglables ailleurs) — acceptable pour SP4a ; ne PAS les ajouter si ça complique. Si tu veux les inclure, mappe `decay` en 0-1 via `/30`/`*30` et `time` via un `<select>` des valeurs usuelles `['8n','8n.','4n','3/8','3/16']`.

- [ ] **Step 4: Run → PASS + full suite + typecheck** — `wsl -e bash -lic 'cd ~/dev/sideseek && npx vitest run && npm run typecheck'`

- [ ] **Step 5: Validation navigateur** — dev server, cliquer l'onglet **Mixage** → 8 tranches + master ; bouger un fader → `level` change ; M/S → mute/solo ; un solo coupe les autres lanes (état song.soloed + gains moteur). Vérifier le BPM : en vue Sandbox il reflète `pattern.bpm`, en Arrangement/Mixage `song.bpm` (les changer indépendamment). Console propre (hors bridges attendus). (Le contrôleur peut faire cette étape.)

- [ ] **Step 6: Commit**
```bash
wsl -e bash -lic 'cd ~/dev/sideseek && git add -A && git commit -m ":sparkles: arrangement — MixerView (tranches lane + master) (#16)

Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>"'
```

---

## Notes d'exécution

- **TDD** sur le déterministe (ui-store, song-store actions, engine solo gate, saveProject payload). MixerView/TopBar/Mixage-route = validés au navigateur (les actions sous-jacentes sont testées) ; un test de rendu léger couvre MixerView.
- **YAGNI** : la console expose les params master les plus utiles ; `reverbBus.decay`/`delayBus.time` optionnels. Pas d'EQ/comp par piste (hors scope MVP). Pas d'automation.
- **Sécurité** : aucune (le song s'ajoute à un fichier projet déjà écrit dans `userData/`).
- Travailler sur une branche dédiée `feat/arrangement-sp4a`. Mergé : laisser #16 ouvert (SP4b — tuteur — reste).
