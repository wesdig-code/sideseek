import { describe, it, expect } from 'vitest';
import { buildSystemPrompt, SUBGENRES } from './system-prompt';

describe('buildSystemPrompt', () => {
  it('liste les 17 sous-genres', () => {
    expect(SUBGENRES).toHaveLength(17);
  });

  it('mentionne FL Studio et chaque sous-genre', () => {
    const p = buildSystemPrompt();
    expect(p).toMatch(/FL Studio/);
    for (const g of SUBGENRES) expect(p).toContain(g.name);
  });

  it('inclut les 5 sous-genres Tier 1', () => {
    const tier1 = SUBGENRES.filter((g) => g.tier === 1).map((g) => g.id);
    expect(tier1).toEqual(
      expect.arrayContaining(['hard-techno', 'frenchcore', 'forest', 'trance', 'drum-and-bass']),
    );
  });
});
