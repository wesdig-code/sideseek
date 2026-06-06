import Anthropic from '@anthropic-ai/sdk';
import type { ChatChunk, Message, StopReason } from '../../../shared/chat-schema';
import type { ChatOptions, LLMProvider, ToolDef } from '../types';

function toAnthropicTools(tools: ToolDef[]): Anthropic.Tool[] {
  return tools.map((t) => ({
    name: t.name,
    description: t.description,
    input_schema: t.inputSchema as Anthropic.Tool.InputSchema,
  }));
}

function toAnthropicMessages(messages: Message[]): Anthropic.MessageParam[] {
  return messages.map((m) => ({
    role: m.role as 'user' | 'assistant',
    content: m.content.map((b): Anthropic.ContentBlockParam => {
      if (b.type === 'text') return { type: 'text' as const, text: b.text };
      if (b.type === 'tool_use')
        return { type: 'tool_use' as const, id: b.id, name: b.name, input: b.input };
      // tool_result
      return {
        type: 'tool_result' as const,
        tool_use_id: b.toolUseId,
        content: b.content,
        is_error: b.isError,
      };
    }),
  }));
}

function mapStop(reason: string | null | undefined): StopReason {
  switch (reason) {
    case 'tool_use':
      return 'tool_use';
    case 'max_tokens':
      return 'max_tokens';
    case 'refusal':
      return 'refusal';
    default:
      return 'end_turn';
  }
}

export class AnthropicProvider implements LLMProvider {
  readonly id = 'anthropic' as const;
  private client: Anthropic;

  constructor(apiKey: string, private model: string) {
    this.client = new Anthropic({ apiKey });
  }

  async ping(): Promise<boolean> {
    // Disponibilité réelle constatée au premier appel (l'erreur remonte en chunk)
    return true;
  }

  async *chat(opts: ChatOptions): AsyncIterable<ChatChunk> {
    const toolBuf = new Map<number, { id: string; name: string; json: string }>();
    let stop: StopReason = 'end_turn';

    try {
      const stream = this.client.messages.stream({
        model: this.model,
        max_tokens: 4096,
        // Thinking désactivé en M4 : avec tool use, l'API exige que les blocs de
        // thinking (+ signature) soient renvoyés dans l'historique. Notre type Message
        // provider-agnostique ne transporte pas ces blocs, donc les renvoyer briserait
        // le 2e tour d'une boucle agentique. Le passthrough thinking est reporté.
        thinking: { type: 'disabled' },
        system: [
          {
            type: 'text',
            text: opts.system,
            cache_control: { type: 'ephemeral' },
          } satisfies Anthropic.TextBlockParam,
        ],
        tools: toAnthropicTools(opts.tools),
        messages: toAnthropicMessages(opts.messages),
      });

      for await (const ev of stream as AsyncIterable<Anthropic.MessageStreamEvent>) {
        if (opts.signal?.aborted) break;

        if (ev.type === 'content_block_start' && ev.content_block.type === 'tool_use') {
          toolBuf.set(ev.index, {
            id: ev.content_block.id,
            name: ev.content_block.name,
            json: '',
          });
        } else if (ev.type === 'content_block_delta') {
          if (ev.delta.type === 'text_delta') {
            yield { type: 'text_delta', text: ev.delta.text };
          } else if (ev.delta.type === 'input_json_delta') {
            const b = toolBuf.get(ev.index);
            if (b) b.json += ev.delta.partial_json;
          }
        } else if (ev.type === 'content_block_stop') {
          const b = toolBuf.get(ev.index);
          if (b) {
            let input: unknown = {};
            try {
              input = b.json ? JSON.parse(b.json) : {};
            } catch {
              input = {};
            }
            yield { type: 'tool_use', id: b.id, name: b.name, input };
            toolBuf.delete(ev.index);
          }
        } else if (ev.type === 'message_delta') {
          stop = mapStop(ev.delta.stop_reason);
        }
      }

      yield { type: 'done', stopReason: stop };
    } catch (e) {
      yield { type: 'error', message: e instanceof Error ? e.message : String(e) };
    }
  }
}
