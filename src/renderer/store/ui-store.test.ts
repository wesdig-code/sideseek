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
});
