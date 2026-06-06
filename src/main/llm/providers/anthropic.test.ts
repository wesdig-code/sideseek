import { describe, it, expect, vi, beforeEach } from 'vitest';

const streamMock = vi.fn();
vi.mock('@anthropic-ai/sdk', () => ({
  default: class {
    messages = { stream: streamMock };
  },
}));

import { AnthropicProvider } from './anthropic';
import { assertChatChunkContract, collect } from './contract';

beforeEach(() => streamMock.mockReset());

async function* fakeEvents(events: unknown[]) {
  for (const e of events) yield e;
}

describe('AnthropicProvider (contract)', () => {
  it('mappe un flux texte + tool_use vers des ChatChunk conformes', async () => {
    streamMock.mockReturnValue(
      fakeEvents([
        { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } },
        { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: 'Salut' } },
        { type: 'content_block_stop', index: 0 },
        {
          type: 'content_block_start',
          index: 1,
          content_block: { type: 'tool_use', id: 'toolu_1', name: 'list_presets', input: {} },
        },
        { type: 'content_block_delta', index: 1, delta: { type: 'input_json_delta', partial_json: '{"subGenre":"forest"}' } },
        { type: 'content_block_stop', index: 1 },
        { type: 'message_delta', delta: { stop_reason: 'tool_use' } },
      ]),
    );
    const p = new AnthropicProvider('test-key', 'claude-opus-4-8');
    const chunks = await collect(p.chat({ system: 's', messages: [], tools: [] }));
    assertChatChunkContract(chunks);
    expect(chunks.some((c) => c.type === 'text_delta' && c.text === 'Salut')).toBe(true);
    const tu = chunks.find((c) => c.type === 'tool_use');
    expect(tu).toMatchObject({ name: 'list_presets', input: { subGenre: 'forest' } });
    expect(chunks.at(-1)).toMatchObject({ type: 'done', stopReason: 'tool_use' });
  });
});
