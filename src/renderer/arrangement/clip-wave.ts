// Hauteurs de barres d'un clip, dérivées DÉTERMINISTIQUEMENT du contenu (steps + vélocités).
// Un pas allumé monte à sa vélocité ; un pas éteint reste au plancher visuel.
export function clipHeights(steps: boolean[], velocities: number[]): number[] {
  return steps.map((on, i) => {
    const v = on ? 0.35 + (velocities[i] ?? 0.8) * 0.65 : 0.08;
    return Math.max(0.06, Math.min(1, v));
  });
}

// Variante pour un clip lead : hauteur ∝ nombre de notes + vélocité.
export function leadClipHeights(notes: string[][], velocities: number[]): number[] {
  return notes.map((cell, i) => {
    const v = cell.length ? 0.3 + (velocities[i] ?? 0.8) * 0.6 : 0.08;
    return Math.max(0.06, Math.min(1, v));
  });
}

import type { AuxKind } from '../../shared/song-schema';

// Figure d'onde des clips aux : rumble = ses steps ; pad/fx = enveloppe déterministe.
export function auxClipHeights(kind: AuxKind, clip: { lengthBars: number; steps?: boolean[]; velocities?: number[] }): number[] {
  if (kind === 'rumble' && clip.steps) return clipHeights(clip.steps, clip.velocities ?? []);
  const n = clip.lengthBars * 8;
  if (kind === 'pad') return Array.from({ length: n }, () => 0.5);          // nappe plate
  return Array.from({ length: n }, (_, i) => 0.1 + (i / n) * 0.8);          // fx : rampe (riser)
}
