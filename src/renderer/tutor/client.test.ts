import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { dispatchTool, TutorClient } from './client';
import { usePatternStore } from '../store/pattern-store';
import { useChatStore } from '../store/chat-store';
import { INITIAL_PATTERN } from '../store/initial-pattern';
import { useUiStore } from '../store/ui-store';
import { useSongStore } from '../arrangement/song-store';

vi.mock('../presets/client', () => ({
  listPresets: vi.fn(async () => ({
    presets: [
      {
        source: 'shipped',
        preset: {
          id: 'forest-bass',
          name: 'Forest Bass',
          subGenre: 'forest',
          category: 'bass',
          voice: INITIAL_PATTERN.tracks[3],
        },
      },
      {
        source: 'shipped',
        preset: {
          id: 'dnb-prog-32',
          name: 'DnB Prog',
          subGenre: 'drum-and-bass',
          category: 'progression',
          numSteps: 32,
          notes: Array.from({ length: 32 }, () => []),
          velocities: Array(32).fill(0.8),
          key: { root: 'D', scale: 'minor' },
        },
      },
    ],
    invalid: [],
  })),
}));

beforeEach(() => usePatternStore.getState().reset());

describe('dispatchTool', () => {
  it('load_pattern valide applique au store', async () => {
    const p = structuredClone(INITIAL_PATTERN);
    p.bpm = 142;
    const r = await dispatchTool('load_pattern', p);
    expect(r.isError).toBe(false);
    expect(usePatternStore.getState().pattern.bpm).toBe(142);
  });

  it('load_pattern invalide renvoie une erreur et ne touche pas le store', async () => {
    const bad = structuredClone(INITIAL_PATTERN);
    delete (bad.tracks[0].synthParams as Record<string, number>).tune;
    const r = await dispatchTool('load_pattern', bad);
    expect(r.isError).toBe(true);
    expect(usePatternStore.getState().pattern.bpm).toBe(INITIAL_PATTERN.bpm);
  });

  it('get_current_state renvoie le snapshot', async () => {
    const r = await dispatchTool('get_current_state', {});
    expect(r.isError).toBe(false);
    expect(r.content).toContain('BPM');
  });

  it('list_presets renvoie la liste filtrée', async () => {
    const r = await dispatchTool('list_presets', { category: 'bass' });
    expect(r.isError).toBe(false);
    expect(r.content).toContain('forest-bass');
  });

  it('load_preset applique un preset connu', async () => {
    const r = await dispatchTool('load_preset', { presetId: 'forest-bass' });
    expect(r.isError).toBe(false);
  });

  it('load_preset id inconnu renvoie une erreur', async () => {
    const r = await dispatchTool('load_preset', { presetId: 'nope' });
    expect(r.isError).toBe(true);
  });

  it('load_progression valide écrit les notes dans le lead (16 pas)', async () => {
    const notes = Array.from({ length: 16 }, (_, i) => (i % 4 === 0 ? ['A3', 'C4', 'E4'] : []));
    const r = await dispatchTool('load_progression', { notes, key: { root: 'A', scale: 'minor' } });
    expect(r.isError).toBe(false);
    const lead = usePatternStore.getState().pattern.lead!;
    expect(lead.notes[0]).toEqual(['A3', 'C4', 'E4']);
    expect(lead.velocities[0]).toBe(0.8); // défaut appliqué
  });

  it('load_progression longueur ≠ numSteps courant → erreur, lead inchangé', async () => {
    const before = usePatternStore.getState().pattern.lead;
    const r = await dispatchTool('load_progression', {
      notes: Array.from({ length: 32 }, () => []),
      key: { root: 'A', scale: 'minor' },
    });
    expect(r.isError).toBe(true);
    expect(usePatternStore.getState().pattern.lead).toBe(before);
  });

  it('load_progression velocities de mauvaise longueur → erreur, lead inchangé', async () => {
    const before = usePatternStore.getState().pattern.lead;
    const notes = Array.from({ length: 16 }, () => [] as string[]);
    const r = await dispatchTool('load_progression', {
      notes,
      velocities: Array(8).fill(0.8),
      key: { root: 'A', scale: 'minor' },
    });
    expect(r.isError).toBe(true);
    expect(usePatternStore.getState().pattern.lead).toBe(before);
  });

  it('load_preset progression incompatible (32 vs 16) → erreur', async () => {
    const before = usePatternStore.getState().pattern.lead;
    const r = await dispatchTool('load_preset', { presetId: 'dnb-prog-32' });
    expect(r.isError).toBe(true);
    expect(usePatternStore.getState().pattern.lead).toBe(before);
  });
});

describe('TutorClient.send sans bridge (hors Electron)', () => {
  beforeEach(() => useChatStore.getState().reset());

  it('résout sans rejet de promesse et pose une erreur visible', async () => {
    expect(window.sideseek).toBeUndefined(); // garantit l'absence de bridge en test

    const client = new TutorClient();
    // Ne doit pas rejeter (sinon `void client.send(...)` → Uncaught (in promise)).
    await expect(client.send('salut')).resolves.toBeUndefined();

    const state = useChatStore.getState();
    expect(state.error).toBeTruthy();
    expect(state.isStreaming).toBe(false);
    // Le message utilisateur a quand même été ajouté au thread.
    expect(state.messages.some((m) => m.role === 'user')).toBe(true);
  });
});

describe('TutorClient view-aware (surface selon la vue)', () => {
  beforeEach(() => {
    useChatStore.getState().reset();
    usePatternStore.getState().reset();
    useSongStore.getState().reset();
    useUiStore.setState({ view: 'sandbox' });
  });

  afterEach(() => {
    delete (window as unknown as { sideseek?: unknown }).sideseek;
  });

  function mockBridge() {
    const calls: { surface?: string; snapshot: string }[] = [];
    const handlers: ((m: { requestId: string; chunk: unknown }) => void)[] = [];
    (window as unknown as { sideseek: unknown }).sideseek = {
      chat: {
        start: (p: { requestId: string; surface?: string; snapshot: string }) => {
          calls.push({ surface: p.surface, snapshot: p.snapshot });
          handlers.forEach((h) => h({ requestId: p.requestId, chunk: { type: 'done', stopReason: 'end_turn' } }));
        },
        onChunk: (cb: (m: { requestId: string; chunk: unknown }) => void) => {
          handlers.push(cb);
          return () => {};
        },
      },
    };
    return calls;
  }

  it('vue sandbox → surface pattern + snapshot pattern', async () => {
    const calls = mockBridge();
    useUiStore.getState().setView('sandbox');
    await new TutorClient().send('salut');
    expect(calls[0].surface).toBe('pattern');
    expect(calls[0].snapshot).toContain('pas');
  });

  it('vue arrangement → surface song + snapshot song', async () => {
    const calls = mockBridge();
    useUiStore.getState().setView('arrangement');
    await new TutorClient().send('salut');
    expect(calls[0].surface).toBe('song');
    expect(calls[0].snapshot).toContain('mesures');
  });
});
