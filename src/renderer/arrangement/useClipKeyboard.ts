import { useEffect } from 'react';
import { useSongStore } from './song-store';

// Guard : ne pas intercepter les raccourcis si le focus est dans un champ éditable.
function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName);
}

/**
 * Raccourcis clavier de l'arrangement :
 *   - Delete / Backspace → supprime le clip sélectionné.
 *   - Ctrl+D / Cmd+D    → duplique le clip sélectionné.
 *
 * À monter uniquement quand ArrangementView est visible pour éviter les
 * conflits avec d'autres vues.
 */
export function useClipKeyboard(): void {
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent): void {
      if (isEditableTarget(e.target)) return;

      const { selectedClip, deleteClip, duplicateClip } = useSongStore.getState();

      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (selectedClip) {
          e.preventDefault();
          deleteClip(selectedClip.lane, selectedClip.index);
        }
        return;
      }

      if ((e.ctrlKey || e.metaKey) && (e.key === 'd' || e.key === 'D')) {
        if (selectedClip) {
          e.preventDefault();
          duplicateClip(selectedClip.lane, selectedClip.index);
        }
      }
    }

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);
}
