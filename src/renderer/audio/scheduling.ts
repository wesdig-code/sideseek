import type { Pattern, Role } from '../../shared/schema';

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
}

/** Notes du lead au pas donné (null si pas de lead ou pas vide). */
export function leadEventsAt(pattern: Pattern, step: number): LeadEvent | null {
  const lead = pattern.lead;
  if (!lead) return null;
  const notes = lead.notes[step];
  if (!notes || notes.length === 0) return null;
  return { notes, velocity: lead.velocities[step] ?? 0.8 };
}
