import { describe, it, expect, vi, beforeEach } from 'vitest';
import { join } from 'node:path';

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
import { writeSettings } from '../settings/store';
import { hasAnthropicKey } from '../settings/secrets';

// invoque un handler comme ipcMain.handle le ferait (event en 1er arg, ignoré)
const call = (ch: string, payload?: unknown) => handlers.get(ch)!({}, payload);

beforeEach(() => {
  handlers.clear();
  vi.clearAllMocks(); // réinitialise l'historique d'appels (writeSettings, listMock, etc.) sans perdre les impls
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
  it('Ollama joignable → ok + nombre de modèles (singulier pour 1)', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ ok: true, json: async () => ({ models: [{ name: 'a' }] }) })),
    );
    const r = await call('settings:testConnection', { provider: 'ollama', ollamaUrl: 'http://localhost:11434' });
    expect(r).toEqual({ ok: true, detail: '1 modèle détecté' });
  });

  it('Ollama joignable → pluriel pour plusieurs modèles', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ ok: true, json: async () => ({ models: [{ name: 'a' }, { name: 'b' }] }) })),
    );
    const r = await call('settings:testConnection', { provider: 'ollama', ollamaUrl: 'http://localhost:11434' });
    expect(r).toEqual({ ok: true, detail: '2 modèles détectés' });
  });

  it('Ollama répond non-200 → ok false avec le statut', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 503 })));
    const r = await call('settings:testConnection', { provider: 'ollama', ollamaUrl: 'http://localhost:11434' });
    expect(r).toEqual({ ok: false, detail: 'Ollama a répondu 503' });
  });

  it('Ollama sans URL → ok false (URL manquante), pas de fetch', async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    const r = (await call('settings:testConnection', { provider: 'ollama' })) as { ok: boolean; detail: string };
    expect(r.ok).toBe(false);
    expect(r.detail).toMatch(/URL Ollama manquante/);
    expect(fetchSpy).not.toHaveBeenCalled();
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

describe('settings:set', () => {
  it('valide + écrit et renvoie { ok: true }', async () => {
    const next = {
      provider: 'anthropic',
      ollamaUrl: 'http://localhost:11434',
      ollamaModel: 'mistral:7b',
      anthropicModel: 'claude-opus-4-8',
    };
    const r = await call('settings:set', next);
    expect(r).toEqual({ ok: true });
    // chemin construit via path.join → on attend le même séparateur que la plateforme
    // courante (sinon ce test échoue sous Windows, cf. #27).
    expect(vi.mocked(writeSettings)).toHaveBeenCalledWith(join('/tmp/sideseek-test', 'settings.json'), next);
  });

  it('renvoie { error } si le payload n\'est pas un objet (parse échoue)', async () => {
    const r = (await call('settings:set', 42)) as { error: string };
    expect(typeof r.error).toBe('string');
    expect(vi.mocked(writeSettings)).not.toHaveBeenCalled();
  });
});

describe('settings:hasAnthropicKey', () => {
  it('reflète le résultat de hasAnthropicKey', async () => {
    vi.mocked(hasAnthropicKey).mockReturnValueOnce(true);
    expect(await call('settings:hasAnthropicKey')).toBe(true);
    vi.mocked(hasAnthropicKey).mockReturnValueOnce(false);
    expect(await call('settings:hasAnthropicKey')).toBe(false);
  });
});
