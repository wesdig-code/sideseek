import { z } from 'zod';
import { PatternSchema } from './schema';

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
  category: z.enum(['kit', 'bass', 'pattern', 'lead']).optional(),
});
export const GetCurrentStateInput = z.object({});

export type ToolName = 'load_pattern' | 'load_preset' | 'list_presets' | 'get_current_state';
