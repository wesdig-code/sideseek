import type { ToolOutcome } from '../tutor/client';
import type { Song, LaneSlug } from '../../shared/song-schema';
import {
  AddLoopInput, AddClipInput, MoveClipInput, DeleteClipInput, DuplicateClipInput,
  SetSongBpmInput, SetLaneMixInput, SetMasterInput,
} from '../../shared/chat-schema';
import { useSongStore, type LaneRef } from './song-store';
import { usePatternStore } from '../store/pattern-store';
import { serializeSongSnapshot } from './song-snapshot';
import { LANES } from './lanes';

const SLUG_TO_REF = Object.fromEntries(LANES.map((l) => [l.slug, l.ref])) as Record<LaneSlug, LaneRef>;

const err = (e: { error: { message: string } }): ToolOutcome => ({
  content: `Entrée invalide : ${e.error.message}`,
  isError: true,
});

function clipsOf(song: Song, ref: LaneRef): { startBar: number; lengthBars: number }[] {
  if (typeof ref === 'object') return song.aux[ref.aux]?.clips ?? [];
  if (ref === 'lead') return song.lead?.clips ?? [];
  return song.lanes[ref].clips;
}

function totalClips(song: Song): number {
  return (
    song.lanes.reduce((n, l) => n + l.clips.length, 0) +
    (song.lead?.clips.length ?? 0) +
    song.aux.reduce((n, l) => n + l.clips.length, 0)
  );
}

// Applique un tool_use song sur le song-store. Détecte les no-ops (chevauchement, pas de place,
// index hors borne) pour renvoyer un tool_result d'erreur explicite → autocorrection LLM.
export async function dispatchSongTool(name: string, input: unknown): Promise<ToolOutcome> {
  const get = useSongStore.getState;
  switch (name) {
    case 'add_loop': {
      const r = AddLoopInput.safeParse(input);
      if (!r.success) return err(r);
      const before = totalClips(get().song);
      get().addClipsFromPattern(usePatternStore.getState().pattern, r.data.atBar);
      return totalClips(get().song) > before
        ? { content: `Boucle posée à la mesure ${r.data.atBar + 1}.`, isError: false }
        : { content: `Boucle non posée à la mesure ${r.data.atBar + 1} : chevauchement.`, isError: true };
    }
    case 'add_clip': {
      const r = AddClipInput.safeParse(input);
      if (!r.success) return err(r);
      const ref = SLUG_TO_REF[r.data.lane];
      const before = clipsOf(get().song, ref).length;
      get().drawClip(ref, r.data.atBar, r.data.lengthBars);
      return clipsOf(get().song, ref).length > before
        ? { content: `Clip ${r.data.lane} posé à la mesure ${r.data.atBar + 1}.`, isError: false }
        : { content: `Clip ${r.data.lane} non posé : chevauchement ou pas de place à la mesure ${r.data.atBar + 1}.`, isError: true };
    }
    case 'move_clip': {
      const r = MoveClipInput.safeParse(input);
      if (!r.success) return err(r);
      const ref = SLUG_TO_REF[r.data.lane];
      const clips = clipsOf(get().song, ref);
      if (r.data.index >= clips.length)
        return { content: `Index ${r.data.index} hors borne (${clips.length} clips sur ${r.data.lane}).`, isError: true };
      const wasAt = clips[r.data.index].startBar;
      get().moveClip(ref, r.data.index, r.data.toBar);
      const nowAt = clipsOf(get().song, ref)[r.data.index].startBar;
      return nowAt !== wasAt
        ? { content: `Clip ${r.data.lane} #${r.data.index} déplacé à la mesure ${nowAt + 1}.`, isError: false }
        : { content: `Clip ${r.data.lane} #${r.data.index} non déplacé : chevauchement ou déjà à la mesure ${r.data.toBar + 1}.`, isError: true };
    }
    case 'delete_clip': {
      const r = DeleteClipInput.safeParse(input);
      if (!r.success) return err(r);
      const ref = SLUG_TO_REF[r.data.lane];
      const clips = clipsOf(get().song, ref);
      if (r.data.index >= clips.length)
        return { content: `Index ${r.data.index} hors borne (${clips.length} clips sur ${r.data.lane}).`, isError: true };
      get().deleteClip(ref, r.data.index);
      return { content: `Clip ${r.data.lane} #${r.data.index} supprimé.`, isError: false };
    }
    case 'duplicate_clip': {
      const r = DuplicateClipInput.safeParse(input);
      if (!r.success) return err(r);
      const ref = SLUG_TO_REF[r.data.lane];
      const before = clipsOf(get().song, ref).length;
      if (r.data.index >= before)
        return { content: `Index ${r.data.index} hors borne (${before} clips sur ${r.data.lane}).`, isError: true };
      get().duplicateClip(ref, r.data.index);
      return clipsOf(get().song, ref).length > before
        ? { content: `Clip ${r.data.lane} #${r.data.index} dupliqué.`, isError: false }
        : { content: `Pas de place pour dupliquer le clip ${r.data.lane} #${r.data.index}.`, isError: true };
    }
    case 'set_song_bpm': {
      const r = SetSongBpmInput.safeParse(input);
      if (!r.success) return err(r);
      get().setBpm(r.data.bpm);
      return { content: `BPM du morceau réglé à ${get().song.bpm}.`, isError: false };
    }
    case 'set_lane_mix': {
      const r = SetLaneMixInput.safeParse(input);
      if (!r.success) return err(r);
      const ref = SLUG_TO_REF[r.data.lane];
      const done: string[] = [];
      if (r.data.level !== undefined) { get().setLevel(ref, r.data.level); done.push(`niveau ${r.data.level}`); }
      if (r.data.muted !== undefined) { get().setMute(ref, r.data.muted); done.push(r.data.muted ? 'muté' : 'démuté'); }
      if (r.data.solo !== undefined) { get().setSolo(ref, r.data.solo); done.push(r.data.solo ? 'solo on' : 'solo off'); }
      if (r.data.reverbSend !== undefined) { get().setLaneSend(ref, 'reverb', r.data.reverbSend); done.push(`rev ${r.data.reverbSend}`); }
      if (r.data.delaySend !== undefined) { get().setLaneSend(ref, 'delay', r.data.delaySend); done.push(`dly ${r.data.delaySend}`); }
      return done.length
        ? { content: `${r.data.lane} : ${done.join(', ')}.`, isError: false }
        : { content: 'Aucun réglage fourni pour set_lane_mix.', isError: true };
    }
    case 'set_master': {
      const r = SetMasterInput.safeParse(input);
      if (!r.success) return err(r);
      const m = r.data;
      const patch: Partial<Pick<Song['master'], 'sidechainAmount' | 'sidechainRelease' | 'level'>> = {};
      if (m.sidechainAmount !== undefined) patch.sidechainAmount = m.sidechainAmount;
      if (m.sidechainRelease !== undefined) patch.sidechainRelease = m.sidechainRelease;
      if (m.level !== undefined) patch.level = m.level;
      if (Object.keys(patch).length) get().patchMaster(patch);
      if (m.reverbMix !== undefined) get().patchReverbBus({ mix: m.reverbMix });
      if (m.delayMix !== undefined) get().patchDelayBus({ mix: m.delayMix });
      const any = Object.keys(patch).length > 0 || m.reverbMix !== undefined || m.delayMix !== undefined;
      return any
        ? { content: 'Master mis à jour.', isError: false }
        : { content: 'Aucun réglage fourni pour set_master.', isError: true };
    }
    case 'get_song_state':
      return { content: serializeSongSnapshot(get().song, get().soloed), isError: false };
    default:
      return { content: `Tool song inconnu : ${name}`, isError: true };
  }
}
