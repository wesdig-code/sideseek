# Lead Legato (Tenue) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a per-lead-track "legato" toggle so each chord/note is held until the next note-bearing step (wrapping at the bar), instead of every hit being a fixed-length stab.

**Architecture:** A boolean `legato` field on the lead track drives a pure step-duration function in `scheduling.ts`; the audio engine converts that step count to seconds (1 step = one 16th note) and passes it as an optional duration to `LeadVoice.triggerChord`. A toggle in `MelodyEditor` flips the field via a store action, and `PianoRoll` draws a decorative tail showing the held extent. Default OFF → existing patterns unchanged.

**Tech Stack:** TypeScript, React, Zustand, Zod, Tone.js, Vitest, @testing-library/react.

**Spec:** `docs/superpowers/specs/2026-06-10-lead-legato-design.md`

**Environment note (WSL):** run every npm/test command through WSL:
`wsl -e bash -lic 'cd ~/dev/sideseek && <cmd>'`. If a commit fails with `index.lock`, run `rm -f .git/index.lock` first (a stale lock recurs in this repo).

---

## File map

| File | Responsibility | Change |
|---|---|---|
| `src/shared/schema.ts` | Pattern/lead Zod schema + `makeEmptyLead` | Add `legato` field (default false); add `legato: false` to `makeEmptyLead`. |
| `src/renderer/store/initial-pattern.ts` | Factory default pattern | Add `legato: false` to the `lead` literal. |
| `src/renderer/audio/scheduling.ts` | Pure event/timing helpers (no Tone) | Add `legatoDurationSteps()`; extend `LeadEvent`/`leadEventsAt` with `durationSteps`. |
| `src/renderer/audio/voices.ts` | Synth voice factories | `LeadVoice.triggerChord` gains optional `duration`. |
| `src/renderer/audio/engine.ts` | Schedules playback | Convert `durationSteps`→seconds, pass to `triggerChord`. |
| `src/renderer/store/pattern-store.ts` | Zustand pattern state | Add `toggleLeadLegato` action. |
| `src/renderer/components/MelodyEditor.tsx` | Lead editor UI | "Tenue" toggle button; pass `legato` to PianoRoll. |
| `src/renderer/components/PianoRoll.tsx` | Piano-roll grid | `legato` prop + decorative held-note tail. |

---

### Task 1: Schema field `legato`

**Files:**
- Modify: `src/shared/schema.ts` (LeadTrackSchema + `makeEmptyLead`)
- Modify: `src/renderer/store/initial-pattern.ts` (lead literal)
- Test: `src/shared/schema.test.ts`

- [ ] **Step 1: Write the failing test**

Add to `src/shared/schema.test.ts`:

```ts
import { LeadTrackSchema } from './schema';

describe('LeadTrackSchema legato', () => {
  const base = {
    notes: Array.from({ length: 16 }, () => [] as string[]),
    velocities: Array(16).fill(0.8),
    key: { root: 'C', scale: 'minor' },
    voiceType: 'supersaw',
    synthParams: { cutoff: 0.5, reso: 0.5, detune: 0.5, release: 0.5 },
    level: 0.7,
    filter: { type: 'lp', cutoff: 4000, resonance: 0.2 },
    sends: { reverb: 0.2, delay: 0.1 },
  };

  it('defaults legato to false when absent', () => {
    expect(LeadTrackSchema.parse(base).legato).toBe(false);
  });

  it('preserves legato true', () => {
    expect(LeadTrackSchema.parse({ ...base, legato: true }).legato).toBe(true);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `wsl -e bash -lic 'cd ~/dev/sideseek && npx vitest run src/shared/schema.test.ts'`
Expected: FAIL — `legato` is `undefined` (field not yet in schema).

- [ ] **Step 3: Add the field to the schema**

In `src/shared/schema.ts`, inside `LeadTrackSchema` (the `z.object({ … })` for the lead), add after the existing fields:

```ts
  legato: z.boolean().default(false),
```

- [ ] **Step 4: Add `legato: false` to `makeEmptyLead`**

Still in `src/shared/schema.ts`, find `makeEmptyLead` (returns a `LeadTrack` literal). Add `legato: false,` to the returned object so the literal satisfies the now-required output type.

- [ ] **Step 5: Add `legato: false` to the initial pattern lead**

In `src/renderer/store/initial-pattern.ts`, the `const lead: LeadTrack = { … }` literal (around line 62): add `legato: false,` to the object.

- [ ] **Step 6: Run test + typecheck**

Run: `wsl -e bash -lic 'cd ~/dev/sideseek && npx vitest run src/shared/schema.test.ts && npm run typecheck'`
Expected: schema tests PASS; typecheck clean (proves every `LeadTrack` literal got the field).

- [ ] **Step 7: Commit**

```bash
wsl -e bash -lic 'cd ~/dev/sideseek && rm -f .git/index.lock && git add src/shared/schema.ts src/shared/schema.test.ts src/renderer/store/initial-pattern.ts && git commit -m ":sparkles: schema — champ lead.legato (défaut false) (#1)

Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>"'
```

---

### Task 2: `legatoDurationSteps` + `durationSteps` on lead events

**Files:**
- Modify: `src/renderer/audio/scheduling.ts`
- Test: `src/renderer/audio/scheduling.test.ts`

- [ ] **Step 1: Write the failing test**

Add to `src/renderer/audio/scheduling.test.ts`:

```ts
import { legatoDurationSteps, leadEventsAt } from './scheduling';

const notesWith = (positions: Record<number, string[]>, len = 16) =>
  Array.from({ length: len }, (_, i) => positions[i] ?? []);

describe('legatoDurationSteps', () => {
  it('counts steps until the next note-bearing step', () => {
    const notes = notesWith({ 0: ['C4'], 8: ['E4'] });
    expect(legatoDurationSteps(notes, 0, 16)).toBe(8);
  });
  it('handles adjacent steps', () => {
    const notes = notesWith({ 0: ['C4'], 1: ['D4'] });
    expect(legatoDurationSteps(notes, 0, 16)).toBe(1);
  });
  it('wraps to the bar end for the last chord', () => {
    const notes = notesWith({ 0: ['C4'], 8: ['E4'] });
    expect(legatoDurationSteps(notes, 8, 16)).toBe(8); // 8 -> wraps to 0
  });
  it('a single chord in the bar holds the whole bar', () => {
    const notes = notesWith({ 4: ['C4'] });
    expect(legatoDurationSteps(notes, 4, 16)).toBe(16);
  });
  it('returns 0 for an empty step', () => {
    expect(legatoDurationSteps(notesWith({}), 3, 16)).toBe(0);
  });
  it('works for 32 steps', () => {
    const notes = notesWith({ 0: ['C4'], 16: ['E4'] }, 32);
    expect(legatoDurationSteps(notes, 0, 32)).toBe(16);
  });
});

describe('leadEventsAt durationSteps', () => {
  const pattern = (legato: boolean) => ({
    numSteps: 16,
    lead: {
      notes: notesWith({ 0: ['C4'], 8: ['E4'] }),
      velocities: Array(16).fill(0.8),
      legato,
    },
  }) as any;

  it('omits durationSteps when legato is off', () => {
    expect(leadEventsAt(pattern(false), 0)?.durationSteps).toBeUndefined();
  });
  it('sets durationSteps when legato is on', () => {
    expect(leadEventsAt(pattern(true), 0)?.durationSteps).toBe(8);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `wsl -e bash -lic 'cd ~/dev/sideseek && npx vitest run src/renderer/audio/scheduling.test.ts'`
Expected: FAIL — `legatoDurationSteps` is not exported.

- [ ] **Step 3: Implement in `scheduling.ts`**

Add the function and extend `LeadEvent`/`leadEventsAt`. Replace the existing `LeadEvent` interface and `leadEventsAt` with:

```ts
export interface LeadEvent {
  notes: string[];
  velocity: number;
  durationSteps?: number; // défini ssi lead.legato
}

/**
 * Nombre de pas pendant lesquels l'accord posé à `step` est tenu en legato :
 * distance jusqu'au prochain pas porteur de notes, en bouclant sur la mesure.
 * Accord seul → toute la mesure. Pas sans notes → 0.
 */
export function legatoDurationSteps(notes: string[][], step: number, numSteps: number): number {
  if (!notes[step] || notes[step].length === 0) return 0;
  for (let d = 1; d <= numSteps; d++) {
    const next = (step + d) % numSteps;
    if (notes[next] && notes[next].length > 0) return d;
  }
  return numSteps;
}

export function leadEventsAt(pattern: Pattern, step: number): LeadEvent | null {
  const lead = pattern.lead;
  if (!lead) return null;
  const notes = lead.notes[step];
  if (!notes || notes.length === 0) return null;
  const ev: LeadEvent = { notes, velocity: lead.velocities[step] ?? 0.8 };
  if (lead.legato) ev.durationSteps = legatoDurationSteps(lead.notes, step, pattern.numSteps);
  return ev;
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `wsl -e bash -lic 'cd ~/dev/sideseek && npx vitest run src/renderer/audio/scheduling.test.ts'`
Expected: PASS (all cases).

- [ ] **Step 5: Commit**

```bash
wsl -e bash -lic 'cd ~/dev/sideseek && rm -f .git/index.lock && git add src/renderer/audio/scheduling.ts src/renderer/audio/scheduling.test.ts && git commit -m ":sparkles: scheduling — legatoDurationSteps + durationSteps sur lead (#1)

Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>"'
```

---

### Task 3: `triggerChord` accepts a duration

**Files:**
- Modify: `src/renderer/audio/voices.ts` (`LeadVoice` interface + `createSupersaw`/`createFmPiano`/`createSoft`)
- Test: `src/renderer/audio/voices.test.ts`

- [ ] **Step 1: Write the failing test**

Add to `src/renderer/audio/voices.test.ts` (the mock's `PolySynth.triggerAttackRelease` is already a `vi.fn`, and `polyInstances` holds each instance):

```ts
describe('LeadVoice triggerChord duration', () => {
  it('uses the per-voice default duration when none is passed', () => {
    const v = createLeadVoice('supersaw');
    v.triggerChord(['C4'], 0, 0.8);
    const synth = polyInstances.at(-1);
    expect(synth.triggerAttackRelease).toHaveBeenCalledWith(['C4'], '16n', 0, 0.8);
  });

  it('forwards an explicit duration', () => {
    const v = createLeadVoice('supersaw');
    v.triggerChord(['C4'], 0, 0.8, 1.5);
    const synth = polyInstances.at(-1);
    expect(synth.triggerAttackRelease).toHaveBeenCalledWith(['C4'], 1.5, 0, 0.8);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `wsl -e bash -lic 'cd ~/dev/sideseek && npx vitest run src/renderer/audio/voices.test.ts'`
Expected: FAIL — `triggerChord` ignores the 4th argument (TS may also error on the extra arg).

- [ ] **Step 3: Update the `LeadVoice` interface**

In `src/renderer/audio/voices.ts`, change the interface signature:

```ts
export interface LeadVoice {
  out: Tone.ToneAudioNode;
  triggerChord: (notes: string[], time: number, velocity: number, duration?: Tone.Unit.Time) => void;
  setParam: (key: string, value: number) => void;
  dispose: () => void;
}
```

- [ ] **Step 4: Thread `duration` through the three factories**

In `createSupersaw` and `createSoft`, change:

```ts
    triggerChord: (notes, time, vel, duration = '16n') => synth.triggerAttackRelease(notes, duration, time, vel),
```

In `createFmPiano`, change (note the `'8n'` default is preserved):

```ts
    triggerChord: (notes, time, vel, duration = '8n') => synth.triggerAttackRelease(notes, duration, time, vel),
```

- [ ] **Step 5: Run test to verify it passes**

Run: `wsl -e bash -lic 'cd ~/dev/sideseek && npx vitest run src/renderer/audio/voices.test.ts'`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
wsl -e bash -lic 'cd ~/dev/sideseek && rm -f .git/index.lock && git add src/renderer/audio/voices.ts src/renderer/audio/voices.test.ts && git commit -m ":sparkles: voices — triggerChord accepte une durée optionnelle (#1)

Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>"'
```

---

### Task 4: Engine converts step count to seconds

**Files:**
- Modify: `src/renderer/audio/engine.ts` (lead trigger in the Sequence callback ~line 265; the `tone` mock in the test)
- Test: `src/renderer/audio/engine.test.ts`

- [ ] **Step 1: Add `Time` to the test's `tone` mock**

In `src/renderer/audio/engine.test.ts`, inside `vi.mock('tone', () => { … })`, add to the returned object (alongside `now`, `getDestination`, etc.):

```ts
    Time: (n: string) => ({ toSeconds: () => (n === '16n' ? 0.125 : 0) }),
```

- [ ] **Step 2: Write the failing test**

Add to `src/renderer/audio/engine.test.ts`, inside the `describe('AudioEngine — lead', …)` block. It reuses the `withLead` helper already defined there (note: that helper omits `legato`, so spread it in):

```ts
  it('legato OFF → triggerChord garde la durée par défaut de la voix (16n)', async () => {
    const engine = new AudioEngine();
    await engine.start();
    const p = withLead(['C4'], 0);
    engine.applyPattern({ ...p, lead: { ...p.lead!, legato: false } });
    seqInstances.at(-1).callback(0, 0); // pas 0
    expect(polyTriggers.at(-1)[1]).toBe('16n'); // duration = défaut voix
  });

  it('legato ON → triggerChord reçoit 16n × nombre de pas tenus', async () => {
    const engine = new AudioEngine();
    await engine.start();
    // accords aux pas 0 et 8 → l'accord du pas 0 tient 8 pas
    const notes = Array.from({ length: 16 }, (_, i) => (i === 0 ? ['C4'] : i === 8 ? ['E4'] : []));
    const p = withLead([], 0);
    engine.applyPattern({ ...p, lead: { ...p.lead!, legato: true, notes } });
    seqInstances.at(-1).callback(0, 0); // pas 0
    expect(polyTriggers.at(-1)[1]).toBeCloseTo(0.125 * 8, 5); // 1.0 s
  });
```

- [ ] **Step 3: Run test to verify it fails**

Run: `wsl -e bash -lic 'cd ~/dev/sideseek && npx vitest run src/renderer/audio/engine.test.ts'`
Expected: FAIL — engine still calls `triggerChord` without a duration, so `polyTriggers.at(-1)[1]` is `'16n'` in BOTH tests (the legato-ON assertion fails).

- [ ] **Step 4: Update the engine lead trigger**

In `src/renderer/audio/engine.ts`, in the Sequence callback, replace:

```ts
          const leadEv = leadEventsAt(p, step);
          if (leadEv) this.leadVoice.triggerChord(leadEv.notes, time, leadEv.velocity);
```

with:

```ts
          const leadEv = leadEventsAt(p, step);
          if (leadEv) {
            const duration =
              leadEv.durationSteps != null
                ? Tone.Time('16n').toSeconds() * leadEv.durationSteps // 1 pas = 1 double-croche
                : undefined; // legato OFF → défaut de la voix
            this.leadVoice.triggerChord(leadEv.notes, time, leadEv.velocity, duration);
          }
```

- [ ] **Step 5: Run test to verify it passes**

Run: `wsl -e bash -lic 'cd ~/dev/sideseek && npx vitest run src/renderer/audio/engine.test.ts'`
Expected: PASS (both new tests + existing lead tests).

- [ ] **Step 6: Commit**

```bash
wsl -e bash -lic 'cd ~/dev/sideseek && rm -f .git/index.lock && git add src/renderer/audio/engine.ts src/renderer/audio/engine.test.ts && git commit -m ":sparkles: engine — durée legato = 16n × pas tenus, passée à triggerChord (#1)

Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>"'
```

---

### Task 5: Store action `toggleLeadLegato`

**Files:**
- Modify: `src/renderer/store/pattern-store.ts` (interface + action)
- Test: `src/renderer/store/pattern-store.test.ts`

- [ ] **Step 1: Write the failing test**

Add to `src/renderer/store/pattern-store.test.ts`:

```ts
describe('toggleLeadLegato', () => {
  beforeEach(() => usePatternStore.getState().reset());

  it('flips lead.legato', () => {
    const s = usePatternStore.getState();
    s.ensureLead();
    expect(usePatternStore.getState().pattern.lead!.legato).toBe(false);
    usePatternStore.getState().toggleLeadLegato();
    expect(usePatternStore.getState().pattern.lead!.legato).toBe(true);
  });

  it('creates the lead if absent then sets legato true', () => {
    // force lead null
    usePatternStore.setState((st) => ({ pattern: { ...st.pattern, lead: null } }));
    usePatternStore.getState().toggleLeadLegato();
    expect(usePatternStore.getState().pattern.lead).not.toBeNull();
    expect(usePatternStore.getState().pattern.lead!.legato).toBe(true);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `wsl -e bash -lic 'cd ~/dev/sideseek && npx vitest run src/renderer/store/pattern-store.test.ts'`
Expected: FAIL — `toggleLeadLegato is not a function`.

- [ ] **Step 3: Declare it in the state interface**

In `src/renderer/store/pattern-store.ts`, in the `interface PatternState` actions block, add next to `toggleLeadMute`:

```ts
  toggleLeadLegato: () => void;
```

- [ ] **Step 4: Implement the action**

In the same file, add right after the `toggleLeadMute` implementation (mirrors it; `withLead` auto-creates the lead):

```ts
  toggleLeadLegato: () =>
    set((s) => ({ pattern: withLead(s.pattern, (l) => ({ ...l, legato: !l.legato })) })),
```

- [ ] **Step 5: Run test to verify it passes**

Run: `wsl -e bash -lic 'cd ~/dev/sideseek && npx vitest run src/renderer/store/pattern-store.test.ts'`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
wsl -e bash -lic 'cd ~/dev/sideseek && rm -f .git/index.lock && git add src/renderer/store/pattern-store.ts src/renderer/store/pattern-store.test.ts && git commit -m ":sparkles: store — action toggleLeadLegato (#1)

Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>"'
```

---

### Task 6: "Tenue" toggle in MelodyEditor

**Files:**
- Modify: `src/renderer/components/MelodyEditor.tsx`
- Test: `src/renderer/screens/Screen2Sandbox.test.tsx` (melody view already exercised there)

- [ ] **Step 1: Write the failing test**

Add to `src/renderer/screens/Screen2Sandbox.test.tsx`:

```ts
  it('le toggle Tenue active le legato du lead', () => {
    render(<Screen2Sandbox />);
    fireEvent.click(screen.getByRole('button', { name: /Mélodie/i }));
    expect(usePatternStore.getState().pattern.lead?.legato ?? false).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: /Tenue/i }));
    expect(usePatternStore.getState().pattern.lead!.legato).toBe(true);
  });
```

- [ ] **Step 2: Run test to verify it fails**

Run: `wsl -e bash -lic 'cd ~/dev/sideseek && npx vitest run src/renderer/screens/Screen2Sandbox.test.tsx'`
Expected: FAIL — no "Tenue" button found.

- [ ] **Step 3: Wire the store action in MelodyEditor**

In `src/renderer/components/MelodyEditor.tsx`, add near the other store selectors (e.g. after `toggleLeadMute`):

```ts
  const toggleLeadLegato = usePatternStore((s) => s.toggleLeadLegato);
```

- [ ] **Step 4: Add the toggle button to the LEAD header**

In the LEAD header button group (`<div className="flex gap-1 ml-1">` holding the M and S buttons), add after the S button, still inside that div:

```tsx
            <button
              onClick={toggleLeadLegato}
              title="Tenue (legato) — chaque accord sonne jusqu'au suivant"
              aria-pressed={lead.legato}
              className={
                'h-6 px-2 rounded text-[10px] font-mono border transition ' +
                (lead.legato
                  ? 'bg-acid/20 border-acid/50 text-acid'
                  : 'bg-deep border-edge text-muted hover:text-txt')
              }
            >
              Tenue
            </button>
```

- [ ] **Step 5: Run test to verify it passes**

Run: `wsl -e bash -lic 'cd ~/dev/sideseek && npx vitest run src/renderer/screens/Screen2Sandbox.test.tsx'`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
wsl -e bash -lic 'cd ~/dev/sideseek && rm -f .git/index.lock && git add src/renderer/components/MelodyEditor.tsx src/renderer/screens/Screen2Sandbox.test.tsx && git commit -m ":sparkles: MelodyEditor — toggle Tenue (legato) sur le lead (#1)

Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>"'
```

---

### Task 7: Piano-roll held-note tail

**Files:**
- Modify: `src/renderer/components/PianoRoll.tsx` (new `legato` prop + tail rendering)
- Modify: `src/renderer/components/MelodyEditor.tsx` (pass `legato={lead.legato}`)
- Test: `src/renderer/components/PianoRoll.test.tsx`

- [ ] **Step 1: Write the failing test**

Add to `src/renderer/components/PianoRoll.test.tsx`:

```ts
  it('dessine une traîne legato sur les pas tenus (legato ON)', () => {
    // accord C4 au pas 0, suivant au pas 4 → C4 tenu sur les pas 1..3
    const notes = baseProps.notes.map((c, i) => (i === 0 ? ['C4'] : i === 4 ? ['E4'] : c));
    render(<PianoRoll {...baseProps} notes={notes} legato />);
    expect(screen.getByTestId('cell-C4-1')).toHaveAttribute('data-legato-tail', 'true');
    expect(screen.getByTestId('cell-C4-3')).toHaveAttribute('data-legato-tail', 'true');
    // le pas de l'accord lui-même n'est pas une traîne
    expect(screen.getByTestId('cell-C4-0')).not.toHaveAttribute('data-legato-tail');
  });

  it('aucune traîne quand legato OFF', () => {
    const notes = baseProps.notes.map((c, i) => (i === 0 ? ['C4'] : c));
    render(<PianoRoll {...baseProps} notes={notes} />);
    expect(screen.getByTestId('cell-C4-1')).not.toHaveAttribute('data-legato-tail');
  });
```

- [ ] **Step 2: Run test to verify it fails**

Run: `wsl -e bash -lic 'cd ~/dev/sideseek && npx vitest run src/renderer/components/PianoRoll.test.tsx'`
Expected: FAIL — `legato` prop unknown / no `data-legato-tail` attribute.

- [ ] **Step 3: Add the `legato` prop and tail computation**

In `src/renderer/components/PianoRoll.tsx`:

1. Update imports (top of file):

```ts
import { useMemo } from 'react';
import { ACID } from '../theme';
import { pitchRange, isInScale, type RootName, type ScaleName } from '../../shared/scales';
import { legatoDurationSteps } from '../audio/scheduling';
```

2. Add `legato?: boolean;` to `PianoRollProps`.

3. In the component signature, destructure it with a default: add `legato = false,` to the props list.

4. After `const numGroups = numSteps / 4;`, compute the tail set:

```ts
  // Cellules « tenues » (traîne legato) : pour chaque accord, ses hauteurs prolongées
  // jusqu'au prochain accord. Purement décoratif (n'altère pas notes/aria-pressed).
  const tailCells = useMemo(() => {
    const set = new Set<string>();
    if (!legato) return set;
    for (let s = 0; s < numSteps; s++) {
      if (!notes[s] || notes[s].length === 0) continue;
      const d = legatoDurationSteps(notes, s, numSteps);
      for (let k = 1; k < d; k++) {
        const step = (s + k) % numSteps;
        for (const pitch of notes[s]) {
          if (!notes[step]?.includes(pitch)) set.add(`${pitch}-${step}`);
        }
      }
    }
    return set;
  }, [legato, notes, numSteps]);
```

- [ ] **Step 4: Render the tail on each cell**

In the cell `.map`, after `const active = notes[idx]?.includes(pitch) ?? false;` add:

```ts
                      const tail = !active && tailCells.has(`${pitch}-${idx}`);
```

Then update the `<button>` to expose the attribute and a faint style. Add this prop to the button:

```tsx
                          data-legato-tail={tail ? 'true' : undefined}
```

And replace the `style` prop with one that also covers the tail:

```tsx
                          style={
                            active
                              ? { background: ACID, boxShadow: `0 0 6px ${ACID}88` }
                              : tail
                                ? { background: `${ACID}22` }
                                : undefined
                          }
```

(`${ACID}22` = the acid colour at ~13% alpha — a faint trail. `ACID` is a hex string like `#00ff9d`, so the `22` suffix is a valid 8-digit hex alpha.)

- [ ] **Step 5: Pass `legato` from MelodyEditor**

In `src/renderer/components/MelodyEditor.tsx`, the `<PianoRoll … />` usage: add the prop:

```tsx
        legato={lead.legato}
```

- [ ] **Step 6: Run tests + typecheck**

Run: `wsl -e bash -lic 'cd ~/dev/sideseek && npx vitest run src/renderer/components/PianoRoll.test.tsx && npm run typecheck'`
Expected: PASS + clean typecheck.

- [ ] **Step 7: Commit**

```bash
wsl -e bash -lic 'cd ~/dev/sideseek && rm -f .git/index.lock && git add src/renderer/components/PianoRoll.tsx src/renderer/components/PianoRoll.test.tsx src/renderer/components/MelodyEditor.tsx && git commit -m ":sparkles: PianoRoll — traîne visuelle des notes tenues (legato) (#1)

Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>"'
```

---

### Task 8: Full verification + browser check + close issue

**Files:** none (verification only)

- [ ] **Step 1: Full typecheck + test suite**

Run: `wsl -e bash -lic 'cd ~/dev/sideseek && npm run typecheck && npx vitest run'`
Expected: typecheck clean; ALL test files pass.

- [ ] **Step 2: Production build**

Run: `wsl -e bash -lic 'cd ~/dev/sideseek && npm run build'`
Expected: build succeeds (main + preload + renderer).

- [ ] **Step 3: Browser validation (Chrome DevTools MCP, per CLAUDE.md)**

Start dev server (background): `wsl -e bash -lic 'cd ~/dev/sideseek && npm run dev'`, wait for `localhost:5173`, navigate there. Switch to the **Mélodie** view, then via `evaluate_script`:
- click the "Tenue" button; confirm `[aria-pressed="true"]` on it;
- with a 2-chord progression present, assert at least one cell has `data-legato-tail="true"`;
- check `list_console_messages` shows only the expected benign errors (IPC bridge hors Electron, AudioContext autoplay, favicon 404).

Stop the dev server when done.

- [ ] **Step 4: Close the issue**

```bash
wsl -e bash -lic 'cd ~/dev/sideseek && git push origin main && gh issue close 1 --comment "Implémenté : toggle « Tenue » (legato) sur le lead — chaque accord/note tient jusqu'\''au prochain (bouclage mesure), OFF par défaut. Tests Vitest + validation navigateur OK. Voir docs/superpowers/plans/2026-06-10-lead-legato.md."'
```

---

## Self-review notes

- **Spec coverage:** schema field (T1), `legatoDurationSteps`+`leadEventsAt` (T2), `triggerChord` duration (T3), engine seconds conversion (T4), `toggleLeadLegato` (T5), MelodyEditor toggle (T6), PianoRoll tail (T7), tests + browser verification (T2–T8). All spec sections mapped.
- **Type consistency:** `legato: boolean` (schema/store/UI), `durationSteps?: number` (scheduling/engine), `triggerChord(notes, time, velocity, duration?)` (voices/engine) — names consistent across tasks.
- **Default duration preserved:** supersaw/soft `'16n'`, fmPiano `'8n'` — matches current behaviour exactly when legato OFF.
