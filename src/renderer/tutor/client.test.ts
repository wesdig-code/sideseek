import { describe, it, expect, beforeEach, vi } from 'vitest';
import { dispatchTool } from './client';
import { usePatternStore } from '../store/pattern-store';
import { INITIAL_PATTERN } from '../store/initial-pattern';

vi.mock('../presets/client', () => ({
  listPresets: vi.fn(async () => ({
    presets: [
      {
        source: 'shipped',
        preset: {
          id: 'forest-bass',
          name: 'Forest Bass',
          subGenre: 'forest',
          category: 'bass',
          voice: INITIAL_PATTERN.tracks[3],
        },
      },
    ],
    invalid: [],
  })),
}));

beforeEach(() => usePatternStore.getState().reset());

describe('dispatchTool', () => {
  it('load_pattern valide applique au store', async () => {
    const p = structuredClone(INITIAL_PATTERN);
    p.bpm = 142;
    const r = await dispatchTool('load_pattern', p);
    expect(r.isError).toBe(false);
    expect(usePatternStore.getState().pattern.bpm).toBe(142);
  });

  it('load_pattern invalide renvoie une erreur et ne touche pas le store', async () => {
    const bad = structuredClone(INITIAL_PATTERN);
    delete (bad.tracks[0].synthParams as Record<string, number>).tune;
    const r = await dispatchTool('load_pattern', bad);
    expect(r.isError).toBe(true);
    expect(usePatternStore.getState().pattern.bpm).toBe(INITIAL_PATTERN.bpm);
  });

  it('get_current_state renvoie le snapshot', async () => {
    const r = await dispatchTool('get_current_state', {});
    expect(r.isError).toBe(false);
    expect(r.content).toContain('BPM');
  });

  it('list_presets renvoie la liste filtrée', async () => {
    const r = await dispatchTool('list_presets', { category: 'bass' });
    expect(r.isError).toBe(false);
    expect(r.content).toContain('forest-bass');
  });

  it('load_preset applique un preset connu', async () => {
    const r = await dispatchTool('load_preset', { presetId: 'forest-bass' });
    expect(r.isError).toBe(false);
  });

  it('load_preset id inconnu renvoie une erreur', async () => {
    const r = await dispatchTool('load_preset', { presetId: 'nope' });
    expect(r.isError).toBe(true);
  });
});
