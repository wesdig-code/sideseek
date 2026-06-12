import { z } from 'zod';
import { PatternSchema } from './schema';
import { ROOT_NAMES, SCALE_NAMES, parsePitch } from './scales';
import { LANE_SLUGS } from './song-schema';

// --- Messages provider-agnostiques ---
export const TextBlockSchema = z.object({ type: z.literal('text'), text: z.string() });
export const ToolUseBlockSchema = z.object({
  type: z.literal('tool_use'),
  id: z.string(),
  name: z.string(),
  input: z.unknown(), // validé au dispatch contre le schéma du tool nommé
});
export const ToolResultBlockSchema = z.object({
  type: z.literal('tool_result'),
  toolUseId: z.string(),
  content: z.string(),
  isError: z.boolean().default(false),
});
export const ContentBlockSchema = z.discriminatedUnion('type', [
  TextBlockSchema,
  ToolUseBlockSchema,
  ToolResultBlockSchema,
]);
export const MessageSchema = z.object({
  role: z.enum(['user', 'assistant']),
  content: z.array(ContentBlockSchema),
});

export type TextBlock = z.infer<typeof TextBlockSchema>;
export type ToolUseBlock = z.infer<typeof ToolUseBlockSchema>;
export type ToolResultBlock = z.infer<typeof ToolResultBlockSchema>;
export type ContentBlock = z.infer<typeof ContentBlockSchema>;
export type Message = z.infer<typeof MessageSchema>;

// --- Chunks de streaming émis par un LLMProvider ---
export type StopReason = 'end_turn' | 'tool_use' | 'max_tokens' | 'refusal';
export type ChatChunk =
  | { type: 'text_delta'; text: string }
  | { type: 'tool_use'; id: string; name: string; input: unknown }
  | { type: 'done'; stopReason: StopReason }
  | { type: 'error'; message: string };

// --- Inputs des 4 tools ---
export const LoadPatternInput = PatternSchema;
export const LoadPresetInput = z.object({ presetId: z.string() });
export const ListPresetsInput = z.object({
  subGenre: z.string().optional(),
  category: z.enum(['kit', 'bass', 'pattern', 'lead', 'progression']).optional(),
});
export const GetCurrentStateInput = z.object({});

// load_progression : écrit une progression d'accords dans le lead (timbre préservé).
// velocities optionnel → 0.8 par pas. La cohérence de longueur avec le numSteps courant
// est vérifiée au dispatch (renderer), pas ici.
export const LoadProgressionInput = z.object({
  notes: z.array(z.array(z.string().refine((p) => parsePitch(p) !== null, 'hauteur invalide (dièses uniquement, ex. "C#4")'))),
  velocities: z.array(z.number().min(0).max(1)).optional(),
  key: z.object({ root: z.enum(ROOT_NAMES), scale: z.enum(SCALE_NAMES) }),
});

export type ToolName = 'load_pattern' | 'load_preset' | 'list_presets' | 'get_current_state' | 'load_progression';

// Surface active du tuteur : pilote snapshot + jeu de tools (cf. ui-store.view).
export type ChatStartSurface = 'pattern' | 'song';

// --- Inputs des tools song (arrangement) ---
export const LaneSlugSchema = z.enum(LANE_SLUGS);

export const AddLoopInput = z.object({ atBar: z.number().int().min(0) });
export const AddClipInput = z.object({
  lane: LaneSlugSchema,
  atBar: z.number().int().min(0),
  lengthBars: z.number().int().min(1),
});
export const MoveClipInput = z.object({
  lane: LaneSlugSchema,
  index: z.number().int().min(0),
  toBar: z.number().int().min(0),
});
export const DeleteClipInput = z.object({ lane: LaneSlugSchema, index: z.number().int().min(0) });
export const DuplicateClipInput = z.object({ lane: LaneSlugSchema, index: z.number().int().min(0) });
export const SetSongBpmInput = z.object({ bpm: z.number().min(60).max(250) });
export const SetLaneMixInput = z.object({
  lane: LaneSlugSchema,
  level: z.number().min(0).max(1).optional(),
  muted: z.boolean().optional(),
  solo: z.boolean().optional(),
  reverbSend: z.number().min(0).max(1).optional(),
  delaySend: z.number().min(0).max(1).optional(),
});
export const SetMasterInput = z.object({
  sidechainAmount: z.number().min(0).max(1).optional(),
  sidechainRelease: z.number().min(0).max(1).optional(),
  level: z.number().min(0).max(1).optional(),
  reverbMix: z.number().min(0).max(1).optional(),
  delayMix: z.number().min(0).max(1).optional(),
});
export const GetSongStateInput = z.object({});

export type SongToolName =
  | 'add_loop' | 'add_clip' | 'move_clip' | 'delete_clip' | 'duplicate_clip'
  | 'set_song_bpm' | 'set_lane_mix' | 'set_master' | 'get_song_state';
