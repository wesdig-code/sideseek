# Piste lead polyphonique + éditeur Mélodie — Plan d'implémentation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ajouter une 5ᵉ piste « lead » polyphonique (PolySynth) éditée dans une vue « Mélodie » (piano-roll), avec surlignage de gamme, intégration mixer/FX/sidechain, tuteur et 2 presets lead.

**Architecture:** Approche 1 de la spec — `Pattern.lead: LeadTrack | null` en champ séparé ; le tuple des 4 pistes drum reste intact (rétro-compat totale via `lead` défaut `null`). Le moteur ajoute une voix PolySynth routée dans le sidechain comme les autres pistes non-kick. L'UI bascule entre vue « Beat » (grille actuelle) et vue « Mélodie » (piano-roll).

**Tech Stack:** TypeScript, Zod (schéma partagé), Zustand (store), Tone.js (audio), React + Vite + Tailwind (UI), Vitest + @testing-library/react (tests).

> Spec : `docs/superpowers/specs/2026-06-07-piste-lead-melodie-design.md`.
> ⚠️ Toolchain WSL : lancer les commandes npm via `wsl -e bash -lic 'cd ~/dev/sideseek && npm <cmd>'` (cf. CLAUDE.md). `npm test -- <fichier>` cible un fichier ; `npm run typecheck` ; `npm run build`.

---

## Structure des fichiers

**Créés :**
- `src/shared/scales.ts` — gammes (`SCALES`), parsing de hauteur, `isInScale`, `pitchRange`. Pur, partagé renderer + main.
- `src/renderer/components/PianoRoll.tsx` — composant piano-roll réutilisable (rangées hauteurs × colonnes pas).
- `src/renderer/components/MelodyEditor.tsx` — vue « Mélodie » : sélecteurs tonalité/gamme + PianoRoll + panneau synthé lead (4 knobs, level/mute/solo, dropdown preset lead).
- Tests associés : `*.test.ts(x)` à côté de chaque fichier.
- `resources/presets/trance/lead.json`, `resources/presets/forest/lead.json` — 2 presets lead Tier-1.

**Modifiés :**
- `src/shared/schema.ts` — `LEAD_PARAM_KEYS`, `LeadTrackSchema`, `Pattern.lead`, `makeEmptyLead`, refine longueur notes.
- `src/shared/preset-schema.ts` — `LeadVoiceSoundSchema` + variante `category: 'lead'`.
- `src/shared/chat-schema.ts` — `ListPresetsInput.category` accepte `'lead'`.
- `src/renderer/store/initial-pattern.ts` — `lead: null`.
- `src/renderer/store/pattern-store.ts` — actions lead, `soloed` à 5 entrées, resize lead, `applyLeadSound`, `selectedLeadPreset`, `ensureLead`.
- `src/renderer/audio/voices.ts` — `createLeadVoice()` (PolySynth fatsawtooth + filtre).
- `src/renderer/audio/scheduling.ts` — `leadEventsAt()`.
- `src/renderer/audio/engine.ts` — nœud lead, routing duck, gains mute/solo sur 5, trigger d'accord, `auditionLead`.
- `src/renderer/audio/useAudioEngine.ts` — expose `auditionLead`.
- `src/renderer/presets/apply.ts` — cas `lead`.
- `src/renderer/presets/voiceOptions.ts` — `leadVoiceOptions()`.
- `src/renderer/screens/Screen2Sandbox.tsx` — bascule Beat/Mélodie dans `SandboxBar`, rendu conditionnel.
- `src/renderer/screens/Screen4PresetBrowser.tsx` — catégorie « Lead ».
- `src/renderer/tutor/snapshot.ts` — résumé du lead.
- `src/main/llm/tools.ts` — `list_presets` enum + doc `load_pattern` (mention lead).
- `src/main/llm/system-prompt.ts` — décrit la piste lead + gammes.

---

## Task 1 : Module gammes (`src/shared/scales.ts`)

**Files:**
- Create: `src/shared/scales.ts`
- Test: `src/shared/scales.test.ts`

- [ ] **Step 1 : Écrire le test qui échoue**

```ts
// src/shared/scales.test.ts
import { describe, it, expect } from 'vitest';
import { isInScale, parsePitch, pitchRange, SCALES, ROOT_NAMES } from './scales';

describe('parsePitch', () => {
  it('parse une hauteur valide', () => {
    expect(parsePitch('C4')).toEqual({ pc: 0, octave: 4 });
    expect(parsePitch('D#3')).toEqual({ pc: 3, octave: 3 });
  });
  it('rejette une hauteur invalide', () => {
    expect(parsePitch('H4')).toBeNull();
    expect(parsePitch('C')).toBeNull();
    expect(parsePitch('Db4')).toBeNull(); // on n'utilise que les dièses
  });
});

describe('isInScale', () => {
  it('Do mineur : C, D, D#, F, G, G# in ; C# out', () => {
    const key = { root: 'C', scale: 'minor' } as const;
    expect(isInScale('C4', key)).toBe(true);
    expect(isInScale('D#5', key)).toBe(true);
    expect(isInScale('C#4', key)).toBe(false);
  });
  it('tient compte de la tonique', () => {
    expect(isInScale('A4', { root: 'A', scale: 'minor' })).toBe(true);
    expect(isInScale('A#4', { root: 'A', scale: 'minor' })).toBe(false);
  });
});

describe('SCALES + pitchRange', () => {
  it('a 7 degrés par gamme', () => {
    expect(SCALES.minor).toHaveLength(7);
    expect(SCALES.major).toHaveLength(7);
  });
  it('pitchRange liste 12 notes par octave, graves→aigus', () => {
    const r = pitchRange(3, 4);
    expect(r).toHaveLength(24);
    expect(r[0]).toBe('C3');
    expect(r.at(-1)).toBe('B4');
  });
  it('ROOT_NAMES compte 12 entrées', () => {
    expect(ROOT_NAMES).toHaveLength(12);
  });
});
```

- [ ] **Step 2 : Lancer le test pour vérifier l'échec**

Run : `wsl -e bash -lic 'cd ~/dev/sideseek && npm test -- src/shared/scales.test.ts'`
Expected : FAIL (`Cannot find module './scales'`).

- [ ] **Step 3 : Implémenter le module**

```ts
// src/shared/scales.ts
export const ROOT_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'] as const;
export type RootName = (typeof ROOT_NAMES)[number];

export const SCALE_NAMES = ['minor', 'major', 'dorian', 'phrygian', 'harmonicMinor'] as const;
export type ScaleName = (typeof SCALE_NAMES)[number];

// Intervalles (classes de hauteur, 0 = tonique) de chaque gamme.
export const SCALES: Record<ScaleName, number[]> = {
  major: [0, 2, 4, 5, 7, 9, 11],
  minor: [0, 2, 3, 5, 7, 8, 10],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  phrygian: [0, 1, 3, 5, 7, 8, 10],
  harmonicMinor: [0, 2, 3, 5, 7, 8, 11],
};

const PITCH_CLASS: Record<string, number> = {
  C: 0, 'C#': 1, D: 2, 'D#': 3, E: 4, F: 5, 'F#': 6, G: 7, 'G#': 8, A: 9, 'A#': 10, B: 11,
};

/** Parse une hauteur type 'C#4' → { pc, octave } ; null si invalide (dièses seulement). */
export function parsePitch(pitch: string): { pc: number; octave: number } | null {
  const m = /^([A-G]#?)(-?\d)$/.exec(pitch);
  if (!m) return null;
  const pc = PITCH_CLASS[m[1]];
  if (pc === undefined) return null;
  return { pc, octave: Number(m[2]) };
}

export function isInScale(pitch: string, key: { root: RootName; scale: ScaleName }): boolean {
  const p = parsePitch(pitch);
  if (!p) return false;
  const rootPc = PITCH_CLASS[key.root];
  const interval = (((p.pc - rootPc) % 12) + 12) % 12;
  return SCALES[key.scale].includes(interval);
}

/** Hauteurs (graves → aigus) de C{low} à B{high} inclus. */
export function pitchRange(lowOctave: number, highOctave: number): string[] {
  const out: string[] = [];
  for (let o = lowOctave; o <= highOctave; o++) {
    for (const n of ROOT_NAMES) out.push(`${n}${o}`);
  }
  return out;
}
```

- [ ] **Step 4 : Lancer le test pour vérifier le succès**

Run : `wsl -e bash -lic 'cd ~/dev/sideseek && npm test -- src/shared/scales.test.ts'`
Expected : PASS.

- [ ] **Step 5 : Commit**

```bash
git add src/shared/scales.ts src/shared/scales.test.ts
git commit -m ":sparkles: module gammes (SCALES, isInScale, pitchRange)"
```

---

## Task 2 : Schéma LeadTrack + Pattern.lead (`src/shared/schema.ts`)

**Files:**
- Modify: `src/shared/schema.ts`
- Modify: `src/renderer/store/initial-pattern.ts`
- Test: `src/shared/schema.test.ts` (créer si absent ; sinon ajouter au fichier existant)

- [ ] **Step 1 : Écrire le test qui échoue**

```ts
// src/shared/schema.test.ts  (ajouter ce describe ; créer le fichier avec l'import si besoin)
import { describe, it, expect } from 'vitest';
import { LeadTrackSchema, PatternSchema, makeEmptyLead, LEAD_PARAM_KEYS } from './schema';
import { INITIAL_PATTERN } from '../renderer/store/initial-pattern';

describe('LeadTrackSchema', () => {
  const base = makeEmptyLead(16);

  it('makeEmptyLead produit un lead valide de longueur numSteps', () => {
    expect(LeadTrackSchema.safeParse(base).success).toBe(true);
    expect(base.notes).toHaveLength(16);
    expect(base.velocities).toHaveLength(16);
    expect(Object.keys(base.synthParams).sort()).toEqual([...LEAD_PARAM_KEYS].sort());
  });

  it('rejette notes/velocities de longueurs différentes', () => {
    const bad = { ...base, velocities: base.velocities.slice(0, 8) };
    expect(LeadTrackSchema.safeParse(bad).success).toBe(false);
  });

  it('rejette une hauteur invalide', () => {
    const bad = { ...base, notes: base.notes.map((c, i) => (i === 0 ? ['H9'] : c)) };
    expect(LeadTrackSchema.safeParse(bad).success).toBe(false);
  });

  it('accepte un accord (plusieurs notes sur un pas)', () => {
    const ok = { ...base, notes: base.notes.map((c, i) => (i === 0 ? ['C4', 'D#4', 'G4'] : c)) };
    expect(LeadTrackSchema.safeParse(ok).success).toBe(true);
  });

  it('rejette une clé synthParams inconnue', () => {
    const bad = { ...base, synthParams: { ...base.synthParams, wobble: 0.5 } };
    expect(LeadTrackSchema.safeParse(bad).success).toBe(false);
  });
});

describe('Pattern.lead', () => {
  it('un pattern sans clé lead reste valide (rétro-compat) et lead vaut null', () => {
    const { lead, ...rest } = INITIAL_PATTERN as typeof INITIAL_PATTERN & { lead: unknown };
    const parsed = PatternSchema.parse(rest);
    expect(parsed.lead).toBeNull();
  });

  it('accepte un pattern avec lead complet', () => {
    const p = { ...INITIAL_PATTERN, lead: makeEmptyLead(16) };
    expect(PatternSchema.safeParse(p).success).toBe(true);
  });

  it('rejette un lead dont notes.length ≠ numSteps', () => {
    const p = { ...INITIAL_PATTERN, lead: makeEmptyLead(32) }; // pattern 16 pas
    expect(PatternSchema.safeParse(p).success).toBe(false);
  });
});
```

- [ ] **Step 2 : Vérifier l'échec**

Run : `wsl -e bash -lic 'cd ~/dev/sideseek && npm test -- src/shared/schema.test.ts'`
Expected : FAIL (`LeadTrackSchema` / `makeEmptyLead` non exportés).

- [ ] **Step 3 : Étendre le schéma**

Dans `src/shared/schema.ts`, ajouter en tête l'import des gammes :

```ts
import { ROOT_NAMES, SCALE_NAMES, parsePitch } from './scales';
```

Après `SYNTH_PARAM_KEYS`, ajouter :

```ts
export const LEAD_PARAM_KEYS = ['cutoff', 'reso', 'detune', 'release'] as const;
```

Après `TrackSchema`, ajouter le schéma lead :

```ts
export const LeadTrackSchema = z
  .object({
    // notes[i] = hauteurs actives au pas i (accord possible) ; [] = pas silencieux.
    notes: z.array(z.array(z.string())),
    velocities: z.array(z.number().min(0).max(1)),
    key: z.object({ root: z.enum(ROOT_NAMES), scale: z.enum(SCALE_NAMES) }),
    synthParams: z.record(z.string(), z.number().min(0).max(1)),
    level: z.number().min(0).max(1),
    muted: z.boolean().default(false),
    filter: z.object({
      type: z.enum(['lp', 'hp', 'off']),
      cutoff: z.number().min(20).max(20000),
      resonance: z.number().min(0).max(1),
    }),
    sends: z.object({ reverb: z.number().min(0).max(1), delay: z.number().min(0).max(1) }),
  })
  .superRefine((l, ctx) => {
    if (l.notes.length !== l.velocities.length) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'lead.notes et lead.velocities doivent avoir la même longueur' });
    }
    for (const cell of l.notes) {
      for (const pitch of cell) {
        if (!parsePitch(pitch)) {
          ctx.addIssue({ code: z.ZodIssueCode.custom, message: `hauteur lead invalide : "${pitch}"` });
        }
      }
    }
    const allowed = new Set<string>(LEAD_PARAM_KEYS);
    for (const k of Object.keys(l.synthParams)) {
      if (!allowed.has(k)) ctx.addIssue({ code: z.ZodIssueCode.custom, message: `clé synthParams lead "${k}" invalide` });
    }
    for (const k of LEAD_PARAM_KEYS) {
      if (!(k in l.synthParams)) ctx.addIssue({ code: z.ZodIssueCode.custom, message: `clé synthParams lead requise "${k}" manquante` });
    }
  });
```

Dans `PatternSchema`, ajouter le champ `lead` à l'objet (après `master`) :

```ts
    lead: LeadTrackSchema.nullable().default(null),
```

Et ajouter un `.refine` (à la suite des deux existants) :

```ts
  .refine((p) => p.lead === null || p.lead.notes.length === p.numSteps, {
    message: 'lead.notes length must match numSteps',
  })
```

Ajouter les exports de types + `makeEmptyLead` (après `makeEmptyTrack`) :

```ts
export type LeadTrack = z.infer<typeof LeadTrackSchema>;

export function makeEmptyLead(numSteps: 16 | 32): LeadTrack {
  return {
    notes: Array.from({ length: numSteps }, () => [] as string[]),
    velocities: Array(numSteps).fill(0.8) as number[],
    key: { root: 'C', scale: 'minor' },
    synthParams: Object.fromEntries(LEAD_PARAM_KEYS.map((k) => [k, 0.5])),
    level: 0.8,
    muted: false,
    filter: { type: 'lp', cutoff: 4000, resonance: 0.2 },
    sends: { reverb: 0.2, delay: 0.15 },
  };
}
```

Et mettre à jour `Pattern` (le type est déjà `z.infer<typeof PatternSchema>` → rien à changer).

- [ ] **Step 4 : Ajouter `lead: null` au pattern initial**

Dans `src/renderer/store/initial-pattern.ts`, ajouter dans l'objet `INITIAL_PATTERN` (après `master: {...}`) :

```ts
  lead: null,
```

- [ ] **Step 5 : Vérifier le succès + typecheck**

Run : `wsl -e bash -lic 'cd ~/dev/sideseek && npm test -- src/shared/schema.test.ts && npm run typecheck'`
Expected : PASS + typecheck OK.

- [ ] **Step 6 : Commit**

```bash
git add src/shared/schema.ts src/shared/schema.test.ts src/renderer/store/initial-pattern.ts
git commit -m ":sparkles: schéma LeadTrack + Pattern.lead (nullable, rétro-compat)"
```

---

## Task 3 : Scheduling des notes lead (`src/renderer/audio/scheduling.ts`)

**Files:**
- Modify: `src/renderer/audio/scheduling.ts`
- Test: `src/renderer/audio/scheduling.test.ts`

- [ ] **Step 1 : Écrire le test qui échoue**

```ts
// Ajouter à src/renderer/audio/scheduling.test.ts
import { leadEventsAt } from './scheduling';
import { makeEmptyLead } from '../../shared/schema';

describe('leadEventsAt', () => {
  it('retourne null si pas de lead', () => {
    expect(leadEventsAt(INITIAL_PATTERN, 0)).toBeNull();
  });
  it('retourne null sur un pas vide', () => {
    const lead = makeEmptyLead(16);
    expect(leadEventsAt({ ...INITIAL_PATTERN, lead }, 0)).toBeNull();
  });
  it('retourne les notes de l’accord + la vélocité', () => {
    const lead = makeEmptyLead(16);
    lead.notes[2] = ['C4', 'G4'];
    lead.velocities[2] = 0.6;
    const ev = leadEventsAt({ ...INITIAL_PATTERN, lead }, 2);
    expect(ev).toEqual({ notes: ['C4', 'G4'], velocity: 0.6 });
  });
});
```

- [ ] **Step 2 : Vérifier l'échec**

Run : `wsl -e bash -lic 'cd ~/dev/sideseek && npm test -- src/renderer/audio/scheduling.test.ts'`
Expected : FAIL (`leadEventsAt` non exporté).

- [ ] **Step 3 : Implémenter**

Ajouter à `src/renderer/audio/scheduling.ts` :

```ts
export interface LeadEvent {
  notes: string[];
  velocity: number;
}

/** Notes du lead au pas donné (null si pas de lead ou pas vide). */
export function leadEventsAt(pattern: Pattern, step: number): LeadEvent | null {
  const lead = pattern.lead;
  if (!lead) return null;
  const notes = lead.notes[step];
  if (!notes || notes.length === 0) return null;
  return { notes, velocity: lead.velocities[step] ?? 0.8 };
}
```

- [ ] **Step 4 : Vérifier le succès**

Run : `wsl -e bash -lic 'cd ~/dev/sideseek && npm test -- src/renderer/audio/scheduling.test.ts'`
Expected : PASS.

- [ ] **Step 5 : Commit**

```bash
git add src/renderer/audio/scheduling.ts src/renderer/audio/scheduling.test.ts
git commit -m ":sparkles: leadEventsAt — notes du lead par pas"
```

---

## Task 4 : Voix lead PolySynth (`src/renderer/audio/voices.ts`)

**Files:**
- Modify: `src/renderer/audio/voices.ts`

(Pas de test unitaire dédié — la voix est couverte par les tests du moteur, comme `createVoice`.)

- [ ] **Step 1 : Ajouter l'interface + la factory lead**

En haut de `src/renderer/audio/voices.ts`, après l'interface `Voice`, ajouter :

```ts
export interface LeadVoice {
  out: Tone.ToneAudioNode;
  triggerChord: (notes: string[], time: number, velocity: number) => void;
  setParam: (key: string, value: number) => void;
  dispose: () => void;
}
```

À la fin du fichier (après `createVoice`), ajouter :

```ts
export function createLeadVoice(): LeadVoice {
  // PolySynth de Synth fatsawtooth → accords ; filtre LP en aval pour cutoff/reso.
  const synth = new Tone.PolySynth(Tone.Synth, {
    oscillator: { type: 'fatsawtooth', spread: 20, count: 3 },
    envelope: { attack: 0.02, decay: 0.2, sustain: 0.6, release: 0.4 },
  } as ConstructorParameters<typeof Tone.PolySynth>[1]);
  const filter = new Tone.Filter(4000, 'lowpass');
  synth.connect(filter);
  return {
    out: filter,
    triggerChord: (notes, time, vel) => synth.triggerAttackRelease(notes, '16n', time, vel),
    setParam: (key, v) => {
      if (key === 'cutoff') filter.frequency.value = lerp(200, 12000, v);
      if (key === 'reso') filter.Q.value = lerp(0.5, 8, v);
      // detune → largeur supersaw (spread des oscillateurs, en cents)
      if (key === 'detune') synth.set({ oscillator: { spread: lerp(0, 60, v) } } as Partial<Tone.SynthOptions>);
      if (key === 'release') synth.set({ envelope: { release: lerp(0.05, 1.5, v) } } as Partial<Tone.SynthOptions>);
    },
    dispose: () => {
      synth.dispose();
      filter.dispose();
    },
  };
}
```

> Note implémenteur : les mappings (plages `lerp`) sont des points de départ, à caler à l'oreille en test manuel. Si l'API Tone diffère selon la version résolue, suivre l'autocomplétion TS.

- [ ] **Step 2 : Typecheck**

Run : `wsl -e bash -lic 'cd ~/dev/sideseek && npm run typecheck'`
Expected : OK (les `as` couvrent les types d'options Tone).

- [ ] **Step 3 : Commit**

```bash
git add src/renderer/audio/voices.ts
git commit -m ":sparkles: createLeadVoice — PolySynth fatsawtooth + filtre"
```

---

## Task 5 : Câblage moteur du lead (`src/renderer/audio/engine.ts`)

**Files:**
- Modify: `src/renderer/audio/engine.ts`
- Test: `src/renderer/audio/engine.test.ts`

- [ ] **Step 1 : Étendre le mock Tone + écrire les tests qui échouent**

Dans `src/renderer/audio/engine.test.ts`, ajouter un tableau de capture en haut (près des autres) :

```ts
const polyTriggers: any[] = [];
```

Dans `vi.mock('tone', ...)`, ajouter les classes `Synth` et `PolySynth` et les exporter :

```ts
  class Synth {
    connect = vi.fn().mockReturnThis(); dispose = vi.fn(); chain = vi.fn();
  }
  class PolySynth {
    connect = vi.fn().mockReturnThis(); dispose = vi.fn(); chain = vi.fn();
    set = vi.fn();
    triggerAttackRelease = vi.fn((...a: any[]) => polyTriggers.push(a));
    constructor(..._args: any[]) {}
  }
```

Ajouter `Synth` et `PolySynth` à l'objet retourné par le mock (à côté de `MonoSynth`).

Dans `beforeEach`, ajouter `polyTriggers.length = 0;`.

Ajouter ce describe :

```ts
describe('AudioEngine — lead', () => {
  const withLead = (notes: string[], step = 0) => {
    const lead = {
      notes: Array.from({ length: 16 }, (_, i) => (i === step ? notes : [])),
      velocities: Array(16).fill(0.8),
      key: { root: 'C', scale: 'minor' },
      synthParams: { cutoff: 0.5, reso: 0.5, detune: 0.5, release: 0.5 },
      level: 0.7, muted: false,
      filter: { type: 'lp', cutoff: 4000, resonance: 0.2 },
      sends: { reverb: 0.2, delay: 0.1 },
    };
    return { ...INITIAL_PATTERN, lead } as typeof INITIAL_PATTERN;
  };

  it('déclenche un accord lead au pas concerné', async () => {
    const engine = new AudioEngine();
    await engine.start();
    engine.applyPattern(withLead(['C4', 'G4'], 0));
    seqInstances.at(-1).callback(0, 0); // simule le pas 0
    expect(polyTriggers.some((a) => Array.isArray(a[0]) && a[0].join() === 'C4,G4')).toBe(true);
  });

  it('lead nul → gain du lead à 0', async () => {
    const engine = new AudioEngine();
    await engine.start();
    engine.applyPattern(INITIAL_PATTERN); // lead: null
    // Gains : master[0], duck[1], 4 pistes × 3 = [2..13], puis lead leadGain[14].
    expect(gainInstances[14].gain.value).toBe(0);
  });

  it('lead audible → gain = son level', async () => {
    const engine = new AudioEngine();
    await engine.start();
    engine.applyPattern(withLead([], 0));
    expect(gainInstances[14].gain.value).toBe(0.7);
  });

  it('lead muté → gain à 0', async () => {
    const engine = new AudioEngine();
    await engine.start();
    const p = withLead([], 0);
    engine.applyPattern({ ...p, lead: { ...p.lead!, muted: true } });
    expect(gainInstances[14].gain.value).toBe(0);
  });

  it('solo sur le lead (index 4) coupe les pistes drum', async () => {
    const engine = new AudioEngine();
    await engine.start();
    engine.setSolo([false, false, false, false, true]);
    engine.applyPattern(withLead([], 0));
    expect(gainInstances[14].gain.value).toBe(0.7); // lead audible
    expect(gainInstances[2].gain.value).toBe(0); // kick coupé
  });
});
```

- [ ] **Step 2 : Vérifier l'échec**

Run : `wsl -e bash -lic 'cd ~/dev/sideseek && npm test -- src/renderer/audio/engine.test.ts'`
Expected : FAIL (lead non câblé ; `gainInstances[14]` undefined).

- [ ] **Step 3 : Câbler le lead dans le moteur**

Dans `src/renderer/audio/engine.ts` :

Import :

```ts
import { createVoice, createLeadVoice, type Voice, type LeadVoice } from './voices';
import { stepEvents, leadEventsAt } from './scheduling';
```

Champs de classe (après `private sendDelay: Tone.Gain[] = [];`) :

```ts
  private leadVoice!: LeadVoice;
  private leadFilter!: Tone.Filter;
  private leadGain!: Tone.Gain;
  private leadSendReverb!: Tone.Gain;
  private leadSendDelay!: Tone.Gain;
```

Passer `soloed` à 5 entrées :

```ts
  private soloed: boolean[] = [false, false, false, false, false];
```

Dans `build()`, après la boucle `ROLES.forEach(...)`, ajouter le nœud lead :

```ts
    // Voix lead polyphonique : voice → filtre → gain → duck (sidechainée comme les non-kick).
    this.leadVoice = createLeadVoice();
    this.leadFilter = new Tone.Filter(20000, 'lowpass');
    this.leadGain = new Tone.Gain(0.8);
    this.leadVoice.out.connect(this.leadFilter);
    this.leadFilter.connect(this.leadGain);
    this.leadGain.connect(this.duck);
    this.leadSendReverb = new Tone.Gain(0).connect(this.reverb);
    this.leadSendDelay = new Tone.Gain(0).connect(this.delay);
    this.leadGain.connect(this.leadSendReverb);
    this.leadGain.connect(this.leadSendDelay);
```

Dans `applyTrackGains(pattern)`, après la boucle des pistes drum, ajouter le gain lead :

```ts
    const lead = pattern.lead;
    const leadAudible = !!lead && !lead.muted && (!anySolo || this.soloed[4]);
    this.leadGain.gain.value = leadAudible && lead ? lead.level : 0;
```

Dans `applyPattern(pattern)`, après la boucle `pattern.tracks.forEach(...)` (avant `applyTrackGains`), ajouter l'application du son lead :

```ts
    if (pattern.lead) {
      const l = pattern.lead;
      Object.entries(l.synthParams).forEach(([k, v]) => this.leadVoice.setParam(k, v));
      this.leadSendReverb.gain.value = l.sends.reverb;
      this.leadSendDelay.gain.value = l.sends.delay;
      if (l.filter.type === 'off') {
        this.leadFilter.frequency.value = 20000;
      } else {
        this.leadFilter.type = l.filter.type === 'hp' ? 'highpass' : 'lowpass';
        this.leadFilter.frequency.value = l.filter.cutoff;
        this.leadFilter.Q.value = l.filter.resonance * 12;
      }
    }
```

Dans la callback de la `Sequence` (dans `applyPattern`), après la boucle `for (const e of events) {...}`, ajouter le déclenchement du lead :

```ts
          const leadEv = leadEventsAt(p, step);
          if (leadEv) this.leadVoice.triggerChord(leadEv.notes, time, leadEv.velocity);
```

Dans `dispose()`, ajouter :

```ts
    this.leadVoice?.dispose();
    this.leadFilter?.dispose();
    this.leadGain?.dispose();
    this.leadSendReverb?.dispose();
    this.leadSendDelay?.dispose();
```

Ajouter une méthode `auditionLead` (après `audition`) :

```ts
  /** Joue un accord lead une fois (preview au clic dans le piano-roll), hors transport. */
  async auditionLead(notes: string[], velocity = 0.8) {
    await this.ensureGraph();
    this.leadVoice.triggerChord(notes, Tone.now(), velocity);
  }
```

- [ ] **Step 4 : Vérifier le succès**

Run : `wsl -e bash -lic 'cd ~/dev/sideseek && npm test -- src/renderer/audio/engine.test.ts'`
Expected : PASS (anciens + nouveaux tests).

- [ ] **Step 5 : Commit**

```bash
git add src/renderer/audio/engine.ts src/renderer/audio/engine.test.ts
git commit -m ":sparkles: moteur — voix lead routée sidechain + trigger d'accord + mute/solo 5 pistes"
```

---

## Task 6 : Actions store du lead (`src/renderer/store/pattern-store.ts`)

**Files:**
- Modify: `src/renderer/store/pattern-store.ts`
- Test: `src/renderer/store/pattern-store.test.ts`

- [ ] **Step 1 : Écrire les tests qui échouent**

```ts
// Ajouter à src/renderer/store/pattern-store.test.ts
import { usePatternStore } from './pattern-store';

describe('pattern-store — lead', () => {
  beforeEach(() => usePatternStore.getState().reset());

  it('soloed a 5 entrées après reset', () => {
    expect(usePatternStore.getState().soloed).toHaveLength(5);
  });

  it('setLeadNote initialise le lead et pose une note', () => {
    usePatternStore.getState().setLeadNote(0, 'C4', true);
    const lead = usePatternStore.getState().pattern.lead!;
    expect(lead).not.toBeNull();
    expect(lead.notes[0]).toContain('C4');
  });

  it('setLeadNote ajoute un accord puis retire une note', () => {
    const { setLeadNote } = usePatternStore.getState();
    setLeadNote(0, 'C4', true);
    setLeadNote(0, 'G4', true);
    expect(usePatternStore.getState().pattern.lead!.notes[0].sort()).toEqual(['C4', 'G4']);
    setLeadNote(0, 'C4', false);
    expect(usePatternStore.getState().pattern.lead!.notes[0]).toEqual(['G4']);
  });

  it('setLeadKey change tonalité/gamme', () => {
    usePatternStore.getState().setLeadKey('A', 'phrygian');
    expect(usePatternStore.getState().pattern.lead!.key).toEqual({ root: 'A', scale: 'phrygian' });
  });

  it('setLeadParam clampe 0..1', () => {
    usePatternStore.getState().setLeadParam('cutoff', 2);
    expect(usePatternStore.getState().pattern.lead!.synthParams.cutoff).toBe(1);
  });

  it('setNumSteps redimensionne notes/velocities du lead avec des cases distinctes', () => {
    const { setLeadNote, setNumSteps } = usePatternStore.getState();
    setLeadNote(0, 'C4', true);
    setNumSteps(32);
    const lead = usePatternStore.getState().pattern.lead!;
    expect(lead.notes).toHaveLength(32);
    expect(lead.notes[31]).toEqual([]);
    lead.notes[31].push('X'); // mutation locale du test
    expect(lead.notes[30]).toEqual([]); // les cases ne partagent pas la même référence
  });
});
```

- [ ] **Step 2 : Vérifier l'échec**

Run : `wsl -e bash -lic 'cd ~/dev/sideseek && npm test -- src/renderer/store/pattern-store.test.ts'`
Expected : FAIL (actions lead absentes, soloed à 4).

- [ ] **Step 3 : Implémenter les actions lead**

Dans `src/renderer/store/pattern-store.ts` :

Imports :

```ts
import type { Pattern, Role, Track, LeadTrack } from '../../shared/schema';
import { makeEmptyLead } from '../../shared/schema';
import type { RootName, ScaleName } from '../../shared/scales';
import type { VoiceSound, LeadVoiceSound } from '../../shared/preset-schema';
```

Helpers (après `mutTrack`) :

```ts
// Redimensionne un tableau de cases-notes en créant des cases VIDES DISTINCTES (pas de réf partagée).
const resizeNotes = (arr: string[][], len: number): string[][] => {
  if (arr.length === len) return arr;
  if (arr.length > len) return arr.slice(0, len);
  return [...arr, ...Array.from({ length: len - arr.length }, () => [] as string[])];
};

// Applique fn au lead, en l'initialisant (makeEmptyLead) s'il est absent.
const withLead = (p: Pattern, fn: (l: LeadTrack) => LeadTrack): Pattern => ({
  ...p,
  lead: fn(p.lead ?? makeEmptyLead(p.numSteps)),
});
```

Étendre l'interface `PatternState` (ajouts) :

```ts
  selectedLeadPreset: string | null;
  ensureLead: () => void;
  setLeadNote: (step: number, pitch: string, on: boolean) => void;
  setLeadVelocity: (step: number, v: number) => void;
  setLeadKey: (root: RootName, scale: ScaleName) => void;
  setLeadParam: (key: string, v: number) => void;
  setLeadLevel: (v: number) => void;
  toggleLeadMute: () => void;
  setLeadFilter: (patch: Partial<LeadTrack['filter']>) => void;
  setLeadSend: (kind: 'reverb' | 'delay', v: number) => void;
  applyLeadSound: (sound: LeadVoiceSound, presetId?: string | null) => void;
```

État initial : passer `soloed` à 5 entrées (dans le store ET dans `reset`) et ajouter `selectedLeadPreset: null` :

```ts
  soloed: [false, false, false, false, false],
  selectedPreset: { ...NO_PRESET },
  selectedLeadPreset: null,
```

(idem dans l'objet passé à `reset`, et `selectedLeadPreset: null`, `soloed: [false, false, false, false, false]`.)

Dans `setNumSteps`, ajouter le redimensionnement du lead (dans l'objet `pattern`) :

```ts
        lead: s.pattern.lead
          ? {
              ...s.pattern.lead,
              notes: resizeNotes(s.pattern.lead.notes, n),
              velocities: resize(s.pattern.lead.velocities, n, 0.8),
            }
          : null,
```

Dans `loadPattern`, réinitialiser solo (5) et `selectedLeadPreset` :

```ts
  loadPattern: (p, selection) =>
    set({
      pattern: p,
      currentStep: 0,
      soloed: [false, false, false, false, false],
      selectedPreset: selection ?? { ...NO_PRESET },
      selectedLeadPreset: null,
    }),
```

Ajouter les actions lead (avant la fermeture du store) :

```ts
  ensureLead: () =>
    set((s) => (s.pattern.lead ? {} : { pattern: { ...s.pattern, lead: makeEmptyLead(s.pattern.numSteps) } })),

  setLeadNote: (step, pitch, on) =>
    set((s) => ({
      pattern: withLead(s.pattern, (l) => ({
        ...l,
        notes: l.notes.map((cell, i) =>
          i !== step ? cell : on ? Array.from(new Set([...cell, pitch])) : cell.filter((n) => n !== pitch),
        ),
      })),
    })),

  setLeadVelocity: (step, v) =>
    set((s) => ({
      pattern: withLead(s.pattern, (l) => ({
        ...l,
        velocities: l.velocities.map((x, i) => (i === step ? clamp(v, 0, 1) : x)),
      })),
    })),

  setLeadKey: (root, scale) =>
    set((s) => ({ pattern: withLead(s.pattern, (l) => ({ ...l, key: { root, scale } })) })),

  setLeadParam: (key, v) =>
    set((s) => ({
      pattern: withLead(s.pattern, (l) => ({ ...l, synthParams: { ...l.synthParams, [key]: clamp(v, 0, 1) } })),
    })),

  setLeadLevel: (v) =>
    set((s) => ({ pattern: withLead(s.pattern, (l) => ({ ...l, level: clamp(v, 0, 1) })) })),

  toggleLeadMute: () =>
    set((s) => ({ pattern: withLead(s.pattern, (l) => ({ ...l, muted: !l.muted })) })),

  setLeadFilter: (patch) =>
    set((s) => ({ pattern: withLead(s.pattern, (l) => ({ ...l, filter: { ...l.filter, ...patch } })) })),

  setLeadSend: (kind, v) =>
    set((s) => ({ pattern: withLead(s.pattern, (l) => ({ ...l, sends: { ...l.sends, [kind]: clamp(v, 0, 1) } })) })),

  applyLeadSound: (sound, presetId = null) =>
    set((s) => ({
      pattern: withLead(s.pattern, (l) => ({
        ...l,
        synthParams: { ...sound.synthParams },
        level: sound.level,
        filter: { ...sound.filter },
        sends: { ...sound.sends },
      })),
      selectedLeadPreset: presetId,
    })),
```

> Note : `LeadVoiceSound` est défini en Task 7. Si tu exécutes les tasks dans l'ordre, ajoute l'import après la Task 7 ou crée d'abord le type. Pour rester débloqué, exécute la Task 7 juste après la Task 6 avant le typecheck global.

- [ ] **Step 4 : Vérifier le succès**

Run : `wsl -e bash -lic 'cd ~/dev/sideseek && npm test -- src/renderer/store/pattern-store.test.ts'`
Expected : PASS.

- [ ] **Step 5 : Commit**

```bash
git add src/renderer/store/pattern-store.ts src/renderer/store/pattern-store.test.ts
git commit -m ":sparkles: store — actions lead (notes/key/params/level/mute/filter/send) + solo 5 pistes"
```

---

## Task 7 : Schéma preset lead (`src/shared/preset-schema.ts`)

**Files:**
- Modify: `src/shared/preset-schema.ts`
- Test: `src/shared/preset-schema.test.ts` (créer si absent)

- [ ] **Step 1 : Écrire les tests qui échouent**

```ts
// src/shared/preset-schema.test.ts (créer ou compléter)
import { describe, it, expect } from 'vitest';
import { PresetSchema, LeadVoiceSoundSchema } from './preset-schema';

const leadVoice = {
  synthParams: { cutoff: 0.6, reso: 0.4, detune: 0.5, release: 0.3 },
  level: 0.75,
  filter: { type: 'lp', cutoff: 5000, resonance: 0.3 },
  sends: { reverb: 0.3, delay: 0.2 },
};

describe('preset lead', () => {
  it('LeadVoiceSoundSchema accepte une voix lead valide', () => {
    expect(LeadVoiceSoundSchema.safeParse(leadVoice).success).toBe(true);
  });
  it('rejette une clé synthParams hors LEAD_PARAM_KEYS', () => {
    expect(LeadVoiceSoundSchema.safeParse({ ...leadVoice, synthParams: { ...leadVoice.synthParams, x: 0.5 } }).success).toBe(false);
  });
  it('PresetSchema accepte un preset category lead', () => {
    const preset = { id: 'trance-lead', name: 'Supersaw', subGenre: 'trance', category: 'lead', voice: leadVoice };
    expect(PresetSchema.safeParse(preset).success).toBe(true);
  });
});
```

- [ ] **Step 2 : Vérifier l'échec**

Run : `wsl -e bash -lic 'cd ~/dev/sideseek && npm test -- src/shared/preset-schema.test.ts'`
Expected : FAIL (`LeadVoiceSoundSchema` non exporté ; variante `lead` inconnue).

- [ ] **Step 3 : Étendre le schéma preset**

Dans `src/shared/preset-schema.ts` :

Import :

```ts
import { ROLES, SYNTH_PARAM_KEYS, LEAD_PARAM_KEYS, PatternSchema } from './schema';
```

Après `VoiceSoundSchema`, ajouter :

```ts
// Sound-design de la voix lead (params LEAD_PARAM_KEYS ; pas de rôle ROLES).
export const LeadVoiceSoundSchema = z
  .object({
    synthParams: z.record(z.string(), z.number().min(0).max(1)),
    level: z.number().min(0).max(1),
    filter: z.object({
      type: z.enum(['lp', 'hp', 'off']),
      cutoff: z.number().min(20).max(20000),
      resonance: z.number().min(0).max(1),
    }),
    sends: z.object({ reverb: z.number().min(0).max(1), delay: z.number().min(0).max(1) }),
  })
  .superRefine((v, ctx) => {
    const allowed = new Set<string>(LEAD_PARAM_KEYS);
    for (const k of Object.keys(v.synthParams))
      if (!allowed.has(k)) ctx.addIssue({ code: z.ZodIssueCode.custom, message: `clé synthParams lead "${k}" invalide` });
    for (const k of LEAD_PARAM_KEYS)
      if (!(k in v.synthParams)) ctx.addIssue({ code: z.ZodIssueCode.custom, message: `clé synthParams lead requise "${k}" manquante` });
  });
```

Ajouter la 4ᵉ variante à la `discriminatedUnion` (après la variante `pattern`) :

```ts
    z.object({ ...meta, category: z.literal('lead'), voice: LeadVoiceSoundSchema }),
```

Ajouter l'export de type (près des autres) :

```ts
export type LeadVoiceSound = z.infer<typeof LeadVoiceSoundSchema>;
```

- [ ] **Step 4 : Vérifier le succès + typecheck (couvre l'import Task 6)**

Run : `wsl -e bash -lic 'cd ~/dev/sideseek && npm test -- src/shared/preset-schema.test.ts && npm run typecheck'`
Expected : PASS + typecheck OK.

- [ ] **Step 5 : Commit**

```bash
git add src/shared/preset-schema.ts src/shared/preset-schema.test.ts
git commit -m ":sparkles: preset — variante category lead (LeadVoiceSound)"
```

---

## Task 8 : applyPreset lead + leadVoiceOptions (`src/renderer/presets/`)

**Files:**
- Modify: `src/renderer/presets/apply.ts`
- Modify: `src/renderer/presets/voiceOptions.ts`
- Test: `src/renderer/presets/apply.test.ts`, `src/renderer/presets/voiceOptions.test.ts`

- [ ] **Step 1 : Écrire les tests qui échouent**

```ts
// Ajouter à src/renderer/presets/apply.test.ts
import { usePatternStore } from '../store/pattern-store';

it('applyPreset lead applique le son et préserve notes/velocities/key', () => {
  usePatternStore.getState().reset();
  usePatternStore.getState().setLeadNote(0, 'C4', true);
  usePatternStore.getState().setLeadKey('A', 'minor');
  const before = usePatternStore.getState().pattern.lead!.notes[0];
  applyPreset({
    id: 'trance-lead', name: 'Supersaw', subGenre: 'trance', category: 'lead',
    voice: { synthParams: { cutoff: 0.9, reso: 0.2, detune: 0.8, release: 0.5 }, level: 0.7, filter: { type: 'lp', cutoff: 6000, resonance: 0.2 }, sends: { reverb: 0.4, delay: 0.2 } },
  } as any);
  const lead = usePatternStore.getState().pattern.lead!;
  expect(lead.synthParams.cutoff).toBe(0.9);
  expect(lead.notes[0]).toEqual(before); // rythme/notes préservés
  expect(lead.key).toEqual({ root: 'A', scale: 'minor' });
  expect(usePatternStore.getState().selectedLeadPreset).toBe('trance-lead');
});
```

```ts
// Ajouter à src/renderer/presets/voiceOptions.test.ts
import { leadVoiceOptions } from './voiceOptions';

it('leadVoiceOptions ne retient que les presets lead', () => {
  const presets = [
    { source: 'shipped', preset: { id: 'l1', name: 'Saw', subGenre: 'trance', category: 'lead', voice: { synthParams: { cutoff: 0.5, reso: 0.5, detune: 0.5, release: 0.5 }, level: 0.7, filter: { type: 'lp', cutoff: 5000, resonance: 0.2 }, sends: { reverb: 0.2, delay: 0.1 } } } },
    { source: 'shipped', preset: { id: 'b1', name: 'Bass', subGenre: 'trance', category: 'bass', voice: {} } },
  ] as any;
  const opts = leadVoiceOptions(presets);
  expect(opts.map((o) => o.id)).toEqual(['l1']);
});
```

- [ ] **Step 2 : Vérifier l'échec**

Run : `wsl -e bash -lic 'cd ~/dev/sideseek && npm test -- src/renderer/presets/apply.test.ts src/renderer/presets/voiceOptions.test.ts'`
Expected : FAIL.

- [ ] **Step 3 : Implémenter**

Dans `src/renderer/presets/apply.ts`, ajouter le cas `lead` au switch :

```ts
    case 'lead':
      usePatternStore.getState().applyLeadSound(preset.voice, preset.id);
      break;
```

(le `applyLeadSound` est déjà déstructuré ? Non — récupérer l'action. Remplacer la ligne `const { applyVoiceSound, loadPattern } = usePatternStore.getState();` par :)

```ts
  const { applyVoiceSound, loadPattern, applyLeadSound } = usePatternStore.getState();
```

Dans `src/renderer/presets/voiceOptions.ts`, ajouter à la fin :

```ts
import type { LeadVoiceSound } from '../../shared/preset-schema';

export interface LeadVoiceOption {
  id: string;
  name: string;
  voice: LeadVoiceSound;
}

/** Sons disponibles pour la piste lead (presets category 'lead'). */
export function leadVoiceOptions(presets: LoadedPreset[]): LeadVoiceOption[] {
  const out: LeadVoiceOption[] = [];
  for (const { preset } of presets) {
    if (preset.category === 'lead') out.push({ id: preset.id, name: preset.name, voice: preset.voice });
  }
  return out;
}
```

- [ ] **Step 4 : Vérifier le succès**

Run : `wsl -e bash -lic 'cd ~/dev/sideseek && npm test -- src/renderer/presets/apply.test.ts src/renderer/presets/voiceOptions.test.ts'`
Expected : PASS.

- [ ] **Step 5 : Commit**

```bash
git add src/renderer/presets/apply.ts src/renderer/presets/voiceOptions.ts src/renderer/presets/apply.test.ts src/renderer/presets/voiceOptions.test.ts
git commit -m ":sparkles: presets — applyPreset lead + leadVoiceOptions"
```

---

## Task 9 : Contenu — 2 presets lead + catégorie PresetBrowser

**Files:**
- Create: `resources/presets/trance/lead.json`, `resources/presets/forest/lead.json`
- Modify: `src/renderer/screens/Screen4PresetBrowser.tsx`

- [ ] **Step 1 : Écrire les fichiers presets**

`resources/presets/trance/lead.json` :

```json
{
  "id": "trance-supersaw-lead",
  "name": "Supersaw Lead",
  "subGenre": "trance",
  "category": "lead",
  "voice": {
    "synthParams": { "cutoff": 0.78, "reso": 0.25, "detune": 0.85, "release": 0.45 },
    "level": 0.7,
    "filter": { "type": "lp", "cutoff": 7000, "resonance": 0.2 },
    "sends": { "reverb": 0.45, "delay": 0.3 }
  }
}
```

`resources/presets/forest/lead.json` :

```json
{
  "id": "forest-psy-lead",
  "name": "Psy Lead",
  "subGenre": "forest",
  "category": "lead",
  "voice": {
    "synthParams": { "cutoff": 0.5, "reso": 0.55, "detune": 0.4, "release": 0.2 },
    "level": 0.68,
    "filter": { "type": "lp", "cutoff": 3500, "resonance": 0.45 },
    "sends": { "reverb": 0.3, "delay": 0.35 }
  }
}
```

- [ ] **Step 2 : Vérifier que le loader les valide (test existant du loader)**

Run : `wsl -e bash -lic 'cd ~/dev/sideseek && npm test -- src/main/presets'`
Expected : PASS (aucun preset invalide ajouté ; si un test compte les presets shippés, l'ajuster de +2).

> Si un test du loader vérifie un nombre exact de presets shippés, mettre à jour ce nombre (+2).

- [ ] **Step 3 : Ajouter la catégorie « Lead » au PresetBrowser**

Dans `src/renderer/screens/Screen4PresetBrowser.tsx` :

Ligne 20 — étendre `CATEGORIES` :

```ts
const CATEGORIES = ['Kit', 'Bass', 'Pattern', 'Lead'] as const;
```

Ligne 21 — étendre `CAT_LABEL` :

```ts
const CAT_LABEL: Record<Preset['category'], string> = { kit: 'Kit', bass: 'Bass', pattern: 'Pattern', lead: 'Lead' };
```

Dans `PresetRow`, étendre `voiceForWave` pour inclure le lead :

```ts
  const voiceForWave =
    preset.category === 'kit' ? preset.voices.kick
    : preset.category === 'bass' ? preset.voice
    : preset.category === 'lead' ? preset.voice
    : null;
```

Et la couleur du `WaveMini` (lead = acid) :

```tsx
          <WaveMini color={preset.category === 'kit' ? MAGENTA : ACID} seed={voiceForWave ? waveSeed(voiceForWave) : undefined} />
```

(inchangé — `voiceForWave` couvre désormais lead.)

- [ ] **Step 4 : Typecheck + lancer la suite presets/renderer**

Run : `wsl -e bash -lic 'cd ~/dev/sideseek && npm run typecheck'`
Expected : OK.

- [ ] **Step 5 : Commit**

```bash
git add resources/presets/trance/lead.json resources/presets/forest/lead.json src/renderer/screens/Screen4PresetBrowser.tsx
git commit -m ":sparkles: 2 presets lead (trance supersaw, forest psy) + catégorie Lead"
```

---

## Task 10 : Snapshot tuteur du lead (`src/renderer/tutor/snapshot.ts`)

**Files:**
- Modify: `src/renderer/tutor/snapshot.ts`
- Test: `src/renderer/tutor/snapshot.test.ts`

- [ ] **Step 1 : Écrire les tests qui échouent**

```ts
// Ajouter à src/renderer/tutor/snapshot.test.ts
import { makeEmptyLead } from '../../shared/schema';

it('inclut un résumé du lead quand présent (gamme + pas + params)', () => {
  const lead = makeEmptyLead(16);
  lead.notes[0] = ['C4', 'G4'];
  lead.key = { root: 'A', scale: 'minor' };
  const txt = serializeSnapshot({ ...INITIAL_PATTERN, lead });
  expect(txt).toContain('lead');
  expect(txt).toContain('A minor');
  expect(txt).toContain('C4');
});

it('mentionne l’absence de lead quand null', () => {
  const txt = serializeSnapshot(INITIAL_PATTERN);
  expect(txt).toContain('lead: aucun');
});
```

(Adapter l'import : `INITIAL_PATTERN` est déjà importé dans le test existant.)

- [ ] **Step 2 : Vérifier l'échec**

Run : `wsl -e bash -lic 'cd ~/dev/sideseek && npm test -- src/renderer/tutor/snapshot.test.ts'`
Expected : FAIL.

- [ ] **Step 3 : Implémenter**

Dans `src/renderer/tutor/snapshot.ts`, ajouter une ligne lead avant le `return` :

```ts
  const lead = p.lead;
  const leadLine = !lead
    ? 'lead: aucun'
    : (() => {
        const params = Object.entries(lead.synthParams).map(([k, v]) => `${k}=${v.toFixed(2)}`).join(' ');
        const steps = lead.notes
          .map((cell, i) => (cell.length ? `${i + 1}:${cell.join('+')}` : null))
          .filter(Boolean)
          .join(' ');
        const mute = lead.muted ? ' [MUET]' : '';
        return `  lead${mute} (${lead.key.root} ${lead.key.scale}): ${steps || '∅'} | ${params} | lvl=${lead.level.toFixed(2)}`;
      })();
```

Et inclure `leadLine` dans le tableau retourné :

```ts
  return [
    `${p.subGenre} · ${p.bpm} BPM · swing ${p.swing.toFixed(2)} · ${p.numSteps} pas`,
    `sidechain ${p.master.sidechainAmount.toFixed(2)}`,
    ...lines,
    leadLine,
  ].join('\n');
```

- [ ] **Step 4 : Vérifier le succès**

Run : `wsl -e bash -lic 'cd ~/dev/sideseek && npm test -- src/renderer/tutor/snapshot.test.ts'`
Expected : PASS.

- [ ] **Step 5 : Commit**

```bash
git add src/renderer/tutor/snapshot.ts src/renderer/tutor/snapshot.test.ts
git commit -m ":sparkles: snapshot tuteur — résumé de la piste lead"
```

---

## Task 11 : Tuteur — tools, chat-schema, system-prompt

**Files:**
- Modify: `src/shared/chat-schema.ts`
- Modify: `src/main/llm/tools.ts`
- Modify: `src/main/llm/system-prompt.ts`
- Test: `src/shared/chat-schema.test.ts` (créer si absent)

- [ ] **Step 1 : Écrire le test qui échoue**

```ts
// src/shared/chat-schema.test.ts (créer ou compléter)
import { describe, it, expect } from 'vitest';
import { ListPresetsInput } from './chat-schema';

describe('ListPresetsInput', () => {
  it('accepte category lead', () => {
    expect(ListPresetsInput.safeParse({ category: 'lead' }).success).toBe(true);
  });
  it('rejette une catégorie inconnue', () => {
    expect(ListPresetsInput.safeParse({ category: 'fx' }).success).toBe(false);
  });
});
```

- [ ] **Step 2 : Vérifier l'échec**

Run : `wsl -e bash -lic 'cd ~/dev/sideseek && npm test -- src/shared/chat-schema.test.ts'`
Expected : FAIL (`category: 'lead'` rejeté).

- [ ] **Step 3 : Étendre les enums + la doc + le system-prompt**

`src/shared/chat-schema.ts` ligne 47 :

```ts
  category: z.enum(['kit', 'bass', 'pattern', 'lead']).optional(),
```

`src/main/llm/tools.ts` :
- Ligne 39 (enum de `list_presets`) :

```ts
        category: { type: 'string', enum: ['kit', 'bass', 'pattern', 'lead'] },
```

- Compléter la description de `load_pattern` (après la phrase sur les 4 pistes) :

```ts
      '. Le pattern peut aussi inclure un champ optionnel "lead" (piste mélodique polyphonique) : ' +
      'notes (tableau de longueur numSteps, chaque case = liste de hauteurs type "C4","D#4"…, [] = silence), ' +
      'velocities (longueur numSteps), key { root, scale }, synthParams (cutoff, reso, detune, release), level, filter, sends. ' +
      'Mettre lead à null si pas de mélodie.',
```

- Mettre à jour la description de `load_preset` et `list_presets` pour mentionner la catégorie `lead` (un lead échange le son de la voix mélodique, le rythme/les notes sont préservés).

`src/main/llm/system-prompt.ts` : remplacer la mention « 4 pistes fixes : kick, clap, hat, bass. Pas de piste lead. » par :

```ts
La sandbox a 4 pistes rythmiques fixes (kick, clap, hat, bass) PLUS une piste lead mélodique
polyphonique optionnelle (PolySynth). Le lead porte des notes par pas (accords possibles) avec
une tonalité/gamme (root + scale parmi minor, major, dorian, phrygian, harmonicMinor) ; ses
paramètres de son : cutoff, reso, detune (épaisseur supersaw), release. Conseils mélodiques :
trance → leads supersaw larges, gate rythmique ; psy/forest → motifs 16th galopants, gammes
sombres (phrygian, minor) ; hardcore → stabs courts. Utilise load_pattern (champ lead) pour
écrire une mélodie.
```

(Localiser la ligne exacte dans `system-prompt.ts` — chercher « kick, clap, hat, bass ».)

- [ ] **Step 4 : Vérifier le succès + typecheck**

Run : `wsl -e bash -lic 'cd ~/dev/sideseek && npm test -- src/shared/chat-schema.test.ts && npm run typecheck'`
Expected : PASS + OK.

- [ ] **Step 5 : Commit**

```bash
git add src/shared/chat-schema.ts src/main/llm/tools.ts src/main/llm/system-prompt.ts src/shared/chat-schema.test.ts
git commit -m ":sparkles: tuteur — load_pattern porte le lead + gammes dans le system prompt"
```

---

## Task 12 : Composant PianoRoll (`src/renderer/components/PianoRoll.tsx`)

**Files:**
- Create: `src/renderer/components/PianoRoll.tsx`
- Test: `src/renderer/components/PianoRoll.test.tsx`

- [ ] **Step 1 : Écrire le test qui échoue**

```tsx
// src/renderer/components/PianoRoll.test.tsx
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { PianoRoll } from './PianoRoll';

const baseProps = {
  numSteps: 16 as const,
  currentStep: -1,
  notes: Array.from({ length: 16 }, () => [] as string[]),
  keyInfo: { root: 'C', scale: 'minor' } as const,
  onToggle: vi.fn(),
  onAudition: vi.fn(),
};

describe('PianoRoll', () => {
  it('affiche une cellule active pour une note posée', () => {
    const notes = baseProps.notes.map((c, i) => (i === 0 ? ['C4'] : c));
    render(<PianoRoll {...baseProps} notes={notes} />);
    expect(screen.getByTestId('cell-C4-0')).toHaveAttribute('aria-pressed', 'true');
  });

  it('clic sur une cellule appelle onToggle(step, pitch, on)', () => {
    const onToggle = vi.fn();
    render(<PianoRoll {...baseProps} onToggle={onToggle} />);
    fireEvent.click(screen.getByTestId('cell-C4-0'));
    expect(onToggle).toHaveBeenCalledWith(0, 'C4', true);
  });

  it('marque les rangées dans la gamme', () => {
    render(<PianoRoll {...baseProps} />);
    expect(screen.getByTestId('row-C4')).toHaveAttribute('data-inscale', 'true'); // C in C minor
    expect(screen.getByTestId('row-C#4')).toHaveAttribute('data-inscale', 'false');
  });
});
```

- [ ] **Step 2 : Vérifier l'échec**

Run : `wsl -e bash -lic 'cd ~/dev/sideseek && npm test -- src/renderer/components/PianoRoll.test.tsx'`
Expected : FAIL (module absent).

- [ ] **Step 3 : Implémenter le composant**

```tsx
// src/renderer/components/PianoRoll.tsx
import { ACID } from '../theme';
import { pitchRange, isInScale, type RootName, type ScaleName } from '../../shared/scales';

interface PianoRollProps {
  numSteps: 16 | 32;
  currentStep: number;
  notes: string[][];
  keyInfo: { root: RootName; scale: ScaleName };
  onToggle: (step: number, pitch: string, on: boolean) => void;
  onAudition: (pitch: string) => void;
  lowOctave?: number;
  highOctave?: number;
}

export function PianoRoll({
  numSteps, currentStep, notes, keyInfo, onToggle, onAudition, lowOctave = 2, highOctave = 5,
}: PianoRollProps) {
  // Hauteurs aiguës en haut → on inverse l'ordre graves→aigus de pitchRange.
  const pitches = pitchRange(lowOctave, highOctave).reverse();
  const numGroups = numSteps / 4;

  return (
    <div className="rounded-2xl bg-surface border border-edge p-3 overflow-auto max-h-[420px]">
      <div className="flex flex-col gap-[2px]">
        {pitches.map((pitch) => {
          const inScale = isInScale(pitch, keyInfo);
          return (
            <div key={pitch} data-testid={`row-${pitch}`} data-inscale={inScale} className="flex items-center gap-2">
              {/* clavier : nom de note */}
              <button
                type="button"
                onClick={() => onAudition(pitch)}
                title={`Écouter ${pitch}`}
                className={
                  'w-12 shrink-0 h-5 rounded text-[10px] font-mono text-left pl-1.5 transition ' +
                  (inScale ? 'text-acid bg-acid/10' : 'text-muted/60 bg-deep')
                }
              >
                {pitch}
              </button>
              {/* cellules par pas */}
              <div className="flex-1 grid gap-2" style={{ gridTemplateColumns: `repeat(${numGroups}, 1fr)` }}>
                {Array.from({ length: numGroups }).map((_, g) => (
                  <div key={g} className="grid grid-cols-4 gap-[3px]">
                    {[0, 1, 2, 3].map((j) => {
                      const idx = g * 4 + j;
                      const active = notes[idx]?.includes(pitch) ?? false;
                      const isPlayhead = idx === currentStep;
                      return (
                        <button
                          key={idx}
                          type="button"
                          data-testid={`cell-${pitch}-${idx}`}
                          aria-pressed={active}
                          onClick={() => {
                            onToggle(idx, pitch, !active);
                            if (!active) onAudition(pitch);
                          }}
                          className={
                            'h-5 rounded-sm border transition ' +
                            (active
                              ? 'border-transparent'
                              : isPlayhead
                                ? 'bg-acid/10 border-edge'
                                : inScale
                                  ? 'bg-deep border-edge/70 hover:border-acid/40'
                                  : 'bg-deep/40 border-edge/30 hover:border-edge')
                          }
                          style={active ? { background: ACID, boxShadow: `0 0 6px ${ACID}88` } : undefined}
                        />
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
```

- [ ] **Step 4 : Vérifier le succès**

Run : `wsl -e bash -lic 'cd ~/dev/sideseek && npm test -- src/renderer/components/PianoRoll.test.tsx'`
Expected : PASS.

- [ ] **Step 5 : Commit**

```bash
git add src/renderer/components/PianoRoll.tsx src/renderer/components/PianoRoll.test.tsx
git commit -m ":sparkles: composant PianoRoll (rangées hauteurs × pas, surlignage gamme)"
```

---

## Task 13 : Vue Mélodie + bascule Beat/Mélodie (`MelodyEditor` + `Screen2Sandbox`)

**Files:**
- Create: `src/renderer/components/MelodyEditor.tsx`
- Modify: `src/renderer/screens/Screen2Sandbox.tsx`
- Modify: `src/renderer/audio/useAudioEngine.ts`
- Test: `src/renderer/screens/Screen2Sandbox.test.tsx`

- [ ] **Step 1 : Exposer `auditionLead` dans le hook audio**

Dans `src/renderer/audio/useAudioEngine.ts`, ajouter après `audition` :

```ts
  const auditionLead = (notes: string[]) => {
    engineRef.current
      ?.auditionLead(notes)
      .catch((err) => console.error('AudioEngine: échec audition lead', err));
  };
```

Et l'ajouter au `return` : `return { play, stop, audition, auditionLead };`.

- [ ] **Step 2 : Écrire le test qui échoue (bascule de vue)**

```tsx
// Ajouter à src/renderer/screens/Screen2Sandbox.test.tsx
import { fireEvent, screen } from '@testing-library/react';

it('bascule entre vue Beat et vue Mélodie', () => {
  render(<Screen2Sandbox />); // (suivre le pattern de rendu existant du fichier)
  // Vue Beat par défaut : la grille (label KICK) est visible.
  expect(screen.getByText('KICK')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: /Mélodie/i }));
  // Vue Mélodie : sélecteur de gamme visible, grille masquée.
  expect(screen.getByLabelText(/Tonalité/i)).toBeInTheDocument();
  expect(screen.queryByText('KICK')).not.toBeInTheDocument();
});
```

> Adapter l'`import`/le rendu au style du fichier de test existant (mêmes helpers).

- [ ] **Step 3 : Implémenter `MelodyEditor`**

```tsx
// src/renderer/components/MelodyEditor.tsx
import { useEffect, useMemo } from 'react';
import { ACID } from '../theme';
import { Knob, Fader, PresetSelect } from './primitives';
import { PianoRoll } from './PianoRoll';
import { usePatternStore } from '../store/pattern-store';
import { LEAD_PARAM_KEYS } from '../../shared/schema';
import { ROOT_NAMES, SCALE_NAMES, type RootName, type ScaleName } from '../../shared/scales';
import { useVoiceCatalog } from '../presets/useVoiceCatalog';
import { leadVoiceOptions } from '../presets/voiceOptions';

const LEAD_LABELS: Record<string, string> = { cutoff: 'Cutoff', reso: 'Reso', detune: 'Detune', release: 'Release' };
const LEAD_HINTS: Record<string, string> = {
  cutoff: 'Ouverture du filtre — étouffé ↔ brillant',
  reso: 'Résonance du filtre',
  detune: 'Épaisseur supersaw (désaccord des oscillateurs)',
  release: 'Longueur de la queue de note',
};

export function MelodyEditor({ auditionLead }: { auditionLead?: (notes: string[]) => void }) {
  const ensureLead = usePatternStore((s) => s.ensureLead);
  useEffect(() => { ensureLead(); }, [ensureLead]);

  const lead = usePatternStore((s) => s.pattern.lead);
  const numSteps = usePatternStore((s) => s.pattern.numSteps);
  const currentStep = usePatternStore((s) => s.currentStep);
  const setLeadNote = usePatternStore((s) => s.setLeadNote);
  const setLeadKey = usePatternStore((s) => s.setLeadKey);
  const setLeadParam = usePatternStore((s) => s.setLeadParam);
  const setLeadLevel = usePatternStore((s) => s.setLeadLevel);
  const toggleLeadMute = usePatternStore((s) => s.toggleLeadMute);
  const toggleSolo = usePatternStore((s) => s.toggleSolo);
  const setLeadSend = usePatternStore((s) => s.setLeadSend);
  const soloed = usePatternStore((s) => s.soloed[4]);
  const applyLeadSound = usePatternStore((s) => s.applyLeadSound);
  const selectedLeadPreset = usePatternStore((s) => s.selectedLeadPreset);

  const presets = useVoiceCatalog();
  const options = useMemo(() => leadVoiceOptions(presets ?? []), [presets]);
  const selectedName = options.find((o) => o.id === selectedLeadPreset)?.name ?? 'Défaut';

  if (!lead) return null; // ensureLead l'initialise au montage

  return (
    <div className="flex flex-col gap-5">
      {/* barre tonalité / gamme + preset */}
      <div className="flex items-center gap-4 px-5 h-16 rounded-2xl bg-surface border border-edge">
        <label className="flex items-center gap-2 text-[12px] text-muted">
          <span className="uppercase tracking-wide text-[10px]" aria-hidden>Tonalité</span>
          <select
            aria-label="Tonalité"
            value={lead.key.root}
            onChange={(e) => setLeadKey(e.target.value as RootName, lead.key.scale)}
            className="bg-deep border border-edge rounded px-2 h-8 text-txt font-mono text-[12px]"
          >
            {ROOT_NAMES.map((r) => <option key={r} value={r}>{r}</option>)}
          </select>
        </label>
        <label className="flex items-center gap-2 text-[12px] text-muted">
          <span className="uppercase tracking-wide text-[10px]" aria-hidden>Gamme</span>
          <select
            aria-label="Gamme"
            value={lead.key.scale}
            onChange={(e) => setLeadKey(lead.key.root, e.target.value as ScaleName)}
            className="bg-deep border border-edge rounded px-2 h-8 text-txt font-mono text-[12px]"
          >
            {SCALE_NAMES.map((sc) => <option key={sc} value={sc}>{sc}</option>)}
          </select>
        </label>
        <div className="flex-1" />
        <div className="w-48">
          <PresetSelect
            value={selectedName}
            color={ACID}
            options={options.map((o) => ({ id: o.id, name: o.name }))}
            onSelect={(id) => { const o = options.find((x) => x.id === id); if (o) applyLeadSound(o.voice, o.id); }}
          />
        </div>
      </div>

      {/* piano-roll */}
      <PianoRoll
        numSteps={numSteps}
        currentStep={currentStep}
        notes={lead.notes}
        keyInfo={lead.key}
        onToggle={setLeadNote}
        onAudition={(pitch) => auditionLead?.([pitch])}
      />

      {/* panneau synthé lead */}
      <div className="rounded-2xl bg-surface border border-edge p-5 flex items-center gap-6">
        <div className="flex items-center gap-2.5">
          <span className="w-1.5 h-7 rounded-full" style={{ background: ACID, boxShadow: `0 0 8px ${ACID}88` }} />
          <div className="font-mono text-[14px] font-semibold tracking-wide">LEAD</div>
          <div className="flex gap-1 ml-1">
            <button
              onClick={toggleLeadMute}
              aria-label={lead.muted ? 'Réactiver LEAD' : 'Couper LEAD'}
              aria-pressed={lead.muted}
              className={'w-6 h-6 rounded text-[10px] font-mono grid place-items-center border transition ' + (lead.muted ? 'bg-magenta/20 border-magenta/50 text-magenta' : 'bg-deep border-edge text-muted hover:text-txt')}
            >M</button>
            <button
              onClick={() => toggleSolo(4)}
              aria-label={soloed ? 'Désactiver le solo LEAD' : 'Mettre LEAD en solo'}
              aria-pressed={soloed}
              className={'w-6 h-6 rounded text-[10px] font-mono grid place-items-center border transition ' + (soloed ? 'bg-acid/20 border-acid/50 text-acid' : 'bg-deep border-edge text-muted hover:text-acid')}
            >S</button>
          </div>
        </div>
        <div className="grid grid-cols-4 gap-x-3">
          {LEAD_PARAM_KEYS.map((key) => (
            <Knob
              key={key}
              value={lead.synthParams[key] ?? 0.5}
              label={LEAD_LABELS[key]}
              hint={LEAD_HINTS[key]}
              display={`${Math.round((lead.synthParams[key] ?? 0.5) * 100)}%`}
              size={50}
              color={ACID}
              onChange={(v) => setLeadParam(key, v)}
            />
          ))}
        </div>
        <div className="flex items-end gap-3 ml-auto">
          <Fader value={lead.sends.reverb} label="Rev" height={58} onChange={(v) => setLeadSend('reverb', v)} />
          <Fader value={lead.sends.delay} label="Dly" height={58} onChange={(v) => setLeadSend('delay', v)} />
          <Knob value={lead.level} label="Vol" hint="Volume du lead" display={`${Math.round(-12 + lead.level * 12)} dB`} size={50} color={ACID} onChange={setLeadLevel} />
        </div>
      </div>
    </div>
  );
}
```

- [ ] **Step 4 : Brancher la bascule dans `Screen2Sandbox`**

Dans `src/renderer/screens/Screen2Sandbox.tsx` :

Imports (en tête) :

```ts
import { useState } from 'react';
import { MelodyEditor } from '../components/MelodyEditor';
```

Étendre les props de l'écran pour recevoir `auditionLead` :

```tsx
export default function Screen2Sandbox(
  { audition, auditionLead }: { audition?: (trackIndex: number) => void; auditionLead?: (notes: string[]) => void } = {},
) {
  const tracks = usePatternStore((s) => s.pattern.tracks);
  const presets = useVoiceCatalog();
  const [view, setView] = useState<'beat' | 'melody'>('beat');

  return (
    <div className="h-full overflow-y-auto dotgrid">
      <div className="max-w-[1180px] mx-auto px-8 py-6 flex flex-col gap-5">
        <SandboxBar view={view} onView={setView} />
        {view === 'beat' ? (
          <>
            <StepGrid audition={audition} />
            <div className="flex gap-5 items-stretch">
              {tracks.map((t, i) => (
                <TrackPanel key={t.role} trackIndex={i} presets={presets} />
              ))}
            </div>
            <MasterRack />
          </>
        ) : (
          <MelodyEditor auditionLead={auditionLead} />
        )}
      </div>
    </div>
  );
}
```

Ajouter les boutons de bascule dans `SandboxBar` (étendre sa signature et insérer le toggle à gauche du `flex-1`) :

```tsx
function SandboxBar({ view, onView }: { view: 'beat' | 'melody'; onView: (v: 'beat' | 'melody') => void }) {
  // ... (état swing/numSteps inchangé)
  // Insérer en tête du contenu retourné, avant le bloc swing :
  //   <div className="flex items-center rounded-lg bg-deep border border-edge overflow-hidden font-mono text-[12px]">
  //     <button onClick={() => onView('beat')} aria-pressed={view === 'beat'}
  //       className={`px-3 h-9 font-semibold transition ${view === 'beat' ? 'bg-acid text-deep' : 'text-muted hover:text-txt hover:bg-elevated'}`}>Beat</button>
  //     <button onClick={() => onView('melody')} aria-pressed={view === 'melody'}
  //       className={`px-3 h-9 font-semibold transition ${view === 'melody' ? 'bg-acid text-deep' : 'text-muted hover:text-txt hover:bg-elevated'}`}>Mélodie</button>
  //   </div>
}
```

Implémenter concrètement le toggle (remplacer le `return (<div className="flex items-center gap-5 ...">` pour insérer le bloc bascule en premier enfant) :

```tsx
  return (
    <div className="flex items-center gap-5 px-6 h-16 rounded-2xl bg-surface border border-edge">
      <div className="flex items-center rounded-lg bg-deep border border-edge overflow-hidden font-mono text-[12px]">
        <button onClick={() => onView('beat')} aria-pressed={view === 'beat'}
          className={`px-3 h-9 font-semibold transition ${view === 'beat' ? 'bg-acid text-deep' : 'text-muted hover:text-txt hover:bg-elevated'}`}>Beat</button>
        <button onClick={() => onView('melody')} aria-pressed={view === 'melody'}
          className={`px-3 h-9 font-semibold transition ${view === 'melody' ? 'bg-acid text-deep' : 'text-muted hover:text-txt hover:bg-elevated'}`}>Mélodie</button>
      </div>
      <div className="w-px h-8 bg-edge" />
      {/* ... bloc swing existant ... */}
```

- [ ] **Step 5 : Câbler `auditionLead` depuis le shell (`App.tsx`)**

Trouver où `Screen2Sandbox` est monté dans `src/renderer/App.tsx` et passer `auditionLead` issu de `useAudioEngine()` (à côté de `audition` déjà passé). Exemple :

```tsx
const { play, stop, audition, auditionLead } = useAudioEngine();
// ...
<Screen2Sandbox audition={audition} auditionLead={auditionLead} />
```

(Adapter aux noms réels dans `App.tsx`.)

- [ ] **Step 6 : Vérifier le succès + suite complète**

Run : `wsl -e bash -lic 'cd ~/dev/sideseek && npm test -- src/renderer/screens/Screen2Sandbox.test.tsx && npm run typecheck'`
Expected : PASS + OK.

- [ ] **Step 7 : Commit**

```bash
git add src/renderer/components/MelodyEditor.tsx src/renderer/screens/Screen2Sandbox.tsx src/renderer/audio/useAudioEngine.ts src/renderer/App.tsx src/renderer/screens/Screen2Sandbox.test.tsx
git commit -m ":sparkles: vue Mélodie (bascule Beat/Mélodie, piano-roll, panneau lead)"
```

---

## Task 14 : Vérification finale + mémoire

**Files:** aucun nouveau (validation).

- [ ] **Step 1 : Suite complète + typecheck + build**

Run : `wsl -e bash -lic 'cd ~/dev/sideseek && npm test && npm run typecheck && npm run build'`
Expected : tous les tests verts, typecheck OK, build OK.

- [ ] **Step 2 : Checklist de validation manuelle (Windows, à l'oreille)**

Documenter dans le commit / au-dessus :
- Lancer `npm run dev`, ouvrir la Sandbox → bascule **Beat / Mélodie**.
- En vue Mélodie : choisir tonalité/gamme → rangées dans la gamme surlignées en vert.
- Poser des notes (mono + accords), Play → la mélodie joue par-dessus le beat, sidechainée par le kick.
- Charger un preset **Lead** (PresetBrowser → onglet Lead, ou dropdown du panneau lead) → le son change, les notes restent.
- Mute/Solo du lead fonctionnent ; le volume/rev/delay du lead agissent.
- Passer 16↔32 pas conserve la mélodie (redimensionnée).
- Demander au tuteur « écris une mélodie trance » → `load_pattern` avec `lead` reflété dans le piano-roll.

- [ ] **Step 3 : Mettre à jour la mémoire**

Mettre à jour `milestones-progress.md` (mémoire) : feature « piste lead polyphonique + éditeur Mélodie » livrée (schéma `Pattern.lead`, `scales.ts`, voix PolySynth, vue Mélodie/piano-roll, 2 presets lead, tuteur étendu). Noter le gotcha : `LeadTrackSchema`/`LeadVoiceSoundSchema` exigent **exactement** les clés `LEAD_PARAM_KEYS` (comme les rôles drum). Lien vers la spec `2026-06-07-piste-lead-melodie-design.md`. Phase ② (arrangement) reste à faire.

- [ ] **Step 4 : Commit final éventuel**

```bash
git add -A
git commit -m ":white_check_mark: piste lead — suite verte, typecheck + build OK"
```

---

## Auto-revue du plan (couverture spec)

- §1 Schéma → Task 2 ✓ · §2 Presets → Task 7, 8, 9 ✓ · §3 Audio → Task 3, 4, 5 ✓ · §4 UI Mélodie → Task 12, 13 ✓ · §5 Mixer (canal lead) → Task 13 (panneau lead mute/solo/level) ✓ · §6 Store → Task 6 ✓ · §7 Tuteur → Task 10, 11 ✓ · §8 Erreurs → Zod (Task 2, 7) ✓ · §9 Tests → chaque task ✓ · §10 Phase ② → hors scope, noté.
- Cohérence de noms : `setLeadNote(step, pitch, on)`, `applyLeadSound(sound, presetId)`, `leadVoiceOptions`, `LeadVoiceSound`, `createLeadVoice`/`triggerChord`, `leadEventsAt`, `makeEmptyLead`, `LEAD_PARAM_KEYS` — utilisés de façon identique partout.
- Pas de placeholder : tout le code est fourni. Seules les valeurs de mapping son (voices) et les chemins exacts dans `App.tsx`/`system-prompt.ts` sont à confirmer dans le fichier réel (notes explicites laissées).
