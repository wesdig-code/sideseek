# Drum/Bass Instruments (voiceType) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let each drum/bass track switch between a curated palette of synth engines (v1: default + one alternative per track), mirroring the lead's existing `voiceType` system.

**Architecture:** Add an optional `voiceType` to `TrackSchema` plus `TRACK_VOICE_TYPES`/`TRACK_PARAM_KEYS` tables and resolver helpers. `createVoice(role, voiceType?)` becomes a factory; the `AudioEngine` hot-swaps a track's voice when its `voiceType` changes (exactly like the lead). The store action resets `synthParams` to the new engine's defaults; the UI shows engine buttons per track and renders the engine's knobs.

**Tech Stack:** TypeScript, React, Zustand, Zod, Tone.js, Vitest, @testing-library/react.

**Spec:** `docs/superpowers/specs/2026-06-10-drum-bass-instruments-design.md`

**Environment note (WSL):** run every npm/test/git command through WSL: `wsl -e bash -lic 'cd ~/dev/sideseek && <cmd>'`. If a commit fails with `index.lock`, run `rm -f .git/index.lock` first (a stale lock recurs in this repo). Use Read/Edit tools for file edits.

**Key facts about the codebase (verified):**
- `SYNTH_PARAM_KEYS` (`schema.ts:7`): kick `[tune,decay,punch,drive]`, clap `[tone,decay,spread,body]`, hat `[decay,tone,hpf,pan]`, bass `[cutoff,reso,glide,env]`.
- `TrackSchema.superRefine` (`schema.ts:67-75`) strictly validates `synthParams` keys via `validateSynthParamKeys(ctx, t.synthParams, SYNTH_PARAM_KEYS[t.role], t.role)`.
- The lead already does this whole pattern: `voiceType` enum + `LEAD_PARAM_KEYS` + `setLeadVoiceType` (resets params, `pattern-store.ts:269-277`) + engine hot-swap (`engine.ts:189-199`).
- Engine builds track voices in `build()` (`engine.ts:72-91`, `createVoice(role)`), applies per-track `synthParams` in `applyPattern` (`engine.ts:172-187`).
- The per-track UI panel is `PerTrackPanel` in `Screen2Sandbox.tsx` (`synthKeys` at line 287, `PresetSelect` at 344, knob grid at 354).

---

## File map

| File | Responsibility | Change |
|---|---|---|
| `src/shared/schema.ts` | schema + param tables | `TRACK_VOICE_TYPES`, `TRACK_PARAM_KEYS`, `trackVoiceType`, `trackParamKeys`; `voiceType?` on `TrackSchema`; refine update |
| `src/renderer/audio/voices.ts` | voice factories | `createVoice(role, voiceType?)` factory; 4 named defaults + 4 new engines |
| `src/renderer/audio/voices.test.ts` | voice unit tests | upgraded functional `tone` mock; createVoice tests |
| `src/renderer/audio/engine.ts` | playback graph | per-track voiceType hot-swap |
| `src/renderer/audio/engine.test.ts` | engine tests | `MetalSynth` mock; hot-swap test |
| `src/renderer/store/pattern-store.ts` | state | `setTrackVoiceType` action |
| `src/renderer/screens/Screen2Sandbox.tsx` | per-track UI | engine buttons + dynamic knobs + labels/hints |
| `src/renderer/tutor/snapshot.ts` | tutor snapshot | include track `voiceType` |

---

### Task 1: Schema — voice types, param tables, helpers, field

**Files:**
- Modify: `src/shared/schema.ts`
- Test: `src/shared/schema.test.ts`

- [ ] **Step 1: Write the failing test**

Append to `src/shared/schema.test.ts` (add `TrackSchema`, `trackVoiceType`, `trackParamKeys` to the existing `'./schema'` import if not already present):

```ts
import { TrackSchema, trackVoiceType, trackParamKeys } from './schema';

describe('Track voiceType', () => {
  const baseKick = {
    role: 'kick' as const,
    steps: Array(16).fill(false),
    velocities: Array(16).fill(0.8),
    synthParams: { tune: 0.5, decay: 0.5, punch: 0.5, drive: 0.5 },
    level: 0.8,
    filter: { type: 'lp' as const, cutoff: 20000, resonance: 0.1 },
    sends: { reverb: 0, delay: 0 },
  };

  it('trackVoiceType defaults to the first type of the role', () => {
    expect(trackVoiceType({ role: 'kick' })).toBe('909');
    expect(trackVoiceType({ role: 'bass' })).toBe('sub');
    expect(trackVoiceType({ role: 'kick', voiceType: '808' })).toBe('808');
  });

  it('trackParamKeys returns per-engine keys, default keys match SYNTH_PARAM_KEYS', () => {
    expect(trackParamKeys('kick', '909')).toEqual(['tune', 'decay', 'punch', 'drive']);
    expect(trackParamKeys('kick', '808')).toEqual(['tune', 'decay', 'sub', 'drive']);
    expect(trackParamKeys('bass', 'reese')).toEqual(['cutoff', 'reso', 'detune', 'env']);
  });

  it('a track without voiceType is valid (back-compat)', () => {
    expect(TrackSchema.safeParse(baseKick).success).toBe(true);
  });

  it('accepts a valid voiceType with matching synthParams keys', () => {
    const k808 = { ...baseKick, voiceType: '808', synthParams: { tune: 0.5, decay: 0.5, sub: 0.5, drive: 0.5 } };
    expect(TrackSchema.safeParse(k808).success).toBe(true);
  });

  it('rejects a voiceType not allowed for the role', () => {
    expect(TrackSchema.safeParse({ ...baseKick, voiceType: 'reese' }).success).toBe(false);
  });

  it('rejects synthParams keys that do not match the voiceType', () => {
    // 909 keys under an 808 voiceType → invalid (punch is not an 808 key)
    const bad = { ...baseKick, voiceType: '808' }; // still has punch, missing sub
    expect(TrackSchema.safeParse(bad).success).toBe(false);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `wsl -e bash -lic 'cd ~/dev/sideseek && npx vitest run src/shared/schema.test.ts'`
Expected: FAIL — `trackVoiceType`/`trackParamKeys` not exported; `voiceType` not handled.

- [ ] **Step 3: Add the tables + helpers**

In `src/shared/schema.ts`, right after the `SYNTH_PARAM_KEYS` declaration (after line 12), add:

```ts
export const TRACK_VOICE_TYPES = {
  kick: ['909', '808'],
  clap: ['analog', 'snare'],
  hat: ['closed', 'metallic'],
  bass: ['sub', 'reese'],
} as const satisfies Record<Role, readonly string[]>;

export const TRACK_PARAM_KEYS = {
  kick: { '909': ['tune', 'decay', 'punch', 'drive'], '808': ['tune', 'decay', 'sub', 'drive'] },
  clap: { analog: ['tone', 'decay', 'spread', 'body'], snare: ['tone', 'decay', 'snap', 'body'] },
  hat: { closed: ['decay', 'tone', 'hpf', 'pan'], metallic: ['decay', 'tune', 'tone', 'pan'] },
  bass: { sub: ['cutoff', 'reso', 'glide', 'env'], reese: ['cutoff', 'reso', 'detune', 'env'] },
} as const satisfies Record<Role, Record<string, readonly string[]>>;

/** voiceType effectif d'une piste (défaut = 1er type du rôle). */
export function trackVoiceType(t: { role: Role; voiceType?: string }): string {
  return t.voiceType ?? TRACK_VOICE_TYPES[t.role][0];
}

/** Clés de synthParams pour un (rôle, voiceType) ; fallback sur les clés par défaut du rôle. */
export function trackParamKeys(role: Role, voiceType: string): readonly string[] {
  const byType = TRACK_PARAM_KEYS[role] as Record<string, readonly string[]>;
  return byType[voiceType] ?? SYNTH_PARAM_KEYS[role];
}
```

- [ ] **Step 4: Add the `voiceType` field + update the refine**

In `TrackSchema` (`schema.ts`), add the field inside the `z.object({...})` (e.g. after `synthParams`):

```ts
    voiceType: z.string().optional(),
```

Then in the `.superRefine((t, ctx) => { … })`, REPLACE the line
`validateSynthParamKeys(ctx, t.synthParams, SYNTH_PARAM_KEYS[t.role], t.role);`
with:

```ts
    if (t.voiceType != null && !(TRACK_VOICE_TYPES[t.role] as readonly string[]).includes(t.voiceType)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: `voiceType "${t.voiceType}" invalide pour ${t.role}` });
    }
    validateSynthParamKeys(ctx, t.synthParams, trackParamKeys(t.role, trackVoiceType(t)), t.role);
```

- [ ] **Step 5: Run test + typecheck**

Run: `wsl -e bash -lic 'cd ~/dev/sideseek && npx vitest run src/shared/schema.test.ts && npm run typecheck'`
Expected: PASS + typecheck clean.

- [ ] **Step 6: Commit**

```bash
wsl -e bash -lic 'cd ~/dev/sideseek && rm -f .git/index.lock && git add src/shared/schema.ts src/shared/schema.test.ts && git commit -m ":sparkles: schema — voiceType + TRACK_VOICE_TYPES/PARAM_KEYS pour drum/bass (#3)

Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>"'
```

---

### Task 2: voices.ts — refactor `createVoice` into a factory

**Files:**
- Modify: `src/renderer/audio/voices.ts`
- Modify: `src/renderer/audio/voices.test.ts` (upgrade the `tone` mock to functional classes)

This task is a **refactor + mock upgrade** (no new engines yet). The 4 existing inline `case` bodies become named functions; `createVoice` dispatches to them. Behaviour is unchanged.

- [ ] **Step 1: Upgrade the `tone` mock in `voices.test.ts`**

The current mock has empty `Distortion/MembraneSynth/NoiseSynth/MonoSynth/Panner` classes and no `Gain`/`MetalSynth`, so constructing drum/bass voices would crash. REPLACE the entire `vi.mock('tone', () => { … })` block in `src/renderer/audio/voices.test.ts` with this functional version (keeps `polyInstances` tracking used by existing lead tests):

```ts
const polyInstances: any[] = [];
vi.mock('tone', () => {
  const node = () => ({ connect: vi.fn().mockReturnThis(), dispose: vi.fn(), chain: vi.fn() });
  class Filter { connect = vi.fn().mockReturnThis(); dispose = vi.fn(); frequency = { value: 0 }; Q = { value: 0 }; type = 'lowpass'; }
  class Gain { connect = vi.fn().mockReturnThis(); dispose = vi.fn(); gain = { value: 1 }; }
  class Panner { connect = vi.fn().mockReturnThis(); dispose = vi.fn(); pan = { value: 0 }; }
  class Distortion { connect = vi.fn().mockReturnThis(); dispose = vi.fn(); distortion = 0; }
  class MembraneSynth { connect = vi.fn().mockReturnThis(); dispose = vi.fn(); triggerAttackRelease = vi.fn(); envelope = { decay: 0 }; octaves = 6; pitchDecay = 0.05; }
  class NoiseSynth { connect = vi.fn().mockReturnThis(); dispose = vi.fn(); triggerAttackRelease = vi.fn(); envelope = { decay: 0 }; }
  class MonoSynth { connect = vi.fn().mockReturnThis(); dispose = vi.fn(); set = vi.fn(); triggerAttackRelease = vi.fn(); filter = { Q: { value: 0 } }; filterEnvelope = { baseFrequency: 0, octaves: 0 }; portamento = 0; }
  class MetalSynth { connect = vi.fn().mockReturnThis(); dispose = vi.fn(); triggerAttackRelease = vi.fn(); frequency = { value: 0 }; envelope = { decay: 0 }; }
  class Synth { connect = vi.fn().mockReturnThis(); dispose = vi.fn(); triggerAttackRelease = vi.fn(); portamento = 0; }
  class FMSynth { connect = vi.fn().mockReturnThis(); dispose = vi.fn(); }
  class PolySynth {
    connect = vi.fn().mockReturnThis(); dispose = vi.fn(); set = vi.fn();
    triggerAttackRelease = vi.fn();
    voiceClass: any;
    constructor(voiceClass?: any, ..._args: any[]) { this.voiceClass = voiceClass; polyInstances.push(this); }
  }
  void node;
  return { Filter, Gain, Panner, Distortion, MembraneSynth, NoiseSynth, MonoSynth, MetalSynth, Synth, FMSynth, PolySynth };
});
```

(If the existing lead `triggerChord` tests reference `synth.triggerAttackRelease` via `polyInstances.at(-1)`, that still works — `PolySynth.triggerAttackRelease` is a `vi.fn`.)

- [ ] **Step 2: Add a failing test for the factory dispatch**

Append to `src/renderer/audio/voices.test.ts` (ensure `createVoice` is imported from `'./voices'`):

```ts
import { createVoice } from './voices';
import { ROLES, TRACK_VOICE_TYPES, trackParamKeys } from '../../shared/schema';

describe('createVoice factory (defaults)', () => {
  it('builds the default engine for each role and exposes the Voice interface', () => {
    for (const role of ROLES) {
      const v = createVoice(role);
      expect(v.out).toBeDefined();
      expect(typeof v.trigger).toBe('function');
      expect(typeof v.setParam).toBe('function');
      expect(() => v.dispose()).not.toThrow();
    }
  });

  it('accepts an explicit default voiceType', () => {
    for (const role of ROLES) {
      const def = TRACK_VOICE_TYPES[role][0];
      const v = createVoice(role, def);
      // setParam ne jette pas pour les clés du moteur
      expect(() => trackParamKeys(role, def).forEach((k) => v.setParam(k, 0.5))).not.toThrow();
      v.dispose();
    }
  });
});
```

- [ ] **Step 3: Run test to verify it fails**

Run: `wsl -e bash -lic 'cd ~/dev/sideseek && npx vitest run src/renderer/audio/voices.test.ts'`
Expected: FAIL — `createVoice` does not yet accept a `voiceType` arg (TS error) / dispatch not present. (The default-build test may pass already; the explicit-voiceType test fails to compile or run.)

- [ ] **Step 4: Refactor `createVoice` into a factory**

In `src/renderer/audio/voices.ts`, change `createVoice` so each `case` body becomes a named function and `createVoice` dispatches. Concretely:

1. Extract the current `case 'kick'` body into `function createKick909(): Voice { … }` (move the code verbatim), the `case 'clap'` body into `function createClapAnalog(): Voice { … }`, `case 'hat'` into `function createHatClosed(): Voice { … }`, `case 'bass'` into `function createBassSub(): Voice { … }`. Place these functions below `createVoice`.

2. Replace `createVoice` with:

```ts
export function createVoice(role: Role, voiceType?: string): Voice {
  switch (role) {
    case 'kick': return createKick909();
    case 'clap': return createClapAnalog();
    case 'hat': return createHatClosed();
    case 'bass': return createBassSub();
  }
}
```

(The `voiceType` param is accepted now but only the defaults exist yet — the alternatives are added in Task 3. `void voiceType;` is unnecessary since Task 3 will use it; if the linter complains about an unused param, leave it — Task 3 wires it immediately. If you prefer, add a `void voiceType;` line and remove it in Task 3.)

- [ ] **Step 5: Run test + typecheck + full suite (refactor safety net)**

Run: `wsl -e bash -lic 'cd ~/dev/sideseek && npx vitest run src/renderer/audio/voices.test.ts src/renderer/audio/engine.test.ts && npm run typecheck'`
Expected: PASS. `engine.test.ts` builds all 4 voices via `createVoice(role)` — it passing confirms the refactor preserved behaviour.

- [ ] **Step 6: Commit**

```bash
wsl -e bash -lic 'cd ~/dev/sideseek && rm -f .git/index.lock && git add src/renderer/audio/voices.ts src/renderer/audio/voices.test.ts && git commit -m ":recycle: voices — createVoice en fabrique (role, voiceType) + mock tone fonctionnel (#3)

Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>"'
```

---

### Task 3: voices.ts — the 4 alternative engines

**Files:**
- Modify: `src/renderer/audio/voices.ts`
- Test: `src/renderer/audio/voices.test.ts`

- [ ] **Step 1: Write the failing test**

Append to `src/renderer/audio/voices.test.ts`:

```ts
describe('createVoice alternatives', () => {
  const alts: Array<[any, string]> = [['kick', '808'], ['clap', 'snare'], ['hat', 'metallic'], ['bass', 'reese']];
  it('builds each alternative engine and setParam handles its keys', () => {
    for (const [role, type] of alts) {
      const v = createVoice(role, type);
      expect(v.out).toBeDefined();
      expect(() => trackParamKeys(role, type).forEach((k) => v.setParam(k, 0.7))).not.toThrow();
      expect(() => v.trigger(0, 0.8)).not.toThrow();
      expect(() => v.dispose()).not.toThrow();
    }
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `wsl -e bash -lic 'cd ~/dev/sideseek && npx vitest run src/renderer/audio/voices.test.ts'`
Expected: FAIL — alternatives fall through to defaults (e.g. `createVoice('kick','808')` returns the 909 voice whose `setParam` ignores `sub`; the test still builds, so it may PASS spuriously). To make it meaningful, this step's failure is primarily the *next* engines not existing; if it passes against defaults, proceed — Step 3 adds the real engines and Step 4 re-runs.

- [ ] **Step 3: Add the four engine factories**

In `src/renderer/audio/voices.ts`, add these functions (below the default factories):

```ts
function createKick808(): Voice {
  const dist = new Tone.Distortion(0.15);
  const synth = new Tone.MembraneSynth({ octaves: 4, pitchDecay: 0.08 }).connect(dist);
  let baseFreq = 38;
  return {
    out: dist,
    trigger: (time, vel) => synth.triggerAttackRelease(baseFreq, '4n', time, vel), // '4n' long boom
    setParam: (key, v) => {
      if (key === 'tune') baseFreq = lerp(28, 55, v);
      if (key === 'decay') synth.envelope.decay = lerp(0.3, 1.4, v);
      if (key === 'sub') synth.pitchDecay = lerp(0.02, 0.25, v); // longueur de chute de pitch = rondeur du sub
      if (key === 'drive') dist.distortion = v;
    },
    dispose: () => { synth.dispose(); dist.dispose(); },
  };
}

function createSnare(): Voice {
  const out = new Tone.Gain();
  const noiseGain = new Tone.Gain(0.8).connect(out);
  const noiseFilter = new Tone.Filter(2000, 'bandpass').connect(noiseGain);
  const noise = new Tone.NoiseSynth({ noise: { type: 'white' }, envelope: { attack: 0.001, decay: 0.2, sustain: 0 } }).connect(noiseFilter);
  const bodyGain = new Tone.Gain(0.5).connect(out);
  const body = new Tone.Synth({ oscillator: { type: 'triangle' }, envelope: { attack: 0.001, decay: 0.18, sustain: 0 } }).connect(bodyGain);
  return {
    out,
    trigger: (time, vel) => {
      noise.triggerAttackRelease(0.02, time, vel);
      body.triggerAttackRelease('D3', '16n', time, vel);
    },
    setParam: (key, v) => {
      if (key === 'tone') noiseFilter.frequency.value = lerp(800, 5000, v);
      if (key === 'decay') { noise.envelope.decay = lerp(0.05, 0.4, v); body.envelope.decay = lerp(0.05, 0.35, v); }
      if (key === 'snap') noiseGain.gain.value = lerp(0.2, 1.2, v);
      if (key === 'body') bodyGain.gain.value = lerp(0, 1, v);
    },
    dispose: () => { noise.dispose(); noiseFilter.dispose(); noiseGain.dispose(); body.dispose(); bodyGain.dispose(); out.dispose(); },
  };
}

function createHatMetallic(): Voice {
  const panner = new Tone.Panner(0);
  const filter = new Tone.Filter(7000, 'highpass').connect(panner);
  const metal = new Tone.MetalSynth({
    envelope: { attack: 0.001, decay: 0.1, release: 0.01 },
    harmonicity: 5.1,
    resonance: 4000,
    octaves: 1.5,
  } as ConstructorParameters<typeof Tone.MetalSynth>[0]).connect(filter);
  return {
    out: panner,
    trigger: (time, vel) => metal.triggerAttackRelease('32n', time, vel),
    setParam: (key, v) => {
      if (key === 'decay') metal.envelope.decay = lerp(0.02, 0.25, v);
      if (key === 'tune') metal.frequency.value = lerp(200, 800, v);
      if (key === 'tone') filter.frequency.value = lerp(4000, 12000, v);
      if (key === 'pan') panner.pan.value = lerp(-1, 1, v);
    },
    dispose: () => { metal.dispose(); filter.dispose(); panner.dispose(); },
  };
}

function createBassReese(): Voice {
  const synth = new Tone.MonoSynth({
    oscillator: { type: 'fatsawtooth', count: 3, spread: 30 },
    filter: { type: 'lowpass', rolloff: -24 },
    filterEnvelope: { attack: 0.01, decay: 0.3, sustain: 0.4, release: 0.3, baseFrequency: 200, octaves: 2 },
    envelope: { attack: 0.01, decay: 0.3, sustain: 0.8, release: 0.3 },
  } as ConstructorParameters<typeof Tone.MonoSynth>[0]);
  return {
    out: synth,
    trigger: (time, vel) => synth.triggerAttackRelease('C2', '8n', time, vel),
    setParam: (key, v) => {
      if (key === 'cutoff') synth.filterEnvelope.baseFrequency = lerp(80, 1800, v);
      if (key === 'reso') synth.filter.Q.value = lerp(0.7, 8, v);
      if (key === 'detune') synth.set({ oscillator: { type: 'fatsawtooth', spread: lerp(0, 60, v) } } as Parameters<typeof synth.set>[0]);
      if (key === 'env') synth.filterEnvelope.octaves = lerp(0.5, 4, v);
    },
    dispose: () => synth.dispose(),
  };
}
```

- [ ] **Step 4: Wire them into the factory dispatch**

In `createVoice`, replace the dispatch with:

```ts
export function createVoice(role: Role, voiceType?: string): Voice {
  switch (role) {
    case 'kick': return voiceType === '808' ? createKick808() : createKick909();
    case 'clap': return voiceType === 'snare' ? createSnare() : createClapAnalog();
    case 'hat': return voiceType === 'metallic' ? createHatMetallic() : createHatClosed();
    case 'bass': return voiceType === 'reese' ? createBassReese() : createBassSub();
  }
}
```

- [ ] **Step 5: Run test + typecheck**

Run: `wsl -e bash -lic 'cd ~/dev/sideseek && npx vitest run src/renderer/audio/voices.test.ts && npm run typecheck'`
Expected: PASS + typecheck clean.

- [ ] **Step 6: Commit**

```bash
wsl -e bash -lic 'cd ~/dev/sideseek && rm -f .git/index.lock && git add src/renderer/audio/voices.ts src/renderer/audio/voices.test.ts && git commit -m ":sparkles: voices — moteurs 808 / snare / metallic / reese (#3)

Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>"'
```

---

### Task 4: engine — per-track voiceType hot-swap

**Files:**
- Modify: `src/renderer/audio/engine.ts`
- Modify: `src/renderer/audio/engine.test.ts` (add `MetalSynth` to the `tone` mock; add a hot-swap test)

- [ ] **Step 1: Add `MetalSynth` to the engine test mock**

In `src/renderer/audio/engine.test.ts`, inside `vi.mock('tone', …)`, add this class near the other synth classes and include it in the returned object:

```ts
  class MetalSynth { connect = vi.fn().mockReturnThis(); dispose = vi.fn(); chain = vi.fn(); triggerAttackRelease = vi.fn(); frequency = { value: 0 }; envelope = { decay: 0 }; }
```

Add `MetalSynth,` to the `return { … }` object.

- [ ] **Step 2: Write the failing test**

Append to `src/renderer/audio/engine.test.ts` inside the top-level `describe('AudioEngine', …)` block. It checks that changing a track's `voiceType` disposes the old voice and builds a new one. The engine exposes `voices` as a private field — access via `(engine as any).voices`.

```ts
  it('change de voiceType sur une piste → recrée la voix de cette piste', async () => {
    const engine = new AudioEngine();
    await engine.start();
    engine.applyPattern(INITIAL_PATTERN);
    const kickVoiceBefore = (engine as any).voices[0];
    // bascule le kick en 808 (avec les bons params pour passer le schéma Zod)
    const p808 = {
      ...INITIAL_PATTERN,
      tracks: INITIAL_PATTERN.tracks.map((t, i) =>
        i === 0 ? { ...t, voiceType: '808', synthParams: { tune: 0.5, decay: 0.5, sub: 0.5, drive: 0.5 } } : t,
      ),
    } as typeof INITIAL_PATTERN;
    engine.applyPattern(p808);
    const kickVoiceAfter = (engine as any).voices[0];
    expect(kickVoiceAfter).not.toBe(kickVoiceBefore); // voix recréée
    expect(kickVoiceBefore.dispose).toHaveBeenCalled(); // ancienne libérée
  });

  it('voiceType inchangé → ne recrée pas la voix', async () => {
    const engine = new AudioEngine();
    await engine.start();
    engine.applyPattern(INITIAL_PATTERN);
    const before = (engine as any).voices[0];
    engine.applyPattern(INITIAL_PATTERN);
    expect((engine as any).voices[0]).toBe(before);
  });
```

- [ ] **Step 3: Run test to verify it fails**

Run: `wsl -e bash -lic 'cd ~/dev/sideseek && npx vitest run src/renderer/audio/engine.test.ts'`
Expected: FAIL — the engine never recreates a track voice, so `kickVoiceAfter` is the same instance.

- [ ] **Step 4: Add the hot-swap field + logic**

In `src/renderer/audio/engine.ts`:

1. Add the import for `trackVoiceType` — find the existing import from `'../../shared/schema'` (which imports `ROLES`, `Pattern`, etc.) and add `trackVoiceType` to it. If `createVoice` is imported from `'./voices'`, it already is.

2. Add a field near `private trackGains: Tone.Gain[] = [];` (around line 10):

```ts
  private trackVoiceTypes: string[] = [];
```

3. In `build()`, in the `ROLES.forEach((role, i) => { … })` loop, after `this.voices[i] = voice;` add:

```ts
      this.trackVoiceTypes[i] = role; // placeholder remplacé juste après
```

Actually set it to the role's default voiceType. Replace that line with:

```ts
      this.trackVoiceTypes[i] = trackVoiceType({ role });
```

4. In `applyPattern`, at the very start of `pattern.tracks.forEach((t, i) => {` (before `// Apply synth params`), add the hot-swap:

```ts
      const vt = trackVoiceType(t);
      if (vt !== this.trackVoiceTypes[i]) {
        this.voices[i].dispose();
        this.voices[i] = createVoice(t.role, vt);
        this.voices[i].out.connect(this.filters[i]); // réutilise filtre → gain → master/duck + sends
        this.trackVoiceTypes[i] = vt;
      }
```

(The existing `Object.entries(t.synthParams).forEach(([k, v]) => this.voices[i].setParam(k, v));` right after will re-apply the params on the new voice.)

- [ ] **Step 5: Run test + typecheck**

Run: `wsl -e bash -lic 'cd ~/dev/sideseek && npx vitest run src/renderer/audio/engine.test.ts && npm run typecheck'`
Expected: PASS + typecheck clean.

- [ ] **Step 6: Commit**

```bash
wsl -e bash -lic 'cd ~/dev/sideseek && rm -f .git/index.lock && git add src/renderer/audio/engine.ts src/renderer/audio/engine.test.ts && git commit -m ":sparkles: engine — hot-swap du moteur par piste au changement de voiceType (#3)

Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>"'
```

---

### Task 5: store — `setTrackVoiceType`

**Files:**
- Modify: `src/renderer/store/pattern-store.ts`
- Test: `src/renderer/store/pattern-store.test.ts`

- [ ] **Step 1: Write the failing test**

Append to `src/renderer/store/pattern-store.test.ts`:

```ts
describe('setTrackVoiceType', () => {
  beforeEach(() => usePatternStore.getState().reset());

  it('sets the track voiceType and resets synthParams to the engine defaults', () => {
    usePatternStore.getState().setTrackVoiceType(0, '808'); // kick → 808
    const kick = usePatternStore.getState().pattern.tracks[0];
    expect(kick.voiceType).toBe('808');
    expect(Object.keys(kick.synthParams).sort()).toEqual(['decay', 'drive', 'sub', 'tune']);
    expect(kick.synthParams.sub).toBe(0.5);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `wsl -e bash -lic 'cd ~/dev/sideseek && npx vitest run src/renderer/store/pattern-store.test.ts'`
Expected: FAIL — `setTrackVoiceType is not a function`.

- [ ] **Step 3: Declare it in the interface**

In `src/renderer/store/pattern-store.ts`, in the `interface PatternState` actions, add near `setSynthParam`:

```ts
  setTrackVoiceType: (track: number, voiceType: string) => void;
```

- [ ] **Step 4: Import the helper + implement the action**

1. In the schema import at the top of `pattern-store.ts` (`import { makeEmptyLead, LEAD_PARAM_KEYS } from '../../shared/schema';`), add `trackParamKeys`:

```ts
import { makeEmptyLead, LEAD_PARAM_KEYS, trackParamKeys } from '../../shared/schema';
```

2. Add the implementation near `setSynthParam` (uses the existing `mutTrack` helper):

```ts
  setTrackVoiceType: (track, voiceType) =>
    set((s) => ({
      pattern: mutTrack(s.pattern, track, (t) => ({
        ...t,
        voiceType,
        // Les clés de synthParams dépendent du moteur → defaults du nouveau (mirroir setLeadVoiceType).
        synthParams: Object.fromEntries(trackParamKeys(t.role, voiceType).map((k) => [k, 0.5])),
      })),
    })),
```

- [ ] **Step 5: Run test + typecheck**

Run: `wsl -e bash -lic 'cd ~/dev/sideseek && npx vitest run src/renderer/store/pattern-store.test.ts && npm run typecheck'`
Expected: PASS + typecheck clean.

- [ ] **Step 6: Commit**

```bash
wsl -e bash -lic 'cd ~/dev/sideseek && rm -f .git/index.lock && git add src/renderer/store/pattern-store.ts src/renderer/store/pattern-store.test.ts && git commit -m ":sparkles: store — setTrackVoiceType (reset params au changement de moteur) (#3)

Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>"'
```

---

### Task 6: UI — engine buttons + dynamic knobs in the track panel

**Files:**
- Modify: `src/renderer/screens/Screen2Sandbox.tsx`
- Test: `src/renderer/screens/Screen2Sandbox.test.tsx`

- [ ] **Step 1: Write the failing test**

Append to `src/renderer/screens/Screen2Sandbox.test.tsx` (inside the existing `describe`):

```ts
  it('changer le moteur d’une piste met à jour le store et les knobs', () => {
    render(<Screen2Sandbox />);
    // vue Beat par défaut : les panneaux de piste sont visibles
    expect(usePatternStore.getState().pattern.tracks[0].voiceType ?? '909').toBe('909');
    fireEvent.click(screen.getByRole('button', { name: '808' })); // bouton moteur du kick
    expect(usePatternStore.getState().pattern.tracks[0].voiceType).toBe('808');
    // les knobs du 808 incluent "Sub", plus aucun "Punch"
    expect(screen.getByText('Sub')).toBeInTheDocument();
    expect(screen.queryByText('Punch')).not.toBeInTheDocument();
  });
```

- [ ] **Step 2: Run test to verify it fails**

Run: `wsl -e bash -lic 'cd ~/dev/sideseek && npx vitest run src/renderer/screens/Screen2Sandbox.test.tsx'`
Expected: FAIL — no `808` button.

- [ ] **Step 3: Update imports + labels/hints**

In `src/renderer/screens/Screen2Sandbox.tsx`:

1. Change the schema import (line 7) from:

```ts
import { SYNTH_PARAM_KEYS } from '../../shared/schema';
```

to:

```ts
import { TRACK_VOICE_TYPES, trackVoiceType, trackParamKeys } from '../../shared/schema';
```

2. In `SYNTH_LABELS` (the `Record<string,string>` of pretty knob labels), add the new keys:

```ts
  sub: 'Sub', snap: 'Snap', detune: 'Detune',
```

3. In `SYNTH_HINTS[role]`, add hints for the new keys. Add to the `kick` object: `sub: 'Longueur/rondeur du sub (chute de pitch)',`. Add to the `clap` object: `snap: 'Niveau du « tac » de bruit',`. Add to the `bass` object: `detune: 'Désaccord des oscillateurs (épaisseur reese)',`. (The `hat` `metallic` engine reuses existing keys `decay/tune/tone/pan` — `tune` already has a kick hint; add a `tune` entry to the `hat` object: `tune: 'Hauteur du cluster métallique',`.)

- [ ] **Step 4: Compute the current voiceType + dynamic knob keys; add engine buttons**

In `PerTrackPanel` (the per-track component), replace:

```ts
  const synthKeys = SYNTH_PARAM_KEYS[track.role] as readonly string[];
```

with:

```ts
  const voiceType = trackVoiceType(track);
  const synthKeys = trackParamKeys(track.role, voiceType);
  const setTrackVoiceType = usePatternStore((s) => s.setTrackVoiceType);
```

Then add the engine-selector buttons just BEFORE the `<PresetSelect … />` (around line 344). Insert:

```tsx
      {/* sélecteur de moteur (instrument) */}
      <div role="group" aria-label={`Moteur ${meta.name}`} className="flex gap-1">
        {TRACK_VOICE_TYPES[track.role].map((vt) => {
          const active = vt === voiceType;
          return (
            <button
              key={vt}
              onClick={() => setTrackVoiceType(trackIndex, vt)}
              title={`Moteur ${vt}`}
              aria-pressed={active}
              className={
                'flex-1 h-7 rounded text-[10px] font-mono border transition ' +
                (active ? 'bg-acid/20 border-acid/50 text-acid' : 'bg-deep border-edge text-muted hover:text-txt')
              }
            >
              {vt}
            </button>
          );
        })}
      </div>
```

(`trackIndex`, `meta`, and the `setSynthParam` selector already exist in `PerTrackPanel`. The knob grid at line ~354 maps `synthKeys`, which now reflects the engine — no change needed there.)

- [ ] **Step 5: Run test + typecheck**

Run: `wsl -e bash -lic 'cd ~/dev/sideseek && npx vitest run src/renderer/screens/Screen2Sandbox.test.tsx && npm run typecheck'`
Expected: PASS + typecheck clean.

- [ ] **Step 6: Commit**

```bash
wsl -e bash -lic 'cd ~/dev/sideseek && rm -f .git/index.lock && git add src/renderer/screens/Screen2Sandbox.tsx src/renderer/screens/Screen2Sandbox.test.tsx && git commit -m ":sparkles: sandbox — boutons de moteur par piste + knobs dynamiques (#3)

Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>"'
```

---

### Task 7: snapshot — expose track voiceType to the tutor

**Files:**
- Modify: `src/renderer/tutor/snapshot.ts`
- Test: `src/renderer/tutor/snapshot.test.ts`

- [ ] **Step 1: Write the failing test**

Append to `src/renderer/tutor/snapshot.test.ts`:

```ts
  it('inclut le voiceType de chaque piste', () => {
    const s = serializeSnapshot(INITIAL_PATTERN);
    expect(s).toContain('909'); // kick par défaut
    const p = {
      ...INITIAL_PATTERN,
      tracks: INITIAL_PATTERN.tracks.map((t, i) =>
        i === 0 ? { ...t, voiceType: '808', synthParams: { tune: 0.5, decay: 0.5, sub: 0.5, drive: 0.5 } } : t,
      ),
    } as typeof INITIAL_PATTERN;
    expect(serializeSnapshot(p)).toContain('808');
  });
```

- [ ] **Step 2: Run test to verify it fails**

Run: `wsl -e bash -lic 'cd ~/dev/sideseek && npx vitest run src/renderer/tutor/snapshot.test.ts'`
Expected: FAIL — the track line has no voiceType (no `909`/`808`).

- [ ] **Step 3: Add voiceType to the track line**

In `src/renderer/tutor/snapshot.ts`:

1. Add the import (top of file): `import { trackVoiceType } from '../../shared/schema';`
2. In the `p.tracks.map((t) => { … })` block, the returned line currently starts with `` `  ${t.role}${mute}: …` ``. Change the role segment to include the engine:

```ts
    return `  ${t.role}/${trackVoiceType(t)}${mute}: ${grid(t.steps)} | ${params} | ${filt} | rev=${t.sends.reverb.toFixed(2)} dly=${t.sends.delay.toFixed(2)} lvl=${t.level.toFixed(2)}`;
```

(Only the `${t.role}` → `${t.role}/${trackVoiceType(t)}` part changes; keep the rest of the line identical. The existing tests assert `toContain('kick')` etc., which still holds.)

- [ ] **Step 4: Run test + typecheck**

Run: `wsl -e bash -lic 'cd ~/dev/sideseek && npx vitest run src/renderer/tutor/snapshot.test.ts && npm run typecheck'`
Expected: PASS + typecheck clean.

- [ ] **Step 5: Commit**

```bash
wsl -e bash -lic 'cd ~/dev/sideseek && rm -f .git/index.lock && git add src/renderer/tutor/snapshot.ts src/renderer/tutor/snapshot.test.ts && git commit -m ":sparkles: snapshot — expose le voiceType de chaque piste au tuteur (#3)

Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>"'
```

---

### Task 8: Full verification + browser check + close #3

**Files:** none (verification only)

- [ ] **Step 1: Full typecheck + test suite + build**

Run: `wsl -e bash -lic 'cd ~/dev/sideseek && npm run typecheck && npx vitest run 2>&1 | tail -6 && npm run build 2>&1 | tail -5'`
Expected: typecheck clean; ALL tests pass; build succeeds.

- [ ] **Step 2: Browser validation (Chrome DevTools MCP, per CLAUDE.md)**

Start dev server (background): `wsl -e bash -lic 'cd ~/dev/sideseek && npm run dev'`; wait for `localhost:5173`; navigate there. In the **Beat** view, via `evaluate_script` for each track, click its alternative engine button (`808`, `snare`, `metallic`, `reese`) and assert:
- the button becomes `aria-pressed="true"`;
- `usePatternStore`-driven knob labels change (e.g. after kick→808, a "Sub" knob label is present and "Punch" is gone);
- `list_console_messages` shows only the expected benign errors (IPC bridge hors Electron, AudioContext autoplay, favicon 404) — no new errors.
Stop the dev server when done.

- [ ] **Step 3: Push + close the issue**

```bash
wsl -e bash -lic 'cd ~/dev/sideseek && git push origin main && gh issue close 3 --comment "Implémenté : chaque piste drum/bass peut changer de moteur (v1 : défaut + 1 alternative — 808, snare, metallic, reese), knobs par moteur, hot-swap audio, défaut = son actuel (rétro-compatible). Tests Vitest + validation navigateur OK. Spec docs/superpowers/specs/2026-06-10-drum-bass-instruments-design.md · Plan docs/superpowers/plans/2026-06-10-drum-bass-instruments.md."'
```

---

## Self-review notes

- **Spec coverage:** schema tables+field+refine (T1), factory refactor (T2), 4 engines (T3), engine hot-swap (T4), store action (T5), UI buttons+dynamic knobs+labels (T6), snapshot (T7), verification+browser (T8). All spec sections mapped.
- **Type consistency:** `voiceType?: string` (schema/store/UI), `trackVoiceType`/`trackParamKeys` (schema, reused by engine/UI/store/snapshot), `createVoice(role, voiceType?)` (voices/engine), `setTrackVoiceType(track, voiceType)` (store/UI). Param key sets per engine consistent across schema table, engine `setParam`, and UI labels.
- **Back-compat:** default voiceType per role has the SAME param keys as `SYNTH_PARAM_KEYS[role]`, so existing patterns (no `voiceType`) stay schema-valid and sound identical. Verified in T1 tests + existing engine.test (T2 safety net).
- **New Tone dependency:** `Tone.MetalSynth` mocked in both `voices.test.ts` (T2) and `engine.test.ts` (T4).
