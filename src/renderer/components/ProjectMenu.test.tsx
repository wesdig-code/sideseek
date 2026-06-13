import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';

vi.mock('../projects/client', () => ({
  listProjects: vi.fn().mockResolvedValue([]),
}));
vi.mock('../projects/actions', () => ({
  newProject: vi.fn(),
  saveProject: vi.fn().mockResolvedValue({ ok: true, meta: { id: 'a', name: 'A', savedAt: 't' } }),
  openProject: vi.fn(),
  removeProject: vi.fn().mockResolvedValue({ ok: true }),
}));

import { ProjectMenu } from './ProjectMenu';
import { newProject, saveProject, removeProject } from '../projects/actions';
import { listProjects } from '../projects/client';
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

  it('Sauver sous… puis Entrée appelle saveProject avec le nom', async () => {
    render(<ProjectMenu />);
    fireEvent.click(screen.getByLabelText('Menu projet'));
    fireEvent.click(screen.getByText('Sauver sous…'));
    const input = screen.getByLabelText('Nom du projet');
    fireEvent.change(input, { target: { value: 'Warehouse' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    await waitFor(() => expect(saveProject).toHaveBeenCalledWith('Warehouse'));
  });

  it('affiche une erreur si la sauvegarde échoue', async () => {
    vi.mocked(saveProject).mockResolvedValueOnce({ error: 'disk full' });
    useProjectStore.getState().setSaved({ id: 'a-1', name: 'Warehouse' });
    render(<ProjectMenu />);
    fireEvent.click(screen.getByLabelText('Menu projet'));
    fireEvent.click(screen.getByText('Sauver'));
    expect(await screen.findByText('disk full')).toBeTruthy();
  });

  it('affiche une erreur si la suppression échoue', async () => {
    vi.mocked(listProjects).mockResolvedValueOnce([{ id: 'a-1', name: 'Beta', savedAt: 't' }]);
    vi.mocked(removeProject).mockResolvedValueOnce({ error: 'fs error' });
    render(<ProjectMenu />);
    fireEvent.click(screen.getByLabelText('Menu projet'));
    fireEvent.click(await screen.findByLabelText('Supprimer Beta'));
    expect(await screen.findByText('fs error')).toBeTruthy();
  });

  it('Échap ferme le menu ouvert', () => {
    render(<ProjectMenu />);
    fireEvent.click(screen.getByLabelText('Menu projet'));
    expect(screen.getByText('Nouveau')).toBeTruthy();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByText('Nouveau')).toBeNull();
  });

  it('un clic en dehors ferme le menu ouvert', () => {
    render(<ProjectMenu />);
    fireEvent.click(screen.getByLabelText('Menu projet'));
    expect(screen.getByText('Nouveau')).toBeTruthy();
    fireEvent.mouseDown(document.body);
    expect(screen.queryByText('Nouveau')).toBeNull();
  });

  it('un clic à l’intérieur ne ferme pas le menu', () => {
    render(<ProjectMenu />);
    fireEvent.click(screen.getByLabelText('Menu projet'));
    fireEvent.mouseDown(screen.getByText('Sauver sous…'));
    expect(screen.getByText('Nouveau')).toBeTruthy();
  });
});
