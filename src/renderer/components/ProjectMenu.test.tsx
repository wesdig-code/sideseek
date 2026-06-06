import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';

vi.mock('../projects/client', () => ({
  listProjects: vi.fn().mockResolvedValue([]),
}));
vi.mock('../projects/actions', () => ({
  newProject: vi.fn(),
  saveProject: vi.fn().mockResolvedValue({ ok: true, meta: { id: 'a', name: 'A', savedAt: 't' } }),
  openProject: vi.fn(),
  removeProject: vi.fn(),
}));

import { ProjectMenu } from './ProjectMenu';
import { newProject } from '../projects/actions';
import { useProjectStore } from '../store/project-store';

beforeEach(() => useProjectStore.getState().newProject());
afterEach(() => cleanup());

describe('ProjectMenu', () => {
  it("affiche 'untitled' par défaut, sans pastille", () => {
    render(<ProjectMenu />);
    expect(screen.getByText('untitled')).toBeTruthy();
    expect(screen.queryByTitle('Modifications non sauvegardées')).toBeNull();
  });

  it('affiche le nom du projet et la pastille quand dirty', () => {
    useProjectStore.getState().setSaved({ id: 'a-1', name: 'Warehouse' });
    useProjectStore.getState().markDirty();
    render(<ProjectMenu />);
    expect(screen.getByText('Warehouse')).toBeTruthy();
    expect(screen.getByTitle('Modifications non sauvegardées')).toBeTruthy();
  });

  it('ouvre le menu et "Nouveau" appelle actions.newProject', () => {
    render(<ProjectMenu />);
    fireEvent.click(screen.getByLabelText('Menu projet'));
    fireEvent.click(screen.getByText('Nouveau'));
    expect(newProject).toHaveBeenCalledOnce();
  });
});
