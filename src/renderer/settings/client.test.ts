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
