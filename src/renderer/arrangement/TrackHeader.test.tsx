import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, cleanup } from '@testing-library/react';
import { TrackHeader } from './TrackHeader';
import { LANES } from './lanes';
import { useSongStore } from './song-store';
import { useMeterStore } from '../store/meter-store';

vi.mock('../components/primitives', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../components/primitives')>();
  return {
    ...actual,
    VuMeter: ({ level }: { level?: number }) => <div data-testid="vu" data-level={level} />,
  };
});

afterEach(() => cleanup());

describe('TrackHeader', () => {
  it('alimente le VU-mètre avec le meter store, pas la position du fader', () => {
    useSongStore.getState().reset();
    const lanes = new Array(8).fill(0);
    lanes[0] = 0.77; // KICK = index 0
    useMeterStore.getState().setLevels(lanes, 0);
    const { container } = render(<TrackHeader meta={LANES[0]} idx={0} />);
    const vu = container.querySelector('[data-testid="vu"]')!;
    expect(Number(vu.getAttribute('data-level'))).toBeCloseTo(0.77, 5);
  });
});
