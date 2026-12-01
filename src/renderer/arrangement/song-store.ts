import { create } from 'zustand';
import type { Song, Clip, LeadClip, AuxLane } from '../../shared/song-schema';
import type { FxKind } from '../audio/voices';
import { makeEmptySong, clipFromPattern, makeDefaultAuxClip, makeEmptyDrumClip, makeEmptyLeadClip, makeAuxClip } from '../../shared/song-schema';
import type { Pattern } from '../../shared/schema';
import { laneMeterIndex } from './lanes';

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

// Index solo transient : 0-3 drums, 4 lead, 5-7 aux[0-2]. Doit suivre makeEmptySong (3 aux).
const SOLOED_LENGTH = 4 /* drums */ + 1 /* lead */ + 3 /* aux */;

// Cible d'un clip : 0-3 = lanes drum, 'lead', ou { aux: index }.
export type LaneRef = number | 'lead' | { aux: number };

// Presse-papier de contenu de clip (transient, hors persistance). Copie entre clips de même type.
export type ClipClipboard =
  | { kind: 'steps'; steps: boolean[]; velocities: number[] }
  | { kind: 'lead'; notes: string[][]; velocities: number[] }
  | null;

const isAux = (l: LaneRef): l is { aux: number } => typeof l === 'object' && l !== null;

interface SongState {
  song: Song;
  playheadBar: number;
  selectedClip: { lane: LaneRef; index: number } | null;
  editingClip: { lane: LaneRef; index: number } | null;
  // Signal transient (hors persistance) : dernier bloc inséré par « Envoyer la boucle »
  // → la vue auto-scrolle et fait clignoter ce bloc. `seq` retrigge l'animation/scroll.
  lastAppend: { bar: number; lengthBars: number; seq: number } | null;
  // Requête de seek transiente (hors persistance) : déplace la position du transport audio.
  // `seq` s'incrémente à chaque seek → l'engine (abonné) applique Tone.transport.position. (#30/#31)
  seekRequest: { bar: number; seq: number } | null;
  // Solo transient (hors persistance) : index 0-3 lanes + 4 = lead + 5-7 = aux[0-2].
  soloed: boolean[];
  // Presse-papier transient (hors persistance) : contenu d'un clip copié, collable sur un clip de même type.
  clipClipboard: ClipClipboard;

  reset: () => void;
  loadSong: (s: Song) => void;
  addClipsFromPattern: (pattern: Pattern, atBar: number) => void;
  appendLoopFromPattern: (pattern: Pattern) => void;
  addDefaultClip: (lane: LaneRef, atBar: number) => void;
  drawClip: (lane: LaneRef, startBar: number, lengthBars: number) => void;
  splitClip: (lane: LaneRef, index: number, atBar: number) => void;
  moveClip: (lane: LaneRef, index: number, toBar: number) => void;
  resizeClip: (lane: LaneRef, index: number, newStartBar: number, newLengthBars: number) => void;
  deleteClip: (lane: LaneRef, index: number) => void;
  duplicateClip: (lane: LaneRef, index: number) => void;
  setClipStep: (lane: LaneRef, index: number, step: number, on: boolean) => void;
  setClipVelocity: (lane: LaneRef, index: number, step: number, v: number) => void;
  clearClip: (lane: LaneRef, index: number) => void;
  fillClipEveryN: (lane: LaneRef, index: number, n: number) => void;
  copyClip: (lane: LaneRef, index: number) => void;
  pasteClip: (lane: LaneRef, index: number) => void;
  setClipNote: (lane: LaneRef, index: number, step: number, pitch: string, on: boolean) => void;
  setClipChord: (lane: LaneRef, index: number, chord: string[]) => void;
  setClipFxKind: (lane: LaneRef, index: number, fxKind: FxKind) => void;
  selectClip: (lane: LaneRef, index: number) => void;
  openClipEditor: (lane: LaneRef, index: number) => void;
  closeClipEditor: () => void;
  setPlayheadBar: (bar: number) => void;
  seek: (bar: number) => void;
  setLoop: (loop: Song['loop']) => void;
  toggleMute: (lane: LaneRef) => void;
  toggleSolo: (lane: LaneRef) => void;
  setMute: (lane: LaneRef, on: boolean) => void;
  setSolo: (lane: LaneRef, on: boolean) => void;
  setLevel: (lane: LaneRef, v: number) => void;
  setBpm: (v: number) => void;
  setLaneSend: (lane: LaneRef, bus: 'reverb' | 'delay', v: number) => void;
  patchMaster: (patch: Partial<Pick<Song['master'], 'sidechainAmount' | 'sidechainRelease' | 'level'>>) => void;
  patchReverbBus: (patch: Partial<Song['master']['reverbBus']>) => void;
  patchDelayBus: (patch: Partial<Song['master']['delayBus']>) => void;
}

// Clips d'une lane (drum, lead, ou aux), lecture seule.
export function readClips(song: Song, lane: LaneRef): { startBar: number; lengthBars: number }[] {
  if (isAux(lane)) return song.aux[lane.aux]?.clips ?? [];
  return lane === 'lead' ? (song.lead?.clips ?? []) : song.lanes[lane as number].clips;
}

// Réécrit immutablement le tableau de clips d'une lane.
function writeClips(song: Song, lane: LaneRef, clips: { startBar: number; lengthBars: number }[]): Song {
  if (isAux(lane)) {
    return { ...song, aux: song.aux.map((l, i) => (i === lane.aux ? { ...l, clips: clips as typeof l.clips } : l)) as Song['aux'] };
  }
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

const STEPS_PER_BAR = 16;
// Plafond de longueur d'un morceau (cf. SongSchema.lengthBars max 64).
const MAX_SONG_BARS = 64;

// Mesure de fin du morceau = dernière frontière occupée par un clip, toutes lanes confondues
// (drums + lead + aux). 0 si le morceau est vide. Sert au placement « à la suite ».
function songEndBar(song: Song): number {
  const ends: number[] = [];
  const push = (clips: { startBar: number; lengthBars: number }[]) =>
    clips.forEach((c) => ends.push(c.startBar + c.lengthBars));
  song.lanes.forEach((l) => push(l.clips));
  if (song.lead) push(song.lead.clips);
  song.aux.forEach((l) => push(l.clips));
  return ends.length ? Math.max(...ends) : 0;
}

// Redimensionne un clip à [newStartBar, newStartBar+newLen) en gardant son contenu ANCRÉ à sa
// position absolue : un pas/une note conserve sa place sur la timeline. Rétrécir tronque ;
// agrandir RÉPÈTE le motif d'origine en boucle (accès modulo sur la longueur d'origine) plutôt
// que de compléter de vide — #33. Pad (accord) / fx (fxKind) : seule la durée change.
function resizeClipContent(
  clip: { startBar: number; lengthBars: number; steps?: boolean[]; velocities?: number[]; notes?: string[][] },
  newStartBar: number,
  newLen: number,
): unknown {
  const base = { ...clip, startBar: newStartBar, lengthBars: newLen };
  const n = newLen * STEPS_PER_BAR;
  const shift = (newStartBar - clip.startBar) * STEPS_PER_BAR; // index ancien = index nouveau + shift
  // Index source bouclé : ramène (j + shift) dans [0, len) → la région d'origine reste ancrée
  // (identité tant que j + shift ∈ [0, len)) et l'espace ajouté répète le motif cycliquement.
  const wrap = (j: number, len: number) => ((((j + shift) % len) + len) % len);
  if (clip.steps) {
    const len = clip.steps.length;
    return {
      ...base,
      steps: Array.from({ length: n }, (_, j) => clip.steps![wrap(j, len)]),
      velocities: Array.from({ length: n }, (_, j) => clip.velocities![wrap(j, len)]),
    };
  }
  if (clip.notes) {
    const len = clip.notes.length;
    return {
      ...base,
      notes: Array.from({ length: n }, (_, j) => clip.notes![wrap(j, len)]),
      velocities: Array.from({ length: n }, (_, j) => clip.velocities![wrap(j, len)]),
    };
  }
  return base; // pad (chord) / fx (fxKind) : contenu inchangé, seule la durée varie
}

// Sépare le contenu d'un clip à la frontière de mesure `atBar` en deux clips adjacents.
function splitClipContent(
  clip: { startBar: number; lengthBars: number; steps?: boolean[]; velocities?: number[]; notes?: string[][]; chord?: string[]; fxKind?: string },
  atBar: number,
): [unknown, unknown] {
  const leftLen = atBar - clip.startBar;
  const rightLen = clip.startBar + clip.lengthBars - atBar;
  const cut = leftLen * STEPS_PER_BAR;
  const baseL = { ...clip, startBar: clip.startBar, lengthBars: leftLen };
  const baseR = { ...clip, startBar: atBar, lengthBars: rightLen };
  if (clip.steps) {
    return [
      { ...baseL, steps: clip.steps.slice(0, cut), velocities: clip.velocities!.slice(0, cut) },
      { ...baseR, steps: clip.steps.slice(cut), velocities: clip.velocities!.slice(cut) },
    ];
  }
  if (clip.notes) {
    return [
      { ...baseL, notes: clip.notes.slice(0, cut), velocities: clip.velocities!.slice(0, cut) },
      { ...baseR, notes: clip.notes.slice(cut), velocities: clip.velocities!.slice(cut) },
    ];
  }
  return [baseL, baseR]; // pad (chord) / fx (fxKind) : dupliqués (champs copiés par le spread)
}

export const useSongStore = create<SongState>((set) => ({
  song: makeEmptySong(),
  playheadBar: 0,
  selectedClip: null,
  editingClip: null,
  lastAppend: null,
  seekRequest: null,
  soloed: Array(SOLOED_LENGTH).fill(false),
  clipClipboard: null,

  reset: () =>
    set({
      song: makeEmptySong(),
      playheadBar: 0,
      selectedClip: null,
      editingClip: null,
      lastAppend: null,
      seekRequest: null,
      soloed: Array(SOLOED_LENGTH).fill(false),
      clipClipboard: null,
    }),

  loadSong: (s) =>
    set({ song: s, playheadBar: 0, selectedClip: null, editingClip: null, lastAppend: null, seekRequest: null, soloed: Array(SOLOED_LENGTH).fill(false), clipClipboard: null }),

  addClipsFromPattern: (pattern, atBar) =>
    set((s) => {
      // atBar peut être fractionnaire (le playhead est une position sous-mesure) :
      // on snappe à la mesure pour garantir un startBar entier (cf. #19).
      const { lanes, lead } = clipFromPattern(pattern, Math.floor(atBar));
      let song = s.song;
      lanes.forEach((clip, i) => {
        if (overlaps(song.lanes[i].clips, clip.startBar, clip.lengthBars, -1)) return;
        song = writeClips(song, i, [...song.lanes[i].clips, clip]);
        song = { ...song, lanes: song.lanes.map((lane, index) => index === i ? { ...lane, sample: pattern.tracks[i].sample ?? null } : lane) as Song['lanes'] };
      });
      if (lead && song.lead && !overlaps(song.lead.clips, lead.startBar, lead.lengthBars, -1)) {
        // Ajoute le clip lead ET reporte le mode Tenue (legato) du pattern sur le lead du song (#34).
        const legato = pattern.lead?.legato ?? song.lead.legato;
        song = { ...song, lead: { ...song.lead, legato, clips: [...song.lead.clips, lead] } };
      }
      return { song };
    }),

  // « Envoyer la boucle » : pose la boucle courante À LA SUITE (après le dernier clip,
  // toutes lanes confondues) plutôt qu'au playhead — placement prévisible, indépendant du
  // playhead qui dérive en lecture (cf. #25). Étend le morceau si besoin (cap 64), sélectionne
  // le nouveau clip kick et publie `lastAppend` pour l'auto-scroll + surbrillance côté UI.
  appendLoopFromPattern: (pattern) =>
    set((s) => {
      const startBar = songEndBar(s.song);
      const len = pattern.numSteps / STEPS_PER_BAR;
      if (startBar + len > MAX_SONG_BARS) return {}; // morceau plein → aucun clip ajouté
      const lengthBars = Math.max(s.song.lengthBars, startBar + len);
      const { lanes, lead } = clipFromPattern(pattern, startBar);
      let song: Song = { ...s.song, lengthBars };
      lanes.forEach((clip, i) => {
        song = writeClips(song, i, [...song.lanes[i].clips, clip]);
        song = { ...song, lanes: song.lanes.map((lane, index) => index === i ? { ...lane, sample: pattern.tracks[i].sample ?? null } : lane) as Song['lanes'] };
      });
      if (lead && song.lead) {
        // Ajoute le clip lead ET reporte le mode Tenue (legato) du pattern sur le lead du song (#34).
        const legato = pattern.lead?.legato ?? song.lead.legato;
        song = { ...song, lead: { ...song.lead, legato, clips: [...song.lead.clips, lead] } };
      }
      const newKickIndex = song.lanes[0].clips.length - 1;
      return {
        song,
        selectedClip: { lane: 0, index: newKickIndex },
        lastAppend: { bar: startBar, lengthBars: len, seq: (s.lastAppend?.seq ?? 0) + 1 },
      };
    }),

  addDefaultClip: (lane, atBar) =>
    set((s) => {
      // double-clic sur une zone vide : crée un clip par défaut sur N'IMPORTE quelle lane (#32).
      // Aux → clip type (rumble 4-on-floor / pad accord / fx riser, fx = 2 mesures) ; drum/lead → clip vide 1 mesure.
      const auxKind = isAux(lane) ? s.song.aux[lane.aux]?.kind : undefined;
      if (isAux(lane) && !auxKind) return {}; // lane aux absente (song partiel) → no-op
      if (lane === 'lead' && !s.song.lead) return {}; // pas de lead → no-op
      const len = auxKind === 'fx' ? 2 : 1;
      const bar = clamp(Math.round(atBar), 0, s.song.lengthBars - len);
      const clips = readClips(s.song, lane);
      if (overlaps(clips, bar, len, -1)) return {};
      const clip = isAux(lane)
        ? makeDefaultAuxClip(auxKind!, bar, s.song)
        : lane === 'lead'
          ? makeEmptyLeadClip(bar, len)
          : makeEmptyDrumClip(bar, len);
      return { song: writeClips(s.song, lane, [...clips, clip] as typeof clips) };
    }),

  drawClip: (lane, startBar, lengthBars) =>
    set((s) => {
      const len = Math.max(1, Math.round(lengthBars));
      const start = clamp(Math.round(startBar), 0, s.song.lengthBars - len);
      const clips = readClips(s.song, lane);
      if (overlaps(clips, start, len, -1)) return {};
      let clip: unknown;
      if (isAux(lane)) {
        const k = s.song.aux[lane.aux]?.kind;
        if (!k) return {};
        clip = makeAuxClip(k, start, len, s.song);
      } else if (lane === 'lead') {
        if (!s.song.lead) return {};
        clip = makeEmptyLeadClip(start, len);
      } else {
        clip = makeEmptyDrumClip(start, len);
      }
      return { song: writeClips(s.song, lane, [...clips, clip] as typeof clips) };
    }),

  splitClip: (lane, index, atBar) =>
    set((s) => {
      const clips = readClips(s.song, lane);
      const clip = clips[index] as Parameters<typeof splitClipContent>[0] | undefined;
      if (!clip) return {};
      const cut = Math.round(atBar);
      if (cut <= clip.startBar || cut >= clip.startBar + clip.lengthBars) return {};
      const [left, right] = splitClipContent(clip, cut);
      const next = clips.flatMap((c, i) => (i === index ? [left, right] : [c]));
      return { song: writeClips(s.song, lane, next as typeof clips), selectedClip: null, editingClip: null };
    }),

  moveClip: (lane, index, toBar) =>
    set((s) => {
      const clips = readClips(s.song, lane);
      const clip = clips[index];
      if (!clip) return {};
      const snapped = clamp(Math.round(toBar), 0, s.song.lengthBars - clip.lengthBars);
      if (overlaps(clips, snapped, clip.lengthBars, index)) return {}; // chevauchement → no-op
      const next = clips.map((c, i) => (i === index ? { ...c, startBar: snapped } : c));
      return { song: writeClips(s.song, lane, next) };
    }),

  resizeClip: (lane, index, newStartBar, newLengthBars) =>
    set((s) => {
      const clips = readClips(s.song, lane);
      const clip = clips[index];
      if (!clip) return {};
      const len = Math.max(1, Math.round(newLengthBars)); // longueur minimale 1 mesure
      const start = clamp(Math.round(newStartBar), 0, s.song.lengthBars - len); // dans le morceau
      if (start === clip.startBar && len === clip.lengthBars) return {}; // pas de changement
      if (overlaps(clips, start, len, index)) return {}; // anti-chevauchement (comme moveClip)
      const resized = resizeClipContent(clip as Parameters<typeof resizeClipContent>[0], start, len);
      const next = clips.map((c, i) => (i === index ? resized : c)) as typeof clips;
      return { song: writeClips(s.song, lane, next) };
    }),

  deleteClip: (lane, index) =>
    set((s) => ({
      song: writeClips(
        s.song,
        lane,
        readClips(s.song, lane).filter((_, i) => i !== index),
      ),
      selectedClip: null,
      editingClip: null,
    })),

  duplicateClip: (lane, index) =>
    set((s) => {
      const clips = readClips(s.song, lane);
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

  setClipStep: (lane, index, step, on) =>
    set((s) => {
      const clips = readClips(s.song, lane);
      const clip = clips[index] as { steps?: boolean[] } | undefined;
      if (!clip?.steps || step < 0 || step >= clip.steps.length) return {};
      const steps = clip.steps.map((v, i) => (i === step ? on : v));
      const next = clips.map((c, i) => (i === index ? { ...c, steps } : c));
      return { song: writeClips(s.song, lane, next as typeof clips) };
    }),

  setClipVelocity: (lane, index, step, v) =>
    set((s) => {
      const clips = readClips(s.song, lane);
      const clip = clips[index] as { velocities?: number[] } | undefined;
      if (!clip?.velocities || step < 0 || step >= clip.velocities.length) return {};
      const velocities = clip.velocities.map((x, i) => (i === step ? clamp(v, 0, 1) : x));
      const next = clips.map((c, i) => (i === index ? { ...c, velocities } : c));
      return { song: writeClips(s.song, lane, next as typeof clips) };
    }),

  clearClip: (lane, index) =>
    set((s) => {
      const clips = readClips(s.song, lane);
      const clip = clips[index] as { steps?: boolean[]; notes?: string[][] } | undefined;
      if (!clip) return {};
      let patch: object | null = null;
      if (clip.steps) patch = { steps: clip.steps.map(() => false) };
      else if (clip.notes) patch = { notes: clip.notes.map(() => [] as string[]) };
      if (!patch) return {}; // pad/fx : rien à vider
      const next = clips.map((c, i) => (i === index ? { ...c, ...patch } : c));
      return { song: writeClips(s.song, lane, next as typeof clips) };
    }),

  fillClipEveryN: (lane, index, n) =>
    set((s) => {
      if (n < 1) return {};
      const clips = readClips(s.song, lane);
      const clip = clips[index] as { steps?: boolean[] } | undefined;
      if (!clip?.steps) return {}; // lead/pad/fx : pas de steps à remplir
      const steps = clip.steps.map((_, i) => i % n === 0);
      const next = clips.map((c, i) => (i === index ? { ...c, steps } : c));
      return { song: writeClips(s.song, lane, next as typeof clips) };
    }),

  copyClip: (lane, index) =>
    set((s) => {
      const clip = readClips(s.song, lane)[index] as
        | { steps?: boolean[]; notes?: string[][]; velocities?: number[] }
        | undefined;
      if (!clip?.velocities) return {}; // pad/fx : rien à copier
      if (clip.steps) return { clipClipboard: { kind: 'steps', steps: [...clip.steps], velocities: [...clip.velocities] } };
      if (clip.notes) return { clipClipboard: { kind: 'lead', notes: clip.notes.map((c) => [...c]), velocities: [...clip.velocities] } };
      return {};
    }),

  pasteClip: (lane, index) =>
    set((s) => {
      const cb = s.clipClipboard;
      if (!cb) return {};
      const clips = readClips(s.song, lane);
      const clip = clips[index] as { steps?: boolean[]; notes?: string[][]; velocities?: number[] } | undefined;
      if (!clip?.velocities) return {};
      let patch: object | null = null;
      if (cb.kind === 'steps' && clip.steps && clip.steps.length === cb.steps.length) {
        patch = { steps: [...cb.steps], velocities: [...cb.velocities] };
      } else if (cb.kind === 'lead' && clip.notes && clip.notes.length === cb.notes.length) {
        patch = { notes: cb.notes.map((c) => [...c]), velocities: [...cb.velocities] };
      }
      if (!patch) return {}; // type incompatible ou longueur ≠
      const next = clips.map((c, i) => (i === index ? { ...c, ...patch } : c));
      return { song: writeClips(s.song, lane, next as typeof clips) };
    }),

  setClipNote: (lane, index, step, pitch, on) =>
    set((s) => {
      const clips = readClips(s.song, lane);
      const clip = clips[index] as { notes?: string[][] } | undefined;
      if (!clip?.notes || step < 0 || step >= clip.notes.length) return {};
      const cell = clip.notes[step] ?? [];
      const nextCell = on ? (cell.includes(pitch) ? cell : [...cell, pitch]) : cell.filter((p) => p !== pitch);
      const notes = clip.notes.map((c, i) => (i === step ? nextCell : c));
      const next = clips.map((c, i) => (i === index ? { ...c, notes } : c));
      return { song: writeClips(s.song, lane, next as typeof clips) };
    }),

  setClipChord: (lane, index, chord) =>
    set((s) => {
      const clips = readClips(s.song, lane);
      if (!clips[index]) return {};
      const next = clips.map((c, i) => (i === index ? { ...c, chord } : c));
      return { song: writeClips(s.song, lane, next as typeof clips) };
    }),

  setClipFxKind: (lane, index, fxKind) =>
    set((s) => {
      const clips = readClips(s.song, lane);
      if (!clips[index]) return {};
      const next = clips.map((c, i) => (i === index ? { ...c, fxKind } : c));
      return { song: writeClips(s.song, lane, next as typeof clips) };
    }),

  selectClip: (lane, index) => set({ selectedClip: { lane, index } }),
  openClipEditor: (lane, index) => set({ editingClip: { lane, index }, selectedClip: { lane, index } }),
  closeClipEditor: () => set({ editingClip: null }),
  setPlayheadBar: (bar) => set({ playheadBar: bar }),
  // Déplace le playhead VISUEL et publie une requête de seek que l'engine applique au transport
  // audio (Tone.position) → le prochain Play repart de là, sans désynchro visuel/audio (#30/#31).
  seek: (bar) =>
    set((s) => {
      const target = clamp(bar, 0, s.song.lengthBars);
      return { playheadBar: target, seekRequest: { bar: target, seq: (s.seekRequest?.seq ?? 0) + 1 } };
    }),
  setLoop: (loop) => set((s) => ({ song: { ...s.song, loop } })),

  toggleMute: (lane) =>
    set((s) => {
      if (isAux(lane)) {
        return {
          song: {
            ...s.song,
            aux: s.song.aux.map((l, i) => (i === lane.aux ? { ...l, muted: !l.muted } as AuxLane : l)),
          },
        };
      }
      if (lane === 'lead') {
        return s.song.lead
          ? { song: { ...s.song, lead: { ...s.song.lead, muted: !s.song.lead.muted } } }
          : {};
      }
      return {
        song: {
          ...s.song,
          lanes: s.song.lanes.map((l, i) =>
            i === lane ? { ...l, muted: !l.muted } : l,
          ) as Song['lanes'],
        },
      };
    }),

  toggleSolo: (lane) =>
    set((s) => {
      const idx = laneMeterIndex(lane);
      if (idx < 0 || idx >= s.soloed.length) return {};
      return { soloed: s.soloed.map((v, i) => (i === idx ? !v : v)) };
    }),

  setMute: (lane, on) =>
    set((s) => {
      if (isAux(lane)) {
        return {
          song: {
            ...s.song,
            aux: s.song.aux.map((l, i) => (i === lane.aux ? ({ ...l, muted: on } as AuxLane) : l)),
          },
        };
      }
      if (lane === 'lead') {
        return s.song.lead ? { song: { ...s.song, lead: { ...s.song.lead, muted: on } } } : {};
      }
      return {
        song: {
          ...s.song,
          lanes: s.song.lanes.map((l, i) => (i === lane ? { ...l, muted: on } : l)) as Song['lanes'],
        },
      };
    }),

  setSolo: (lane, on) =>
    set((s) => {
      const idx = laneMeterIndex(lane);
      if (idx < 0 || idx >= s.soloed.length) return {};
      return { soloed: s.soloed.map((v, i) => (i === idx ? on : v)) };
    }),

  setLevel: (lane, v) =>
    set((s) => {
      if (isAux(lane)) {
        return {
          song: {
            ...s.song,
            aux: s.song.aux.map((l, i) =>
              i === lane.aux ? { ...l, level: clamp(v, 0, 1) } as AuxLane : l,
            ),
          },
        };
      }
      if (lane === 'lead') {
        return s.song.lead
          ? { song: { ...s.song, lead: { ...s.song.lead, level: clamp(v, 0, 1) } } }
          : {};
      }
      return {
        song: {
          ...s.song,
          lanes: s.song.lanes.map((l, i) =>
            i === lane ? { ...l, level: clamp(v, 0, 1) } : l,
          ) as Song['lanes'],
        },
      };
    }),

  setBpm: (v) => set((s) => ({ song: { ...s.song, bpm: clamp(Math.round(v), 60, 250) } })),

  setLaneSend: (lane, bus, v) =>
    set((s) => {
      const val = clamp(v, 0, 1);
      if (isAux(lane)) {
        return { song: { ...s.song, aux: s.song.aux.map((l, i) => (i === lane.aux ? { ...l, sends: { ...l.sends, [bus]: val } } as AuxLane : l)) } };
      }
      if (lane === 'lead') {
        return s.song.lead ? { song: { ...s.song, lead: { ...s.song.lead, sends: { ...s.song.lead.sends, [bus]: val } } } } : {};
      }
      return { song: { ...s.song, lanes: s.song.lanes.map((l, i) => (i === lane ? { ...l, sends: { ...l.sends, [bus]: val } } : l)) as Song['lanes'] } };
    }),

  patchMaster: (patch) => set((s) => ({ song: { ...s.song, master: { ...s.song.master, ...patch } } })),
  patchReverbBus: (patch) => set((s) => ({ song: { ...s.song, master: { ...s.song.master, reverbBus: { ...s.song.master.reverbBus, ...patch } } } })),
  patchDelayBus: (patch) => set((s) => ({ song: { ...s.song, master: { ...s.song.master, delayBus: { ...s.song.master.delayBus, ...patch } } } })),
}));
