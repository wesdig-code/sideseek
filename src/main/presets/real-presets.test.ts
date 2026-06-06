import { describe, it, expect } from 'vitest';
import { join } from 'node:path';
import { loadPresetsFromDirs } from './loader';

const SUBGENRES = ['hard-techno', 'schranz', 'frenchcore', 'forest', 'trance', 'drum-and-bass'];

describe('presets Tier-1 shippés (resources/presets)', () => {
  it('charge les 18 presets sans aucun invalide', async () => {
    const dir = join(process.cwd(), 'resources', 'presets');
    const res = await loadPresetsFromDirs([{ dir, source: 'shipped' }]);
    expect(res.invalid).toEqual([]);
    expect(res.presets).toHaveLength(18);
  });

  it('chaque sous-genre Tier-1 a un kit, un bass et un pattern', async () => {
    const dir = join(process.cwd(), 'resources', 'presets');
    const { presets } = await loadPresetsFromDirs([{ dir, source: 'shipped' }]);
    for (const sub of SUBGENRES) {
      const cats = presets.filter((p) => p.preset.subGenre === sub).map((p) => p.preset.category).sort();
      expect(cats).toEqual(['bass', 'kit', 'pattern']);
    }
  });

  it('le pattern drum-and-bass fait 32 pas, les autres 16', async () => {
    const dir = join(process.cwd(), 'resources', 'presets');
    const { presets } = await loadPresetsFromDirs([{ dir, source: 'shipped' }]);
    for (const { preset } of presets) {
      if (preset.category !== 'pattern') continue;
      const expected = preset.subGenre === 'drum-and-bass' ? 32 : 16;
      expect(preset.pattern.numSteps).toBe(expected);
    }
  });
});
