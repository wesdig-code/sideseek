import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, cleanup } from '@testing-library/react';

vi.mock('./client', () => ({
  loadSession: vi.fn().mockResolvedValue(null),
  saveSession: vi.fn().mockResolvedValue(undefined),
}));

import { loadSession, saveSession } from './client';
import { useProjectPersistence } from './useProjectPersistence';
import { usePatternStore } from '../store/pattern-store';
import { useProjectStore } from '../store/project-store';
import { consumeSuppressDirty, newProject } from './actions';

function Harness() {
  useProjectPersistence();
  return null;
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.mocked(loadSession).mockClear();
  vi.mocked(saveSession).mockClear();
  usePatternStore.getState().reset();
  useProjectStore.getState().newProject();
  consumeSuppressDirty();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('useProjectPersistence', () => {
  it('tente de charger la session au montage', () => {
    render(<Harness />);
    expect(loadSession).toHaveBeenCalledOnce();
  });

  it('une modif de pattern marque dirty et déclenche un save session débouncé', () => {
    render(<Harness />);
    usePatternStore.getState().setBpm(140);
    expect(useProjectStore.getState().isDirty).toBe(true);
    expect(saveSession).not.toHaveBeenCalled();
    vi.advanceTimersByTime(500);
    expect(saveSession).toHaveBeenCalledOnce();
  });

  it('démontage avant le délai annule le save', () => {
    const { unmount } = render(<Harness />);
    usePatternStore.getState().setBpm(140);
    unmount();
    vi.advanceTimersByTime(500);
    expect(saveSession).not.toHaveBeenCalled();
  });

  it("un changement de pattern issu d'un open/new ne marque pas dirty", () => {
    render(<Harness />);
    newProject(); // arme suppressNext puis reset() => le pattern change mais ne doit PAS marquer dirty
    expect(useProjectStore.getState().isDirty).toBe(false);
    vi.advanceTimersByTime(500);
    expect(saveSession).not.toHaveBeenCalled();
  });
});
