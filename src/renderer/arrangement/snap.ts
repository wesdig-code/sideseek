// Arrondit un nombre de mesures au multiple de `snapBars` le plus proche (snap configurable, #15).
export function snapToGrid(bars: number, snapBars: number): number {
  return Math.round(bars / snapBars) * snapBars;
}
