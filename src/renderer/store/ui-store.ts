import { create } from 'zustand';

export type AppView = 'sandbox' | 'arrangement' | 'mixage';
export type ArrangeTool = 'select' | 'draw' | 'cut' | 'hand';
export type SnapBars = 1 | 2 | 4;

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

interface UiState {
  view: AppView;
  tool: ArrangeTool;
  snapBars: SnapBars;
  zoom: number;
  setView: (v: AppView) => void;
  setTool: (t: ArrangeTool) => void;
  setSnapBars: (n: SnapBars) => void;
  setZoom: (z: number) => void;
}

export const useUiStore = create<UiState>((set) => ({
  view: 'sandbox',
  tool: 'select',
  snapBars: 1,
  zoom: 1,
  setView: (view) => set({ view }),
  setTool: (tool) => set({ tool }),
  setSnapBars: (snapBars) => set({ snapBars }),
  setZoom: (zoom) => set({ zoom: clamp(zoom, 0.5, 2) }),
}));
