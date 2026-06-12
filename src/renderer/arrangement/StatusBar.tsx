import { useSongStore } from './song-store';
import { LANES } from './lanes';

// Barre d'état basse : nombre de pistes, total de clips, description du clip sélectionné, snap, BPM.
export function StatusBar() {
  const song = useSongStore((s) => s.song);
  const selected = useSongStore((s) => s.selectedClip);

  const clipCount =
    song.lanes.reduce((n, l) => n + l.clips.length, 0) + (song.lead?.clips.length ?? 0);

  let selDesc = 'aucun';
  if (selected) {
    const meta = LANES.find((l) => l.ref === selected.lane);
    // TODO(SP2 Task 7): aux lane clip descriptions
    const clips =
      selected.lane === 'lead'
        ? (song.lead?.clips ?? [])
        : typeof selected.lane === 'number'
          ? song.lanes[selected.lane].clips
          : [];
    const clip = clips[selected.index];
    if (meta && clip) selDesc = `${meta.name} · ${clip.lengthBars}m · mesures ${clip.startBar + 1}–${clip.startBar + clip.lengthBars}`;
  }

  return (
    <footer className="h-8 shrink-0 flex items-center gap-4 px-4 bg-surface border-t border-edge font-mono text-[10px] text-muted">
      <span className="flex items-center gap-1.5">
        <span className="w-1.5 h-1.5 rounded-full bg-acid" style={{ boxShadow: '0 0 5px #00ff9d' }}></span>
        {LANES.length} pistes · {clipCount} clips
      </span>
      <span className="text-muted/50">·</span>
      <span>
        Clip sélectionné : <span className="text-txt/80">{selDesc}</span>
        {selected && <span className="text-muted/40 ml-2">· Suppr / Ctrl+D</span>}
      </span>
      <div className="flex-1"></div>
      <span>Snap 1/4</span>
      <span className="text-muted/50">·</span>
      <span>4/4 · {song.bpm} BPM</span>
    </footer>
  );
}
