import { ipcMain, dialog, app } from 'electron';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';

export type SaveWavPayload = { bytes: Uint8Array; defaultName: string };
export type SaveWavResult = { ok: true; path: string } | { canceled: true } | { error: string };

/**
 * IPC `export:saveWav` : ouvre un dialogue « Enregistrer sous » (filtre .wav) puis écrit les
 * octets WAV rendus côté renderer. L'écriture fichier vit dans le main (invariant : aucun accès
 * fs depuis le renderer). Annulation ≠ erreur ; toute erreur d'écriture est remontée telle quelle.
 */
export function registerExportHandlers(): void {
  ipcMain.handle('export:saveWav', async (_e, payload: SaveWavPayload): Promise<SaveWavResult> => {
    try {
      const result = await dialog.showSaveDialog({
        title: 'Exporter en audio',
        defaultPath: join(app.getPath('music'), payload.defaultName),
        filters: [{ name: 'Audio WAV', extensions: ['wav'] }],
      });
      if (result.canceled || !result.filePath) return { canceled: true };
      await writeFile(result.filePath, Buffer.from(payload.bytes));
      return { ok: true, path: result.filePath };
    } catch (e) {
      return { error: e instanceof Error ? e.message : String(e) };
    }
  });
}
