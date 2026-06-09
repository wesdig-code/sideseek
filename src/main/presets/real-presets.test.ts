import { describe, it, expect } from 'vitest';
import { join } from 'node:path';
import { loadPresetsFromDirs } from './loader';

const SUBGENRES = ['hard-techno', 'schranz', 'frenchcore', 'forest', 'trance', 'drum-and-bass'];

describe('presets Tier-1 shippés (resources/presets)', () => {
  it('charge les 32 presets sans aucun invalide', async () => {
    const dir = join(process.cwd(), 'resources', 'presets');
    const res = await loadPresetsFromDirs([{ dir, source: 'shipped' }]);
    expect(res.invalid).toEqual([]);
    expect(res.presets).toHaveLength(32);
  });

  it('chaque sous-genre a les bonnes catégories (lead pour trance/forest, progression sauf schranz)', async () => {
    const dir = join(process.cwd(), 'resources', 'presets');
    const { presets } = await loadPresetsFromDirs([{ dir, source: 'shipped' }]);
    const LEAD_SUBGENRES = new Set(['trance', 'forest']);
    const PROGRESSION_SUBGENRES = new Set(['hard-techno', 'frenchcore', 'forest', 'trance', 'drum-and-bass']);
    for (const sub of SUBGENRES) {
      const cats = new Set(presets.filter((p) => p.preset.subGenre === sub).map((p) => p.preset.category));
      const expected = new Set(['bass', 'kit', 'pattern']);
      if (LEAD_SUBGENRES.has(sub)) expected.add('lead');
      if (PROGRESSION_SUBGENRES.has(sub)) expected.add('progression');
      expect(cats).toEqual(expected);
    }
  });

  it('les progressions ont la bonne longueur (dnb = 32, autres = 16)', async () => {
    const dir = join(process.cwd(), 'resources', 'presets');
    const { presets } = await loadPresetsFromDirs([{ dir, source: 'shipped' }]);
    for (const { preset } of presets) {
      if (preset.category !== 'progression') continue;
      const expected = preset.subGenre === 'drum-and-bass' ? 32 : 16;
      expect(preset.numSteps).toBe(expected);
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
