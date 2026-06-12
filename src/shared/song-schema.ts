import { z } from 'zod';
import {
  STEPS_PER_BAR, DrumVoiceSchema, LeadVoiceSchema, ROLES,
  trackParamKeys, trackVoiceType, validateSynthParamKeys, LEAD_PARAM_KEYS, TRACK_VOICE_TYPES,
  MasterSchema,
} from './schema';
import { parsePitch, minorTriad } from './scales';
import type { Pattern } from './schema';

const stepsForBars = (bars: number) => bars * STEPS_PER_BAR;

export const ClipSchema = z
  .object({
    startBar: z.number().int().min(0),
    lengthBars: z.number().int().min(1),
    steps: z.array(z.boolean()),
    velocities: z.array(z.number().min(0).max(1)),
  })
  .superRefine((c, ctx) => {
    const n = stepsForBars(c.lengthBars);
    if (c.steps.length !== n) ctx.addIssue({ code: z.ZodIssueCode.custom, message: `steps doit avoir ${n} cases` });
    if (c.velocities.length !== n) ctx.addIssue({ code: z.ZodIssueCode.custom, message: `velocities doit avoir ${n} cases` });
  });

export const LeadClipSchema = z
  .object({
    startBar: z.number().int().min(0),
    lengthBars: z.number().int().min(1),
    notes: z.array(z.array(z.string())),
    velocities: z.array(z.number().min(0).max(1)),
  })
  .superRefine((c, ctx) => {
    const n = stepsForBars(c.lengthBars);
    if (c.notes.length !== n) ctx.addIssue({ code: z.ZodIssueCode.custom, message: `notes doit avoir ${n} cases` });
    if (c.velocities.length !== n) ctx.addIssue({ code: z.ZodIssueCode.custom, message: `velocities doit avoir ${n} cases` });
    for (const cell of c.notes)
      for (const pitch of cell)
        if (!parsePitch(pitch)) ctx.addIssue({ code: z.ZodIssueCode.custom, message: `hauteur invalide : "${pitch}"` });
  });

// --- Lanes auxiliaires (arrangement-only) : rumble / pad / fx ---

export const PadClipSchema = z
  .object({
    startBar: z.number().int().min(0),
    lengthBars: z.number().int().min(1),
    chord: z.array(z.string()),
  })
  .superRefine((c, ctx) => {
    for (const p of c.chord)
      if (!parsePitch(p)) ctx.addIssue({ code: z.ZodIssueCode.custom, message: `hauteur invalide : "${p}"` });
  });

export const FX_KINDS = ['riser', 'impact', 'downlifter'] as const;
export const FxClipSchema = z.object({
  startBar: z.number().int().min(0),
  lengthBars: z.number().int().min(1),
  fxKind: z.enum(FX_KINDS),
});

export const AUX_KINDS = ['rumble', 'pad', 'fx'] as const;
export type AuxKind = (typeof AUX_KINDS)[number];

// Vocabulaire de lane lisible exposé au tuteur (source de vérité de l'enum Zod des tools song).
// Le mapping slug → LaneRef vit côté renderer (lanes.ts), aligné par lane-slugs.test.ts.
export const LANE_SLUGS = ['kick', 'clap', 'hats', 'sub_bass', 'lead', 'rumble', 'pad', 'fx'] as const;
export type LaneSlug = (typeof LANE_SLUGS)[number];

export const AUX_PARAM_KEYS = {
  rumble: ['tune', 'decay', 'drive', 'tone'],
  pad: ['cutoff', 'attack', 'release', 'shimmer'],
  fx: ['sweep', 'tone', 'decay', 'drive'],
} as const satisfies Record<AuxKind, readonly string[]>;

const auxBase = {
  synthParams: z.record(z.string(), z.number().min(0).max(1)),
  level: z.number().min(0).max(1),
  muted: z.boolean().default(false),
  filter: z.object({
    type: z.enum(['lp', 'hp', 'off']),
    cutoff: z.number().min(20).max(20000),
    resonance: z.number().min(0).max(1),
  }),
  sends: z.object({ reverb: z.number().min(0).max(1), delay: z.number().min(0).max(1) }),
};

export const AuxLaneSchema = z
  .discriminatedUnion('kind', [
    z.object({ kind: z.literal('rumble'), ...auxBase, clips: z.array(ClipSchema) }),
    z.object({ kind: z.literal('pad'), ...auxBase, clips: z.array(PadClipSchema) }),
    z.object({ kind: z.literal('fx'), ...auxBase, clips: z.array(FxClipSchema) }),
  ])
  .superRefine((l, ctx) => validateSynthParamKeys(ctx, l.synthParams, AUX_PARAM_KEYS[l.kind], l.kind));

export type RumbleClip = Clip;
export type PadClip = z.infer<typeof PadClipSchema>;
export type FxClip = z.infer<typeof FxClipSchema>;
export type AuxClip = RumbleClip | PadClip | FxClip;
export type AuxLane = z.infer<typeof AuxLaneSchema>;

// Les 3 lanes aux (rumble/pad/fx) que tout song doit posséder pour atteindre les 8 lanes.
// Sert à la fois à makeEmptySong ET de valeur par défaut du schéma : un song pré-SP2 (sans
// `aux`) est ainsi MIGRÉ vers les 8 lanes (gagne les 3 instruments vides) au lieu de rester
// à 0 lane aux — sinon l'Ui Arrangement, qui référence aux[0..2], crashe sur un index undefined.
export function makeDefaultAuxLanes(): AuxLane[] {
  const auxLane = (kind: AuxKind): AuxLane =>
    ({
      kind,
      synthParams: Object.fromEntries(AUX_PARAM_KEYS[kind].map((k) => [k, 0.5])),
      level: kind === 'fx' ? 0.5 : 0.6, // fx un peu plus discret que les aux tonales/rythmiques
      muted: false,
      filter: { type: 'off', cutoff: 1000, resonance: 0.2 },
      sends: { reverb: kind === 'rumble' ? 0 : 0.3, delay: 0 }, // rumble à sec (sidechainé) ; pad/fx avec un peu de reverb
      clips: [],
      // cast : un builder générique ne peut pas se narrower sur la branche d'union ; objet valide par construction
    }) as AuxLane;
  return [auxLane('rumble'), auxLane('pad'), auxLane('fx')];
}

// Étend DrumVoiceSchema (et non TrackSchema) : steps/velocities appartiennent aux clips ici, pas à la lane.
export const LaneSchema = DrumVoiceSchema.extend({ clips: z.array(ClipSchema) }).superRefine((l, ctx) => {
  if (l.voiceType != null && !(TRACK_VOICE_TYPES[l.role] as readonly string[]).includes(l.voiceType))
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: `voiceType "${l.voiceType}" invalide pour ${l.role}` });
  validateSynthParamKeys(ctx, l.synthParams, trackParamKeys(l.role, trackVoiceType(l)), l.role);
});

export const LeadLaneSchema = LeadVoiceSchema.extend({ clips: z.array(LeadClipSchema) }).superRefine((l, ctx) => {
  validateSynthParamKeys(ctx, l.synthParams, LEAD_PARAM_KEYS[l.voiceType], 'lead');
});

export const SongSchema = z
  .object({
    bpm: z.number().min(60).max(250),
    swing: z.number().min(0).max(1),
    subGenre: z.string(),
    lengthBars: z.number().int().min(1).max(64).default(32),
    loop: z.object({ start: z.number().int().min(0), end: z.number().int().min(1) }).nullable().default(null),
    master: MasterSchema,
    lanes: z.tuple([LaneSchema, LaneSchema, LaneSchema, LaneSchema]),
    lead: LeadLaneSchema.nullable().default(null),
    aux: z.array(AuxLaneSchema).default(makeDefaultAuxLanes),
  })
  .superRefine((s, ctx) => {
    if (s.lanes.map((l) => l.role).join(',') !== ROLES.join(','))
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'lanes doivent être ordonnées kick, clap, hat, bass' });
    const checkClip = (startBar: number, lengthBars: number, path: (string | number)[]) => {
      if (startBar + lengthBars > s.lengthBars)
        ctx.addIssue({ code: z.ZodIssueCode.custom, path, message: 'clip hors des limites du morceau' });
    };
    s.lanes.forEach((lane, li) => lane.clips.forEach((c, ci) => checkClip(c.startBar, c.lengthBars, ['lanes', li, 'clips', ci])));
    s.lead?.clips.forEach((c, ci) => checkClip(c.startBar, c.lengthBars, ['lead', 'clips', ci]));
    s.aux.forEach((lane, li) =>
      lane.clips.forEach((c, ci) => checkClip(c.startBar, c.lengthBars, ['aux', li, 'clips', ci])));
    if (s.loop) {
      if (s.loop.end <= s.loop.start) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['loop'], message: 'loop.end doit être > loop.start' });
      if (s.loop.end > s.lengthBars) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['loop'], message: 'loop hors des limites' });
    }
  });

export type Clip = z.infer<typeof ClipSchema>;
export type LeadClip = z.infer<typeof LeadClipSchema>;
export type Lane = z.infer<typeof LaneSchema>;
export type LeadLane = z.infer<typeof LeadLaneSchema>;
export type Song = z.infer<typeof SongSchema>;

export function makeEmptySong(numBars = 32, subGenre = 'hard-techno'): Song {
  const drumLane = (role: (typeof ROLES)[number]): Lane => ({
    role,
    synthParams: Object.fromEntries(trackParamKeys(role, trackVoiceType({ role })).map((k) => [k, 0.5])),
    level: 0.8,
    muted: false,
    filter: { type: 'off', cutoff: 1000, resonance: 0.2 },
    sends: { reverb: 0, delay: 0 },
    clips: [],
  });
  return {
    bpm: 150,
    swing: 0.26,
    subGenre,
    lengthBars: numBars,
    loop: null,
    master: {
      sidechainAmount: 0.7,
      sidechainRelease: 120,
      reverbBus: { size: 0.4, decay: 2.1, mix: 0.28 },
      delayBus: { time: '3/8', feedback: 0.45, mix: 0.3 },
      level: 0.78,
    },
    lanes: [drumLane('kick'), drumLane('clap'), drumLane('hat'), drumLane('bass')],
    aux: makeDefaultAuxLanes(),
    lead: {
      key: { root: 'C', scale: 'minor' },
      voiceType: 'supersaw',
      synthParams: Object.fromEntries(LEAD_PARAM_KEYS.supersaw.map((k) => [k, 0.5])),
      level: 0.8,
      muted: false,
      filter: { type: 'lp', cutoff: 4000, resonance: 0.2 },
      sends: { reverb: 0.2, delay: 0.15 },
      legato: false,
      clips: [],
    },
  };
}

export function makeDefaultAuxClip(kind: AuxKind, atBar: number, song: Song): AuxClip {
  if (kind === 'rumble') {
    const n = STEPS_PER_BAR;
    return { startBar: atBar, lengthBars: 1, steps: Array.from({ length: n }, (_, i) => i % 4 === 0), velocities: Array(n).fill(0.8) };
  }
  if (kind === 'pad') {
    const root = song.lead?.key.root ?? 'C';
    return { startBar: atBar, lengthBars: 1, chord: minorTriad(root) };
  }
  return { startBar: atBar, lengthBars: 2, fxKind: 'riser' };
}

export function makeEmptyDrumClip(startBar: number, lengthBars: number): Clip {
  const n = lengthBars * STEPS_PER_BAR;
  return { startBar, lengthBars, steps: Array(n).fill(false) as boolean[], velocities: Array(n).fill(0.8) as number[] };
}

export function makeEmptyLeadClip(startBar: number, lengthBars: number): LeadClip {
  const n = lengthBars * STEPS_PER_BAR;
  return { startBar, lengthBars, notes: Array.from({ length: n }, () => [] as string[]), velocities: Array(n).fill(0.8) as number[] };
}

// Clip aux de longueur arbitraire : rumble = steps vides ; pad = accord (clé du lead) ; fx = riser.
export function makeAuxClip(kind: AuxKind, startBar: number, lengthBars: number, song: Song): AuxClip {
  if (kind === 'rumble') {
    const n = lengthBars * STEPS_PER_BAR;
    return { startBar, lengthBars, steps: Array(n).fill(false) as boolean[], velocities: Array(n).fill(0.8) as number[] };
  }
  if (kind === 'pad') {
    const root = song.lead?.key.root ?? 'C';
    return { startBar, lengthBars, chord: minorTriad(root) };
  }
  return { startBar, lengthBars, fxKind: 'riser' };
}

// Convertit le pattern courant en clips (un par voix), posés à `atBar`.
// Longueur du clip = numSteps / STEPS_PER_BAR (16 pas → 1 mesure, 32 → 2 mesures).
export function clipFromPattern(pattern: Pattern, atBar: number): { lanes: Clip[]; lead: LeadClip | null } {
  const lengthBars = pattern.numSteps / STEPS_PER_BAR;
  const lanes = pattern.tracks.map((t) => ({
    startBar: atBar,
    lengthBars,
    steps: [...t.steps],
    velocities: [...t.velocities],
  }));
  const lead = pattern.lead
    ? { startBar: atBar, lengthBars, notes: pattern.lead.notes.map((c) => [...c]), velocities: [...pattern.lead.velocities] }
    : null;
  return { lanes, lead };
}
