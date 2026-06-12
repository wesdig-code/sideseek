import { describe, it, expect, beforeEach } from 'vitest';
import { dispatchSongTool } from './song-tutor';
import { useSongStore } from './song-store';
import { usePatternStore } from '../store/pattern-store';

beforeEach(() => {
  useSongStore.getState().reset();
  usePatternStore.getState().reset();
});

describe('dispatchSongTool', () => {
  it('add_loop pose la boucle courante et signale le succès', async () => {
    const r = await dispatchSongTool('add_loop', { atBar: 0 });
    expect(r.isError).toBe(false);
    expect(useSongStore.getState().song.lanes[0].clips.length).toBeGreaterThan(0);
  });

  it('add_loop sur emplacement déjà occupé → isError (chevauchement)', async () => {
    await dispatchSongTool('add_loop', { atBar: 0 });
    const r = await dispatchSongTool('add_loop', { atBar: 0 });
    expect(r.isError).toBe(true);
    expect(r.content).toMatch(/chevauchement/i);
  });

  it('add_clip crée un clip vide sur la lane nommée', async () => {
    const r = await dispatchSongTool('add_clip', { lane: 'hats', atBar: 2, lengthBars: 2 });
    expect(r.isError).toBe(false);
    expect(useSongStore.getState().song.lanes[2].clips[0]).toMatchObject({ startBar: 2, lengthBars: 2 });
  });

  it('slug inconnu → isError (Zod)', async () => {
    const r = await dispatchSongTool('add_clip', { lane: 'tom', atBar: 0, lengthBars: 1 });
    expect(r.isError).toBe(true);
  });

  it('move_clip déplace, et signale le chevauchement', async () => {
    await dispatchSongTool('add_clip', { lane: 'kick', atBar: 0, lengthBars: 1 });
    await dispatchSongTool('add_clip', { lane: 'kick', atBar: 4, lengthBars: 1 });
    const ok = await dispatchSongTool('move_clip', { lane: 'kick', index: 0, toBar: 2 });
    expect(ok.isError).toBe(false);
    expect(useSongStore.getState().song.lanes[0].clips[0].startBar).toBe(2);
    const ko = await dispatchSongTool('move_clip', { lane: 'kick', index: 0, toBar: 4 }); // sur l'autre clip
    expect(ko.isError).toBe(true);
  });

  it('move_clip index hors borne → isError', async () => {
    const r = await dispatchSongTool('move_clip', { lane: 'kick', index: 9, toBar: 0 });
    expect(r.isError).toBe(true);
  });

  it('delete_clip supprime le clip', async () => {
    await dispatchSongTool('add_clip', { lane: 'clap', atBar: 0, lengthBars: 1 });
    const r = await dispatchSongTool('delete_clip', { lane: 'clap', index: 0 });
    expect(r.isError).toBe(false);
    expect(useSongStore.getState().song.lanes[1].clips.length).toBe(0);
  });

  it('set_song_bpm règle le bpm ; hors borne → isError', async () => {
    const ok = await dispatchSongTool('set_song_bpm', { bpm: 174 });
    expect(ok.isError).toBe(false);
    expect(useSongStore.getState().song.bpm).toBe(174);
    const ko = await dispatchSongTool('set_song_bpm', { bpm: 999 });
    expect(ko.isError).toBe(true);
  });

  it('set_lane_mix applique level/mute/solo/sends', async () => {
    const r = await dispatchSongTool('set_lane_mix', {
      lane: 'sub_bass', level: 0.5, muted: true, solo: true, reverbSend: 0.2, delaySend: 0.1,
    });
    expect(r.isError).toBe(false);
    const lane = useSongStore.getState().song.lanes[3];
    expect(lane.level).toBeCloseTo(0.5);
    expect(lane.muted).toBe(true);
    expect(lane.sends.reverb).toBeCloseTo(0.2);
    expect(useSongStore.getState().soloed[3]).toBe(true);
  });

  it('set_master applique sidechain/level et bus mix', async () => {
    const r = await dispatchSongTool('set_master', { sidechainAmount: 0.7, level: 0.9, reverbMix: 0.3 });
    expect(r.isError).toBe(false);
    const m = useSongStore.getState().song.master;
    expect(m.sidechainAmount).toBeCloseTo(0.7);
    expect(m.level).toBeCloseTo(0.9);
    expect(m.reverbBus.mix).toBeCloseTo(0.3);
  });

  it('get_song_state renvoie le snapshot', async () => {
    const r = await dispatchSongTool('get_song_state', {});
    expect(r.isError).toBe(false);
    expect(r.content).toContain('mesures');
  });

  it('tool inconnu → isError', async () => {
    const r = await dispatchSongTool('nope', {});
    expect(r.isError).toBe(true);
  });

  it('duplicate_clip duplique le clip dans le premier emplacement libre', async () => {
    await dispatchSongTool('add_clip', { lane: 'kick', atBar: 0, lengthBars: 1 });
    const r = await dispatchSongTool('duplicate_clip', { lane: 'kick', index: 0 });
    expect(r.isError).toBe(false);
    expect(useSongStore.getState().song.lanes[0].clips.length).toBe(2);
  });

  it('duplicate_clip index hors borne → isError', async () => {
    const r = await dispatchSongTool('duplicate_clip', { lane: 'kick', index: 5 });
    expect(r.isError).toBe(true);
  });

  it('move_clip vers la position courante → succès no-op (rien à faire)', async () => {
    await dispatchSongTool('add_clip', { lane: 'hats', atBar: 3, lengthBars: 1 });
    const r = await dispatchSongTool('move_clip', { lane: 'hats', index: 0, toBar: 3 });
    expect(r.isError).toBe(false);
    expect(r.content).toMatch(/rien à faire/);
  });
});
