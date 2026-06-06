// src/main/llm/types.ts  (Task 2 creates the ToolDef part; Task 3 extends this file)
import type { Message, ChatChunk } from '../../shared/chat-schema';

export interface ToolDef {
  name: string;
  description: string;
  inputSchema: object; // JSON Schema
}

export interface ChatOptions {
  system: string;
  messages: Message[];
  tools: ToolDef[];
  signal?: AbortSignal;
}

export interface LLMProvider {
  readonly id: 'ollama' | 'anthropic';
  chat(opts: ChatOptions): AsyncIterable<ChatChunk>;
  ping(): Promise<boolean>;
}
