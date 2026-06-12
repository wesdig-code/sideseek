export const ROOT_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'] as const;
export type RootName = (typeof ROOT_NAMES)[number];

export const SCALE_NAMES = ['minor', 'major', 'dorian', 'phrygian', 'harmonicMinor'] as const;
export type ScaleName = (typeof SCALE_NAMES)[number];

// Intervalles (classes de hauteur, 0 = tonique) de chaque gamme.
export const SCALES: Record<ScaleName, number[]> = {
  major: [0, 2, 4, 5, 7, 9, 11],
  minor: [0, 2, 3, 5, 7, 8, 10],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  phrygian: [0, 1, 3, 5, 7, 8, 10],
  harmonicMinor: [0, 2, 3, 5, 7, 8, 11],
};

const PITCH_CLASS: Record<string, number> = {
  C: 0, 'C#': 1, D: 2, 'D#': 3, E: 4, F: 5, 'F#': 6, G: 7, 'G#': 8, A: 9, 'A#': 10, B: 11,
};

/** Parse une hauteur type 'C#4' → { pc, octave } ; null si invalide (dièses seulement). */
export function parsePitch(pitch: string): { pc: number; octave: number } | null {
  const m = /^([A-G]#?)(-?\d+)$/.exec(pitch);
  if (!m) return null;
  const pc = PITCH_CLASS[m[1]];
  if (pc === undefined) return null;
  return { pc, octave: Number(m[2]) };
}

export function isInScale(pitch: string, key: { root: RootName; scale: ScaleName }): boolean {
  const p = parsePitch(pitch);
  if (!p) return false;
  const rootPc = PITCH_CLASS[key.root];
  const interval = (((p.pc - rootPc) % 12) + 12) % 12;
  return SCALES[key.scale].includes(interval);
}

/** Triade mineure (fond., tierce mineure +3, quinte +7) à partir d'une racine, octave par défaut 3. */
export function minorTriad(root: RootName, octave = 3): string[] {
  const rootPc = ROOT_NAMES.indexOf(root); // index = pitch class
  return [0, 3, 7].map((iv) => {
    const abs = rootPc + iv;
    return `${ROOT_NAMES[abs % 12]}${octave + Math.floor(abs / 12)}`;
  });
}

/** Hauteurs (graves → aigus) de C{low} à B{high} inclus. */
export function pitchRange(lowOctave: number, highOctave: number): string[] {
  const out: string[] = [];
  for (let o = lowOctave; o <= highOctave; o++) {
    for (const n of ROOT_NAMES) out.push(`${n}${o}`);
  }
  return out;
}
