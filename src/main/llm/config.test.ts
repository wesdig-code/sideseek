import { describe, it, expect } from 'vitest';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { readLLMConfig, DEFAULT_LLM_CONFIG } from './config';

describe('readLLMConfig', () => {
  it('retourne les défauts si le fichier est absent', () => {
    const dir = mkdtempSync(join(tmpdir(), 'cfg-'));
    expect(readLLMConfig(join(dir, 'settings.json'))).toEqual(DEFAULT_LLM_CONFIG);
    rmSync(dir, { recursive: true, force: true });
  });

  it('merge le fichier sur les défauts', () => {
    const dir = mkdtempSync(join(tmpdir(), 'cfg-'));
    const f = join(dir, 'settings.json');
    writeFileSync(f, JSON.stringify({ provider: 'anthropic' }));
    expect(readLLMConfig(f)).toMatchObject({ provider: 'anthropic', ollamaModel: 'llama3.1:8b' });
    rmSync(dir, { recursive: true, force: true });
  });

  it('ignore un JSON corrompu et retourne les défauts', () => {
    const dir = mkdtempSync(join(tmpdir(), 'cfg-'));
    const f = join(dir, 'settings.json');
    writeFileSync(f, '{ pas du json');
    expect(readLLMConfig(f)).toEqual(DEFAULT_LLM_CONFIG);
    rmSync(dir, { recursive: true, force: true });
  });
});
