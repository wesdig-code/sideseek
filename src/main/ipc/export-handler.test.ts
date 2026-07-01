import { describe, it, expect, vi, beforeEach } from 'vitest';

const handlers = new Map<string, (...a: unknown[]) => unknown>();
const showSaveDialog = vi.fn();
const writeFile = vi.fn(async (..._a: unknown[]) => undefined);

vi.mock('electron', () => ({
  ipcMain: { handle: (ch: string, fn: (...a: unknown[]) => unknown) => handlers.set(ch, fn) },
  dialog: { showSaveDialog: (...a: unknown[]) => showSaveDialog(...a) },
  app: { getPath: () => '/tmp/sideseek-test' },
}));
vi.mock('node:fs/promises', () => {
  const wf = (...a: unknown[]) => writeFile(...a);
  return { writeFile: wf, default: { writeFile: wf } };
});

import { registerExportHandlers } from './export-handler';

const call = (ch: string, payload?: unknown) => handlers.get(ch)!({}, payload);

beforeEach(() => {
  handlers.clear();
  vi.clearAllMocks();
  registerExportHandlers();
});

describe('export:saveWav', () => {
  const payload = { bytes: new Uint8Array([1, 2, 3, 4]), defaultName: 'mon-morceau.wav' };

  it('écrit les octets au chemin choisi et renvoie le chemin', async () => {
    showSaveDialog.mockResolvedValue({ canceled: false, filePath: '/out/mon-morceau.wav' });
    const r = (await call('export:saveWav', payload)) as { ok: true; path: string };
    expect(r).toEqual({ ok: true, path: '/out/mon-morceau.wav' });
    expect(writeFile).toHaveBeenCalledTimes(1);
    const [path, buf] = writeFile.mock.calls[0] as unknown as [string, Buffer];
    expect(path).toBe('/out/mon-morceau.wav');
    expect(Buffer.isBuffer(buf)).toBe(true);
    expect([...buf]).toEqual([1, 2, 3, 4]);
  });

  it('propose le nom de fichier par défaut dans le dialogue et filtre en .wav', async () => {
    showSaveDialog.mockResolvedValue({ canceled: true });
    await call('export:saveWav', payload);
    const opts = showSaveDialog.mock.calls[0][0] as { defaultPath: string; filters: { extensions: string[] }[] };
    expect(opts.defaultPath).toContain('mon-morceau.wav');
    expect(opts.filters[0].extensions).toContain('wav');
  });

  it('ne rien écrire si l\'utilisateur annule', async () => {
    showSaveDialog.mockResolvedValue({ canceled: true });
    const r = await call('export:saveWav', payload);
    expect(r).toEqual({ canceled: true });
    expect(writeFile).not.toHaveBeenCalled();
  });

  it('renvoie une erreur visible si l\'écriture échoue', async () => {
    showSaveDialog.mockResolvedValue({ canceled: false, filePath: '/ro/out.wav' });
    writeFile.mockRejectedValueOnce(new Error('EACCES: permission denied'));
    const r = (await call('export:saveWav', payload)) as { error: string };
    expect(r.error).toContain('EACCES');
  });
});
