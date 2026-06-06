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
