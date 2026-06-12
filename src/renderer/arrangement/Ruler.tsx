import React from 'react';
import { useSongStore } from './song-store';
import { RULER_H } from './constants';
import { useBarW, currentBarW } from './useBarW';
import { snapToGrid } from './snap';

// Règle des mesures / temps. Largeur = barW * lengthBars. Surbrillance de la région bouclée.
export function Ruler() {
  const bars = useSongStore((s) => s.song.lengthBars);
  const loop = useSongStore((s) => s.song.loop);
  const setLoop = useSongStore((s) => s.setLoop);
  const barW = useBarW();

  const onMouseDown = (e: React.MouseEvent) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const barAt = (clientX: number) => snapToGrid((clientX - rect.left) / currentBarW(), 1);
    const startBar = barAt(e.clientX);
    let moved = false;
    const onMove = (ev: MouseEvent) => {
      moved = true;
      const cur = barAt(ev.clientX);
      const start = Math.max(0, Math.min(startBar, cur));
      const end = Math.min(bars, Math.max(startBar, cur));
      if (end > start) setLoop({ start, end });
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      if (!moved) setLoop(null);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  return (
    <div
      className="sticky top-0 z-30 bg-surface border-b border-edge cursor-ew-resize"
      style={{ height: RULER_H, width: barW * bars }}
      onMouseDown={onMouseDown}
    >
      {loop && (
        <div
          className="absolute top-0 bottom-0 bg-acid/10 border-x border-acid/40"
          style={{ left: loop.start * barW, width: (loop.end - loop.start) * barW }}
        >
          <div className="absolute -top-px left-0 right-0 h-[3px] bg-acid"></div>
        </div>
      )}
      {Array.from({ length: bars }).map((_, b) => (
        <div
          key={b}
          className="absolute top-0 bottom-0 border-r border-edge/70 flex flex-col justify-between py-1.5 pl-1.5"
          style={{ left: b * barW, width: barW }}
        >
          <span
            className={
              'font-mono text-[10px] tabular-nums ' +
              (loop && b >= loop.start && b < loop.end ? 'text-acid' : 'text-muted/70')
            }
          >
            {b + 1}
          </span>
          <div className="flex items-end gap-0 h-1.5">
            {[0, 1, 2, 3].map((beat) => (
              <div
                key={beat}
                className="flex-1 border-l"
                style={{ borderColor: beat === 0 ? '#3a3a52' : '#23232f', height: beat === 0 ? '6px' : '3px', alignSelf: 'flex-end' }}
              ></div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
