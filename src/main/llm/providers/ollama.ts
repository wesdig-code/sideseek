import { Ollama } from 'ollama';
import type { ChatChunk, Message } from '../../../shared/chat-schema';
import type { ChatOptions, LLMProvider, ToolDef } from '../types';

const HOST = 'http://localhost:11434';

function toOllamaTools(tools: ToolDef[]) {
  return tools.map((t) => ({
    type: 'function' as const,
    function: { name: t.name, description: t.description, parameters: t.inputSchema },
  }));
}

// Aplatit nos Message[] (blocs) vers le format chat d'Ollama (role + content string).
function toOllamaMessages(system: string, messages: Message[]) {
  const out: { role: string; content: string }[] = [{ role: 'system', content: system }];
  for (const m of messages) {
    const text = m.content
      .map((b) =>
        b.type === 'text'
          ? b.text
          : b.type === 'tool_result'
            ? `[résultat ${b.toolUseId}${b.isError ? ' ERREUR' : ''}] ${b.content}`
            : `[appel ${b.name} ${JSON.stringify(b.input)}]`,
      )
      .join('\n');
    out.push({ role: m.role, content: text });
  }
  return out;
}

export class OllamaProvider implements LLMProvider {
  readonly id = 'ollama' as const;
  private client = new Ollama({ host: HOST });
  constructor(private model: string) {}

  async ping(): Promise<boolean> {
    try {
      const r = await fetch(`${HOST}/api/tags`);
      return r.ok;
    } catch {
      return false;
    }
  }

  async *chat(opts: ChatOptions): AsyncIterable<ChatChunk> {
    let sawToolCall = false;
    const stream = await this.client.chat({
      model: this.model,
      stream: true,
      tools: toOllamaTools(opts.tools),
      messages: toOllamaMessages(opts.system, opts.messages),
    });
    let i = 0;
    for await (const part of stream) {
      if (opts.signal?.aborted) break;
      const content: string = part.message?.content ?? '';
      if (content) yield { type: 'text_delta', text: content };
      for (const call of part.message?.tool_calls ?? []) {
        sawToolCall = true;
        yield {
          type: 'tool_use',
          id: `ollama-${i++}`,
          name: call.function.name,
          input: call.function.arguments,
        };
      }
      if (part.done) {
        yield { type: 'done', stopReason: sawToolCall ? 'tool_use' : 'end_turn' };
        return;
      }
    }
    yield { type: 'done', stopReason: sawToolCall ? 'tool_use' : 'end_turn' };
  }
}
