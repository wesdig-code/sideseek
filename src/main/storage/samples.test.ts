import { afterAll, afterEach, describe, expect, it } from 'vitest';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { importSample, readSample } from './samples';

const dir = mkdtempSync(join(tmpdir(), 'sideseek-samples-'));
afterEach(() => rmSync(join(dir, 'library'), { recursive: true, force: true }));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

function wav(): Buffer {
  const bytes = Buffer.alloc(48);
  bytes.write('RIFF', 0);
  bytes.writeUInt32LE(40, 4);
  bytes.write('WAVEfmt ', 8);
  bytes.writeUInt32LE(16, 16);
  bytes.writeUInt16LE(1, 20);
  bytes.writeUInt16LE(1, 22);
  bytes.writeUInt32LE(44100, 24);
  bytes.writeUInt32LE(88200, 28);
  bytes.writeUInt16LE(2, 32);
  bytes.writeUInt16LE(16, 34);
  bytes.write('data', 36);
  bytes.writeUInt32LE(4, 40);
  return bytes;
}

describe('bibliothèque de samples', () => {
  it('copie le WAV et le retrouve après suppression du fichier source', () => {
    const source = join(dir, 'kick.wav');
    writeFileSync(source, wav());
    const sample = importSample(source, join(dir, 'library'));
    rmSync(source);
    expect(sample.name).toBe('kick.wav');
    expect(Buffer.from(readSample(join(dir, 'library'), sample.id))).toEqual(wav());
    expect(readFileSync(join(dir, 'library', `${sample.id}.wav`))).toEqual(wav());
  });

  it('refuse les fichiers qui ne sont pas des WAV', () => {
    const source = join(dir, 'incorrect.wav');
    writeFileSync(source, 'pas un fichier WAV');
    expect(() => importSample(source, join(dir, 'library'))).toThrow(/WAV/i);
  });

  it('refuse les identifiants qui sortent de la bibliothèque', () => {
    expect(() => readSample(join(dir, 'library'), '../secret')).toThrow();
  });
});
