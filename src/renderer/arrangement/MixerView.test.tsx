import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, cleanup } from '@testing-library/react';
import MixerView from './MixerView';
import { useSongStore } from './song-store';
import { useMeterStore } from '../store/meter-store';

// VuMeter stubbé pour capter la prop `level` reçue (sans dépendre du rendu des segments).
vi.mock('../components/primitives', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../components/primitives')>();
  return {
    ...actual,
    VuMeter: ({ level }: { level?: number }) => <div data-testid="vu" data-level={level} />,
  };
});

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

  it('alimente les VU-mètres avec le meter store, pas la position du fader', () => {
    useSongStore.getState().reset();
    // Faders à leur niveau par défaut (non nuls), mais metering à 0 → VU à 0.
    useMeterStore.getState().setLevels(new Array(8).fill(0), 0);
    const { container } = render(<MixerView />);
    const vus = [...container.querySelectorAll('[data-testid="vu"]')];
    expect(vus).toHaveLength(8);
    expect(vus.every((v) => Number(v.getAttribute('data-level')) === 0)).toBe(true);
  });

  it('reflète le niveau réel par lane (KICK = index 0)', () => {
    useSongStore.getState().reset();
    const lanes = new Array(8).fill(0);
    lanes[0] = 0.9;
    useMeterStore.getState().setLevels(lanes, 0);
    const { container } = render(<MixerView />);
    const vus = [...container.querySelectorAll('[data-testid="vu"]')];
    expect(Number(vus[0].getAttribute('data-level'))).toBeCloseTo(0.9, 5);
  });
});
