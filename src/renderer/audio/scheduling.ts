import type { Pattern, Role } from '../../shared/schema';
import { STEPS_PER_BAR } from '../../shared/schema';
import type { Song, Clip, LeadClip, AuxLane, RumbleClip, PadClip, FxClip } from '../../shared/song-schema';
import type { FxKind } from './voices';

export interface StepEvent {
  role: Role;
  trackIndex: number;
  velocity: number;
}

/** Pistes actives (step allumé) à l'index donné, avec leur vélocité. */
export function stepEvents(pattern: Pattern, step: number): StepEvent[] {
  const events: StepEvent[] = [];
  pattern.tracks.forEach((t, trackIndex) => {
    if (t.steps[step]) {
      // fallback défensif : ne devrait pas arriver sur un pattern valide (longueurs garanties par Zod)
      events.push({ role: t.role, trackIndex, velocity: t.velocities[step] ?? 0.8 });
    }
  });
  return events;
}

/** Indices de step où le kick déclenche — pour le sidechain. */
export function kickTriggers(pattern: Pattern): number[] {
  // Cherche la piste par rôle ; fallback positionnel sur tracks[0] si aucune piste 'kick'.
  const kick = pattern.tracks.find((t) => t.role === 'kick') ?? pattern.tracks[0];
  return kick.steps.map((on, i) => (on ? i : -1)).filter((i) => i >= 0);
}

export interface LeadEvent {
  notes: string[];
  velocity: number;
  durationSteps?: number; // défini ssi lead.legato
}

/**
 * Nombre de pas pendant lesquels l'accord posé à `step` est tenu en legato :
 * distance jusqu'au prochain pas porteur de notes, en bouclant sur la mesure.
 * Accord seul → toute la mesure. Pas sans notes → 0.
 */
export function legatoDurationSteps(notes: string[][], step: number, numSteps: number): number {
  if (!notes[step] || notes[step].length === 0) return 0;
  for (let d = 1; d <= numSteps; d++) {
    const next = (step + d) % numSteps;
    if (notes[next] && notes[next].length > 0) return d;
  }
  return numSteps;
}

/** Notes du lead au pas donné (null si pas de lead ou pas vide). */
export function leadEventsAt(pattern: Pattern, step: number): LeadEvent | null {
  const lead = pattern.lead;
  if (!lead) return null;
  const notes = lead.notes[step];
  if (!notes || notes.length === 0) return null;
  const ev: LeadEvent = { notes, velocity: lead.velocities[step] ?? 0.8 };
  if (lead.legato) ev.durationSteps = legatoDurationSteps(lead.notes, step, pattern.numSteps);
  return ev;
}

// Clip d'une voix couvrant la mesure `bar` (clips supposés non chevauchants).
function clipAtBar<T extends { startBar: number; lengthBars: number }>(clips: T[], bar: number): T | undefined {
  return clips.find((c) => bar >= c.startBar && bar < c.startBar + c.lengthBars);
}

// Index de pas DANS le clip pour un pas absolu de la timeline.
function localStep(clip: { startBar: number }, absStep: number): number {
  return absStep - clip.startBar * STEPS_PER_BAR;
}

export function songStepEvents(song: Song, absStep: number): StepEvent[] {
  const bar = Math.floor(absStep / STEPS_PER_BAR);
  const events: StepEvent[] = [];
  song.lanes.forEach((lane, trackIndex) => {
    const clip = clipAtBar<Clip>(lane.clips, bar);
    if (!clip) return;
    const i = localStep(clip, absStep);
    if (clip.steps[i]) events.push({ role: lane.role, trackIndex, velocity: clip.velocities[i] ?? 0.8 });
  });
  return events;
}

export function songLeadEventAt(song: Song, absStep: number): LeadEvent | null {
  const lead = song.lead;
  if (!lead) return null;
  const bar = Math.floor(absStep / STEPS_PER_BAR);
  const clip = clipAtBar<LeadClip>(lead.clips, bar);
  if (!clip) return null;
  const i = localStep(clip, absStep);
  const notes = clip.notes[i];
  if (!notes || notes.length === 0) return null;
  const ev: LeadEvent = { notes, velocity: clip.velocities[i] ?? 0.8 };
  // Mode Tenue (legato) du lead, comme en sandbox : tenue de l'accord jusqu'au prochain
  // pas porteur de notes À L'INTÉRIEUR du clip (le dernier accord se boucle sur la longueur
  // du clip). Legato inter-clip hors scope (un clip suivant déclenche sa propre note). (#34)
  if (lead.legato) ev.durationSteps = legatoDurationSteps(clip.notes, i, clip.notes.length);
  return ev;
}

export interface AuxStepEvent { auxIndex: number; velocity: number; }

/** Lanes aux 'rumble' actives (pas allumé) au pas absolu donné. */
export function songAuxStepEvents(song: Song, absStep: number): AuxStepEvent[] {
  const bar = Math.floor(absStep / STEPS_PER_BAR);
  const events: AuxStepEvent[] = [];
  song.aux.forEach((lane, auxIndex) => {
    if (lane.kind !== 'rumble') return;
    const clip = clipAtBar<RumbleClip>(lane.clips as RumbleClip[], bar);
    if (!clip) return;
    const i = localStep(clip, absStep);
    if (clip.steps[i]) events.push({ auxIndex, velocity: clip.velocities[i] ?? 0.8 });
  });
  return events;
}

export type AuxClipStart =
  | { kind: 'pad'; notes: string[]; lengthSteps: number }
  | { kind: 'fx'; fxKind: FxKind; lengthSteps: number };

/**
 * Pour une lane aux 'pad' ou 'fx', retourne l'amorce si `absStep` est le PREMIER pas
 * d'un clip (déclenchement unique : accord tenu / one-shot), sinon null.
 */
export function songAuxClipStart(song: Song, auxIndex: number, absStep: number): AuxClipStart | null {
  const lane = song.aux[auxIndex] as AuxLane | undefined;
  if (!lane) return null;
  const bar = Math.floor(absStep / STEPS_PER_BAR);
  if (absStep % STEPS_PER_BAR !== 0) return null; // les clips démarrent sur une frontière de mesure
  if (lane.kind === 'pad') {
    const clip = (lane.clips as PadClip[]).find((c) => c.startBar === bar);
    if (!clip) return null;
    return { kind: 'pad', notes: clip.chord, lengthSteps: clip.lengthBars * STEPS_PER_BAR };
  }
  if (lane.kind === 'fx') {
    const clip = (lane.clips as FxClip[]).find((c) => c.startBar === bar);
    if (!clip) return null;
    return { kind: 'fx', fxKind: clip.fxKind, lengthSteps: clip.lengthBars * STEPS_PER_BAR };
  }
  return null;
}
