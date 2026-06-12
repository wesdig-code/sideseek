import type { Message, ChatStartSurface } from '../../shared/chat-schema';
import type { ToolDef } from '../llm/types';
import { PATTERN_TOOLS, SONG_TOOLS } from '../llm/tools';

export function toolsFor(surface: ChatStartSurface): ToolDef[] {
  return surface === 'song' ? SONG_TOOLS : PATTERN_TOOLS;
}

// Injecte le snapshot en tête du dernier message user, avec un libellé selon la surface.
export function withSnapshot(messages: Message[], snapshot: string, surface: ChatStartSurface): Message[] {
  const label = surface === 'song' ? "[État courant de l’arrangement]" : '[État courant de la sandbox]';
  const copy = messages.map((m) => ({ ...m, content: [...m.content] }));
  for (let i = copy.length - 1; i >= 0; i--) {
    if (copy[i].role === 'user') {
      copy[i].content = [{ type: 'text', text: `${label}\n${snapshot}` }, ...copy[i].content];
      break;
    }
  }
  return copy;
}
