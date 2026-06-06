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
