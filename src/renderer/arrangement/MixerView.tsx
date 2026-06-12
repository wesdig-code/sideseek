import { useSongStore } from './song-store';
import type { LaneRef } from './song-store';
import { LANES, laneMeterIndex } from './lanes';
import { useMeterStore } from '../store/meter-store';
import { Fader, Knob, VuMeter } from '../components/primitives';

function laneState(song: ReturnType<typeof useSongStore.getState>['song'], ref: LaneRef) {
  if (typeof ref === 'object') return song.aux[ref.aux];
  if (ref === 'lead') return song.lead ?? undefined;
  return song.lanes[ref];
}

function LaneStrip({ refLane, name, color }: { refLane: LaneRef; name: string; color: string }) {
  const lane = useSongStore((s) => laneState(s.song, refLane));
  const soloed = useSongStore((s) => s.soloed[laneMeterIndex(refLane)]);
  const meterLevel = useMeterStore((s) => s.lanes[laneMeterIndex(refLane)] ?? 0);
  const setLevel = useSongStore((s) => s.setLevel);
  const setLaneSend = useSongStore((s) => s.setLaneSend);
  const toggleMute = useSongStore((s) => s.toggleMute);
  const toggleSolo = useSongStore((s) => s.toggleSolo);
  if (!lane) return null;
  return (
    <div className="w-24 shrink-0 flex flex-col items-center gap-2 px-2 py-3 border-r border-edge">
      <div className="font-mono text-[10px] tracking-wide truncate w-full text-center" style={{ color }}>{name}</div>
      <div className="flex gap-2">
        <Knob
          value={lane.sends.reverb}
          label="Rev"
          display={`${Math.round(lane.sends.reverb * 100)}%`}
          size={32}
          color={color}
          onChange={(v) => setLaneSend(refLane, 'reverb', v)}
        />
        <Knob
          value={lane.sends.delay}
          label="Dly"
          display={`${Math.round(lane.sends.delay * 100)}%`}
          size={32}
          color={color}
          onChange={(v) => setLaneSend(refLane, 'delay', v)}
        />
      </div>
      <div className="flex items-end gap-2">
        <Fader
          value={lane.level}
          label="vol"
          color={color}
          height={120}
          onChange={(v) => setLevel(refLane, v)}
        />
        <VuMeter level={meterLevel} peak={Math.min(1, meterLevel + 0.05)} height={120} />
      </div>
      <div className="flex gap-1">
        <button
          onClick={() => toggleMute(refLane)}
          aria-label={`Mute ${name}`}
          className={'w-6 h-6 rounded text-[10px] font-mono border border-edge ' + (lane.muted ? 'bg-danger/20 text-danger' : 'text-muted hover:text-danger')}
        >
          M
        </button>
        <button
          onClick={() => toggleSolo(refLane)}
          aria-label={`Solo ${name}`}
          className={'w-6 h-6 rounded text-[10px] font-mono border border-edge ' + (soloed ? 'bg-acid/20 text-acid' : 'text-muted hover:text-acid')}
        >
          S
        </button>
      </div>
    </div>
  );
}

function MasterStrip() {
  const m = useSongStore((s) => s.song.master);
  const patchMaster = useSongStore((s) => s.patchMaster);
  const patchReverbBus = useSongStore((s) => s.patchReverbBus);
  const patchDelayBus = useSongStore((s) => s.patchDelayBus);
  return (
    <div className="w-44 shrink-0 flex flex-col items-center gap-2 px-3 py-3 bg-surface">
      <div className="font-mono text-[10px] tracking-wide text-acid">MASTER</div>
      <div className="grid grid-cols-2 gap-2 justify-items-center">
        <Knob
          value={m.sidechainAmount}
          label="SC amt"
          display={`${Math.round(m.sidechainAmount * 100)}%`}
          size={34}
          onChange={(v) => patchMaster({ sidechainAmount: v })}
        />
        <Knob
          value={m.sidechainRelease / 2000}
          label="SC rel"
          display={`${Math.round(m.sidechainRelease)}ms`}
          size={34}
          onChange={(v) => patchMaster({ sidechainRelease: Math.round(v * 2000) })}
        />
        <Knob
          value={m.reverbBus.mix}
          label="Rev mix"
          display={`${Math.round(m.reverbBus.mix * 100)}%`}
          size={34}
          onChange={(v) => patchReverbBus({ mix: v })}
        />
        <Knob
          value={m.reverbBus.size}
          label="Rev size"
          display={`${Math.round(m.reverbBus.size * 100)}%`}
          size={34}
          onChange={(v) => patchReverbBus({ size: v })}
        />
        <Knob
          value={m.delayBus.feedback}
          label="Dly fb"
          display={`${Math.round(m.delayBus.feedback * 100)}%`}
          size={34}
          onChange={(v) => patchDelayBus({ feedback: v })}
        />
        <Knob
          value={m.delayBus.mix}
          label="Dly mix"
          display={`${Math.round(m.delayBus.mix * 100)}%`}
          size={34}
          onChange={(v) => patchDelayBus({ mix: v })}
        />
      </div>
      <Fader
        value={m.level}
        label="Master"
        height={120}
        onChange={(v) => patchMaster({ level: v })}
      />
    </div>
  );
}

export default function MixerView() {
  return (
    <div className="h-full overflow-auto bg-deep">
      <div className="h-full flex w-max mx-auto">
        {LANES.map((meta) => (
          <LaneStrip key={meta.name} refLane={meta.ref} name={meta.name} color={meta.color} />
        ))}
        <MasterStrip />
      </div>
    </div>
  );
}
