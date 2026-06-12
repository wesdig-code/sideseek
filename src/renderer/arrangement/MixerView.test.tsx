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

  it('centre la console : racine scrollable + wrapper w-max mx-auto enveloppant tranches et master', () => {
    useSongStore.getState().reset();
    const { container } = render(<MixerView />);

    const root = container.firstElementChild as HTMLElement;
    expect(root.className).toContain('overflow-auto');

    // Le contenu (tranches + master) est dans un unique wrapper centré, pas
    // collé à gauche directement dans la racine.
    expect(root.childElementCount).toBe(1);
    const wrapper = root.firstElementChild as HTMLElement;
    expect(wrapper.className).toContain('flex');
    expect(wrapper.className).toContain('w-max');
    expect(wrapper.className).toContain('mx-auto');

    // Le wrapper contient bien les tranches et le master.
    expect(wrapper.textContent).toContain('KICK');
    expect(wrapper.textContent).toMatch(/MASTER/i);
  });
});
