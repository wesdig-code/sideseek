import type { ContentBlock, ToolUseBlock, ChatStartSurface, SongToolName } from '../../shared/chat-schema';
import { LoadPatternInput, LoadPresetInput, ListPresetsInput, LoadProgressionInput } from '../../shared/chat-schema';
import { usePatternStore } from '../store/pattern-store';
import { useChatStore } from '../store/chat-store';
import { applyPreset } from '../presets/apply';
import { listPresets } from '../presets/client';
import { serializeSnapshot } from './snapshot';
import { useUiStore } from '../store/ui-store';
import { useSongStore } from '../arrangement/song-store';
import { serializeSongSnapshot } from '../arrangement/song-snapshot';
import { dispatchSongTool } from '../arrangement/song-tutor';

export interface ToolOutcome { content: string; isError: boolean }

const SONG_TOOL_NAMES = new Set<SongToolName>([
  'add_loop', 'add_clip', 'move_clip', 'delete_clip', 'duplicate_clip',
  'set_song_bpm', 'set_lane_mix', 'set_master', 'get_song_state',
]);

export async function dispatchTool(name: string, input: unknown): Promise<ToolOutcome> {
  if (SONG_TOOL_NAMES.has(name as SongToolName)) return dispatchSongTool(name, input);
  switch (name) {
    case 'load_pattern': {
      const r = LoadPatternInput.safeParse(input);
      if (!r.success) return { content: `Pattern invalide : ${r.error.message}`, isError: true };
      usePatternStore.getState().loadPattern(r.data);
      return { content: 'Pattern chargé.', isError: false };
    }
    case 'load_progression': {
      const r = LoadProgressionInput.safeParse(input);
      if (!r.success) return { content: `Progression invalide : ${r.error.message}`, isError: true };
      const numSteps = usePatternStore.getState().pattern.numSteps;
      if (r.data.notes.length !== numSteps)
        return {
          content: `La progression doit faire ${numSteps} pas (reçu ${r.data.notes.length}).`,
          isError: true,
        };
      const velocities = r.data.velocities ?? Array(numSteps).fill(0.8);
      if (velocities.length !== numSteps)
        return { content: `velocities doit faire ${numSteps} pas (reçu ${velocities.length}).`, isError: true };
      usePatternStore.getState().applyProgression(r.data.notes, velocities, r.data.key);
      return { content: 'Progression chargée.', isError: false };
    }
    case 'load_preset': {
      const r = LoadPresetInput.safeParse(input);
      if (!r.success) return { content: 'Argument presetId manquant.', isError: true };
      const { presets } = await listPresets();
      const found = presets.find((lp) => lp.preset.id === r.data.presetId);
      if (!found) return { content: `Preset "${r.data.presetId}" introuvable.`, isError: true };
      if (found.preset.category === 'progression') {
        const numSteps = usePatternStore.getState().pattern.numSteps;
        if (found.preset.numSteps !== numSteps)
          return {
            content: `Progression "${found.preset.name}" en ${found.preset.numSteps} pas incompatible avec le pattern courant (${numSteps} pas).`,
            isError: true,
          };
      }
      applyPreset(found.preset, presets);
      return { content: `Preset "${found.preset.name}" chargé.`, isError: false };
    }
    case 'list_presets': {
      const r = ListPresetsInput.safeParse(input);
      if (!r.success) return { content: 'Filtres invalides.', isError: true };
      const { presets } = await listPresets();
      const filtered = presets.filter(
        ({ preset }) =>
          (!r.data.subGenre || preset.subGenre === r.data.subGenre) &&
          (!r.data.category || preset.category === r.data.category),
      );
      const list = filtered
        .map(({ preset }) => `${preset.id} (${preset.subGenre}/${preset.category}) — ${preset.name}`)
        .join('\n');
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
  private running = false; // garde : une seule boucle agentique à la fois

  async send(userText: string): Promise<void> {
    if (this.running) return;
    useChatStore.getState().appendUser(userText);
    await this.drive();
  }

  // Rejoue depuis l'état courant : le dernier message user est déjà dans le thread
  // (ne pas le ré-ajouter, sinon l'historique envoyé au modèle est corrompu).
  async retry(): Promise<void> {
    if (this.running) return;
    await this.drive();
  }

  private async drive(): Promise<void> {
    this.running = true;
    try {
      await this.runLoop();
    } finally {
      this.running = false;
    }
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
    // Garde-fou atteint : on le signale plutôt que de rester silencieux.
    useChatStore.getState().setError("Le tuteur a enchaîné trop d'actions sans conclure. Reformule ou réessaie.");
  }

  // Un appel provider : stream → blocs assistant. Retourne null sur erreur.
  private oneTurn(): Promise<{ blocks: ContentBlock[] } | null> {
    return new Promise((resolve) => {
      // Le bridge chat n'existe que dans le renderer Electron (preload). En revue
      // UI via le dev server navigateur (ou si le main a planté), il est absent :
      // on pose une erreur visible plutôt que de jeter (sinon `void client.send(...)`
      // → Uncaught (in promise), cf. issue #10).
      const chat = window.sideseek?.chat;
      if (!chat) {
        useChatStore.getState().setError('Tuteur indisponible : bridge chat absent (hors Electron ?).');
        resolve(null);
        return;
      }

      const requestId = `req-${this.requestId++}`;
      const { messages } = useChatStore.getState();
      const surface: ChatStartSurface = useUiStore.getState().view === 'sandbox' ? 'pattern' : 'song';
      const snapshot =
        surface === 'song'
          ? serializeSongSnapshot(useSongStore.getState().song, useSongStore.getState().soloed)
          : serializeSnapshot(usePatternStore.getState().pattern);
      const blocks: ContentBlock[] = [];
      let text = '';
      useChatStore.getState().startStreaming();

      const dispose = chat.onChunk(({ requestId: id, chunk }) => {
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

      try {
        chat.start({ requestId, messages, snapshot, surface });
      } catch (e) {
        dispose();
        useChatStore
          .getState()
          .setError(`Échec de l'envoi au tuteur : ${e instanceof Error ? e.message : String(e)}`);
        resolve(null);
      }
    });
  }
}
