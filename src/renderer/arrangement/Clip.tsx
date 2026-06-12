import React from 'react';
import { clipHeights } from './clip-wave';
import { ROW_H } from './constants';
import type { Clip as ClipModel } from '../../shared/song-schema';

function ClipWave({ color, heights, center }: { color: string; heights: number[]; center: boolean }) {
  return (
    <div className={'flex gap-[1.5px] w-full h-full ' + (center ? 'items-center' : 'items-end')}>
      {heights.map((h, i) => (
        <div key={i} className="flex-1 min-w-0 rounded-[1px]"
          style={{ height: center ? `${h * 78}%` : `${h * 92}%`, alignSelf: center ? 'center' : 'flex-end', background: color, opacity: 0.32 + h * 0.5 }} />
      ))}
    </div>
  );
}

type ClipGeom = Pick<ClipModel, 'startBar' | 'lengthBars'>;
interface SharedClipProps {
  barW: number;
  color: string;
  selected?: boolean;
  dim?: boolean;
  dragging?: boolean;
  label: string;
  center?: boolean;
  onMouseDown?: (e: React.MouseEvent) => void;
  onDoubleClick?: (e: React.MouseEvent) => void;
  onResizeStart?: (edge: 'l' | 'r', e: React.MouseEvent) => void;
}
type DrumClipProps = SharedClipProps & { clip: ClipModel; heights?: never };
type LeadClipProps = SharedClipProps & { clip: ClipGeom; heights: number[] };
type ClipProps = DrumClipProps | LeadClipProps;

// Poignée de redimensionnement (bord gauche/droit), visible au survol (#17).
function ResizeHandle({ edge, color, onResizeStart }: { edge: 'l' | 'r'; color: string; onResizeStart?: (edge: 'l' | 'r', e: React.MouseEvent) => void }) {
  return (
    <div
      onMouseDown={(e) => onResizeStart?.(edge, e)}
      className={`absolute top-0 bottom-0 w-2 z-10 cursor-ew-resize opacity-0 group-hover/clip:opacity-100 transition ${edge === 'l' ? 'left-0' : 'right-0'}`}
      style={{ background: `${color}55` }}
    />
  );
}

export function Clip(props: ClipProps) {
  const { clip, heights, barW, color, selected, dim, dragging, label, center = false, onMouseDown, onDoubleClick, onResizeStart } = props;
  const left = clip.startBar * barW;
  const width = clip.lengthBars * barW;
  const bars = heights ?? clipHeights((clip as ClipModel).steps, (clip as ClipModel).velocities);
  return (
    <div onMouseDown={onMouseDown}
      onDoubleClick={(e) => { e.stopPropagation(); onDoubleClick?.(e); }}
      className={'absolute top-[5px] rounded-[6px] overflow-hidden group/clip transition-shadow ' + (dragging ? 'cursor-grabbing z-20' : 'cursor-grab')}
      style={{ left, width: width - 4, height: ROW_H - 14, background: `${color}1f`, border: `1px solid ${color}66`,
        boxShadow: selected || dragging ? `0 0 0 1.5px ${color}, 0 4px 14px ${color}33` : 'none', opacity: dim ? 0.5 : 1 }}
      title={label}>
      <div className="absolute left-0 top-0 bottom-0 w-[3px]" style={{ background: color, boxShadow: `0 0 6px ${color}aa` }} />
      <div className="absolute top-0 left-0 right-0 h-[15px] flex items-center gap-1 pl-2 pr-1.5" style={{ background: `linear-gradient(${color}26, ${color}05)` }}>
        <span className="font-mono text-[9px] tracking-wide truncate" style={{ color }}>{label}</span>
      </div>
      <div className="absolute left-[5px] right-[3px] bottom-[3px] top-[16px]">
        <ClipWave color={color} heights={bars} center={center} />
      </div>
      <ResizeHandle edge="l" color={color} onResizeStart={onResizeStart} />
      <ResizeHandle edge="r" color={color} onResizeStart={onResizeStart} />
    </div>
  );
}
