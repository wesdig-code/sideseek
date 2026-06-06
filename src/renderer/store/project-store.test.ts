import { describe, it, expect, beforeEach } from 'vitest';
import { useProjectStore } from './project-store';

beforeEach(() => useProjectStore.getState().newProject());

describe('project-store', () => {
  it('markDirty passe isDirty à true', () => {
    useProjectStore.getState().markDirty();
    expect(useProjectStore.getState().isDirty).toBe(true);
  });

  it('setSaved pose currentProject et éteint isDirty', () => {
    useProjectStore.getState().markDirty();
    useProjectStore.getState().setSaved({ id: 'a-1', name: 'Alpha' });
    expect(useProjectStore.getState().currentProject).toEqual({ id: 'a-1', name: 'Alpha' });
    expect(useProjectStore.getState().isDirty).toBe(false);
  });

  it('newProject réinitialise', () => {
    useProjectStore.getState().setSaved({ id: 'a-1', name: 'Alpha' });
    useProjectStore.getState().markDirty();
    useProjectStore.getState().newProject();
    expect(useProjectStore.getState().currentProject).toBeNull();
    expect(useProjectStore.getState().isDirty).toBe(false);
  });
});
