import { useEffect } from 'react';
import { usePatternStore } from '../store/pattern-store';
import { useProjectStore } from '../store/project-store';
import { consumeSuppressDirty, restoreSession } from './actions';
import { saveSession } from './client';

const DEBOUNCE_MS = 500;

// Monté une seule fois à la racine (App). Restaure la session au montage, puis auto-sauve
// (débouncé) à chaque modif du pattern et marque le projet "dirty".
export function useProjectPersistence(): void {
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    void restoreSession();

    // Style identique à useAudioEngine : on suit le pattern via une variable capturée.
    let lastPattern = usePatternStore.getState().pattern;
    const unsub = usePatternStore.subscribe((s) => {
      if (s.pattern === lastPattern) return;
      lastPattern = s.pattern;
      if (consumeSuppressDirty()) return; // changement induit par open/new/restore
      useProjectStore.getState().markDirty();
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        void saveSession({
          pattern: usePatternStore.getState().pattern,
          currentProject: useProjectStore.getState().currentProject,
        }).catch((e) => console.error('session:save', e));
      }, DEBOUNCE_MS);
    });

    return () => {
      if (timer) clearTimeout(timer);
      unsub();
    };
  }, []);
}
