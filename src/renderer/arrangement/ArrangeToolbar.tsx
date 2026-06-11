import React from 'react';
import { useSongStore } from './song-store';
import { usePatternStore } from '../store/pattern-store';
import { IconCursor, IconPencil, IconScissors, IconHand, IconMagnet, IconLoop, IconZoomIn, IconZoomOut } from './icons';
import { IconChevron } from '../components/icons';

function ToolBtn({ children, active, disabled, title }: {
  children: React.ReactNode; active?: boolean; disabled?: boolean; title: string;
}) {
  return (
    <button
      title={title}
      disabled={disabled}
      className={
        'w-8 h-8 rounded-md grid place-items-center transition ' +
        (active ? 'bg-acid text-deep' : 'text-muted hover:text-txt hover:bg-elevated') +
        (disabled ? ' opacity-40 cursor-not-allowed hover:bg-transparent hover:text-muted' : '')
      }
    >
      {children}
    </button>
  );
}

// Barre d'outils de l'arrangement : envoi de la boucle courante, outils (sélection active,
// les autres en SP3), magnétisme/zoom visuels, chip de région bouclée, longueur du projet.
export function ArrangeToolbar() {
  const loop = useSongStore((s) => s.song.loop);
  const lengthBars = useSongStore((s) => s.song.lengthBars);

  const sendLoop = () => {
    useSongStore
      .getState()
      .addClipsFromPattern(usePatternStore.getState().pattern, useSongStore.getState().playheadBar);
  };

  return (
    <div className="h-12 shrink-0 flex items-center gap-3 px-4 bg-surface/60 border-b border-edge">
      <button
        onClick={sendLoop}
        className="flex items-center gap-1.5 h-8 px-3 rounded-md bg-acid text-deep font-mono text-[11px] font-semibold hover:brightness-110 transition"
        title="Envoyer la boucle courante dans l'arrangement"
      >
        <IconLoop s={14} />
        Envoyer la boucle
      </button>
      <div className="w-px h-6 bg-edge"></div>
      {/* outils */}
      <div className="flex items-center gap-1 p-1 rounded-lg bg-deep border border-edge">
        <ToolBtn active title="Sélection"><IconCursor s={16} /></ToolBtn>
        <ToolBtn disabled title="Dessiner un clip (à venir)"><IconPencil s={16} /></ToolBtn>
        <ToolBtn disabled title="Couper (à venir)"><IconScissors s={16} /></ToolBtn>
        <ToolBtn disabled title="Main / défilement (à venir)"><IconHand s={16} /></ToolBtn>
      </div>
      {/* snap (visuel) */}
      <button className="flex items-center gap-1.5 h-8 px-2.5 rounded-md bg-deep border border-edge text-acid hover:border-acid/40 transition" title="Magnétisme">
        <IconMagnet s={15} />
        <span className="font-mono text-[11px]">1/4</span>
        <IconChevron s={13} className="text-muted" />
      </button>
      <div className="w-px h-6 bg-edge"></div>
      {/* région bouclée */}
      {loop && (
        <div className="flex items-center gap-2 h-8 px-2.5 rounded-md bg-acid/10 border border-acid/30">
          <IconLoop s={14} className="text-acid" />
          <span className="font-mono text-[11px] text-acid">Loop {loop.start + 1}–{loop.end}</span>
        </div>
      )}
      <div className="flex-1"></div>
      {/* longueur projet */}
      <span className="font-mono text-[11px] text-muted">{lengthBars} mesures</span>
      <div className="w-px h-6 bg-edge"></div>
      {/* zoom (visuel) */}
      <div className="flex items-center gap-2 text-muted">
        <button className="w-7 h-7 rounded-md grid place-items-center hover:text-txt hover:bg-elevated transition"><IconZoomOut s={16} /></button>
        <div className="w-24 h-1 rounded-full bg-edge relative">
          <div className="absolute left-0 top-0 bottom-0 w-[46%] rounded-full bg-acid"></div>
          <div className="absolute top-1/2 -translate-y-1/2 w-2.5 h-2.5 rounded-full bg-txt" style={{ left: '46%' }}></div>
        </div>
        <button className="w-7 h-7 rounded-md grid place-items-center hover:text-txt hover:bg-elevated transition"><IconZoomIn s={16} /></button>
      </div>
    </div>
  );
}
