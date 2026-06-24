// Primitives VST partagées (knobs, faders, steps, visualizers, VU, preset select).
// Portées 1:1 depuis le components.jsx du bundle de design.
import React from 'react';
import { ACID } from '../theme';
import { IconChevron } from './icons';

/* ---------- Knob VST ---------- */
export interface KnobProps {
  value?: number;
  label: string;
  display: string;
  color?: string;
  size?: number;
  /** Infobulle (title) expliquant ce que règle le knob. */
  hint?: string;
  onChange?: (v: number) => void;
}
export function Knob({ value = 0.5, label, display, color = ACID, size = 46, hint, onChange }: KnobProps) {
  const A0 = -135;
  const A1 = 135;
  const ang = A0 + (A1 - A0) * value;
  const r = size / 2 - 5;
  const c = size / 2;
  const xy = (deg: number): [number, number] => {
    const t = (deg * Math.PI) / 180;
    return [c + r * Math.sin(t), c - r * Math.cos(t)];
  };
  const arc = (from: number, to: number) => {
    const [x0, y0] = xy(from);
    const [x1, y1] = xy(to);
    const large = to - from > 180 ? 1 : 0;
    return `M ${x0} ${y0} A ${r} ${r} 0 ${large} 1 ${x1} ${y1}`;
  };
  const [ix, iy] = xy(ang);
  const [ix0, iy0] = (() => {
    const t = (ang * Math.PI) / 180;
    const rr = r * 0.32;
    return [c + rr * Math.sin(t), c - rr * Math.cos(t)];
  })();
  const draggingRef = React.useRef<{ startY: number; startV: number } | null>(null);
  const onPointerDown = (e: React.PointerEvent) => {
    if (!onChange) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    draggingRef.current = { startY: e.clientY, startV: value };
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const d = draggingRef.current;
    if (!d) return;
    const dv = (d.startY - e.clientY) / 150;
    onChange!(Math.max(0, Math.min(1, d.startV + dv)));
  };
  const onPointerUp = (e: React.PointerEvent) => {
    draggingRef.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
  };
  return (
    <div className="group flex flex-col items-center gap-1.5 select-none" title={hint}>
      <div className="relative cursor-ns-resize" style={{ width: size, height: size }} onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp}>
        <svg width={size} height={size}>
          <circle cx={c} cy={c} r={r + 3} fill="#15151f" stroke="#2a2a3a" strokeWidth="1" />
          <path d={arc(A0, A1)} stroke="#2a2a3a" strokeWidth="2.5" fill="none" strokeLinecap="round" />
          <path
            d={arc(A0, ang)}
            stroke={color}
            strokeWidth="2.5"
            fill="none"
            strokeLinecap="round"
            style={{ filter: `drop-shadow(0 0 3px ${color}88)` }}
          />
          <circle
            cx={c}
            cy={c}
            r={r - 4}
            fill="#1d1d2a"
            stroke="#33334a"
            strokeWidth="1"
            className="group-hover:fill-[#23232f] transition-colors"
          />
          <line x1={ix0} y1={iy0} x2={ix} y2={iy} stroke={color} strokeWidth="2" strokeLinecap="round" />
        </svg>
      </div>
      <div className="text-center leading-none">
        <div className="font-mono text-[10px] text-txt tabular-nums">{display}</div>
        <div className="text-[9px] uppercase tracking-[0.12em] text-muted mt-0.5">{label}</div>
      </div>
    </div>
  );
}

/* ---------- Fader vertical fin ---------- */
export interface FaderProps {
  value?: number;
  label: string;
  color?: string;
  height?: number;
  /** Infobulle (title) expliquant ce que règle le fader. */
  hint?: string;
  onChange?: (v: number) => void;
}
export function Fader({ value = 0.6, label, color = ACID, height = 64, hint, onChange }: FaderProps) {
  const draggingRef = React.useRef<{ startY: number; startV: number } | null>(null);
  const onPointerDown = (e: React.PointerEvent) => {
    if (!onChange) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    draggingRef.current = { startY: e.clientY, startV: value };
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const d = draggingRef.current;
    if (!d) return;
    const dv = (d.startY - e.clientY) / height;
    onChange!(Math.max(0, Math.min(1, d.startV + dv)));
  };
  const onPointerUp = (e: React.PointerEvent) => {
    draggingRef.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
  };
  return (
    <div className="group flex flex-col items-center gap-1.5" title={hint}>
      <div className="relative rounded-full bg-[#101019] border border-edge cursor-ns-resize" style={{ width: 6, height }} onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp}>
        <div
          className="absolute bottom-0 left-0 right-0 rounded-full"
          style={{ height: `${value * 100}%`, background: color, boxShadow: `0 0 6px ${color}66` }}
        />
        <div
          className="absolute left-1/2 -translate-x-1/2 w-3.5 h-2 rounded-[2px] bg-[#3a3a52] border border-[#52526e] group-hover:bg-[#4a4a66] transition-colors"
          style={{ bottom: `calc(${value * 100}% - 4px)` }}
        />
      </div>
      <div className="text-[8px] uppercase tracking-[0.12em] text-muted">{label}</div>
    </div>
  );
}

/* ---------- Cellule de step ---------- */
export interface StepCellProps {
  active?: boolean;
  accent?: boolean;
  color?: string;
  playhead?: boolean;
  dim?: boolean;
  /** Intensité du pas actif (0..1). 1 = plein. Sans effet sur un pas inactif. */
  velocity?: number;
  /** Clic gauche : active le pas. */
  onClick?: () => void;
  /** Clic droit : retire le pas (le menu contextuel natif est supprimé). */
  onRemove?: () => void;
}
export function StepCell({ active, accent, color = ACID, playhead, dim, velocity = 1, onClick, onRemove }: StepCellProps) {
  let cls = 'border-edge bg-[#16161f] hover:bg-[#20202c] hover:border-[#3a3a52]';
  let style: React.CSSProperties = {};
  if (active) {
    cls = 'border-transparent';
    style = {
      background: color,
      boxShadow: `0 0 8px ${color}${accent ? 'cc' : '55'}, inset 0 0 0 1px ${color}`,
      opacity: dim ? 0.45 : 0.4 + 0.6 * velocity,
    };
  }
  return (
    <div
      className="relative flex-1 aspect-square rounded-[3px] border transition-all duration-75 cursor-pointer min-w-0"
      style={style}
      onClick={onClick}
      onContextMenu={
        onRemove
          ? (e) => {
              e.preventDefault();
              onRemove();
            }
          : undefined
      }
    >
      <div className={'absolute inset-0 rounded-[3px] ' + (active ? '' : cls)} />
      {playhead && (
        <div
          className="absolute -top-2 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full"
          style={{ background: ACID, boxShadow: `0 0 6px ${ACID}` }}
        />
      )}
    </div>
  );
}

/* ---------- Mini visualizers (placeholders schématiques) ---------- */
export interface WaveMiniProps {
  color?: string;
  seed?: number[];
}
export function WaveMini({
  color = ACID,
  seed = [3, 7, 4, 9, 5, 8, 3, 6, 9, 4, 7, 5, 8, 6, 3, 7],
}: WaveMiniProps) {
  return (
    <div className="flex items-center gap-[2px] h-8 w-full min-w-0">
      {seed.map((h, i) => (
        <div
          key={i}
          className="flex-1 min-w-0 rounded-[1px]"
          style={{ height: `${h * 10}%`, background: color, opacity: 0.35 + h / 16 }}
        />
      ))}
    </div>
  );
}

export interface GridMiniProps {
  rows?: number[][];
  color?: string;
}
export function GridMini({
  rows = [
    [1, 0, 0, 0, 1, 0, 0, 0],
    [0, 0, 1, 0, 0, 0, 1, 0],
  ],
  color = ACID,
}: GridMiniProps) {
  return (
    <div className="flex flex-col gap-[2px]">
      {rows.map((row, ri) => (
        <div key={ri} className="flex gap-[2px]">
          {row.map((cell, ci) => (
            <div
              key={ci}
              className="w-[7px] h-[7px] rounded-[1px]"
              style={{ background: cell ? color : '#22222e', opacity: cell ? 0.9 : 1 }}
            />
          ))}
        </div>
      ))}
    </div>
  );
}

/* ---------- VU mètre vertical ---------- */
export interface VuMeterProps {
  level?: number;
  peak?: number;
  height?: number;
  segs?: number;
}
export function VuMeter({ level = 0.7, peak = 0.85, height = 64, segs = 14 }: VuMeterProps) {
  return (
    <div className="flex flex-col-reverse gap-[2px]" style={{ height }}>
      {Array.from({ length: segs }).map((_, i) => {
        const t = (i + 0.5) / segs;
        const on = t <= level;
        const isPeak = Math.abs(t - peak) < 0.5 / segs;
        const col = t > 0.86 ? '#ff5252' : t > 0.66 ? '#f4c542' : ACID;
        return (
          <div
            key={i}
            className="w-[5px] rounded-[1px] flex-1"
            style={{
              background: on || isPeak ? col : '#1c1c28',
              opacity: on ? 0.55 + t * 0.45 : 1,
              boxShadow: on && t > 0.86 ? '0 0 4px #ff5252' : 'none',
            }}
          />
        );
      })}
    </div>
  );
}

/* ---------- Mini-sélecteur de preset ---------- */
export interface PresetOption {
  id: string;
  name: string;
}
export interface PresetSelectProps {
  value: string;
  color?: string;
  /** Infobulle (title) expliquant ce que le sélecteur permet de choisir. */
  hint?: string;
  /** Si fourni (avec onSelect), le sélecteur devient un vrai dropdown cliquable. */
  options?: PresetOption[];
  onSelect?: (id: string) => void;
}
export function PresetSelect({ value, color = ACID, hint, options, onSelect }: PresetSelectProps) {
  const [open, setOpen] = React.useState(false);
  const interactive = !!(options && onSelect);
  return (
    <div className="relative">
      <button
        type="button"
        title={hint}
        aria-haspopup={interactive ? 'listbox' : undefined}
        aria-expanded={interactive ? open : undefined}
        onClick={interactive ? () => setOpen((o) => !o) : undefined}
        className={
          'group/ps flex items-center gap-2 w-full h-7 px-2 rounded-md bg-deep border transition text-left ' +
          (open ? 'border-acid/50' : 'border-edge hover:border-edge/80')
        }
      >
        <span className="w-1.5 h-1.5 rounded-sm shrink-0" style={{ background: color }} />
        <span className="flex-1 text-[11px] text-txt/90 truncate">{value}</span>
        <IconChevron s={13} className="text-muted group-hover/ps:text-txt transition" />
      </button>
      {interactive && open && (
        <>
          {/* clic extérieur → ferme */}
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div
            role="listbox"
            className="absolute left-0 right-0 top-full mt-1 z-50 rounded-md bg-elevated border border-edge shadow-xl py-1 max-h-56 overflow-y-auto"
          >
            {options!.length === 0 ? (
              <div className="px-2.5 py-1.5 text-[11px] text-muted">Aucun preset</div>
            ) : (
              options!.map((o) => (
                <button
                  key={o.id}
                  type="button"
                  role="option"
                  aria-selected={o.name === value}
                  onClick={() => {
                    onSelect!(o.id);
                    setOpen(false);
                  }}
                  className={
                    'flex items-center gap-2 w-full px-2.5 py-1.5 text-left text-[11px] transition ' +
                    (o.name === value ? 'text-acid bg-acid/10' : 'text-txt/90 hover:bg-deep')
                  }
                >
                  <span className="flex-1 truncate">{o.name}</span>
                </button>
              ))
            )}
          </div>
        </>
      )}
    </div>
  );
}
