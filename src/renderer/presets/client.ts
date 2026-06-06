import type { PresetScanResult } from '../../shared/preset-schema';

// Fin wrapper typé autour de window.sideseek.presets (IPC lecture seule).
// Le bridge n'existe que dans le renderer Electron (preload) ; en revue UI via
// le dev server navigateur, il est absent → on remonte une erreur explicite
// plutôt qu'un throw synchrone qui échapperait au .catch de l'appelant.
const bridge = () => {
  const api = window.sideseek?.presets;
  if (!api) throw new Error('bridge presets indisponible (hors Electron ?)');
  return api;
};

export async function listPresets(): Promise<PresetScanResult> {
  return bridge().list();
}

export async function openUserPresetDir(): Promise<void> {
  return bridge().openUserDir();
}
