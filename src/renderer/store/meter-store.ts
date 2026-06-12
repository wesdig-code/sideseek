import { create } from 'zustand';

/**
 * Niveaux de metering runtime (0..1), alimentés par la boucle rAF de `useAudioEngine`
 * pendant la lecture et lus par les `VuMeter`. État transient : non persisté.
 * `lanes` est indexé comme le solo : drums 0-3, lead 4, aux 5-7.
 */
interface MeterState {
  lanes: number[];
  master: number;
  setLevels: (lanes: number[], master: number) => void;
}

export const useMeterStore = create<MeterState>((set) => ({
  lanes: new Array(8).fill(0),
  master: 0,
  setLevels: (lanes, master) => set({ lanes, master }),
}));
