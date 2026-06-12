import { ipcMain, type IpcMainEvent } from 'electron';
import type { ChatChunk, Message } from '../../shared/chat-schema';
import type { LLMProvider } from '../llm/types';
import { PATTERN_TOOLS } from '../llm/tools';
import { buildSystemPrompt } from '../llm/system-prompt';
import { loadLLMConfig, anthropicApiKey } from '../llm/config';
import { OllamaProvider } from '../llm/providers/ollama';
import { AnthropicProvider } from '../llm/providers/anthropic';

interface StartPayload { requestId: string; messages: Message[]; snapshot: string }

async function resolveProvider(): Promise<LLMProvider> {
  const cfg = await loadLLMConfig();
  if (cfg.provider === 'anthropic') {
    const key = anthropicApiKey();
    if (!key) throw new Error('Clé Anthropic absente : définis ANTHROPIC_API_KEY ou reste sur Ollama.');
    return new AnthropicProvider(key, cfg.anthropicModel);
  }
  return new OllamaProvider(cfg.ollamaModel);
}

// Injecte le snapshot HORS du préfixe system caché : en tête du dernier message user.
function withSnapshot(messages: Message[], snapshot: string): Message[] {
  const copy = messages.map((m) => ({ ...m, content: [...m.content] }));
  for (let i = copy.length - 1; i >= 0; i--) {
    if (copy[i].role === 'user') {
      copy[i].content = [
        { type: 'text', text: `[État courant de la sandbox]\n${snapshot}` },
        ...copy[i].content,
      ];
      break;
    }
  }
  return copy;
}

export function registerChatHandlers(): void {
  const inflight = new Map<string, AbortController>();

  ipcMain.on('chat:start', async (event: IpcMainEvent, payload: StartPayload) => {
    const { requestId, messages, snapshot } = payload;
    const ctrl = new AbortController();
    inflight.set(requestId, ctrl);
    const send = (chunk: ChatChunk) => {
      if (!event.sender.isDestroyed()) event.sender.send('chat:chunk', { requestId, chunk });
    };
    try {
      const provider = await resolveProvider();
      if (!(await provider.ping())) {
        send({ type: 'error', message: `${provider.id} injoignable. Lance le service ou change de provider.` });
        return;
      }
      const stream = provider.chat({
        system: buildSystemPrompt(),
        messages: withSnapshot(messages, snapshot),
        tools: PATTERN_TOOLS,
        signal: ctrl.signal,
      });
      for await (const chunk of stream) send(chunk);
    } catch (e) {
      send({ type: 'error', message: e instanceof Error ? e.message : String(e) });
    } finally {
      inflight.delete(requestId);
    }
  });

  ipcMain.on('chat:cancel', (_e, requestId: string) => {
    inflight.get(requestId)?.abort();
    inflight.delete(requestId);
  });
}
