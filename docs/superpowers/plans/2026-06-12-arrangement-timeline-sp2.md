# SP2 — Instruments rumble/pad/FX + acid 303 → 8 lanes — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Porter la vue Arrangement à 8 lanes en ajoutant 3 instruments synthétisés (rumble, atmos pad, FX riser/impact) + un timbre lead acid 303, chacun audible en lecture séquencée et posable au double-clic.

**Architecture:** Ajout **additif** au `SongSchema` d'un champ `aux: AuxLane[]` (union discriminée par `kind`), le tuple 4-drums + `lead` restant intact. L'`AudioEngine` gagne un tableau `auxVoices` hot-swappé dans `applySong` ; le scheduling traite rumble (step-based), pad (accord tenu) et fx (one-shot). L'UI passe le descripteur `LANES` à 8 entrées et le type `LaneRef` à `number | 'lead' | { aux: number }`.

**Tech Stack:** TypeScript, Zod (schéma partagé), Tone.js (audio), Zustand (store), React + Tailwind (UI), Vitest (tests).

> Spec : `docs/superpowers/specs/2026-06-12-arrangement-timeline-sp2-design.md`. Issue #14.
> Commandes (WSL) : `wsl -e bash -lic 'cd ~/dev/sideseek && npm <cmd>'` — `typecheck`, `test`, `dev`.
> Lancer un fichier de test ciblé : `npx vitest run <chemin>`.

---

## File Structure

| Fichier | Responsabilité | Action |
|---|---|---|
| `src/shared/schema.ts` | `LEAD_VOICE_TYPES` + `LEAD_PARAM_KEYS` : ajout `acid303` | Modifier |
| `src/shared/song-schema.ts` | Clips/lanes aux (Zod union), `aux` dans Song, `makeEmptySong`, `makeDefaultAuxClip` | Modifier |
| `src/shared/scales.ts` | helper `minorTriad(root)` pour l'accord pad par défaut | Modifier |
| `src/renderer/audio/voices.ts` | `createAcid303`, `createRumble`, `createPad`, `createFx` (+ types `FxVoice`/`FxKind`) | Modifier |
| `src/renderer/audio/scheduling.ts` | `songAuxStepEvents`, `songAuxClipStarts` (pad/fx aux début de clip) | Modifier |
| `src/renderer/audio/engine.ts` | `auxVoices`, build + hot-swap `applySong`, déclenchement aux dans la séquence | Modifier |
| `src/renderer/arrangement/song-store.ts` | `LaneRef` étendu, clip ops aux, `addDefaultClip` | Modifier |
| `src/renderer/arrangement/lanes.ts` | `LANES` à 8 entrées (ordre maquette), couleur AMBER | Modifier |
| `src/renderer/arrangement/Lane.tsx` | rendu des clips aux + double-clic | Modifier |
| `src/renderer/arrangement/TrackHeader.tsx` | sélecteurs level/muted/solo pour lanes aux | Modifier |
| `*.test.ts(x)` correspondants | tests TDD | Créer/Modifier |

---

## Task 1: Timbre lead acid 303 (schéma + voix)

**Files:**
- Modify: `src/shared/schema.ts:41-48`
- Test: `src/shared/schema.test.ts`
- Modify: `src/renderer/audio/voices.ts` (ajout `createAcid303`, branchement dans `createLeadVoice`)
- Test: `src/renderer/audio/voices.test.ts`

- [ ] **Step 1: Test schéma — `acid303` dans les types lead**

Ajouter à `src/shared/schema.test.ts` :
```ts
import { LEAD_VOICE_TYPES, LEAD_PARAM_KEYS } from './schema';

describe('timbre acid303', () => {
  it('acid303 est un type de lead avec ses 4 clés de params', () => {
    expect(LEAD_VOICE_TYPES).toContain('acid303');
    expect(LEAD_PARAM_KEYS.acid303).toEqual(['cutoff', 'reso', 'env', 'decay']);
  });
});
```

- [ ] **Step 2: Lancer le test → échec**

Run: `wsl -e bash -lic 'cd ~/dev/sideseek && npx vitest run src/shared/schema.test.ts'`
Expected: FAIL (`acid303` absent).

- [ ] **Step 3: Implémenter dans `schema.ts`**

```ts
export const LEAD_VOICE_TYPES = ['supersaw', 'fmPiano', 'soft', 'acid303'] as const;

export const LEAD_PARAM_KEYS = {
  supersaw: ['cutoff', 'reso', 'detune', 'release'],
  fmPiano: ['cutoff', 'brightness', 'bell', 'release'],
  soft: ['cutoff', 'reso', 'attack', 'release'],
  acid303: ['cutoff', 'reso', 'env', 'decay'],
} as const satisfies Record<LeadVoiceType, readonly string[]>;
```

- [ ] **Step 4: Test voix — `createAcid303` accepte ses params**

Ajouter à `src/renderer/audio/voices.test.ts` (suivre le style des tests de voix existants ; Tone est réel sous jsdom mais l'instanciation fonctionne) :
```ts
import { createLeadVoice } from './voices';

it('createLeadVoice(acid303) accepte ses clés de params et se dispose', () => {
  const v = createLeadVoice('acid303');
  expect(() => {
    for (const k of ['cutoff', 'reso', 'env', 'decay']) v.setParam(k, 0.5);
  }).not.toThrow();
  expect(() => v.dispose()).not.toThrow();
});
```

- [ ] **Step 5: Lancer → échec** (`createLeadVoice` ne gère pas `acid303`).

Run: `wsl -e bash -lic 'cd ~/dev/sideseek && npx vitest run src/renderer/audio/voices.test.ts'`

- [ ] **Step 6: Implémenter `createAcid303` dans `voices.ts`**

Avant `createLeadVoice`, ajouter :
```ts
function createAcid303(): LeadVoice {
  // TB-303 : monophonique, sawtooth, filtre lowpass très résonant, enveloppe de filtre
  // percussive (le « miaulement » acid). Joue la note la plus grave de l'accord (mono).
  const synth = new Tone.MonoSynth({
    oscillator: { type: 'sawtooth' },
    filter: { type: 'lowpass', rolloff: -24 },
    filterEnvelope: { attack: 0.005, decay: 0.2, sustain: 0.1, release: 0.2, baseFrequency: 300, octaves: 3 },
    envelope: { attack: 0.005, decay: 0.2, sustain: 0.2, release: 0.1 },
  } as ConstructorParameters<typeof Tone.MonoSynth>[0]);
  const filter = new Tone.Filter(8000, 'lowpass');
  synth.connect(filter);
  return {
    out: filter,
    triggerChord: (notes, time, vel, duration = '16n') => {
      if (notes.length === 0) return;
      synth.triggerAttackRelease(notes[0], duration, time, vel); // mono : 1re note
    },
    setParam: (key, v) => {
      if (key === 'cutoff') synth.filterEnvelope.baseFrequency = lerp(80, 2000, v);
      if (key === 'reso') synth.filter.Q.value = lerp(1, 18, v);
      if (key === 'env') synth.filterEnvelope.octaves = lerp(0, 5, v);
      if (key === 'decay') { synth.filterEnvelope.decay = lerp(0.05, 0.5, v); synth.envelope.decay = lerp(0.05, 0.5, v); }
    },
    dispose: () => { synth.dispose(); filter.dispose(); },
  };
}
```
Dans `createLeadVoice`, ajouter la branche :
```ts
export function createLeadVoice(voiceType: LeadVoiceType): LeadVoice {
  switch (voiceType) {
    case 'fmPiano': return createFmPiano();
    case 'soft': return createSoft();
    case 'acid303': return createAcid303();
    case 'supersaw':
    default: return createSupersaw();
  }
}
```

- [ ] **Step 7: Lancer les deux fichiers → vert** + `typecheck`

Run: `wsl -e bash -lic 'cd ~/dev/sideseek && npx vitest run src/shared/schema.test.ts src/renderer/audio/voices.test.ts && npm run typecheck'`
Expected: PASS, typecheck clean.

- [ ] **Step 8: Commit**

```bash
git add src/shared/schema.ts src/shared/schema.test.ts src/renderer/audio/voices.ts src/renderer/audio/voices.test.ts
git commit -m ":sparkles: lead — timbre acid 303 (TB-303) sélectionnable (#14)"
```

---

## Task 2: Schéma des lanes aux + `aux` dans le Song

**Files:**
- Modify: `src/shared/scales.ts` (helper `minorTriad`)
- Test: `src/shared/scales.test.ts`
- Modify: `src/shared/song-schema.ts`
- Test: `src/shared/song-schema.test.ts`

- [ ] **Step 1: Test `minorTriad`**

Ajouter à `src/shared/scales.test.ts` :
```ts
import { minorTriad } from './scales';

describe('minorTriad', () => {
  it('C → triade mineure C/Eb(D#)/G en octave 3', () => {
    expect(minorTriad('C')).toEqual(['C3', 'D#3', 'G3']);
  });
  it('A → A/C/E', () => {
    expect(minorTriad('A')).toEqual(['A3', 'C4', 'E4']);
  });
});
```

- [ ] **Step 2: Lancer → échec**

Run: `wsl -e bash -lic 'cd ~/dev/sideseek && npx vitest run src/shared/scales.test.ts'`

- [ ] **Step 3: Implémenter `minorTriad` dans `scales.ts`**

```ts
/** Triade mineure (fond., tierce mineure +3, quinte +7) à partir d'une racine, octave par défaut 3. */
export function minorTriad(root: RootName, octave = 3): string[] {
  const rootPc = ROOT_NAMES.indexOf(root); // index = pitch class
  return [0, 3, 7].map((iv) => {
    const abs = rootPc + iv;
    return `${ROOT_NAMES[abs % 12]}${octave + Math.floor(abs / 12)}`;
  });
}
```

- [ ] **Step 4: Lancer → vert**

- [ ] **Step 5: Test schéma aux (à ajouter à `song-schema.test.ts`)**

```ts
import { AuxLaneSchema, AUX_PARAM_KEYS, SongSchema, makeEmptySong, makeDefaultAuxClip } from './song-schema';

const auxBaseValues = (kind: 'rumble' | 'pad' | 'fx') => ({
  kind,
  synthParams: Object.fromEntries(AUX_PARAM_KEYS[kind].map((k) => [k, 0.5])),
  level: 0.6, muted: false,
  filter: { type: 'off' as const, cutoff: 1000, resonance: 0.2 },
  sends: { reverb: 0.2, delay: 0 },
  clips: [],
});

describe('AuxLaneSchema', () => {
  it('valide une lane rumble avec ses clés de params exactes', () => {
    expect(AuxLaneSchema.safeParse(auxBaseValues('rumble')).success).toBe(true);
  });
  it('rejette une clé de param étrangère au kind', () => {
    const bad = { ...auxBaseValues('pad'), synthParams: { ...auxBaseValues('pad').synthParams, tune: 0.5 } };
    expect(AuxLaneSchema.safeParse(bad).success).toBe(false);
  });
  it('rejette un fxKind inconnu dans un clip fx', () => {
    const bad = { ...auxBaseValues('fx'), clips: [{ startBar: 0, lengthBars: 2, fxKind: 'nope' }] };
    expect(AuxLaneSchema.safeParse(bad).success).toBe(false);
  });
  it('valide un clip pad avec un accord de hauteurs valides', () => {
    const ok = { ...auxBaseValues('pad'), clips: [{ startBar: 0, lengthBars: 1, chord: ['C3', 'D#3', 'G3'] }] };
    expect(AuxLaneSchema.safeParse(ok).success).toBe(true);
  });
});

describe('Song.aux', () => {
  it('makeEmptySong crée 3 lanes aux (rumble, pad, fx)', () => {
    const s = makeEmptySong();
    expect(s.aux.map((l) => l.kind)).toEqual(['rumble', 'pad', 'fx']);
  });
  it('rétro-compat : un song sans aux est valide et reçoit aux: []', () => {
    const s = makeEmptySong();
    const { aux: _drop, ...withoutAux } = s as Record<string, unknown>;
    const parsed = SongSchema.parse(withoutAux);
    expect(parsed.aux).toEqual([]);
  });
  it('makeDefaultAuxClip(fx) → riser de 2 mesures', () => {
    const clip = makeDefaultAuxClip('fx', 4, makeEmptySong());
    expect(clip).toMatchObject({ startBar: 4, lengthBars: 2, fxKind: 'riser' });
  });
  it('makeDefaultAuxClip(pad) → accord mineur sur la racine du lead', () => {
    const song = makeEmptySong(); // lead key root = C
    const clip = makeDefaultAuxClip('pad', 0, song) as { chord: string[] };
    expect(clip.chord).toEqual(['C3', 'D#3', 'G3']);
  });
});
```

- [ ] **Step 6: Lancer → échec** (`AuxLaneSchema` etc. absents).

- [ ] **Step 7: Implémenter dans `song-schema.ts`**

En tête, ajouter `minorTriad` à l'import scales :
```ts
import { parsePitch, minorTriad } from './scales';
```
Après `LeadClipSchema`, ajouter les clips/lanes aux :
```ts
// --- Lanes auxiliaires (arrangement-only) : rumble / pad / fx ---

export const RumbleClipSchema = ClipSchema; // { startBar, lengthBars, steps[], velocities[] }

export const PadClipSchema = z
  .object({
    startBar: z.number().int().min(0),
    lengthBars: z.number().int().min(1),
    chord: z.array(z.string()),
  })
  .superRefine((c, ctx) => {
    for (const p of c.chord)
      if (!parsePitch(p)) ctx.addIssue({ code: z.ZodIssueCode.custom, message: `hauteur invalide : "${p}"` });
  });

export const FX_KINDS = ['riser', 'impact', 'downlifter'] as const;
export const FxClipSchema = z.object({
  startBar: z.number().int().min(0),
  lengthBars: z.number().int().min(1),
  fxKind: z.enum(FX_KINDS),
});

export const AUX_KINDS = ['rumble', 'pad', 'fx'] as const;
export type AuxKind = (typeof AUX_KINDS)[number];

export const AUX_PARAM_KEYS = {
  rumble: ['tune', 'decay', 'drive', 'tone'],
  pad: ['cutoff', 'attack', 'release', 'shimmer'],
  fx: ['sweep', 'tone', 'decay', 'drive'],
} as const satisfies Record<AuxKind, readonly string[]>;

const auxBase = {
  synthParams: z.record(z.string(), z.number().min(0).max(1)),
  level: z.number().min(0).max(1),
  muted: z.boolean().default(false),
  filter: z.object({
    type: z.enum(['lp', 'hp', 'off']),
    cutoff: z.number().min(20).max(20000),
    resonance: z.number().min(0).max(1),
  }),
  sends: z.object({ reverb: z.number().min(0).max(1), delay: z.number().min(0).max(1) }),
};

export const AuxLaneSchema = z
  .discriminatedUnion('kind', [
    z.object({ kind: z.literal('rumble'), ...auxBase, clips: z.array(RumbleClipSchema) }),
    z.object({ kind: z.literal('pad'), ...auxBase, clips: z.array(PadClipSchema) }),
    z.object({ kind: z.literal('fx'), ...auxBase, clips: z.array(FxClipSchema) }),
  ])
  .superRefine((l, ctx) => validateSynthParamKeys(ctx, l.synthParams, AUX_PARAM_KEYS[l.kind], l.kind));

export type RumbleClip = z.infer<typeof RumbleClipSchema>;
export type PadClip = z.infer<typeof PadClipSchema>;
export type FxClip = z.infer<typeof FxClipSchema>;
export type AuxClip = RumbleClip | PadClip | FxClip;
export type AuxLane = z.infer<typeof AuxLaneSchema>;
```
Importer aussi `validateSynthParamKeys` depuis `./schema` (l'ajouter à l'import existant en tête de fichier).

Dans `SongSchema.object({...})`, ajouter la clé `aux` (après `lead`) :
```ts
    lead: LeadLaneSchema.nullable().default(null),
    aux: z.array(AuxLaneSchema).default([]),
```
Dans le `superRefine` du Song, étendre la vérif de bornes aux clips aux (après la boucle `s.lead?.clips...`) :
```ts
    s.aux.forEach((lane, li) =>
      lane.clips.forEach((c, ci) => checkClip(c.startBar, c.lengthBars, ['aux', li, 'clips', ci])));
```

- [ ] **Step 8: Implémenter `makeEmptySong` (aux) + `makeDefaultAuxClip`**

Dans `makeEmptySong`, ajouter un helper local et le champ `aux` au retour :
```ts
  const auxLane = (kind: AuxKind): AuxLane => ({
    kind,
    synthParams: Object.fromEntries(AUX_PARAM_KEYS[kind].map((k) => [k, 0.5])),
    level: kind === 'fx' ? 0.5 : 0.6,
    muted: false,
    filter: { type: 'off', cutoff: 1000, resonance: 0.2 },
    sends: { reverb: kind === 'rumble' ? 0 : 0.3, delay: 0 },
    clips: [],
  }) as AuxLane;
```
puis dans l'objet retourné, après `lead: { ... }` :
```ts
    aux: [auxLane('rumble'), auxLane('pad'), auxLane('fx')],
```
Ajouter en fin de fichier :
```ts
import type { RootName } from './scales';

export function makeDefaultAuxClip(kind: AuxKind, atBar: number, song: Song): AuxClip {
  if (kind === 'rumble') {
    const n = STEPS_PER_BAR;
    return { startBar: atBar, lengthBars: 1, steps: Array.from({ length: n }, (_, i) => i % 4 === 0), velocities: Array(n).fill(0.8) };
  }
  if (kind === 'pad') {
    const root = (song.lead?.key.root ?? 'C') as RootName;
    return { startBar: atBar, lengthBars: 1, chord: minorTriad(root) };
  }
  return { startBar: atBar, lengthBars: 2, fxKind: 'riser' };
}
```

- [ ] **Step 9: Lancer → vert + typecheck**

Run: `wsl -e bash -lic 'cd ~/dev/sideseek && npx vitest run src/shared/song-schema.test.ts src/shared/scales.test.ts && npm run typecheck'`
Expected: PASS.

- [ ] **Step 10: Commit**

```bash
git add src/shared/scales.ts src/shared/scales.test.ts src/shared/song-schema.ts src/shared/song-schema.test.ts
git commit -m ":sparkles: song — lanes aux typées (rumble/pad/fx) + clip par défaut (#14)"
```

---

## Task 3: Voix audio des nouveaux instruments

**Files:**
- Modify: `src/renderer/audio/voices.ts` (`createRumble`, `createPad`, `createFx`, types `FxKind`/`FxVoice`)
- Test: `src/renderer/audio/voices.test.ts`

- [ ] **Step 1: Tests des 3 voix (params acceptés + dispose)**

Ajouter à `voices.test.ts` :
```ts
import { createRumble, createPad, createFx } from './voices';
import { AUX_PARAM_KEYS } from '../../shared/song-schema';

it('createRumble accepte ses params et se dispose', () => {
  const v = createRumble();
  expect(() => { for (const k of AUX_PARAM_KEYS.rumble) v.setParam(k, 0.5); }).not.toThrow();
  expect(() => v.dispose()).not.toThrow();
});
it('createPad accepte ses params, joue un accord et se dispose', () => {
  const v = createPad();
  expect(() => { for (const k of AUX_PARAM_KEYS.pad) v.setParam(k, 0.5); }).not.toThrow();
  expect(() => v.triggerChord(['C3', 'D#3', 'G3'], 0, 0.7, '1m')).not.toThrow();
  expect(() => v.dispose()).not.toThrow();
});
it('createFx accepte ses params, déclenche chaque fxKind et se dispose', () => {
  const v = createFx();
  expect(() => { for (const k of AUX_PARAM_KEYS.fx) v.setParam(k, 0.5); }).not.toThrow();
  for (const kind of ['riser', 'impact', 'downlifter'] as const)
    expect(() => v.triggerFx(kind, 0, 0.8, 1.5)).not.toThrow();
  expect(() => v.dispose()).not.toThrow();
});
```

- [ ] **Step 2: Lancer → échec** (factories absentes).

- [ ] **Step 3: Implémenter les types + 3 factories dans `voices.ts`**

Après l'interface `LeadVoice`, ajouter :
```ts
export type FxKind = 'riser' | 'impact' | 'downlifter';
export interface FxVoice {
  out: Tone.ToneAudioNode;
  triggerFx: (kind: FxKind, time: number, velocity: number, durationSec: number) => void;
  setParam: (key: string, value: number) => void;
  dispose: () => void;
}
```
Puis les factories :
```ts
function createRumble(): Voice {
  // Sub sinus distordu à longue chute : roule entre les kicks (sidechainé côté engine).
  const dist = new Tone.Distortion(0.2);
  const lp = new Tone.Filter(220, 'lowpass').connect(dist);
  const sub = new Tone.Synth({
    oscillator: { type: 'sine' },
    envelope: { attack: 0.005, decay: 0.4, sustain: 0.25, release: 0.3 },
  }).connect(lp);
  let baseNote = 'C1';
  let decay = 0.4;
  return {
    out: dist,
    trigger: (time, vel) => sub.triggerAttackRelease(baseNote, decay + 0.2, time, vel),
    setParam: (key, v) => {
      if (key === 'tune') baseNote = Tone.Frequency(lerp(28, 60, v), 'hz').toNote();
      if (key === 'decay') { decay = lerp(0.2, 1.2, v); sub.envelope.decay = decay; }
      if (key === 'drive') dist.distortion = v;
      if (key === 'tone') lp.frequency.value = lerp(80, 600, v);
    },
    dispose: () => { sub.dispose(); lp.dispose(); dist.dispose(); },
  };
}

function createPad(): LeadVoice {
  // Nappe poly tenue, attaque/relâche longs (réutilise l'interface LeadVoice pour triggerChord).
  const synth = new Tone.PolySynth(Tone.Synth, {
    oscillator: { type: 'fatsawtooth', count: 2, spread: 30 },
    envelope: { attack: 0.6, decay: 0.4, sustain: 0.8, release: 1.6 },
  } as Parameters<typeof Tone.PolySynth.prototype.set>[0]);
  const filter = new Tone.Filter(1200, 'lowpass');
  synth.connect(filter);
  return {
    out: filter,
    triggerChord: (notes, time, vel, duration = '1m') => synth.triggerAttackRelease(notes, duration, time, vel * 0.7),
    setParam: (key, v) => {
      if (key === 'cutoff') filter.frequency.value = lerp(300, 6000, v);
      if (key === 'attack') synth.set({ envelope: { attack: lerp(0.1, 1.5, v) } });
      if (key === 'release') synth.set({ envelope: { release: lerp(0.3, 3, v) } });
      if (key === 'shimmer') synth.set({ oscillator: { type: 'fatsawtooth', spread: lerp(10, 70, v) } });
    },
    dispose: () => { synth.dispose(); filter.dispose(); },
  };
}

function createFx(): FxVoice {
  // Bruit filtré balayé + boom pour l'impact. Le balayage suit la durée du clip.
  const out = new Tone.Gain(1);
  const amp = new Tone.Gain(0).connect(out);
  const filter = new Tone.Filter(800, 'bandpass').connect(amp);
  const noise = new Tone.Noise('white').start().connect(filter);
  const boom = new Tone.MembraneSynth({ octaves: 6, pitchDecay: 0.1 }).connect(out);
  let sweep = 0.6, tone = 0.5;
  return {
    out,
    triggerFx: (kind, time, vel, durationSec) => {
      const g = amp.gain, f = filter.frequency;
      const dur = kind === 'impact' ? 0.4 : Math.max(0.2, durationSec);
      g.cancelScheduledValues(time);
      f.cancelScheduledValues(time);
      if (kind === 'riser') {
        g.setValueAtTime(0.0001, time); g.linearRampToValueAtTime(vel * 0.6, time + dur); g.linearRampToValueAtTime(0, time + dur + 0.05);
        f.setValueAtTime(lerp(200, 800, tone), time); f.exponentialRampToValueAtTime(lerp(2000, 8000, sweep), time + dur);
      } else if (kind === 'downlifter') {
        g.setValueAtTime(vel * 0.6, time); g.linearRampToValueAtTime(0, time + dur);
        f.setValueAtTime(lerp(4000, 10000, sweep), time); f.exponentialRampToValueAtTime(300, time + dur);
      } else {
        g.setValueAtTime(vel, time); g.exponentialRampToValueAtTime(0.0001, time + dur);
        boom.triggerAttackRelease(50, 0.3, time, vel);
      }
    },
    setParam: (key, v) => { if (key === 'sweep') sweep = v; if (key === 'tone') tone = v; /* decay/drive réservés (réglage fin SP3) */ },
    dispose: () => { noise.dispose(); filter.dispose(); amp.dispose(); boom.dispose(); out.dispose(); },
  };
}

export { createRumble, createPad, createFx };
```

- [ ] **Step 4: Lancer → vert + typecheck**

Run: `wsl -e bash -lic 'cd ~/dev/sideseek && npx vitest run src/renderer/audio/voices.test.ts && npm run typecheck'`

- [ ] **Step 5: Commit**

```bash
git add src/renderer/audio/voices.ts src/renderer/audio/voices.test.ts
git commit -m ":sparkles: voices — rumble / atmos pad / FX (riser·impact·downlifter) (#14)"
```

---

## Task 4: Scheduling des lanes aux

**Files:**
- Modify: `src/renderer/audio/scheduling.ts`
- Test: `src/renderer/audio/scheduling.test.ts`

- [ ] **Step 1: Tests des helpers aux**

Ajouter à `scheduling.test.ts` (construire un song via `makeEmptySong` et y poser des clips aux) :
```ts
import { songAuxStepEvents, songAuxClipStart } from './scheduling';
import { makeEmptySong, makeDefaultAuxClip } from '../../shared/song-schema';
import { STEPS_PER_BAR } from '../../shared/schema';

function songWithAuxClips() {
  const s = makeEmptySong();
  // rumble (aux[0]) : clip par défaut à la mesure 0 (steps sur chaque temps)
  s.aux[0].clips = [makeDefaultAuxClip('rumble', 0, s)] as never;
  // pad (aux[1]) : accord tenu, 1 mesure, à la mesure 0
  s.aux[1].clips = [makeDefaultAuxClip('pad', 0, s)] as never;
  // fx (aux[2]) : riser 2 mesures à la mesure 0
  s.aux[2].clips = [makeDefaultAuxClip('fx', 0, s)] as never;
  return s;
}

describe('scheduling aux', () => {
  it('rumble : événement de pas sur le 1er pas (step 0)', () => {
    const evs = songAuxStepEvents(songWithAuxClips(), 0);
    expect(evs.some((e) => e.auxIndex === 0)).toBe(true);
  });
  it('rumble : pas d’événement sur un pas éteint (step 1)', () => {
    const evs = songAuxStepEvents(songWithAuxClips(), 1);
    expect(evs.some((e) => e.auxIndex === 0)).toBe(false);
  });
  it('pad : démarrage de clip détecté au 1er pas du clip uniquement', () => {
    const s = songWithAuxClips();
    expect(songAuxClipStart(s, 1, 0)).toMatchObject({ kind: 'pad' }); // aux[1], absStep 0
    expect(songAuxClipStart(s, 1, 1)).toBeNull(); // pas le 1er pas
  });
  it('fx : démarrage de clip → fxKind + durée en pas', () => {
    const start = songAuxClipStart(songWithAuxClips(), 2, 0);
    expect(start).toMatchObject({ kind: 'fx', fxKind: 'riser', lengthSteps: 2 * STEPS_PER_BAR });
  });
});
```

- [ ] **Step 2: Lancer → échec**

- [ ] **Step 3: Implémenter dans `scheduling.ts`**

Importer les types aux :
```ts
import type { Song, Clip, LeadClip, AuxLane, RumbleClip, PadClip, FxClip } from '../../shared/song-schema';
import type { FxKind } from './voices';
```
Ajouter :
```ts
export interface AuxStepEvent { auxIndex: number; velocity: number; }

/** Lanes aux 'rumble' actives (pas allumé) au pas absolu donné. */
export function songAuxStepEvents(song: Song, absStep: number): AuxStepEvent[] {
  const bar = Math.floor(absStep / STEPS_PER_BAR);
  const events: AuxStepEvent[] = [];
  song.aux.forEach((lane, auxIndex) => {
    if (lane.kind !== 'rumble') return;
    const clip = clipAtBar<RumbleClip>(lane.clips as RumbleClip[], bar);
    if (!clip) return;
    const i = localStep(clip, absStep);
    if (clip.steps[i]) events.push({ auxIndex, velocity: clip.velocities[i] ?? 0.8 });
  });
  return events;
}

export type AuxClipStart =
  | { kind: 'pad'; notes: string[]; lengthSteps: number }
  | { kind: 'fx'; fxKind: FxKind; lengthSteps: number };

/**
 * Pour une lane aux 'pad' ou 'fx', retourne l'amorce si `absStep` est le PREMIER pas
 * d'un clip (déclenchement unique : accord tenu / one-shot), sinon null.
 */
export function songAuxClipStart(song: Song, auxIndex: number, absStep: number): AuxClipStart | null {
  const lane = song.aux[auxIndex] as AuxLane | undefined;
  if (!lane) return null;
  const bar = Math.floor(absStep / STEPS_PER_BAR);
  if (absStep % STEPS_PER_BAR !== 0) return null; // les clips démarrent sur une frontière de mesure
  if (lane.kind === 'pad') {
    const clip = (lane.clips as PadClip[]).find((c) => c.startBar === bar);
    if (!clip) return null;
    return { kind: 'pad', notes: clip.chord, lengthSteps: clip.lengthBars * STEPS_PER_BAR };
  }
  if (lane.kind === 'fx') {
    const clip = (lane.clips as FxClip[]).find((c) => c.startBar === bar);
    if (!clip) return null;
    return { kind: 'fx', fxKind: clip.fxKind, lengthSteps: clip.lengthBars * STEPS_PER_BAR };
  }
  return null;
}
```
> `clipAtBar` et `localStep` existent déjà dans le fichier (rendus utilisables ici). `Clip`/`LeadClip` restent importés comme avant.

- [ ] **Step 4: Lancer → vert + typecheck**

Run: `wsl -e bash -lic 'cd ~/dev/sideseek && npx vitest run src/renderer/audio/scheduling.test.ts && npm run typecheck'`

- [ ] **Step 5: Commit**

```bash
git add src/renderer/audio/scheduling.ts src/renderer/audio/scheduling.test.ts
git commit -m ":sparkles: scheduling — événements des lanes aux (rumble/pad/fx) (#14)"
```

---

## Task 5: Engine — voix aux, hot-swap, déclenchement

**Files:**
- Modify: `src/renderer/audio/engine.ts`
- Test: `src/renderer/audio/engine.test.ts`

- [ ] **Step 1: Test `applySong` hot-swap des voix aux**

Lire le style de `engine.test.ts` (Tone mocké). Ajouter un test qui vérifie que jouer un song avec aux ne jette pas et que les voix aux sont créées/disposées. Comme l'engine mocke Tone, asserter l'absence d'exception + le nombre de slots aux :
```ts
it('applySong crée une voix par lane aux et rejoue sans erreur', async () => {
  const engine = new AudioEngine();
  engine.setMode('arrangement');
  const song = makeEmptySong();
  song.aux[0].clips = [makeDefaultAuxClip('rumble', 0, song)] as never;
  await engine.start();          // construit le graphe (Tone.start mocké)
  expect(() => engine.applySong(song)).not.toThrow();
  expect(engine.auxVoiceCount()).toBe(3); // getter de test exposé
  engine.dispose();
});
```
> Adapter aux conventions existantes du fichier (imports `makeEmptySong`, `makeDefaultAuxClip`). Si l'engine est testé via un mock Tone partagé, suivre exactement le pattern déjà en place.

- [ ] **Step 2: Lancer → échec** (`auxVoiceCount` / gestion aux absentes).

- [ ] **Step 3: Champs + build des voix aux**

Dans la classe, ajouter les champs (près des autres tableaux de voix) :
```ts
  private auxVoices: (Voice | LeadVoice | FxVoice)[] = [];
  private auxFilters: Tone.Filter[] = [];
  private auxGains: Tone.Gain[] = [];
  private auxKinds: AuxKind[] = [];
  private auxSendReverb: Tone.Gain[] = [];
  private auxSendDelay: Tone.Gain[] = [];
  private auxPadActiveUntil: number[] = []; // pas absolu jusqu'auquel le pad courant est tenu
```
Imports en tête :
```ts
import { createVoice, createLeadVoice, createRumble, createPad, createFx, type Voice, type LeadVoice, type FxVoice, type FxKind } from './voices';
import { stepEvents, leadEventsAt, songStepEvents, songLeadEventAt, songAuxStepEvents, songAuxClipStart } from './scheduling';
import type { Song, AuxLane } from '../../shared/song-schema';
import type { AuxKind } from '../../shared/song-schema';
```
Ajouter une factory interne + getter de test :
```ts
  private makeAuxVoice(kind: AuxKind): Voice | LeadVoice | FxVoice {
    return kind === 'rumble' ? createRumble() : kind === 'pad' ? createPad() : createFx();
  }
  auxVoiceCount() { return this.auxVoices.length; }
```

- [ ] **Step 4: Hot-swap dans `applySong`**

Juste après la boucle `song.lanes.forEach(...)` et le bloc `if (song.lead)`, avant les bus FX, insérer la synchro des voix aux :
```ts
    // Voix aux : aligne le tableau sur song.aux (création/hot-swap par kind).
    song.aux.forEach((lane: AuxLane, i) => {
      if (this.auxKinds[i] !== lane.kind) {
        this.auxVoices[i]?.dispose();
        const voice = this.makeAuxVoice(lane.kind);
        const filter = this.auxFilters[i] ?? new Tone.Filter(20000, 'lowpass');
        const gain = this.auxGains[i] ?? new Tone.Gain(0.6);
        voice.out.connect(filter);
        if (!this.auxFilters[i]) {
          filter.connect(gain);
          // rumble sidechainé (duck) ; pad/fx → master direct.
          gain.connect(lane.kind === 'rumble' ? this.duck : this.master);
          const sr = new Tone.Gain(0).connect(this.reverb);
          const sd = new Tone.Gain(0).connect(this.delay);
          gain.connect(sr); gain.connect(sd);
          this.auxSendReverb[i] = sr; this.auxSendDelay[i] = sd;
        }
        this.auxVoices[i] = voice;
        this.auxFilters[i] = filter;
        this.auxGains[i] = gain;
        this.auxKinds[i] = lane.kind;
      }
      Object.entries(lane.synthParams).forEach(([k, v]) => this.auxVoices[i].setParam(k, v));
      this.auxSendReverb[i].gain.value = lane.sends.reverb;
      this.auxSendDelay[i].gain.value = lane.sends.delay;
      const f = this.auxFilters[i];
      if (lane.filter.type === 'off') f.frequency.value = 20000;
      else { f.type = lane.filter.type === 'hp' ? 'highpass' : 'lowpass'; f.frequency.value = lane.filter.cutoff; f.Q.value = lane.filter.resonance * 12; }
      this.auxGains[i].gain.value = lane.muted ? 0 : lane.level;
    });
```

- [ ] **Step 5: Déclenchement aux dans la séquence du song**

Dans le callback de la `Tone.Sequence` de `applySong` (après `songLeadEventAt`), ajouter :
```ts
          // Lanes aux : rumble (step), pad (accord tenu au début de clip), fx (one-shot).
          for (const e of songAuxStepEvents(s, absStep)) {
            (this.auxVoices[e.auxIndex] as Voice).trigger(time, e.velocity);
          }
          s.aux.forEach((lane, ai) => {
            if (lane.kind === 'rumble') return;
            const start = songAuxClipStart(s, ai, absStep);
            if (!start) return;
            const durSec = Tone.Time('16n').toSeconds() * start.lengthSteps;
            if (start.kind === 'pad') (this.auxVoices[ai] as LeadVoice).triggerChord(start.notes, time, 0.7, durSec);
            else (this.auxVoices[ai] as FxVoice).triggerFx(start.fxKind, time, 0.85, durSec);
          });
```

- [ ] **Step 6: Dispose des voix aux**

Dans `dispose()`, ajouter :
```ts
    this.auxVoices.forEach((v) => v.dispose());
    this.auxFilters.forEach((f) => f.dispose());
    this.auxGains.forEach((g) => g.dispose());
    this.auxSendReverb.forEach((g) => g.dispose());
    this.auxSendDelay.forEach((g) => g.dispose());
```

- [ ] **Step 7: Lancer engine.test + typecheck → vert**

Run: `wsl -e bash -lic 'cd ~/dev/sideseek && npx vitest run src/renderer/audio/engine.test.ts && npm run typecheck'`
Expected: PASS. Si le mock Tone ne fournit pas `Filter/Gain/Noise/MembraneSynth/Frequency`, compléter le mock du fichier de test comme pour les voix existantes.

- [ ] **Step 8: Commit**

```bash
git add src/renderer/audio/engine.ts src/renderer/audio/engine.test.ts
git commit -m ":sparkles: engine — voix aux (rumble/pad/fx) : build, hot-swap applySong, déclenchement (#14)"
```

---

## Task 6: Store — `LaneRef` étendu + `addDefaultClip`

**Files:**
- Modify: `src/renderer/arrangement/song-store.ts`
- Test: `src/renderer/arrangement/song-store.test.ts`

- [ ] **Step 1: Tests aux dans le store**

Ajouter à `song-store.test.ts` :
```ts
import { useSongStore } from './song-store';

beforeEach(() => useSongStore.getState().reset());

describe('clips des lanes aux', () => {
  it('addDefaultClip pose un clip valide sur une lane aux (rumble)', () => {
    useSongStore.getState().addDefaultClip({ aux: 0 }, 0);
    expect(useSongStore.getState().song.aux[0].clips).toHaveLength(1);
  });
  it('addDefaultClip refuse le chevauchement', () => {
    const s = useSongStore.getState();
    s.addDefaultClip({ aux: 0 }, 0);
    s.addDefaultClip({ aux: 0 }, 0); // même mesure → no-op
    expect(useSongStore.getState().song.aux[0].clips).toHaveLength(1);
  });
  it('moveClip déplace un clip aux avec snap mesure', () => {
    const s = useSongStore.getState();
    s.addDefaultClip({ aux: 0 }, 0);
    s.moveClip({ aux: 0 }, 0, 4);
    expect(useSongStore.getState().song.aux[0].clips[0].startBar).toBe(4);
  });
  it('toggleMute coupe une lane aux', () => {
    useSongStore.getState().toggleMute({ aux: 1 });
    expect(useSongStore.getState().song.aux[1].muted).toBe(true);
  });
  it('deleteClip retire un clip aux', () => {
    const s = useSongStore.getState();
    s.addDefaultClip({ aux: 2 }, 0);
    s.deleteClip({ aux: 2 }, 0);
    expect(useSongStore.getState().song.aux[2].clips).toHaveLength(0);
  });
});
```

- [ ] **Step 2: Lancer → échec**

- [ ] **Step 3: Étendre `LaneRef` et les helpers**

```ts
import { makeEmptySong, clipFromPattern, makeDefaultAuxClip } from '../../shared/song-schema';

export type LaneRef = number | 'lead' | { aux: number };
const isAux = (l: LaneRef): l is { aux: number } => typeof l === 'object' && l !== null;
```
Mettre à jour `readClips` :
```ts
function readClips(song: Song, lane: LaneRef): { startBar: number; lengthBars: number }[] {
  if (isAux(lane)) return song.aux[lane.aux]?.clips ?? [];
  return lane === 'lead' ? (song.lead?.clips ?? []) : song.lanes[lane as number].clips;
}
```
Mettre à jour `writeClips` :
```ts
function writeClips(song: Song, lane: LaneRef, clips: { startBar: number; lengthBars: number }[]): Song {
  if (isAux(lane)) {
    return { ...song, aux: song.aux.map((l, i) => (i === lane.aux ? { ...l, clips: clips as typeof l.clips } : l)) };
  }
  if (lane === 'lead') {
    if (!song.lead) return song;
    return { ...song, lead: { ...song.lead, clips: clips as LeadClip[] } };
  }
  return { ...song, lanes: song.lanes.map((l, i) => (i === lane ? { ...l, clips: clips as Clip[] } : l)) as Song['lanes'] };
}
```
> `moveClip`, `deleteClip`, `duplicateClip`, `selectClip` passent par `readClips`/`writeClips` → fonctionnent tels quels pour les lanes aux (le cast `as (Clip|LeadClip)[]` y devient `as never[]` si nécessaire ; préférer typer les params de `writeClips` en `{startBar;lengthBars}[]` comme ci-dessus pour éviter les casts).

- [ ] **Step 4: `addDefaultClip` + mute/level/solo aux**

Ajouter à l'interface `SongState` : `addDefaultClip: (lane: LaneRef, atBar: number) => void;` et au store :
```ts
  addDefaultClip: (lane, atBar) =>
    set((s) => {
      if (!isAux(lane)) return {}; // SP2 : seules les lanes aux se créent au double-clic
      const auxLane = s.song.aux[lane.aux];
      if (!auxLane) return {};
      const len = auxLane.kind === 'fx' ? 2 : 1;
      const bar = clamp(Math.round(atBar), 0, s.song.lengthBars - len);
      if (overlaps(auxLane.clips, bar, len, -1)) return {};
      const clip = makeDefaultAuxClip(auxLane.kind, bar, s.song);
      return {
        song: { ...s.song, aux: s.song.aux.map((l, i) => (i === lane.aux ? { ...l, clips: [...l.clips, clip] as typeof l.clips } : l)) },
      };
    }),
```
Mettre à jour `toggleMute` et `setLevel` pour gérer `isAux(lane)` (mapper sur `song.aux[lane.aux]`). Exemple `toggleMute` :
```ts
  toggleMute: (lane) =>
    set((s) => {
      if (isAux(lane)) return { song: { ...s.song, aux: s.song.aux.map((l, i) => (i === lane.aux ? { ...l, muted: !l.muted } : l)) } };
      if (lane === 'lead') return s.song.lead ? { song: { ...s.song, lead: { ...s.song.lead, muted: !s.song.lead.muted } } } : {};
      return { song: { ...s.song, lanes: s.song.lanes.map((l, i) => (i === lane ? { ...l, muted: !l.muted } : l)) as Song['lanes'] } };
    }),
```
(Idem `setLevel`.) Étendre `soloed` à 8 entrées et mapper aux → `5 + lane.aux` :
```ts
  // initial / reset / loadSong : soloed = Array(8).fill(false)
  toggleSolo: (lane) =>
    set((s) => {
      const idx = isAux(lane) ? 5 + lane.aux : lane === 'lead' ? 4 : (lane as number);
      return { soloed: s.soloed.map((v, i) => (i === idx ? !v : v)) };
    }),
```
Remplacer les `soloed: [false,false,false,false,false]` par `soloed: Array(8).fill(false)` (initial, `reset`, `loadSong`).

- [ ] **Step 5: Lancer store test + typecheck → vert**

Run: `wsl -e bash -lic 'cd ~/dev/sideseek && npx vitest run src/renderer/arrangement/song-store.test.ts && npm run typecheck'`

- [ ] **Step 6: Commit**

```bash
git add src/renderer/arrangement/song-store.ts src/renderer/arrangement/song-store.test.ts
git commit -m ":sparkles: song-store — LaneRef aux + addDefaultClip + mute/level/solo aux (#14)"
```

---

## Task 7: UI — 8 lanes + rendu aux + double-clic

**Files:**
- Modify: `src/renderer/arrangement/lanes.ts`
- Modify: `src/renderer/arrangement/Lane.tsx`
- Modify: `src/renderer/arrangement/TrackHeader.tsx`
- Test: `src/renderer/arrangement/lanes.test.ts` (créer)

- [ ] **Step 1: Test descripteur 8 lanes**

Créer `src/renderer/arrangement/lanes.test.ts` :
```ts
import { describe, it, expect } from 'vitest';
import { LANES } from './lanes';

describe('LANES (8 pistes, ordre maquette)', () => {
  it('compte 8 lanes', () => {
    expect(LANES).toHaveLength(8);
  });
  it('ordre et noms conformes à la maquette', () => {
    expect(LANES.map((l) => l.name)).toEqual([
      'KICK', 'SUB BASS', 'RUMBLE', 'CLAP', 'HATS', 'ACID LEAD', 'ATMOS PAD', 'FX / RISER',
    ]);
  });
  it('les lanes aux référencent song.aux par index', () => {
    expect(LANES.find((l) => l.name === 'RUMBLE')!.ref).toEqual({ aux: 0 });
    expect(LANES.find((l) => l.name === 'ATMOS PAD')!.ref).toEqual({ aux: 1 });
    expect(LANES.find((l) => l.name === 'FX / RISER')!.ref).toEqual({ aux: 2 });
  });
});
```

- [ ] **Step 2: Lancer → échec**

- [ ] **Step 3: Réécrire `lanes.ts`**

```ts
import { ACID, MAGENTA, AMBER } from '../theme';
import type { LaneRef } from './song-store';

export interface LaneMeta { ref: LaneRef; name: string; inst: string; color: string; }

// 8 lanes dans l'ordre de la maquette (Écran 7 - Timeline). Les drums/lead pointent le
// tuple/lead du Song ; rumble/pad/fx pointent song.aux par index.
export const LANES: LaneMeta[] = [
  { ref: 0, name: 'KICK', inst: '909 distordu', color: MAGENTA },
  { ref: 3, name: 'SUB BASS', inst: 'sub 150', color: ACID },
  { ref: { aux: 0 }, name: 'RUMBLE', inst: 'kick tail', color: ACID },
  { ref: 1, name: 'CLAP', inst: 'analog', color: ACID },
  { ref: 2, name: 'HATS', inst: 'closed 16e', color: ACID },
  { ref: 'lead', name: 'ACID LEAD', inst: 'TB-303', color: MAGENTA },
  { ref: { aux: 1 }, name: 'ATMOS PAD', inst: 'reverb pad', color: AMBER },
  { ref: { aux: 2 }, name: 'FX / RISER', inst: 'uplifters', color: AMBER },
];
```

- [ ] **Step 4: `TrackHeader.tsx` — sélecteurs level/muted/solo pour aux**

Remplacer les 3 sélecteurs par des versions qui gèrent `{ aux }` :
```ts
  const isAux = typeof ref === 'object';
  const level = useSongStore((s) =>
    isAux ? s.song.aux[ref.aux].level : ref === 'lead' ? (s.song.lead?.level ?? 0) : s.song.lanes[ref].level);
  const muted = useSongStore((s) =>
    isAux ? s.song.aux[ref.aux].muted : ref === 'lead' ? (s.song.lead?.muted ?? false) : s.song.lanes[ref].muted);
  const soloed = useSongStore((s) => s.soloed[isAux ? 5 + ref.aux : ref === 'lead' ? 4 : ref]);
```

- [ ] **Step 5: `Lane.tsx` — rendu des clips aux + double-clic**

Étendre `Lane` pour gérer les 3 kinds aux. Récupérer `aux` du store, ajouter `addDefaultClip`, et un handler double-clic qui mappe la position X → mesure :
```ts
  const aux = useSongStore((s) => s.song.aux);
  const addDefaultClip = useSongStore((s) => s.addDefaultClip);
  const isAux = typeof ref === 'object';

  // Double-clic sur zone vide d'une lane aux → clip par défaut à la mesure cliquée.
  const onDoubleClick = (e: React.MouseEvent) => {
    if (!isAux) return; // drums/lead via « Envoyer la boucle »
    const rect = e.currentTarget.getBoundingClientRect();
    const bar = Math.floor((e.clientX - rect.left) / BAR_W);
    addDefaultClip(ref, bar);
  };
```
Ajouter `onDoubleClick={onDoubleClick}` sur le `div` racine de la lane. Pour le rendu des clips aux, ajouter une branche (les clips aux n'ont pas tous `steps` ; afficher une figure d'onde simple) :
```ts
  if (isAux) {
    const lane = aux[ref.aux];
    return (
      <div className="relative border-b border-edge" style={{ height: ROW_H }} onDoubleClick={onDoubleClick}>
        {/* lignes de mesure + loop : identiques au bloc drums (réutiliser le même JSX) */}
        {lane.clips.map((c, i) => (
          <Clip
            key={i}
            clip={c}
            color={color}
            center={lane.kind !== 'rumble'}
            label={`${c.lengthBars}m`}
            heights={auxClipHeights(lane.kind, c)}
            selected={selected?.lane && typeof selected.lane === 'object' && selected.lane.aux === ref.aux && selected.index === i}
            onMouseDown={(e) => { selectClip(ref, i); startClipDrag(ref, i, c.startBar, e); }}
          />
        ))}
      </div>
    );
  }
```
> Factoriser le JSX « lignes de mesure + surbrillance loop » (lignes 39-51 actuelles) dans un petit sous-composant `LaneGrid` réutilisé par les deux branches, pour éviter la duplication.

Ajouter à `clip-wave.ts` un helper de hauteurs pour clips aux :
```ts
import type { AuxKind } from '../../shared/song-schema';
// Figure d'onde des clips aux : rumble = ses steps ; pad/fx = enveloppe lissée déterministe.
export function auxClipHeights(kind: AuxKind, clip: { lengthBars: number; steps?: boolean[]; velocities?: number[] }): number[] {
  if (kind === 'rumble' && clip.steps) return clipHeights(clip.steps, clip.velocities ?? []);
  const n = clip.lengthBars * 8;
  if (kind === 'pad') return Array.from({ length: n }, () => 0.5);              // nappe plate
  return Array.from({ length: n }, (_, i) => 0.1 + (i / n) * 0.8);              // fx : rampe (riser)
}
```

- [ ] **Step 6: Lancer tests UI ciblés + typecheck**

Run: `wsl -e bash -lic 'cd ~/dev/sideseek && npx vitest run src/renderer/arrangement/ && npm run typecheck'`
Expected: PASS (lanes.test + tests arrangement existants inchangés).

- [ ] **Step 7: Commit**

```bash
git add src/renderer/arrangement/lanes.ts src/renderer/arrangement/lanes.test.ts src/renderer/arrangement/Lane.tsx src/renderer/arrangement/TrackHeader.tsx src/renderer/arrangement/clip-wave.ts
git commit -m ":sparkles: arrangement — 8 lanes (rumble/pad/fx), double-clic = clip, AMBER (#14)"
```

---

## Task 8: Validation navigateur + suite complète + audio manuel

**Files:** aucun (vérification).

- [ ] **Step 1: Suite complète Vitest**

Run: `wsl -e bash -lic 'cd ~/dev/sideseek && npx vitest run'`
Expected: tous verts (367 SP1 + nouveaux).

- [ ] **Step 2: Typecheck**

Run: `wsl -e bash -lic 'cd ~/dev/sideseek && npm run typecheck'`
Expected: clean.

- [ ] **Step 3: Dev server + chrome-devtools**

Lancer `npm run dev` (arrière-plan). Naviguer `http://localhost:5173`, onglet **Arrangement**. Vérifier via `evaluate_script` que 8 en-têtes de lane s'affichent dans l'ordre attendu, double-cliquer une lane aux (rumble/pad/fx) → un clip apparaît. `list_console_messages` : pas d'erreur hors bridges attendus.

- [ ] **Step 4: Audio manuel (Electron Windows, à l'oreille)**

Construire/lancer l'app Electron, poser des clips sur les 8 lanes, Play : rumble roule et pompe sous le kick ; pad tient une nappe avec reverb ; riser monte puis impact ; acid303 « miaule » façon 303. Noter tout réglage de gain/param à ajuster.

- [ ] **Step 5: Commit éventuel d'ajustements + clôture**

Si des réglages audio sont nécessaires, les committer (`:art: arrangement — réglages sound-design aux (#14)`). Puis proposer le merge/PR (skill finishing-a-development-branch).

---

## Notes d'exécution

- **TDD strict** sur le déterministe (schéma, scheduling, store) ; les voix audio sont validées par « accepte ses params + dispose sans throw » côté unit, et **à l'oreille** côté manuel.
- **Solo audible** non câblé en SP2 (le bouton S bascule l'état transient, l'audio l'ignore) → SP4.
- **Tuteur / Mixage / BPM unifié / sauvegarde projet nommé** : hors scope SP2 (SP4).
- Travailler de préférence sur une branche dédiée `feat/arrangement-timeline-sp2`.
