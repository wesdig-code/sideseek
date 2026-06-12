import { useSongStore, soloIndex } from './song-store';
import { VuMeter } from '../components/primitives';
import { IconAuto } from './icons';
import { LANES, laneMeterIndex } from './lanes';
import { useMeterStore } from '../store/meter-store';
import { ROW_H } from './constants';

// En-tête de piste (colonne collante à gauche) : index, couleur, nom/instrument,
// mini-barre de volume, boutons M/S, bouton automation (SP3, désactivé), VuMeter.
export function TrackHeader({ meta, idx }: { meta: (typeof LANES)[number]; idx: number }) {
  const { ref, name, inst, color } = meta;

  const isAux = typeof ref === 'object';
  // `?.` défensif sur aux : un song migré/partiel pourrait ne pas avoir cette lane (cf. crash restauration).
  const level = useSongStore((s) =>
    isAux ? (s.song.aux[ref.aux]?.level ?? 0) : ref === 'lead' ? (s.song.lead?.level ?? 0) : s.song.lanes[ref].level);
  const muted = useSongStore((s) =>
    isAux ? (s.song.aux[ref.aux]?.muted ?? false) : ref === 'lead' ? (s.song.lead?.muted ?? false) : s.song.lanes[ref].muted);
  const soloed = useSongStore((s) => s.soloed[soloIndex(ref)]);
  const meterLevel = useMeterStore((s) => s.lanes[laneMeterIndex(ref)] ?? 0);
  const toggleMute = useSongStore((s) => s.toggleMute);
  const toggleSolo = useSongStore((s) => s.toggleSolo);

  return (
    <div
      className="sticky left-0 z-20 flex items-center gap-2.5 pl-3 pr-2.5 bg-surface border-b border-r border-edge"
      style={{ height: ROW_H }}
    >
      <span className="font-mono text-[10px] text-muted/50 w-4 tabular-nums">{String(idx + 1).padStart(2, '0')}</span>
      <span className="w-[3px] h-9 rounded-full shrink-0" style={{ background: color, boxShadow: `0 0 6px ${color}88` }}></span>
      <div className="flex-1 min-w-0 leading-none">
        <div className="font-mono text-[12px] font-medium tracking-wide truncate">{name}</div>
        <div className="text-[9.5px] text-muted mt-1 truncate">{inst}</div>
        <div className="mt-2 flex items-center gap-1.5">
          <div className="flex-1 h-1 rounded-full bg-deep relative overflow-hidden">
            <div className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${level * 100}%`, background: color, opacity: 0.8 }}></div>
          </div>
          <span className="font-mono text-[8px] text-muted tabular-nums">{Math.round((level - 1) * 40)}</span>
        </div>
      </div>
      <div className="flex flex-col gap-1 shrink-0">
        <div className="flex gap-1">
          <button
            onClick={() => toggleMute(ref)}
            className={
              'w-5 h-5 rounded text-[9px] font-mono grid place-items-center border border-edge transition ' +
              (muted ? 'bg-danger/20 text-danger' : 'text-muted bg-deep hover:text-danger')
            }
            title="Mute"
          >
            M
          </button>
          <button
            onClick={() => toggleSolo(ref)}
            className={
              'w-5 h-5 rounded text-[9px] font-mono grid place-items-center border border-edge transition ' +
              (soloed ? 'bg-acid/20 text-acid' : 'text-muted bg-deep hover:text-acid')
            }
            title="Solo"
          >
            S
          </button>
        </div>
        <button
          disabled
          className="w-full h-4 rounded grid place-items-center text-muted/60 bg-deep border border-edge disabled:opacity-50 disabled:cursor-not-allowed"
          title="Automation (à venir)"
        >
          <IconAuto s={11} />
        </button>
      </div>
      <div className="shrink-0">
        <VuMeter level={meterLevel} peak={Math.min(1, meterLevel + 0.05)} height={42} segs={11} />
      </div>
    </div>
  );
}
