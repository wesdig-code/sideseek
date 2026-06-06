import { describe, it, expect } from 'vitest';
import { SettingsSchema, DEFAULT_SETTINGS } from './settings-schema';

describe('SettingsSchema', () => {
  it('parse un objet vide vers les défauts', () => {
    const defaults = {
      provider: 'ollama',
      ollamaUrl: 'http://localhost:11434',
      ollamaModel: 'llama3.1:8b',
      anthropicModel: 'claude-opus-4-8',
    };
    // teste le comportement de parse (les .catch par champ), pas seulement la constante
    expect(SettingsSchema.parse({})).toEqual(defaults);
    expect(DEFAULT_SETTINGS).toEqual(defaults);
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
