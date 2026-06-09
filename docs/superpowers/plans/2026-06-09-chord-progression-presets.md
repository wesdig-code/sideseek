# Chord Progression Presets Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ajouter une 5ᵉ catégorie de preset `progression` (suite d'accords + tonalité, sans timbre ni drums), chargeable depuis le PresetBrowser et par le tuteur (via `load_preset` et un nouveau tool `load_progression`), avec ~12 progressions shippées pour les 5 genres Tier-1.

**Architecture:** Le schéma Zod partagé (`src/shared/preset-schema.ts`) gagne une variante `progression`. Une action store non destructive `applyProgression` écrit `lead.notes/velocities/key` en préservant le timbre (crée un lead par défaut si absent). `apply.ts` route la catégorie ; le tuteur dispose d'un tool granulaire `load_progression`. La compatibilité de longueur (16 vs 32 pas) est stricte : échec visible au PresetBrowser (bouton grisé) et au dispatch tuteur (tool_result d'erreur), avec un no-op défensif dans le store.

**Tech Stack:** TypeScript, Zod, Zustand, React, Vitest. Toolchain WSL (node v24 via nvm).

---

## Toolchain — comment lancer les commandes

Le projet vit sur le FS WSL et **doit** utiliser le node WSL.

- **Depuis un shell WSL** (cas normal) : `cd ~/dev/sideseek && <cmd>`.
- **Depuis un process win32** (agent Claude Code) : préfixer par
  `wsl -e bash -lic 'cd ~/dev/sideseek && <cmd>'`.

Dans les steps ci-dessous les commandes sont données en forme WSL-directe (`npm …`,
`npx …`). Si tu exécutes depuis win32, enveloppe-les comme ci-dessus.

Lancer **un seul fichier de test** : `npx vitest run <chemin>`
Lancer **un test nommé** : `npx vitest run <chemin> -t "<extrait du it()>"`

---

## File Structure

| Fichier | Action | Responsabilité |
|---|---|---|
| `src/shared/preset-schema.ts` | Modify | Ajoute la variante `progression` à `PresetSchema`. |
| `src/shared/preset-schema.test.ts` | Modify | Tests de validation de la variante `progression`. |
| `src/renderer/store/pattern-store.ts` | Modify | Action `applyProgression` (+ entrée d'interface). |
| `src/renderer/store/pattern-store.test.ts` | Modify | Tests de `applyProgression`. |
| `src/renderer/presets/apply.ts` | Modify | `case 'progression'` dans `applyPreset`. |
| `src/renderer/presets/apply.test.ts` | Modify | Tests d'application d'un preset progression. |
| `src/shared/chat-schema.ts` | Modify | `LoadProgressionInput`, enum `category` étendu, `ToolName`. |
| `src/renderer/tutor/client.ts` | Modify | Dispatch `load_progression` + garde compat dans `load_preset`. |
| `src/renderer/tutor/client.test.ts` | Modify | Tests dispatch `load_progression` + garde. |
| `src/main/llm/tools.ts` | Modify | Déclaration du tool `load_progression`, enum `list_presets`, desc `load_preset`. |
| `src/main/llm/system-prompt.ts` | Modify | Documente `load_progression` dans le persona. |
| `src/renderer/screens/Screen4PresetBrowser.tsx` | Modify | Catégorie Progression, visualizer, grisage si incompatible. |
| `resources/presets/<genre>/progression-*.json` | Create ×12 | Contenu shippé (2-3 progs / genre Tier-1). |
| `src/main/presets/real-presets.test.ts` | Modify | Compteurs + catégories attendues avec progressions. |

---

## Task 1: Schéma — variante `progression`

**Files:**
- Modify: `src/shared/preset-schema.ts`
- Test: `src/shared/preset-schema.test.ts`

- [ ] **Step 1: Écrire les tests qui échouent**

Ajouter un nouveau `describe` à la fin de `src/shared/preset-schema.test.ts`. **Ne pas
redéclarer les imports** : `describe/it/expect` (vitest) et `PresetSchema` sont déjà importés
en tête du fichier — réutilise-les. Coller uniquement la const + le `describe` ci-dessous :

```ts
const baseProg = {
  id: 'p-prog',
  name: 'Prog',
  subGenre: 'trance',
  category: 'progression' as const,
  numSteps: 16 as const,
  notes: Array.from({ length: 16 }, (_, i) => (i % 4 === 0 ? ['A3', 'C4', 'E4'] : [])),
  velocities: Array(16).fill(0.8),
  key: { root: 'A' as const, scale: 'minor' as const },
};

describe('PresetSchema — progression', () => {
  it('accepte une progression valide', () => {
    expect(PresetSchema.safeParse(baseProg).success).toBe(true);
  });

  it('rejette notes.length ≠ numSteps', () => {
    const bad = { ...baseProg, notes: baseProg.notes.slice(0, 8) };
    expect(PresetSchema.safeParse(bad).success).toBe(false);
  });

  it('rejette velocities.length ≠ numSteps', () => {
    const bad = { ...baseProg, velocities: Array(8).fill(0.8) };
    expect(PresetSchema.safeParse(bad).success).toBe(false);
  });

  it('rejette une hauteur invalide (bémol)', () => {
    const notes = [...baseProg.notes];
    notes[0] = ['Ab3'];
    expect(PresetSchema.safeParse({ ...baseProg, notes }).success).toBe(false);
  });

  it('rejette un numSteps hors {16,32}', () => {
    const bad = { ...baseProg, numSteps: 24 };
    expect(PresetSchema.safeParse(bad).success).toBe(false);
  });

  it('accepte une progression 32 pas', () => {
    const prog32 = {
      ...baseProg,
      numSteps: 32 as const,
      notes: Array.from({ length: 32 }, (_, i) => (i % 8 === 0 ? ['D3', 'F3', 'A3'] : [])),
      velocities: Array(32).fill(0.8),
      key: { root: 'D' as const, scale: 'minor' as const },
    };
    expect(PresetSchema.safeParse(prog32).success).toBe(true);
  });
});
```

- [ ] **Step 2: Lancer les tests → échec attendu**

Run: `npx vitest run src/shared/preset-schema.test.ts -t progression`
Expected: FAIL — la variante `progression` n'existe pas, donc le discriminant est rejeté
(`safeParse(baseProg).success` vaut `false` au lieu de `true`).

- [ ] **Step 3: Ajouter la variante au schéma**

Dans `src/shared/preset-schema.ts`, importer `ROOT_NAMES`, `SCALE_NAMES`, `parsePitch`
depuis `./scales` (ajouter à l'import existant ou créer la ligne) :

```ts
import { ROOT_NAMES, SCALE_NAMES, parsePitch } from './scales';
```

Ajouter la variante dans le tableau de `discriminatedUnion('category', [ … ])` de
`PresetSchema`, après la variante `lead` :

```ts
    z.object({
      ...meta,
      category: z.literal('progression'),
      numSteps: z.union([z.literal(16), z.literal(32)]),
      notes: z.array(z.array(z.string())),
      velocities: z.array(z.number().min(0).max(1)),
      key: z.object({ root: z.enum(ROOT_NAMES), scale: z.enum(SCALE_NAMES) }),
    }),
```

Puis, dans le `superRefine` global qui suit l'union, ajouter une branche `progression`
(après les branches `kit` / `bass`) :

```ts
    } else if (p.category === 'progression') {
      if (p.notes.length !== p.numSteps)
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['notes'], message: `notes doit avoir ${p.numSteps} cases` });
      if (p.velocities.length !== p.numSteps)
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['velocities'], message: `velocities doit avoir ${p.numSteps} cases` });
      for (const cell of p.notes)
        for (const pitch of cell)
          if (!parsePitch(pitch))
            ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['notes'], message: `hauteur invalide : "${pitch}"` });
    }
```

- [ ] **Step 4: Lancer les tests → succès attendu**

Run: `npx vitest run src/shared/preset-schema.test.ts`
Expected: PASS (tous, y compris les nouveaux `progression`).

- [ ] **Step 5: Commit**

```bash
git add src/shared/preset-schema.ts src/shared/preset-schema.test.ts
git commit -m ":sparkles: schema — catégorie de preset progression (accords + tonalité)"
```

---

## Task 2: Store — action `applyProgression`

**Files:**
- Modify: `src/renderer/store/pattern-store.ts`
- Test: `src/renderer/store/pattern-store.test.ts`

`applyProgression(notes, velocities, key)` écrit la progression dans le lead via le helper
`withLead` existant (qui crée un lead `makeEmptyLead` si absent), **en préservant** le timbre
(voiceType, synthParams, filter, sends, level). Garde défensive : no-op si
`notes.length !== pattern.numSteps`. Ne touche **pas** `selectedLeadPreset` (une progression
n'est pas un preset de timbre).

- [ ] **Step 1: Écrire les tests qui échouent**

Ajouter un nouveau `describe` à `src/renderer/store/pattern-store.test.ts`. **Ne pas
redéclarer les imports** : `describe/it/expect/beforeEach` et `usePatternStore` sont déjà
importés en tête du fichier. Coller uniquement la const + le `describe` ci-dessous :

```ts
const prog16 = {
  notes: Array.from({ length: 16 }, (_, i) => (i % 4 === 0 ? ['A3', 'C4', 'E4'] : [])),
  velocities: Array(16).fill(0.7),
  key: { root: 'A' as const, scale: 'minor' as const },
};

describe('applyProgression', () => {
  beforeEach(() => usePatternStore.getState().reset());

  it('crée un lead par défaut (supersaw) et écrit notes/velocities/key', () => {
    expect(usePatternStore.getState().pattern.lead).toBeNull();
    usePatternStore.getState().applyProgression(prog16.notes, prog16.velocities, prog16.key);
    const lead = usePatternStore.getState().pattern.lead!;
    expect(lead.notes[0]).toEqual(['A3', 'C4', 'E4']);
    expect(lead.notes[1]).toEqual([]);
    expect(lead.velocities[0]).toBe(0.7);
    expect(lead.key).toEqual({ root: 'A', scale: 'minor' });
    expect(lead.voiceType).toBe('supersaw');
  });

  it('préserve le timbre du lead existant (voiceType + synthParams)', () => {
    usePatternStore.getState().setLeadVoiceType('fmPiano');
    usePatternStore.getState().setLeadParam('bell', 0.9);
    usePatternStore.getState().applyProgression(prog16.notes, prog16.velocities, prog16.key);
    const lead = usePatternStore.getState().pattern.lead!;
    expect(lead.voiceType).toBe('fmPiano');
    expect(lead.synthParams.bell).toBe(0.9);
    expect(lead.notes[0]).toEqual(['A3', 'C4', 'E4']);
  });

  it('no-op si la longueur ne correspond pas au numSteps courant', () => {
    // pattern courant = 16 pas ; on tente une prog 32 pas
    const notes32 = Array.from({ length: 32 }, () => [] as string[]);
    usePatternStore.getState().applyProgression(notes32, Array(32).fill(0.8), prog16.key);
    expect(usePatternStore.getState().pattern.lead).toBeNull();
  });

  it('ne modifie pas selectedLeadPreset', () => {
    usePatternStore.getState().applyProgression(prog16.notes, prog16.velocities, prog16.key);
    expect(usePatternStore.getState().selectedLeadPreset).toBeNull();
  });
});
```

- [ ] **Step 2: Lancer les tests → échec attendu**

Run: `npx vitest run src/renderer/store/pattern-store.test.ts -t applyProgression`
Expected: FAIL — `applyProgression is not a function`.

- [ ] **Step 3: Déclarer l'action dans l'interface**

Dans `src/renderer/store/pattern-store.ts`, ajouter à l'interface `PatternState`, juste après
la ligne `applyLeadSound: (sound: LeadVoiceSound, presetId?: string | null) => void;` :

```ts
  applyProgression: (notes: string[][], velocities: number[], key: LeadTrack['key']) => void;
```

- [ ] **Step 4: Implémenter l'action**

Dans `src/renderer/store/pattern-store.ts`, ajouter l'implémentation juste après
`applyLeadSound: …` (avant la fermeture `}))` du `create`) :

```ts
  // Écrit une progression d'accords dans le lead en préservant le timbre.
  // Crée un lead par défaut (supersaw) si absent. No-op si la longueur ne matche pas
  // le numSteps courant (la compatibilité est garantie en amont : UI grisée, dispatch tuteur).
  applyProgression: (notes, velocities, key) =>
    set((s) => {
      if (notes.length !== s.pattern.numSteps) return {};
      return { pattern: withLead(s.pattern, (l) => ({ ...l, notes, velocities, key })) };
    }),
```

- [ ] **Step 5: Lancer les tests → succès attendu**

Run: `npx vitest run src/renderer/store/pattern-store.test.ts`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add src/renderer/store/pattern-store.ts src/renderer/store/pattern-store.test.ts
git commit -m ":sparkles: store — applyProgression (notes/key, timbre préservé)"
```

---

## Task 3: `apply.ts` — router la catégorie `progression`

**Files:**
- Modify: `src/renderer/presets/apply.ts`
- Test: `src/renderer/presets/apply.test.ts`

- [ ] **Step 1: Écrire les tests qui échouent**

Ajouter ces `it(...)` dans le `describe('applyPreset', …)` de
`src/renderer/presets/apply.test.ts` :

```ts
  it('progression → écrit les notes/key dans le lead, préserve le timbre', () => {
    usePatternStore.getState().setLeadVoiceType('soft');
    const prog: Preset = {
      id: 'pr', name: 'Prog', subGenre: 'trance', category: 'progression', numSteps: 16,
      notes: Array.from({ length: 16 }, (_, i) => (i % 4 === 0 ? ['A3', 'C4', 'E4'] : [])),
      velocities: Array(16).fill(0.8),
      key: { root: 'A', scale: 'minor' },
    };
    applyPreset(prog);
    const lead = usePatternStore.getState().pattern.lead!;
    expect(lead.notes[0]).toEqual(['A3', 'C4', 'E4']);
    expect(lead.key).toEqual({ root: 'A', scale: 'minor' });
    expect(lead.voiceType).toBe('soft'); // timbre préservé
  });

  it('progression incompatible (numSteps) → n’altère pas le lead', () => {
    // pattern initial = 16 pas (INITIAL_PATTERN embarque déjà un lead) ; prog 32 → no-op.
    const before = usePatternStore.getState().pattern.lead;
    const prog: Preset = {
      id: 'pr32', name: 'Prog32', subGenre: 'drum-and-bass', category: 'progression', numSteps: 32,
      notes: Array.from({ length: 32 }, () => []),
      velocities: Array(32).fill(0.8),
      key: { root: 'D', scale: 'minor' },
    };
    applyPreset(prog);
    expect(usePatternStore.getState().pattern.lead).toBe(before); // référence inchangée
  });
```

- [ ] **Step 2: Lancer les tests → échec attendu**

Run: `npx vitest run src/renderer/presets/apply.test.ts -t progression`
Expected: FAIL — pas de `case 'progression'` (le switch ne fait rien / TS exhaustif KO).

- [ ] **Step 3: Ajouter le case dans `applyPreset`**

Dans `src/renderer/presets/apply.ts`, étendre la déstructuration des actions et ajouter le
case. Remplacer la ligne :

```ts
  const { applyVoiceSound, loadPattern, applyLeadSound } = usePatternStore.getState();
```

par :

```ts
  const { applyVoiceSound, loadPattern, applyLeadSound, applyProgression } = usePatternStore.getState();
```

Puis ajouter, dans le `switch (preset.category)`, après le `case 'lead':` :

```ts
    case 'progression':
      // applyProgression no-op si numSteps incompatible (le PresetBrowser grise déjà le
      // bouton et le dispatch tuteur renvoie une erreur → pas d'application silencieuse ici).
      applyProgression(preset.notes, preset.velocities, preset.key);
      break;
```

- [ ] **Step 4: Lancer les tests → succès attendu**

Run: `npx vitest run src/renderer/presets/apply.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/renderer/presets/apply.ts src/renderer/presets/apply.test.ts
git commit -m ":sparkles: apply — route la catégorie progression vers applyProgression"
```

---

## Task 4: chat-schema — input du tool + enums

**Files:**
- Modify: `src/shared/chat-schema.ts`

Pas de test dédié (schéma trivial ; couvert par Task 5 via le dispatch). Ce sont des
constantes partagées main↔renderer.

- [ ] **Step 1: Étendre les schémas et types**

Dans `src/shared/chat-schema.ts` :

a) En tête, étendre l'import pour récupérer les énumérations de tonalité :

```ts
import { ROOT_NAMES, SCALE_NAMES } from './scales';
```

b) Remplacer la définition de `ListPresetsInput` pour ajouter `'progression'` à l'enum :

```ts
export const ListPresetsInput = z.object({
  subGenre: z.string().optional(),
  category: z.enum(['kit', 'bass', 'pattern', 'lead', 'progression']).optional(),
});
```

c) Ajouter, après `GetCurrentStateInput`, le schéma d'entrée du nouveau tool :

```ts
// load_progression : écrit une progression d'accords dans le lead (timbre préservé).
// velocities optionnel → 0.8 par pas. La cohérence de longueur avec le numSteps courant
// est vérifiée au dispatch (renderer), pas ici.
export const LoadProgressionInput = z.object({
  notes: z.array(z.array(z.string())),
  velocities: z.array(z.number().min(0).max(1)).optional(),
  key: z.object({ root: z.enum(ROOT_NAMES), scale: z.enum(SCALE_NAMES) }),
});
```

d) Étendre le type `ToolName` :

```ts
export type ToolName = 'load_pattern' | 'load_preset' | 'list_presets' | 'get_current_state' | 'load_progression';
```

- [ ] **Step 2: Vérifier le typecheck**

Run: `npm run typecheck`
Expected: PASS (aucune erreur). Si erreur sur un `switch`/`Record` exhaustif ailleurs, c'est
attendu d'être résolu dans les tâches suivantes (5, 7) — relancer après.

- [ ] **Step 3: Commit**

```bash
git add src/shared/chat-schema.ts
git commit -m ":sparkles: chat-schema — LoadProgressionInput + enum progression"
```

---

## Task 5: Tutor client — dispatch `load_progression` + garde `load_preset`

**Files:**
- Modify: `src/renderer/tutor/client.ts`
- Test: `src/renderer/tutor/client.test.ts`

- [ ] **Step 1: Écrire les tests qui échouent**

Ajouter ces `it(...)` dans le `describe('dispatchTool', …)` de
`src/renderer/tutor/client.test.ts`. Le mock de `../presets/client` existe déjà en tête du
fichier (il faut y **ajouter** une progression incompatible pour tester la garde de
`load_preset`). Remplacer le tableau `presets:` du `vi.mock` en tête par :

```ts
vi.mock('../presets/client', () => ({
  listPresets: vi.fn(async () => ({
    presets: [
      {
        source: 'shipped',
        preset: {
          id: 'forest-bass',
          name: 'Forest Bass',
          subGenre: 'forest',
          category: 'bass',
          voice: INITIAL_PATTERN.tracks[3],
        },
      },
      {
        source: 'shipped',
        preset: {
          id: 'dnb-prog-32',
          name: 'DnB Prog',
          subGenre: 'drum-and-bass',
          category: 'progression',
          numSteps: 32,
          notes: Array.from({ length: 32 }, () => []),
          velocities: Array(32).fill(0.8),
          key: { root: 'D', scale: 'minor' },
        },
      },
    ],
    invalid: [],
  })),
}));
```

Puis ajouter les tests :

```ts
  it('load_progression valide écrit les notes dans le lead (16 pas)', async () => {
    const notes = Array.from({ length: 16 }, (_, i) => (i % 4 === 0 ? ['A3', 'C4', 'E4'] : []));
    const r = await dispatchTool('load_progression', { notes, key: { root: 'A', scale: 'minor' } });
    expect(r.isError).toBe(false);
    const lead = usePatternStore.getState().pattern.lead!;
    expect(lead.notes[0]).toEqual(['A3', 'C4', 'E4']);
    expect(lead.velocities[0]).toBe(0.8); // défaut appliqué
  });

  it('load_progression longueur ≠ numSteps courant → erreur, lead inchangé', async () => {
    const before = usePatternStore.getState().pattern.lead;
    const r = await dispatchTool('load_progression', {
      notes: Array.from({ length: 32 }, () => []),
      key: { root: 'A', scale: 'minor' },
    });
    expect(r.isError).toBe(true);
    expect(usePatternStore.getState().pattern.lead).toBe(before);
  });

  it('load_preset progression incompatible (32 vs 16) → erreur', async () => {
    const before = usePatternStore.getState().pattern.lead;
    const r = await dispatchTool('load_preset', { presetId: 'dnb-prog-32' });
    expect(r.isError).toBe(true);
    expect(usePatternStore.getState().pattern.lead).toBe(before);
  });
```

- [ ] **Step 2: Lancer les tests → échec attendu**

Run: `npx vitest run src/renderer/tutor/client.test.ts -t progression`
Expected: FAIL — `load_progression` renvoie `Tool inconnu`, et `load_preset` applique sans
garde.

- [ ] **Step 3: Implémenter le dispatch et la garde**

Dans `src/renderer/tutor/client.ts` :

a) Étendre l'import de `chat-schema` :

```ts
import { LoadPatternInput, LoadPresetInput, ListPresetsInput, LoadProgressionInput } from '../../shared/chat-schema';
```

b) Dans le `case 'load_preset'`, après avoir trouvé `found`, insérer la garde de
compatibilité **avant** `applyPreset` :

```ts
      if (!found) return { content: `Preset "${r.data.presetId}" introuvable.`, isError: true };
      if (found.preset.category === 'progression') {
        const numSteps = usePatternStore.getState().pattern.numSteps;
        if (found.preset.numSteps !== numSteps)
          return {
            content: `Progression "${found.preset.name}" en ${found.preset.numSteps} pas incompatible avec le pattern courant (${numSteps} pas).`,
            isError: true,
          };
      }
      applyPreset(found.preset, presets);
```

c) Ajouter un nouveau `case` dans le `switch (name)`, par exemple après `case 'load_pattern'` :

```ts
    case 'load_progression': {
      const r = LoadProgressionInput.safeParse(input);
      if (!r.success) return { content: `Progression invalide : ${r.error.message}`, isError: true };
      const numSteps = usePatternStore.getState().pattern.numSteps;
      if (r.data.notes.length !== numSteps)
        return {
          content: `La progression doit faire ${numSteps} pas (reçu ${r.data.notes.length}).`,
          isError: true,
        };
      const velocities = r.data.velocities ?? Array(numSteps).fill(0.8);
      if (velocities.length !== numSteps)
        return { content: `velocities doit faire ${numSteps} pas.`, isError: true };
      usePatternStore.getState().applyProgression(r.data.notes, velocities, r.data.key);
      return { content: 'Progression chargée.', isError: false };
    }
```

- [ ] **Step 4: Lancer les tests → succès attendu**

Run: `npx vitest run src/renderer/tutor/client.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/renderer/tutor/client.ts src/renderer/tutor/client.test.ts
git commit -m ":sparkles: tuteur — dispatch load_progression + garde compat load_preset"
```

---

## Task 6: Déclaration du tool côté LLM + system prompt

**Files:**
- Modify: `src/main/llm/tools.ts`
- Modify: `src/main/llm/system-prompt.ts`

Ces fichiers définissent ce que le LLM voit (descriptions + JSON Schema des tools). Pas de
test unitaire (texte de prompt) ; couvert indirectement par la suite.

- [ ] **Step 1: Déclarer le tool et étendre les enums dans `tools.ts`**

Dans `src/main/llm/tools.ts`, ajouter un objet au tableau `TOOLS` (après `load_pattern`) :

```ts
  {
    name: 'load_progression',
    description:
      'Écrit une progression d’accords dans la piste lead SANS toucher aux drums, à la basse ' +
      'ni au timbre du lead (crée un lead supersaw par défaut s’il n’y en a pas). À privilégier ' +
      'sur load_pattern quand tu veux seulement changer la mélodie/les accords. ' +
      'notes : tableau de longueur = numSteps courant (16 ou 32 ; voir get_current_state), ' +
      'chaque case = liste de hauteurs simultanées (dièses uniquement, ex. "A3","C4","E4" ; ' +
      'octaves C2–C6), [] = pas silencieux. velocities optionnel (longueur numSteps, défaut 0.8). ' +
      'key { root, scale } (scale parmi minor, major, dorian, phrygian, harmonicMinor). ' +
      'Une longueur ≠ numSteps courant fait échouer le chargement.',
    inputSchema: { type: 'object', additionalProperties: true },
  },
```

Étendre l'enum de `list_presets` (propriété `category`) :

```ts
        category: { type: 'string', enum: ['kit', 'bass', 'pattern', 'lead', 'progression'] },
```

Mettre à jour la description de `list_presets` :

```ts
      'Liste les presets disponibles, filtrables par sous-genre et/ou catégorie (kit, bass, pattern, lead, progression).',
```

Mettre à jour la description de `load_preset` pour mentionner la progression (ajouter une
phrase) :

```ts
      'Charge un preset existant par son id. Un kit échange les sons des 3 voix drum, un bass ' +
      'échange le son de la basse (le rythme courant est préservé), un lead échange le son de la ' +
      'piste mélodique (notes préservées), une progression échange les accords du lead (timbre ' +
      'préservé ; doit avoir la même longueur que le pattern courant), un pattern remplace tout. ' +
      'Utilise list_presets pour connaître les ids disponibles.',
```

- [ ] **Step 2: Documenter dans le persona**

Dans `src/main/llm/system-prompt.ts`, à la fin du paragraphe du `PERSONA` qui parle du lead
(celui qui finit par « Utilise load_pattern (champ lead) pour écrire une mélodie. »),
remplacer cette dernière phrase par :

```ts
Utilise load_progression pour écrire/changer uniquement la mélodie ou les accords (drums, basse et timbre du lead préservés) ; réserve load_pattern (champ lead) à un morceau de départ complet. Des progressions toutes faites sont aussi disponibles via list_presets/load_preset (catégorie progression).`;
```

- [ ] **Step 3: Vérifier le typecheck**

Run: `npm run typecheck`
Expected: PASS.

- [ ] **Step 4: Commit**

```bash
git add src/main/llm/tools.ts src/main/llm/system-prompt.ts
git commit -m ":sparkles: tuteur — tool load_progression + doc persona"
```

---

## Task 7: PresetBrowser — catégorie Progression + grisage si incompatible

**Files:**
- Modify: `src/renderer/screens/Screen4PresetBrowser.tsx`

Pas de test unitaire (composant visuel statique câblé ; le reste de la chaîne est couvert).

- [ ] **Step 1: Étendre catégories + label**

Dans `src/renderer/screens/Screen4PresetBrowser.tsx` :

Remplacer :

```ts
const CATEGORIES = ['Kit', 'Bass', 'Pattern', 'Lead'] as const;
const CAT_LABEL: Record<Preset['category'], string> = { kit: 'Kit', bass: 'Bass', pattern: 'Pattern', lead: 'Lead' };
```

par :

```ts
const CATEGORIES = ['Kit', 'Bass', 'Pattern', 'Lead', 'Progression'] as const;
const CAT_LABEL: Record<Preset['category'], string> = { kit: 'Kit', bass: 'Bass', pattern: 'Pattern', lead: 'Lead', progression: 'Progression' };
```

- [ ] **Step 2: Importer le store et lire le numSteps courant**

Ajouter l'import en tête :

```ts
import { usePatternStore } from '../store/pattern-store';
```

Dans le composant `Screen4PresetBrowser`, ajouter au début (avec les autres hooks) :

```ts
  const numSteps = usePatternStore((s) => s.pattern.numSteps);
```

- [ ] **Step 3: Helper visualizer pour progression + rendu de la ligne**

Ajouter ce helper près de `gridRows` :

```ts
// Ligne GridMini (8 cols) à partir de l'occupation des pas d'une progression.
function progRow(p: Preset & { category: 'progression' }): number[][] {
  return [Array.from({ length: 8 }, (_, i) => {
    const idx = Math.floor((i * p.notes.length) / 8);
    return p.notes[idx] && p.notes[idx].length > 0 ? 1 : 0;
  })];
}
```

Modifier la signature de `PresetRow` pour recevoir l'info de compatibilité, et l'utiliser :

```ts
function PresetRow({ item, catalog, numSteps }: { item: LoadedPreset; catalog: LoadedPreset[]; numSteps: 16 | 32 }) {
  const { preset, source } = item;
  const incompatible = preset.category === 'progression' && preset.numSteps !== numSteps;
  const bpm = preset.category === 'pattern' ? String(preset.pattern.bpm) : '—';
  const voiceForWave =
    preset.category === 'kit'
      ? preset.voices.kick
      : preset.category === 'bass'
        ? preset.voice
        : preset.category === 'lead'
          ? preset.voice
          : null;
```

Dans le JSX de `PresetRow`, remplacer le bloc visualizer (le `<div className="w-[88px] …">`)
pour router la progression vers `GridMini` :

```tsx
        <div className="w-[88px] h-14 shrink-0 rounded-lg bg-deep border border-edge/60 flex items-center justify-center px-2 overflow-hidden">
          {preset.category === 'pattern' ? (
            <GridMini rows={gridRows(preset)} color={ACID} />
          ) : preset.category === 'progression' ? (
            <GridMini rows={progRow(preset)} color={ACID} />
          ) : (
            <WaveMini color={preset.category === 'kit' ? MAGENTA : ACID} seed={voiceForWave ? waveSeed(voiceForWave) : undefined} />
          )}
        </div>
```

Remplacer le bloc action (le `<div className="flex gap-2 …">` contenant le bouton Charger)
pour griser/désactiver si incompatible :

```tsx
      {/* action (visible au hover) */}
      <div className="flex flex-col gap-1 overflow-hidden transition-all max-h-0 opacity-0 group-hover:mt-2.5 group-hover:max-h-16 group-hover:opacity-100">
        <button
          onClick={() => !incompatible && applyPreset(preset, catalog)}
          disabled={incompatible}
          className={
            'flex-1 h-8 rounded-lg text-[12px] font-semibold transition flex items-center justify-center gap-1.5 ' +
            (incompatible
              ? 'bg-deep border border-edge text-muted cursor-not-allowed'
              : 'bg-acid text-deep hover:brightness-110')
          }
        >
          <IconPlay s={13} /> Charger
        </button>
        {incompatible && (
          <span className="text-[10px] text-muted text-center">
            {preset.category === 'progression' ? `Nécessite un pattern ${preset.numSteps} pas` : ''}
          </span>
        )}
      </div>
```

- [ ] **Step 4: Passer `numSteps` à `PresetRow`**

Dans le rendu de la liste, remplacer :

```tsx
            filtered.map((item) => <PresetRow key={item.preset.id} item={item} catalog={scan.presets} />)
```

par :

```tsx
            filtered.map((item) => <PresetRow key={item.preset.id} item={item} catalog={scan.presets} numSteps={numSteps} />)
```

- [ ] **Step 5: Vérifier typecheck + lancer la suite renderer**

Run: `npm run typecheck`
Expected: PASS (le `Record<Preset['category'], …>` force la complétude de `CAT_LABEL`).

Run: `npx vitest run src/renderer`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add src/renderer/screens/Screen4PresetBrowser.tsx
git commit -m ":sparkles: PresetBrowser — catégorie Progression + grisage si longueur incompatible"
```

---

## Task 8: Contenu shippé — 12 progressions + mise à jour des tests réels

**Files:**
- Create: `resources/presets/hard-techno/progression-hypno.json`, `progression-tension.json`
- Create: `resources/presets/frenchcore/progression-hoover.json`, `progression-dark.json`
- Create: `resources/presets/forest/progression-phrygian.json`, `progression-hypno.json`
- Create: `resources/presets/trance/progression-uplifting.json`, `progression-dark.json`, `progression-breakdown.json`
- Create: `resources/presets/drum-and-bass/progression-liquid.json`, `progression-dark.json`, `progression-rolling.json`
- Modify: `src/main/presets/real-presets.test.ts`

Toutes les progressions 16 pas frappent un accord aux pas 0/4/8/12 (silence ailleurs) ; les
32 pas (dnb) frappent aux pas 0/8/16/24. Les hauteurs sont dans la gamme déclarée. Les
valeurs sont un point de départ **à auditionner et ajuster à l'oreille** (Step 4).

> Astuce pour générer `notes`/`velocities` sans erreur : ce sont des tableaux pleine longueur.
> Recopie exactement les blocs JSON ci-dessous.

- [ ] **Step 1: hard-techno (16 pas, Am / Cm)**

Create `resources/presets/hard-techno/progression-hypno.json` :

```json
{
  "id": "hard-techno-prog-hypno",
  "name": "Hypno Stab",
  "subGenre": "hard-techno",
  "category": "progression",
  "numSteps": 16,
  "notes": [["A3","C4","E4"],[],[],[],["A3","C4","E4"],[],[],[],["A3","C4","E4"],[],[],[],["A3","C4","E4"],[],[],[]],
  "velocities": [0.9,0.6,0.6,0.6,0.9,0.6,0.6,0.6,0.9,0.6,0.6,0.6,0.9,0.6,0.6,0.6],
  "key": { "root": "A", "scale": "minor" }
}
```

Create `resources/presets/hard-techno/progression-tension.json` :

```json
{
  "id": "hard-techno-prog-tension",
  "name": "Dark Tension",
  "subGenre": "hard-techno",
  "category": "progression",
  "numSteps": 16,
  "notes": [["C4","D#4","G4"],[],[],[],["C4","D#4","G4"],[],[],[],["G#3","C4","D#4"],[],[],[],["G3","A#3","D4"],[],[],[]],
  "velocities": [0.85,0.6,0.6,0.6,0.85,0.6,0.6,0.6,0.85,0.6,0.6,0.6,0.85,0.6,0.6,0.6],
  "key": { "root": "C", "scale": "minor" }
}
```

- [ ] **Step 2: frenchcore (16 pas, A harmonicMinor / D minor)**

Create `resources/presets/frenchcore/progression-hoover.json` :

```json
{
  "id": "frenchcore-prog-hoover",
  "name": "Hoover Lift",
  "subGenre": "frenchcore",
  "category": "progression",
  "numSteps": 16,
  "notes": [["A3","C4","E4"],[],[],[],["F3","A3","C4"],[],[],[],["D4","F4","A4"],[],[],[],["E4","G#4","B4"],[],[],[]],
  "velocities": [0.9,0.6,0.6,0.6,0.9,0.6,0.6,0.6,0.9,0.6,0.6,0.6,0.9,0.6,0.6,0.6],
  "key": { "root": "A", "scale": "harmonicMinor" }
}
```

Create `resources/presets/frenchcore/progression-dark.json` :

```json
{
  "id": "frenchcore-prog-dark",
  "name": "Dark Minor",
  "subGenre": "frenchcore",
  "category": "progression",
  "numSteps": 16,
  "notes": [["D4","F4","A4"],[],[],[],["A#3","D4","F4"],[],[],[],["F3","A3","C4"],[],[],[],["C4","E4","G4"],[],[],[]],
  "velocities": [0.9,0.6,0.6,0.6,0.9,0.6,0.6,0.6,0.9,0.6,0.6,0.6,0.9,0.6,0.6,0.6],
  "key": { "root": "D", "scale": "minor" }
}
```

- [ ] **Step 3: forest (16 pas, E phrygian / A minor)**

Create `resources/presets/forest/progression-phrygian.json` :

```json
{
  "id": "forest-prog-phrygian",
  "name": "Phrygian Roll",
  "subGenre": "forest",
  "category": "progression",
  "numSteps": 16,
  "notes": [["E3","G3","B3"],[],[],[],["F3","A3","C4"],[],[],[],["E3","G3","B3"],[],[],[],["F3","A3","C4"],[],[],[]],
  "velocities": [0.85,0.6,0.6,0.6,0.85,0.6,0.6,0.6,0.85,0.6,0.6,0.6,0.85,0.6,0.6,0.6],
  "key": { "root": "E", "scale": "phrygian" }
}
```

Create `resources/presets/forest/progression-hypno.json` :

```json
{
  "id": "forest-prog-hypno",
  "name": "Hypno Modal",
  "subGenre": "forest",
  "category": "progression",
  "numSteps": 16,
  "notes": [["A3","C4","E4"],[],[],[],["A3","C4","E4"],[],[],[],["G3","B3","D4"],[],[],[],["A3","C4","E4"],[],[],[]],
  "velocities": [0.85,0.6,0.6,0.6,0.85,0.6,0.6,0.6,0.85,0.6,0.6,0.6,0.85,0.6,0.6,0.6],
  "key": { "root": "A", "scale": "minor" }
}
```

- [ ] **Step 4: trance (16 pas, Am / Fm / Am)**

Create `resources/presets/trance/progression-uplifting.json` :

```json
{
  "id": "trance-prog-uplifting",
  "name": "Uplifting Am",
  "subGenre": "trance",
  "category": "progression",
  "numSteps": 16,
  "notes": [["A3","C4","E4"],[],[],[],["F3","A3","C4"],[],[],[],["C4","E4","G4"],[],[],[],["G3","B3","D4"],[],[],[]],
  "velocities": [0.85,0.6,0.6,0.6,0.85,0.6,0.6,0.6,0.85,0.6,0.6,0.6,0.85,0.6,0.6,0.6],
  "key": { "root": "A", "scale": "minor" }
}
```

Create `resources/presets/trance/progression-dark.json` :

```json
{
  "id": "trance-prog-dark",
  "name": "Dark Fm",
  "subGenre": "trance",
  "category": "progression",
  "numSteps": 16,
  "notes": [["F3","G#3","C4"],[],[],[],["D#4","G4","A#4"],[],[],[],["C#4","F4","G#4"],[],[],[],["G#3","C4","D#4"],[],[],[]],
  "velocities": [0.8,0.6,0.6,0.6,0.8,0.6,0.6,0.6,0.8,0.6,0.6,0.6,0.8,0.6,0.6,0.6],
  "key": { "root": "F", "scale": "minor" }
}
```

Create `resources/presets/trance/progression-breakdown.json` :

```json
{
  "id": "trance-prog-breakdown",
  "name": "Breakdown Am",
  "subGenre": "trance",
  "category": "progression",
  "numSteps": 16,
  "notes": [["A3","C4","E4"],[],[],[],["E3","G3","B3"],[],[],[],["F3","A3","C4"],[],[],[],["C4","E4","G4"],[],[],[]],
  "velocities": [0.8,0.6,0.6,0.6,0.8,0.6,0.6,0.6,0.8,0.6,0.6,0.6,0.8,0.6,0.6,0.6],
  "key": { "root": "A", "scale": "minor" }
}
```

- [ ] **Step 5: drum-and-bass (32 pas, Dm / Em / Am)**

Create `resources/presets/drum-and-bass/progression-liquid.json` :

```json
{
  "id": "drum-and-bass-prog-liquid",
  "name": "Liquid Dm",
  "subGenre": "drum-and-bass",
  "category": "progression",
  "numSteps": 32,
  "notes": [["D3","F3","A3"],[],[],[],[],[],[],[],["A#2","D3","F3"],[],[],[],[],[],[],[],["F3","A3","C4"],[],[],[],[],[],[],[],["C3","E3","G3"],[],[],[],[],[],[],[]],
  "velocities": [0.8,0.6,0.6,0.6,0.6,0.6,0.6,0.6,0.8,0.6,0.6,0.6,0.6,0.6,0.6,0.6,0.8,0.6,0.6,0.6,0.6,0.6,0.6,0.6,0.8,0.6,0.6,0.6,0.6,0.6,0.6,0.6],
  "key": { "root": "D", "scale": "minor" }
}
```

Create `resources/presets/drum-and-bass/progression-dark.json` :

```json
{
  "id": "drum-and-bass-prog-dark",
  "name": "Neuro Em",
  "subGenre": "drum-and-bass",
  "category": "progression",
  "numSteps": 32,
  "notes": [["E3","G3","B3"],[],[],[],[],[],[],[],["C3","E3","G3"],[],[],[],[],[],[],[],["A2","C3","E3"],[],[],[],[],[],[],[],["D3","F#3","A3"],[],[],[],[],[],[],[]],
  "velocities": [0.8,0.6,0.6,0.6,0.6,0.6,0.6,0.6,0.8,0.6,0.6,0.6,0.6,0.6,0.6,0.6,0.8,0.6,0.6,0.6,0.6,0.6,0.6,0.6,0.8,0.6,0.6,0.6,0.6,0.6,0.6,0.6],
  "key": { "root": "E", "scale": "minor" }
}
```

Create `resources/presets/drum-and-bass/progression-rolling.json` :

```json
{
  "id": "drum-and-bass-prog-rolling",
  "name": "Rolling Am",
  "subGenre": "drum-and-bass",
  "category": "progression",
  "numSteps": 32,
  "notes": [["A2","C3","E3"],[],[],[],[],[],[],[],["F2","A2","C3"],[],[],[],[],[],[],[],["C3","E3","G3"],[],[],[],[],[],[],[],["G2","B2","D3"],[],[],[],[],[],[],[]],
  "velocities": [0.8,0.6,0.6,0.6,0.6,0.6,0.6,0.6,0.8,0.6,0.6,0.6,0.6,0.6,0.6,0.6,0.8,0.6,0.6,0.6,0.6,0.6,0.6,0.6,0.8,0.6,0.6,0.6,0.6,0.6,0.6,0.6],
  "key": { "root": "A", "scale": "minor" }
}
```

- [ ] **Step 6: Mettre à jour `real-presets.test.ts`**

Dans `src/main/presets/real-presets.test.ts`, remplacer le bloc des deux premiers `it(...)`
par cette version (compteur 20 → 32, catégories en `Set` pour tolérer plusieurs progressions,
+ vérification de la longueur des progressions) :

```ts
describe('presets Tier-1 shippés (resources/presets)', () => {
  it('charge les 32 presets sans aucun invalide', async () => {
    const dir = join(process.cwd(), 'resources', 'presets');
    const res = await loadPresetsFromDirs([{ dir, source: 'shipped' }]);
    expect(res.invalid).toEqual([]);
    expect(res.presets).toHaveLength(32);
  });

  it('chaque sous-genre a les bonnes catégories (lead pour trance/forest, progression sauf schranz)', async () => {
    const dir = join(process.cwd(), 'resources', 'presets');
    const { presets } = await loadPresetsFromDirs([{ dir, source: 'shipped' }]);
    const LEAD_SUBGENRES = new Set(['trance', 'forest']);
    const PROGRESSION_SUBGENRES = new Set(['hard-techno', 'frenchcore', 'forest', 'trance', 'drum-and-bass']);
    for (const sub of SUBGENRES) {
      const cats = new Set(presets.filter((p) => p.preset.subGenre === sub).map((p) => p.preset.category));
      const expected = new Set(['bass', 'kit', 'pattern']);
      if (LEAD_SUBGENRES.has(sub)) expected.add('lead');
      if (PROGRESSION_SUBGENRES.has(sub)) expected.add('progression');
      expect(cats).toEqual(expected);
    }
  });

  it('les progressions ont la bonne longueur (dnb = 32, autres = 16)', async () => {
    const dir = join(process.cwd(), 'resources', 'presets');
    const { presets } = await loadPresetsFromDirs([{ dir, source: 'shipped' }]);
    for (const { preset } of presets) {
      if (preset.category !== 'progression') continue;
      const expected = preset.subGenre === 'drum-and-bass' ? 32 : 16;
      expect(preset.numSteps).toBe(expected);
    }
  });
```

> Laisser le 3ᵉ `it(...)` existant (« le pattern drum-and-bass fait 32 pas… ») et la
> fermeture `});` du `describe` inchangés.

- [ ] **Step 7: Lancer le test réel → succès attendu**

Run: `npx vitest run src/main/presets/real-presets.test.ts`
Expected: PASS. Si `invalid` n'est pas vide, lire le message : une hauteur hors-gamme ou un
tableau mal dimensionné dans un JSON ci-dessus → corriger le fichier fautif.

- [ ] **Step 8: Audition (manuel) et commit**

Lancer `npm run dev`, ouvrir le PresetBrowser, onglet **Progression**, charger chaque prog
sur un pattern du bon genre et écouter. Ajuster les notes/octaves à l'oreille si une voix
sonne trop haut/bas ou hors-contexte (rester dans la gamme déclarée). Puis :

```bash
git add resources/presets src/main/presets/real-presets.test.ts
git commit -m ":sparkles: presets — 12 progressions d'accords (5 genres Tier-1)"
```

---

## Task 9: Validation globale

**Files:** aucun (vérification finale).

- [ ] **Step 1: Typecheck complet**

Run: `npm run typecheck`
Expected: PASS, zéro erreur.

- [ ] **Step 2: Suite de tests complète**

Run: `npm test`
Expected: PASS, tous les fichiers verts.

- [ ] **Step 3: Build**

Run: `npm run build`
Expected: build OK (aucune erreur de bundling).

- [ ] **Step 4: Commit final si nécessaire**

Si des ajustements ont été faits :

```bash
git add -A
git commit -m ":white_check_mark: progressions d'accords — typecheck + tests + build verts"
```

---

## Notes de conception (rappel spec)

- **Tonalité imposée** : la prog écrit ses notes/key telles quelles, pas de transposition.
  La basse reste fixée à C2 (hors scope MVP) → pas de conflit de données.
- **Compatibilité stricte 16/32** : échec visible (bouton grisé au PresetBrowser, tool_result
  d'erreur côté tuteur), no-op défensif dans le store.
- **Non destructif** : `applyProgression` préserve drums, basse et timbre du lead.
- **Hors scope** : transposition auto, adaptation 16↔32, bassline mélodique accordée,
  progressions Tier-2.
