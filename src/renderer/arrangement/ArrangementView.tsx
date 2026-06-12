import React from 'react';
import { useSongStore } from './song-store';
import { useUiStore } from '../store/ui-store';
import { ACID } from '../theme';
import { LANES } from './lanes';
import { Ruler } from './Ruler';
import { Lane } from './Lane';
import { TrackHeader } from './TrackHeader';
import { ArrangeToolbar } from './ArrangeToolbar';
import { StatusBar } from './StatusBar';
import { ClipEditor } from './ClipEditor';
import { IconAddTrack } from './icons';
import { RULER_H, HEADER_W } from './constants';
import { useBarW } from './useBarW';
import { useClipKeyboard } from './useClipKeyboard';

// Zone de travail : grille collante (en-têtes + règle figés) et playhead qui défile avec le contenu.
function ArrangeZone() {
  const lengthBars = useSongStore((s) => s.song.lengthBars);
  const playheadBar = useSongStore((s) => s.playheadBar);
  const barW = useBarW();
  const tlW = barW * lengthBars;
  const tool = useUiStore((s) => s.tool);

  const onMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (tool !== 'hand') return;
    const el = e.currentTarget;
    const startX = e.clientX;
    const startScroll = el.scrollLeft;
    const onMove = (ev: MouseEvent) => { el.scrollLeft = startScroll - (ev.clientX - startX); };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  return (
    <div
      className={'flex-1 min-h-0 overflow-auto relative bg-deep dotgrid' + (tool === 'hand' ? ' cursor-grab' : '')}
      onMouseDown={onMouseDown}
    >
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: `${HEADER_W}px ${tlW}px`,
          gridAutoRows: 'min-content',
          position: 'relative',
          width: HEADER_W + tlW,
        }}
      >
        {/* coin haut-gauche */}
        <div
          className="sticky top-0 left-0 z-40 bg-surface border-b border-r border-edge flex items-center justify-between px-3"
          style={{ height: RULER_H }}
        >
          <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-muted">Pistes · {LANES.length}</span>
          <button disabled className="text-muted/50 cursor-not-allowed" title="Ajouter une piste (à venir)">
            <IconAddTrack s={16} />
          </button>
        </div>
        {/* règle */}
        <div className="z-30" style={{ position: 'sticky', top: 0 }}>
          <Ruler />
        </div>
        {/* pistes */}
        {LANES.map((meta, i) => (
          <React.Fragment key={meta.name}>
            <TrackHeader meta={meta} idx={i} />
            <Lane meta={meta} />
          </React.Fragment>
        ))}

        {/* playhead (scrolle avec le contenu) */}
        <div className="absolute z-[35] pointer-events-none" style={{ left: HEADER_W + playheadBar * barW, top: 0, bottom: 0 }}>
          <div className="absolute top-0 bottom-0 w-px" style={{ background: ACID, boxShadow: `0 0 8px ${ACID}` }}></div>
          <div className="absolute -left-[5px]" style={{ top: 0 }}>
            <div
              className="w-0 h-0 border-l-[5px] border-r-[5px] border-t-[7px] border-l-transparent border-r-transparent"
              style={{ borderTopColor: ACID }}
            ></div>
          </div>
        </div>
      </div>
    </div>
  );
}

// Vue Arrangement complète : toolbar · zone de travail · barre d'état.
export default function ArrangementView() {
  useClipKeyboard();
  return (
    <div className="h-full flex flex-col">
      <ArrangeToolbar />
      <ArrangeZone />
      <ClipEditor />
      <StatusBar />
    </div>
  );
}
