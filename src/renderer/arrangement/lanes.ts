import { ACID, MAGENTA, AMBER } from '../theme';
import type { LaneRef } from './song-store';
import type { LaneSlug } from '../../shared/song-schema';

export interface LaneMeta { ref: LaneRef; slug: LaneSlug; name: string; inst: string; color: string; }

/**
 * Index d'une lane dans les tableaux indexés par piste (solo, niveaux de metering) :
 * drums 0-3, lead 4, aux 5-7. Même convention que `engine.getLevels().lanes`.
 */
export function laneMeterIndex(ref: LaneRef): number {
  if (typeof ref === 'object') return 5 + ref.aux;
  if (ref === 'lead') return 4;
  return ref;
}

// 8 lanes dans l'ordre de la maquette (Écran 7 - Timeline). Les drums/lead pointent le
// tuple/lead du Song ; rumble/pad/fx pointent song.aux par index. `slug` = nom lisible pour le tuteur.
export const LANES: LaneMeta[] = [
  { ref: 0,           slug: 'kick',     name: 'KICK',       inst: '909 distordu', color: MAGENTA },
  { ref: 3,           slug: 'sub_bass', name: 'SUB BASS',   inst: 'sub 150',      color: ACID    },
  { ref: { aux: 0 },  slug: 'rumble',   name: 'RUMBLE',     inst: 'kick tail',    color: ACID    },
  { ref: 1,           slug: 'clap',     name: 'CLAP',       inst: 'analog',       color: ACID    },
  { ref: 2,           slug: 'hats',     name: 'HATS',       inst: 'closed 16e',   color: ACID    },
  { ref: 'lead',      slug: 'lead',     name: 'ACID LEAD',  inst: 'TB-303',       color: MAGENTA },
  { ref: { aux: 1 },  slug: 'pad',      name: 'ATMOS PAD',  inst: 'reverb pad',   color: AMBER   },
  { ref: { aux: 2 },  slug: 'fx',       name: 'FX / RISER', inst: 'uplifters',    color: AMBER   },
];
