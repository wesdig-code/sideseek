import { ACID, MAGENTA } from '../theme';
import type { LaneRef } from './song-store';

export interface LaneMeta { ref: LaneRef; name: string; inst: string; color: string; }

// 5 lanes en SP1 : 4 drum (ordre kick/clap/hat/bass) + lead.
export const LANES: LaneMeta[] = [
  { ref: 0, name: 'KICK', inst: '909', color: MAGENTA },
  { ref: 1, name: 'CLAP', inst: 'analog', color: ACID },
  { ref: 2, name: 'HATS', inst: 'closed 16e', color: ACID },
  { ref: 3, name: 'BASS', inst: 'sub', color: ACID },
  { ref: 'lead', name: 'LEAD', inst: 'supersaw', color: MAGENTA },
];
