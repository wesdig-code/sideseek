import type { Song } from '../../shared/song-schema';
import type { LaneRef } from './song-store';
import { LANES, laneMeterIndex } from './lanes';

// Objet lane (drum/lead/aux) référencé, ou undefined (lead absent).
function laneObj(song: Song, ref: LaneRef) {
  if (typeof ref === 'object') return song.aux[ref.aux];
  if (ref === 'lead') return song.lead ?? undefined;
  return song.lanes[ref];
}

// Texte compact destiné au contexte LLM (pas à l'affichage), miroir de serializeSnapshot (pattern).
export function serializeSongSnapshot(song: Song, soloed: boolean[] = []): string {
  const head =
    `${song.subGenre} · ${song.bpm} BPM · swing ${song.swing.toFixed(2)} · ${song.lengthBars} mesures` +
    (song.loop ? ` · loop ${song.loop.start + 1}–${song.loop.end}` : '');
  const m = song.master;
  const master =
    `master: sidechain ${m.sidechainAmount.toFixed(2)}/rel ${m.sidechainRelease.toFixed(2)} · ` +
    `niveau ${m.level.toFixed(2)} · reverbBus mix ${m.reverbBus.mix.toFixed(2)} · delayBus mix ${m.delayBus.mix.toFixed(2)}`;
  const lines = LANES.map((meta) => {
    const lane = laneObj(song, meta.ref);
    if (!lane) return `  ${meta.slug}: absent`;
    const flags = `${lane.muted ? ' [muté]' : ''}${soloed[laneMeterIndex(meta.ref)] ? ' [solo]' : ''}`;
    const clips = lane.clips.length
      ? lane.clips.map((c) => `${c.startBar + 1}–${c.startBar + c.lengthBars} (${c.lengthBars}m)`).join(', ')
      : 'aucun clip';
    return `  ${meta.slug}${flags} niveau ${lane.level.toFixed(2)} rev ${lane.sends.reverb.toFixed(2)} dly ${lane.sends.delay.toFixed(2)}: ${clips}`;
  });
  return [head, master, ...lines].join('\n');
}
