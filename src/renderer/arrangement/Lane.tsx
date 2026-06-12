import React from 'react';
import { useSongStore } from './song-store';
import type { LaneRef } from './song-store';
import { Clip } from './Clip';
import { leadClipHeights } from './clip-wave';
import { LANES } from './lanes';
import { BAR_W, ROW_H } from './constants';

// Démarre un drag horizontal de clip : commit du nouveau startBar au mouseup (snap + anti-overlap dans le store).
function startClipDrag(lane: LaneRef, index: number, startBar: number, e: React.MouseEvent) {
  const startX = e.clientX;
  const onMove = (_ev: MouseEvent) => {
    /* aperçu visuel non requis en SP1 ; le déplacement est commité au relâchement */
  };
  const onUp = (ev: MouseEvent) => {
    const deltaBars = Math.round((ev.clientX - startX) / BAR_W);
    if (deltaBars !== 0) useSongStore.getState().moveClip(lane, index, startBar + deltaBars);
    window.removeEventListener('mousemove', onMove);
    window.removeEventListener('mouseup', onUp);
  };
  window.addEventListener('mousemove', onMove);
  window.addEventListener('mouseup', onUp);
}

// Une piste posée sur la timeline : lignes de mesure + surbrillance loop + clips.
export function Lane({ meta }: { meta: (typeof LANES)[number] }) {
  const { ref, color } = meta;
  const bars = useSongStore((s) => s.song.lengthBars);
  const loop = useSongStore((s) => s.song.loop);
  const lanes = useSongStore((s) => s.song.lanes);
  const lead = useSongStore((s) => s.song.lead);
  const selected = useSongStore((s) => s.selectedClip);
  const selectClip = useSongStore((s) => s.selectClip);

  // TODO(SP2 Task 7): aux lanes rendered separately; ref here is always number | 'lead'
  const center = ref === 3 || ref === 'lead';

  return (
    <div className="relative border-b border-edge" style={{ height: ROW_H }}>
      {Array.from({ length: bars }).map((_, b) => (
        <div
          key={b}
          className="absolute top-0 bottom-0 border-r"
          style={{ left: (b + 1) * BAR_W, width: 0, borderColor: (b + 1) % 4 === 0 ? '#2a2a3a' : '#1a1a26' }}
        ></div>
      ))}
      {loop && (
        <div
          className="absolute top-0 bottom-0 bg-acid/[0.035]"
          style={{ left: loop.start * BAR_W, width: (loop.end - loop.start) * BAR_W }}
        ></div>
      )}
      {ref === 'lead'
        ? (lead?.clips ?? []).map((c, i) => (
            <Clip
              key={i}
              clip={c}
              color={color}
              center
              label={`${c.lengthBars}m`}
              heights={leadClipHeights(c.notes, c.velocities)}
              selected={selected?.lane === 'lead' && selected.index === i}
              onMouseDown={(e) => {
                selectClip('lead', i);
                startClipDrag('lead', i, c.startBar, e);
              }}
            />
          ))
        : typeof ref === 'number' ? lanes[ref].clips.map((c, i) => ( // TODO(SP2 Task 7): aux lane rendering
            <Clip
              key={i}
              clip={c}
              color={color}
              center={center}
              label={`${c.lengthBars}m`}
              selected={selected?.lane === ref && selected.index === i}
              onMouseDown={(e) => {
                selectClip(ref, i);
                startClipDrag(ref, i, c.startBar, e);
              }}
            />
          )) : null}
    </div>
  );
}
