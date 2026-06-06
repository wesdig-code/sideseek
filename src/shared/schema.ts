import { z } from 'zod';

export const ROLES = ['kick', 'clap', 'hat', 'bass'] as const;
export type Role = (typeof ROLES)[number];

export const SYNTH_PARAM_KEYS = {
  kick: ['tune', 'decay', 'punch', 'drive'],
  clap: ['tone', 'decay', 'spread', 'body'],
  hat: ['decay', 'tone', 'hpf', 'pan'],
  bass: ['cutoff', 'reso', 'glide', 'env'],
} as const satisfies Record<Role, readonly string[]>;

export const TrackSchema = z
  .object({
    role: z.enum(ROLES),
    steps: z.array(z.boolean()),
    velocities: z.array(z.number().min(0).max(1)),
    synthParams: z.record(z.string(), z.number().min(0).max(1)),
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
  })
  .superRefine((t, ctx) => {
    if (t.steps.length !== t.velocities.length) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'steps et velocities doivent avoir la même longueur',
      });
    }
    const allowed = new Set<string>(SYNTH_PARAM_KEYS[t.role]);
    for (const key of Object.keys(t.synthParams)) {
      if (!allowed.has(key)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `clé synthParams "${key}" invalide pour le rôle ${t.role}`,
        });
      }
    }
    // Vérifie aussi que toutes les clés requises du rôle sont présentes
    for (const key of SYNTH_PARAM_KEYS[t.role]) {
      if (!(key in t.synthParams)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `clé synthParams requise "${key}" manquante pour le rôle ${t.role}`,
        });
      }
    }
  });

export const PatternSchema = z
  .object({
    bpm: z.number().min(60).max(250),
    swing: z.number().min(0).max(1),
    numSteps: z.union([z.literal(16), z.literal(32)]),
    subGenre: z.string(),
    tracks: z.tuple([TrackSchema, TrackSchema, TrackSchema, TrackSchema]),
    master: z.object({
      sidechainAmount: z.number().min(0).max(1),
      sidechainRelease: z.number().min(0).max(2000),
      reverbBus: z.object({ size: z.number().min(0).max(1), decay: z.number().min(0.1).max(30), mix: z.number().min(0).max(1) }),
      delayBus: z.object({
        time: z.string(),
        feedback: z.number().min(0).max(1),
        mix: z.number().min(0).max(1),
      }),
      level: z.number().min(0).max(1),
    }),
  })
  .refine((p) => p.tracks.every((t) => t.steps.length === p.numSteps), {
    message: 'steps array length must match numSteps',
  })
  .refine((p) => p.tracks.map((t) => t.role).join(',') === ROLES.join(','), {
    message: 'tracks must be ordered kick, clap, hat, bass',
  });

export type Track = z.infer<typeof TrackSchema>;
export type Pattern = z.infer<typeof PatternSchema>;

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
