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
