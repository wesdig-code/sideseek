# SP4a — Mixage, solo & transport de l'arrangement (Timeline)

## Résumé

- **Impact** — Nouvel onglet/vue **Mixage** (3e vue) : une console qui mixe le **morceau** — une tranche par lane (fader, mute, **solo**, sends reverb/delay) + une tranche master (sidechain, bus reverb/delay, niveau). Le **solo devient audible** en arrangement, le **BPM** est cohérent par vue, et les **projets nommés sauvegardent le song**.
- **Modèle de données** — `Aucun` changement de schéma persisté (la console édite des champs **existants** du `Song` : `lanes[].level/muted/sends`, `master.*`). `AppView` (état UI transient) élargi à `'mixage'`. Ajout d'actions store song (`setBpm`, `setLaneSend`, `patchMaster`/`patchReverbBus`/`patchDelayBus`). `saveProject` écrit désormais le champ `song` (déjà prévu nullable dans `ProjectSchema`).
- **Scripts** — `Aucun` (cycles habituels : `typecheck` · `test` · `dev`).
- **⚠ Sécurité** — `Aucun` (UI/audio renderer + écriture JSON `userData/` déjà existante ; le song s'ajoute à un fichier projet déjà écrit).
- **Librairies** — `Aucun`.
- **Changements majeurs** — `Aucun` breaking. Le moteur gate désormais les gains d'arrangement par le **solo** (en plus du mute) ; la TopBar lit le BPM selon la vue.

> Issue GitHub #16 (Arrangement/Timeline SP4) — **SP4a** (mixage + transport) ; **SP4b** (tuteur sur
> le song) sera un cycle séparé. Dernier sous-projet de l'épic #4. Réutilise `Fader`/`Knob`/`VuMeter`
> (`primitives.tsx`) et le descripteur `LANES` (`lanes.ts`).

## Contexte et intention

Limites connues depuis SP1 (documentées) : le **solo** d'arrangement bascule l'état mais n'est pas
appliqué à l'audio (seul le mute l'est) ; la **TopBar** agit sur `pattern.bpm` alors que le transport
d'arrangement utilise `song.bpm` ; `saveProject` ne persiste **pas** le song (seule la session de
travail le fait) ; l'onglet **Mixage** est `disabled`. SP4a corrige ces quatre points et ajoute la
console de mixage du morceau.

**Décisions de brainstorming (validées) :**
1. **Découpe** : SP4a (mixage + transport) d'abord, SP4b (tuteur sur le song) ensuite.
2. **Mixage = le SONG, en 3e vue** : une vue Mixage (à côté de Sandbox/Arrangement) qui mixe le
   morceau ; la Sandbox garde ses propres réglages master inline pour le workflow mono-pattern.

## 1. 3e vue `mixage` (`ui-store` + `TopBar` + `App`)

- `ui-store.ts` : `export type AppView = 'sandbox' | 'arrangement' | 'mixage';` (le reste inchangé).
- `TopBar.tsx` : l'onglet **Mixage**, aujourd'hui `disabled`, devient `onClick={() => setView('mixage')}`
  avec la surbrillance active (`tabCls(view === 'mixage')`).
- `App.tsx` : rend `<MixerView />` dans la colonne centrale quand `view === 'mixage'` (comme
  `ArrangementView` pour `'arrangement'`).
- `useAudioEngine.ts` : le **mode moteur** est `'arrangement'` pour `view === 'arrangement'` **ou**
  `'mixage'` (on entend le song pendant qu'on mixe), `'sandbox'` sinon. Adapter la ligne
  `engine.setMode(view === 'arrangement' ? 'arrangement' : 'sandbox')` →
  `engine.setMode(view === 'sandbox' ? 'sandbox' : 'arrangement')`.

## 2. `MixerView` (`src/renderer/arrangement/MixerView.tsx`)

Console à tranches, thème sombre, réutilise les primitives.

- **Une tranche par lane** (ordre `LANES`, 8) : étiquette (nom + couleur de lane), `Fader` vertical
  lié à `level` (→ `setLevel(ref, v)`), boutons **M** (`toggleMute`) / **S** (`toggleSolo`) avec
  surbrillance selon `muted`/`soloed`, deux petits `Knob` **Rev**/**Dly** liés à `sends.reverb`/
  `sends.delay` (→ `setLaneSend(ref, 'reverb'|'delay', v)`), un `VuMeter` (niveau = `level`, peak
  dérivé comme dans `TrackHeader`). Les valeurs viennent de `song.lanes[i]` / `song.lead` /
  `song.aux[i]` via les helpers d'accès (mêmes sélecteurs que `TrackHeader`).
- **Tranche master** : `Knob` sidechain **amount** (`master.sidechainAmount`) + **release**
  (`master.sidechainRelease`, ms) ; bus **reverb** size/decay/mix (`master.reverbBus.*`) ; bus
  **delay** feedback/mix (`master.delayBus.*`) + un sélecteur `time` (`master.delayBus.time`, ex.
  `'3/8'`/`'8n.'`…) ; `Fader` **niveau master** (`master.level`). Édite via les actions §3.
- Pas de `currentStep`/lecture ici ; la lecture tourne via le transport (mode arrangement).

## 3. Actions store (`src/renderer/arrangement/song-store.ts`)

Ajout (les `setLevel`/`toggleMute`/`toggleSolo` existent déjà et gèrent les lanes drum/lead/aux) :

```ts
setBpm: (v: number) => void;                                  // clamp [60, 250]
setLaneSend: (lane: LaneRef, bus: 'reverb' | 'delay', v: number) => void; // clamp [0,1]
patchMaster: (patch: Partial<Pick<Song['master'], 'sidechainAmount' | 'sidechainRelease' | 'level'>>) => void;
patchReverbBus: (patch: Partial<Song['master']['reverbBus']>) => void;     // {size?,decay?,mix?}
patchDelayBus: (patch: Partial<Song['master']['delayBus']>) => void;       // {time?,feedback?,mix?}
```
- `setBpm` : `song.bpm = clamp(v, 60, 250)`.
- `setLaneSend` : merge immutable de `sends.{bus}` sur la lane ciblée (drum/lead/aux via les mêmes
  branches que `setLevel`).
- `patchMaster`/`patchReverbBus`/`patchDelayBus` : `{ ...song.master, ...patch }` (et sous-objet
  pour les bus). Tout reste dans les bornes du `MasterSchema` (les UI ne proposent que des valeurs valides).

## 4. Solo audible en arrangement (`engine.ts` + `useAudioEngine.ts`)

- `engine.ts` : nouveau champ `private arrangementSoloed: boolean[] = []` + méthode
  `setArrangementSolo(soloed: boolean[])` qui le stocke et, si `built && mode==='arrangement'`,
  réapplique `applySong(this.song)`.
- Dans `applySong`, le gain de chaque voie devient gaté par mute **et** solo :
  - `anySolo = arrangementSoloed.some(Boolean)`.
  - drum lane i : `audible = !lane.muted && (!anySolo || arrangementSoloed[i])`.
  - lead : index **4** : `audible = !l.muted && (!anySolo || arrangementSoloed[4])`.
  - aux i : index **5 + i** : `audible = !lane.muted && (!anySolo || arrangementSoloed[5 + i])`.
  - `gain = audible ? level : 0`.
  (Mapping identique à `song-store` : `SOLOED_LENGTH = 4 + 1 + 3`.)
- `useAudioEngine.ts` : s'abonner à `song-store.soloed` et appeler `engine.setArrangementSolo(soloed)`
  au changement (comme l'abonnement existant `song`/`view`). Pousser une fois à l'init.

## 5. BPM unifié par vue (`TopBar.tsx`)

- La TopBar lit `view` (`useUiStore`). Source du BPM :
  - `view === 'sandbox'` → `pattern.bpm` (lecture) + `setBpm` du pattern-store (comportement actuel).
  - sinon (`arrangement`/`mixage`) → `song.bpm` + `song-store.setBpm`.
- `nudge`/saisie agissent sur la bonne source. Le transport reflète déjà la bonne valeur
  (`applyPattern` → `pattern.bpm`, `applySong` → `song.bpm`), réappliqué au `setMode`.

## 6. Sauvegarde du song nommé (renderer client → preload → main handler)

Vérifié : aujourd'hui `saveProject` ne transporte **pas** le song. Le payload client est
`{ name, pattern, id? }` et le handler main fait `ProjectSchema.parse({ id, name, savedAt, pattern })`.
Il faut donc l'ajouter sur **trois** points (tous non-breaking, `song` nullable) :

1. `projects/client.ts` : élargir le type du payload `saveProject` à `{ name; pattern; song?: Song | null; id? }`.
2. `preload/preload.d.ts` (type du bridge `projects.save`) : ajouter `song?` au payload typé.
3. `main/ipc/storage-handler.ts` : inclure `song: payload.song ?? null` dans le `ProjectSchema.parse({...})`.
4. `projects/actions.ts` : `saveProject` passe `song: useSongStore.getState().song`.

`openProject`/`restoreSession` chargent déjà le song (lecture inchangée). Le buffer de session
auto-sauvé persiste déjà le song (SP1) — inchangé.

## 7. Découpage des fichiers

| Fichier | Rôle | Action |
|---|---|---|
| `ui-store.ts` | `AppView` += `'mixage'` | Modifier |
| `components/TopBar.tsx` | onglet Mixage actif + BPM par vue | Modifier |
| `App.tsx` | rendre `MixerView` si `view==='mixage'` | Modifier |
| `arrangement/MixerView.tsx` | console (tranches lane + master) | Créer |
| `arrangement/song-store.ts` | `setBpm`/`setLaneSend`/`patchMaster`/`patchReverbBus`/`patchDelayBus` | Modifier |
| `audio/engine.ts` | `arrangementSoloed` + `setArrangementSolo` + gate solo dans `applySong` | Modifier |
| `audio/useAudioEngine.ts` | mode arrangement pour `mixage` + pousser le solo song | Modifier |
| `projects/{actions,client}.ts` + `preload/preload.d.ts` + `main/ipc/storage-handler.ts` | `saveProject` transporte et persiste le song | Modifier |
| `*.test.ts(x)` | tests des actions + engine + save | Créer/Modifier |

## 8. Tests

**Vitest :**
- `song-store.test.ts` : `setBpm` (clamp 60-250) ; `setLaneSend` (sur drum/lead/aux) ;
  `patchMaster`/`patchReverbBus`/`patchDelayBus` (merge immutable, song reste `SongSchema`-valide).
- `engine.test.ts` : `applySong` + `setArrangementSolo([…])` → une lane soloée garde son gain,
  les autres tombent à 0 ; sans solo, seul le mute coupe. (Lecture via getters de test type
  `trackGains`/`auxGains` comme les tests engine existants.)
- `ui-store.test.ts` : `setView('mixage')`.
- `projects/actions.test.ts` : `saveProject` transmet le `song` courant au client (mock).

**Validation navigateur (chrome-devtools) :** l'onglet Mixage ouvre la console (8 tranches + master) ;
fader/M/S/sends agissent (état song) ; activer un solo coupe les autres lanes (vérifiable via l'état
moteur/gains) ; le BPM affiché change selon la vue ; console propre (hors bridges attendus).

## 9. Hors scope SP4a

Tuteur sur le song (snapshot + `tool_use` sur l'arrangement) → **SP4b**. Effets par piste
(EQ/comp/disto) → hors scope MVP global. Automation des paramètres → hors scope.

## 10. Découpage d'implémentation (pour la phase plan)

1. `ui-store` `AppView += 'mixage'` + `TopBar` onglet actif + `App` route + `useAudioEngine` mode → tests vue.
2. Store : `setBpm` + `setLaneSend` + `patchMaster`/`patchReverbBus`/`patchDelayBus` + tests.
3. Engine : `arrangementSoloed` + `setArrangementSolo` + gate solo dans `applySong` + `useAudioEngine` push + tests.
4. BPM unifié dans `TopBar` (lecture/écriture par vue).
5. `saveProject` inclut le song (+ client/IPC si besoin) + test.
6. `MixerView` (tranches lane + master) + rendu dans `App`.
7. Validation navigateur + à l'écran.
