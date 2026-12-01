import { useEffect, useRef, type RefObject } from 'react';

interface DismissableOptions {
  /** Désactive les listeners quand l'overlay est fermé (défaut : true). */
  enabled?: boolean;
  /** Appelé pour fermer l'overlay (Échap ou clic-extérieur). */
  onDismiss: () => void;
  /** Fermer sur la touche Échap (défaut : true). */
  escape?: boolean;
  /** Fermer sur un clic en dehors du conteneur référencé (défaut : true). */
  outsideClick?: boolean;
}

/**
 * Fermeture cohérente des overlays (menus, modales) au clavier et à la souris :
 *   - `Échap` ferme l'overlay,
 *   - un `mousedown` en dehors du conteneur référencé le ferme.
 *
 * Retourne un ref à poser sur le conteneur qui englobe **tout** ce qui doit rester
 * ouvert (y compris le bouton déclencheur, pour qu'un re-clic dessus reste un toggle
 * normal plutôt que de déclencher le clic-extérieur).
 */
export function useDismissable<T extends HTMLElement = HTMLElement>(
  opts: DismissableOptions,
): RefObject<T | null> {
  const { enabled = true, onDismiss, escape = true, outsideClick = true } = opts;
  const ref = useRef<T>(null);

  // Garde la dernière closure sans réattacher les listeners à chaque rendu.
  const onDismissRef = useRef(onDismiss);
  onDismissRef.current = onDismiss;

  useEffect(() => {
    if (!enabled) return;

    function onKeyDown(e: KeyboardEvent): void {
      if (e.key === 'Escape') onDismissRef.current();
    }
    function onMouseDown(e: MouseEvent): void {
      const el = ref.current;
      if (el && e.target instanceof Node && !el.contains(e.target)) {
        onDismissRef.current();
      }
    }

    if (escape) window.addEventListener('keydown', onKeyDown);
    if (outsideClick) document.addEventListener('mousedown', onMouseDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('mousedown', onMouseDown);
    };
  }, [enabled, escape, outsideClick]);

  return ref;
}
