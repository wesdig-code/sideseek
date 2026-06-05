// ÉCRAN 2 — Sandbox en détail. Zoom sur la zone centrale (cœur de l'app).
import { ACID, MAGENTA } from '../theme';
import { IconPlay, IconStop, IconChevron, IconBolt } from '../components/icons';
import { Knob, Fader, StepCell, VuMeter, PresetSelect } from '../components/primitives';

const PLAYHEAD = 6;

/* ============ TRANSPORT ============ */
function Transport() {
  return (
    <div className="flex items-center gap-5 px-6 h-20 rounded-2xl bg-surface border border-edge">
      {/* play / stop gros */}
      <div className="flex items-center gap-2">
        <button
          className="w-14 h-14 rounded-xl grid place-items-center bg-acid text-deep hover:brightness-110 transition"
          style={{ boxShadow: '0 0 22px #00ff9d44' }}
          title="Lecture"
        >
          <IconPlay s={28} />
        </button>
        <button
          className="w-12 h-12 rounded-xl grid place-items-center text-muted bg-deep border border-edge hover:text-txt hover:border-edge/80 transition"
          title="Stop"
        >
          <IconStop s={20} />
        </button>
      </div>

      <div className="w-px h-12 bg-edge" />

      {/* BPM grand chiffre éditable */}
      <div className="flex flex-col">
        <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-muted mb-0.5">Tempo</span>
        <div className="group flex items-baseline gap-2 cursor-text">
          <span className="font-mono text-5xl font-bold tabular-nums leading-none text-txt group-hover:text-acid transition-colors">
            150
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
          <div className="w-32 h-1.5 rounded-full bg-deep border border-edge relative">
            <div
              className="absolute left-0 top-0 bottom-0 w-[26%] rounded-full bg-acid"
              style={{ boxShadow: '0 0 6px #00ff9d66' }}
            />
            <div
              className="absolute top-1/2 -translate-y-1/2 w-3.5 h-3.5 rounded-full bg-txt border-2 border-deep hover:scale-110 transition cursor-grab"
              style={{ left: 'calc(26% - 7px)' }}
            />
          </div>
          <span className="font-mono text-[13px] text-txt tabular-nums w-10">26%</span>
        </div>
      </div>

      <div className="flex-1" />

      {/* sub-genre tag */}
      <button className="flex items-center gap-2 px-3 h-9 rounded-lg bg-acid/10 border border-acid/30 hover:bg-acid/20 transition">
        <span className="w-1.5 h-1.5 rounded-full bg-acid" />
        <span className="font-mono text-[12px] text-acid">hard techno</span>
        <IconChevron s={14} className="text-acid/70" />
      </button>

      {/* numSteps dropdown */}
      <div className="flex flex-col gap-1.5">
        <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-muted">Pas</span>
        <div className="flex items-center rounded-lg bg-deep border border-edge overflow-hidden font-mono text-[13px]">
          <button className="px-4 h-9 bg-acid text-deep font-bold">16</button>
          <button className="px-4 h-9 text-muted hover:text-txt hover:bg-elevated transition">32</button>
        </div>
      </div>
    </div>
  );
}

/* ============ GRILLE ============ */
interface Lane {
  name: string;
  synth: string;
  color: string;
  steps: number[];
  acc: number[];
  dim?: boolean;
}
const LANES: Lane[] = [
  { name: 'KICK', synth: '909 dist', color: MAGENTA, steps: [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0], acc: [0, 4, 8, 12] },
  { name: 'CLAP', synth: 'analog', color: ACID, steps: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0], acc: [4, 12] },
  { name: 'HAT', synth: 'closed', color: ACID, steps: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], acc: [2, 6, 10, 14], dim: true },
  { name: 'BASS', synth: 'acid 303', color: ACID, steps: [1, 0, 1, 1, 0, 0, 1, 0, 1, 0, 1, 1, 0, 1, 0, 0], acc: [0, 8] },
];

function StepGrid() {
  return (
    <div className="rounded-2xl bg-surface border border-edge p-5">
      {/* numéros de pas */}
      <div className="flex items-center gap-3 mb-3">
        <div className="w-[108px] shrink-0" />
        <div className="flex-1 grid grid-cols-4 gap-3">
          {[0, 1, 2, 3].map((g) => (
            <div key={g} className="grid grid-cols-4 gap-2">
              {[1, 2, 3, 4].map((n) => {
                const idx = g * 4 + (n - 1);
                return (
                  <div
                    key={n}
                    className={'text-center font-mono text-[10px] ' + (idx === PLAYHEAD ? 'text-acid font-bold' : 'text-muted/50')}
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
        {LANES.map((lane) => (
          <div key={lane.name} className="flex items-center gap-3">
            {/* track label */}
            <div className="w-[108px] shrink-0 flex items-center gap-2.5">
              <span
                className="w-1.5 h-9 rounded-full"
                style={{ background: lane.color, boxShadow: `0 0 8px ${lane.color}88` }}
              />
              <div className="leading-none">
                <div className="font-mono text-[14px] font-semibold tracking-wide">{lane.name}</div>
                <div className="text-[10px] text-muted mt-1">{lane.synth}</div>
              </div>
            </div>
            {/* steps */}
            <div className="flex-1 grid grid-cols-4 gap-3">
              {[0, 1, 2, 3].map((g) => (
                <div key={g} className="grid grid-cols-4 gap-2">
                  {[0, 1, 2, 3].map((j) => {
                    const idx = g * 4 + j;
                    return (
                      <div key={idx} className="relative">
                        {idx === PLAYHEAD && (
                          <div className="absolute -inset-x-1 -inset-y-[200%] rounded bg-acid/[0.06] pointer-events-none" />
                        )}
                        <StepCell
                          active={!!lane.steps[idx]}
                          accent={lane.acc.includes(idx)}
                          color={lane.color}
                          dim={lane.dim && !lane.acc.includes(idx)}
                          playhead={idx === PLAYHEAD}
                        />
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ============ PANNEAU PAR PISTE ============ */
interface Track {
  name: string;
  preset: string;
  color: string;
  level: number;
  peak: number;
  knobs: { l: string; d: string; v: number }[];
}
const TRACKS: Track[] = [
  {
    name: 'KICK',
    preset: 'Industrial 909',
    color: MAGENTA,
    level: 0.82,
    peak: 0.9,
    knobs: [
      { l: 'Tune', d: '52 Hz', v: 0.28 },
      { l: 'Decay', d: '420ms', v: 0.55 },
      { l: 'Punch', d: '65%', v: 0.65 },
      { l: 'Drive', d: '30%', v: 0.3 },
    ],
  },
  {
    name: 'CLAP',
    preset: 'Analog Clap',
    color: ACID,
    level: 0.6,
    peak: 0.72,
    knobs: [
      { l: 'Tone', d: '6.2k', v: 0.6 },
      { l: 'Decay', d: '180ms', v: 0.4 },
      { l: 'Spread', d: '40%', v: 0.4 },
      { l: 'Body', d: '55%', v: 0.55 },
    ],
  },
  {
    name: 'HAT',
    preset: 'Closed Tin',
    color: ACID,
    level: 0.48,
    peak: 0.66,
    knobs: [
      { l: 'Decay', d: '60ms', v: 0.2 },
      { l: 'Tone', d: '+4', v: 0.62 },
      { l: 'HPF', d: '8.0k', v: 0.7 },
      { l: 'Pan', d: 'C', v: 0.5 },
    ],
  },
  {
    name: 'BASS',
    preset: 'Acid 303',
    color: ACID,
    level: 0.74,
    peak: 0.85,
    knobs: [
      { l: 'Cutoff', d: '740Hz', v: 0.5 },
      { l: 'Reso', d: '62%', v: 0.62 },
      { l: 'Glide', d: '25ms', v: 0.25 },
      { l: 'Env', d: '70%', v: 0.7 },
    ],
  },
];

function TrackPanel({ t }: { t: Track }) {
  return (
    <div className="flex-1 min-w-0 rounded-2xl bg-surface border border-edge hover:border-edge/80 transition-colors p-4 flex flex-col gap-3">
      {/* header */}
      <div className="flex items-center gap-2.5">
        <span className="w-1.5 h-7 rounded-full" style={{ background: t.color, boxShadow: `0 0 8px ${t.color}88` }} />
        <div className="flex-1 min-w-0">
          <div className="font-mono text-[14px] font-semibold tracking-wide leading-none">{t.name}</div>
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
      <PresetSelect value={t.preset} color={t.color} />

      {/* knobs synthé 2x2 */}
      <div className="grid grid-cols-2 gap-y-3 gap-x-1 py-1.5 px-1 rounded-xl bg-deep/50 border border-edge/50">
        {t.knobs.map((k) => (
          <div key={k.l} className="flex justify-center">
            <Knob value={k.v} label={k.l} display={k.d} size={50} />
          </div>
        ))}
      </div>

      {/* sends + volume + VU */}
      <div className="flex items-stretch justify-between gap-2 pt-1">
        <div className="flex items-end gap-3 pl-1">
          <Fader value={0.4} label="Rev" height={58} />
          <Fader value={0.25} label="Dly" height={58} />
        </div>
        <div className="w-px bg-edge" />
        <div className="flex items-end gap-3 pr-1">
          <Knob value={t.level} label="Vol" display={`${Math.round(-12 + t.level * 12)} dB`} size={50} />
          <div className="flex flex-col items-center gap-1.5">
            <VuMeter level={t.level} peak={t.peak} height={58} />
            <span className="text-[8px] uppercase tracking-wider text-muted">db</span>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ============ MASTER RACK ============ */
function MasterRack() {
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
          <Knob value={0.7} label="Amount" display="70%" color={MAGENTA} size={62} />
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
          <Knob value={0.4} label="Size" display="0.4s" size={56} />
          <Knob value={0.55} label="Decay" display="2.1s" size={56} />
          <Knob value={0.28} label="Mix" display="28%" size={56} />
          <span className="font-mono text-[11px] uppercase tracking-wide text-muted self-center">
            Reverb
            <br />
            <span className="text-[9px] text-muted/60">hall</span>
          </span>
        </div>

        {/* delay */}
        <div className="flex items-center gap-4">
          <Knob value={0.375} label="Time" display="3/8" size={56} />
          <Knob value={0.45} label="Fdbk" display="45%" size={56} />
          <Knob value={0.3} label="Mix" display="30%" size={56} />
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
            <VuMeter level={0.84} peak={0.92} height={72} />
            <VuMeter level={0.8} peak={0.9} height={72} />
          </div>
          <Knob value={0.78} label="Master" display="-3.2 dB" size={62} />
        </div>
      </div>
    </div>
  );
}

/* ============ ÉCRAN ============ */
export default function Screen2Sandbox() {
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
          <span className="font-mono text-[11px] text-muted">4 pistes · 16 pas · 150 BPM</span>
        </div>

        <Transport />
        <StepGrid />
        <div className="flex gap-5 items-stretch">
          {TRACKS.map((t) => (
            <TrackPanel key={t.name} t={t} />
          ))}
        </div>
        <MasterRack />
      </div>
    </div>
  );
}
