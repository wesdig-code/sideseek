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
      events.push({ role: t.role, trackIndex, velocity: t.velocities[step] ?? 0.8 });
    }
  });
  return events;
}

/** Indices de step où le kick (piste 0) déclenche — pour le sidechain. */
export function kickTriggers(pattern: Pattern): number[] {
  const kick = pattern.tracks[0];
  return kick.steps.map((on, i) => (on ? i : -1)).filter((i) => i >= 0);
}
