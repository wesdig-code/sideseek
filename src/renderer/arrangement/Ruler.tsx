import React from 'react';
import { useSongStore } from './song-store';
import { RULER_H } from './constants';
import { useBarW, currentBarW } from './useBarW';
import { snapToGrid } from './snap';

// Hauteur de la bande loop dédiée, en haut de la règle (le reste = zone de seek).
const LOOP_STRIP_H = 11;

// Règle des mesures / temps. Deux zones distinctes et découvrables (#31/#36) :
//   • bande loop en haut → glisser y crée/ajuste la région bouclée (clic simple : efface) ;
//   • corps de la règle → clic/glisser déplace le playhead (seek/scrub).
export function Ruler() {
  const bars = useSongStore((s) => s.song.lengthBars);
  const loop = useSongStore((s) => s.song.loop);
  const setLoop = useSongStore((s) => s.setLoop);
  const seek = useSongStore((s) => s.seek);
  const barW = useBarW();

  // Bande loop : glisser = définir la région (snap mesure) ; clic simple = effacer.
  const onLoopDown = (e: React.MouseEvent) => {
    e.stopPropagation(); // ne pas déclencher de seek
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

  // Corps de la règle : clic = seek à la mesure (snap), glisser = scrub continu (snap mesure).
  const onSeekDown = (e: React.MouseEvent) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const barAt = (clientX: number) =>
      Math.max(0, Math.min(bars, snapToGrid((clientX - rect.left) / currentBarW(), 1)));
    seek(barAt(e.clientX));
    const onMove = (ev: MouseEvent) => seek(barAt(ev.clientX));
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  return (
    <div
      className="sticky top-0 z-30 bg-surface border-b border-edge cursor-pointer"
      style={{ height: RULER_H, width: barW * bars }}
      onMouseDown={onSeekDown}
      title="Clic : placer la tête de lecture"
    >
      {/* bande loop dédiée (en haut) */}
      <div
        className="absolute top-0 left-0 right-0 z-20 border-b border-edge/60 bg-deep/40 cursor-ew-resize"
        style={{ height: LOOP_STRIP_H }}
        onMouseDown={onLoopDown}
        title="Glisser : définir la boucle · clic : effacer"
      >
        {loop && (
          <div
            className="absolute top-0 bottom-0 bg-acid border-x border-acid"
            style={{ left: loop.start * barW, width: (loop.end - loop.start) * barW }}
          />
        )}
      </div>
      {/* surbrillance de la région bouclée sur toute la hauteur de la règle */}
      {loop && (
        <div
          className="absolute bottom-0 bg-acid/10 border-x border-acid/40 pointer-events-none"
          style={{ top: LOOP_STRIP_H, left: loop.start * barW, width: (loop.end - loop.start) * barW }}
        />
      )}
      {Array.from({ length: bars }).map((_, b) => (
        <div
          key={b}
          className="absolute bottom-0 border-r border-edge/70 flex flex-col justify-between py-1.5 pl-1.5 pointer-events-none"
          style={{ top: LOOP_STRIP_H, left: b * barW, width: barW }}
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
