import { describe, it, expect, vi, beforeEach } from 'vitest';

const chatMock = vi.fn();
vi.mock('ollama', () => ({
  Ollama: class {
    chat = chatMock;
  },
}));

import { OllamaProvider } from './ollama';
import { assertChatChunkContract, collect } from './contract';

beforeEach(() => chatMock.mockReset());

async function* fakeStream(parts: unknown[]) {
  for (const p of parts) yield p;
}

describe('OllamaProvider (contract)', () => {
  it('mappe un flux texte + tool_call vers des ChatChunk conformes', async () => {
    chatMock.mockReturnValue(
      fakeStream([
        { message: { content: 'Voici ' }, done: false },
        { message: { content: 'un groove.' }, done: false },
        {
          message: {
            content: '',
            tool_calls: [{ function: { name: 'load_preset', arguments: { presetId: 'x' } } }],
          },
          done: false,
        },
        { message: { content: '' }, done: true },
      ]),
    );
    const p = new OllamaProvider('llama3.1:8b');
    const chunks = await collect(p.chat({ system: 's', messages: [], tools: [] }));
    assertChatChunkContract(chunks);
    expect(chunks.some((c) => c.type === 'text_delta' && c.text === 'Voici ')).toBe(true);
    const tu = chunks.find((c) => c.type === 'tool_use');
    expect(tu).toMatchObject({ name: 'load_preset', input: { presetId: 'x' } });
    expect(chunks.at(-1)).toMatchObject({ type: 'done', stopReason: 'tool_use' });
  });
});
