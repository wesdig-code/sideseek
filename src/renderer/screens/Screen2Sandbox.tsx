// ÉCRAN 2 — Sandbox en détail. Câblée au store Zustand (M1b). Audio câblé (M2b).
import React from 'react';
import { ACID, MAGENTA } from '../theme';
import { IconPlay, IconStop, IconChevron, IconBolt } from '../components/icons';
import { Knob, Fader, StepCell, VuMeter, PresetSelect } from '../components/primitives';
import { usePatternStore } from '../store/pattern-store';
import { SYNTH_PARAM_KEYS } from '../../shared/schema';
import type { Role } from '../../shared/schema';
import { useAudioEngine } from '../audio/useAudioEngine';

/* ---- Maps rôle → affichage ---- */
const ROLE_META: Record<Role, { name: string; color: string; synth: string }> = {
  kick: { name: 'KICK', color: MAGENTA, synth: '909 dist' },
  clap: { name: 'CLAP', color: ACID, synth: 'analog' },
  hat:  { name: 'HAT',  color: ACID, synth: 'closed' },
  bass: { name: 'BASS', color: ACID, synth: 'acid 303' },
};

const ROLE_PRESETS: Record<Role, string> = {
  kick: 'Industrial 909',
  clap: 'Analog Clap',
  hat:  'Closed Tin',
  bass: 'Acid 303',
};

/* ---- Pretty knob labels ---- */
const SYNTH_LABELS: Record<string, string> = {
  tune: 'Tune', decay: 'Decay', punch: 'Punch', drive: 'Drive',
  tone: 'Tone', spread: 'Spread', body: 'Body',
  hpf: 'HPF', pan: 'Pan',
  cutoff: 'Cutoff', reso: 'Reso', glide: 'Glide', env: 'Env',
};

/* ============ TRANSPORT ============ */
interface TransportProps {
  onPlay: () => void;
  onStop: () => void;
}

function Transport({ onPlay, onStop }: TransportProps) {
  const isPlaying = usePatternStore((s) => s.isPlaying);
  const bpm = usePatternStore((s) => s.pattern.bpm);
  const swing = usePatternStore((s) => s.pattern.swing);
  const numSteps = usePatternStore((s) => s.pattern.numSteps);
  const subGenre = usePatternStore((s) => s.pattern.subGenre);
  const setBpm = usePatternStore((s) => s.setBpm);
  const setSwing = usePatternStore((s) => s.setSwing);
  const setNumSteps = usePatternStore((s) => s.setNumSteps);

  const bpmDragRef = React.useRef<{ startY: number; startBpm: number } | null>(null);
  const onBpmPointerDown = (e: React.PointerEvent) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    bpmDragRef.current = { startY: e.clientY, startBpm: bpm };
  };
  const onBpmPointerMove = (e: React.PointerEvent) => {
    const d = bpmDragRef.current;
    if (!d) return;
    // 1px = 1 BPM, full drag range ~190px covers full 60-250 range
    const delta = Math.round(d.startY - e.clientY);
    setBpm(d.startBpm + delta);
  };
  const onBpmPointerUp = (e: React.PointerEvent) => {
    bpmDragRef.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
  };

  const swingDragRef = React.useRef<{ startX: number; startSwing: number; trackWidth: number } | null>(null);
  const onSwingPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    const rect = e.currentTarget.getBoundingClientRect();
    swingDragRef.current = { startX: e.clientX, startSwing: swing, trackWidth: rect.width };
  };
  const onSwingPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = swingDragRef.current;
    if (!d) return;
    const dx = (e.clientX - d.startX) / d.trackWidth;
    setSwing(Math.max(0, Math.min(1, d.startSwing + dx)));
  };
  const onSwingPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    swingDragRef.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
  };

  const swingPct = Math.round(swing * 100);

  return (
    <div className="flex items-center gap-5 px-6 h-20 rounded-2xl bg-surface border border-edge">
      {/* play / stop gros */}
      <div className="flex items-center gap-2">
        <button
          className="w-14 h-14 rounded-xl grid place-items-center bg-acid text-deep hover:brightness-110 transition"
          style={{ boxShadow: '0 0 22px #00ff9d44' }}
          title="Lecture"
          onClick={isPlaying ? onStop : onPlay}
        >
          <IconPlay s={28} />
        </button>
        <button
          className="w-12 h-12 rounded-xl grid place-items-center text-muted bg-deep border border-edge hover:text-txt hover:border-edge/80 transition"
          title="Stop"
          onClick={onStop}
        >
          <IconStop s={20} />
        </button>
      </div>

      <div className="w-px h-12 bg-edge" />

      {/* BPM grand chiffre éditable — drag vertical */}
      <div className="flex flex-col">
        <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-muted mb-0.5">Tempo</span>
        <div
          className="group flex items-baseline gap-2 cursor-ns-resize select-none"
          onPointerDown={onBpmPointerDown}
          onPointerMove={onBpmPointerMove}
          onPointerUp={onBpmPointerUp}
        >
          <span className="font-mono text-5xl font-bold tabular-nums leading-none text-txt group-hover:text-acid transition-colors">
            {bpm}
          </span>
          <span className="font-mono text-sm text-muted">bpm</span>
          <span className="w-px h-9 bg-acid/0 group-hover:bg-acid animate-pulse ml-0.5" />
        </div>
      </div>

      <div className="w-px h-12 bg-edge" />

      {/* swing */}
      <div className="flex flex-col gap-1.5">
        <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-muted">Swing</span>
        <div className="flex items-center gap-2.5">
          <div
            className="w-32 h-1.5 rounded-full bg-deep border border-edge relative cursor-grab"
            onPointerDown={onSwingPointerDown}
            onPointerMove={onSwingPointerMove}
            onPointerUp={onSwingPointerUp}
          >
            <div
              className="absolute left-0 top-0 bottom-0 rounded-full bg-acid"
              style={{ width: `${swingPct}%`, boxShadow: '0 0 6px #00ff9d66' }}
            />
            <div
              className="absolute top-1/2 -translate-y-1/2 w-3.5 h-3.5 rounded-full bg-txt border-2 border-deep hover:scale-110 transition cursor-grab"
              style={{ left: `calc(${swingPct}% - 7px)` }}
            />
          </div>
          <span className="font-mono text-[13px] text-txt tabular-nums w-10">{swingPct}%</span>
        </div>
      </div>

      <div className="flex-1" />

      {/* sub-genre tag */}
      <button className="flex items-center gap-2 px-3 h-9 rounded-lg bg-acid/10 border border-acid/30 hover:bg-acid/20 transition">
        <span className="w-1.5 h-1.5 rounded-full bg-acid" />
        <span className="font-mono text-[12px] text-acid">{subGenre.replace(/-/g, ' ')}</span>
        <IconChevron s={14} className="text-acid/70" />
      </button>

      {/* numSteps toggle */}
      <div className="flex flex-col gap-1.5">
        <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-muted">Pas</span>
        <div className="flex items-center rounded-lg bg-deep border border-edge overflow-hidden font-mono text-[13px]">
          <button
            className={`px-4 h-9 font-bold transition ${numSteps === 16 ? 'bg-acid text-deep' : 'text-muted hover:text-txt hover:bg-elevated'}`}
            onClick={() => setNumSteps(16)}
          >
            16
          </button>
          <button
            className={`px-4 h-9 font-bold transition ${numSteps === 32 ? 'bg-acid text-deep' : 'text-muted hover:text-txt hover:bg-elevated'}`}
            onClick={() => setNumSteps(32)}
          >
            32
          </button>
        </div>
      </div>
    </div>
  );
}

/* ============ GRILLE ============ */
function StepGrid() {
  const { pattern, currentStep, toggleStep } = usePatternStore();
  const { tracks, numSteps } = pattern;

  // Number of groups of 4
  const numGroups = numSteps / 4;

  return (
    <div className="rounded-2xl bg-surface border border-edge p-5">
      {/* numéros de pas */}
      <div className="flex items-center gap-3 mb-3">
        <div className="w-[108px] shrink-0" />
        <div className="flex-1 grid gap-3" style={{ gridTemplateColumns: `repeat(${numGroups}, 1fr)` }}>
          {Array.from({ length: numGroups }).map((_, g) => (
            <div key={g} className="grid grid-cols-4 gap-2">
              {[1, 2, 3, 4].map((n) => {
                const idx = g * 4 + (n - 1);
                return (
                  <div
                    key={n}
                    className={'text-center font-mono text-[10px] ' + (idx === currentStep ? 'text-acid font-bold' : 'text-muted/50')}
                  >
                    {idx + 1}
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </div>

      <div className="flex flex-col gap-3">
        {tracks.map((track, trackIndex) => {
          const meta = ROLE_META[track.role];
          return (
            <div key={track.role} className="flex items-center gap-3">
              {/* track label */}
              <div className="w-[108px] shrink-0 flex items-center gap-2.5">
                <span
                  className="w-1.5 h-9 rounded-full"
                  style={{ background: meta.color, boxShadow: `0 0 8px ${meta.color}88` }}
                />
                <div className="leading-none">
                  <div className="font-mono text-[14px] font-semibold tracking-wide">{meta.name}</div>
                  <div className="text-[10px] text-muted mt-1">{meta.synth}</div>
                </div>
              </div>
              {/* steps */}
              <div className="flex-1 grid gap-3" style={{ gridTemplateColumns: `repeat(${numGroups}, 1fr)` }}>
                {Array.from({ length: numGroups }).map((_, g) => (
                  <div key={g} className="grid grid-cols-4 gap-2">
                    {[0, 1, 2, 3].map((j) => {
                      const idx = g * 4 + j;
                      const isDownbeat = idx % 4 === 0;
                      const isDim = track.role === 'hat' && !isDownbeat;
                      return (
                        <div key={idx} className="relative">
                          {idx === currentStep && (
                            <div className="absolute -inset-x-1 -inset-y-[200%] rounded bg-acid/[0.06] pointer-events-none" />
                          )}
                          <StepCell
                            active={!!track.steps[idx]}
                            accent={isDownbeat}
                            color={meta.color}
                            dim={isDim}
                            playhead={idx === currentStep}
                            onClick={() => toggleStep(trackIndex, idx)}
                          />
                        </div>
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ============ PANNEAU PAR PISTE ============ */
function TrackPanel({ trackIndex }: { trackIndex: number }) {
  const track = usePatternStore((s) => s.pattern.tracks[trackIndex]);
  const setSynthParam = usePatternStore((s) => s.setSynthParam);
  const setSend = usePatternStore((s) => s.setSend);
  const setLevel = usePatternStore((s) => s.setLevel);
  const meta = ROLE_META[track.role];
  const synthKeys = SYNTH_PARAM_KEYS[track.role] as readonly string[];

  return (
    <div className="flex-1 min-w-0 rounded-2xl bg-surface border border-edge hover:border-edge/80 transition-colors p-4 flex flex-col gap-3">
      {/* header */}
      <div className="flex items-center gap-2.5">
        <span className="w-1.5 h-7 rounded-full" style={{ background: meta.color, boxShadow: `0 0 8px ${meta.color}88` }} />
        <div className="flex-1 min-w-0">
          <div className="font-mono text-[14px] font-semibold tracking-wide leading-none">{meta.name}</div>
        </div>
        <div className="flex gap-1">
          <button className="w-6 h-6 rounded text-[10px] font-mono grid place-items-center text-muted bg-deep border border-edge hover:text-txt transition">
            M
          </button>
          <button className="w-6 h-6 rounded text-[10px] font-mono grid place-items-center text-muted bg-deep border border-edge hover:text-acid transition">
            S
          </button>
        </div>
      </div>

      {/* mini-preset selector */}
      <PresetSelect value={ROLE_PRESETS[track.role]} color={meta.color} />

      {/* knobs synthé 2x2 */}
      <div className="grid grid-cols-2 gap-y-3 gap-x-1 py-1.5 px-1 rounded-xl bg-deep/50 border border-edge/50">
        {synthKeys.map((key) => {
          const v = track.synthParams[key] ?? 0.5;
          return (
            <div key={key} className="flex justify-center">
              <Knob
                value={v}
                label={SYNTH_LABELS[key] ?? key}
                display={`${Math.round(v * 100)}%`}
                size={50}
                color={meta.color}
                onChange={(nv) => setSynthParam(trackIndex, key, nv)}
              />
            </div>
          );
        })}
      </div>

      {/* sends + volume + VU */}
      <div className="flex items-stretch justify-between gap-2 pt-1">
        <div className="flex items-end gap-3 pl-1">
          <Fader
            value={track.sends.reverb}
            label="Rev"
            height={58}
            onChange={(v) => setSend(trackIndex, 'reverb', v)}
          />
          <Fader
            value={track.sends.delay}
            label="Dly"
            height={58}
            onChange={(v) => setSend(trackIndex, 'delay', v)}
          />
        </div>
        <div className="w-px bg-edge" />
        <div className="flex items-end gap-3 pr-1">
          <Knob
            value={track.level}
            label="Vol"
            display={`${Math.round(-12 + track.level * 12)} dB`}
            size={50}
            onChange={(v) => setLevel(trackIndex, v)}
          />
          <div className="flex flex-col items-center gap-1.5">
            <VuMeter level={track.level} peak={Math.min(1, track.level + 0.08)} height={58} />
            <span className="text-[8px] uppercase tracking-wider text-muted">db</span>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ============ MASTER RACK ============ */
function MasterRack() {
  const master = usePatternStore((s) => s.pattern.master);
  const setSidechain = usePatternStore((s) => s.setSidechain);
  const setMaster = usePatternStore((s) => s.setMaster);

  return (
    <div className="rounded-2xl bg-surface border border-edge p-5">
      <div className="flex items-center gap-2.5 mb-4">
        <IconBolt s={15} className="text-acid" />
        <span className="font-mono text-[11px] uppercase tracking-[0.18em] text-muted">Master rack</span>
        <div className="flex-1 h-px bg-edge" />
      </div>
      <div className="flex items-stretch gap-5">
        {/* sidechain */}
        <div className="flex items-center gap-4 pr-5 border-r border-edge">
          <Knob
            value={master.sidechainAmount}
            label="Amount"
            display={`${Math.round(master.sidechainAmount * 100)}%`}
            color={MAGENTA}
            size={62}
            onChange={(v) => setSidechain(v)}
          />
          <div className="flex flex-col gap-2">
            <span className="font-mono text-[11px] uppercase tracking-wide text-magenta">Sidechain</span>
            {/* ducking rythmé synchro kick */}
            <div className="flex items-end gap-2 h-10 px-2 py-1 rounded-lg bg-deep border border-edge">
              {[0, 1, 2, 3].map((b) => (
                <svg key={b} width="30" height="30" viewBox="0 0 30 30" className="overflow-visible">
                  <path
                    d="M0 6 L4 24 Q5 26 7 26 L23 26 Q26 26 26 14 L30 6"
                    fill="none"
                    stroke={MAGENTA}
                    strokeWidth="1.6"
                    opacity={b === 0 ? 1 : 0.45}
                    style={b === 0 ? { filter: 'drop-shadow(0 0 3px #ff2e6e)' } : {}}
                  />
                </svg>
              ))}
            </div>
            <span className="text-[9px] text-muted">trig ← KICK · release 120ms</span>
          </div>
        </div>

        {/* reverb */}
        <div className="flex items-center gap-4 pr-5 border-r border-edge">
          <Knob
            value={master.reverbBus.size}
            label="Size"
            display={`${Math.round(master.reverbBus.size * 100)}%`}
            size={56}
            onChange={(v) => setMaster({ reverbBus: { ...master.reverbBus, size: v } })}
          />
          <Knob
            value={master.reverbBus.decay / 30}
            label="Decay"
            display={`${master.reverbBus.decay.toFixed(1)}s`}
            size={56}
            onChange={(v) => setMaster({ reverbBus: { ...master.reverbBus, decay: Math.max(0.1, v * 30) } })}
          />
          <Knob
            value={master.reverbBus.mix}
            label="Mix"
            display={`${Math.round(master.reverbBus.mix * 100)}%`}
            size={56}
            onChange={(v) => setMaster({ reverbBus: { ...master.reverbBus, mix: v } })}
          />
          <span className="font-mono text-[11px] uppercase tracking-wide text-muted self-center">
            Reverb
            <br />
            <span className="text-[9px] text-muted/60">hall</span>
          </span>
        </div>

        {/* delay */}
        <div className="flex items-center gap-4">
          <Knob
            value={0.5}
            label="Time"
            display={master.delayBus.time}
            size={56}
          />
          <Knob
            value={master.delayBus.feedback}
            label="Fdbk"
            display={`${Math.round(master.delayBus.feedback * 100)}%`}
            size={56}
            onChange={(v) => setMaster({ delayBus: { ...master.delayBus, feedback: v } })}
          />
          <Knob
            value={master.delayBus.mix}
            label="Mix"
            display={`${Math.round(master.delayBus.mix * 100)}%`}
            size={56}
            onChange={(v) => setMaster({ delayBus: { ...master.delayBus, mix: v } })}
          />
          <span className="font-mono text-[11px] uppercase tracking-wide text-muted self-center">
            Delay
            <br />
            <span className="text-[9px] text-muted/60">ping-pong</span>
          </span>
        </div>

        <div className="flex-1" />

        {/* master out */}
        <div className="flex items-end gap-4 pl-5 border-l border-edge">
          <div className="flex items-end gap-2">
            <VuMeter level={master.level} peak={Math.min(1, master.level + 0.08)} height={72} />
            <VuMeter level={master.level * 0.95} peak={Math.min(1, master.level + 0.06)} height={72} />
          </div>
          <Knob
            value={master.level}
            label="Master"
            display={`${(master.level * 12 - 12).toFixed(1)} dB`}
            size={62}
            onChange={(v) => setMaster({ level: v })}
          />
        </div>
      </div>
    </div>
  );
}

/* ============ ÉCRAN ============ */
export default function Screen2Sandbox() {
  const tracks = usePatternStore((s) => s.pattern.tracks);
  const numSteps = usePatternStore((s) => s.pattern.numSteps);
  const bpm = usePatternStore((s) => s.pattern.bpm);
  // ONE engine instance for the entire screen lifetime; disposes on unmount.
  const { play, stop } = useAudioEngine();

  return (
    <div className="h-full overflow-y-auto dotgrid">
      <div className="max-w-[1180px] mx-auto px-8 py-8 flex flex-col gap-5">
        {/* fil d'ariane / contexte */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 font-mono text-[11px] text-muted">
            <span>untitled_warehouse_01</span>
            <IconChevron s={12} className="rotate-[-90deg]" />
            <span className="text-txt">Sandbox</span>
          </div>
          <span className="font-mono text-[11px] text-muted">
            {tracks.length} pistes · {numSteps} pas · {bpm} BPM
          </span>
        </div>

        <Transport onPlay={play} onStop={stop} />
        <StepGrid />
        <div className="flex gap-5 items-stretch">
          {tracks.map((t, i) => (
            <TrackPanel key={t.role} trackIndex={i} />
          ))}
        </div>
        <MasterRack />
      </div>
    </div>
  );
}
