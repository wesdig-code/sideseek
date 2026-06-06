import { create } from 'zustand';

export interface ProjectRef {
  id: string;
  name: string;
}

interface ProjectState {
  currentProject: ProjectRef | null;
  isDirty: boolean;
  markDirty: () => void;
  setSaved: (project: ProjectRef) => void;
  newProject: () => void;
}

// État léger du projet courant (le pattern lui-même reste dans usePatternStore).
export const useProjectStore = create<ProjectState>((set) => ({
  currentProject: null,
  isDirty: false,
  markDirty: () => set({ isDirty: true }),
  setSaved: (project) => set({ currentProject: project, isDirty: false }),
  newProject: () => set({ currentProject: null, isDirty: false }),
}));
