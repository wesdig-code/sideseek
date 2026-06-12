/**
 * Convertit un niveau en dBFS (sortie de `Tone.Meter`) en valeur normalisée 0..1
 * pour alimenter un `VuMeter`. Linéaire entre `floorDb` (→ 0) et 0 dBFS (→ 1),
 * clampé. `-Infinity` (silence) → 0.
 */
export function dbToNorm(db: number, floorDb = -48): number {
  if (!Number.isFinite(db) || db <= floorDb) return 0;
  if (db >= 0) return 1;
  return (db - floorDb) / -floorDb;
}
