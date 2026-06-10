import type { Pattern, Track, LeadTrack } from '../../shared/schema';

const s = (arr: number[]) => arr.map((n) => n === 1);
const vel = (n: number, v = 0.8) => Array(n).fill(v) as number[];

const kick: Track = {
  role: 'kick',
  steps: s([1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0]),
  velocities: vel(16, 0.9),
  synthParams: { tune: 0.28, decay: 0.55, punch: 0.65, drive: 0.3 },
  level: 0.82,
  muted: false,
  filter: { type: 'off', cutoff: 1000, resonance: 0.2 },
  sends: { reverb: 0, delay: 0 },
};

const clap: Track = {
  role: 'clap',
  steps: s([0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0]),
  velocities: vel(16, 0.8),
  synthParams: { tone: 0.6, decay: 0.4, spread: 0.4, body: 0.55 },
  level: 0.6,
  muted: false,
  filter: { type: 'off', cutoff: 1000, resonance: 0.2 },
  sends: { reverb: 0.4, delay: 0.25 },
};

const hat: Track = {
  role: 'hat',
  steps: s([1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1]),
  velocities: vel(16, 0.6),
  synthParams: { decay: 0.2, tone: 0.62, hpf: 0.7, pan: 0.5 },
  level: 0.48,
  muted: false,
  filter: { type: 'off', cutoff: 1000, resonance: 0.2 },
  sends: { reverb: 0.1, delay: 0 },
};

const bass: Track = {
  role: 'bass',
  steps: s([1, 0, 1, 1, 0, 0, 1, 0, 1, 0, 1, 1, 0, 1, 0, 0]),
  velocities: vel(16, 0.85),
  synthParams: { cutoff: 0.5, reso: 0.62, glide: 0.25, env: 0.7 },
  level: 0.74,
  muted: false,
  filter: { type: 'lp', cutoff: 740, resonance: 0.62 },
  sends: { reverb: 0, delay: 0.15 },
};

// Progression d'accords de départ : i–VI–III–VII en Do mineur (Cm–Ab–Eb–Bb),
// un accord par temps fort (pas 1/5/9/13), tenu jusqu'au suivant. Timbre « soft »
// et octave 3 (medium-grave) pour un rendu chaleureux, pas strident.
const leadNotes = (): string[][] => {
  const n: string[][] = Array.from({ length: 16 }, () => []);
  n[0] = ['C3', 'D#3', 'G3']; // Cm
  n[4] = ['C3', 'D#3', 'G#3']; // Ab
  n[8] = ['D#3', 'G3', 'A#3']; // Eb
  n[12] = ['D3', 'F3', 'A#3']; // Bb
  return n;
};

const lead: LeadTrack = {
  notes: leadNotes(),
  velocities: vel(16, 0.8),
  key: { root: 'C', scale: 'minor' },
  voiceType: 'soft',
  synthParams: { cutoff: 0.4, reso: 0.12, attack: 0.3, release: 0.55 },
  level: 0.7,
  muted: false,
  // Résonance basse (0.12 → Q ~1.4) pour éviter le pic agressif vers 4 kHz.
  filter: { type: 'lp', cutoff: 3000, resonance: 0.12 },
  sends: { reverb: 0.25, delay: 0.18 },
  legato: false,
};

export const INITIAL_PATTERN: Pattern = {
  bpm: 150,
  swing: 0.26,
  numSteps: 16,
  subGenre: 'hard-techno',
  tracks: [kick, clap, hat, bass],
  master: {
    sidechainAmount: 0.7,
    sidechainRelease: 120,
    reverbBus: { size: 0.4, decay: 2.1, mix: 0.28 },
    delayBus: { time: '3/8', feedback: 0.45, mix: 0.3 },
    level: 0.78,
  },
  lead,
};
