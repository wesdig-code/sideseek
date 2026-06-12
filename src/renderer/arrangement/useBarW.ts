import { useUiStore } from '../store/ui-store';
import { BAR_W } from './constants';

// Largeur de mesure effective en px (zoom appliqué). Le modèle reste en mesures ; seul le rendu varie.
export const useBarW = () => useUiStore((s) => BAR_W * s.zoom);

// Variante hors React (handlers d'événements) : lit le zoom courant.
export const currentBarW = () => BAR_W * useUiStore.getState().zoom;
