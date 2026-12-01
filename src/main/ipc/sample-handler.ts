import { app, dialog, ipcMain } from 'electron';
import { join } from 'node:path';
import { importSample, readSample } from '../storage/samples';

const samplesDir = () => join(app.getPath('userData'), 'samples');

export function registerSampleHandlers(): void {
  ipcMain.handle('samples:import', async () => {
    const result = await dialog.showOpenDialog({
      title: 'Importer un fichier WAV',
      properties: ['openFile'],
      filters: [{ name: 'Fichiers audio WAV', extensions: ['wav'] }],
    });
    if (result.canceled || !result.filePaths[0]) return null;
    return importSample(result.filePaths[0], samplesDir());
  });

  ipcMain.handle('samples:read', (_event, id: string) => readSample(samplesDir(), id));
}
