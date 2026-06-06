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
