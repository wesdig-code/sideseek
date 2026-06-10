# Design — Tenue (legato) du lead

> Issue GitHub **#1** — « Tenir les progressions d'accord sur toute la mesure ».
> Aujourd'hui chaque note/accord du lead est un *stab* de durée fixe (`'16n'` supersaw/soft,
> `'8n'` fmPiano) : un accord posé sur un temps puis suivi de pas vides ne sonne que sur ce pas.
> On veut pouvoir **tenir** un accord/une note jusqu'au suivant, sur toute la mesure.

Date : 2026-06-10 · Statut : design validé, prêt pour plan d'implémentation.

## Décision produit

Modèle retenu (validé avec l'utilisateur) : **legato « jusqu'au prochain accord »**.

- Les notes présentes à un pas sonnent jusqu'au **prochain pas qui contient des notes**, avec
  **bouclage en fin de mesure** (le dernier accord tient jusqu'au début du cycle suivant).
- C'est un **toggle unique par piste lead** (« Tenue »), pas de durée par note ni de drag-resize.
- **Lead uniquement** (les pistes drum/bass ne sont pas concernées).
- **Désactivé par défaut** → aucun changement pour les patterns/presets existants ; comportement
  *stab* actuel conservé tant que le toggle n'est pas activé.

### Exemple

```
Legato ON, mesure de 16 pas, accords posés aux pas 0 et 8 :

C4  ████████░░░░░░░░     accord du pas 0 → tenu 8 pas (jusqu'au pas 8)
E4  ░░░░░░░░████████     accord du pas 8 → tenu 8 pas (jusqu'au bouclage)
    1   5   9   13
```

## Hors scope (assumé)

- Durée **par note** / **drag-resize** dans le piano-roll.
- Legato sur la **basse** ou les pistes drum.
- Réglage fin du *gate* (pourcentage de tenue), micro-silences anti-clic.

Ces extensions restent possibles plus tard ; le choix « un seul toggle » les écarte volontairement
(YAGNI). Le champ de données introduit (`legato: boolean`) n'empêche pas une évolution ultérieure
vers un modèle de durée par note.

## Architecture

Rappel du chemin actuel du lead : `MelodyEditor` (UI) → `usePatternStore` (état `pattern.lead`) →
`AudioEngine` lit le store dans le callback de la `Sequence` → `leadEventsAt(pattern, step)`
(`scheduling.ts`) → `leadVoice.triggerChord(notes, time, vel)` (`voices.ts`).

Fait clé vérifié : la `Sequence` est créée avec une subdivision **`'16n'` fixe** quel que soit
`numSteps` (`engine.ts:270`). **1 pas = 1 double-croche.** Donc la durée d'un accord tenu sur
`N` pas = `N × 16n` en temps musical, indépendamment de 16/32 pas.

### Composants touchés (par unité, isolés et testables)

| Unité | Fichier | Rôle / changement |
|---|---|---|
| Schéma | `src/shared/schema.ts` | Ajoute `legato: z.boolean().default(false)` à `LeadTrackSchema`. |
| Calcul durée | `src/renderer/audio/scheduling.ts` | Fonction pure `legatoDurationSteps()` ; `LeadEvent` porte un `durationSteps?`. |
| Voix lead | `src/renderer/audio/voices.ts` | `LeadVoice.triggerChord` gagne un param `duration` optionnel. |
| Moteur | `src/renderer/audio/engine.ts` | Convertit `durationSteps → secondes` et passe la durée à `triggerChord` quand `lead.legato`. |
| Store | `src/renderer/store/pattern-store.ts` | Action `toggleLeadLegato()` (assure `lead` via `ensureLead`). |
| UI | `src/renderer/components/MelodyEditor.tsx` | Toggle « Tenue » près de l'en-tête LEAD + retour visuel piano-roll. |
| Retour visuel | `src/renderer/components/PianoRoll.tsx` | Traîne discrète sur les cellules actives jusqu'au prochain accord (quand legato ON). |

## Détail par unité

### 1. Schéma (`schema.ts`)

```ts
export const LeadTrackSchema = z.object({
  // … champs existants …
  legato: z.boolean().default(false),
});
```

Rétro-compatible : un lead sérialisé sans `legato` est validé à `false` par Zod. Les tools du
tuteur (`load_pattern`) acceptent donc déjà le champ ; le snapshot du tuteur l'expose (voir §7).

### 2. Calcul de durée (`scheduling.ts`)

Fonction pure (cœur testable de la feature) :

```ts
/**
 * Nombre de pas pendant lesquels l'accord posé à `step` est tenu en legato :
 * distance jusqu'au prochain pas porteur de notes, en bouclant sur la mesure.
 * Accord seul dans la mesure → tenu sur toute la mesure (`numSteps`).
 * Préconditions : notes[step] non vide (sinon retour 0).
 */
export function legatoDurationSteps(notes: string[][], step: number, numSteps: number): number {
  if (!notes[step] || notes[step].length === 0) return 0;
  for (let d = 1; d <= numSteps; d++) {
    const next = (step + d) % numSteps;
    if (notes[next] && notes[next].length > 0) return d;
  }
  return numSteps;
}
```

`leadEventsAt` renvoie en plus la durée **uniquement quand le legato est actif** (sinon
`durationSteps` reste `undefined` → la voix garde son stab par défaut) :

```ts
export interface LeadEvent {
  notes: string[];
  velocity: number;
  durationSteps?: number; // défini ssi lead.legato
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

### 3. Voix lead (`voices.ts`)

`triggerChord` accepte une durée optionnelle ; **défaut inchangé par voix** (legato OFF → comportement actuel exact) :

```ts
// supersaw / soft : défaut '16n' ; fmPiano : défaut '8n'
triggerChord: (notes, time, vel, duration = '16n') =>
  synth.triggerAttackRelease(notes, duration, time, vel),
```

L'interface `LeadVoice.triggerChord` passe à `(notes, time, velocity, duration?) => void`
(`duration?: Tone.Unit.Time` — secondes numériques ou notation). Les enveloppes existantes ont du
sustain (supersaw 0.5, soft 0.6, fmPiano decay long) → une durée plus longue tient puis relâche
proprement, sans changement d'enveloppe.

### 4. Moteur (`engine.ts`)

Dans le callback de la `Sequence` :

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

`Tone.Time('16n').toSeconds()` reflète le BPM courant du transport au moment du trigger.

### 5. Store (`pattern-store.ts`)

```ts
toggleLeadLegato: () =>
  set((s) => {
    const lead = s.pattern.lead ?? makeDefaultLead(...); // réutilise le mécanisme d'ensureLead
    return { pattern: { ...s.pattern, lead: { ...lead, legato: !lead.legato } } };
  }),
```

S'aligne sur les setters lead existants (`setLeadParam`, `toggleLeadMute`…) et garantit l'existence
du lead comme `ensureLead`.

### 6. UI (`MelodyEditor.tsx`) + retour visuel (`PianoRoll.tsx`)

- **Toggle « Tenue »** : bouton à côté de M/S dans l'en-tête LEAD, `aria-pressed={lead.legato}`,
  tooltip « Tenue (legato) — chaque accord sonne jusqu'au suivant ». Style cohérent avec les
  boutons M/S (actif = accent acide).
- **Traîne visuelle** : quand `lead.legato`, `PianoRoll` calcule pour chaque cellule active son
  extension (via la même logique que `legatoDurationSteps`) et dessine une **traîne discrète**
  (acide atténué) sur les cellules suivantes tenues. N'altère ni le placement ni l'`aria-pressed`
  des cellules suivantes (la traîne est purement décorative, `pointer-events-none`). Legato OFF →
  rendu actuel inchangé. `PianoRoll` reçoit `legato: boolean` en prop.

## Flux de données

```
toggle « Tenue » (MelodyEditor) → toggleLeadLegato() → pattern.lead.legato
  → AudioEngine (callback Sequence) lit lead.legato
      → leadEventsAt() → durationSteps (si legato) → engine convertit en secondes → triggerChord(…, duration)
  → PianoRoll lit legato → traîne visuelle
```

## Gestion d'erreurs

- `legatoDurationSteps` est totale : retourne `0` si le pas n'a pas de notes (jamais appelée ainsi
  en pratique), `numSteps` si accord unique. Pas d'exception.
- Legato n'introduit aucun appel réseau ni IPC. Validation Zod inchangée (champ booléen défaut).
- Si `lead` est `null`, `leadEventsAt` retourne `null` comme aujourd'hui (aucun trigger).

## Tests

- **`scheduling.test.ts`** (`legatoDurationSteps`) : trou simple (0→8 = 8), pas adjacents (0,1 = 1),
  bouclage (dernier accord → fin de mesure), accord unique (= `numSteps`), pas sans notes (= 0),
  16 et 32 pas. Plus : `leadEventsAt` ne pose `durationSteps` que si `legato`.
- **`engine.test.ts`** : legato ON → `triggerChord` reçoit une durée numérique = `16n × steps` ;
  legato OFF → `triggerChord` appelé sans 4e argument (durée par défaut de la voix). (Le mock voix
  capture les arguments.)
- **`voices.test.ts`** : `triggerChord` transmet la durée fournie à `triggerAttackRelease` ;
  défaut conservé sans argument.
- **`pattern-store.test.ts`** : `toggleLeadLegato` bascule le champ et crée le lead si absent.
- **`MelodyEditor` (test RTL)** : le toggle « Tenue » rend, reflète l'état et dispatch l'action.
- **Vérif navigateur (Chrome DevTools, cf. CLAUDE.md)** : activer le toggle, poser 2 accords,
  contrôler que la traîne visuelle apparaît et que l'état `legato` est vrai ; à l'oreille (manuel)
  que les accords tiennent.

## Critères de succès

1. Toggle « Tenue » OFF par défaut → aucun changement de rendu sur les patterns/presets existants.
2. Toggle ON → un accord posé tient jusqu'au pas du prochain accord (et boucle en fin de mesure).
3. Fonctionne identiquement en 16 et 32 pas.
4. Le piano-roll montre visuellement l'étendue tenue quand le legato est actif.
5. `typecheck` + suite Vitest au vert ; validation navigateur OK.
