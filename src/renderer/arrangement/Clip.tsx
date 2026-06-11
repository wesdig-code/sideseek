import React from 'react';
import { clipHeights } from './clip-wave';
import type { Clip as ClipModel } from '../../shared/song-schema';

const BAR_W = 76, ROW_H = 66;

function ClipWave({ color, heights, center }: { color: string; heights: number[]; center: boolean }) {
  return (
    <div className={'flex items-stretch gap-[1.5px] w-full h-full ' + (center ? 'items-center' : 'items-end')}>
      {heights.map((h, i) => (
        <div key={i} className="flex-1 min-w-0 rounded-[1px]"
          style={{ height: center ? `${h * 78}%` : `${h * 92}%`, alignSelf: center ? 'center' : 'flex-end', background: color, opacity: 0.32 + h * 0.5 }} />
      ))}
    </div>
  );
}

export function Clip({ clip, color, selected, dim, label, center = false, onMouseDown }: {
  clip: ClipModel; color: string; selected?: boolean; dim?: boolean; label: string; center?: boolean;
  onMouseDown?: (e: React.MouseEvent) => void;
}) {
  const left = clip.startBar * BAR_W;
  const width = clip.lengthBars * BAR_W;
  return (
    <div onMouseDown={onMouseDown}
      className="absolute top-[5px] rounded-[6px] overflow-hidden cursor-pointer group/clip transition-shadow"
      style={{ left, width: width - 4, height: ROW_H - 14, background: `${color}1f`, border: `1px solid ${color}66`,
        boxShadow: selected ? `0 0 0 1.5px ${color}, 0 4px 14px ${color}33` : 'none', opacity: dim ? 0.5 : 1 }}
      title={label}>
      <div className="absolute left-0 top-0 bottom-0 w-[3px]" style={{ background: color, boxShadow: `0 0 6px ${color}aa` }} />
      <div className="absolute top-0 left-0 right-0 h-[15px] flex items-center gap-1 pl-2 pr-1.5" style={{ background: `linear-gradient(${color}26, ${color}05)` }}>
        <span className="font-mono text-[9px] tracking-wide truncate" style={{ color }}>{label}</span>
      </div>
      <div className="absolute left-[5px] right-[3px] bottom-[3px] top-[16px]">
        <ClipWave color={color} heights={clipHeights(clip.steps, clip.velocities)} center={center} />
      </div>
    </div>
  );
}
