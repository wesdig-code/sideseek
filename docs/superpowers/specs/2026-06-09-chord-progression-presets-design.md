# Design — Presets de progression d'accords

> Statut : validé (brainstorming). Prochaine étape : plan d'implémentation (writing-plans).
> Date : 2026-06-09.

## Objectif

Permettre de charger des **progressions d'accords pré-composées** dans la piste lead,
indépendamment du timbre et des drums, et dans différents styles (genres Tier-1).
Aujourd'hui les accords ne vivent que :

- figés dans un preset `pattern` complet (remplacement total), ou
- saisis à la main via les actions `setLeadNote` du store.

Le preset `lead` existant ne porte que le **timbre** (sound design), pas les notes
(`apply.ts` → `applyLeadSound`). Il manque donc un objet qui porte **uniquement la
progression** (notes + tonalité), réutilisable et lié à un sous-genre.

## Décisions de conception

1. **Le preset impose sa tonalité** — il écrit ses notes et sa `key` telles quelles.
   Pas de transposition. La basse est fixée à C2 (`voices.ts:128`, bassline mélodique
   hors scope MVP), donc il n'y a pas de conflit de tonalité au niveau des données ; au
   pire le C2 sonne neutre sous une prog éloignée de Do — limite connue, pas un bug.
2. **Compatibilité de longueur stricte** — chaque preset déclare son `numSteps` (16 ou 32).
   Une prog ne s'applique qu'à un pattern de même longueur. Pas d'adaptation 16↔32.
3. **Tuteur intégré** — chargement des progs shippées via `load_preset`, et génération
   sur-mesure via un nouveau tool dédié.
4. **Tool granulaire non destructif** `load_progression` — écrit la prog sans écraser
   drums/basse/timbre (contrairement à `load_pattern` qui remplace tout).
5. **Contenu initial** — 2-3 progressions par genre Tier-1 (~12-15 presets).

## Modèle de données — nouvelle catégorie `progression`

Dans `src/shared/preset-schema.ts`, ajouter une 5ᵉ variante à la `discriminatedUnion`
de `PresetSchema` :

```ts
z.object({
  ...meta,                                  // id, name, subGenre
  category: z.literal('progression'),
  numSteps: z.union([z.literal(16), z.literal(32)]),
  notes: z.array(z.array(z.string())),      // notes[pas] = accord (liste de hauteurs) ; [] = silence
  velocities: z.array(z.number().min(0).max(1)),
  key: z.object({ root: z.enum(ROOT_NAMES), scale: z.enum(SCALE_NAMES) }),
})
```

`superRefine` (mêmes invariants que `LeadTrackSchema`) :

- `notes.length === velocities.length === numSteps` ;
- chaque hauteur validée via `parsePitch` (dièses uniquement, octaves C2–C6).

C'est le **miroir** du preset `lead` : `lead` = timbre sans notes, `progression` = notes
sans timbre.

## Application — `applyProgression` (non destructif)

Nouvelle action du PatternBridge `applyProgression(notes, velocities, key)` :

- Si le pattern n'a **pas** de lead → `makeEmptyLead(numSteps)` (timbre supersaw par
  défaut) puis écrit notes/velocities/key.
- Si un lead **existe** → **préserve** voiceType, synthParams, filter, sends, level ;
  n'écrase que notes/velocities/key.
- **Garde de compatibilité** : si la longueur de la prog ≠ `pattern.numSteps` → échec
  **visible** (pas d'application silencieuse).

`src/renderer/presets/apply.ts` gagne le `case 'progression'` qui appelle `applyProgression`
avec une vérification de compatibilité `numSteps` (no-op + erreur visible si incompatible).

## Intégration tuteur

`src/main/llm/tools.ts` et `system-prompt.ts` :

- **`load_preset`** : gère la catégorie `progression` automatiquement (via `applyProgression`
  côté renderer dans `apply.ts`). Mettre à jour la description du tool.
- **`list_presets`** : l'enum `category` gagne `'progression'`.
- **Nouveau tool `load_progression`** : input `{ notes, velocities?, key }`.
  - longueur de `notes` = `numSteps` courant, sinon renvoyer un `tool_result` d'erreur
    (Zod) pour autocorrection ;
  - `velocities` optionnel → défaut 0.8 par pas ;
  - écrit la prog en **préservant** drums/basse/timbre.
- `system-prompt.ts` : documenter quand l'utiliser (« changer la mélodie/les accords sans
  toucher au reste du morceau »).

## UI — PresetBrowser

`src/renderer/components/presets/*` :

- Le filtre catégorie gagne l'entrée **Progression**.
- Les progs dont `numSteps` ≠ pattern courant restent **visibles mais grisées et non
  chargeables** (l'utilisateur découvre qu'elles existent ; passer le pattern dans la bonne
  longueur les réactive). Double-clic = charger, comme les autres catégories.

## Contenu livré — ~12-15 presets

`resources/presets/<genre>/` reçoit des fichiers de catégorie `progression`, 2-3 par genre
Tier-1, ambiances variées :

| Genre | numSteps | Exemples d'ambiances |
|---|---|---|
| hard techno | 16 | minimal/hypnotique, plus sombre |
| frenchcore | 16 | mineur tendu, montée |
| forest | 16 | psy hypnotique, dissonant |
| trance | 16 | uplifting (Am), dark (Fm) |
| drum'n'bass | 32 | liquide, plus dur |

Tonalités et accords choisis à l'oreille, validés sur les patterns de référence du genre.

## Tests

- **Zod** (`preset-schema.test.ts`) : variante `progression` valide/invalide — longueurs
  incohérentes, hauteurs invalides, `numSteps` hors {16,32}.
- **apply** (`apply.test.ts`) : préserve timbre + drums ; crée un lead si absent ; rejette
  une longueur incompatible.
- **store** : action `applyProgression` (création de lead, préservation, garde).
- **real-presets** (`real-presets.test.ts`) : les fichiers `progression` shippés passent
  le schéma.
- **tool** : `load_progression` — validation de longueur, erreur sur incompatibilité.

## Hors scope

- Transposition automatique vers la tonalité courante.
- Adaptation 16↔32 pas.
- Bassline mélodique accordée à la prog (la basse reste C2).
- Progressions pour les genres Tier-2.
