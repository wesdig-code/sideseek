# M5-A — Réglages persistés + clé API chiffrée (safeStorage) — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rendre le tuteur IA réellement configurable et persistant : l'écran Settings lit/écrit les vrais réglages (`userData/settings.json`) et la clé API Anthropic est stockée chiffrée via `safeStorage` (plus seulement via `process.env`).

**Architecture:** Un module `settings` dédié + 6 canaux IPC. `store.ts` = JSON atomique (Zod), `secrets.ts` = chiffrement `safeStorage`, `settings-handler.ts` = IPC, calqués sur `presets:*`. `config.ts` devient une **façade** au-dessus de `store` + `secrets` en gardant l'interface que `chat-handler` connaît (pas de churn LLM). `resolveProvider` relit déjà la config à chaque requête → aucun redémarrage ni notification main→renderer. L'écran Settings garde un **state local de formulaire** (pas de store zustand) et s'ouvre en overlay via un bouton ⚙️ provisoire dans la barre de nav de dev.

**Tech Stack:** Electron (electron-vite), React + TypeScript, Zod v4, Vitest. SDK : `@anthropic-ai/sdk` (sonde `models.list()`), `fetch` (Ollama `/api/tags`).

---

## Notes de toolchain (WSL)

Le projet vit sur le FS WSL et **doit** utiliser le node de WSL. Depuis un process Windows (agent), préfixer les commandes npm/test par WSL :

```
wsl -e bash -lic 'cd ~/dev/sideseek && <cmd>'
```

Ex. tests : `wsl -e bash -lic 'cd ~/dev/sideseek && npx vitest run <chemin>'`.
Typecheck : `wsl -e bash -lic 'cd ~/dev/sideseek && npm run typecheck'`.
Depuis WSL (shell user) directement : `cd ~/dev/sideseek && <cmd>`.

Tous les `Run:` ci-dessous donnent la commande **vitest** ; adapte le préfixe selon ton shell.

---

## File Structure

**Shared (renderer + main)**
- Create `src/shared/settings-schema.ts` — `SettingsSchema` (Zod, `.catch()` par champ), type `Settings`, `DEFAULT_SETTINGS`. La clé API n'y figure jamais.

**Main (Node)**
- Create `src/main/settings/store.ts` — `readSettings(path)` / `writeSettings(path, settings)` (validation Zod tolérante + écriture atomique tmp→rename).
- Create `src/main/settings/secrets.ts` — `setAnthropicKey` / `getAnthropicKey` / `hasAnthropicKey` via `safeStorage`, fichier `userData/anthropic-key.enc`.
- Create `src/main/ipc/settings-handler.ts` — `registerSettingsHandlers()` (6 canaux IPC).
- Modify `src/main/llm/config.ts` — façade : `loadLLMConfig` lit `store`, `anthropicApiKey` = `getAnthropicKey() ?? env`. Supprime `readLLMConfig`/`DEFAULT_LLM_CONFIG`.
- Modify `src/main/index.ts` — appeler `registerSettingsHandlers()` au démarrage.

**Preload**
- Modify `src/preload/index.ts` — ajouter `settings: { get, set, hasAnthropicKey, setAnthropicKey, testConnection, listOllamaModels }`.

**Renderer**
- Create `src/renderer/settings/client.ts` — wrappers IPC typés (calqués sur `presets/client.ts`).
- Add `IconGear` to `src/renderer/components/icons.tsx`.
- Modify `src/renderer/screens/Screen5Settings.tsx` — câblé (form state, charge/sauve, contrôles hors-scope `disabled` + badge « bientôt »).
- Modify `src/renderer/App.tsx` — bouton ⚙️ provisoire + overlay Settings.

**Tests déplacés / réécrits**
- `src/main/llm/config.test.ts` — réécrit (les tests `readLLMConfig` migrent vers `store.test.ts` ; ce fichier teste désormais `anthropicApiKey`).

---

## Task 1 : Schéma des réglages partagé

**Files:**
- Create: `src/shared/settings-schema.ts`
- Test: `src/shared/settings-schema.test.ts`

- [ ] **Step 1 : Écrire le test du schéma (échoue)**

Create `src/shared/settings-schema.test.ts` :

```ts
import { describe, it, expect } from 'vitest';
import { SettingsSchema, DEFAULT_SETTINGS } from './settings-schema';

describe('SettingsSchema', () => {
  it('parse un objet vide vers les défauts', () => {
    expect(DEFAULT_SETTINGS).toEqual({
      provider: 'ollama',
      ollamaUrl: 'http://localhost:11434',
      ollamaModel: 'llama3.1:8b',
      anthropicModel: 'claude-opus-4-8',
    });
  });

  it('conserve des valeurs valides', () => {
    const r = SettingsSchema.parse({
      provider: 'anthropic',
      ollamaUrl: 'http://192.168.1.2:11434',
      ollamaModel: 'mistral:7b',
      anthropicModel: 'claude-sonnet-4-6',
    });
    expect(r.provider).toBe('anthropic');
    expect(r.ollamaModel).toBe('mistral:7b');
  });

  it('retombe sur le défaut champ par champ si invalide', () => {
    const r = SettingsSchema.parse({ provider: 'gpt', ollamaUrl: 'pas-une-url', ollamaModel: '' });
    expect(r.provider).toBe('ollama');
    expect(r.ollamaUrl).toBe('http://localhost:11434');
    expect(r.ollamaModel).toBe('llama3.1:8b');
  });

  it('ignore les clés inconnues', () => {
    const r = SettingsSchema.parse({ provider: 'ollama', anthropicApiKey: 'sk-secret' });
    expect('anthropicApiKey' in r).toBe(false);
  });
});
```

- [ ] **Step 2 : Lancer le test pour vérifier l'échec**

Run: `npx vitest run src/shared/settings-schema.test.ts`
Expected: FAIL — `Cannot find module './settings-schema'`.

- [ ] **Step 3 : Écrire le schéma**

Create `src/shared/settings-schema.ts` :

```ts
import { z } from 'zod';

export const SettingsSchema = z
  .object({
    // .catch(default) → un champ absent OU invalide retombe sur son default,
    // sans faire échouer le parse des autres champs (résilience champ par champ).
    provider: z.enum(['ollama', 'anthropic']).catch('ollama'),
    ollamaUrl: z.string().url().catch('http://localhost:11434'),
    ollamaModel: z.string().min(1).catch('llama3.1:8b'),
    anthropicModel: z.string().min(1).catch('claude-opus-4-8'),
  })
  .strip(); // ignore les clés inconnues d'un settings.json édité à la main

export type Settings = z.infer<typeof SettingsSchema>;
export const DEFAULT_SETTINGS: Settings = SettingsSchema.parse({});
```

> La clé API n'est **jamais** dans ce schéma ni dans `settings.json` : elle vit chiffrée à part (Task 3).

- [ ] **Step 4 : Lancer le test pour vérifier le succès**

Run: `npx vitest run src/shared/settings-schema.test.ts`
Expected: PASS (4 tests).

- [ ] **Step 5 : Commit**

```bash
git add src/shared/settings-schema.ts src/shared/settings-schema.test.ts
git commit -m ":sparkles: schéma Zod des réglages (settings-schema, .catch par champ)"
```

---

## Task 2 : Store JSON atomique

**Files:**
- Create: `src/main/settings/store.ts`
- Test: `src/main/settings/store.test.ts`

- [ ] **Step 1 : Écrire le test (échoue)**

Create `src/main/settings/store.test.ts` :

```ts
import { describe, it, expect } from 'vitest';
import { mkdtempSync, writeFileSync, rmSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { readSettings, writeSettings } from './store';
import { DEFAULT_SETTINGS } from '../../shared/settings-schema';

function tmp() {
  return mkdtempSync(join(tmpdir(), 'settings-'));
}

describe('readSettings', () => {
  it('retourne les défauts si le fichier est absent', () => {
    const dir = tmp();
    expect(readSettings(join(dir, 'settings.json'))).toEqual(DEFAULT_SETTINGS);
    rmSync(dir, { recursive: true, force: true });
  });

  it('retombe sur les défauts si le JSON est corrompu', () => {
    const dir = tmp();
    const f = join(dir, 'settings.json');
    writeFileSync(f, '{ pas du json');
    expect(readSettings(f)).toEqual(DEFAULT_SETTINGS);
    rmSync(dir, { recursive: true, force: true });
  });

  it('valide champ par champ (un champ invalide retombe sur son défaut)', () => {
    const dir = tmp();
    const f = join(dir, 'settings.json');
    writeFileSync(f, JSON.stringify({ provider: 'anthropic', ollamaModel: '' }));
    const s = readSettings(f);
    expect(s.provider).toBe('anthropic');
    expect(s.ollamaModel).toBe('llama3.1:8b');
    rmSync(dir, { recursive: true, force: true });
  });
});

describe('writeSettings', () => {
  it('round-trip write→read', () => {
    const dir = tmp();
    const f = join(dir, 'settings.json');
    const next = { ...DEFAULT_SETTINGS, provider: 'anthropic' as const, ollamaModel: 'qwen2.5:7b' };
    writeSettings(f, next);
    expect(readSettings(f)).toEqual(next);
    rmSync(dir, { recursive: true, force: true });
  });

  it('écriture atomique : ne laisse pas de fichier .tmp', () => {
    const dir = tmp();
    const f = join(dir, 'settings.json');
    writeSettings(f, DEFAULT_SETTINGS);
    expect(existsSync(f + '.tmp')).toBe(false);
    expect(existsSync(f)).toBe(true);
    rmSync(dir, { recursive: true, force: true });
  });
});
```

- [ ] **Step 2 : Lancer le test pour vérifier l'échec**

Run: `npx vitest run src/main/settings/store.test.ts`
Expected: FAIL — `Cannot find module './store'`.

- [ ] **Step 3 : Écrire le store**

Create `src/main/settings/store.ts` :

```ts
import { readFileSync, writeFileSync, renameSync } from 'node:fs';
import { SettingsSchema, DEFAULT_SETTINGS, type Settings } from '../../shared/settings-schema';

// Lecture tolérante : fichier absent / JSON non-parseable → DEFAULT_SETTINGS.
// Sinon SettingsSchema.parse ne lève jamais (chaque champ a un .catch),
// donc un settings.json partiel ou partiellement corrompu donne quand même un Settings complet.
export function readSettings(path: string): Settings {
  try {
    return SettingsSchema.parse(JSON.parse(readFileSync(path, 'utf-8')));
  } catch {
    return DEFAULT_SETTINGS;
  }
}

// Écriture atomique : write tmp puis rename → évite un JSON tronqué si le disque lâche.
export function writeSettings(path: string, settings: Settings): void {
  const valid = SettingsSchema.parse(settings);
  const tmp = path + '.tmp';
  writeFileSync(tmp, JSON.stringify(valid, null, 2), 'utf-8');
  renameSync(tmp, path);
}
```

- [ ] **Step 4 : Lancer le test pour vérifier le succès**

Run: `npx vitest run src/main/settings/store.test.ts`
Expected: PASS (5 tests).

- [ ] **Step 5 : Commit**

```bash
git add src/main/settings/store.ts src/main/settings/store.test.ts
git commit -m ":sparkles: store des réglages (read/write atomique, validation Zod tolérante)"
```

---

## Task 3 : Secrets chiffrés (safeStorage)

**Files:**
- Create: `src/main/settings/secrets.ts`
- Test: `src/main/settings/secrets.test.ts`

- [ ] **Step 1 : Écrire le test (échoue)**

Le test mocke `electron` : `safeStorage` avec un faux chiffrement réversible (`enc:` + texte) et `app.getPath` vers un tmpdir réel. Le FS est réel (tmpdir), seul le chiffrement est simulé.

Create `src/main/settings/secrets.test.ts` :

```ts
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { mkdtempSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

let encryptionAvailable = true;
const userDir = mkdtempSync(join(tmpdir(), 'secrets-'));

vi.mock('electron', () => ({
  app: { getPath: () => userDir },
  safeStorage: {
    isEncryptionAvailable: () => encryptionAvailable,
    encryptString: (s: string) => Buffer.from('enc:' + s),
    decryptString: (b: Buffer) => b.toString('utf-8').slice(4),
  },
}));

import { setAnthropicKey, getAnthropicKey, hasAnthropicKey } from './secrets';

beforeEach(() => {
  encryptionAvailable = true;
  setAnthropicKey(''); // repart d'un état propre (supprime le fichier)
});

describe('secrets', () => {
  it('round-trip set→has→get', () => {
    expect(hasAnthropicKey()).toBe(false);
    setAnthropicKey('sk-ant-123');
    expect(hasAnthropicKey()).toBe(true);
    expect(getAnthropicKey()).toBe('sk-ant-123');
  });

  it('getAnthropicKey renvoie undefined si absent', () => {
    expect(getAnthropicKey()).toBeUndefined();
  });

  it("setAnthropicKey('') efface la clé", () => {
    setAnthropicKey('sk-ant-123');
    setAnthropicKey('');
    expect(hasAnthropicKey()).toBe(false);
    expect(getAnthropicKey()).toBeUndefined();
  });

  it('throw si le chiffrement est indisponible (jamais de stockage en clair)', () => {
    encryptionAvailable = false;
    expect(() => setAnthropicKey('sk-ant-123')).toThrow(/chiffrement indisponible/i);
    expect(hasAnthropicKey()).toBe(false);
  });
});
```

- [ ] **Step 2 : Lancer le test pour vérifier l'échec**

Run: `npx vitest run src/main/settings/secrets.test.ts`
Expected: FAIL — `Cannot find module './secrets'`.

- [ ] **Step 3 : Écrire le module secrets**

Create `src/main/settings/secrets.ts` :

```ts
import { app, safeStorage } from 'electron';
import { join } from 'node:path';
import { existsSync, readFileSync, writeFileSync, rmSync } from 'node:fs';

function keyPath(): string {
  return join(app.getPath('userData'), 'anthropic-key.enc');
}

// key === '' → effacement explicite. Sinon chiffrement obligatoire (jamais en clair).
export function setAnthropicKey(key: string): void {
  const path = keyPath();
  if (key === '') {
    if (existsSync(path)) rmSync(path);
    return;
  }
  if (!safeStorage.isEncryptionAvailable())
    throw new Error('Chiffrement indisponible sur ce système : clé non enregistrée.');
  writeFileSync(path, safeStorage.encryptString(key));
}

export function getAnthropicKey(): string | undefined {
  const path = keyPath();
  if (!existsSync(path)) return undefined;
  try {
    return safeStorage.decryptString(readFileSync(path));
  } catch {
    return undefined;
  }
}

export function hasAnthropicKey(): boolean {
  return existsSync(keyPath());
}
```

- [ ] **Step 4 : Lancer le test pour vérifier le succès**

Run: `npx vitest run src/main/settings/secrets.test.ts`
Expected: PASS (4 tests).

- [ ] **Step 5 : Commit**

```bash
git add src/main/settings/secrets.ts src/main/settings/secrets.test.ts
git commit -m ":lock: clé API Anthropic chiffrée via safeStorage (anthropic-key.enc)"
```

---

## Task 4 : `config.ts` devient une façade

`chat-handler` importe `loadLLMConfig` (async) et `anthropicApiKey` (sync) — ces deux signatures sont **conservées** pour éviter tout churn LLM. `readLLMConfig`/`DEFAULT_LLM_CONFIG` disparaissent (leur rôle est repris par `store` + `settings-schema`). Les tests qui les couvraient ont migré en Task 2.

**Files:**
- Modify: `src/main/llm/config.ts`
- Test: `src/main/llm/config.test.ts` (réécrit)

- [ ] **Step 1 : Réécrire le test de config (échoue)**

Le test mocke `./settings/secrets` (via factory → le vrai module, qui importe `electron`, n'est jamais chargé). `loadLLMConfig` n'est pas appelé ici, donc aucun `import('electron')` dynamique ne s'exécute.

Replace `src/main/llm/config.test.ts` entirely with :

```ts
import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('../settings/secrets', () => ({ getAnthropicKey: vi.fn() }));

import { getAnthropicKey } from '../settings/secrets';
import { anthropicApiKey } from './config';

const mockGet = vi.mocked(getAnthropicKey);

beforeEach(() => {
  mockGet.mockReset();
  delete process.env.ANTHROPIC_API_KEY;
});

describe('anthropicApiKey', () => {
  it('priorise la clé chiffrée (safeStorage) sur l\'env', () => {
    mockGet.mockReturnValue('sk-enc');
    process.env.ANTHROPIC_API_KEY = 'sk-env';
    expect(anthropicApiKey()).toBe('sk-enc');
  });

  it('retombe sur ANTHROPIC_API_KEY si pas de clé chiffrée', () => {
    mockGet.mockReturnValue(undefined);
    process.env.ANTHROPIC_API_KEY = 'sk-env';
    expect(anthropicApiKey()).toBe('sk-env');
  });

  it('renvoie undefined si ni clé chiffrée ni env', () => {
    mockGet.mockReturnValue(undefined);
    expect(anthropicApiKey()).toBeUndefined();
  });
});
```

- [ ] **Step 2 : Lancer le test pour vérifier l'échec**

Run: `npx vitest run src/main/llm/config.test.ts`
Expected: FAIL — `anthropicApiKey` renvoie encore `process.env...` sans consulter `getAnthropicKey` (le mock n'est pas pris en compte par l'ancienne implémentation).

- [ ] **Step 3 : Réécrire `config.ts` en façade**

Replace `src/main/llm/config.ts` entirely with :

```ts
import { readSettings } from '../settings/store';
import { getAnthropicKey } from '../settings/secrets';

// Interface conservée pour chat-handler (pas de churn LLM).
export interface LLMConfig {
  provider: 'ollama' | 'anthropic';
  ollamaModel: string;
  anthropicModel: string;
}

export async function loadLLMConfig(): Promise<LLMConfig> {
  const { app } = await import('electron');
  const { join } = await import('node:path');
  const s = readSettings(join(app.getPath('userData'), 'settings.json'));
  return { provider: s.provider, ollamaModel: s.ollamaModel, anthropicModel: s.anthropicModel };
}

// safeStorage primaire, ANTHROPIC_API_KEY en secours.
export function anthropicApiKey(): string | undefined {
  return getAnthropicKey() ?? process.env.ANTHROPIC_API_KEY;
}
```

- [ ] **Step 4 : Lancer le test pour vérifier le succès**

Run: `npx vitest run src/main/llm/config.test.ts`
Expected: PASS (3 tests).

- [ ] **Step 5 : Vérifier que `chat-handler` compile toujours (aucun churn)**

Run: `wsl -e bash -lic 'cd ~/dev/sideseek && npm run typecheck'`
Expected: PASS — `chat-handler.ts` utilise toujours `loadLLMConfig()` (async) et `anthropicApiKey()` (sync) inchangés.

- [ ] **Step 6 : Commit**

```bash
git add src/main/llm/config.ts src/main/llm/config.test.ts
git commit -m ":recycle: config.ts façade : settings/store + safeStorage primaire, env secours"
```

---

## Task 5 : Handlers IPC settings

6 canaux `ipcMain.handle` (calqués sur `presets:*`), enregistrés au démarrage.

**Files:**
- Create: `src/main/ipc/settings-handler.ts`
- Test: `src/main/ipc/settings-handler.test.ts`
- Modify: `src/main/index.ts`

- [ ] **Step 1 : Écrire le test du handler (échoue)**

Le test capture les handlers via un mock `ipcMain`, mocke `store`/`secrets`/`@anthropic-ai/sdk` et `global.fetch`. `SettingsSchema` reste réel (pur).

Create `src/main/ipc/settings-handler.test.ts` :

```ts
import { describe, it, expect, vi, beforeEach } from 'vitest';

const handlers = new Map<string, (...a: unknown[]) => unknown>();
const listMock = vi.fn();

vi.mock('electron', () => ({
  ipcMain: { handle: (ch: string, fn: (...a: unknown[]) => unknown) => handlers.set(ch, fn) },
  app: { getPath: () => '/tmp/sideseek-test' },
}));
vi.mock('../settings/store', () => ({
  readSettings: vi.fn(() => ({
    provider: 'ollama',
    ollamaUrl: 'http://localhost:11434',
    ollamaModel: 'llama3.1:8b',
    anthropicModel: 'claude-opus-4-8',
  })),
  writeSettings: vi.fn(),
}));
vi.mock('../settings/secrets', () => ({
  setAnthropicKey: vi.fn(),
  getAnthropicKey: vi.fn(() => undefined),
  hasAnthropicKey: vi.fn(() => false),
}));
vi.mock('@anthropic-ai/sdk', () => ({
  default: class {
    models = { list: listMock };
  },
}));

import { registerSettingsHandlers } from './settings-handler';

// invoque un handler comme ipcMain.handle le ferait (event en 1er arg, ignoré)
const call = (ch: string, payload?: unknown) => handlers.get(ch)!({}, payload);

beforeEach(() => {
  handlers.clear();
  listMock.mockReset();
  vi.restoreAllMocks();
  registerSettingsHandlers();
});

describe('settings:get', () => {
  it('renvoie les réglages sans aucune clé', async () => {
    const s = (await call('settings:get')) as Record<string, unknown>;
    expect(s.provider).toBe('ollama');
    expect('anthropicApiKey' in s).toBe(false);
    expect('key' in s).toBe(false);
  });
});

describe('settings:listOllamaModels', () => {
  it('liste les noms de modèles depuis /api/tags', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ ok: true, json: async () => ({ models: [{ name: 'a' }, { name: 'b' }] }) })),
    );
    const r = await call('settings:listOllamaModels', { ollamaUrl: 'http://localhost:11434' });
    expect(r).toEqual({ models: ['a', 'b'] });
  });

  it('renvoie une erreur si Ollama est injoignable', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('ECONNREFUSED'); }));
    const r = (await call('settings:listOllamaModels', { ollamaUrl: 'http://localhost:11434' })) as {
      error: string;
    };
    expect(r.error).toMatch(/injoignable/i);
  });
});

describe('settings:testConnection', () => {
  it('Ollama joignable → ok + nombre de modèles', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ ok: true, json: async () => ({ models: [{ name: 'a' }] }) })),
    );
    const r = await call('settings:testConnection', { provider: 'ollama', ollamaUrl: 'http://localhost:11434' });
    expect(r).toEqual({ ok: true, detail: '1 modèles détectés' });
  });

  it('Anthropic 401 → clé refusée', async () => {
    listMock.mockRejectedValue(Object.assign(new Error('Unauthorized'), { status: 401 }));
    const r = await call('settings:testConnection', { provider: 'anthropic', anthropicKey: 'sk-bad' });
    expect(r).toEqual({ ok: false, detail: 'Clé refusée (401)' });
  });

  it('Anthropic ok → clé valide', async () => {
    listMock.mockResolvedValue({ data: [] });
    const r = await call('settings:testConnection', { provider: 'anthropic', anthropicKey: 'sk-ok' });
    expect(r).toEqual({ ok: true, detail: 'Clé valide' });
  });
});

describe('settings:setAnthropicKey', () => {
  it('renvoie { ok: true } en cas de succès', async () => {
    const r = await call('settings:setAnthropicKey', { key: 'sk-ant' });
    expect(r).toEqual({ ok: true });
  });
});
```

- [ ] **Step 2 : Lancer le test pour vérifier l'échec**

Run: `npx vitest run src/main/ipc/settings-handler.test.ts`
Expected: FAIL — `Cannot find module './settings-handler'`.

- [ ] **Step 3 : Écrire le handler**

Create `src/main/ipc/settings-handler.ts` :

```ts
import { ipcMain, app } from 'electron';
import { join } from 'node:path';
import Anthropic from '@anthropic-ai/sdk';
import { readSettings, writeSettings } from '../settings/store';
import { setAnthropicKey, getAnthropicKey, hasAnthropicKey } from '../settings/secrets';
import { SettingsSchema, type Settings } from '../../shared/settings-schema';

function settingsPath(): string {
  return join(app.getPath('userData'), 'settings.json');
}

export function registerSettingsHandlers(): void {
  // Lit les réglages (defaults si absent). Ne renvoie JAMAIS la clé.
  ipcMain.handle('settings:get', (): Settings => readSettings(settingsPath()));

  ipcMain.handle('settings:set', (_e, raw: unknown): { ok: true } | { error: string } => {
    try {
      writeSettings(settingsPath(), SettingsSchema.parse(raw));
      return { ok: true };
    } catch (e) {
      return { error: e instanceof Error ? e.message : String(e) };
    }
  });

  ipcMain.handle('settings:hasAnthropicKey', (): boolean => hasAnthropicKey());

  ipcMain.handle(
    'settings:setAnthropicKey',
    (_e, { key }: { key: string }): { ok: true } | { error: string } => {
      try {
        setAnthropicKey(key);
        return { ok: true };
      } catch (e) {
        return { error: e instanceof Error ? e.message : String(e) };
      }
    },
  );

  ipcMain.handle(
    'settings:listOllamaModels',
    async (_e, { ollamaUrl }: { ollamaUrl: string }): Promise<{ models: string[] } | { error: string }> => {
      try {
        const r = await fetch(`${ollamaUrl}/api/tags`);
        if (!r.ok) return { error: `Ollama a répondu ${r.status}` };
        const data = (await r.json()) as { models?: { name: string }[] };
        return { models: (data.models ?? []).map((m) => m.name) };
      } catch {
        return { error: 'Ollama injoignable' };
      }
    },
  );

  ipcMain.handle(
    'settings:testConnection',
    async (
      _e,
      payload: { provider: 'ollama' | 'anthropic'; ollamaUrl?: string; anthropicKey?: string },
    ): Promise<{ ok: boolean; detail: string }> => {
      if (payload.provider === 'ollama') {
        try {
          const r = await fetch(`${payload.ollamaUrl}/api/tags`);
          if (!r.ok) return { ok: false, detail: `Ollama a répondu ${r.status}` };
          const data = (await r.json()) as { models?: unknown[] };
          return { ok: true, detail: `${data.models?.length ?? 0} modèles détectés` };
        } catch {
          return { ok: false, detail: 'Ollama injoignable' };
        }
      }
      // Anthropic : clé du payload (saisie en cours) sinon clé enregistrée.
      const key = payload.anthropicKey || getAnthropicKey();
      if (!key) return { ok: false, detail: 'Aucune clé à tester' };
      try {
        await new Anthropic({ apiKey: key }).models.list(); // appel léger, pas de génération
        return { ok: true, detail: 'Clé valide' };
      } catch (e) {
        if ((e as { status?: number }).status === 401) return { ok: false, detail: 'Clé refusée (401)' };
        return { ok: false, detail: e instanceof Error ? e.message : String(e) };
      }
    },
  );
}
```

- [ ] **Step 4 : Lancer le test pour vérifier le succès**

Run: `npx vitest run src/main/ipc/settings-handler.test.ts`
Expected: PASS (7 tests).

- [ ] **Step 5 : Enregistrer les handlers au démarrage**

In `src/main/index.ts`, add the import after the chat-handler import :

```ts
import { registerSettingsHandlers } from './ipc/settings-handler';
```

And call it inside `app.whenReady().then(...)`, after `registerChatHandlers();` :

```ts
  registerPresetHandlers();
  registerChatHandlers();
  registerSettingsHandlers();
  createWindow();
```

- [ ] **Step 6 : Commit**

```bash
git add src/main/ipc/settings-handler.ts src/main/ipc/settings-handler.test.ts src/main/index.ts
git commit -m ":sparkles: 6 canaux IPC settings (get/set/clé/test/listOllamaModels)"
```

---

## Task 6 : Exposition preload

**Files:**
- Modify: `src/preload/index.ts`

> `src/preload/preload.d.ts` n'a pas besoin de changer : il déclare `window.sideseek: SideseekApi` et `SideseekApi = typeof api` est ré-inféré automatiquement.

- [ ] **Step 1 : Ajouter le namespace `settings` au bridge**

In `src/preload/index.ts`, add the import near the other type imports :

```ts
import type { Settings } from '../shared/settings-schema';
```

Then add a `settings` block to the `api` object, after the `chat` block :

```ts
  settings: {
    get: (): Promise<Settings> => ipcRenderer.invoke('settings:get'),
    set: (s: Settings): Promise<{ ok: true } | { error: string }> =>
      ipcRenderer.invoke('settings:set', s),
    hasAnthropicKey: (): Promise<boolean> => ipcRenderer.invoke('settings:hasAnthropicKey'),
    setAnthropicKey: (key: string): Promise<{ ok: true } | { error: string }> =>
      ipcRenderer.invoke('settings:setAnthropicKey', { key }),
    testConnection: (p: {
      provider: 'ollama' | 'anthropic';
      ollamaUrl?: string;
      anthropicKey?: string;
    }): Promise<{ ok: boolean; detail: string }> => ipcRenderer.invoke('settings:testConnection', p),
    listOllamaModels: (p: { ollamaUrl: string }): Promise<{ models: string[] } | { error: string }> =>
      ipcRenderer.invoke('settings:listOllamaModels', p),
  },
```

- [ ] **Step 2 : Vérifier le typecheck**

Run: `wsl -e bash -lic 'cd ~/dev/sideseek && npm run typecheck'`
Expected: PASS.

- [ ] **Step 3 : Commit**

```bash
git add src/preload/index.ts
git commit -m ":electric_plug: expose window.sideseek.settings (6 canaux)"
```

---

## Task 7 : Client renderer typé

**Files:**
- Create: `src/renderer/settings/client.ts`
- Test: `src/renderer/settings/client.test.ts`

- [ ] **Step 1 : Écrire le test (échoue)**

Create `src/renderer/settings/client.test.ts` :

```ts
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { getSettings, setSettings, setAnthropicKey, testConnection, listOllamaModels } from './client';
import { DEFAULT_SETTINGS } from '../../shared/settings-schema';

const settings = {
  get: vi.fn(),
  set: vi.fn(),
  hasAnthropicKey: vi.fn(),
  setAnthropicKey: vi.fn(),
  testConnection: vi.fn(),
  listOllamaModels: vi.fn(),
};

beforeEach(() => {
  Object.values(settings).forEach((m) => m.mockReset());
  (globalThis as unknown as { window: unknown }).window = { sideseek: { settings } };
});

describe('settings client', () => {
  it('getSettings délègue à window.sideseek.settings.get', async () => {
    settings.get.mockResolvedValue(DEFAULT_SETTINGS);
    expect(await getSettings()).toEqual(DEFAULT_SETTINGS);
    expect(settings.get).toHaveBeenCalledOnce();
  });

  it('setSettings passe le Settings tel quel', async () => {
    settings.set.mockResolvedValue({ ok: true });
    await setSettings(DEFAULT_SETTINGS);
    expect(settings.set).toHaveBeenCalledWith(DEFAULT_SETTINGS);
  });

  it('setAnthropicKey passe la chaîne brute', async () => {
    settings.setAnthropicKey.mockResolvedValue({ ok: true });
    await setAnthropicKey('sk-ant');
    expect(settings.setAnthropicKey).toHaveBeenCalledWith('sk-ant');
  });

  it('listOllamaModels enveloppe l\'URL dans { ollamaUrl }', async () => {
    settings.listOllamaModels.mockResolvedValue({ models: [] });
    await listOllamaModels('http://localhost:11434');
    expect(settings.listOllamaModels).toHaveBeenCalledWith({ ollamaUrl: 'http://localhost:11434' });
  });

  it('testConnection passe le payload tel quel', async () => {
    settings.testConnection.mockResolvedValue({ ok: true, detail: 'ok' });
    await testConnection({ provider: 'ollama', ollamaUrl: 'http://localhost:11434' });
    expect(settings.testConnection).toHaveBeenCalledWith({
      provider: 'ollama',
      ollamaUrl: 'http://localhost:11434',
    });
  });
});
```

- [ ] **Step 2 : Lancer le test pour vérifier l'échec**

Run: `npx vitest run src/renderer/settings/client.test.ts`
Expected: FAIL — `Cannot find module './client'`.

- [ ] **Step 3 : Écrire le client**

Create `src/renderer/settings/client.ts` :

```ts
import type { Settings } from '../../shared/settings-schema';

// Fin wrapper typé autour de window.sideseek.settings (IPC).
// Le bridge n'existe que dans le renderer Electron ; en revue navigateur il est absent.
const bridge = () => {
  const api = window.sideseek?.settings;
  if (!api) throw new Error('bridge settings indisponible (hors Electron ?)');
  return api;
};

export const getSettings = (): Promise<Settings> => bridge().get();
export const setSettings = (s: Settings) => bridge().set(s);
export const hasAnthropicKey = (): Promise<boolean> => bridge().hasAnthropicKey();
export const setAnthropicKey = (key: string) => bridge().setAnthropicKey(key);
export const testConnection = (p: {
  provider: 'ollama' | 'anthropic';
  ollamaUrl?: string;
  anthropicKey?: string;
}) => bridge().testConnection(p);
export const listOllamaModels = (ollamaUrl: string) => bridge().listOllamaModels({ ollamaUrl });
```

- [ ] **Step 4 : Lancer le test pour vérifier le succès**

Run: `npx vitest run src/renderer/settings/client.test.ts`
Expected: PASS (5 tests).

- [ ] **Step 5 : Commit**

```bash
git add src/renderer/settings/client.ts src/renderer/settings/client.test.ts
git commit -m ":sparkles: client renderer typé pour les réglages (wrappers IPC)"
```

---

## Task 8 : Icône engrenage

**Files:**
- Modify: `src/renderer/components/icons.tsx`

- [ ] **Step 1 : Ajouter `IconGear`**

In `src/renderer/components/icons.tsx`, add after `IconArrow` (end of file, before any trailing exports) :

```tsx
export const IconGear = (p: IconProps) => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="3" />
    <path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M19.1 4.9L17 7M7 17l-2.1 2.1" />
  </Svg>
);
```

- [ ] **Step 2 : Vérifier le typecheck**

Run: `wsl -e bash -lic 'cd ~/dev/sideseek && npm run typecheck'`
Expected: PASS.

- [ ] **Step 3 : Commit**

```bash
git add src/renderer/components/icons.tsx
git commit -m ":lipstick: ajoute IconGear (bouton réglages)"
```

---

## Task 9 : Câblage de l'écran Settings

Réécriture de `Screen5Settings.tsx` : prend une prop `onClose`, garde un **state local de formulaire** chargé au montage, désactive les contrôles hors-scope (OpenAI, Avancé, URL Ollama) avec un badge « bientôt ». Pas de test composant (vérification manuelle, cohérent avec le repo).

**Files:**
- Modify: `src/renderer/screens/Screen5Settings.tsx`

- [ ] **Step 1 : Réécrire le composant câblé**

Replace `src/renderer/screens/Screen5Settings.tsx` entirely with :

```tsx
// ÉCRAN 5 — Settings (provider LLM). Câblé : charge au montage, Enregistrer / Annuler.
// State local de formulaire (modale ponctuelle, seul settings.json est partagé).
import { useEffect, useState } from 'react';
import { ACID } from '../theme';
import { IconChevron, IconRefresh, IconClose, IconEye, IconCheck, IconAlert } from '../components/icons';
import type { Settings } from '../../shared/settings-schema';
import { DEFAULT_SETTINGS } from '../../shared/settings-schema';
import {
  getSettings,
  setSettings,
  hasAnthropicKey as fetchHasKey,
  setAnthropicKey as saveKey,
  testConnection,
  listOllamaModels,
} from '../settings/client';

/* glyphes neutres par provider (pas de logo de marque) */
function ProviderGlyph({ shape, color }: { shape: string; color: string }) {
  if (shape === 'ring')
    return (
      <svg width="22" height="22" viewBox="0 0 22 22">
        <circle cx="11" cy="11" r="7" fill="none" stroke={color} strokeWidth="2.4" />
      </svg>
    );
  if (shape === 'square')
    return (
      <svg width="22" height="22" viewBox="0 0 22 22">
        <rect x="4" y="4" width="14" height="14" rx="3" fill={color} />
      </svg>
    );
  return (
    <svg width="22" height="22" viewBox="0 0 22 22">
      <path d="M11 3l8 15H3z" fill="none" stroke={color} strokeWidth="2.4" strokeLinejoin="round" />
    </svg>
  );
}

type ChipState = 'ok' | 'warn' | 'off';
function StatusChip({ state, children }: { state: ChipState; children: React.ReactNode }) {
  const map: Record<ChipState, string> = {
    ok: 'text-acid bg-acid/10 border-acid/30',
    warn: 'text-amber bg-amber/10 border-amber/30',
    off: 'text-muted bg-deep border-edge',
  };
  return (
    <span className={'inline-flex items-center gap-1 font-mono text-[10px] px-1.5 py-0.5 rounded border ' + map[state]}>
      {state === 'ok' && <IconCheck s={11} />}
      {children}
    </span>
  );
}

function SoonBadge() {
  return <span className="font-mono text-[9px] uppercase tracking-wider text-muted border border-edge rounded px-1.5 py-0.5">bientôt</span>;
}

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-baseline justify-between">
        <label className="text-[12px] font-medium text-txt/90">{label}</label>
        {hint && <span className="font-mono text-[10px] text-muted">{hint}</span>}
      </div>
      {children}
    </div>
  );
}

interface ProviderMeta {
  id: 'ollama' | 'anthropic' | 'openai';
  name: string;
  sub: string;
  shape: string;
  disabled?: boolean;
}
const PROVIDERS: ProviderMeta[] = [
  { id: 'ollama', name: 'Ollama', sub: 'Local · gratuit', shape: 'square' },
  { id: 'anthropic', name: 'Anthropic', sub: 'Cloud · Claude', shape: 'ring' },
  { id: 'openai', name: 'OpenAI', sub: 'Cloud · GPT', shape: 'tri', disabled: true },
];

type TestResult = { state: ChipState; detail: string } | null;

export default function Screen5Settings({ onClose }: { onClose: () => void }) {
  const [form, setForm] = useState<Settings>(DEFAULT_SETTINGS);
  const [keyExists, setKeyExists] = useState(false);
  const [keyInput, setKeyInput] = useState(''); // vide = ne pas toucher la clé existante
  const [showKey, setShowKey] = useState(false);
  const [ollamaModels, setOllamaModels] = useState<string[]>([]);
  const [test, setTest] = useState<TestResult>(null);
  const [banner, setBanner] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);

  // Charge au montage : settings + présence de clé + modèles Ollama.
  async function load() {
    const s = await getSettings();
    setForm(s);
    setKeyExists(await fetchHasKey());
    setKeyInput('');
    setTest(null);
    setBanner(null);
    if (s.provider === 'ollama') void refreshModels(s.ollamaUrl);
  }
  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function refreshModels(url: string) {
    const r = await listOllamaModels(url);
    if ('models' in r) setOllamaModels(r.models);
    else setBanner({ kind: 'error', text: r.error });
  }

  async function runTest() {
    setTest(null);
    const r = await testConnection({
      provider: form.provider,
      ollamaUrl: form.ollamaUrl,
      anthropicKey: keyInput || undefined,
    });
    setTest({ state: r.ok ? 'ok' : 'warn', detail: r.detail });
  }

  async function save() {
    setBanner(null);
    // 1) clé d'abord (si saisie) — champ vide laissé tel quel : on ne touche pas la clé existante
    if (keyInput) {
      const rk = await saveKey(keyInput);
      if ('error' in rk) {
        setBanner({ kind: 'error', text: rk.error });
        return;
      }
      setKeyExists(true);
      setKeyInput('');
    }
    // 2) réglages
    const rs = await setSettings(form);
    if ('error' in rs) {
      setBanner({ kind: 'error', text: rs.error });
      return;
    }
    setBanner({ kind: 'ok', text: 'Réglages enregistrés. La prochaine requête les utilisera.' });
  }

  const isOllama = form.provider === 'ollama';

  return (
    <div className="h-full dotgrid grid place-items-center p-6 relative">
      <div className="absolute inset-0 bg-deep/70" onClick={onClose} />

      <div
        className="relative w-full max-w-[680px] max-h-full flex flex-col bg-surface border border-edge rounded-2xl overflow-hidden"
        style={{ boxShadow: '0 24px 80px #000a' }}
      >
        {/* header */}
        <div className="shrink-0 flex items-center justify-between px-5 h-14 border-b border-edge">
          <div className="flex items-center gap-2.5">
            <h2 className="text-[15px] font-semibold">Paramètres</h2>
            <span className="font-mono text-[11px] text-muted">· Tuteur IA</span>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-lg grid place-items-center text-muted hover:text-txt hover:bg-elevated transition"
          >
            <IconClose s={18} />
          </button>
        </div>

        {/* body */}
        <div className="overflow-y-auto px-5 py-5 flex flex-col gap-6">
          {/* PROVIDER */}
          <section>
            <h3 className="font-mono text-[11px] uppercase tracking-[0.16em] text-muted mb-3">Provider du tuteur</h3>
            <div className="grid grid-cols-3 gap-3">
              {PROVIDERS.map((p) => {
                const selected = form.provider === p.id;
                return (
                  <button
                    key={p.id}
                    disabled={p.disabled}
                    onClick={() => !p.disabled && setForm((f) => ({ ...f, provider: p.id as Settings['provider'] }))}
                    className={
                      'relative text-left rounded-xl border p-3.5 transition-colors ' +
                      (p.disabled
                        ? 'bg-deep border-edge opacity-50 cursor-not-allowed'
                        : selected
                          ? 'bg-elevated border-acid/50'
                          : 'bg-deep border-edge hover:border-edge/80')
                    }
                    style={selected ? { boxShadow: '0 0 0 1px #00ff9d33' } : {}}
                  >
                    <div className="flex items-start justify-between">
                      <div className="w-10 h-10 rounded-lg bg-deep border border-edge grid place-items-center">
                        <ProviderGlyph shape={p.shape} color={selected ? ACID : '#8a8a9a'} />
                      </div>
                      <span className={'w-4 h-4 rounded-full border-2 grid place-items-center ' + (selected ? 'border-acid' : 'border-edge')}>
                        {selected && <span className="w-2 h-2 rounded-full bg-acid" style={{ boxShadow: '0 0 5px #00ff9d' }} />}
                      </span>
                    </div>
                    <div className="mt-3 text-[14px] font-semibold flex items-center gap-1.5">
                      {p.name}
                      {p.disabled && <SoonBadge />}
                    </div>
                    <div className="text-[11px] text-muted">{p.sub}</div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* OLLAMA */}
          {isOllama && (
            <section className="rounded-xl border border-acid/30 bg-acid/[0.03] p-4 flex flex-col gap-4">
              <div className="flex items-center gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-acid" />
                <h3 className="text-[13px] font-semibold">
                  Ollama <span className="text-muted font-normal">· actif</span>
                </h3>
              </div>
              <Field label="URL du serveur" hint="lecture seule · bientôt éditable">
                <div className="flex items-center h-9 px-3 rounded-lg bg-deep border border-edge font-mono text-[13px] text-muted">
                  {form.ollamaUrl}
                </div>
              </Field>
              <div className="grid grid-cols-[1fr_auto] gap-2 items-end">
                <Field label="Modèle" hint={`${ollamaModels.length} installés`}>
                  <select
                    value={form.ollamaModel}
                    onChange={(e) => setForm((f) => ({ ...f, ollamaModel: e.target.value }))}
                    className="h-9 px-3 rounded-lg bg-deep border border-edge font-mono text-[13px] text-txt/90"
                  >
                    {/* garde la valeur courante visible même si /api/tags ne l'a pas renvoyée */}
                    {!ollamaModels.includes(form.ollamaModel) && <option value={form.ollamaModel}>{form.ollamaModel}</option>}
                    {ollamaModels.map((m) => (
                      <option key={m} value={m}>{m}</option>
                    ))}
                  </select>
                </Field>
                <button
                  onClick={() => void refreshModels(form.ollamaUrl)}
                  className="flex items-center gap-1.5 h-9 px-3 rounded-lg bg-deep border border-edge text-muted text-[12px] hover:text-acid hover:border-acid/40 transition"
                >
                  <IconRefresh s={14} /> Rafraîchir
                </button>
              </div>
              {ollamaModels.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {ollamaModels.map((m) => (
                    <span
                      key={m}
                      className={
                        'font-mono text-[10px] px-2 py-1 rounded-md border ' +
                        (m === form.ollamaModel ? 'text-acid bg-acid/10 border-acid/30' : 'text-muted bg-deep border-edge')
                      }
                    >
                      {m}
                    </span>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* ANTHROPIC */}
          {form.provider === 'anthropic' && (
            <section className="rounded-xl border border-edge bg-deep/40 p-4 flex flex-col gap-4">
              <div className="flex items-center justify-between">
                <h3 className="text-[13px] font-semibold">
                  Anthropic <span className="text-muted font-normal">· Claude</span>
                </h3>
                <StatusChip state={keyExists ? 'ok' : 'warn'}>{keyExists ? 'Clé enregistrée' : 'Clé manquante'}</StatusChip>
              </div>
              <Field label="Clé API" hint="stockée chiffrée · safeStorage">
                <div className="flex items-center gap-2">
                  <div className="flex-1 flex items-center h-9 px-3 rounded-lg bg-deep border border-edge font-mono text-[13px]">
                    <input
                      type={showKey ? 'text' : 'password'}
                      value={keyInput}
                      onChange={(e) => setKeyInput(e.target.value)}
                      placeholder={keyExists ? 'sk-ant-•••• (laisser vide pour conserver)' : 'sk-ant-...'}
                      className="flex-1 bg-transparent outline-none text-txt/90 placeholder:text-muted"
                    />
                    <button onClick={() => setShowKey((v) => !v)} className="text-muted hover:text-txt transition">
                      <IconEye s={16} />
                    </button>
                  </div>
                  <button
                    onClick={() => void runTest()}
                    className="h-9 px-3.5 rounded-lg bg-elevated border border-edge text-txt/90 text-[12px] font-medium hover:border-acid/40 hover:text-acid transition"
                  >
                    Tester la connexion
                  </button>
                </div>
              </Field>
              {test && <StatusChip state={test.state}>{test.detail}</StatusChip>}
            </section>
          )}

          {isOllama && test && (
            <div className="-mt-2">
              <StatusChip state={test.state}>{test.detail}</StatusChip>
            </div>
          )}
          {isOllama && (
            <button
              onClick={() => void runTest()}
              className="self-start h-9 px-3.5 rounded-lg bg-elevated border border-edge text-txt/90 text-[12px] font-medium hover:border-acid/40 hover:text-acid transition"
            >
              Tester la connexion
            </button>
          )}

          {/* AVANCÉ (hors scope — désactivé) */}
          <section className="rounded-xl border border-edge bg-deep/40 opacity-60">
            <div className="w-full flex items-center justify-between px-4 h-11">
              <span className="font-mono text-[11px] uppercase tracking-[0.16em] text-muted">Avancé</span>
              <div className="flex items-center gap-2">
                <SoonBadge />
                <IconChevron s={16} className="text-muted" />
              </div>
            </div>
            <div className="px-4 pb-4 text-[11px] text-muted border-t border-edge/60 pt-3">
              Température, max tokens et cache prompt arriveront dans un prochain cycle.
            </div>
          </section>
        </div>

        {/* footer */}
        <div className="shrink-0 flex flex-col gap-2 px-5 py-3 border-t border-edge bg-surface">
          {banner && (
            <div
              className={
                'flex items-center gap-2 text-[12px] px-3 py-2 rounded-lg border ' +
                (banner.kind === 'ok' ? 'text-acid bg-acid/10 border-acid/30' : 'text-amber bg-amber/10 border-amber/30')
              }
            >
              {banner.kind === 'ok' ? <IconCheck s={14} /> : <IconAlert s={14} />}
              {banner.text}
            </div>
          )}
          <div className="flex items-center justify-between">
            <span className="font-mono text-[11px] text-muted">Les modifications s'appliquent à la prochaine requête</span>
            <div className="flex gap-2">
              <button
                onClick={() => void load()}
                className="h-9 px-4 rounded-lg bg-deep border border-edge text-muted text-[13px] hover:text-txt transition"
              >
                Annuler
              </button>
              <button
                onClick={() => void save()}
                className="h-9 px-5 rounded-lg bg-acid text-deep text-[13px] font-semibold hover:brightness-110 transition"
              >
                Enregistrer
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
```

- [ ] **Step 2 : Vérifier le typecheck**

Run: `wsl -e bash -lic 'cd ~/dev/sideseek && npm run typecheck'`
Expected: PASS. (Si `IconAlert` n'accepte pas `s`/`className`, vérifier sa signature dans `icons.tsx` — toutes les icônes suivent `IconProps`.)

- [ ] **Step 3 : Commit**

```bash
git add src/renderer/screens/Screen5Settings.tsx
git commit -m ":lipstick: câble l'écran Settings (form state, charge/sauve, hors-scope désactivé)"
```

---

## Task 10 : Bouton ⚙️ + overlay dans App

`Screen5Settings` quitte le sélecteur d'écrans (il s'ouvre désormais en overlay). Un bouton ⚙️ à droite de la barre de nav de dev le monte ; le ✕ (ou le backdrop) le ferme.

**Files:**
- Modify: `src/renderer/App.tsx`

- [ ] **Step 1 : Câbler l'overlay**

Replace `src/renderer/App.tsx` entirely with :

```tsx
// Shell de dev : permet de naviguer entre les écrans du bundle de design.
// À terme, l'écran 1 (layout principal) sera le shell réel de l'app Electron.
// Settings s'ouvre en overlay (bouton ⚙️) en attendant le shell M5-E.
import { useState } from 'react';
import Screen2Sandbox from './screens/Screen2Sandbox';
import Screen3ChatTutor from './screens/Screen3ChatTutor';
import Screen4PresetBrowser from './screens/Screen4PresetBrowser';
import Screen5Settings from './screens/Screen5Settings';
import { IconGear } from './components/icons';

const SCREENS = [
  { id: '2', label: 'Sandbox', Component: Screen2Sandbox },
  { id: '3', label: 'ChatTutor', Component: Screen3ChatTutor },
  { id: '4', label: 'Presets', Component: Screen4PresetBrowser },
] as const;

export default function App() {
  const [active, setActive] = useState<(typeof SCREENS)[number]['id']>('2');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const Current = SCREENS.find((s) => s.id === active)!.Component;

  return (
    <div className="h-full flex flex-col">
      {/* barre de navigation de dev (hors design — outil de revue) */}
      <nav className="shrink-0 flex items-center gap-1 px-3 h-9 bg-black border-b border-edge">
        <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-muted mr-2">écrans</span>
        {SCREENS.map((s) => (
          <button
            key={s.id}
            onClick={() => setActive(s.id)}
            className={
              'px-2.5 h-6 rounded-md font-mono text-[11px] transition ' +
              (active === s.id ? 'bg-acid text-deep font-semibold' : 'text-muted hover:text-txt hover:bg-elevated')
            }
          >
            <span className="opacity-50 mr-1">{s.id}</span>
            {s.label}
          </button>
        ))}
        <button
          onClick={() => setSettingsOpen(true)}
          title="Paramètres"
          className="ml-auto w-6 h-6 rounded-md grid place-items-center text-muted hover:text-acid hover:bg-elevated transition"
        >
          <IconGear s={15} />
        </button>
      </nav>
      <div className="flex-1 min-h-0">
        <Current />
      </div>
      {settingsOpen && (
        <div className="absolute inset-0 z-50">
          <Screen5Settings onClose={() => setSettingsOpen(false)} />
        </div>
      )}
    </div>
  );
}
```

- [ ] **Step 2 : Vérifier le typecheck**

Run: `wsl -e bash -lic 'cd ~/dev/sideseek && npm run typecheck'`
Expected: PASS.

- [ ] **Step 3 : Commit**

```bash
git add src/renderer/App.tsx
git commit -m ":lipstick: bouton ⚙️ provisoire ouvrant Settings en overlay"
```

---

## Task 11 : Vérification finale

- [ ] **Step 1 : Suite Vitest complète**

Run: `wsl -e bash -lic 'cd ~/dev/sideseek && npx vitest run'`
Expected: PASS — tous les fichiers, dont `settings-schema`, `store`, `secrets`, `config`, `settings-handler`, `settings/client`.

- [ ] **Step 2 : Typecheck**

Run: `wsl -e bash -lic 'cd ~/dev/sideseek && npm run typecheck'`
Expected: PASS.

- [ ] **Step 3 : Build**

Run: `wsl -e bash -lic 'cd ~/dev/sideseek && npm run build'`
Expected: build OK (main + preload + renderer).

- [ ] **Step 4 : Validation manuelle des critères d'acceptation**

Lancer `npm run dev`, ouvrir l'overlay ⚙️ et vérifier :
1. Modifier provider/modèle + Enregistrer → `userData/settings.json` mis à jour ; requête chat suivante utilise le nouveau provider sans redémarrage.
2. Saisir une clé Anthropic + Enregistrer → `userData/anthropic-key.enc` créé ; après relance, chip « Clé enregistrée », chat Anthropic OK **sans** `ANTHROPIC_API_KEY`.
3. Aucune clé en clair sur le disque ; `settings:get` ne renvoie pas de clé.
4. « Tester la connexion » : résultat réel (Ollama joignable / clé valide / 401 / injoignable).
5. Sélecteur de modèles Ollama peuplé par `/api/tags` ; Rafraîchir le met à jour.
6. Carte OpenAI, section Avancé, champ URL visibles mais désactivés + badge « bientôt ».
7. Corrompre `settings.json` à la main → l'app ne crashe pas (defaults).

- [ ] **Step 5 : Mettre à jour le suivi des milestones**

Cocher M5-A dans `docs/superpowers/` / la mémoire de progression si applicable.

---

## Self-Review (effectuée à l'écriture)

**Couverture spec :**
- Persistance `settings.json` (provider/modèles/url) → Tasks 1-2, handler `settings:set`/`get` (Task 5), façade `loadLLMConfig` (Task 4). ✅
- Clé chiffrée safeStorage + fallback env → Tasks 3-4, critère 2. ✅
- Détection modèles Ollama + Rafraîchir → `listOllamaModels` (Task 5), UI (Task 9). ✅
- Tester la connexion (Ollama + Anthropic 401/valide) → `testConnection` (Task 5), UI (Task 9). ✅
- Écran câblé + bandeaux + Annuler → Task 9. ✅
- Bouton ⚙️ overlay → Task 10. ✅
- Contrôles hors-scope `disabled` + « bientôt » → Task 9 (OpenAI, Avancé, URL). ✅
- `settings:get` ne renvoie jamais la clé → schéma sans clé (Task 1) + test handler (Task 5). ✅
- Écriture atomique → `writeSettings` + test (Task 2). ✅
- Erreurs visibles (corrompu→defaults, safeStorage indispo→throw, Ollama injoignable, 401) → Tasks 2/3/5/9. ✅

**Cohérence des types :** `Settings`, `DEFAULT_SETTINGS`, `SettingsSchema` (shared) ; `loadLLMConfig`/`anthropicApiKey` (signatures conservées pour chat-handler) ; wrappers client identiques aux noms de canaux. Vérifié.

**Pas de placeholder :** chaque step de code contient le code complet ; commandes et sorties attendues explicites.
