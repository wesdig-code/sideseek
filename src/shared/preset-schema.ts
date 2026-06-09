import { z } from 'zod';
import { ROLES, SYNTH_PARAM_KEYS, LEAD_PARAM_KEYS, LEAD_VOICE_TYPES, PatternSchema, validateSynthParamKeys } from './schema';
import { ROOT_NAMES, SCALE_NAMES, parsePitch } from './scales';

// Sound-design d'une voix : tout sauf le rythme (steps/velocities).
export const VoiceSoundSchema = z
  .object({
    role: z.enum(ROLES),
    synthParams: z.record(z.string(), z.number().min(0).max(1)),
    level: z.number().min(0).max(1),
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
  .superRefine((v, ctx) => {
    // mêmes invariants que TrackSchema : clés synthParams = exactement celles du rôle
    const allowed = new Set<string>(SYNTH_PARAM_KEYS[v.role]);
    for (const k of Object.keys(v.synthParams))
      if (!allowed.has(k))
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: `clé synthParams "${k}" invalide pour le rôle ${v.role}` });
    for (const k of SYNTH_PARAM_KEYS[v.role])
      if (!(k in v.synthParams))
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: `clé synthParams requise "${k}" manquante pour le rôle ${v.role}` });
  });

// Sound-design de la voix lead (params LEAD_PARAM_KEYS ; pas de rôle ROLES).
export const LeadVoiceSoundSchema = z
  .object({
    voiceType: z.enum(LEAD_VOICE_TYPES).default('supersaw'),
    synthParams: z.record(z.string(), z.number().min(0).max(1)),
    level: z.number().min(0).max(1),
    filter: z.object({
      type: z.enum(['lp', 'hp', 'off']),
      cutoff: z.number().min(20).max(20000),
      resonance: z.number().min(0).max(1),
    }),
    sends: z.object({ reverb: z.number().min(0).max(1), delay: z.number().min(0).max(1) }),
  })
  .superRefine((v, ctx) => {
    validateSynthParamKeys(ctx, v.synthParams, LEAD_PARAM_KEYS[v.voiceType], 'lead');
  });

const meta = { id: z.string(), name: z.string(), subGenre: z.string() };

// discriminatedUnion exige des variantes z.object non raffinées à la racine
// (le discriminant `category` reste un z.literal direct) → la cohérence de rôle
// est validée par un superRefine global après l'union.
export const PresetSchema = z
  .discriminatedUnion('category', [
    z.object({
      ...meta,
      category: z.literal('kit'),
      voices: z.object({ kick: VoiceSoundSchema, clap: VoiceSoundSchema, hat: VoiceSoundSchema }),
    }),
    z.object({ ...meta, category: z.literal('bass'), voice: VoiceSoundSchema }),
    z.object({ ...meta, category: z.literal('pattern'), pattern: PatternSchema }),
    z.object({ ...meta, category: z.literal('lead'), voice: LeadVoiceSoundSchema }),
    z.object({
      ...meta,
      category: z.literal('progression'),
      numSteps: z.union([z.literal(16), z.literal(32)]),
      notes: z.array(z.array(z.string())),
      velocities: z.array(z.number().min(0).max(1)),
      key: z.object({ root: z.enum(ROOT_NAMES), scale: z.enum(SCALE_NAMES) }),
    }),
  ])
  .superRefine((p, ctx) => {
    if (p.category === 'kit') {
      for (const role of ['kick', 'clap', 'hat'] as const)
        if (p.voices[role].role !== role)
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['voices', role, 'role'],
            message: `la voix "${role}" du kit doit avoir le rôle ${role}`,
          });
    } else if (p.category === 'bass') {
      if (p.voice.role !== 'bass')
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['voice', 'role'],
          message: 'la voix d\'un preset bass doit avoir le rôle bass',
        });
    } else if (p.category === 'progression') {
      if (p.notes.length !== p.numSteps) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['notes'], message: `notes doit avoir ${p.numSteps} cases` });
        return;
      }
      if (p.velocities.length !== p.numSteps)
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['velocities'], message: `velocities doit avoir ${p.numSteps} cases` });
      for (const cell of p.notes)
        for (const pitch of cell)
          if (!parsePitch(pitch))
            ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['notes'], message: `hauteur invalide : "${pitch}"` });
    }
  });

export type VoiceSound = z.infer<typeof VoiceSoundSchema>;
export type LeadVoiceSound = z.infer<typeof LeadVoiceSoundSchema>;
export type Preset = z.infer<typeof PresetSchema>;

// ---- Contrat IPC presets:list (partagé main ↔ renderer) ----
export type PresetSource = 'shipped' | 'user';
export interface LoadedPreset {
  source: PresetSource;
  preset: Preset;
}
export interface PresetScanResult {
  presets: LoadedPreset[];
  invalid: { path: string; error: string }[];
}
