import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { loadPresetsFromDirs } from './loader';
import { SYNTH_PARAM_KEYS, type Role } from '../../shared/schema';

const voice = (role: Role, level = 0.5) => ({
  role,
  synthParams: Object.fromEntries(SYNTH_PARAM_KEYS[role].map((k) => [k, 0.5])),
  level,
  filter: { type: 'lp', cutoff: 1000, resonance: 0.3 },
  sends: { reverb: 0.2, delay: 0.1 },
});

const bassPreset = (id: string, name: string, level = 0.5) => ({
  id,
  name,
  subGenre: 'hard-techno',
  category: 'bass',
  voice: voice('bass', level),
});

let root: string;
let shipped: string;
let user: string;

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'sideseek-presets-'));
  shipped = join(root, 'shipped');
  user = join(root, 'user');
  await mkdir(join(shipped, 'hard-techno'), { recursive: true });
  await mkdir(user, { recursive: true });
});

afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

describe('loadPresetsFromDirs', () => {
  it('charge les presets valides et ignore les fichiers non .json', async () => {
    await writeFile(join(shipped, 'hard-techno', 'bass.json'), JSON.stringify(bassPreset('ht-bass', 'Bass')));
    await writeFile(join(shipped, 'hard-techno', 'notes.txt'), 'pas un preset');
    const res = await loadPresetsFromDirs([
      { dir: shipped, source: 'shipped' },
      { dir: user, source: 'user' },
    ]);
    expect(res.presets).toHaveLength(1);
    expect(res.presets[0].preset.id).toBe('ht-bass');
    expect(res.presets[0].source).toBe('shipped');
    expect(res.invalid).toHaveLength(0);
  });

  it('pousse les JSON corrompus dans invalid sans throw', async () => {
    await writeFile(join(shipped, 'hard-techno', 'broken.json'), '{ not valid json');
    const res = await loadPresetsFromDirs([{ dir: shipped, source: 'shipped' }]);
    expect(res.presets).toHaveLength(0);
    expect(res.invalid).toHaveLength(1);
    expect(res.invalid[0].path).toContain('broken.json');
  });

  it('pousse les presets Zod-invalides dans invalid', async () => {
    const bad = bassPreset('bad', 'Bad');
    (bad.voice.synthParams as Record<string, number>).cutoff = 5; // hors [0,1]
    await writeFile(join(shipped, 'hard-techno', 'bad.json'), JSON.stringify(bad));
    const res = await loadPresetsFromDirs([{ dir: shipped, source: 'shipped' }]);
    expect(res.presets).toHaveLength(0);
    expect(res.invalid).toHaveLength(1);
  });

  it('un preset user de même id surcouche le shippé', async () => {
    await writeFile(join(shipped, 'hard-techno', 'b.json'), JSON.stringify(bassPreset('dup', 'Shipped', 0.1)));
    await writeFile(join(user, 'b.json'), JSON.stringify(bassPreset('dup', 'User', 0.9)));
    const res = await loadPresetsFromDirs([
      { dir: shipped, source: 'shipped' },
      { dir: user, source: 'user' },
    ]);
    expect(res.presets).toHaveLength(1);
    expect(res.presets[0].preset.name).toBe('User');
    expect(res.presets[0].source).toBe('user');
  });

  it('retourne vide si un dossier est absent (pas de throw)', async () => {
    const res = await loadPresetsFromDirs([{ dir: join(root, 'inexistant'), source: 'shipped' }]);
    expect(res.presets).toHaveLength(0);
    expect(res.invalid).toHaveLength(0);
  });
});
