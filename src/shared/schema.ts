import { z } from 'zod';
import { ROOT_NAMES, SCALE_NAMES, parsePitch } from './scales';

export const STEPS_PER_BAR = 16;

export const ROLES = ['kick', 'clap', 'hat', 'bass'] as const;
export type Role = (typeof ROLES)[number];

export const SYNTH_PARAM_KEYS = {
  kick: ['tune', 'decay', 'punch', 'drive'],
  clap: ['tone', 'decay', 'spread', 'body'],
  hat: ['decay', 'tone', 'hpf', 'pan'],
  bass: ['cutoff', 'reso', 'glide', 'env'],
} as const satisfies Record<Role, readonly string[]>;

export const TRACK_VOICE_TYPES = {
  kick: ['909', '808'],
  clap: ['analog', 'snare'],
  hat: ['closed', 'metallic'],
  bass: ['sub', 'reese'],
} as const satisfies Record<Role, readonly string[]>;

export const TRACK_PARAM_KEYS = {
  kick: { '909': ['tune', 'decay', 'punch', 'drive'], '808': ['tune', 'decay', 'sub', 'drive'] },
  clap: { analog: ['tone', 'decay', 'spread', 'body'], snare: ['tone', 'decay', 'snap', 'body'] },
  hat: { closed: ['decay', 'tone', 'hpf', 'pan'], metallic: ['decay', 'tune', 'tone', 'pan'] },
  bass: { sub: ['cutoff', 'reso', 'glide', 'env'], reese: ['cutoff', 'reso', 'detune', 'env'] },
} as const satisfies Record<Role, Record<string, readonly string[]>>;

/** voiceType effectif d'une piste (défaut = 1er type du rôle). */
export function trackVoiceType(t: { role: Role; voiceType?: string }): string {
  return t.voiceType ?? TRACK_VOICE_TYPES[t.role][0];
}

/** Clés de synthParams pour un (rôle, voiceType) ; fallback sur les clés par défaut du rôle. */
export function trackParamKeys(role: Role, voiceType: string): readonly string[] {
  const byType = TRACK_PARAM_KEYS[role] as Record<string, readonly string[]>;
  return byType[voiceType] ?? SYNTH_PARAM_KEYS[role];
}

export const LEAD_VOICE_TYPES = ['supersaw', 'fmPiano', 'soft', 'acid303'] as const;
export type LeadVoiceType = (typeof LEAD_VOICE_TYPES)[number];

export const LEAD_PARAM_KEYS = {
  supersaw: ['cutoff', 'reso', 'detune', 'release'],
  fmPiano: ['cutoff', 'brightness', 'bell', 'release'],
  soft: ['cutoff', 'reso', 'attack', 'release'],
  acid303: ['cutoff', 'reso', 'env', 'decay'],
} as const satisfies Record<LeadVoiceType, readonly string[]>;

/**
 * Valide dans un superRefine que les clés de synthParams correspondent EXACTEMENT
 * à allowedKeys (ni clé en trop, ni clé requise manquante). Ajoute les issues à ctx.
 */
export function validateSynthParamKeys(
  ctx: z.RefinementCtx,
  synthParams: Record<string, number>,
  allowedKeys: readonly string[],
  label = '',
): void {
  const suffix = label ? ` (${label})` : '';
  const allowed = new Set<string>(allowedKeys);
  for (const k of Object.keys(synthParams)) {
    if (!allowed.has(k)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: `clé synthParams "${k}" invalide${suffix}` });
    }
  }
  for (const k of allowedKeys) {
    if (!(k in synthParams)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: `clé synthParams requise "${k}" manquante${suffix}` });
    }
  }
}

// Sound-design d'une voix drum (sans contenu rythmique). Base non raffinée → extensible.
export const DrumVoiceSchema = z.object({
  role: z.enum(ROLES),
  sample: z.object({ id: z.string().regex(/^[a-f0-9]{64}$/), name: z.string().min(1) }).nullable().optional(),
  synthParams: z.record(z.string(), z.number().min(0).max(1)),
  voiceType: z.string().optional(),
  level: z.number().min(0).max(1),
  // État mixer : piste coupée (gain forcé à 0). Optionnel en entrée (défaut false)
  // → rétro-compatible avec les patterns/presets existants et les tool_use du tuteur.
  muted: z.boolean().default(false),
  filter: z.object({
    type: z.enum(['lp', 'hp', 'off']),
    cutoff: z.number().min(20).max(20000),
    resonance: z.number().min(0).max(1),
  }),
  sends: z.object({
    reverb: z.number().min(0).max(1),
    delay: z.number().min(0).max(1),
  }),
});

export const TrackSchema = DrumVoiceSchema.extend({
  steps: z.array(z.boolean()),
  velocities: z.array(z.number().min(0).max(1)),
}).superRefine((t, ctx) => {
  if (t.steps.length !== t.velocities.length) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: 'steps et velocities doivent avoir la même longueur',
    });
  }
  if (t.voiceType != null && !(TRACK_VOICE_TYPES[t.role] as readonly string[]).includes(t.voiceType)) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: `voiceType "${t.voiceType}" invalide pour ${t.role}` });
  }
  validateSynthParamKeys(ctx, t.synthParams, trackParamKeys(t.role, trackVoiceType(t)), t.role);
});

// Sound-design lead (sans contenu mélodique ni tonalité). Base non raffinée → extensible.
export const LeadVoiceSchema = z.object({
  key: z.object({ root: z.enum(ROOT_NAMES), scale: z.enum(SCALE_NAMES) }),
  voiceType: z.enum(LEAD_VOICE_TYPES).default('supersaw'),
  synthParams: z.record(z.string(), z.number().min(0).max(1)),
  level: z.number().min(0).max(1),
  muted: z.boolean().default(false),
  filter: z.object({
    type: z.enum(['lp', 'hp', 'off']),
    cutoff: z.number().min(20).max(20000),
    resonance: z.number().min(0).max(1),
  }),
  sends: z.object({ reverb: z.number().min(0).max(1), delay: z.number().min(0).max(1) }),
  legato: z.boolean().default(false),
});

export const LeadTrackSchema = LeadVoiceSchema.extend({
  // notes[i] = hauteurs actives au pas i (accord possible) ; [] = pas silencieux.
  notes: z.array(z.array(z.string())),
  velocities: z.array(z.number().min(0).max(1)),
}).superRefine((l, ctx) => {
  if (l.notes.length !== l.velocities.length) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'lead.notes et lead.velocities doivent avoir la même longueur' });
  }
  for (const cell of l.notes) {
    for (const pitch of cell) {
      if (!parsePitch(pitch)) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: `hauteur lead invalide : "${pitch}"` });
      }
    }
  }
  validateSynthParamKeys(ctx, l.synthParams, LEAD_PARAM_KEYS[l.voiceType], 'lead');
});

export type DrumVoiceState = z.infer<typeof DrumVoiceSchema>;
export type LeadVoiceState = z.infer<typeof LeadVoiceSchema>;

export const MasterSchema = z.object({
  sidechainAmount: z.number().min(0).max(1),
  sidechainRelease: z.number().min(0).max(2000),
  reverbBus: z.object({ size: z.number().min(0).max(1), decay: z.number().min(0.1).max(30), mix: z.number().min(0).max(1) }),
  delayBus: z.object({ time: z.string(), feedback: z.number().min(0).max(1), mix: z.number().min(0).max(1) }),
  level: z.number().min(0).max(1),
});

export const PatternSchema = z
  .object({
    bpm: z.number().min(60).max(250),
    swing: z.number().min(0).max(1),
    numSteps: z.union([z.literal(16), z.literal(32)]),
    subGenre: z.string(),
    tracks: z.tuple([TrackSchema, TrackSchema, TrackSchema, TrackSchema]),
    master: MasterSchema,
    lead: LeadTrackSchema.nullable().default(null),
  })
  .refine((p) => p.tracks.every((t) => t.steps.length === p.numSteps), {
    message: 'steps array length must match numSteps',
  })
  .refine((p) => p.tracks.map((t) => t.role).join(',') === ROLES.join(','), {
    message: 'tracks must be ordered kick, clap, hat, bass',
  })
  .refine((p) => p.lead === null || p.lead.notes.length === p.numSteps, {
    message: 'lead.notes length must match numSteps',
  });

export type Track = z.infer<typeof TrackSchema>;
export type Pattern = z.infer<typeof PatternSchema>;
export type LeadTrack = z.infer<typeof LeadTrackSchema>;

export function makeEmptyTrack(role: Role, numSteps: 16 | 32): Track {
  return {
    role,
    steps: Array(numSteps).fill(false) as boolean[],
    velocities: Array(numSteps).fill(0.8) as number[],
    synthParams: Object.fromEntries(SYNTH_PARAM_KEYS[role].map((k) => [k, 0.5])),
    level: 0.8,
    muted: false,
    filter: { type: 'off', cutoff: 1000, resonance: 0.2 },
    sends: { reverb: 0, delay: 0 },
  };
}

export function makeEmptyLead(numSteps: 16 | 32): LeadTrack {
  return {
    notes: Array.from({ length: numSteps }, () => [] as string[]),
    velocities: Array(numSteps).fill(0.8) as number[],
    key: { root: 'C' as const, scale: 'minor' as const },
    voiceType: 'supersaw',
    synthParams: Object.fromEntries(LEAD_PARAM_KEYS.supersaw.map((k) => [k, 0.5])),
    level: 0.8,
    muted: false,
    filter: { type: 'lp' as const, cutoff: 4000, resonance: 0.2 },
    sends: { reverb: 0.2, delay: 0.15 },
    legato: false,
  };
}
