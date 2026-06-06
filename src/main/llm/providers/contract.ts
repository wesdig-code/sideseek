import { expect } from 'vitest';
import type { ChatChunk } from '../../../shared/chat-schema';

export async function collect(stream: AsyncIterable<ChatChunk>): Promise<ChatChunk[]> {
  const out: ChatChunk[] = [];
  for await (const c of stream) out.push(c);
  return out;
}

// Invariants attendus de TOUT adapter LLMProvider.
export function assertChatChunkContract(chunks: ChatChunk[]): void {
  expect(chunks.length).toBeGreaterThan(0);
  const terminal = chunks.filter((c) => c.type === 'done' || c.type === 'error');
  expect(terminal).toHaveLength(1);
  expect(chunks.at(-1)).toBe(terminal[0]); // le terminal est le dernier
  for (const c of chunks) {
    if (c.type === 'text_delta') expect(typeof c.text).toBe('string');
    if (c.type === 'tool_use') {
      expect(typeof c.id).toBe('string');
      expect(typeof c.name).toBe('string');
    }
  }
}
