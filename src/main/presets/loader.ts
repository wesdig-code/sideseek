import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { PresetSchema, type PresetScanResult, type PresetSource } from '../../shared/preset-schema';

interface PresetDir {
  dir: string;
  source: PresetSource;
}

// Liste récursive des .json sous `dir`. Dossier absent → [] (pas de throw).
async function listJsonFiles(dir: string): Promise<string[]> {
  let entries;
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch {
    return [];
  }
  const files: string[] = [];
  for (const e of entries) {
    const full = join(dir, e.name);
    if (e.isDirectory()) files.push(...(await listJsonFiles(full)));
    else if (e.isFile() && e.name.endsWith('.json')) files.push(full);
  }
  return files;
}

// Cœur testable : scanne des dossiers donnés (sans dépendance Electron).
// Merge par `id` ; les dossiers passés plus tard surcouchent les précédents (user > shipped).
export async function loadPresetsFromDirs(dirs: PresetDir[]): Promise<PresetScanResult> {
  const byId = new Map<string, { source: PresetSource; preset: PresetScanResult['presets'][number]['preset'] }>();
  const invalid: PresetScanResult['invalid'] = [];

  for (const { dir, source } of dirs) {
    const files = await listJsonFiles(dir);
    for (const path of files) {
      let raw: string;
      try {
        raw = await readFile(path, 'utf8');
      } catch (err) {
        invalid.push({ path, error: `lecture impossible : ${(err as Error).message}` });
        continue;
      }
      let json: unknown;
      try {
        json = JSON.parse(raw);
      } catch (err) {
        invalid.push({ path, error: `JSON invalide : ${(err as Error).message}` });
        continue;
      }
      const parsed = PresetSchema.safeParse(json);
      if (!parsed.success) {
        invalid.push({ path, error: parsed.error.issues.map((i) => i.message).join('; ') });
        continue;
      }
      byId.set(parsed.data.id, { source, preset: parsed.data });
    }
  }

  return { presets: [...byId.values()], invalid };
}

// Scan réel : résout les dossiers Electron puis délègue au cœur testable.
export async function scan(): Promise<PresetScanResult> {
  const { app } = await import('electron');
  const shippedDir = app.isPackaged
    ? join(process.resourcesPath, 'presets')
    : join(app.getAppPath(), 'resources', 'presets');
  const userDir = join(app.getPath('userData'), 'presets');
  return loadPresetsFromDirs([
    { dir: shippedDir, source: 'shipped' },
    { dir: userDir, source: 'user' },
  ]);
}
