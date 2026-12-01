import { createHash, randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { basename, extname, join } from 'node:path';

const MAX_SAMPLE_BYTES = 50 * 1024 * 1024;

export function importSample(path: string, dir: string): { id: string; name: string } {
  if (extname(path).toLowerCase() !== '.wav') throw new Error('Choisis un fichier WAV.');
  if (statSync(path).size > MAX_SAMPLE_BYTES) throw new Error('Le fichier WAV dépasse 50 Mo.');
  const data = readFileSync(path);
  if (data.length < 12 || data.toString('ascii', 0, 4) !== 'RIFF' || data.toString('ascii', 8, 12) !== 'WAVE') {
    throw new Error('Le fichier sélectionné ne contient pas un WAV valide.');
  }
  const id = createHash('sha256').update(data).digest('hex');
  mkdirSync(dir, { recursive: true });
  const destination = join(dir, `${id}.wav`);
  if (!existsSync(destination)) {
    const temporary = join(dir, `${id}-${randomUUID()}.tmp`);
    try {
      writeFileSync(temporary, data);
      renameSync(temporary, destination);
    } finally {
      rmSync(temporary, { force: true });
    }
  }
  return { id, name: basename(path) };
}

export function readSample(dir: string, id: string): Uint8Array {
  if (!/^[a-f0-9]{64}$/.test(id)) throw new Error('Identifiant de sample invalide.');
  return readFileSync(join(dir, `${id}.wav`));
}
