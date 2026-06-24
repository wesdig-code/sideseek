import React from 'react';

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

// Pure : position verticale du pointeur → vélocité (haut = 1, bas = 0), clampée [0,1].
export function velocityFromPointer(clientY: number, rect: { top: number; height: number }): number {
  if (rect.height <= 0) return 0;
  return clamp(1 - (clientY - rect.top) / rect.height, 0, 1);
}

export interface VelocityLaneProps {
  velocities: number[];
  color: string;
  onChange: (step: number, v: number) => void;
  onCommit?: (step: number, v: number) => void;
}

export function VelocityLane({ velocities, color, onChange, onCommit }: VelocityLaneProps) {
  const n = velocities.length;

  const handle = (step: number) => (e: React.PointerEvent<HTMLDivElement>) => {
    const track = e.currentTarget;
    track.setPointerCapture(e.pointerId);
    const rect = track.getBoundingClientRect();
    const apply = (clientY: number) => onChange(step, velocityFromPointer(clientY, rect));
    apply(e.clientY);
    const onMove = (ev: PointerEvent) => apply(ev.clientY);
    const onUp = (ev: PointerEvent) => {
      onCommit?.(step, velocityFromPointer(ev.clientY, rect));
      track.removeEventListener('pointermove', onMove);
      track.removeEventListener('pointerup', onUp);
    };
    track.addEventListener('pointermove', onMove);
    track.addEventListener('pointerup', onUp);
  };

  return (
    <div className="flex gap-[3px] h-10 mt-1 select-none">
      {velocities.map((v, i) => (
        <div
          key={i}
          data-testid={`velbar-${i}`}
          onPointerDown={handle(i)}
          className={
            'flex-1 min-w-0 relative bg-[#16161f] rounded-[2px] cursor-ns-resize flex items-end' +
            ((i + 1) % 16 === 0 && i + 1 < n ? ' mr-2' : (i + 1) % 4 === 0 ? ' mr-1' : '')
          }
        >
          <div className="w-full rounded-[2px]" style={{ height: `${v * 100}%`, background: color }} />
        </div>
      ))}
    </div>
  );
}
