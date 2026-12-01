import { useEffect } from 'react';
import { usePatternStore } from '../store/pattern-store';
import { useProjectStore } from '../store/project-store';
import { useSongStore } from '../arrangement/song-store';
import { consumeSuppressDirty, restoreSession } from './actions';
import { saveSession, saveSessionSync } from './client';

const DEBOUNCE_MS = 500;
let saveVersion = 0;

function currentSession() {
  return {
    pattern: usePatternStore.getState().pattern,
    song: useSongStore.getState().song,
    currentProject: useProjectStore.getState().currentProject,
  };
}

export async function saveCurrentSession(): Promise<void> {
  const version = ++saveVersion;
  try {
    await saveSession(currentSession());
    if (version === saveVersion) useProjectStore.getState().setSessionError(null);
  } catch (e) {
    if (version === saveVersion) useProjectStore.getState().setSessionError(e instanceof Error ? e.message : String(e));
  }
}

export function useProjectPersistence(): void {
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let changed = false;
    let restoring = false;
    let restored = false;
    let active = true;

    void restoreSession(() => {
      if (!active || changed) return false;
      restoring = true;
      return true;
    }).finally(() => {
      restoring = false;
      restored = true;
    });

    const schedule = () => {
      if (restoring) return;
      changed = true;
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        timer = undefined;
        void saveCurrentSession();
      }, DEBOUNCE_MS);
    };

    let lastPattern = usePatternStore.getState().pattern;
    const unsubP = usePatternStore.subscribe((s) => {
      if (s.pattern === lastPattern) return;
      lastPattern = s.pattern;
      if (!consumeSuppressDirty()) useProjectStore.getState().markDirty();
      schedule();
    });

    let lastSong = useSongStore.getState().song;
    const unsubS = useSongStore.subscribe((s) => {
      if (s.song === lastSong) return;
      lastSong = s.song;
      if (!consumeSuppressDirty()) useProjectStore.getState().markDirty();
      schedule();
    });

    let lastProject = useProjectStore.getState().currentProject;
    const unsubProject = useProjectStore.subscribe((s) => {
      if (s.currentProject === lastProject) return;
      lastProject = s.currentProject;
      schedule();
    });

    const beforeUnload = (event: BeforeUnloadEvent) => {
      if (!restored && !changed) return;
      if (timer) clearTimeout(timer);
      ++saveVersion;
      try {
        const result = saveSessionSync(currentSession());
        if ('error' in result) throw new Error(result.error);
        useProjectStore.getState().setSessionError(null);
      } catch (e) {
        useProjectStore.getState().setSessionError(e instanceof Error ? e.message : String(e));
        event.preventDefault();
        event.returnValue = 'La sauvegarde automatique a échoué.';
      }
    };
    window.addEventListener('beforeunload', beforeUnload);

    return () => {
      active = false;
      if (timer) clearTimeout(timer);
      window.removeEventListener('beforeunload', beforeUnload);
      unsubP();
      unsubS();
      unsubProject();
    };
  }, []);
}
