import { useSongStore } from './song-store';
import { BAR_W, RULER_H } from './constants';

// Règle des mesures / temps. Largeur = BAR_W * lengthBars. Surbrillance de la région bouclée.
export function Ruler() {
  const bars = useSongStore((s) => s.song.lengthBars);
  const loop = useSongStore((s) => s.song.loop);
  return (
    <div className="sticky top-0 z-30 bg-surface border-b border-edge" style={{ height: RULER_H, width: BAR_W * bars }}>
      {loop && (
        <div
          className="absolute top-0 bottom-0 bg-acid/10 border-x border-acid/40"
          style={{ left: loop.start * BAR_W, width: (loop.end - loop.start) * BAR_W }}
        >
          <div className="absolute -top-px left-0 right-0 h-[3px] bg-acid"></div>
        </div>
      )}
      {Array.from({ length: bars }).map((_, b) => (
        <div
          key={b}
          className="absolute top-0 bottom-0 border-r border-edge/70 flex flex-col justify-between py-1.5 pl-1.5"
          style={{ left: b * BAR_W, width: BAR_W }}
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
