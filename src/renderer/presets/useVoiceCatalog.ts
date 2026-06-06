import { useEffect, useState } from 'react';
import { listPresets } from './client';
import type { LoadedPreset } from '../../shared/preset-schema';

/**
 * Charge une fois le catalogue de presets pour alimenter les sélecteurs de son par piste.
 * Retourne `null` pendant le chargement, `[]` en cas d'erreur (ex. hors Electron : pas de
 * bridge → les dropdowns affichent « Aucun preset » sans casser l'UI).
 */
export function useVoiceCatalog(): LoadedPreset[] | null {
  const [presets, setPresets] = useState<LoadedPreset[] | null>(null);
  useEffect(() => {
    let alive = true;
    listPresets()
      .then((r) => alive && setPresets(r.presets))
      .catch(() => alive && setPresets([]));
    return () => {
      alive = false;
    };
  }, []);
  return presets;
}
