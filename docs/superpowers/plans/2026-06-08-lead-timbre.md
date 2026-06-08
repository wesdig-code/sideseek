# Lead Timbre (sélecteur de voix) — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Donner au lead un *type de voix* (timbre) choisissable — `supersaw` (l'actuel, adouci), `fmPiano` (Rhodes/EP), `soft` (nappe triangle) — chacun avec ses propres réglages, là où il n'y avait qu'un supersaw figé et strident.

**Architecture:** On ajoute un champ `voiceType` au lead (schéma partagé + presets), avec une table `LEAD_PARAM_KEYS` désormais indexée par timbre (calque exact du pattern drum `SYNTH_PARAM_KEYS[role]`). `createLeadVoice(voiceType)` construit le bon moteur Tone.js ; l'AudioEngine hot-swap la voix quand le timbre change. Un sélecteur « Voix » dans le panneau Mélodie pilote le tout ; le snapshot tuteur expose le timbre courant.

**Tech Stack:** TypeScript, Zod (schémas partagés), Zustand (store), Tone.js (synthés, mocké dans les tests), React + Tailwind (UI), Vitest (tests).

**Convention de commit du repo :** messages en français préfixés d'un gitmoji shortcode (ex. `:sparkles: …`, `:recycle: …`, `:white_check_mark: …`). Branche de travail : `feat/lead-timbre` (déjà créée, le spec y est commité).

**Commandes (depuis WSL, shell zsh) :** `cd ~/dev/sideseek && npm run typecheck` · `npm test`. Depuis un process Windows : `wsl -e bash -lic 'cd ~/dev/sideseek && npm <cmd>'`. Lancer un seul fichier de test : `npm test -- src/chemin/fichier.test.ts`.

---

## File Structure

| Fichier | Création/Modif | Responsabilité |
|---|---|---|
| `src/shared/schema.ts` | Modif | `LEAD_VOICE_TYPES`, `LeadVoiceType`, `LEAD_PARAM_KEYS` (Record par timbre), `voiceType` sur `LeadTrackSchema`, `makeEmptyLead`. |
| `src/shared/preset-schema.ts` | Modif | `voiceType` sur `LeadVoiceSoundSchema` + validation par timbre. |
| `src/renderer/audio/voices.ts` | Modif | `createLeadVoice(voiceType)` → 3 moteurs (supersaw adouci / fmPiano / soft). |
| `src/renderer/audio/voices.test.ts` | Création | Teste que chaque timbre construit le bon moteur et route ses params. |
| `src/renderer/audio/engine.ts` | Modif | Hot-swap de la voix lead au changement de `voiceType`. |
| `src/renderer/audio/engine.test.ts` | Modif | Mock `FMSynth` + test du hot-swap (dispose + recréation). |
| `src/renderer/store/pattern-store.ts` | Modif | Action `setLeadVoiceType` ; `applyLeadSound` pose `voiceType`. |
| `src/renderer/store/pattern-store.test.ts` | Modif | Tests `setLeadVoiceType` + `applyLeadSound`. |
| `src/renderer/components/MelodyEditor.tsx` | Modif | Sélecteur « Voix » + grille de knobs par timbre + labels/hints étendus. |
| `src/renderer/tutor/snapshot.ts` | Modif | Le résumé lead inclut `voiceType`. |
| `src/renderer/tutor/snapshot.test.ts` | Modif | Assertion `voiceType` dans le snapshot. |
| `src/shared/schema.test.ts` | Modif | Adapter l'assertion `LEAD_PARAM_KEYS` (tuple → Record). |

**Tâches dépendantes dans l'ordre :** Task 1 (schéma, débloque tout) → Task 2 (voices) → Task 3 (store) → Task 4 (engine swap) → Task 5 (UI) → Task 6 (snapshot). Chaque tâche laisse `typecheck` + `test` au vert.

---

## Task 1 : Modèle de données — `voiceType` + `LEAD_PARAM_KEYS` par timbre

**Files:**
- Modify: `src/shared/schema.ts:14` (LEAD_PARAM_KEYS), `:70-98` (LeadTrackSchema), `:147-158` (makeEmptyLead)
- Modify: `src/shared/preset-schema.ts:2` (import), `:32-45` (LeadVoiceSoundSchema)
- Modify: `src/shared/schema.test.ts:80` (assertion à adapter)
- Modify: `src/renderer/components/MelodyEditor.tsx:135` (fix de compilation minimal)
- Test: `src/shared/schema.test.ts`, `src/shared/preset-schema.test.ts`

- [ ] **Step 1: Écrire les tests qui échouent (schema.test.ts)**

Dans `src/shared/schema.test.ts`, remplacer l'assertion existante de la ligne 80 et ajouter des cas par timbre. D'abord, remplacer la ligne 80 :

```ts
    expect(Object.keys(base.synthParams).sort()).toEqual([...LEAD_PARAM_KEYS.supersaw].sort());
```

Puis, dans le `describe('LeadTrackSchema', …)`, ajouter ces tests :

```ts
  it('makeEmptyLead a un voiceType supersaw par défaut', () => {
    expect(base.voiceType).toBe('supersaw');
  });

  it('applique voiceType supersaw par défaut quand absent (rétro-compat)', () => {
    const { voiceType, ...withoutType } = base;
    const parsed = LeadTrackSchema.parse(withoutType);
    expect(parsed.voiceType).toBe('supersaw');
  });

  it('accepte un lead fmPiano avec ses clés de params', () => {
    const fm = {
      ...base,
      voiceType: 'fmPiano' as const,
      synthParams: { cutoff: 0.5, brightness: 0.5, bell: 0.5, release: 0.5 },
    };
    expect(LeadTrackSchema.safeParse(fm).success).toBe(true);
  });

  it('rejette des clés supersaw sur un lead fmPiano', () => {
    const bad = {
      ...base,
      voiceType: 'fmPiano' as const,
      synthParams: { cutoff: 0.5, reso: 0.5, detune: 0.5, release: 0.5 },
    };
    expect(LeadTrackSchema.safeParse(bad).success).toBe(false);
  });
```

- [ ] **Step 2: Lancer les tests, vérifier l'échec**

Run: `npm test -- src/shared/schema.test.ts`
Expected: FAIL — `LEAD_PARAM_KEYS.supersaw` est `undefined` (LEAD_PARAM_KEYS est encore un tuple), et `base.voiceType` n'existe pas.

- [ ] **Step 3: Implémenter dans `schema.ts`**

Remplacer la ligne 14 :

```ts
export const LEAD_VOICE_TYPES = ['supersaw', 'fmPiano', 'soft'] as const;
export type LeadVoiceType = (typeof LEAD_VOICE_TYPES)[number];

export const LEAD_PARAM_KEYS = {
  supersaw: ['cutoff', 'reso', 'detune', 'release'],
  fmPiano: ['cutoff', 'brightness', 'bell', 'release'],
  soft: ['cutoff', 'reso', 'attack', 'release'],
} as const satisfies Record<LeadVoiceType, readonly string[]>;
```

Dans `LeadTrackSchema` (objet, après `key:` ~ligne 75), ajouter le champ :

```ts
    voiceType: z.enum(LEAD_VOICE_TYPES).default('supersaw'),
```

Dans le `superRefine` de `LeadTrackSchema`, remplacer la ligne 97 :

```ts
    validateSynthParamKeys(ctx, l.synthParams, LEAD_PARAM_KEYS[l.voiceType], 'lead');
```

Dans `makeEmptyLead`, remplacer la ligne 152 et ajouter `voiceType` :

```ts
    voiceType: 'supersaw',
    synthParams: Object.fromEntries(LEAD_PARAM_KEYS.supersaw.map((k) => [k, 0.5])),
```

- [ ] **Step 4: Implémenter dans `preset-schema.ts`**

Ligne 2, ajouter `LEAD_VOICE_TYPES` à l'import :

```ts
import { ROLES, SYNTH_PARAM_KEYS, LEAD_PARAM_KEYS, LEAD_VOICE_TYPES, PatternSchema, validateSynthParamKeys } from './schema';
```

Dans `LeadVoiceSoundSchema` (objet, ~ligne 33), ajouter le champ `voiceType` :

```ts
    voiceType: z.enum(LEAD_VOICE_TYPES).default('supersaw'),
```

Remplacer le `superRefine` (ligne 44) :

```ts
    validateSynthParamKeys(ctx, v.synthParams, LEAD_PARAM_KEYS[v.voiceType], 'lead');
```

- [ ] **Step 5: Fix de compilation minimal dans `MelodyEditor.tsx`**

Ligne 135, remplacer le `.map` sur le tuple par un accès indexé (le vrai sélecteur arrive en Task 5) :

```tsx
          {LEAD_PARAM_KEYS[lead.voiceType].map((key) => (
```

- [ ] **Step 6: Lancer typecheck + tests, vérifier le vert**

Run: `npm run typecheck && npm test -- src/shared/schema.test.ts src/shared/preset-schema.test.ts`
Expected: PASS. Les fixtures existantes de `preset-schema.test.ts` (`leadVoice` sans `voiceType`) et `apply.test.ts` restent valides grâce à `.default('supersaw')` (leurs clés `synthParams` = `{cutoff,reso,detune,release}` = clés supersaw).

- [ ] **Step 7: Commit**

```bash
wsl -e bash -lic 'cd ~/dev/sideseek && git add src/shared/schema.ts src/shared/preset-schema.ts src/shared/schema.test.ts src/renderer/components/MelodyEditor.tsx && git commit -m ":sparkles: lead — voiceType + LEAD_PARAM_KEYS par timbre (schéma)"'
```

---

## Task 2 : Moteurs de synthèse — `createLeadVoice(voiceType)`

**Files:**
- Modify: `src/renderer/audio/voices.ts:1-2` (imports), `:145-168` (createLeadVoice)
- Modify: `src/renderer/audio/engine.ts:93` (passe `'supersaw'` au build)
- Create: `src/renderer/audio/voices.test.ts`

- [ ] **Step 1: Écrire le test qui échoue (nouveau `voices.test.ts`)**

```ts
import { describe, it, expect, vi, beforeEach } from 'vitest';

const polyInstances: any[] = [];
vi.mock('tone', () => {
  class Filter {
    connect = vi.fn().mockReturnThis(); dispose = vi.fn();
    frequency = { value: 0 }; Q = { value: 0 }; type = 'lowpass';
  }
  class Synth {}
  class FMSynth {}
  class PolySynth {
    connect = vi.fn().mockReturnThis(); dispose = vi.fn(); set = vi.fn();
    triggerAttackRelease = vi.fn();
    voiceClass: any;
    constructor(voiceClass: any, _opts?: any) { this.voiceClass = voiceClass; polyInstances.push(this); }
  }
  return { Filter, Synth, FMSynth, PolySynth, Distortion: class {}, MembraneSynth: class {}, NoiseSynth: class {}, MonoSynth: class {}, Panner: class {} };
});

import { createLeadVoice } from './voices';

beforeEach(() => { polyInstances.length = 0; });

describe('createLeadVoice', () => {
  it('supersaw construit un PolySynth(Synth)', async () => {
    const Tone = await import('tone');
    createLeadVoice('supersaw');
    expect(polyInstances.at(-1).voiceClass).toBe((Tone as any).Synth);
  });

  it('fmPiano construit un PolySynth(FMSynth)', async () => {
    const Tone = await import('tone');
    createLeadVoice('fmPiano');
    expect(polyInstances.at(-1).voiceClass).toBe((Tone as any).FMSynth);
  });

  it('soft construit un PolySynth(Synth)', async () => {
    const Tone = await import('tone');
    createLeadVoice('soft');
    expect(polyInstances.at(-1).voiceClass).toBe((Tone as any).Synth);
  });

  it('setParam ne jette pas pour les clés du timbre', () => {
    const fm = createLeadVoice('fmPiano');
    expect(() => {
      fm.setParam('cutoff', 0.5); fm.setParam('brightness', 0.5);
      fm.setParam('bell', 0.5); fm.setParam('release', 0.5);
    }).not.toThrow();
  });

  it('expose une sortie connectable et un dispose', () => {
    const v = createLeadVoice('soft');
    expect(v.out).toBeDefined();
    expect(() => v.dispose()).not.toThrow();
  });
});
```

- [ ] **Step 2: Lancer le test, vérifier l'échec**

Run: `npm test -- src/renderer/audio/voices.test.ts`
Expected: FAIL — `createLeadVoice` n'accepte pas d'argument et ne distingue pas les timbres (signature actuelle `createLeadVoice()`).

- [ ] **Step 3: Implémenter `createLeadVoice(voiceType)` dans `voices.ts`**

Ligne 2, ajouter le type à l'import :

```ts
import type { Role, LeadVoiceType } from '../../shared/schema';
```

Remplacer entièrement `createLeadVoice` (lignes 145-168) par les trois fabriques + le dispatch. Les plages de `lerp` sont des points de départ raisonnables, à affiner à l'oreille pendant la vérification manuelle :

```ts
function createSupersaw(): LeadVoice {
  // Supersaw adouci : cutoff plafonné plus bas et résonance réduite par rapport à l'ancien
  // patch (qui montait à 12 kHz / Q 8) — c'est ce qui le rendait strident.
  const synth = new Tone.PolySynth(Tone.Synth, {
    oscillator: { type: 'fatsawtooth', spread: 20, count: 3 },
    envelope: { attack: 0.02, decay: 0.2, sustain: 0.5, release: 0.4 },
  } as Parameters<typeof Tone.PolySynth.prototype.set>[0]);
  const filter = new Tone.Filter(2200, 'lowpass');
  synth.connect(filter);
  return {
    out: filter,
    triggerChord: (notes, time, vel) => synth.triggerAttackRelease(notes, '16n', time, vel),
    setParam: (key, v) => {
      if (key === 'cutoff') filter.frequency.value = lerp(200, 9000, v);
      if (key === 'reso') filter.Q.value = lerp(0.5, 5, v);
      if (key === 'detune') synth.set({ oscillator: { type: 'fatsawtooth', spread: lerp(0, 60, v) } });
      if (key === 'release') synth.set({ envelope: { release: lerp(0.05, 1.5, v) } });
    },
    dispose: () => { synth.dispose(); filter.dispose(); },
  };
}

function createFmPiano(): LeadVoice {
  // Piano électrique FM (esprit Rhodes/DX7) : enveloppe percussive, modulation sinus.
  const synth = new Tone.PolySynth(Tone.FMSynth, {
    harmonicity: 2,
    modulationIndex: 8,
    oscillator: { type: 'sine' },
    envelope: { attack: 0.002, decay: 1.2, sustain: 0.1, release: 0.8 },
    modulation: { type: 'sine' },
    modulationEnvelope: { attack: 0.002, decay: 0.4, sustain: 0.1, release: 0.5 },
  } as Parameters<typeof Tone.PolySynth.prototype.set>[0]);
  const filter = new Tone.Filter(6000, 'lowpass');
  synth.connect(filter);
  return {
    out: filter,
    triggerChord: (notes, time, vel) => synth.triggerAttackRelease(notes, '8n', time, vel),
    setParam: (key, v) => {
      if (key === 'cutoff') filter.frequency.value = lerp(400, 12000, v);
      if (key === 'brightness') synth.set({ modulationIndex: lerp(1, 18, v) });
      if (key === 'bell') synth.set({ harmonicity: lerp(0.5, 4, v) });
      if (key === 'release') synth.set({ envelope: { release: lerp(0.1, 2, v) } });
    },
    dispose: () => { synth.dispose(); filter.dispose(); },
  };
}

function createSoft(): LeadVoice {
  // Nappe/keys douce : onde triangle (peu d'harmoniques), attaque réglable.
  const synth = new Tone.PolySynth(Tone.Synth, {
    oscillator: { type: 'triangle' },
    envelope: { attack: 0.05, decay: 0.3, sustain: 0.6, release: 0.6 },
  } as Parameters<typeof Tone.PolySynth.prototype.set>[0]);
  const filter = new Tone.Filter(3000, 'lowpass');
  synth.connect(filter);
  return {
    out: filter,
    triggerChord: (notes, time, vel) => synth.triggerAttackRelease(notes, '16n', time, vel),
    setParam: (key, v) => {
      if (key === 'cutoff') filter.frequency.value = lerp(200, 8000, v);
      if (key === 'reso') filter.Q.value = lerp(0.5, 4, v);
      if (key === 'attack') synth.set({ envelope: { attack: lerp(0.005, 0.4, v) } });
      if (key === 'release') synth.set({ envelope: { release: lerp(0.1, 1.5, v) } });
    },
    dispose: () => { synth.dispose(); filter.dispose(); },
  };
}

export function createLeadVoice(voiceType: LeadVoiceType): LeadVoice {
  switch (voiceType) {
    case 'fmPiano':
      return createFmPiano();
    case 'soft':
      return createSoft();
    case 'supersaw':
    default:
      return createSupersaw();
  }
}
```

- [ ] **Step 4: Mettre à jour l'appel dans `engine.ts`**

Ligne 93, passer le timbre par défaut (le hot-swap arrive en Task 4) :

```ts
    this.leadVoice = createLeadVoice('supersaw');
```

- [ ] **Step 5: Lancer typecheck + tests**

Run: `npm run typecheck && npm test -- src/renderer/audio/voices.test.ts src/renderer/audio/engine.test.ts`
Expected: PASS (5 tests `voices`, et `engine` toujours vert).

- [ ] **Step 6: Commit**

```bash
wsl -e bash -lic 'cd ~/dev/sideseek && git add src/renderer/audio/voices.ts src/renderer/audio/voices.test.ts src/renderer/audio/engine.ts && git commit -m ":sparkles: lead — createLeadVoice(voiceType) : supersaw adouci, fmPiano, soft"'
```

---

## Task 3 : Store — `setLeadVoiceType` + `applyLeadSound` pose le timbre

**Files:**
- Modify: `src/renderer/store/pattern-store.ts:2-3` (imports), `:51-62` (interface), `:269-279` (applyLeadSound), ajout de l'action
- Test: `src/renderer/store/pattern-store.test.ts`

- [ ] **Step 1: Écrire les tests qui échouent**

Dans `src/renderer/store/pattern-store.test.ts`, ajouter dans `describe('patternStore', …)` :

```ts
  it('setLeadVoiceType change le timbre et réinitialise les params aux clés du timbre', () => {
    usePatternStore.getState().ensureLead();
    usePatternStore.getState().setLeadVoiceType('fmPiano');
    const lead = usePatternStore.getState().pattern.lead!;
    expect(lead.voiceType).toBe('fmPiano');
    expect(Object.keys(lead.synthParams).sort()).toEqual(['bell', 'brightness', 'cutoff', 'release']);
    expect(PatternSchema.safeParse(usePatternStore.getState().pattern).success).toBe(true);
  });

  it('applyLeadSound pose le voiceType porté par le preset', () => {
    usePatternStore.getState().ensureLead();
    usePatternStore.getState().applyLeadSound(
      {
        voiceType: 'soft',
        synthParams: { cutoff: 0.4, reso: 0.3, attack: 0.2, release: 0.5 },
        level: 0.7,
        filter: { type: 'lp', cutoff: 3000, resonance: 0.2 },
        sends: { reverb: 0.2, delay: 0.1 },
      },
      'soft-preset',
    );
    const lead = usePatternStore.getState().pattern.lead!;
    expect(lead.voiceType).toBe('soft');
    expect(lead.synthParams.attack).toBe(0.2);
    expect(usePatternStore.getState().selectedLeadPreset).toBe('soft-preset');
  });
```

- [ ] **Step 2: Lancer les tests, vérifier l'échec**

Run: `npm test -- src/renderer/store/pattern-store.test.ts`
Expected: FAIL — `setLeadVoiceType` n'existe pas ; `applyLeadSound` ne pose pas `voiceType`.

- [ ] **Step 3: Implémenter dans `pattern-store.ts`**

Ligne 2-3, étendre les imports :

```ts
import type { Pattern, Role, Track, LeadTrack, LeadVoiceType } from '../../shared/schema';
import { makeEmptyLead, LEAD_PARAM_KEYS } from '../../shared/schema';
```

Dans l'interface `PatternState`, sous les autres actions lead (après `setLeadParam`, ~ligne 56), déclarer :

```ts
  setLeadVoiceType: (voiceType: LeadVoiceType) => void;
```

Ajouter l'implémentation de l'action (après `setLeadParam`, ~ligne 255) :

```ts
  setLeadVoiceType: (voiceType) =>
    set((s) => ({
      pattern: withLead(s.pattern, (l) => ({
        ...l,
        voiceType,
        // Les clés de synthParams dépendent du timbre → on repart des defaults du nouveau.
        synthParams: Object.fromEntries(LEAD_PARAM_KEYS[voiceType].map((k) => [k, 0.5])),
      })),
    })),
```

Dans `applyLeadSound` (~ligne 269), ajouter `voiceType` au patch du lead :

```ts
  applyLeadSound: (sound, presetId = null) =>
    set((s) => ({
      pattern: withLead(s.pattern, (l) => ({
        ...l,
        voiceType: sound.voiceType,
        synthParams: { ...sound.synthParams },
        level: sound.level,
        filter: { ...sound.filter },
        sends: { ...sound.sends },
      })),
      selectedLeadPreset: presetId,
    })),
```

- [ ] **Step 4: Lancer typecheck + tests**

Run: `npm run typecheck && npm test -- src/renderer/store/pattern-store.test.ts src/renderer/presets/apply.test.ts`
Expected: PASS. (`apply.test.ts` ligne 138 : la fixture lead sans `voiceType` reste acceptée par le store — `applyLeadSound` lit `sound.voiceType` qui sera `undefined` dans ce vieux test ; voir Step 5.)

- [ ] **Step 5: Corriger la fixture de `apply.test.ts` (sinon `voiceType` devient `undefined`)**

Dans `src/renderer/presets/apply.test.ts`, au test « applyPreset lead… » (~ligne 138), ajouter `voiceType` à la voix du preset :

```ts
      voice: { voiceType: 'supersaw', synthParams: { cutoff: 0.9, reso: 0.2, detune: 0.8, release: 0.5 }, level: 0.7, filter: { type: 'lp', cutoff: 6000, resonance: 0.2 }, sends: { reverb: 0.4, delay: 0.2 } },
```

Et ajouter une assertion :

```ts
    expect(lead.voiceType).toBe('supersaw');
```

Re-run: `npm test -- src/renderer/presets/apply.test.ts`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
wsl -e bash -lic 'cd ~/dev/sideseek && git add src/renderer/store/pattern-store.ts src/renderer/store/pattern-store.test.ts src/renderer/presets/apply.test.ts && git commit -m ":sparkles: store — setLeadVoiceType + applyLeadSound porte le voiceType"'
```

---

## Task 4 : Engine — hot-swap de la voix lead au changement de timbre

**Files:**
- Modify: `src/renderer/audio/engine.ts` (champ `leadVoiceType`, build, applyState ~ligne 188)
- Modify: `src/renderer/audio/engine.test.ts` (mock `FMSynth`, instrumentation `PolySynth`, test du swap)

- [ ] **Step 1: Écrire le test qui échoue (engine.test.ts)**

Dans le `vi.mock('tone', …)` de `src/renderer/audio/engine.test.ts` :

a) En haut du fichier, à côté des autres tableaux d'instances (ligne ~8), ajouter :

```ts
const polyInstances: any[] = [];
```

b) Remplacer la classe `PolySynth` du mock (lignes 73-78) pour enregistrer l'instance et la classe de voix :

```ts
  class PolySynth {
    connect = vi.fn().mockReturnThis(); dispose = vi.fn(); chain = vi.fn();
    set = vi.fn();
    triggerAttackRelease = vi.fn((...a: any[]) => polyTriggers.push(a));
    voiceClass: any;
    constructor(voiceClass?: any, ..._args: any[]) { this.voiceClass = voiceClass; polyInstances.push(this); }
  }
```

c) Ajouter une classe `FMSynth` (à côté de `Synth`, ligne ~72) :

```ts
  class FMSynth {
    connect = vi.fn().mockReturnThis(); dispose = vi.fn(); chain = vi.fn();
  }
```

d) Ajouter `FMSynth` à l'objet retourné par le mock (à côté de `Synth,` ligne ~91) :

```ts
    FMSynth,
```

e) Dans le `beforeEach` (ligne ~104), réinitialiser le compteur :

```ts
  polyInstances.length = 0;
```

Puis ajouter le test du hot-swap dans `describe('AudioEngine', …)` :

```ts
  it('hot-swap la voix lead quand le voiceType change', async () => {
    const Tone = await import('tone');
    const engine = new AudioEngine();
    await engine.start();
    // build() crée la voix lead supersaw → 1 PolySynth (les drums n'en utilisent pas)
    expect(polyInstances).toHaveLength(1);
    expect(polyInstances[0].voiceClass).toBe((Tone as any).Synth);

    const lead = makeEmptyLead(16);
    const fmLead = { ...lead, voiceType: 'fmPiano' as const, synthParams: { cutoff: 0.5, brightness: 0.5, bell: 0.5, release: 0.5 } };
    engine.applyPattern({ ...INITIAL_PATTERN, lead: fmLead });

    // ancienne voix disposée, nouvelle voix FMSynth créée
    expect(polyInstances[0].dispose).toHaveBeenCalled();
    expect(polyInstances).toHaveLength(2);
    expect(polyInstances[1].voiceClass).toBe((Tone as any).FMSynth);
    // reconnectée au leadFilter
    expect(polyInstances[1].connect).toHaveBeenCalled();
  });

  it('ne recrée pas la voix lead si le voiceType est inchangé', async () => {
    const lead = makeEmptyLead(16); // supersaw
    const engine = new AudioEngine();
    await engine.start();
    engine.applyPattern({ ...INITIAL_PATTERN, lead });
    expect(polyInstances).toHaveLength(1); // pas de recréation
  });
```

Ajouter l'import de `makeEmptyLead` en haut des imports de test (après ligne 101 `import { AudioEngine } …`) :

```ts
import { makeEmptyLead } from '../../shared/schema';
```

- [ ] **Step 2: Lancer le test, vérifier l'échec**

Run: `npm test -- src/renderer/audio/engine.test.ts`
Expected: FAIL — la voix lead n'est jamais recréée (`polyInstances` reste à 1, `dispose` non appelé).

- [ ] **Step 3: Ajouter le champ `leadVoiceType` dans `engine.ts`**

Ligne 4, ajouter l'import du type :

```ts
import type { LeadVoiceType } from '../../shared/schema';
```

(ou l'ajouter à un import `type` existant depuis `../../shared/schema`.)

Avec les autres champs privés du lead (~ligne 13-17), ajouter :

```ts
  private leadVoiceType: LeadVoiceType = 'supersaw';
```

- [ ] **Step 4: Implémenter le swap dans `applyState` (engine.ts ~ligne 188)**

Au début du bloc `if (pattern.lead) {`, avant la boucle `Object.entries(l.synthParams)…`, insérer :

```ts
    if (pattern.lead) {
      const l = pattern.lead;
      if (l.voiceType !== this.leadVoiceType) {
        this.leadVoice.dispose();
        this.leadVoice = createLeadVoice(l.voiceType);
        this.leadVoice.out.connect(this.leadFilter);
        this.leadVoiceType = l.voiceType;
      }
      Object.entries(l.synthParams).forEach(([k, v]) => this.leadVoice.setParam(k, v));
      // …reste inchangé (sends, filter)…
```

(Le reste du bloc — `leadSendReverb`, `leadSendDelay`, `leadFilter` — ne change pas.)

- [ ] **Step 5: Lancer typecheck + toute la suite audio**

Run: `npm run typecheck && npm test -- src/renderer/audio/engine.test.ts src/renderer/audio/voices.test.ts`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
wsl -e bash -lic 'cd ~/dev/sideseek && git add src/renderer/audio/engine.ts src/renderer/audio/engine.test.ts && git commit -m ":sparkles: engine — hot-swap de la voix lead au changement de voiceType"'
```

---

## Task 5 : UI — sélecteur « Voix » dans le panneau Mélodie

**Files:**
- Modify: `src/renderer/components/MelodyEditor.tsx` (imports, labels/hints, sélecteur, grille de knobs)

> Pas de test unitaire UI (hors politique de tests du repo — l'UI est validée par les e2e Playwright et le manuel). Vérification = typecheck + revue visuelle.

- [ ] **Step 1: Étendre imports, labels et hints**

Ligne 6, importer les types/constantes de timbre :

```ts
import { LEAD_PARAM_KEYS, LEAD_VOICE_TYPES, type LeadVoiceType } from '../../shared/schema';
```

Remplacer `LEAD_LABELS` et `LEAD_HINTS` (lignes 11-22) pour couvrir toutes les clés de tous les timbres :

```ts
const LEAD_LABELS: Record<string, string> = {
  cutoff: 'Cutoff',
  reso: 'Reso',
  detune: 'Detune',
  release: 'Release',
  brightness: 'Brillance',
  bell: 'Cloche',
  attack: 'Attaque',
};
const LEAD_HINTS: Record<string, string> = {
  cutoff: 'Ouverture du filtre — étouffé ↔ brillant',
  reso: 'Résonance du filtre',
  detune: 'Épaisseur supersaw (désaccord des oscillateurs)',
  release: 'Longueur de la queue de note',
  brightness: 'Richesse harmonique FM (index de modulation)',
  bell: 'Caractère métallique / cloche (harmonicité)',
  attack: 'Vitesse de montée de la note',
};

const VOICE_LABELS: Record<LeadVoiceType, string> = {
  supersaw: 'Supersaw',
  fmPiano: 'Piano FM',
  soft: 'Doux',
};
```

- [ ] **Step 2: Câbler l'action du store**

Avec les autres sélecteurs du store (~ligne 39), ajouter :

```ts
  const setLeadVoiceType = usePatternStore((s) => s.setLeadVoiceType);
```

- [ ] **Step 3: Ajouter le sélecteur « Voix » dans la barre du lead**

Dans la barre tonalité/gamme/preset (entre le bloc « Gamme » et le `<div className="flex-1" />`, ~ligne 73), insérer un groupe de boutons segmentés :

```tsx
        <div className="flex items-center gap-2 text-[12px] text-muted">
          <span className="uppercase tracking-wide text-[10px]">Voix</span>
          <div className="flex gap-1">
            {LEAD_VOICE_TYPES.map((vt) => {
              const active = lead.voiceType === vt;
              return (
                <button
                  key={vt}
                  onClick={() => setLeadVoiceType(vt)}
                  aria-pressed={active}
                  className={
                    'h-8 px-2.5 rounded text-[11px] font-mono border transition ' +
                    (active
                      ? 'bg-acid/20 border-acid/50 text-acid'
                      : 'bg-deep border-edge text-muted hover:text-txt')
                  }
                >
                  {VOICE_LABELS[vt]}
                </button>
              );
            })}
          </div>
        </div>
```

- [ ] **Step 4: La grille de knobs suit le timbre courant**

Vérifier que la grille (~ligne 135) itère bien sur les clés du timbre (le fix minimal de Task 1 l'a déjà mis ; sinon) :

```tsx
          {LEAD_PARAM_KEYS[lead.voiceType].map((key) => (
```

- [ ] **Step 5: Lancer typecheck**

Run: `npm run typecheck`
Expected: PASS (aucune erreur de type ; toutes les clés ont un label/hint).

- [ ] **Step 6: Revue visuelle manuelle**

Lancer `npm run dev`, ouvrir l'écran Mélodie, basculer entre Supersaw / Piano FM / Doux :
- les libellés des knobs changent (Detune → Brillance/Cloche → Attaque) ;
- jouer le pattern : le timbre change réellement, et le supersaw est nettement moins strident qu'avant.

- [ ] **Step 7: Commit**

```bash
wsl -e bash -lic 'cd ~/dev/sideseek && git add src/renderer/components/MelodyEditor.tsx && git commit -m ":sparkles: UI — sélecteur de voix (timbre) dans le panneau Mélodie"'
```

---

## Task 6 : Tuteur — le snapshot expose le timbre courant

**Files:**
- Modify: `src/renderer/tutor/snapshot.ts:30` (leadLine)
- Test: `src/renderer/tutor/snapshot.test.ts`

- [ ] **Step 1: Écrire le test qui échoue**

Dans `src/renderer/tutor/snapshot.test.ts`, étendre le test « inclut un résumé du lead… » (ou ajouter un cas) :

```ts
  it('inclut le voiceType du lead', () => {
    const lead = makeEmptyLead(16);
    lead.voiceType = 'fmPiano';
    lead.synthParams = { cutoff: 0.5, brightness: 0.5, bell: 0.5, release: 0.5 };
    const txt = serializeSnapshot({ ...INITIAL_PATTERN, lead });
    expect(txt).toContain('fmPiano');
  });
```

- [ ] **Step 2: Lancer le test, vérifier l'échec**

Run: `npm test -- src/renderer/tutor/snapshot.test.ts`
Expected: FAIL — le snapshot ne contient pas `fmPiano`.

- [ ] **Step 3: Implémenter dans `snapshot.ts`**

Ligne 30, ajouter le `voiceType` dans la ligne lead (juste après la clé/gamme) :

```ts
        return `  lead${mute} (${lead.key.root} ${lead.key.scale}, ${lead.voiceType}): ${steps || '∅'} | ${params} | ${filt} | rev=${lead.sends.reverb.toFixed(2)} dly=${lead.sends.delay.toFixed(2)} lvl=${lead.level.toFixed(2)}`;
```

- [ ] **Step 4: Lancer le test**

Run: `npm test -- src/renderer/tutor/snapshot.test.ts`
Expected: PASS.

- [ ] **Step 5: Suite complète + typecheck**

Run: `npm run typecheck && npm test`
Expected: PASS (toute la suite verte).

- [ ] **Step 6: Commit**

```bash
wsl -e bash -lic 'cd ~/dev/sideseek && git add src/renderer/tutor/snapshot.ts src/renderer/tutor/snapshot.test.ts && git commit -m ":sparkles: tuteur — le snapshot expose le voiceType du lead"'
```

---

## Self-review (à la fin)

- **Couverture du spec :**
  - §1 Modèle de données → Task 1 ✓
  - §2 Preset lead → Task 1 (Step 4) ✓
  - §3 Moteurs → Task 2 ✓
  - §4 Hot-swap (store + engine) → Task 3 (store) + Task 4 (engine) ✓
  - §5 UI → Task 5 ✓
  - §6 Tuteur snapshot → Task 6 ✓
  - Rétro-compat (`.default('supersaw')`) → Task 1 Step 1 (test) + Step 6 (note fixtures) ✓
  - Tests listés au spec → couverts par les Steps de test de chaque tâche ✓
- **Hors scope confirmé non implémenté :** presets lead shippés supplémentaires, >3 timbres, piano acoustique réaliste, nouveau tool tuteur (le `load_preset` existant suffit). ✓
- **Cohérence des noms :** `voiceType`, `LeadVoiceType`, `LEAD_VOICE_TYPES`, `LEAD_PARAM_KEYS[voiceType]`, `setLeadVoiceType`, `createLeadVoice(voiceType)`, `leadVoiceType` (champ engine) — utilisés identiquement partout. ✓
