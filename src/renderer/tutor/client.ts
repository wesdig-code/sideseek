import type { ContentBlock, ToolUseBlock } from '../../shared/chat-schema';
import { LoadPatternInput, LoadPresetInput, ListPresetsInput } from '../../shared/chat-schema';
import { usePatternStore } from '../store/pattern-store';
import { useChatStore } from '../store/chat-store';
import { applyPreset } from '../presets/apply';
import { listPresets } from '../presets/client';
import { serializeSnapshot } from './snapshot';

export interface ToolOutcome { content: string; isError: boolean }

export async function dispatchTool(name: string, input: unknown): Promise<ToolOutcome> {
  switch (name) {
    case 'load_pattern': {
      const r = LoadPatternInput.safeParse(input);
      if (!r.success) return { content: `Pattern invalide : ${r.error.message}`, isError: true };
      usePatternStore.getState().loadPattern(r.data);
      return { content: 'Pattern chargé.', isError: false };
    }
    case 'load_preset': {
      const r = LoadPresetInput.safeParse(input);
      if (!r.success) return { content: 'Argument presetId manquant.', isError: true };
      const { presets } = await listPresets();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const preset = (presets as any[]).find((p) => p.id === r.data.presetId);
      if (!preset) return { content: `Preset "${r.data.presetId}" introuvable.`, isError: true };
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      applyPreset(preset as any);
      return { content: `Preset "${preset.name}" chargé.`, isError: false };
    }
    case 'list_presets': {
      const r = ListPresetsInput.safeParse(input);
      if (!r.success) return { content: 'Filtres invalides.', isError: true };
      const { presets } = await listPresets();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const filtered = (presets as any[]).filter(
        (p) =>
          (!r.data.subGenre || p.subGenre === r.data.subGenre) &&
          (!r.data.category || p.category === r.data.category),
      );
      const list = filtered.map((p) => `${p.id} (${p.subGenre}/${p.category}) — ${p.name}`).join('\n');
      return { content: list || 'Aucun preset.', isError: false };
    }
    case 'get_current_state':
      return { content: serializeSnapshot(usePatternStore.getState().pattern), isError: false };
    default:
      return { content: `Tool inconnu : ${name}`, isError: true };
  }
}

export class TutorClient {
  private requestId = 0;

  async send(userText: string): Promise<void> {
    useChatStore.getState().appendUser(userText);
    await this.runLoop();
  }

  // Boucle : envoie l'historique, accumule un tour, exécute les tools, recommence si besoin.
  private async runLoop(): Promise<void> {
    for (let guard = 0; guard < 8; guard++) {
      const turn = await this.oneTurn();
      if (turn === null) return; // erreur déjà posée dans le store
      useChatStore.getState().commitAssistant(turn.blocks);
      const toolUses = turn.blocks.filter((b): b is ToolUseBlock => b.type === 'tool_use');
      if (toolUses.length === 0) return; // end_turn
      const results: ContentBlock[] = [];
      for (const tu of toolUses) {
        const r = await dispatchTool(tu.name, tu.input);
        results.push({ type: 'tool_result', toolUseId: tu.id, content: r.content, isError: r.isError });
      }
      useChatStore.getState().appendMessage({ role: 'user', content: results });
    }
  }

  // Un appel provider : stream → blocs assistant. Retourne null sur erreur.
  private oneTurn(): Promise<{ blocks: ContentBlock[] } | null> {
    return new Promise((resolve) => {
      const requestId = `req-${this.requestId++}`;
      const { messages } = useChatStore.getState();
      const snapshot = serializeSnapshot(usePatternStore.getState().pattern);
      const blocks: ContentBlock[] = [];
      let text = '';
      useChatStore.getState().startStreaming();

      const dispose = window.sideseek.chat.onChunk(({ requestId: id, chunk }) => {
        if (id !== requestId) return;
        if (chunk.type === 'text_delta') {
          text += chunk.text;
          useChatStore.getState().pushDelta(chunk.text);
        } else if (chunk.type === 'tool_use') {
          blocks.push({ type: 'tool_use', id: chunk.id, name: chunk.name, input: chunk.input });
        } else if (chunk.type === 'error') {
          dispose();
          useChatStore.getState().setError(chunk.message);
          resolve(null);
        } else if (chunk.type === 'done') {
          dispose();
          if (text) blocks.unshift({ type: 'text', text });
          resolve({ blocks });
        }
      });

      window.sideseek.chat.start({ requestId, messages, snapshot });
    });
  }
}
