# SP1 — Fondations d'arrangement (Timeline) — Implementation Plan

## Résumé

- **Impact** — Vue Arrangement (timeline 5 lanes) jouable : enchaîner des clips par instrument à côté de la Sandbox, via onglets.
- **Modèle de données** — Refacto additive `DrumVoice`/`LeadVoice` (`Track` inchangé) ; nouveau `Song/Lane/Clip` (`src/shared/song-schema.ts`) ; `song` nullable ajouté à `Session`/`Project`.
- **Scripts** — `Aucun` (cycle TDD : `npm test -- <pattern>` · `npm run typecheck` · `npm run dev` pour la validation navigateur).
- **⚠ Sécurité** — `Aucun` (pas de secret ni réseau ; écriture JSON `userData/` déjà existante, restauration rétro-compatible des projets/sessions sans `song`).
- **Librairies** — `Aucun` (Tone.js, Zustand, Zod déjà présents).
- **Changements majeurs** — Schéma non-breaking (vérifié au typecheck) ; nouveau mode audio « arrangement » partageant le graphe ; `App.tsx`/`TopBar` gagnent un switch de vue.

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ajouter une vue Arrangement (timeline multipiste, 5 lanes) jouable, où des clips par instrument s'enchaînent dans le temps, à côté de la Sandbox existante.

**Architecture:** Modèle `Song/Lane/Clip` (Zod) obtenu par refacto additive de `Track` (extraction de `DrumVoice`/`LeadVoice`, type `Track` inchangé). Un store Zustand dédié (`song-store`). Le moteur audio existant gagne un mode « arrangement » qui partage le graphe (voix/FX/sidechain) et joue une `Tone.Sequence` sur toute la timeline. La navigation Sandbox/Arrangement passe par des onglets (`ui-store`).

**Tech Stack:** React + Vite + TypeScript, Zustand, Zod, Tone.js, Tailwind, Vitest, chrome-devtools MCP.

**Référence maquette :** `.design-handoff/perso-music-design/project/Écran 7 - Timeline.html` + `timeline.jsx` (présents sur disque, gitignorés). Spec : `docs/superpowers/specs/2026-06-11-arrangement-timeline-sp1-design.md`.

**Conventions du projet :**
- Commandes via WSL : `wsl -e bash -lic 'cd ~/dev/sideseek && npm <cmd>'`.
- Tests : `npm test -- <pattern>` (Vitest). Typecheck : `npm run typecheck`.
- `STEPS_PER_BAR = 16` (4/4, doubles-croches) ; une mesure = 16 pas.
- Commits : gitmoji en préfixe (`:sparkles:`, `:white_check_mark:`, `:recycle:`…).

---

## Task 1 : Refacto additive — extraction `DrumVoice` / `LeadVoice`

But : factoriser le sound-design hors de `Track`/`LeadTrack` **sans changer leur type inféré**, pour pouvoir le réutiliser dans les lanes. Ajouter `STEPS_PER_BAR`.

**Files:**
- Modify: `src/shared/schema.ts`
- Test: `src/shared/schema.test.ts` (existant — doit rester vert)

- [ ] **Step 1 : Lancer les tests schéma existants (référence verte)**

Run: `wsl -e bash -lic 'cd ~/dev/sideseek && npm test -- schema.test'`
Expected: PASS (référence avant refacto).

- [ ] **Step 2 : Extraire `DrumVoiceSchema` et redéfinir `TrackSchema`**

Dans `src/shared/schema.ts`, remplacer la définition de `TrackSchema` (lignes ~72-104) par une base non raffinée + extension. Ajouter aussi la constante `STEPS_PER_BAR` en tête (après les imports).

```ts
export const STEPS_PER_BAR = 16;

// Sound-design d'une voix drum (sans contenu rythmique). Base non raffinée → extensible.
export const DrumVoiceSchema = z.object({
  role: z.enum(ROLES),
  synthParams: z.record(z.string(), z.number().min(0).max(1)),
  voiceType: z.string().optional(),
  level: z.number().min(0).max(1),
  muted: z.boolean().default(false),
  filter: z.object({
    type: z.enum(['lp', 'hp', 'off']),
    cutoff: z.number().min(20).max(20000),
    resonance: z.number().min(0).max(1),
  }),
  sends: z.object({
    reverb: z.number().min(0).max(1),
    delay: z.number().min(0).max(1),
  }),
});

export const TrackSchema = DrumVoiceSchema.extend({
  steps: z.array(z.boolean()),
  velocities: z.array(z.number().min(0).max(1)),
}).superRefine((t, ctx) => {
  if (t.steps.length !== t.velocities.length) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'steps et velocities doivent avoir la même longueur' });
  }
  if (t.voiceType != null && !(TRACK_VOICE_TYPES[t.role] as readonly string[]).includes(t.voiceType)) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: `voiceType "${t.voiceType}" invalide pour ${t.role}` });
  }
  validateSynthParamKeys(ctx, t.synthParams, trackParamKeys(t.role, trackVoiceType(t)), t.role);
});
```

- [ ] **Step 3 : Extraire `LeadVoiceSchema` et redéfinir `LeadTrackSchema`**

Toujours dans `schema.ts`, remplacer `LeadTrackSchema` (lignes ~106-136) :

```ts
// Sound-design lead (sans contenu mélodique ni tonalité). Base non raffinée → extensible.
export const LeadVoiceSchema = z.object({
  key: z.object({ root: z.enum(ROOT_NAMES), scale: z.enum(SCALE_NAMES) }),
  voiceType: z.enum(LEAD_VOICE_TYPES).default('supersaw'),
  synthParams: z.record(z.string(), z.number().min(0).max(1)),
  level: z.number().min(0).max(1),
  muted: z.boolean().default(false),
  filter: z.object({
    type: z.enum(['lp', 'hp', 'off']),
    cutoff: z.number().min(20).max(20000),
    resonance: z.number().min(0).max(1),
  }),
  sends: z.object({ reverb: z.number().min(0).max(1), delay: z.number().min(0).max(1) }),
  legato: z.boolean().default(false),
});

export const LeadTrackSchema = LeadVoiceSchema.extend({
  notes: z.array(z.array(z.string())),
  velocities: z.array(z.number().min(0).max(1)),
}).superRefine((l, ctx) => {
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
  validateSynthParamKeys(ctx, l.synthParams, LEAD_PARAM_KEYS[l.voiceType], 'lead');
});

export type DrumVoice = z.infer<typeof DrumVoiceSchema>;
export type LeadVoice = z.infer<typeof LeadVoiceSchema>;
```

> Note : `key` était déjà dans `LeadTrackSchema` ; il passe dans `LeadVoiceSchema` (c'est une propriété de la voix, partagée par tous les clips lead). Le type inféré de `LeadTrack` est inchangé (mêmes clés).

- [ ] **Step 4 : Vérifier que les types inférés sont inchangés (typecheck)**

Run: `wsl -e bash -lic 'cd ~/dev/sideseek && npm run typecheck'`
Expected: PASS — aucun appelant de `Track`/`LeadTrack` ne casse. Si une erreur apparaît, c'est que l'extension a changé une clé : corriger avant de continuer.

- [ ] **Step 5 : Vérifier les tests schéma**

Run: `wsl -e bash -lic 'cd ~/dev/sideseek && npm test -- schema.test'`
Expected: PASS (comportement identique).

- [ ] **Step 6 : Commit**

```bash
git add src/shared/schema.ts
git commit -m ":recycle: schema — extrait DrumVoice/LeadVoice (Track inchangé) + STEPS_PER_BAR (#4)"
```

---

## Task 2 : Schéma `Song / Lane / Clip` + helpers

**Files:**
- Create: `src/shared/song-schema.ts`
- Test: `src/shared/song-schema.test.ts`

- [ ] **Step 1 : Écrire les tests (échouent — fichier absent)**

Create `src/shared/song-schema.test.ts` :

```ts
import { describe, it, expect } from 'vitest';
import { SongSchema, ClipSchema, makeEmptySong, clipFromPattern } from './song-schema';
import { INITIAL_PATTERN } from '../renderer/store/initial-pattern';

const validClip = { startBar: 0, lengthBars: 1, steps: Array(16).fill(false), velocities: Array(16).fill(0.8) };

describe('ClipSchema', () => {
  it('accepte un clip valide (16 pas = 1 mesure)', () => {
    expect(ClipSchema.safeParse(validClip).success).toBe(true);
  });
  it('rejette une longueur steps != lengthBars*16', () => {
    expect(ClipSchema.safeParse({ ...validClip, steps: Array(8).fill(false), velocities: Array(8).fill(0.8) }).success).toBe(false);
  });
  it('accepte un clip de 2 mesures (32 pas)', () => {
    expect(ClipSchema.safeParse({ startBar: 4, lengthBars: 2, steps: Array(32).fill(false), velocities: Array(32).fill(0.8) }).success).toBe(true);
  });
});

describe('makeEmptySong', () => {
  it('produit un song valide à 32 mesures, 5 lanes, sans clip', () => {
    const song = makeEmptySong(32, 'hard-techno');
    expect(SongSchema.safeParse(song).success).toBe(true);
    expect(song.lengthBars).toBe(32);
    expect(song.lanes).toHaveLength(4);
    expect(song.lead).not.toBeNull();
    expect(song.lanes.every((l) => l.clips.length === 0)).toBe(true);
  });
});

describe('SongSchema', () => {
  it('rejette un clip qui dépasse lengthBars', () => {
    const song = makeEmptySong(8, 'hard-techno');
    song.lanes[0].clips.push({ startBar: 7, lengthBars: 4, steps: Array(64).fill(false), velocities: Array(64).fill(0.8) });
    expect(SongSchema.safeParse(song).success).toBe(false);
  });
  it('rejette une région loop avec end <= start', () => {
    const song = makeEmptySong(8, 'hard-techno');
    song.loop = { start: 4, end: 4 };
    expect(SongSchema.safeParse(song).success).toBe(false);
  });
});

describe('clipFromPattern', () => {
  it('crée 4 clips drum + 1 clip lead depuis le pattern initial (16 pas → 1 mesure)', () => {
    const r = clipFromPattern(INITIAL_PATTERN, 0);
    expect(r.lanes).toHaveLength(4);
    expect(r.lanes[0].startBar).toBe(0);
    expect(r.lanes[0].lengthBars).toBe(1);
    expect(r.lanes[0].steps).toEqual(INITIAL_PATTERN.tracks[0].steps);
    expect(r.lead?.lengthBars).toBe(1);
  });
});
```

- [ ] **Step 2 : Lancer — vérifier l'échec**

Run: `wsl -e bash -lic 'cd ~/dev/sideseek && npm test -- song-schema.test'`
Expected: FAIL (module `./song-schema` introuvable).

- [ ] **Step 3 : Implémenter `src/shared/song-schema.ts`**

```ts
import { z } from 'zod';
import {
  STEPS_PER_BAR, DrumVoiceSchema, LeadVoiceSchema, ROLES,
  trackParamKeys, trackVoiceType, validateSynthParamKeys, LEAD_PARAM_KEYS, TRACK_VOICE_TYPES,
} from './schema';
import { parsePitch } from './scales';
import type { Pattern } from './schema';

const lenForBars = (bars: number) => bars * STEPS_PER_BAR;

export const ClipSchema = z
  .object({
    startBar: z.number().int().min(0),
    lengthBars: z.number().int().min(1),
    steps: z.array(z.boolean()),
    velocities: z.array(z.number().min(0).max(1)),
  })
  .superRefine((c, ctx) => {
    const n = lenForBars(c.lengthBars);
    if (c.steps.length !== n) ctx.addIssue({ code: z.ZodIssueCode.custom, message: `steps doit avoir ${n} cases` });
    if (c.velocities.length !== n) ctx.addIssue({ code: z.ZodIssueCode.custom, message: `velocities doit avoir ${n} cases` });
  });

export const LeadClipSchema = z
  .object({
    startBar: z.number().int().min(0),
    lengthBars: z.number().int().min(1),
    notes: z.array(z.array(z.string())),
    velocities: z.array(z.number().min(0).max(1)),
  })
  .superRefine((c, ctx) => {
    const n = lenForBars(c.lengthBars);
    if (c.notes.length !== n) ctx.addIssue({ code: z.ZodIssueCode.custom, message: `notes doit avoir ${n} cases` });
    if (c.velocities.length !== n) ctx.addIssue({ code: z.ZodIssueCode.custom, message: `velocities doit avoir ${n} cases` });
    for (const cell of c.notes)
      for (const pitch of cell)
        if (!parsePitch(pitch)) ctx.addIssue({ code: z.ZodIssueCode.custom, message: `hauteur invalide : "${pitch}"` });
  });

export const LaneSchema = DrumVoiceSchema.extend({ clips: z.array(ClipSchema) }).superRefine((l, ctx) => {
  if (l.voiceType != null && !(TRACK_VOICE_TYPES[l.role] as readonly string[]).includes(l.voiceType))
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: `voiceType "${l.voiceType}" invalide pour ${l.role}` });
  validateSynthParamKeys(ctx, l.synthParams, trackParamKeys(l.role, trackVoiceType(l)), l.role);
});

export const LeadLaneSchema = LeadVoiceSchema.extend({ clips: z.array(LeadClipSchema) }).superRefine((l, ctx) => {
  validateSynthParamKeys(ctx, l.synthParams, LEAD_PARAM_KEYS[l.voiceType], 'lead');
});

const MasterSchema = z.object({
  sidechainAmount: z.number().min(0).max(1),
  sidechainRelease: z.number().min(0).max(2000),
  reverbBus: z.object({ size: z.number().min(0).max(1), decay: z.number().min(0.1).max(30), mix: z.number().min(0).max(1) }),
  delayBus: z.object({ time: z.string(), feedback: z.number().min(0).max(1), mix: z.number().min(0).max(1) }),
  level: z.number().min(0).max(1),
});

export const SongSchema = z
  .object({
    bpm: z.number().min(60).max(250),
    swing: z.number().min(0).max(1),
    subGenre: z.string(),
    lengthBars: z.number().int().min(1).max(64).default(32),
    loop: z.object({ start: z.number().int().min(0), end: z.number().int().min(1) }).nullable().default(null),
    master: MasterSchema,
    lanes: z.tuple([LaneSchema, LaneSchema, LaneSchema, LaneSchema]),
    lead: LeadLaneSchema.nullable().default(null),
  })
  .superRefine((s, ctx) => {
    if (s.lanes.map((l) => l.role).join(',') !== ROLES.join(','))
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'lanes doivent être ordonnées kick, clap, hat, bass' });
    const checkClip = (startBar: number, lengthBars: number, path: (string | number)[]) => {
      if (startBar + lengthBars > s.lengthBars)
        ctx.addIssue({ code: z.ZodIssueCode.custom, path, message: 'clip hors des limites du morceau' });
    };
    s.lanes.forEach((lane, li) => lane.clips.forEach((c, ci) => checkClip(c.startBar, c.lengthBars, ['lanes', li, 'clips', ci])));
    s.lead?.clips.forEach((c, ci) => checkClip(c.startBar, c.lengthBars, ['lead', 'clips', ci]));
    if (s.loop) {
      if (s.loop.end <= s.loop.start) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['loop'], message: 'loop.end doit être > loop.start' });
      if (s.loop.end > s.lengthBars) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['loop'], message: 'loop hors des limites' });
    }
  });

export type Clip = z.infer<typeof ClipSchema>;
export type LeadClip = z.infer<typeof LeadClipSchema>;
export type Lane = z.infer<typeof LaneSchema>;
export type LeadLane = z.infer<typeof LeadLaneSchema>;
export type Song = z.infer<typeof SongSchema>;

export function makeEmptySong(numBars = 32, subGenre = 'hard-techno'): Song {
  const drumLane = (role: (typeof ROLES)[number]): Lane => ({
    role,
    synthParams: Object.fromEntries(trackParamKeys(role, trackVoiceType({ role })).map((k) => [k, 0.5])),
    level: 0.8,
    muted: false,
    filter: { type: 'off', cutoff: 1000, resonance: 0.2 },
    sends: { reverb: 0, delay: 0 },
    clips: [],
  });
  return {
    bpm: 150,
    swing: 0.26,
    subGenre,
    lengthBars: numBars,
    loop: null,
    master: {
      sidechainAmount: 0.7,
      sidechainRelease: 120,
      reverbBus: { size: 0.4, decay: 2.1, mix: 0.28 },
      delayBus: { time: '3/8', feedback: 0.45, mix: 0.3 },
      level: 0.78,
    },
    lanes: [drumLane('kick'), drumLane('clap'), drumLane('hat'), drumLane('bass')],
    lead: {
      key: { root: 'C', scale: 'minor' },
      voiceType: 'supersaw',
      synthParams: Object.fromEntries(LEAD_PARAM_KEYS.supersaw.map((k) => [k, 0.5])),
      level: 0.8,
      muted: false,
      filter: { type: 'lp', cutoff: 4000, resonance: 0.2 },
      sends: { reverb: 0.2, delay: 0.15 },
      legato: false,
      clips: [],
    },
  };
}

// Convertit le pattern courant en clips (un par voix), posés à `atBar`.
// Longueur du clip = numSteps / STEPS_PER_BAR (16 pas → 1 mesure, 32 → 2 mesures).
export function clipFromPattern(pattern: Pattern, atBar: number): { lanes: Clip[]; lead: LeadClip | null } {
  const lengthBars = pattern.numSteps / STEPS_PER_BAR;
  const lanes = pattern.tracks.map((t) => ({
    startBar: atBar,
    lengthBars,
    steps: [...t.steps],
    velocities: [...t.velocities],
  }));
  const lead = pattern.lead
    ? { startBar: atBar, lengthBars, notes: pattern.lead.notes.map((c) => [...c]), velocities: [...pattern.lead.velocities] }
    : null;
  return { lanes, lead };
}
```

- [ ] **Step 4 : Lancer — vérifier le succès**

Run: `wsl -e bash -lic 'cd ~/dev/sideseek && npm test -- song-schema.test'`
Expected: PASS.

- [ ] **Step 5 : Commit**

```bash
git add src/shared/song-schema.ts src/shared/song-schema.test.ts
git commit -m ":sparkles: schema — modèle Song/Lane/Clip + makeEmptySong/clipFromPattern (#4)"
```

---

## Task 3 : Scheduling — résolution clip → événements

But : fonctions pures qui, pour un pas absolu de la timeline, donnent les triggers drum + lead.

**Files:**
- Modify: `src/renderer/audio/scheduling.ts`
- Test: `src/renderer/audio/scheduling.test.ts` (existant — ajouter des describe)

- [ ] **Step 1 : Ajouter les tests song dans `scheduling.test.ts`**

Ajouter en bas du fichier :

```ts
import { songStepEvents, songLeadEventAt } from './scheduling';
import { makeEmptySong } from '../../shared/song-schema';

describe('songStepEvents', () => {
  it('ne déclenche rien hors d\'un clip', () => {
    const song = makeEmptySong(8, 'hard-techno');
    expect(songStepEvents(song, 0)).toEqual([]);
  });
  it('déclenche la voix sur un pas allumé du clip couvrant', () => {
    const song = makeEmptySong(8, 'hard-techno');
    // clip kick de 1 mesure à la mesure 2, pas 0 allumé
    const steps = Array(16).fill(false); steps[0] = true;
    song.lanes[0].clips.push({ startBar: 2, lengthBars: 1, steps, velocities: Array(16).fill(0.9) });
    // pas absolu de la mesure 2 = 2*16 = 32 → pas local 0
    const ev = songStepEvents(song, 32);
    expect(ev.map((e) => e.role)).toEqual(['kick']);
    expect(ev[0].velocity).toBeCloseTo(0.9);
    // pas absolu 33 (pas local 1, éteint) → rien
    expect(songStepEvents(song, 33)).toEqual([]);
  });
  it('respecte les frontières : juste après le clip, plus rien', () => {
    const song = makeEmptySong(8, 'hard-techno');
    const steps = Array(16).fill(true);
    song.lanes[0].clips.push({ startBar: 0, lengthBars: 1, steps, velocities: Array(16).fill(0.8) });
    expect(songStepEvents(song, 15).length).toBe(1); // dernier pas du clip
    expect(songStepEvents(song, 16).length).toBe(0); // mesure 1, hors clip
  });
});

describe('songLeadEventAt', () => {
  it('retourne null hors clip lead', () => {
    expect(songLeadEventAt(makeEmptySong(4, 'hard-techno'), 0)).toBeNull();
  });
  it('retourne les notes au bon pas absolu', () => {
    const song = makeEmptySong(4, 'hard-techno');
    const notes: string[][] = Array.from({ length: 16 }, () => []); notes[3] = ['C4', 'G4'];
    song.lead!.clips.push({ startBar: 1, lengthBars: 1, notes, velocities: Array(16).fill(0.7) });
    const ev = songLeadEventAt(song, 16 + 3); // mesure 1, pas local 3
    expect(ev?.notes).toEqual(['C4', 'G4']);
    expect(ev?.velocity).toBeCloseTo(0.7);
  });
});
```

- [ ] **Step 2 : Lancer — vérifier l'échec**

Run: `wsl -e bash -lic 'cd ~/dev/sideseek && npm test -- scheduling.test'`
Expected: FAIL (`songStepEvents`/`songLeadEventAt` non exportés).

- [ ] **Step 3 : Implémenter dans `scheduling.ts`**

Ajouter en bas, après les fonctions existantes :

```ts
import { STEPS_PER_BAR } from '../../shared/schema';
import type { Song, Clip, LeadClip } from '../../shared/song-schema';

// Clip d'une voix couvrant la mesure `bar` (clips supposés non chevauchants).
function clipAtBar<T extends { startBar: number; lengthBars: number }>(clips: T[], bar: number): T | undefined {
  return clips.find((c) => bar >= c.startBar && bar < c.startBar + c.lengthBars);
}

// Index de pas DANS le clip pour un pas absolu de la timeline.
function localStep(clip: { startBar: number }, absStep: number): number {
  return absStep - clip.startBar * STEPS_PER_BAR;
}

export function songStepEvents(song: Song, absStep: number): StepEvent[] {
  const bar = Math.floor(absStep / STEPS_PER_BAR);
  const events: StepEvent[] = [];
  song.lanes.forEach((lane, trackIndex) => {
    const clip = clipAtBar<Clip>(lane.clips, bar);
    if (!clip) return;
    const i = localStep(clip, absStep);
    if (clip.steps[i]) events.push({ role: lane.role, trackIndex, velocity: clip.velocities[i] ?? 0.8 });
  });
  return events;
}

export function songLeadEventAt(song: Song, absStep: number): LeadEvent | null {
  const lead = song.lead;
  if (!lead) return null;
  const bar = Math.floor(absStep / STEPS_PER_BAR);
  const clip = clipAtBar<LeadClip>(lead.clips, bar);
  if (!clip) return null;
  const i = localStep(clip, absStep);
  const notes = clip.notes[i];
  if (!notes || notes.length === 0) return null;
  return { notes, velocity: clip.velocities[i] ?? 0.8 };
  // Legato inter-clip hors scope SP1 (durée par défaut de la voix).
}
```

- [ ] **Step 4 : Lancer — vérifier le succès**

Run: `wsl -e bash -lic 'cd ~/dev/sideseek && npm test -- scheduling.test'`
Expected: PASS.

- [ ] **Step 5 : Commit**

```bash
git add src/renderer/audio/scheduling.ts src/renderer/audio/scheduling.test.ts
git commit -m ":sparkles: scheduling — songStepEvents/songLeadEventAt (résolution clip→pas) (#4)"
```

---

## Task 4 : Store arrangement (`song-store`)

**Files:**
- Create: `src/renderer/arrangement/song-store.ts`
- Test: `src/renderer/arrangement/song-store.test.ts`

- [ ] **Step 1 : Écrire les tests**

Create `src/renderer/arrangement/song-store.test.ts` :

```ts
import { describe, it, expect, beforeEach } from 'vitest';
import { useSongStore } from './song-store';
import { SongSchema } from '../../shared/song-schema';
import { INITIAL_PATTERN } from '../store/initial-pattern';

const reset = () => useSongStore.getState().reset();

describe('songStore', () => {
  beforeEach(reset);

  it('démarre sur un song valide à 32 mesures, sans clip', () => {
    const { song } = useSongStore.getState();
    expect(SongSchema.safeParse(song).success).toBe(true);
    expect(song.lanes.every((l) => l.clips.length === 0)).toBe(true);
  });

  it('addClipsFromPattern pose un clip par voix à la mesure donnée', () => {
    useSongStore.getState().addClipsFromPattern(INITIAL_PATTERN, 4);
    const { song } = useSongStore.getState();
    expect(song.lanes[0].clips).toHaveLength(1);
    expect(song.lanes[0].clips[0].startBar).toBe(4);
    expect(song.lanes[0].clips[0].steps).toEqual(INITIAL_PATTERN.tracks[0].steps);
    expect(song.lead?.clips[0].startBar).toBe(4);
    expect(SongSchema.safeParse(song).success).toBe(true);
  });

  it('moveClip déplace en snappant à la mesure et clampant aux limites', () => {
    useSongStore.getState().addClipsFromPattern(INITIAL_PATTERN, 0);
    useSongStore.getState().moveClip(0, 0, 10);
    expect(useSongStore.getState().song.lanes[0].clips[0].startBar).toBe(10);
    // clamp : au-delà de lengthBars - len
    useSongStore.getState().moveClip(0, 0, 999);
    expect(useSongStore.getState().song.lanes[0].clips[0].startBar).toBe(31); // 32 - 1
  });

  it('moveClip refuse un chevauchement (no-op)', () => {
    const st = useSongStore.getState();
    st.addClipsFromPattern(INITIAL_PATTERN, 0); // clip kick à 0 (len 1)
    // second clip kick à 2
    st.duplicateClip(0, 0); // copie posée à 1 (startBar+len)
    // tenter de ramener la copie (index 1) sur 0 → chevauche l'original
    const before = useSongStore.getState().song.lanes[0].clips[1].startBar;
    useSongStore.getState().moveClip(0, 1, 0);
    expect(useSongStore.getState().song.lanes[0].clips[1].startBar).toBe(before);
  });

  it('deleteClip retire le clip ciblé', () => {
    useSongStore.getState().addClipsFromPattern(INITIAL_PATTERN, 0);
    useSongStore.getState().deleteClip(0, 0);
    expect(useSongStore.getState().song.lanes[0].clips).toHaveLength(0);
  });

  it('toggleMute inverse muted sur la lane ciblée', () => {
    useSongStore.getState().toggleMute(1);
    expect(useSongStore.getState().song.lanes[1].muted).toBe(true);
  });
});
```

- [ ] **Step 2 : Lancer — vérifier l'échec**

Run: `wsl -e bash -lic 'cd ~/dev/sideseek && npm test -- song-store.test'`
Expected: FAIL (module absent).

- [ ] **Step 3 : Implémenter `src/renderer/arrangement/song-store.ts`**

```ts
import { create } from 'zustand';
import type { Song, Lane, Clip, LeadClip } from '../../shared/song-schema';
import { makeEmptySong, clipFromPattern } from '../../shared/song-schema';
import type { Pattern } from '../../shared/schema';

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

// Cible d'un clip : 0-3 = lanes drum, 'lead'.
type LaneRef = number | 'lead';

interface SongState {
  song: Song;
  playheadBar: number;
  selectedClip: { lane: LaneRef; index: number } | null;
  // Solo transient (hors persistance) : index 0-3 lanes + 4 = lead.
  soloed: boolean[];

  reset: () => void;
  loadSong: (s: Song) => void;
  addClipsFromPattern: (pattern: Pattern, atBar: number) => void;
  moveClip: (lane: LaneRef, index: number, toBar: number) => void;
  deleteClip: (lane: LaneRef, index: number) => void;
  duplicateClip: (lane: LaneRef, index: number) => void;
  selectClip: (lane: LaneRef, index: number) => void;
  setPlayheadBar: (bar: number) => void;
  setLoop: (loop: Song['loop']) => void;
  toggleMute: (lane: LaneRef) => void;
  toggleSolo: (lane: LaneRef) => void;
  setLevel: (lane: LaneRef, v: number) => void;
}

// Renvoie [clips, lengthBars] d'une lane (drum ou lead) + un setter immutable du tableau de clips.
function readClips(song: Song, lane: LaneRef): { startBar: number; lengthBars: number }[] {
  return lane === 'lead' ? (song.lead?.clips ?? []) : song.lanes[lane].clips;
}

function writeClips(song: Song, lane: LaneRef, clips: (Clip | LeadClip)[]): Song {
  if (lane === 'lead') {
    if (!song.lead) return song;
    return { ...song, lead: { ...song.lead, clips: clips as LeadClip[] } };
  }
  return { ...song, lanes: song.lanes.map((l, i) => (i === lane ? { ...l, clips: clips as Clip[] } : l)) as Song['lanes'] };
}

// Vrai si [startBar, startBar+len) chevauche un clip existant (en ignorant l'index `skip`).
function overlaps(clips: { startBar: number; lengthBars: number }[], startBar: number, len: number, skip: number): boolean {
  return clips.some((c, i) => i !== skip && startBar < c.startBar + c.lengthBars && c.startBar < startBar + len);
}

export const useSongStore = create<SongState>((set) => ({
  song: makeEmptySong(),
  playheadBar: 0,
  selectedClip: null,
  soloed: [false, false, false, false, false],

  reset: () => set({ song: makeEmptySong(), playheadBar: 0, selectedClip: null, soloed: [false, false, false, false, false] }),
  loadSong: (s) => set({ song: s, playheadBar: 0, selectedClip: null, soloed: [false, false, false, false, false] }),

  addClipsFromPattern: (pattern, atBar) =>
    set((s) => {
      const { lanes, lead } = clipFromPattern(pattern, atBar);
      let song = s.song;
      lanes.forEach((clip, i) => {
        if (overlaps(song.lanes[i].clips, clip.startBar, clip.lengthBars, -1)) return;
        song = writeClips(song, i, [...song.lanes[i].clips, clip]);
      });
      if (lead && song.lead && !overlaps(song.lead.clips, lead.startBar, lead.lengthBars, -1)) {
        song = writeClips(song, 'lead', [...song.lead.clips, lead]);
      }
      return { song };
    }),

  moveClip: (lane, index, toBar) =>
    set((s) => {
      const clips = readClips(s.song, lane);
      const clip = clips[index];
      if (!clip) return {};
      const snapped = clamp(Math.round(toBar), 0, s.song.lengthBars - clip.lengthBars);
      if (overlaps(clips, snapped, clip.lengthBars, index)) return {}; // chevauchement → no-op
      const next = clips.map((c, i) => (i === index ? { ...c, startBar: snapped } : c));
      return { song: writeClips(s.song, lane, next as (Clip | LeadClip)[]) };
    }),

  deleteClip: (lane, index) =>
    set((s) => ({
      song: writeClips(s.song, lane, readClips(s.song, lane).filter((_, i) => i !== index) as (Clip | LeadClip)[]),
      selectedClip: null,
    })),

  duplicateClip: (lane, index) =>
    set((s) => {
      const clips = readClips(s.song, lane) as (Clip | LeadClip)[];
      const clip = clips[index];
      if (!clip) return {};
      // Premier trou libre ≥ startBar+len pouvant accueillir le clip.
      for (let bar = clip.startBar + clip.lengthBars; bar + clip.lengthBars <= s.song.lengthBars; bar++) {
        if (!overlaps(clips, bar, clip.lengthBars, -1)) {
          const copy = { ...structuredClone(clip), startBar: bar };
          return { song: writeClips(s.song, lane, [...clips, copy]) };
        }
      }
      return {}; // pas de place
    }),

  selectClip: (lane, index) => set({ selectedClip: { lane, index } }),
  setPlayheadBar: (bar) => set({ playheadBar: bar }),
  setLoop: (loop) => set((s) => ({ song: { ...s.song, loop } })),

  toggleMute: (lane) =>
    set((s) =>
      lane === 'lead'
        ? s.song.lead ? { song: { ...s.song, lead: { ...s.song.lead, muted: !s.song.lead.muted } } } : {}
        : { song: { ...s.song, lanes: s.song.lanes.map((l, i) => (i === lane ? { ...l, muted: !l.muted } : l)) as Song['lanes'] } },
    ),

  toggleSolo: (lane) =>
    set((s) => {
      const idx = lane === 'lead' ? 4 : lane;
      return { soloed: s.soloed.map((v, i) => (i === idx ? !v : v)) };
    }),

  setLevel: (lane, v) =>
    set((s) =>
      lane === 'lead'
        ? s.song.lead ? { song: { ...s.song, lead: { ...s.song.lead, level: clamp(v, 0, 1) } } } : {}
        : { song: { ...s.song, lanes: s.song.lanes.map((l, i) => (i === lane ? { ...l, level: clamp(v, 0, 1) } : l)) as Song['lanes'] } },
    ),
}));
```

- [ ] **Step 4 : Lancer — vérifier le succès**

Run: `wsl -e bash -lic 'cd ~/dev/sideseek && npm test -- song-store.test'`
Expected: PASS.

- [ ] **Step 5 : Commit**

```bash
git add src/renderer/arrangement/song-store.ts src/renderer/arrangement/song-store.test.ts
git commit -m ":sparkles: arrangement — song-store (clips: ajout/déplacement/suppr/dup, mute/solo/level) (#4)"
```

---

## Task 5 : Moteur audio — `applySong` + `setMode`

But : jouer le song via le graphe existant, sans casser le mode sandbox.

**Files:**
- Modify: `src/renderer/audio/engine.ts`
- Test: `src/renderer/audio/engine.test.ts` (existant — ajouter un describe)

- [ ] **Step 1 : Ajouter un test `applySong`/`setMode`**

Dans `engine.test.ts`, ajouter (le harnais de mock `seqInstances` existe déjà en haut du fichier) :

```ts
describe('AudioEngine — mode arrangement', () => {
  beforeEach(() => { seqInstances.length = 0; });

  it('applySong en mode arrangement crée une séquence longue (lengthBars*16)', async () => {
    const { AudioEngine } = await import('./engine');
    const { makeEmptySong } = await import('../../shared/song-schema');
    const eng = new AudioEngine();
    eng.setMode('arrangement');
    const song = makeEmptySong(8, 'hard-techno');
    await eng.start();           // construit le graphe + lance le transport
    eng.applySong(song);
    const seq = seqInstances.at(-1);
    expect(seq.events).toHaveLength(8 * 16); // 128 pas absolus
  });
});
```

- [ ] **Step 2 : Lancer — vérifier l'échec**

Run: `wsl -e bash -lic 'cd ~/dev/sideseek && npm test -- engine.test'`
Expected: FAIL (`setMode`/`applySong` absents).

- [ ] **Step 3 : Implémenter dans `engine.ts`**

a) Ajouter les imports en tête :
```ts
import type { Song } from '../../shared/song-schema';
import { songStepEvents, songLeadEventAt } from './scheduling';
```

b) Ajouter des champs d'instance (près de `private pattern`) :
```ts
private mode: 'sandbox' | 'arrangement' = 'sandbox';
private song: Song | null = null;
```

c) Ajouter les méthodes (après `applyPattern`) :
```ts
setMode(mode: 'sandbox' | 'arrangement') {
  if (mode === this.mode) return;
  this.mode = mode;
  // Repart d'une séquence propre pour le nouveau mode.
  this.seq?.stop().dispose();
  this.seq = null;
  this.seqLength = 0;
  if (!this.built) return;
  if (mode === 'arrangement' && this.song) this.applySong(this.song);
  else if (mode === 'sandbox' && this.pattern) this.applyPattern(this.pattern);
}

applySong(song: Song) {
  this.song = song;
  const transport = Tone.getTransport();
  transport.bpm.value = song.bpm;
  transport.swing = song.swing;
  transport.swingSubdivision = '16n';
  if (!this.built || this.mode !== 'arrangement') return;

  // Sound-design par lane (hot-swap voiceType identique à applyPattern).
  song.lanes.forEach((lane, i) => {
    const vt = trackVoiceType(lane);
    if (vt !== this.trackVoiceTypes[i]) {
      this.voices[i].dispose();
      this.voices[i] = createVoice(lane.role, vt);
      this.voices[i].out.connect(this.filters[i]);
      this.trackVoiceTypes[i] = vt;
    }
    Object.entries(lane.synthParams).forEach(([k, v]) => this.voices[i].setParam(k, v));
    this.sendReverb[i].gain.value = lane.sends.reverb;
    this.sendDelay[i].gain.value = lane.sends.delay;
    const f = this.filters[i];
    if (lane.filter.type === 'off') f.frequency.value = 20000;
    else { f.type = lane.filter.type === 'hp' ? 'highpass' : 'lowpass'; f.frequency.value = lane.filter.cutoff; f.Q.value = lane.filter.resonance * 12; }
    this.trackGains[i].gain.value = lane.muted ? 0 : lane.level;
  });
  if (song.lead) {
    const l = song.lead;
    if (l.voiceType !== this.leadVoiceType) {
      this.leadVoice.dispose();
      this.leadVoice = createLeadVoice(l.voiceType);
      this.leadVoice.out.connect(this.leadFilter);
      this.leadVoiceType = l.voiceType;
    }
    Object.entries(l.synthParams).forEach(([k, v]) => this.leadVoice.setParam(k, v));
    this.leadSendReverb.gain.value = l.sends.reverb;
    this.leadSendDelay.gain.value = l.sends.delay;
    if (l.filter.type === 'off') this.leadFilter.frequency.value = 20000;
    else { this.leadFilter.type = l.filter.type === 'hp' ? 'highpass' : 'lowpass'; this.leadFilter.frequency.value = l.filter.cutoff; this.leadFilter.Q.value = l.filter.resonance * 12; }
    this.leadGain.gain.value = l.muted ? 0 : l.level;
  }

  // Bus FX + master (identique au mode sandbox).
  this.reverb.wet.value = song.master.reverbBus.mix;
  this.delay.feedback.value = song.master.delayBus.feedback;
  this.delay.wet.value = song.master.delayBus.mix;
  this.master.gain.value = song.master.level;
  const rb = song.master.reverbBus;
  if (rb.decay !== this.lastReverbDecay) { this.reverb.decay = rb.decay; this.lastReverbDecay = rb.decay; }
  if (rb.size !== this.lastReverbSize) { this.reverb.preDelay = rb.size * 0.1; this.lastReverbSize = rb.size; }
  const db = song.master.delayBus;
  if (db.time !== this.lastDelayTime) { this.delay.delayTime.value = db.time as unknown as number; this.lastDelayTime = db.time; }

  // Région bouclée (en mesures → '<n>m'); sinon boucle sur tout le morceau.
  const totalSteps = song.lengthBars * 16;
  if (song.loop) { transport.loop = true; transport.loopStart = `${song.loop.start}m`; transport.loopEnd = `${song.loop.end}m`; }
  else { transport.loop = true; transport.loopStart = 0; transport.loopEnd = `${song.lengthBars}m`; }

  // (Re)crée la séquence des pas absolus quand la longueur change.
  if (!this.seq || this.seqLength !== totalSteps) {
    this.seq?.stop().dispose();
    this.seqLength = totalSteps;
    const indices = Array.from({ length: totalSteps }, (_, i) => i);
    this.seq = new Tone.Sequence<number>(
      (time, absStep) => {
        const s = this.song!;
        for (const e of songStepEvents(s, absStep)) {
          this.voices[e.trackIndex].trigger(time, e.velocity);
          if (e.role === 'kick') this.applyDuck(time, s.master.sidechainAmount, s.master.sidechainRelease);
        }
        const leadEv = songLeadEventAt(s, absStep);
        if (leadEv) this.leadVoice.triggerChord(leadEv.notes, time, leadEv.velocity);
        this.onStep?.(absStep);
      },
      indices,
      '16n',
    ).start(0);
  }
}
```

d) Dans `start()`, après `ensureGraph()`, réappliquer selon le mode. Remplacer le corps actuel :
```ts
async start() {
  await this.ensureGraph();
  if (this.mode === 'arrangement' && this.song) this.applySong(this.song);
  else if (this.pattern) this.applyPattern(this.pattern);
  Tone.getTransport().start();
}
```

e) Dans `ensureGraph()`, le 1er build pousse le bon état :
```ts
if (justBuilt) {
  if (this.mode === 'arrangement' && this.song) this.applySong(this.song);
  else if (this.pattern) this.applyPattern(this.pattern);
}
```
(remplace la ligne `if (justBuilt && this.pattern) this.applyPattern(this.pattern);`).

> Note : `applyPattern` met `transport.loop`? Non. Pour ne pas hériter d'une boucle d'arrangement en repassant en sandbox, ajouter au début de `applyPattern`, après le bloc bpm/swing : `Tone.getTransport().loop = false;`.

- [ ] **Step 4 : Lancer — vérifier le succès (+ non-régression sandbox)**

Run: `wsl -e bash -lic 'cd ~/dev/sideseek && npm test -- engine.test'`
Expected: PASS (nouveaux tests + anciens).

- [ ] **Step 5 : Commit**

```bash
git add src/renderer/audio/engine.ts src/renderer/audio/engine.test.ts
git commit -m ":sparkles: engine — applySong + setMode (lecture séquencée, graphe partagé) (#4)"
```

---

## Task 6 : Persistance du song (rétro-compatible)

**Files:**
- Modify: `src/shared/project-schema.ts`
- Modify: `src/renderer/projects/client.ts` (type `Session`/`saveSession` — déjà typé via schema, vérifier)
- Modify: `src/renderer/projects/useProjectPersistence.ts`
- Test: `src/shared/project-schema.test.ts` (existant)

- [ ] **Step 1 : Tests de rétro-compat**

Ajouter dans `project-schema.test.ts` :
```ts
import { SessionSchema } from './project-schema';
import { makeEmptySong } from './song-schema';
import { INITIAL_PATTERN } from '../renderer/store/initial-pattern';

describe('SessionSchema — song optionnel', () => {
  it('accepte une session sans song (rétro-compat) → song null', () => {
    const r = SessionSchema.safeParse({ pattern: INITIAL_PATTERN, currentProject: null });
    expect(r.success).toBe(true);
    if (r.success) expect(r.data.song).toBeNull();
  });
  it('accepte une session avec song', () => {
    const r = SessionSchema.safeParse({ pattern: INITIAL_PATTERN, currentProject: null, song: makeEmptySong() });
    expect(r.success).toBe(true);
  });
});
```

- [ ] **Step 2 : Lancer — vérifier l'échec**

Run: `wsl -e bash -lic 'cd ~/dev/sideseek && npm test -- project-schema.test'`
Expected: FAIL (`song` non reconnu / `r.data.song` undefined).

- [ ] **Step 3 : Ajouter `song` aux schémas**

Dans `src/shared/project-schema.ts` :
```ts
import { SongSchema } from './song-schema';
// ...
export const ProjectSchema = ProjectMetaSchema.extend({
  pattern: PatternSchema,
  song: SongSchema.nullable().default(null),
});
export const SessionSchema = z.object({
  pattern: PatternSchema,
  currentProject: z.object({ id: z.string(), name: z.string() }).nullable(),
  song: SongSchema.nullable().default(null),
});
```

- [ ] **Step 4 : Brancher la persistance du song**

Dans `useProjectPersistence.ts` : suivre aussi le `song` du `useSongStore` et l'inclure dans `saveSession`. Remplacer le corps de l'effet pour s'abonner aux deux stores :

```ts
import { useSongStore } from '../arrangement/song-store';
// ... dans l'effet, après restoreSession() :
let lastPattern = usePatternStore.getState().pattern;
let lastSong = useSongStore.getState().song;
const schedule = () => {
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    void saveSession({
      pattern: usePatternStore.getState().pattern,
      song: useSongStore.getState().song,
      currentProject: useProjectStore.getState().currentProject,
    }).catch((e) => console.error('session:save', e));
  }, DEBOUNCE_MS);
};
const unsubP = usePatternStore.subscribe((s) => {
  if (s.pattern === lastPattern) return;
  lastPattern = s.pattern;
  if (consumeSuppressDirty()) return;
  useProjectStore.getState().markDirty();
  schedule();
});
const unsubS = useSongStore.subscribe((s) => {
  if (s.song === lastSong) return;
  lastSong = s.song;
  useProjectStore.getState().markDirty();
  schedule();
});
return () => { if (timer) clearTimeout(timer); unsubP(); unsubS(); };
```

> `restoreSession()` (dans `projects/actions.ts`) doit charger `session.song` dans `useSongStore.loadSong` si présent. Ajouter dans la fonction `restoreSession` après le chargement du pattern : `if (session.song) useSongStore.getState().loadSong(session.song);` (importer `useSongStore`). Vérifier le code existant de `actions.ts` et insérer au bon endroit (sous le `loadPattern`).

- [ ] **Step 5 : Lancer les tests + typecheck**

Run: `wsl -e bash -lic 'cd ~/dev/sideseek && npm test -- project-schema.test && npm run typecheck'`
Expected: PASS.

- [ ] **Step 6 : Commit**

```bash
git add src/shared/project-schema.ts src/renderer/projects/useProjectPersistence.ts src/renderer/projects/actions.ts
git commit -m ":sparkles: persistance — song optionnel dans Session/Project (rétro-compatible) (#4)"
```

---

## Task 7 : `ui-store` (onglet vue) + couleur `AMBER`

**Files:**
- Create: `src/renderer/store/ui-store.ts`
- Modify: `src/renderer/theme.ts`
- Test: `src/renderer/store/ui-store.test.ts`

- [ ] **Step 1 : Test du ui-store**

Create `src/renderer/store/ui-store.test.ts` :
```ts
import { describe, it, expect, beforeEach } from 'vitest';
import { useUiStore } from './ui-store';

describe('uiStore', () => {
  beforeEach(() => useUiStore.setState({ view: 'sandbox' }));
  it('démarre sur la vue sandbox', () => {
    expect(useUiStore.getState().view).toBe('sandbox');
  });
  it('setView bascule la vue', () => {
    useUiStore.getState().setView('arrangement');
    expect(useUiStore.getState().view).toBe('arrangement');
  });
});
```

- [ ] **Step 2 : Lancer — vérifier l'échec**

Run: `wsl -e bash -lic 'cd ~/dev/sideseek && npm test -- ui-store.test'`
Expected: FAIL.

- [ ] **Step 3 : Implémenter**

`src/renderer/store/ui-store.ts` :
```ts
import { create } from 'zustand';

export type AppView = 'sandbox' | 'arrangement';

interface UiState {
  view: AppView;
  setView: (v: AppView) => void;
}

export const useUiStore = create<UiState>((set) => ({
  view: 'sandbox',
  setView: (view) => set({ view }),
}));
```

`src/renderer/theme.ts` — ajouter :
```ts
export const AMBER = '#f4c542';
```

- [ ] **Step 4 : Lancer — vérifier le succès**

Run: `wsl -e bash -lic 'cd ~/dev/sideseek && npm test -- ui-store.test'`
Expected: PASS.

- [ ] **Step 5 : Commit**

```bash
git add src/renderer/store/ui-store.ts src/renderer/store/ui-store.test.ts src/renderer/theme.ts
git commit -m ":sparkles: ui-store — onglet de vue (sandbox/arrangement) + couleur AMBER (#4)"
```

---

## Task 8 : Primitives Arrangement — `ClipWave` + `Clip`

But : porter les visuels de clip de `timeline.jsx`, mais avec une forme d'onde **dérivée des steps réels** du clip (déterministe, pas d'aléatoire).

**Files:**
- Create: `src/renderer/arrangement/clip-wave.ts` (génération des hauteurs, pur → testable)
- Create: `src/renderer/arrangement/Clip.tsx`
- Test: `src/renderer/arrangement/clip-wave.test.ts`

- [ ] **Step 1 : Test de `clipHeights`**

Create `src/renderer/arrangement/clip-wave.test.ts` :
```ts
import { describe, it, expect } from 'vitest';
import { clipHeights } from './clip-wave';

describe('clipHeights', () => {
  it('produit une hauteur par pas (n = steps.length)', () => {
    const steps = [true, false, true, false];
    const h = clipHeights(steps, [0.9, 0, 0.5, 0]);
    expect(h).toHaveLength(4);
  });
  it('pas allumé → hauteur ∝ vélocité ; pas éteint → minimum', () => {
    const h = clipHeights([true, false], [1, 0]);
    expect(h[0]).toBeGreaterThan(h[1]);
    expect(h[1]).toBeGreaterThanOrEqual(0.06);
    expect(h[0]).toBeLessThanOrEqual(1);
  });
});
```

- [ ] **Step 2 : Lancer — vérifier l'échec**

Run: `wsl -e bash -lic 'cd ~/dev/sideseek && npm test -- clip-wave.test'`
Expected: FAIL.

- [ ] **Step 3 : Implémenter `clip-wave.ts`**

```ts
// Hauteurs de barres d'un clip, dérivées DÉTERMINISTIQUEMENT du contenu (steps + vélocités).
// Un pas allumé monte à sa vélocité ; un pas éteint reste au plancher visuel.
export function clipHeights(steps: boolean[], velocities: number[]): number[] {
  return steps.map((on, i) => {
    const v = on ? 0.35 + (velocities[i] ?? 0.8) * 0.65 : 0.08;
    return Math.max(0.06, Math.min(1, v));
  });
}

// Variante pour un clip lead : hauteur ∝ nombre de notes + vélocité.
export function leadClipHeights(notes: string[][], velocities: number[]): number[] {
  return notes.map((cell, i) => {
    const v = cell.length ? 0.3 + (velocities[i] ?? 0.8) * 0.6 : 0.08;
    return Math.max(0.06, Math.min(1, v));
  });
}
```

- [ ] **Step 4 : Vérifier le succès**

Run: `wsl -e bash -lic 'cd ~/dev/sideseek && npm test -- clip-wave.test'`
Expected: PASS.

- [ ] **Step 5 : Implémenter `Clip.tsx`**

Porter le composant `Clip` + `ClipWave` de `.design-handoff/.../timeline.jsx` (lignes 56-107) en TS, en remplaçant `genHeights(...)` par `clipHeights(clip.steps, clip.velocities)`. Le composant prend `{ clip, color, barW, rowH, selected, dim, onMouseDown }`. Conserver classes/styles Tailwind à l'identique (étiquette = `clip.label` → en SP1, dériver le label de la longueur, ex. `${clip.lengthBars}m`). `left = clip.startBar*barW`, `width = clip.lengthBars*barW - 4`.

```tsx
import { clipHeights } from './clip-wave';
import type { Clip as ClipModel } from '../../shared/song-schema';

const BAR_W = 76, ROW_H = 66;

function ClipWave({ color, heights, center }: { color: string; heights: number[]; center: boolean }) {
  return (
    <div className={'flex items-stretch gap-[1.5px] w-full h-full ' + (center ? 'items-center' : 'items-end')}>
      {heights.map((h, i) => (
        <div key={i} className="flex-1 min-w-0 rounded-[1px]"
          style={{ height: center ? `${h * 78}%` : `${h * 92}%`, alignSelf: center ? 'center' : 'flex-end', background: color, opacity: 0.32 + h * 0.5 }} />
      ))}
    </div>
  );
}

export function Clip({ clip, color, selected, dim, label, center = false, onMouseDown }: {
  clip: ClipModel; color: string; selected?: boolean; dim?: boolean; label: string; center?: boolean;
  onMouseDown?: (e: React.MouseEvent) => void;
}) {
  const left = clip.startBar * BAR_W;
  const width = clip.lengthBars * BAR_W;
  return (
    <div onMouseDown={onMouseDown}
      className="absolute top-[5px] rounded-[6px] overflow-hidden cursor-pointer group/clip transition-shadow"
      style={{ left, width: width - 4, height: ROW_H - 14, background: `${color}1f`, border: `1px solid ${color}66`,
        boxShadow: selected ? `0 0 0 1.5px ${color}, 0 4px 14px ${color}33` : 'none', opacity: dim ? 0.5 : 1 }}
      title={label}>
      <div className="absolute left-0 top-0 bottom-0 w-[3px]" style={{ background: color, boxShadow: `0 0 6px ${color}aa` }} />
      <div className="absolute top-0 left-0 right-0 h-[15px] flex items-center gap-1 pl-2 pr-1.5" style={{ background: `linear-gradient(${color}26, ${color}05)` }}>
        <span className="font-mono text-[9px] tracking-wide truncate" style={{ color }}>{label}</span>
      </div>
      <div className="absolute left-[5px] right-[3px] bottom-[3px] top-[16px]">
        <ClipWave color={color} heights={clipHeights(clip.steps, clip.velocities)} center={center} />
      </div>
    </div>
  );
}
```

- [ ] **Step 6 : Typecheck + commit**

Run: `wsl -e bash -lic 'cd ~/dev/sideseek && npm run typecheck'`
Expected: PASS.
```bash
git add src/renderer/arrangement/clip-wave.ts src/renderer/arrangement/clip-wave.test.ts src/renderer/arrangement/Clip.tsx
git commit -m ":sparkles: arrangement — Clip + forme d'onde déterministe (depuis les steps) (#4)"
```

---

## Task 9 : Vue Arrangement (Ruler, Lane, TrackHeader, Toolbar, StatusBar, ArrangementView)

But : assembler la vue complète, branchée sur `useSongStore`. Port fidèle de la maquette à **5 lanes**.

**Files:**
- Create: `src/renderer/arrangement/Ruler.tsx`, `Lane.tsx`, `TrackHeader.tsx`, `ArrangeToolbar.tsx`, `StatusBar.tsx`, `ArrangementView.tsx`
- Create: `src/renderer/arrangement/lanes.ts` (descripteur des 5 lanes : libellé, couleur)

- [ ] **Step 1 : Descripteur de lanes**

`src/renderer/arrangement/lanes.ts` :
```ts
import { ACID, MAGENTA } from '../theme';
import type { Role } from '../../shared/schema';

export type LaneRef = number | 'lead';
export interface LaneMeta { ref: LaneRef; name: string; inst: string; color: string; }

// 5 lanes en SP1 : 4 drum (ordre kick/clap/hat/bass) + lead.
export const LANES: LaneMeta[] = [
  { ref: 0, name: 'KICK', inst: '909', color: MAGENTA },
  { ref: 1, name: 'CLAP', inst: 'analog', color: ACID },
  { ref: 2, name: 'HATS', inst: 'closed 16e', color: ACID },
  { ref: 3, name: 'BASS', inst: 'sub', color: ACID },
  { ref: 'lead', name: 'LEAD', inst: 'supersaw', color: MAGENTA },
];

export const roleColor = (_role: Role) => ACID;
```

- [ ] **Step 2 : Porter les composants statiques**

Porter depuis `.design-handoff/.../Écran 7 - Timeline.html` :
- `Ruler.tsx` — fonction `Ruler` (HTML lignes 235-257), `BARS` = `song.lengthBars`, region loop depuis `song.loop`.
- `Lane.tsx` — `Lane` (lignes 219-232) : lignes de mesure + surbrillance loop + `clips.map(...)` rend `<Clip>` (label = `${clip.lengthBars}m`, `center` = true pour la lane lead/bass). `onMouseDown` sur un clip → `selectClip` puis drag (voir Step 3).
- `TrackHeader.tsx` — `TrackHeader` (lignes 189-216) : nom/inst/couleur depuis `LANES`, `level`/`muted` depuis le store, boutons M/S branchés sur `toggleMute`/`toggleSolo`, `VuMeter` importé de `../components/primitives`.
- `ArrangeToolbar.tsx` — `ArrangeToolbar` (lignes 147-185) : bouton **« Envoyer la boucle »** (appelle `addClipsFromPattern(usePatternStore.getState().pattern, playheadBar)`), région loop, longueur projet. Outils crayon/ciseaux/main **présents mais `disabled`** (activés en SP3). Zoom/snap visuels.
- `StatusBar.tsx` — `StatusBar` (lignes 293-307) : compte lanes/clips depuis le store, clip sélectionné.

Conserver les constantes de grille (`BAR_W=76`, `ROW_H=66`, `RULER_H=38`, `HEADER_W=232`) et les classes Tailwind à l'identique. Couleurs via `ACID`/`MAGENTA`/`AMBER` de `theme.ts`.

- [ ] **Step 3 : `ArrangementView.tsx` (assemblage + scroll + playhead + drag)**

Porter `Arrangement` (HTML lignes 260-290) : grille `gridTemplateColumns: ${HEADER_W}px ${TL_W}px`, en-têtes collants, règle collante, playhead à `HEADER_W + playheadBar*BAR_W`. Le playhead lit `useSongStore(s => s.playheadBar)` (mis à jour par `onStep`, voir Task 10). Drag d'un clip : sur `mousedown`, capter `mousemove` (delta px → delta mesures = `Math.round(dx / BAR_W)`), au `mouseup` appeler `moveClip(lane, index, newBar)`. Snap mesure géré par le store.

Structure :
```tsx
export default function ArrangementView() {
  const song = useSongStore((s) => s.song);
  // ... toolbar + zone scrollable (Ruler + LANES.map(TrackHeader+Lane)) + StatusBar
}
```

- [ ] **Step 4 : Typecheck**

Run: `wsl -e bash -lic 'cd ~/dev/sideseek && npm run typecheck'`
Expected: PASS.

- [ ] **Step 5 : Commit**

```bash
git add src/renderer/arrangement/
git commit -m ":sparkles: arrangement — vue complète (règle, lanes, en-têtes, toolbar, playhead, drag) (#4)"
```

---

## Task 10 : Intégration — onglets TopBar, switch de vue, routage transport

**Files:**
- Modify: `src/renderer/components/TopBar.tsx`
- Modify: `src/renderer/App.tsx`
- Modify: `src/renderer/audio/useAudioEngine.ts`
- Test: `src/renderer/components/TopBar.test.tsx` (existant — ajouter un cas)

- [ ] **Step 1 : Onglets dans la TopBar**

Ajouter, après le bloc logo/projet, un groupe d'onglets (port des `<button>` HTML lignes 92-96) branché sur `useUiStore` :
```tsx
const view = useUiStore((s) => s.view);
const setView = useUiStore((s) => s.setView);
// ... rendu :
<div className="flex items-center gap-1 font-mono text-[11px]">
  <button onClick={() => setView('sandbox')} className={tabCls(view === 'sandbox')}>Sandbox</button>
  <button onClick={() => setView('arrangement')} className={tabCls(view === 'arrangement')}>Arrangement</button>
  <button disabled className="px-3 h-7 rounded-md text-muted/40 cursor-not-allowed">Mixage</button>
</div>
```
avec `const tabCls = (active: boolean) => active ? 'px-3 h-7 rounded-md bg-elevated text-acid border border-acid/30' : 'px-3 h-7 rounded-md text-muted hover:text-txt hover:bg-elevated transition';`.

- [ ] **Step 2 : Switch de vue dans `App.tsx`**

```tsx
const view = useUiStore((s) => s.view);
// dans le rendu, remplacer le bloc colonnes par :
{view === 'sandbox' ? (
  <div className="flex flex-1 min-h-0"> {/* …3 colonnes actuelles… */} </div>
) : (
  <div className="flex-1 min-h-0"><ArrangementView /></div>
)}
```

- [ ] **Step 3 : Routage moteur (mode + playhead song)**

Dans `useAudioEngine.ts` :
- s'abonner à `useUiStore` : sur changement de `view`, appeler `engine.setMode(view === 'arrangement' ? 'arrangement' : 'sandbox')`.
- s'abonner à `useSongStore` : sur changement de `song`, appeler `engine.applySong(song)`.
- `setOnStep` : router selon le mode — en sandbox `setCurrentStep(i)` (pattern-store), en arrangement `setPlayheadBar(Math.floor(i/16))` (song-store). Le plus simple : l'engine reçoit deux callbacks, ou `onStep` lit `useUiStore.getState().view`. Implémenter :
```ts
engine.setOnStep((i) => {
  if (useUiStore.getState().view === 'arrangement') useSongStore.getState().setPlayheadBar(Math.floor(i / 16));
  else usePatternStore.getState().setCurrentStep(i);
});
// abonnements
const unsubView = useUiStore.subscribe((s) => engine.setMode(s.view === 'arrangement' ? 'arrangement' : 'sandbox'));
const unsubSong = useSongStore.subscribe((s) => { if (s.song !== lastSong) { lastSong = s.song; engine.applySong(s.song); } });
```
(ajouter `let lastSong = useSongStore.getState().song;` et `engine.applySong(lastSong)` à l'init ; nettoyer les unsub au cleanup).

- [ ] **Step 4 : Test TopBar (onglet bascule la vue)**

Ajouter dans `TopBar.test.tsx` un cas qui rend la TopBar, clique sur « Arrangement » et vérifie `useUiStore.getState().view === 'arrangement'`. Suivre le style des tests existants du fichier (render + fireEvent).

- [ ] **Step 5 : Tests + typecheck (suite complète)**

Run: `wsl -e bash -lic 'cd ~/dev/sideseek && npm test && npm run typecheck'`
Expected: PASS (toute la suite).

- [ ] **Step 6 : Commit**

```bash
git add src/renderer/components/TopBar.tsx src/renderer/components/TopBar.test.tsx src/renderer/App.tsx src/renderer/audio/useAudioEngine.ts
git commit -m ":sparkles: shell — onglets Sandbox/Arrangement + routage moteur & playhead (#4)"
```

---

## Task 11 : Validation navigateur (chrome-devtools)

**Files:** aucun (validation manuelle assistée).

- [ ] **Step 1 : Lancer le dev server**

Run (background): `wsl -e bash -lic 'cd ~/dev/sideseek && npm run dev'`
Attendre que Vite serve `http://localhost:5173`.

- [ ] **Step 2 : Ouvrir l'onglet Arrangement**

`chrome-devtools` : `new_page` → `http://localhost:5173` ; cliquer l'onglet « Arrangement » ; `take_screenshot`. Vérifier visuellement : règle 32 mesures, 5 en-têtes de lane, playhead, barre d'état.

- [ ] **Step 3 : Vérifier la console**

`list_console_messages` : seules les erreurs attendues hors Electron sont tolérées (`bridge … indisponible`, warning AudioContext, `404 favicon.ico`). Aucune autre erreur.

- [ ] **Step 4 : Assertions DOM + interaction**

`evaluate_script` : cliquer « Envoyer la boucle » → vérifier qu'un clip apparaît par lane (5 clips), largeur clip = `lengthBars*76 - 4`px. Drag d'un clip (mouse events) → après un `requestAnimationFrame`, relire `startBar` via le DOM/position. Cliquer Play → le playhead avance (position change).

- [ ] **Step 5 : Commit (si ajustements)**

```bash
git add -A
git commit -m ":bug: arrangement — ajustements post-validation navigateur (#4)"
```

---

## Self-review (couverture spec)

- **Modèle Song/Lane/Clip** → Tasks 1-2. **Refacto additive DrumVoice** → Task 1. ✔
- **Lecture séquencée** → Tasks 3 (résolution) + 5 (engine). ✔
- **Coexistence/onglets** → Tasks 7 (ui-store) + 10 (TopBar/App/engine). ✔
- **Édition créer/bouger/supprimer/dupliquer** → Task 4 (store) + Task 9 (drag UI) + Task 9 toolbar (« Envoyer la boucle »). ✔
- **Persistance rétro-compatible** → Task 6. ✔
- **UI fidèle maquette 5 lanes** → Tasks 8-9. **AMBER** → Task 7. ✔
- **Tests Vitest + validation navigateur** → chaque task + Task 11. ✔

## Notes d'exécution

- Après Task 1, **ne pas avancer** si le typecheck n'est pas vert : la refacto doit être strictement additive.
- Les ports UI (Tasks 8-9) s'appuient sur les fichiers `.design-handoff/` (sur disque, gitignorés). Garder le bundle pendant l'implémentation ; il sera supprimé en fin de SP1.
- DnB (32 pas) : `clipFromPattern` produit des clips de 2 mesures — cohérent, déjà couvert par le schéma.
