import React from 'react';
import { usePatternStore } from '../store/pattern-store';
import { IconPlay, IconStop, IconPanelL, IconPanelR, IconGear } from './icons';

interface TransportControlsProps {
  play: () => void;
  stop: () => void;
}

// Play/Stop + BPM éditable (drag vertical). Logique de drag reprise telle quelle de
// l'ancien composant Transport de Screen2Sandbox (pointer capture, 1px = 1 BPM).
function TransportControls({ play, stop }: TransportControlsProps) {
  const isPlaying = usePatternStore((s) => s.isPlaying);
  const bpm = usePatternStore((s) => s.pattern.bpm);
  const setBpm = usePatternStore((s) => s.setBpm);

  const dragRef = React.useRef<{ startY: number; startBpm: number } | null>(null);
  const onPointerDown = (e: React.PointerEvent) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    dragRef.current = { startY: e.clientY, startBpm: bpm };
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const d = dragRef.current;
    if (!d) return;
    const delta = Math.round(d.startY - e.clientY);
    setBpm(d.startBpm + delta);
  };
  const onPointerUp = (e: React.PointerEvent) => {
    dragRef.current = null;
    if (e.currentTarget.hasPointerCapture?.(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
  };
  const onPointerCancel = (e: React.PointerEvent) => {
    dragRef.current = null;
    if (e.currentTarget.hasPointerCapture?.(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
  };

  return (
    <div className="flex items-center gap-3 px-3 py-1.5 rounded-lg bg-deep border border-edge">
      <button
        className="w-9 h-9 rounded-md grid place-items-center bg-acid text-deep hover:brightness-110 transition"
        title={isPlaying ? 'Pause lecture' : 'Lecture'}
        aria-label={isPlaying ? 'Pause lecture' : 'Lecture'}
        onClick={isPlaying ? stop : play}
      >
        {isPlaying ? <IconStop s={18} /> : <IconPlay s={20} />}
      </button>
      <button
        className="w-9 h-9 rounded-md grid place-items-center text-muted hover:text-txt hover:bg-elevated transition"
        title="Stop"
        aria-label="Stop"
        onClick={stop}
      >
        <IconStop s={16} />
      </button>
      <div className="w-px h-7 bg-edge mx-0.5" />
      <div
        className="group flex items-baseline gap-1.5 pr-1 cursor-ns-resize select-none"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerCancel}
      >
        <span className="font-mono text-2xl font-bold tabular-nums leading-none group-hover:text-acid transition-colors">
          {bpm}
        </span>
        <span className="font-mono text-[10px] uppercase tracking-widest text-muted">bpm</span>
      </div>
    </div>
  );
}

interface TopBarProps {
  play: () => void;
  stop: () => void;
  onOpenSettings: () => void;
  leftOpen: boolean;
  rightOpen: boolean;
  onToggleLeft: () => void;
  onToggleRight: () => void;
}

export function TopBar({
  play,
  stop,
  onOpenSettings,
  leftOpen,
  rightOpen,
  onToggleLeft,
  onToggleRight,
}: TopBarProps) {
  const subGenre = usePatternStore((s) => s.pattern.subGenre);
  return (
    <header className="h-14 shrink-0 flex items-center gap-5 px-4 bg-surface border-b border-edge">
      {/* logo */}
      <div className="flex items-center gap-2.5">
        <div className="w-7 h-7 rounded-[5px] bg-deep border border-edge grid place-items-center">
          <div className="w-3 h-3 rotate-45 bg-acid" style={{ boxShadow: '0 0 8px #00ff9d99' }} />
        </div>
        <span className="font-mono text-[15px] font-bold tracking-tight">Sideseek</span>
      </div>

      <div className="w-px h-6 bg-edge" />

      {/* label projet : sous-genre courant (pas de pastille "non sauvegardé" — persistance = M5) */}
      <div className="flex items-center gap-2 text-sm text-muted">
        <span className="text-txt/90">Sandbox</span>
        <span className="font-mono text-[11px] text-acid">· {subGenre.replace(/-/g, ' ')}</span>
      </div>

      <div className="flex-1" />

      <TransportControls play={play} stop={stop} />

      <div className="flex-1" />

      {/* toggles panneaux + réglages */}
      <div className="flex items-center gap-1">
        <button
          className={
            'w-8 h-8 rounded-md grid place-items-center transition ' +
            (leftOpen ? 'text-acid bg-elevated' : 'text-muted hover:text-txt hover:bg-elevated')
          }
          title="Bibliothèque de presets"
          aria-label="Basculer le panneau presets"
          aria-pressed={leftOpen}
          onClick={onToggleLeft}
        >
          <IconPanelL s={17} />
        </button>
        <button
          className={
            'w-8 h-8 rounded-md grid place-items-center transition ' +
            (rightOpen ? 'text-acid bg-elevated' : 'text-muted hover:text-txt hover:bg-elevated')
          }
          title="Tuteur IA"
          aria-label="Basculer le panneau tuteur"
          aria-pressed={rightOpen}
          onClick={onToggleRight}
        >
          <IconPanelR s={17} />
        </button>
        <button
          className="w-8 h-8 rounded-md grid place-items-center text-muted hover:text-acid hover:bg-elevated transition"
          title="Paramètres"
          aria-label="Paramètres"
          onClick={onOpenSettings}
        >
          <IconGear s={16} />
        </button>
      </div>
    </header>
  );
}
