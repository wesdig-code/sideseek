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

// Vérification optimiste : présence du fichier ≠ déchiffrable. Un .enc corrompu
// (écriture interrompue) renvoie true ici mais undefined via getAnthropicKey.
export function hasAnthropicKey(): boolean {
  return existsSync(keyPath());
}
