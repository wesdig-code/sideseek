import { ipcMain, shell, app } from 'electron';
import { join } from 'node:path';
import { mkdir } from 'node:fs/promises';
import { scan } from '../presets/loader';
import type { PresetScanResult } from '../../shared/preset-schema';

// Premier IPC métier : la bibliothèque de presets (lecture seule côté renderer).
export function registerPresetHandlers(): void {
  ipcMain.handle('presets:list', async (): Promise<PresetScanResult> => {
    try {
      return await scan();
    } catch (err) {
      // Ne jamais crasher le renderer : remonte un scan vide + l'erreur.
      return { presets: [], invalid: [{ path: '(scan)', error: (err as Error).message }] };
    }
  });

  ipcMain.handle('presets:openUserDir', async (): Promise<void> => {
    const userDir = join(app.getPath('userData'), 'presets');
    await mkdir(userDir, { recursive: true }); // garantit l'existence avant ouverture
    await shell.openPath(userDir);
  });
}
