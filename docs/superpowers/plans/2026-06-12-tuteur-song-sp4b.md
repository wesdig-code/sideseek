# Tuteur ↔ Song (SP4b) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rendre le tuteur IA view-aware pour qu'il « voie » le song (arrangement) et le modifie via 9 tool_use granulaires validés Zod, en miroir du couplage tuteur↔pattern existant.

**Architecture:** Le renderer (`TutorClient`) choisit la surface (`pattern`|`song`) selon `useUiStore().view`, construit le snapshot adéquat et le passe avec `surface` au main via `chat:start`. Le main sélectionne le jeu de tools (`PATTERN_TOOLS`|`SONG_TOOLS`) et le libellé du snapshot. Les tool_use song sont dispatchés localement (`dispatchSongTool`) sur le `song-store`, avec feedback honnête sur les no-ops.

**Tech Stack:** TypeScript, Zod, Zustand, Vitest. Electron main/renderer + IPC contextBridge.

**Commande de test (WSL) :** `wsl -e bash -lic 'cd ~/dev/sideseek/.claude/worktrees/issue-16-tuteur-song && npx vitest run <chemin>'`. Typecheck : `... && npm run typecheck`.

> ⚠ Toolchain : tout `npm`/`npx`/`vitest` passe par WSL (nvm v24). Voir CLAUDE.md.

---

## File Structure

**Shared**
- `src/shared/song-schema.ts` *(modifié)* — ajoute `LANE_SLUGS` + type `LaneSlug` (source de vérité du vocabulaire de lane).
- `src/shared/chat-schema.ts` *(modifié)* — Zod inputs des 9 tools song + type `ChatStartSurface`.

**Main**
- `src/main/llm/tools.ts` *(modifié)* — `TOOLS` → `PATTERN_TOOLS` ; ajoute `SONG_TOOLS`.
- `src/main/llm/system-prompt.ts` *(modifié)* — paragraphe « arrangement / song » dans `PERSONA`.
- `src/main/ipc/chat-context.ts` *(nouveau)* — helpers purs `withSnapshot(messages, snapshot, surface)` + `toolsFor(surface)` (sans dépendance Electron → testables).
- `src/main/ipc/chat-handler.ts` *(modifié)* — payload `surface`, délègue à `chat-context`.

**Renderer**
- `src/renderer/arrangement/lanes.ts` *(modifié)* — champ `slug: LaneSlug` sur chaque lane.
- `src/renderer/arrangement/song-snapshot.ts` *(nouveau)* — `serializeSongSnapshot(song, soloed?)`.
- `src/renderer/arrangement/song-store.ts` *(modifié)* — `setMute`, `setSolo`.
- `src/renderer/arrangement/song-tutor.ts` *(nouveau)* — `dispatchSongTool` + map slug→`LaneRef`.
- `src/renderer/tutor/client.ts` *(modifié)* — `oneTurn` view-aware ; `dispatchTool` délègue les tools song.
- `src/preload/index.ts` *(modifié)* — `surface` dans `chat.start`.

**Tests (nouveaux)**
- `src/renderer/arrangement/lane-slugs.test.ts`
- `src/renderer/arrangement/song-snapshot.test.ts`
- `src/renderer/arrangement/song-store.test.ts` *(existe — on y ajoute setMute/setSolo)*
- `src/renderer/arrangement/song-tutor.test.ts`
- `src/main/ipc/chat-context.test.ts`
- `src/renderer/tutor/client.test.ts` *(existe — on y ajoute le view-aware)*

---

## Task 1 : Vocabulaire de lane (slugs)

**Files:**
- Modify: `src/shared/song-schema.ts`
- Modify: `src/renderer/arrangement/lanes.ts`
- Test: `src/renderer/arrangement/lane-slugs.test.ts` (create)

- [ ] **Step 1 : Écrire le test d'invariant (échec attendu)**

Create `src/renderer/arrangement/lane-slugs.test.ts` :

```typescript
import { describe, it, expect } from 'vitest';
import { LANES } from './lanes';
import { LANE_SLUGS } from '../../shared/song-schema';

describe('vocabulaire de lane', () => {
  it('chaque lane de LANES porte un slug, et l’ensemble == LANE_SLUGS', () => {
    const fromLanes = LANES.map((l) => l.slug).sort();
    expect(fromLanes).toEqual([...LANE_SLUGS].sort());
  });

  it('mapping slug → ref attendu', () => {
    const map = Object.fromEntries(LANES.map((l) => [l.slug, JSON.stringify(l.ref)]));
    expect(map.kick).toBe('0');
    expect(map.clap).toBe('1');
    expect(map.hats).toBe('2');
    expect(map.sub_bass).toBe('3');
    expect(map.lead).toBe('"lead"');
    expect(map.rumble).toBe('{"aux":0}');
    expect(map.pad).toBe('{"aux":1}');
    expect(map.fx).toBe('{"aux":2}');
  });
});
```

- [ ] **Step 2 : Lancer le test, vérifier l'échec**

Run: `npx vitest run src/renderer/arrangement/lane-slugs.test.ts`
Expected: FAIL (`LANE_SLUGS` non exporté ; `l.slug` undefined).

- [ ] **Step 3 : Ajouter `LANE_SLUGS` + `LaneSlug` dans `song-schema.ts`**

Après la ligne `export const AUX_KINDS = ['rumble', 'pad', 'fx'] as const;` (vers la ligne 61), ajouter :

```typescript
// Vocabulaire de lane lisible exposé au tuteur (source de vérité de l'enum Zod des tools song).
// Le mapping slug → LaneRef vit côté renderer (lanes.ts), aligné par lane-slugs.test.ts.
export const LANE_SLUGS = ['kick', 'clap', 'hats', 'sub_bass', 'lead', 'rumble', 'pad', 'fx'] as const;
export type LaneSlug = (typeof LANE_SLUGS)[number];
```

- [ ] **Step 4 : Ajouter `slug` à `LaneMeta` et aux 8 lanes**

Remplacer tout le contenu de `src/renderer/arrangement/lanes.ts` par :

```typescript
import { ACID, MAGENTA, AMBER } from '../theme';
import type { LaneRef } from './song-store';
import type { LaneSlug } from '../../shared/song-schema';

export interface LaneMeta { ref: LaneRef; slug: LaneSlug; name: string; inst: string; color: string; }

// 8 lanes dans l'ordre de la maquette (Écran 7 - Timeline). Les drums/lead pointent le
// tuple/lead du Song ; rumble/pad/fx pointent song.aux par index. `slug` = nom lisible pour le tuteur.
export const LANES: LaneMeta[] = [
  { ref: 0,           slug: 'kick',     name: 'KICK',       inst: '909 distordu', color: MAGENTA },
  { ref: 3,           slug: 'sub_bass', name: 'SUB BASS',   inst: 'sub 150',      color: ACID    },
  { ref: { aux: 0 },  slug: 'rumble',   name: 'RUMBLE',     inst: 'kick tail',    color: ACID    },
  { ref: 1,           slug: 'clap',     name: 'CLAP',       inst: 'analog',       color: ACID    },
  { ref: 2,           slug: 'hats',     name: 'HATS',       inst: 'closed 16e',   color: ACID    },
  { ref: 'lead',      slug: 'lead',     name: 'ACID LEAD',  inst: 'TB-303',       color: MAGENTA },
  { ref: { aux: 1 },  slug: 'pad',      name: 'ATMOS PAD',  inst: 'reverb pad',   color: AMBER   },
  { ref: { aux: 2 },  slug: 'fx',       name: 'FX / RISER', inst: 'uplifters',    color: AMBER   },
];
```

- [ ] **Step 5 : Lancer le test, vérifier le succès**

Run: `npx vitest run src/renderer/arrangement/lane-slugs.test.ts`
Expected: PASS (2 tests).

- [ ] **Step 6 : Typecheck + commit**

```bash
npm run typecheck
git add src/shared/song-schema.ts src/renderer/arrangement/lanes.ts src/renderer/arrangement/lane-slugs.test.ts
git commit -m ":sparkles: tuteur/song — vocabulaire de lane (slugs) + invariant (#16)"
```

---

## Task 2 : Snapshot du song

**Files:**
- Create: `src/renderer/arrangement/song-snapshot.ts`
- Test: `src/renderer/arrangement/song-snapshot.test.ts` (create)

- [ ] **Step 1 : Écrire le test (échec attendu)**

Create `src/renderer/arrangement/song-snapshot.test.ts` :

```typescript
import { describe, it, expect } from 'vitest';
import { serializeSongSnapshot } from './song-snapshot';
import { makeEmptySong, makeEmptyDrumClip } from '../../shared/song-schema';

describe('serializeSongSnapshot', () => {
  it('entête : genre, bpm, swing, mesures', () => {
    const s = makeEmptySong();
    const out = serializeSongSnapshot(s);
    expect(out).toContain('BPM');
    expect(out).toContain('mesures');
  });

  it('nomme les lanes par slug et liste les clips en mesures', () => {
    const s = makeEmptySong();
    s.lanes[0].clips = [makeEmptyDrumClip(0, 2), makeEmptyDrumClip(4, 1)];
    const out = serializeSongSnapshot(s);
    expect(out).toMatch(/kick[^\n]*1–2 \(2m\), 5–5 \(1m\)/);
    expect(out).toContain('hats'); // lane sans clip présente
  });

  it('marque mute (persistant) et solo (transient)', () => {
    const s = makeEmptySong();
    s.lanes[1].muted = true; // clap (index 1)
    const out = serializeSongSnapshot(s, [false, false, true, false, false, false, false, false]); // solo hats (idx 2)
    expect(out).toMatch(/clap[^\n]*\[muté\]/);
    expect(out).toMatch(/hats[^\n]*\[solo\]/);
  });

  it('mentionne la loop quand elle existe', () => {
    const s = makeEmptySong();
    s.loop = { start: 0, end: 8 };
    expect(serializeSongSnapshot(s)).toContain('loop 1–8');
  });
});
```

- [ ] **Step 2 : Lancer le test, vérifier l'échec**

Run: `npx vitest run src/renderer/arrangement/song-snapshot.test.ts`
Expected: FAIL (`serializeSongSnapshot` introuvable).

- [ ] **Step 3 : Implémenter `song-snapshot.ts`**

Create `src/renderer/arrangement/song-snapshot.ts` :

```typescript
import type { Song } from '../../shared/song-schema';
import type { LaneRef } from './song-store';
import { LANES } from './lanes';

// Objet lane (drum/lead/aux) référencé, ou undefined (lead absent).
function laneObj(song: Song, ref: LaneRef) {
  if (typeof ref === 'object') return song.aux[ref.aux];
  if (ref === 'lead') return song.lead ?? undefined;
  return song.lanes[ref];
}

// Index dans le tableau transient `soloed` : 0-3 drums, 4 lead, 5-7 aux.
function soloIndex(ref: LaneRef): number {
  if (typeof ref === 'object') return 5 + ref.aux;
  if (ref === 'lead') return 4;
  return ref;
}

// Texte compact destiné au contexte LLM (pas à l'affichage), miroir de serializeSnapshot (pattern).
export function serializeSongSnapshot(song: Song, soloed: boolean[] = []): string {
  const head =
    `${song.subGenre} · ${song.bpm} BPM · swing ${song.swing.toFixed(2)} · ${song.lengthBars} mesures` +
    (song.loop ? ` · loop ${song.loop.start + 1}–${song.loop.end}` : '');
  const m = song.master;
  const master =
    `master: sidechain ${m.sidechainAmount.toFixed(2)}/rel ${m.sidechainRelease.toFixed(2)} · ` +
    `niveau ${m.level.toFixed(2)} · reverbBus mix ${m.reverbBus.mix.toFixed(2)} · delayBus mix ${m.delayBus.mix.toFixed(2)}`;
  const lines = LANES.map((meta) => {
    const lane = laneObj(song, meta.ref);
    if (!lane) return `  ${meta.slug}: absent`;
    const flags = `${lane.muted ? ' [muté]' : ''}${soloed[soloIndex(meta.ref)] ? ' [solo]' : ''}`;
    const clips = lane.clips.length
      ? lane.clips.map((c) => `${c.startBar + 1}–${c.startBar + c.lengthBars} (${c.lengthBars}m)`).join(', ')
      : 'aucun clip';
    return `  ${meta.slug}${flags} niveau ${lane.level.toFixed(2)} rev ${lane.sends.reverb.toFixed(2)} dly ${lane.sends.delay.toFixed(2)}: ${clips}`;
  });
  return [head, master, ...lines].join('\n');
}
```

- [ ] **Step 4 : Lancer le test, vérifier le succès**

Run: `npx vitest run src/renderer/arrangement/song-snapshot.test.ts`
Expected: PASS (4 tests).

- [ ] **Step 5 : Typecheck + commit**

```bash
npm run typecheck
git add src/renderer/arrangement/song-snapshot.ts src/renderer/arrangement/song-snapshot.test.ts
git commit -m ":sparkles: tuteur/song — serializeSongSnapshot (snapshot song pour le LLM) (#16)"
```

---

## Task 3 : Setters idempotents du song-store (`setMute`, `setSolo`)

**Files:**
- Modify: `src/renderer/arrangement/song-store.ts`
- Test: `src/renderer/arrangement/song-store.test.ts` (existant — ajouter un describe)

- [ ] **Step 1 : Écrire les tests (échec attendu)**

Ajouter à la fin de `src/renderer/arrangement/song-store.test.ts` :

```typescript
import { describe as describe2, it as it2, expect as expect2, beforeEach as beforeEach2 } from 'vitest';
import { useSongStore as store2 } from './song-store';

describe2('setMute / setSolo (idempotents, pour le tuteur)', () => {
  beforeEach2(() => store2.getState().reset());

  it2('setMute fixe muted sans toggler', () => {
    store2.getState().setMute(1, true);
    expect2(store2.getState().song.lanes[1].muted).toBe(true);
    store2.getState().setMute(1, true); // idempotent
    expect2(store2.getState().song.lanes[1].muted).toBe(true);
    store2.getState().setMute(1, false);
    expect2(store2.getState().song.lanes[1].muted).toBe(false);
  });

  it2('setMute gère lead et aux', () => {
    store2.getState().setMute('lead', true);
    expect2(store2.getState().song.lead?.muted).toBe(true);
    store2.getState().setMute({ aux: 0 }, true);
    expect2(store2.getState().song.aux[0].muted).toBe(true);
  });

  it2('setSolo fixe soloed à l’index attendu (drums 0-3, lead 4, aux 5-7)', () => {
    store2.getState().setSolo(2, true);
    expect2(store2.getState().soloed[2]).toBe(true);
    store2.getState().setSolo('lead', true);
    expect2(store2.getState().soloed[4]).toBe(true);
    store2.getState().setSolo({ aux: 2 }, true);
    expect2(store2.getState().soloed[7]).toBe(true);
    store2.getState().setSolo(2, false); // idempotent / désactivation
    expect2(store2.getState().soloed[2]).toBe(false);
  });
});
```

> Note : les imports aliasés (`describe2`…) évitent une collision si le fichier importe déjà ces symboles. Si `useSongStore` est déjà importé en haut du fichier, réutiliser l'import existant au lieu de `store2`.

- [ ] **Step 2 : Lancer le test, vérifier l'échec**

Run: `npx vitest run src/renderer/arrangement/song-store.test.ts`
Expected: FAIL (`setMute`/`setSolo` n'existent pas).

- [ ] **Step 3 : Déclarer les deux actions dans l'interface `SongState`**

Dans `src/renderer/arrangement/song-store.ts`, après la ligne `toggleSolo: (lane: LaneRef) => void;` (vers la ligne 45), ajouter :

```typescript
  setMute: (lane: LaneRef, on: boolean) => void;
  setSolo: (lane: LaneRef, on: boolean) => void;
```

- [ ] **Step 4 : Implémenter les deux actions**

Dans l'objet du store, juste après l'implémentation de `toggleSolo` (après la ligne `}),` qui ferme `toggleSolo`, vers la ligne 352), ajouter :

```typescript
  setMute: (lane, on) =>
    set((s) => {
      if (isAux(lane)) {
        return {
          song: {
            ...s.song,
            aux: s.song.aux.map((l, i) => (i === lane.aux ? ({ ...l, muted: on } as AuxLane) : l)),
          },
        };
      }
      if (lane === 'lead') {
        return s.song.lead ? { song: { ...s.song, lead: { ...s.song.lead, muted: on } } } : {};
      }
      return {
        song: {
          ...s.song,
          lanes: s.song.lanes.map((l, i) => (i === lane ? { ...l, muted: on } : l)) as Song['lanes'],
        },
      };
    }),

  setSolo: (lane, on) =>
    set((s) => {
      const idx = isAux(lane) ? 5 + lane.aux : lane === 'lead' ? 4 : (lane as number);
      if (idx < 0 || idx >= s.soloed.length) return {};
      return { soloed: s.soloed.map((v, i) => (i === idx ? on : v)) };
    }),
```

- [ ] **Step 5 : Lancer le test, vérifier le succès**

Run: `npx vitest run src/renderer/arrangement/song-store.test.ts`
Expected: PASS (tous, dont les 3 nouveaux).

- [ ] **Step 6 : Typecheck + commit**

```bash
npm run typecheck
git add src/renderer/arrangement/song-store.ts src/renderer/arrangement/song-store.test.ts
git commit -m ":sparkles: tuteur/song — setMute/setSolo idempotents sur le song-store (#16)"
```

---

## Task 4 : Schémas Zod d'entrée des tools song

**Files:**
- Modify: `src/shared/chat-schema.ts`
- Test: (validé indirectement par Task 5 ; pas de test dédié ici)

- [ ] **Step 1 : Ajouter les schémas + le type surface**

À la fin de `src/shared/chat-schema.ts`, après la définition de `LoadProgressionInput` et avant/après `export type ToolName`, ajouter :

```typescript
import { LANE_SLUGS } from './song-schema';

// Surface active du tuteur : pilote snapshot + jeu de tools (cf. ui-store.view).
export type ChatStartSurface = 'pattern' | 'song';

// --- Inputs des tools song (arrangement) ---
export const LaneSlugSchema = z.enum(LANE_SLUGS);

export const AddLoopInput = z.object({ atBar: z.number().int().min(0) });
export const AddClipInput = z.object({
  lane: LaneSlugSchema,
  atBar: z.number().int().min(0),
  lengthBars: z.number().int().min(1),
});
export const MoveClipInput = z.object({
  lane: LaneSlugSchema,
  index: z.number().int().min(0),
  toBar: z.number().int().min(0),
});
export const DeleteClipInput = z.object({ lane: LaneSlugSchema, index: z.number().int().min(0) });
export const DuplicateClipInput = z.object({ lane: LaneSlugSchema, index: z.number().int().min(0) });
export const SetSongBpmInput = z.object({ bpm: z.number().min(60).max(250) });
export const SetLaneMixInput = z.object({
  lane: LaneSlugSchema,
  level: z.number().min(0).max(1).optional(),
  muted: z.boolean().optional(),
  solo: z.boolean().optional(),
  reverbSend: z.number().min(0).max(1).optional(),
  delaySend: z.number().min(0).max(1).optional(),
});
export const SetMasterInput = z.object({
  sidechainAmount: z.number().min(0).max(1).optional(),
  sidechainRelease: z.number().min(0).max(1).optional(),
  level: z.number().min(0).max(1).optional(),
  reverbMix: z.number().min(0).max(1).optional(),
  delayMix: z.number().min(0).max(1).optional(),
});
export const GetSongStateInput = z.object({});

export type SongToolName =
  | 'add_loop' | 'add_clip' | 'move_clip' | 'delete_clip' | 'duplicate_clip'
  | 'set_song_bpm' | 'set_lane_mix' | 'set_master' | 'get_song_state';
```

> Mettre l'`import { LANE_SLUGS }` en haut du fichier avec les autres imports (pas au milieu) ; il est écrit ici inline pour la lisibilité du diff.

- [ ] **Step 2 : Typecheck (pas de test runtime ici)**

Run: `npm run typecheck`
Expected: PASS (aucune erreur de type ; `z.enum(LANE_SLUGS)` accepte le tuple `as const`).

- [ ] **Step 3 : Commit**

```bash
git add src/shared/chat-schema.ts
git commit -m ":sparkles: tuteur/song — schémas Zod des tools song + type ChatStartSurface (#16)"
```

---

## Task 5 : Dispatch des tools song (`dispatchSongTool`)

**Files:**
- Create: `src/renderer/arrangement/song-tutor.ts`
- Test: `src/renderer/arrangement/song-tutor.test.ts` (create)

- [ ] **Step 1 : Écrire les tests (échec attendu)**

Create `src/renderer/arrangement/song-tutor.test.ts` :

```typescript
import { describe, it, expect, beforeEach } from 'vitest';
import { dispatchSongTool } from './song-tutor';
import { useSongStore } from './song-store';
import { usePatternStore } from '../store/pattern-store';

beforeEach(() => {
  useSongStore.getState().reset();
  usePatternStore.getState().reset();
});

describe('dispatchSongTool', () => {
  it('add_loop pose la boucle courante et signale le succès', async () => {
    const r = await dispatchSongTool('add_loop', { atBar: 0 });
    expect(r.isError).toBe(false);
    expect(useSongStore.getState().song.lanes[0].clips.length).toBeGreaterThan(0);
  });

  it('add_loop sur emplacement déjà occupé → isError (chevauchement)', async () => {
    await dispatchSongTool('add_loop', { atBar: 0 });
    const r = await dispatchSongTool('add_loop', { atBar: 0 });
    expect(r.isError).toBe(true);
    expect(r.content).toMatch(/chevauchement/i);
  });

  it('add_clip crée un clip vide sur la lane nommée', async () => {
    const r = await dispatchSongTool('add_clip', { lane: 'hats', atBar: 2, lengthBars: 2 });
    expect(r.isError).toBe(false);
    expect(useSongStore.getState().song.lanes[2].clips[0]).toMatchObject({ startBar: 2, lengthBars: 2 });
  });

  it('slug inconnu → isError (Zod)', async () => {
    const r = await dispatchSongTool('add_clip', { lane: 'tom', atBar: 0, lengthBars: 1 });
    expect(r.isError).toBe(true);
  });

  it('move_clip déplace, et signale le chevauchement', async () => {
    await dispatchSongTool('add_clip', { lane: 'kick', atBar: 0, lengthBars: 1 });
    await dispatchSongTool('add_clip', { lane: 'kick', atBar: 4, lengthBars: 1 });
    const ok = await dispatchSongTool('move_clip', { lane: 'kick', index: 0, toBar: 2 });
    expect(ok.isError).toBe(false);
    expect(useSongStore.getState().song.lanes[0].clips[0].startBar).toBe(2);
    const ko = await dispatchSongTool('move_clip', { lane: 'kick', index: 0, toBar: 4 }); // sur l'autre clip
    expect(ko.isError).toBe(true);
  });

  it('move_clip index hors borne → isError', async () => {
    const r = await dispatchSongTool('move_clip', { lane: 'kick', index: 9, toBar: 0 });
    expect(r.isError).toBe(true);
  });

  it('delete_clip supprime le clip', async () => {
    await dispatchSongTool('add_clip', { lane: 'clap', atBar: 0, lengthBars: 1 });
    const r = await dispatchSongTool('delete_clip', { lane: 'clap', index: 0 });
    expect(r.isError).toBe(false);
    expect(useSongStore.getState().song.lanes[1].clips.length).toBe(0);
  });

  it('set_song_bpm règle le bpm ; hors borne → isError', async () => {
    const ok = await dispatchSongTool('set_song_bpm', { bpm: 174 });
    expect(ok.isError).toBe(false);
    expect(useSongStore.getState().song.bpm).toBe(174);
    const ko = await dispatchSongTool('set_song_bpm', { bpm: 999 });
    expect(ko.isError).toBe(true);
  });

  it('set_lane_mix applique level/mute/solo/sends', async () => {
    const r = await dispatchSongTool('set_lane_mix', {
      lane: 'sub_bass', level: 0.5, muted: true, solo: true, reverbSend: 0.2, delaySend: 0.1,
    });
    expect(r.isError).toBe(false);
    const lane = useSongStore.getState().song.lanes[3];
    expect(lane.level).toBeCloseTo(0.5);
    expect(lane.muted).toBe(true);
    expect(lane.sends.reverb).toBeCloseTo(0.2);
    expect(useSongStore.getState().soloed[3]).toBe(true);
  });

  it('set_master applique sidechain/level et bus mix', async () => {
    const r = await dispatchSongTool('set_master', { sidechainAmount: 0.7, level: 0.9, reverbMix: 0.3 });
    expect(r.isError).toBe(false);
    const m = useSongStore.getState().song.master;
    expect(m.sidechainAmount).toBeCloseTo(0.7);
    expect(m.level).toBeCloseTo(0.9);
    expect(m.reverbBus.mix).toBeCloseTo(0.3);
  });

  it('get_song_state renvoie le snapshot', async () => {
    const r = await dispatchSongTool('get_song_state', {});
    expect(r.isError).toBe(false);
    expect(r.content).toContain('mesures');
  });

  it('tool inconnu → isError', async () => {
    const r = await dispatchSongTool('nope', {});
    expect(r.isError).toBe(true);
  });
});
```

- [ ] **Step 2 : Lancer le test, vérifier l'échec**

Run: `npx vitest run src/renderer/arrangement/song-tutor.test.ts`
Expected: FAIL (`dispatchSongTool` introuvable).

- [ ] **Step 3 : Implémenter `song-tutor.ts`**

Create `src/renderer/arrangement/song-tutor.ts` :

```typescript
import type { ToolOutcome } from '../tutor/client';
import type { Song } from '../../shared/song-schema';
import type { LaneSlug } from '../../shared/song-schema';
import {
  AddLoopInput, AddClipInput, MoveClipInput, DeleteClipInput, DuplicateClipInput,
  SetSongBpmInput, SetLaneMixInput, SetMasterInput,
} from '../../shared/chat-schema';
import { useSongStore, type LaneRef } from './song-store';
import { usePatternStore } from '../store/pattern-store';
import { serializeSongSnapshot } from './song-snapshot';
import { LANES } from './lanes';

const SLUG_TO_REF = Object.fromEntries(LANES.map((l) => [l.slug, l.ref])) as Record<LaneSlug, LaneRef>;

const err = (e: { error: { message: string } }): ToolOutcome => ({
  content: `Entrée invalide : ${e.error.message}`,
  isError: true,
});

function clipsOf(song: Song, ref: LaneRef): { startBar: number; lengthBars: number }[] {
  if (typeof ref === 'object') return song.aux[ref.aux]?.clips ?? [];
  if (ref === 'lead') return song.lead?.clips ?? [];
  return song.lanes[ref].clips;
}

function totalClips(song: Song): number {
  return (
    song.lanes.reduce((n, l) => n + l.clips.length, 0) +
    (song.lead?.clips.length ?? 0) +
    song.aux.reduce((n, l) => n + l.clips.length, 0)
  );
}

// Applique un tool_use song sur le song-store. Détecte les no-ops (chevauchement, pas de place,
// index hors borne) pour renvoyer un tool_result d'erreur explicite → autocorrection LLM.
export async function dispatchSongTool(name: string, input: unknown): Promise<ToolOutcome> {
  const get = useSongStore.getState;
  switch (name) {
    case 'add_loop': {
      const r = AddLoopInput.safeParse(input);
      if (!r.success) return err(r);
      const before = totalClips(get().song);
      get().addClipsFromPattern(usePatternStore.getState().pattern, r.data.atBar);
      return totalClips(get().song) > before
        ? { content: `Boucle posée à la mesure ${r.data.atBar + 1}.`, isError: false }
        : { content: `Boucle non posée à la mesure ${r.data.atBar + 1} : chevauchement.`, isError: true };
    }
    case 'add_clip': {
      const r = AddClipInput.safeParse(input);
      if (!r.success) return err(r);
      const ref = SLUG_TO_REF[r.data.lane];
      const before = clipsOf(get().song, ref).length;
      get().drawClip(ref, r.data.atBar, r.data.lengthBars);
      return clipsOf(get().song, ref).length > before
        ? { content: `Clip ${r.data.lane} posé à la mesure ${r.data.atBar + 1}.`, isError: false }
        : { content: `Clip ${r.data.lane} non posé : chevauchement ou pas de place à la mesure ${r.data.atBar + 1}.`, isError: true };
    }
    case 'move_clip': {
      const r = MoveClipInput.safeParse(input);
      if (!r.success) return err(r);
      const ref = SLUG_TO_REF[r.data.lane];
      const clips = clipsOf(get().song, ref);
      if (r.data.index >= clips.length)
        return { content: `Index ${r.data.index} hors borne (${clips.length} clips sur ${r.data.lane}).`, isError: true };
      const wasAt = clips[r.data.index].startBar;
      get().moveClip(ref, r.data.index, r.data.toBar);
      const nowAt = clipsOf(get().song, ref)[r.data.index].startBar;
      return nowAt !== wasAt
        ? { content: `Clip ${r.data.lane} #${r.data.index} déplacé à la mesure ${nowAt + 1}.`, isError: false }
        : { content: `Clip ${r.data.lane} #${r.data.index} non déplacé : chevauchement ou déjà à la mesure ${r.data.toBar + 1}.`, isError: true };
    }
    case 'delete_clip': {
      const r = DeleteClipInput.safeParse(input);
      if (!r.success) return err(r);
      const ref = SLUG_TO_REF[r.data.lane];
      const clips = clipsOf(get().song, ref);
      if (r.data.index >= clips.length)
        return { content: `Index ${r.data.index} hors borne (${clips.length} clips sur ${r.data.lane}).`, isError: true };
      get().deleteClip(ref, r.data.index);
      return { content: `Clip ${r.data.lane} #${r.data.index} supprimé.`, isError: false };
    }
    case 'duplicate_clip': {
      const r = DuplicateClipInput.safeParse(input);
      if (!r.success) return err(r);
      const ref = SLUG_TO_REF[r.data.lane];
      const before = clipsOf(get().song, ref).length;
      if (r.data.index >= before)
        return { content: `Index ${r.data.index} hors borne (${before} clips sur ${r.data.lane}).`, isError: true };
      get().duplicateClip(ref, r.data.index);
      return clipsOf(get().song, ref).length > before
        ? { content: `Clip ${r.data.lane} #${r.data.index} dupliqué.`, isError: false }
        : { content: `Pas de place pour dupliquer le clip ${r.data.lane} #${r.data.index}.`, isError: true };
    }
    case 'set_song_bpm': {
      const r = SetSongBpmInput.safeParse(input);
      if (!r.success) return err(r);
      get().setBpm(r.data.bpm);
      return { content: `BPM du morceau réglé à ${get().song.bpm}.`, isError: false };
    }
    case 'set_lane_mix': {
      const r = SetLaneMixInput.safeParse(input);
      if (!r.success) return err(r);
      const ref = SLUG_TO_REF[r.data.lane];
      const done: string[] = [];
      if (r.data.level !== undefined) { get().setLevel(ref, r.data.level); done.push(`niveau ${r.data.level}`); }
      if (r.data.muted !== undefined) { get().setMute(ref, r.data.muted); done.push(r.data.muted ? 'muté' : 'démuté'); }
      if (r.data.solo !== undefined) { get().setSolo(ref, r.data.solo); done.push(r.data.solo ? 'solo on' : 'solo off'); }
      if (r.data.reverbSend !== undefined) { get().setLaneSend(ref, 'reverb', r.data.reverbSend); done.push(`rev ${r.data.reverbSend}`); }
      if (r.data.delaySend !== undefined) { get().setLaneSend(ref, 'delay', r.data.delaySend); done.push(`dly ${r.data.delaySend}`); }
      return done.length
        ? { content: `${r.data.lane} : ${done.join(', ')}.`, isError: false }
        : { content: 'Aucun réglage fourni pour set_lane_mix.', isError: true };
    }
    case 'set_master': {
      const r = SetMasterInput.safeParse(input);
      if (!r.success) return err(r);
      const m = r.data;
      const patch: Partial<{ sidechainAmount: number; sidechainRelease: number; level: number }> = {};
      if (m.sidechainAmount !== undefined) patch.sidechainAmount = m.sidechainAmount;
      if (m.sidechainRelease !== undefined) patch.sidechainRelease = m.sidechainRelease;
      if (m.level !== undefined) patch.level = m.level;
      if (Object.keys(patch).length) get().patchMaster(patch);
      if (m.reverbMix !== undefined) get().patchReverbBus({ mix: m.reverbMix });
      if (m.delayMix !== undefined) get().patchDelayBus({ mix: m.delayMix });
      const any = Object.keys(patch).length > 0 || m.reverbMix !== undefined || m.delayMix !== undefined;
      return any
        ? { content: 'Master mis à jour.', isError: false }
        : { content: 'Aucun réglage fourni pour set_master.', isError: true };
    }
    case 'get_song_state':
      return { content: serializeSongSnapshot(get().song, get().soloed), isError: false };
    default:
      return { content: `Tool song inconnu : ${name}`, isError: true };
  }
}
```

- [ ] **Step 4 : Lancer le test, vérifier le succès**

Run: `npx vitest run src/renderer/arrangement/song-tutor.test.ts`
Expected: PASS (13 tests).

- [ ] **Step 5 : Typecheck + commit**

```bash
npm run typecheck
git add src/renderer/arrangement/song-tutor.ts src/renderer/arrangement/song-tutor.test.ts
git commit -m ":sparkles: tuteur/song — dispatchSongTool (9 tools, feedback no-op) (#16)"
```

---

## Task 6 : `SONG_TOOLS` + system prompt arrangement

**Files:**
- Modify: `src/main/llm/tools.ts`
- Modify: `src/main/ipc/chat-handler.ts` (juste l'import, pour rester vert)
- Modify: `src/main/llm/system-prompt.ts`
- Test: (vérifié par typecheck + Task 7)

- [ ] **Step 1 : Renommer `TOOLS` → `PATTERN_TOOLS` et ajouter `SONG_TOOLS`**

Dans `src/main/llm/tools.ts`, remplacer `export const TOOLS: ToolDef[] = [` par `export const PATTERN_TOOLS: ToolDef[] = [`. Puis, après le `];` de fermeture (ligne 67), ajouter :

```typescript

const LANE_DOC =
  'lane (slug) parmi : kick, clap, hats, sub_bass, lead, rumble, pad, fx.';

export const SONG_TOOLS: ToolDef[] = [
  {
    name: 'add_loop',
    description:
      "Pose la BOUCLE courante de la sandbox (toutes les pistes du pattern) comme clips dans " +
      "l'arrangement, à partir de la mesure atBar (0 = première mesure). Équivaut au bouton " +
      "« Envoyer la boucle ». Échoue (no-op signalé) si ça chevauche des clips existants.",
    inputSchema: {
      type: 'object',
      properties: { atBar: { type: 'integer', minimum: 0, description: 'mesure de début (0-indexée)' } },
      required: ['atBar'],
    },
  },
  {
    name: 'add_clip',
    description:
      'Crée un clip VIDE (par défaut pour la lane) sur une seule lane, à atBar, de lengthBars mesures. ' +
      `${LANE_DOC} Le contenu fin (pas/notes) s'édite dans la sandbox. No-op si chevauchement / pas de place.`,
    inputSchema: {
      type: 'object',
      properties: {
        lane: { type: 'string', enum: ['kick', 'clap', 'hats', 'sub_bass', 'lead', 'rumble', 'pad', 'fx'] },
        atBar: { type: 'integer', minimum: 0 },
        lengthBars: { type: 'integer', minimum: 1 },
      },
      required: ['lane', 'atBar', 'lengthBars'],
    },
  },
  {
    name: 'move_clip',
    description:
      'Déplace le clip d’index `index` d’une lane vers la mesure toBar. ' +
      `${LANE_DOC} index = position du clip dans sa lane (cf. get_song_state). No-op si chevauchement.`,
    inputSchema: {
      type: 'object',
      properties: {
        lane: { type: 'string', enum: ['kick', 'clap', 'hats', 'sub_bass', 'lead', 'rumble', 'pad', 'fx'] },
        index: { type: 'integer', minimum: 0 },
        toBar: { type: 'integer', minimum: 0 },
      },
      required: ['lane', 'index', 'toBar'],
    },
  },
  {
    name: 'delete_clip',
    description: `Supprime le clip d’index index d’une lane. ${LANE_DOC}`,
    inputSchema: {
      type: 'object',
      properties: {
        lane: { type: 'string', enum: ['kick', 'clap', 'hats', 'sub_bass', 'lead', 'rumble', 'pad', 'fx'] },
        index: { type: 'integer', minimum: 0 },
      },
      required: ['lane', 'index'],
    },
  },
  {
    name: 'duplicate_clip',
    description: `Duplique le clip d’index index d’une lane juste après lui (premier emplacement libre). ${LANE_DOC}`,
    inputSchema: {
      type: 'object',
      properties: {
        lane: { type: 'string', enum: ['kick', 'clap', 'hats', 'sub_bass', 'lead', 'rumble', 'pad', 'fx'] },
        index: { type: 'integer', minimum: 0 },
      },
      required: ['lane', 'index'],
    },
  },
  {
    name: 'set_song_bpm',
    description: 'Règle le tempo du morceau (60-250 BPM).',
    inputSchema: {
      type: 'object',
      properties: { bpm: { type: 'number', minimum: 60, maximum: 250 } },
      required: ['bpm'],
    },
  },
  {
    name: 'set_lane_mix',
    description:
      'Règle le mixage d’une lane : level, muted, solo, reverbSend, delaySend (tous optionnels, 0-1 sauf bool). ' +
      `${LANE_DOC}`,
    inputSchema: {
      type: 'object',
      properties: {
        lane: { type: 'string', enum: ['kick', 'clap', 'hats', 'sub_bass', 'lead', 'rumble', 'pad', 'fx'] },
        level: { type: 'number', minimum: 0, maximum: 1 },
        muted: { type: 'boolean' },
        solo: { type: 'boolean' },
        reverbSend: { type: 'number', minimum: 0, maximum: 1 },
        delaySend: { type: 'number', minimum: 0, maximum: 1 },
      },
      required: ['lane'],
    },
  },
  {
    name: 'set_master',
    description:
      'Règle le bus master : sidechainAmount, sidechainRelease, level, reverbMix, delayMix (tous optionnels, 0-1).',
    inputSchema: {
      type: 'object',
      properties: {
        sidechainAmount: { type: 'number', minimum: 0, maximum: 1 },
        sidechainRelease: { type: 'number', minimum: 0, maximum: 1 },
        level: { type: 'number', minimum: 0, maximum: 1 },
        reverbMix: { type: 'number', minimum: 0, maximum: 1 },
        delayMix: { type: 'number', minimum: 0, maximum: 1 },
      },
    },
  },
  {
    name: 'get_song_state',
    description: "Retourne l'état courant de l'arrangement (song : lanes, clips, mixage). Aucun argument.",
    inputSchema: { type: 'object', properties: {} },
  },
];
```

- [ ] **Step 2 : Réparer l'import dans `chat-handler.ts` (rester vert)**

Dans `src/main/ipc/chat-handler.ts`, remplacer `import { TOOLS } from '../llm/tools';` par `import { PATTERN_TOOLS } from '../llm/tools';` et, dans l'appel `provider.chat({ ... tools: TOOLS, ... })`, remplacer `tools: TOOLS` par `tools: PATTERN_TOOLS`. (La sélection par surface arrive en Task 7.)

- [ ] **Step 3 : Étendre le system prompt**

Dans `src/main/llm/system-prompt.ts`, dans la constante `PERSONA`, juste avant la dernière ligne (`Réponds en français, de façon concise. Quand tu charges quelque chose, dis pourquoi.`), insérer ce paragraphe :

```
En vue Arrangement/Mixage, tu travailles sur le MORCEAU (song), pas sur la boucle : 8 lanes nommées
par slug (kick, clap, hats, sub_bass, lead, rumble, pad, fx) sur lesquelles on place des clips en
MESURES. add_loop pose la boucle courante de la sandbox à une mesure donnée (atBar, 0 = mesure 1) ;
add_clip crée un emplacement vide sur une lane (le contenu fin — pas/notes — s'édite dans la sandbox).
Arrange avec move_clip/duplicate_clip/delete_clip (index = position du clip dans sa lane, cf.
get_song_state) et mixe avec set_lane_mix (level/mute/solo/sends), set_master et set_song_bpm. Appelle
get_song_state si tu as besoin de l'état à jour de l'arrangement.
```

- [ ] **Step 4 : Typecheck + lancer la suite tools/prompt si présente**

Run: `npm run typecheck`
Expected: PASS. (Aucun test ne référence l'ancien nom `TOOLS` ; sinon, le mettre à jour.)

Vérifier qu'aucune référence à `TOOLS` ne subsiste :
Run: `grep -rn "\bTOOLS\b" src | grep -v PATTERN_TOOLS | grep -v SONG_TOOLS`
Expected: aucune ligne.

- [ ] **Step 5 : Commit**

```bash
git add src/main/llm/tools.ts src/main/llm/system-prompt.ts src/main/ipc/chat-handler.ts
git commit -m ":sparkles: tuteur/song — SONG_TOOLS + system prompt arrangement (#16)"
```

---

## Task 7 : `surface` côté main (sélection tools + libellé snapshot)

**Files:**
- Create: `src/main/ipc/chat-context.ts`
- Modify: `src/main/ipc/chat-handler.ts`
- Test: `src/main/ipc/chat-context.test.ts` (create)

- [ ] **Step 1 : Écrire le test (échec attendu)**

Create `src/main/ipc/chat-context.test.ts` :

```typescript
import { describe, it, expect } from 'vitest';
import { withSnapshot, toolsFor } from './chat-context';
import { PATTERN_TOOLS, SONG_TOOLS } from '../llm/tools';
import type { Message } from '../../shared/chat-schema';

const msgs: Message[] = [{ role: 'user', content: [{ type: 'text', text: 'salut' }] }];

describe('toolsFor', () => {
  it('song → SONG_TOOLS', () => {
    expect(toolsFor('song')).toBe(SONG_TOOLS);
  });
  it('pattern (et défaut) → PATTERN_TOOLS', () => {
    expect(toolsFor('pattern')).toBe(PATTERN_TOOLS);
  });
});

describe('withSnapshot', () => {
  it('libelle « sandbox » pour la surface pattern', () => {
    const out = withSnapshot(msgs, 'SNAP', 'pattern');
    const head = out[0].content[0];
    expect(head.type === 'text' && head.text).toContain('sandbox');
    expect(head.type === 'text' && head.text).toContain('SNAP');
  });
  it('libelle « arrangement » pour la surface song', () => {
    const out = withSnapshot(msgs, 'SNAP', 'song');
    const head = out[0].content[0];
    expect(head.type === 'text' && head.text).toContain('arrangement');
  });
  it('ne mute pas le tableau d’entrée', () => {
    withSnapshot(msgs, 'SNAP', 'song');
    expect(msgs[0].content.length).toBe(1);
  });
});
```

- [ ] **Step 2 : Lancer le test, vérifier l'échec**

Run: `npx vitest run src/main/ipc/chat-context.test.ts`
Expected: FAIL (`./chat-context` introuvable).

- [ ] **Step 3 : Créer `chat-context.ts` (helpers purs, sans Electron)**

Create `src/main/ipc/chat-context.ts` :

```typescript
import type { Message, ChatStartSurface } from '../../shared/chat-schema';
import type { ToolDef } from '../llm/types';
import { PATTERN_TOOLS, SONG_TOOLS } from '../llm/tools';

export function toolsFor(surface: ChatStartSurface): ToolDef[] {
  return surface === 'song' ? SONG_TOOLS : PATTERN_TOOLS;
}

// Injecte le snapshot en tête du dernier message user, avec un libellé selon la surface.
export function withSnapshot(messages: Message[], snapshot: string, surface: ChatStartSurface): Message[] {
  const label = surface === 'song' ? "[État courant de l'arrangement]" : '[État courant de la sandbox]';
  const copy = messages.map((m) => ({ ...m, content: [...m.content] }));
  for (let i = copy.length - 1; i >= 0; i--) {
    if (copy[i].role === 'user') {
      copy[i].content = [{ type: 'text', text: `${label}\n${snapshot}` }, ...copy[i].content];
      break;
    }
  }
  return copy;
}
```

- [ ] **Step 4 : Câbler `chat-handler.ts` sur les helpers + `surface`**

Dans `src/main/ipc/chat-handler.ts` :

1. Remplacer l'import `import { PATTERN_TOOLS } from '../llm/tools';` par :
   ```typescript
   import { withSnapshot, toolsFor } from './chat-context';
   import type { ChatStartSurface } from '../../shared/chat-schema';
   ```
2. Supprimer la fonction locale `withSnapshot` (lignes 22-35) — elle est maintenant dans `chat-context.ts`.
3. Élargir `StartPayload` :
   ```typescript
   interface StartPayload { requestId: string; messages: Message[]; snapshot: string; surface?: ChatStartSurface }
   ```
4. Dans le handler, remplacer la destructuration et l'appel provider :
   ```typescript
   const { requestId, messages, snapshot, surface = 'pattern' } = payload;
   ```
   et
   ```typescript
   const stream = provider.chat({
     system: buildSystemPrompt(),
     messages: withSnapshot(messages, snapshot, surface),
     tools: toolsFor(surface),
     signal: ctrl.signal,
   });
   ```

- [ ] **Step 5 : Lancer les tests, vérifier le succès**

Run: `npx vitest run src/main/ipc/chat-context.test.ts`
Expected: PASS (5 tests).

- [ ] **Step 6 : Typecheck + commit**

```bash
npm run typecheck
git add src/main/ipc/chat-context.ts src/main/ipc/chat-context.test.ts src/main/ipc/chat-handler.ts
git commit -m ":sparkles: tuteur/song — surface côté main (sélection tools + libellé snapshot) (#16)"
```

---

## Task 8 : `TutorClient` view-aware + délégation dispatch + preload

**Files:**
- Modify: `src/preload/index.ts`
- Modify: `src/renderer/tutor/client.ts`
- Test: `src/renderer/tutor/client.test.ts` (existant — ajouter un describe)

- [ ] **Step 1 : Écrire le test view-aware (échec attendu)**

Ajouter à la fin de `src/renderer/tutor/client.test.ts` :

```typescript
import { useUiStore } from '../store/ui-store';
import { useSongStore } from '../arrangement/song-store';

describe('TutorClient view-aware (surface selon la vue)', () => {
  beforeEach(() => {
    useChatStore.getState().reset();
    usePatternStore.getState().reset();
    useSongStore.getState().reset();
  });

  function mockBridge() {
    const calls: { surface?: string; snapshot: string }[] = [];
    const handlers: ((m: { requestId: string; chunk: unknown }) => void)[] = [];
    (window as unknown as { sideseek: unknown }).sideseek = {
      chat: {
        start: (p: { requestId: string; surface?: string; snapshot: string }) => {
          calls.push({ surface: p.surface, snapshot: p.snapshot });
          handlers.forEach((h) => h({ requestId: p.requestId, chunk: { type: 'done', stopReason: 'end_turn' } }));
        },
        onChunk: (cb: (m: { requestId: string; chunk: unknown }) => void) => {
          handlers.push(cb);
          return () => {};
        },
      },
    };
    return calls;
  }

  it('vue sandbox → surface pattern + snapshot pattern', async () => {
    const calls = mockBridge();
    useUiStore.getState().setView('sandbox');
    await new TutorClient().send('salut');
    expect(calls[0].surface).toBe('pattern');
    expect(calls[0].snapshot).toContain('pas'); // entête pattern : « … pas »
    delete (window as unknown as { sideseek?: unknown }).sideseek;
  });

  it('vue arrangement → surface song + snapshot song', async () => {
    const calls = mockBridge();
    useUiStore.getState().setView('arrangement');
    await new TutorClient().send('salut');
    expect(calls[0].surface).toBe('song');
    expect(calls[0].snapshot).toContain('mesures'); // entête song : « … mesures »
    delete (window as unknown as { sideseek?: unknown }).sideseek;
  });
});
```

- [ ] **Step 2 : Lancer le test, vérifier l'échec**

Run: `npx vitest run src/renderer/tutor/client.test.ts`
Expected: FAIL (snapshot song non envoyé ; `surface` absent → undefined).

- [ ] **Step 3 : Élargir le type `chat.start` dans le preload**

Dans `src/preload/index.ts` :
1. Ajouter à l'import chat-schema : `import type { ChatChunk, Message, ChatStartSurface } from '../shared/chat-schema';`
2. Remplacer la signature de `start` :
   ```typescript
   start: (payload: { requestId: string; messages: Message[]; snapshot: string; surface: ChatStartSurface }): void =>
     ipcRenderer.send('chat:start', payload),
   ```

- [ ] **Step 4 : Rendre `oneTurn` view-aware et déléguer le dispatch**

Dans `src/renderer/tutor/client.ts` :

1. Ajouter les imports :
   ```typescript
   import { useUiStore } from '../store/ui-store';
   import { useSongStore } from '../arrangement/song-store';
   import { serializeSongSnapshot } from '../arrangement/song-snapshot';
   import { dispatchSongTool } from '../arrangement/song-tutor';
   import type { ChatStartSurface } from '../../shared/chat-schema';
   ```

2. En tête du fichier (après les imports), ajouter l'ensemble des noms de tools song :
   ```typescript
   const SONG_TOOL_NAMES = new Set([
     'add_loop', 'add_clip', 'move_clip', 'delete_clip', 'duplicate_clip',
     'set_song_bpm', 'set_lane_mix', 'set_master', 'get_song_state',
   ]);
   ```

3. Au tout début de `dispatchTool`, déléguer les tools song :
   ```typescript
   export async function dispatchTool(name: string, input: unknown): Promise<ToolOutcome> {
     if (SONG_TOOL_NAMES.has(name)) return dispatchSongTool(name, input);
     switch (name) {
       // … cas pattern existants inchangés …
   ```

4. Dans `oneTurn`, remplacer la construction du snapshot et l'appel `chat.start`. Remplacer :
   ```typescript
   const { messages } = useChatStore.getState();
   const snapshot = serializeSnapshot(usePatternStore.getState().pattern);
   ```
   par :
   ```typescript
   const { messages } = useChatStore.getState();
   const surface: ChatStartSurface = useUiStore.getState().view === 'sandbox' ? 'pattern' : 'song';
   const snapshot =
     surface === 'song'
       ? serializeSongSnapshot(useSongStore.getState().song, useSongStore.getState().soloed)
       : serializeSnapshot(usePatternStore.getState().pattern);
   ```
   et l'appel :
   ```typescript
   chat.start({ requestId, messages, snapshot, surface });
   ```

> ⚠ Cycle d'import : `client.ts` importe `dispatchSongTool` (valeur) depuis `song-tutor.ts`, qui importe `type { ToolOutcome }` depuis `client.ts`. L'import de type est effacé à la compilation → pas de cycle runtime. Garder `import type` dans `song-tutor.ts`.

- [ ] **Step 5 : Lancer les tests, vérifier le succès**

Run: `npx vitest run src/renderer/tutor/client.test.ts`
Expected: PASS (anciens + 2 nouveaux).

- [ ] **Step 6 : Typecheck + commit**

```bash
npm run typecheck
git add src/preload/index.ts src/renderer/tutor/client.ts src/renderer/tutor/client.test.ts
git commit -m ":sparkles: tuteur/song — TutorClient view-aware + délégation dispatch (#16)"
```

---

## Task 9 : Vérification globale + validation manuelle

- [ ] **Step 1 : Suite complète + typecheck**

Run: `npm run typecheck && npx vitest run`
Expected: PASS (442 tests existants + nouveaux, 0 échec).

- [ ] **Step 2 : Validation manuelle dans la fenêtre Electron**

Invoquer la skill `/sideseek-debug`. Lancer `npm run dev`, ouvrir la fenêtre Electron (WSLg), passer en vue **Arrangement**, demander au tuteur (provider configuré) : « pose la boucle au début et mets le kick un peu plus fort ». Vérifier :
- le tuteur reçoit un snapshot song (clips/lanes), pas pattern ;
- un `add_loop` + un `set_lane_mix` s'appliquent visiblement dans l'arrangement/mixage ;
- une demande impossible (déplacer un clip sur un autre) renvoie un message d'erreur exploité par le tuteur.

> Hors Electron (navigateur) l'IPC chat est absent (erreur attendue) — la validation tuteur exige la fenêtre Electron.

- [ ] **Step 3 : Pas de commit ici** (validation seulement ; les commits sont par task).

---

## Self-Review (effectué à la rédaction)

- **Couverture spec :** snapshot song (T2), 9 tools + Zod (T4/T5), feedback no-op (T5), slugs+invariant (T1), setMute/setSolo (T3), SONG_TOOLS+prompt (T6), surface main (T7), client view-aware + preload (T8). ✅
- **Placeholders :** aucun — code complet par étape. ✅
- **Cohérence des types :** `ToolOutcome` (réutilisé de `client.ts`), `LaneRef`, `LaneSlug`, `ChatStartSurface`, noms de tools alignés entre `SONG_TOOLS` (T6), Zod (T4), `dispatchSongTool` (T5), `SONG_TOOL_NAMES` (T8). ✅
- **Risque connu :** import croisé client↔song-tutor résolu par `import type` (noté T8). ✅
```
