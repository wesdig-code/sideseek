import { create } from 'zustand';

type SampleStatus = {
  errors: Record<string, string>;
  setError: (id: string, error: string | null) => void;
};

export const useSampleStatus = create<SampleStatus>((set) => ({
  errors: {},
  setError: (id, error) => set((state) => {
    const errors = { ...state.errors };
    if (error) errors[id] = error;
    else delete errors[id];
    return { errors };
  }),
}));
