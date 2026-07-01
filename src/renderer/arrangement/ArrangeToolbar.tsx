import React from 'react';
import { useSongStore } from './song-store';
import { usePatternStore } from '../store/pattern-store';
import { useUiStore } from '../store/ui-store';
import { IconCursor, IconPencil, IconScissors, IconHand, IconMagnet, IconLoop, IconZoomIn, IconZoomOut, IconToStart } from './icons';
import { IconChevron, IconClose } from '../components/icons';
import { ExportButton } from './ExportButton';

function ToolBtn({ children, active, disabled, title, onClick }: {
  children: React.ReactNode; active?: boolean; disabled?: boolean; title: string; onClick?: () => void;
}) {
  return (
    <button
      title={title}
      disabled={disabled}
      onClick={onClick}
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

// Barre d'outils de l'arrangement : envoi de la boucle, outils (sélection/crayon/ciseaux/main),
// snap configurable (1/2/4 mes.), chip de région bouclée, longueur du projet, zoom.
export function ArrangeToolbar() {
  const loop = useSongStore((s) => s.song.loop);
  const lengthBars = useSongStore((s) => s.song.lengthBars);
  const setLoop = useSongStore((s) => s.setLoop);
  const seek = useSongStore((s) => s.seek);
  const zoom = useUiStore((s) => s.zoom);
  const setZoom = useUiStore((s) => s.setZoom);
  const tool = useUiStore((s) => s.tool);
  const setTool = useUiStore((s) => s.setTool);
  const snapBars = useUiStore((s) => s.snapBars);
  const setSnapBars = useUiStore((s) => s.setSnapBars);
  const cycleSnap = () => setSnapBars(snapBars === 1 ? 2 : snapBars === 2 ? 4 : 1);

  const sendLoop = () => {
    useSongStore.getState().appendLoopFromPattern(usePatternStore.getState().pattern);
  };

  // Bouton Loop on/off (#36) : sans région → en crée une par défaut (4 premières mesures,
  // bornée à la longueur du morceau) ; avec région → l'efface (retour à la boucle du morceau entier).
  const toggleLoop = () => (loop ? setLoop(null) : setLoop({ start: 0, end: Math.min(4, lengthBars) }));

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
      {/* retour au début (#30) */}
      <button
        onClick={() => seek(0)}
        className="w-8 h-8 rounded-md grid place-items-center text-muted hover:text-txt hover:bg-elevated transition"
        title="Revenir au début (mesure 1)"
        aria-label="Revenir au début"
      >
        <IconToStart s={16} />
      </button>
      <div className="w-px h-6 bg-edge"></div>
      {/* outils */}
      <div className="flex items-center gap-1 p-1 rounded-lg bg-deep border border-edge">
        <ToolBtn active={tool === 'select'} onClick={() => setTool('select')} title="Sélection"><IconCursor s={16} /></ToolBtn>
        <ToolBtn active={tool === 'draw'} onClick={() => setTool('draw')} title="Dessiner un clip"><IconPencil s={16} /></ToolBtn>
        <ToolBtn active={tool === 'cut'} onClick={() => setTool('cut')} title="Couper"><IconScissors s={16} /></ToolBtn>
        <ToolBtn active={tool === 'hand'} onClick={() => setTool('hand')} title="Main / défilement"><IconHand s={16} /></ToolBtn>
      </div>
      {/* snap */}
      <button onClick={cycleSnap} className="flex items-center gap-1.5 h-8 px-2.5 rounded-md bg-deep border border-edge text-acid hover:border-acid/40 transition" title="Magnétisme — clic pour changer">
        <IconMagnet s={15} />
        <span className="font-mono text-[11px]">{snapBars} mes.</span>
        <IconChevron s={13} className="text-muted" />
      </button>
      {/* bouton Loop on/off (#36) — découvrable, complète le glisser sur la bande de la règle */}
      <button
        onClick={toggleLoop}
        className={
          'flex items-center gap-1.5 h-8 px-2.5 rounded-md border transition ' +
          (loop
            ? 'bg-acid/15 border-acid/40 text-acid'
            : 'bg-deep border-edge text-muted hover:text-txt hover:border-acid/40')
        }
        title={loop ? 'Désactiver la boucle' : 'Boucler une région (glisser sur la règle pour ajuster)'}
        aria-pressed={!!loop}
      >
        <IconLoop s={15} />
        <span className="font-mono text-[11px]">Loop</span>
      </button>
      <div className="w-px h-6 bg-edge"></div>
      {/* région bouclée + croix d'effacement */}
      {loop && (
        <div className="flex items-center gap-1.5 h-8 pl-2.5 pr-1.5 rounded-md bg-acid/10 border border-acid/30">
          <span className="font-mono text-[11px] text-acid">Loop {loop.start + 1}–{loop.end}</span>
          <button
            onClick={() => setLoop(null)}
            className="w-5 h-5 grid place-items-center rounded text-acid/80 hover:text-acid hover:bg-acid/15 transition"
            title="Effacer la boucle"
            aria-label="Effacer la boucle"
          >
            <IconClose s={12} />
          </button>
        </div>
      )}
      <div className="flex-1"></div>
      {/* export audio (#38) */}
      <ExportButton />
      <div className="w-px h-6 bg-edge"></div>
      {/* longueur projet */}
      <span className="font-mono text-[11px] text-muted">{lengthBars} mesures</span>
      <div className="w-px h-6 bg-edge"></div>
      {/* zoom */}
      <div className="flex items-center gap-2 text-muted">
        <button onClick={() => setZoom(zoom - 0.25)} className="w-7 h-7 rounded-md grid place-items-center hover:text-txt hover:bg-elevated transition" title="Dézoomer"><IconZoomOut s={16} /></button>
        <input
          type="range"
          min={0.5}
          max={2}
          step={0.25}
          value={zoom}
          onChange={(e) => setZoom(Number(e.target.value))}
          aria-label="Zoom"
          className="w-24 accent-acid"
        />
        <button onClick={() => setZoom(zoom + 0.25)} className="w-7 h-7 rounded-md grid place-items-center hover:text-txt hover:bg-elevated transition" title="Zoomer"><IconZoomIn s={16} /></button>
      </div>
    </div>
  );
}
