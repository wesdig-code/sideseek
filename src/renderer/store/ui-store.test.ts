import { describe, it, expect, beforeEach } from 'vitest';
import { useUiStore } from './ui-store';

describe('uiStore', () => {
  beforeEach(() => useUiStore.setState({ view: 'sandbox' }));
  it('démarre sur la vue sandbox', () => {
    expect(useUiStore.getState().view).toBe('sandbox');
  });
  it('setView bascule la vue', () => {
    useUiStore.getState().setView('arrangement');
    expect(useUiStore.getState().view).toBe('arrangement');
  });
  it("setView('mixage') bascule sur la vue mixage", () => {
    useUiStore.getState().setView('mixage');
    expect(useUiStore.getState().view).toBe('mixage');
  });
});

describe('uiStore — édition arrangement', () => {
  beforeEach(() => useUiStore.setState({ tool: 'select', snapBars: 1, zoom: 1 }));
  it('défauts : select / snap 1 / zoom 1', () => {
    const s = useUiStore.getState();
    expect(s.tool).toBe('select');
    expect(s.snapBars).toBe(1);
    expect(s.zoom).toBe(1);
  });
  it('setTool / setSnapBars changent l\'état', () => {
    useUiStore.getState().setTool('draw');
    useUiStore.getState().setSnapBars(4);
    expect(useUiStore.getState().tool).toBe('draw');
    expect(useUiStore.getState().snapBars).toBe(4);
  });
  it('setZoom clampe à [0.5, 2]', () => {
    useUiStore.getState().setZoom(5);
    expect(useUiStore.getState().zoom).toBe(2);
    useUiStore.getState().setZoom(0.1);
    expect(useUiStore.getState().zoom).toBe(0.5);
  });
});
