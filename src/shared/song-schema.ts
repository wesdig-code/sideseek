import { z } from 'zod';
import {
  STEPS_PER_BAR, DrumVoiceSchema, LeadVoiceSchema, ROLES,
  trackParamKeys, trackVoiceType, validateSynthParamKeys, LEAD_PARAM_KEYS, TRACK_VOICE_TYPES,
} from './schema';
import { parsePitch } from './scales';
import type { Pattern } from './schema';

const lenForBars = (bars: number) => bars * STEPS_PER_BAR;

export const ClipSchema = z
  .object({
    startBar: z.number().int().min(0),
    lengthBars: z.number().int().min(1),
    steps: z.array(z.boolean()),
    velocities: z.array(z.number().min(0).max(1)),
  })
  .superRefine((c, ctx) => {
    const n = lenForBars(c.lengthBars);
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
    const n = lenForBars(c.lengthBars);
    if (c.notes.length !== n) ctx.addIssue({ code: z.ZodIssueCode.custom, message: `notes doit avoir ${n} cases` });
    if (c.velocities.length !== n) ctx.addIssue({ code: z.ZodIssueCode.custom, message: `velocities doit avoir ${n} cases` });
    for (const cell of c.notes)
      for (const pitch of cell)
        if (!parsePitch(pitch)) ctx.addIssue({ code: z.ZodIssueCode.custom, message: `hauteur invalide : "${pitch}"` });
  });

export const LaneSchema = DrumVoiceSchema.extend({ clips: z.array(ClipSchema) }).superRefine((l, ctx) => {
  if (l.voiceType != null && !(TRACK_VOICE_TYPES[l.role] as readonly string[]).includes(l.voiceType))
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: `voiceType "${l.voiceType}" invalide pour ${l.role}` });
  validateSynthParamKeys(ctx, l.synthParams, trackParamKeys(l.role, trackVoiceType(l)), l.role);
});

export const LeadLaneSchema = LeadVoiceSchema.extend({ clips: z.array(LeadClipSchema) }).superRefine((l, ctx) => {
  validateSynthParamKeys(ctx, l.synthParams, LEAD_PARAM_KEYS[l.voiceType], 'lead');
});

const MasterSchema = z.object({
  sidechainAmount: z.number().min(0).max(1),
  sidechainRelease: z.number().min(0).max(2000),
  reverbBus: z.object({ size: z.number().min(0).max(1), decay: z.number().min(0.1).max(30), mix: z.number().min(0).max(1) }),
  delayBus: z.object({ time: z.string(), feedback: z.number().min(0).max(1), mix: z.number().min(0).max(1) }),
  level: z.number().min(0).max(1),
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
