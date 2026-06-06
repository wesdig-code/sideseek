# M5-A — Réglages persistés + clé API chiffrée (safeStorage)

> Spec de conception. Source de vérité du scope global : `docs/superpowers/specs/2026-06-05-techno-learning-app-design.md`.
> Premier sous-cycle de **M5 Persistance**. Les autres sous-cycles (B patterns sauvegardés,
> C historique chat, D dette M4, E shell applicatif) feront chacun leur propre spec.

## Objectif

Rendre le tuteur IA (M4) **réellement configurable et persistant** : l'écran Settings (aujourd'hui
un mockup statique) lit et écrit les vrais réglages, et la clé API Anthropic est stockée **chiffrée**
via `safeStorage` d'Electron — plus seulement via `process.env`.

Aujourd'hui :
- `Screen5Settings.tsx` = JSX statique, données en dur, non câblé, inclut une carte OpenAI sans adapter.
- `config.ts` **lit** `settings.json` (provider/modèles) mais **rien ne l'écrit**.
- La clé API ne vient que de `process.env.ANTHROPIC_API_KEY`.
- URL Ollama codée en dur dans l'adapter ; détection de modèles, « tester la connexion »,
  température/max-tokens/cache : non implémentés.

## Scope (ce sous-cycle)

**Câblé et fonctionnel :**
- Persistance des réglages dans `userData/settings.json` : `provider`, `ollamaModel`, `anthropicModel`,
  `ollamaUrl` (persisté mais éditable plus tard, cf. hors-scope).
- Clé API Anthropic chiffrée via `safeStorage` (fichier `userData/anthropic-key.enc`).
  **safeStorage primaire, `ANTHROPIC_API_KEY` en secours.**
- Détection des modèles Ollama installés (`GET /api/tags`) + rafraîchir.
- « Tester la connexion » réel (ping Ollama via `/api/tags`, sonde Anthropic via `models.list()`).
- Écran Settings câblé : charge au montage, Enregistrer / Annuler, bandeaux succès/erreur.
- Bouton ⚙️ provisoire (barre de nav de dev) ouvrant Settings en overlay ; ✕ ferme l'overlay.

**Visible mais désactivé (« bientôt ») — hors scope, conservé dans la maquette :**
- Carte provider **OpenAI** (aucun adapter).
- Section **Avancé** : température, max tokens, toggle cache prompt (non consommés par les adapters).
- Champ **URL Ollama éditable** (l'URL est affichée et persistée, mais le champ est en lecture seule
  ce cycle ; le rendre éditable imposerait de modifier les adapters → reporté).

**Hors scope (sous-cycles M5 ultérieurs) :**
- B patterns sauvegardés · C historique chat · D dette M4 · E shell applicatif réel (layout 3 colonnes + TopBar).
- Aucun changement au format des messages des adapters LLM (`ChatOptions` inchangé).

## Décisions de conception (issues du brainstorm)

| Sujet | Décision |
|---|---|
| Clé API vs env | **safeStorage primaire, env en secours** : `getAnthropicKey() ?? process.env.ANTHROPIC_API_KEY`. |
| Contrôles hors-scope | **Conservés visibles mais `disabled` + badge « bientôt »** (pas de zone retirée, pas de fausse promesse fonctionnelle). |
| Écriture `settings.json` | **Atomique** (write tmp + rename) pour éviter un JSON tronqué si le disque lâche. |
| Fichier clé | `userData/anthropic-key.enc` (binaire `safeStorage`). |
| `settings:get` | **Ne renvoie jamais la clé** ; seul `hasAnthropicKey` indique oui/non. |
| Sonde Anthropic | `client.models.list()` (appel léger, ne génère pas de tokens). |
| État Settings | **State local de formulaire** (pas de store zustand) : modale ponctuelle, seul `settings.json` est partagé. |
| Application des changements | **Aucun redémarrage / notification main→renderer** : `resolveProvider` relit la config à chaque requête (déjà le cas). |
| Déclenchement (E reporté) | Bouton ⚙️ provisoire dans la barre de nav de dev → Settings en **overlay** ; ✕ ferme. |

## Architecture

Approche retenue : **module `settings` dédié + IPC ; `config.ts` devient une façade.**

```
src/shared/
  settings-schema.ts        [NOUVEAU]  Zod : SettingsSchema, type Settings, DEFAULT_SETTINGS

src/main/settings/
  store.ts                  [NOUVEAU]  readSettings / writeSettings (merge defaults, valide Zod, write atomique)
  store.test.ts             [NOUVEAU]
  secrets.ts                [NOUVEAU]  set/get/hasAnthropicKey via safeStorage
  secrets.test.ts           [NOUVEAU]  (safeStorage + fs mockés)

src/main/ipc/
  settings-handler.ts       [NOUVEAU]  registerSettingsHandlers() — 6 canaux IPC
  settings-handler.test.ts  [NOUVEAU]

src/main/llm/
  config.ts                 [MODIF]    loadLLMConfig → settings/store ; anthropicApiKey → secrets (safeStorage primaire, env secours)

src/main/index.ts           [MODIF]    registerSettingsHandlers()
src/preload/index.ts        [MODIF]    api.settings.{...}
src/preload/preload.d.ts    [MODIF]    types

src/renderer/settings/
  client.ts                 [NOUVEAU]  wrappers IPC typés
  client.test.ts            [NOUVEAU]

src/renderer/screens/
  Screen5Settings.tsx       [MODIF]    câblé (form state, charge/sauve, contrôles hors-scope désactivés)

src/renderer/App.tsx        [MODIF]    bouton ⚙️ provisoire + overlay Settings
```

Principes : chaque unité a un rôle isolé et testable (`store` = JSON, `secrets` = chiffrement,
`handler` = IPC). `config.ts` garde l'interface que `chat-handler` connaît (pas de churn LLM) ;
il devient une façade au-dessus de `settings/store` + `settings/secrets`.

## Schéma des réglages — `src/shared/settings-schema.ts`

```ts
export const SettingsSchema = z.object({
  // .catch(default) → un champ absent OU invalide retombe sur son default,
  // sans faire échouer le parse des autres champs (résilience champ par champ).
  provider:       z.enum(['ollama', 'anthropic']).catch('ollama'),
  ollamaUrl:      z.string().url().catch('http://localhost:11434'),
  ollamaModel:    z.string().min(1).catch('llama3.1:8b'),
  anthropicModel: z.string().min(1).catch('claude-opus-4-8'),
}).strip();   // ignore les clés inconnues d'un settings.json édité à la main

export type Settings = z.infer<typeof SettingsSchema>;
export const DEFAULT_SETTINGS: Settings = SettingsSchema.parse({});
```

> Grâce à `.catch()` par champ, `SettingsSchema.parse(obj)` ne lève jamais sur un `obj` partiel ou
> partiellement corrompu : il renvoie toujours un `Settings` complet. `store.readSettings` peut donc
> faire un simple `SettingsSchema.parse(JSON.parse(raw))` ; seul un JSON non-parseable retombe sur `DEFAULT_SETTINGS`.

> La clé API **n'est jamais** dans ce schéma ni dans `settings.json` : elle vit chiffrée à part.

## Persistance & secrets

**`store.ts`**
- `readSettings(path): Settings` — lit + `JSON.parse` + valide. Fichier absent / JSON invalide → `DEFAULT_SETTINGS`
  (pas de crash, cohérent avec le `readLLMConfig` actuel). Validation tolérante : on merge sur les defaults
  puis `safeParse` ; les champs invalides retombent sur leur default plutôt que de tout rejeter.
- `writeSettings(path, settings): void` — valide via le schéma, puis écriture **atomique** :
  écrit `path + '.tmp'` puis `rename` → `path`.

**`secrets.ts`** (clé `userData/anthropic-key.enc`)
- `setAnthropicKey(key: string): void` — si `key === ''` → supprime le fichier (effacement explicite).
  Sinon : si `safeStorage.isEncryptionAvailable()` → `encryptString` + write ; sinon **throw**
  « chiffrement indisponible sur ce système » (jamais de stockage en clair).
- `getAnthropicKey(): string | undefined` — lit + `decryptString`, ou `undefined` si absent.
- `hasAnthropicKey(): boolean` — existence du fichier.

**`config.ts` (façade)**
- `loadLLMConfig()` → mappe `readSettings(userData/settings.json)` vers `LLMConfig` (compat `chat-handler`).
- `anthropicApiKey()` → `getAnthropicKey() ?? process.env.ANTHROPIC_API_KEY`.

## Surface IPC

Tous via `ipcMain.handle` (calqués sur `presets:*`), exposés sous `window.sideseek.settings`.

| Canal | Entrée | Sortie | Rôle |
|---|---|---|---|
| `settings:get` | — | `Settings` | Lit `settings.json` (defaults si absent). **Ne renvoie pas la clé.** |
| `settings:set` | `Settings` | `{ ok: true } \| { error: string }` | Valide Zod + écrit (atomique) |
| `settings:hasAnthropicKey` | — | `boolean` | La clé chiffrée existe-t-elle ? |
| `settings:setAnthropicKey` | `{ key: string }` | `{ ok: true } \| { error: string }` | Chiffre+écrit, ou efface si `''` |
| `settings:testConnection` | `{ provider, ollamaUrl?, anthropicKey? }` | `{ ok: boolean, detail: string }` | Sonde réelle |
| `settings:listOllamaModels` | `{ ollamaUrl: string }` | `{ models: string[] } \| { error: string }` | `GET /api/tags` |

**`testConnection` :**
- Ollama : `GET {ollamaUrl}/api/tags` ; `ok` si HTTP 200 ; `detail` = « N modèles détectés » / message d'erreur.
- Anthropic : `new Anthropic({ apiKey }).models.list()` (appel léger, pas de génération). `ok` si pas d'erreur ;
  `detail` = « Clé valide » ou message SDK (401 → « Clé refusée (401) »). Clé du payload (saisie en cours)
  sinon clé enregistrée.

**Sécurité** : la clé en clair ne transite vers le renderer qu'en **écriture** (saisie utilisateur) ou pour
`testConnection` (saisie en cours). Aucune lecture renderer de la clé stockée.

## Flux de données

**Sauvegarde :**
```
Screen5 (form state) ──settings:setAnthropicKey({key})──▶ anthropic-key.enc   (si clé modifiée)
                     ──settings:set(Settings)──────────▶ settings.json
                     ◀── {ok}/{error} ── bandeau succès / erreur visible
requête chat suivante ▶ resolveProvider() relit settings.json + getAnthropicKey()  (inchangé)
```
Aucune notification main→renderer ni redémarrage : la persistance suffit.

**Ouverture de l'écran :**
```
montage Screen5 ▶ getSettings() + hasAnthropicKey()
              ▶ si provider=ollama : listOllamaModels(ollamaUrl) → sélecteur + chips
```

## Câblage de l'écran Settings (`Screen5Settings.tsx`)

- **State local de formulaire** initialisé au montage depuis `getSettings()`/`hasAnthropicKey()`.
- **Sélection provider** : met à jour le form (pas d'écriture immédiate).
- **Modèle Anthropic** : pas de sélecteur dans la maquette ce cycle → `anthropicModel` est persisté à sa
  valeur par défaut (modifiable à la main dans `settings.json`) ; un sélecteur UI viendra avec un cycle ultérieur.
- **Champ clé API** : placeholder `sk-ant-••••` si une clé existe (jamais la vraie valeur) ; saisir une
  nouvelle valeur la remplace ; œil = montrer/masquer la saisie ; **champ laissé vide à l'enregistrement →
  la clé existante n'est pas touchée** (l'effacement explicite est reporté à un cycle ultérieur).
- **Rafraîchir** (Ollama) : re-`listOllamaModels()`.
- **Tester la connexion** : `testConnection(...)` → chip `ok`/`warn` + `detail`.
- **Enregistrer** : `setAnthropicKey` (si modifiée) puis `settings:set` → bandeau succès, ou bandeau rouge si erreur.
- **Annuler** : recharge depuis `getSettings()` (jette les modifs locales).
- **Contrôles hors-scope** : carte OpenAI, section Avancé, champ URL → `disabled` + badge « bientôt ».
- **Déclenchement** : `App.tsx` ajoute un bouton ⚙️ (barre de nav de dev) qui monte Screen5 en overlay ;
  le ✕ ferme l'overlay.

## Gestion d'erreurs

| Cas | Comportement |
|---|---|
| `settings.json` corrompu / édité à la main | `readSettings` → defaults (champ par champ), pas de crash |
| safeStorage indisponible | `setAnthropicKey` throw → bandeau « chiffrement indisponible », clé non stockée (jamais en clair) |
| Ollama injoignable (listModels / test) | `{ error }` → « Ollama injoignable », le sélecteur garde son contenu précédent |
| Clé Anthropic refusée (test) | chip warn « Clé refusée (401) » |
| Échec d'écriture FS (disque plein / permissions) | bandeau erreur rouge, formulaire non vidé |

Cohérent avec l'invariant projet : erreurs **visibles**, pas de retry silencieux, validation Zod en frontière.

## Tests

**Unit (Vitest) :**
- `store.test.ts` : defaults si absent, JSON corrompu → defaults, champ invalide → default du champ, round-trip
  `write`→`read`, écriture atomique (tmp + rename).
- `secrets.test.ts` (safeStorage + fs mockés) : encrypt→write→decrypt, fichier absent → `undefined`,
  `hasAnthropicKey`, chiffrement indispo → throw, `setAnthropicKey('')` supprime.
- `config.test.ts` (étendu) : `anthropicApiKey` = safeStorage primaire ; fallback env si pas de clé chiffrée.
- `settings-handler.test.ts` : les 6 canaux avec `store`/`secrets`/`fetch` mockés ; vérifie notamment que
  `settings:get` ne renvoie pas la clé, et `testConnection` ok/erreur.

**Renderer :**
- `client.test.ts` : forme des appels IPC (IPC mockée).
- Câblage Screen5 = vérification manuelle (cohérent avec le repo, pas de test composant lourd).

**Hors scope :** e2e Playwright (viendra avec le shell E).

## Critères d'acceptation

1. Modifier provider/modèle dans Settings et **Enregistrer** persiste dans `userData/settings.json` ;
   la requête chat suivante utilise le nouveau provider/modèle sans redémarrage.
2. Saisir une clé Anthropic et Enregistrer crée `userData/anthropic-key.enc` chiffré ; après relance de l'app,
   `hasAnthropicKey` est vrai et le chat Anthropic fonctionne **sans** `ANTHROPIC_API_KEY` dans l'env.
3. `settings:get` ne renvoie jamais la clé ; aucune clé en clair sur le disque.
4. « Tester la connexion » renvoie un résultat réel (Ollama joignable / clé valide / 401 / injoignable).
5. Sélecteur de modèles Ollama peuplé par `/api/tags` (plus de liste en dur) ; Rafraîchir le met à jour.
6. Carte OpenAI, section Avancé et champ URL sont visibles mais `disabled` (badge « bientôt »).
7. `settings.json` corrompu ne crashe pas l'app (defaults).
8. `npm run typecheck` + `npm run build` OK ; suite Vitest verte.
