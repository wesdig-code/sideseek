import { create } from 'zustand';
import type { Song, Clip, LeadClip } from '../../shared/song-schema';
import { makeEmptySong, clipFromPattern } from '../../shared/song-schema';
import type { Pattern } from '../../shared/schema';

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

// Cible d'un clip : 0-3 = lanes drum, 'lead'.
export type LaneRef = number | 'lead';

interface SongState {
  song: Song;
  playheadBar: number;
  selectedClip: { lane: LaneRef; index: number } | null;
  // Solo transient (hors persistance) : index 0-3 lanes + 4 = lead.
  soloed: boolean[];

  reset: () => void;
  loadSong: (s: Song) => void;
  addClipsFromPattern: (pattern: Pattern, atBar: number) => void;
  moveClip: (lane: LaneRef, index: number, toBar: number) => void;
  deleteClip: (lane: LaneRef, index: number) => void;
  duplicateClip: (lane: LaneRef, index: number) => void;
  selectClip: (lane: LaneRef, index: number) => void;
  setPlayheadBar: (bar: number) => void;
  setLoop: (loop: Song['loop']) => void;
  toggleMute: (lane: LaneRef) => void;
  toggleSolo: (lane: LaneRef) => void;
  setLevel: (lane: LaneRef, v: number) => void;
}

// Clips d'une lane (drum ou lead), lecture seule.
function readClips(song: Song, lane: LaneRef): { startBar: number; lengthBars: number }[] {
  return lane === 'lead' ? (song.lead?.clips ?? []) : song.lanes[lane as number].clips;
}

// Réécrit immutablement le tableau de clips d'une lane.
function writeClips(song: Song, lane: LaneRef, clips: (Clip | LeadClip)[]): Song {
  if (lane === 'lead') {
    if (!song.lead) return song;
    return { ...song, lead: { ...song.lead, clips: clips as LeadClip[] } };
  }
  return {
    ...song,
    lanes: song.lanes.map((l, i) => (i === lane ? { ...l, clips: clips as Clip[] } : l)) as Song['lanes'],
  };
}

// Vrai si [startBar, startBar+len) chevauche un clip existant (en ignorant l'index `skip`).
function overlaps(
  clips: { startBar: number; lengthBars: number }[],
  startBar: number,
  len: number,
  skip: number,
): boolean {
  return clips.some(
    (c, i) => i !== skip && startBar < c.startBar + c.lengthBars && c.startBar < startBar + len,
  );
}

export const useSongStore = create<SongState>((set) => ({
  song: makeEmptySong(),
  playheadBar: 0,
  selectedClip: null,
  soloed: [false, false, false, false, false],

  reset: () =>
    set({
      song: makeEmptySong(),
      playheadBar: 0,
      selectedClip: null,
      soloed: [false, false, false, false, false],
    }),

  loadSong: (s) =>
    set({ song: s, playheadBar: 0, selectedClip: null, soloed: [false, false, false, false, false] }),

  addClipsFromPattern: (pattern, atBar) =>
    set((s) => {
      const { lanes, lead } = clipFromPattern(pattern, atBar);
      let song = s.song;
      lanes.forEach((clip, i) => {
        if (overlaps(song.lanes[i].clips, clip.startBar, clip.lengthBars, -1)) return;
        song = writeClips(song, i, [...song.lanes[i].clips, clip]);
      });
      if (lead && song.lead && !overlaps(song.lead.clips, lead.startBar, lead.lengthBars, -1)) {
        song = writeClips(song, 'lead', [...song.lead.clips, lead]);
      }
      return { song };
    }),

  moveClip: (lane, index, toBar) =>
    set((s) => {
      const clips = readClips(s.song, lane);
      const clip = clips[index];
      if (!clip) return {};
      const snapped = clamp(Math.round(toBar), 0, s.song.lengthBars - clip.lengthBars);
      if (overlaps(clips, snapped, clip.lengthBars, index)) return {}; // chevauchement → no-op
      const next = clips.map((c, i) => (i === index ? { ...c, startBar: snapped } : c));
      return { song: writeClips(s.song, lane, next as (Clip | LeadClip)[]) };
    }),

  deleteClip: (lane, index) =>
    set((s) => ({
      song: writeClips(
        s.song,
        lane,
        readClips(s.song, lane).filter((_, i) => i !== index) as (Clip | LeadClip)[],
      ),
      selectedClip: null,
    })),

  duplicateClip: (lane, index) =>
    set((s) => {
      const clips = readClips(s.song, lane) as (Clip | LeadClip)[];
      const clip = clips[index];
      if (!clip) return {};
      for (let bar = clip.startBar + clip.lengthBars; bar + clip.lengthBars <= s.song.lengthBars; bar++) {
        if (!overlaps(clips, bar, clip.lengthBars, -1)) {
          const copy = { ...structuredClone(clip), startBar: bar };
          return { song: writeClips(s.song, lane, [...clips, copy]) };
        }
      }
      return {}; // pas de place
    }),

  selectClip: (lane, index) => set({ selectedClip: { lane, index } }),
  setPlayheadBar: (bar) => set({ playheadBar: bar }),
  setLoop: (loop) => set((s) => ({ song: { ...s.song, loop } })),

  toggleMute: (lane) =>
    set((s) =>
      lane === 'lead'
        ? s.song.lead
          ? { song: { ...s.song, lead: { ...s.song.lead, muted: !s.song.lead.muted } } }
          : {}
        : {
            song: {
              ...s.song,
              lanes: s.song.lanes.map((l, i) =>
                i === lane ? { ...l, muted: !l.muted } : l,
              ) as Song['lanes'],
            },
          },
    ),

  toggleSolo: (lane) =>
    set((s) => {
      const idx = lane === 'lead' ? 4 : (lane as number);
      return { soloed: s.soloed.map((v, i) => (i === idx ? !v : v)) };
    }),

  setLevel: (lane, v) =>
    set((s) =>
      lane === 'lead'
        ? s.song.lead
          ? { song: { ...s.song, lead: { ...s.song.lead, level: clamp(v, 0, 1) } } }
          : {}
        : {
            song: {
              ...s.song,
              lanes: s.song.lanes.map((l, i) =>
                i === lane ? { ...l, level: clamp(v, 0, 1) } : l,
              ) as Song['lanes'],
            },
          },
    ),
}));
