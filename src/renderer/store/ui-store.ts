import { create } from 'zustand';

export type AppView = 'sandbox' | 'arrangement';

interface UiState {
  view: AppView;
  setView: (v: AppView) => void;
}

export const useUiStore = create<UiState>((set) => ({
  view: 'sandbox',
  setView: (view) => set({ view }),
}));
