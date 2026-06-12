import { describe, it, expect, afterEach } from 'vitest';
import { render, cleanup } from '@testing-library/react';
import MixerView from './MixerView';
import { useSongStore } from './song-store';

afterEach(() => cleanup());

describe('MixerView', () => {
  it('rend une tranche par lane (8) + une tranche master', () => {
    useSongStore.getState().reset();
    render(<MixerView />);
    for (const name of ['KICK', 'SUB BASS', 'RUMBLE', 'CLAP', 'HATS', 'ACID LEAD', 'ATMOS PAD', 'FX / RISER'])
      expect(document.body.textContent).toContain(name);
    expect(document.body.textContent).toMatch(/MASTER/i);
  });
});
