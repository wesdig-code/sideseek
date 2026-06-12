import { usePatternStore } from '../store/pattern-store';
import { useUiStore } from '../store/ui-store';
import { useSongStore } from '../arrangement/song-store';
import { IconPlay, IconStop, IconPanelL, IconPanelR, IconGear } from './icons';
import { ProjectMenu } from './ProjectMenu';

interface TransportControlsProps {
  play: () => void;
  stop: () => void;
}

// Petit bouton d'incrément BPM (±1/±2/±4).
function BpmStep({ delta, onClick }: { delta: number; onClick: () => void }) {
  const label = delta > 0 ? `+${delta}` : `${delta}`;
  return (
    <button
      className="w-7 h-[18px] rounded grid place-items-center font-mono text-[10px] leading-none text-muted bg-surface border border-edge hover:text-acid hover:border-acid/40 active:bg-elevated transition tabular-nums"
      title={`BPM ${label}`}
      aria-label={`BPM ${label}`}
      onClick={onClick}
    >
      {label}
    </button>
  );
}

// Play/Pause (toggle) + BPM réglable par boutons +1/+2/+4 et -1/-2/-4.
function TransportControls({ play, stop }: TransportControlsProps) {
  const isPlaying = usePatternStore((s) => s.isPlaying);
  const view = useUiStore((s) => s.view);
  const patternBpm = usePatternStore((s) => s.pattern.bpm);
  const setPatternBpm = usePatternStore((s) => s.setBpm);
  const songBpm = useSongStore((s) => s.song.bpm);
  const setSongBpm = useSongStore((s) => s.setBpm);
  const inArrangement = view !== 'sandbox';
  const bpm = inArrangement ? songBpm : patternBpm;
  const setBpm = inArrangement ? setSongBpm : setPatternBpm;
  const nudge = (d: number) => setBpm(bpm + d);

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
      <div className="w-px h-7 bg-edge mx-0.5" />
      {/* décréments */}
      <div className="flex flex-col gap-0.5">
        <BpmStep delta={-1} onClick={() => nudge(-1)} />
        <BpmStep delta={-2} onClick={() => nudge(-2)} />
      </div>
      <BpmStep delta={-4} onClick={() => nudge(-4)} />
      {/* valeur */}
      <div className="flex items-baseline gap-1.5 px-1 select-none">
        <span className="font-mono text-2xl font-bold tabular-nums leading-none">{bpm}</span>
        <span className="font-mono text-[10px] uppercase tracking-widest text-muted">bpm</span>
      </div>
      {/* incréments */}
      <BpmStep delta={4} onClick={() => nudge(4)} />
      <div className="flex flex-col gap-0.5">
        <BpmStep delta={1} onClick={() => nudge(1)} />
        <BpmStep delta={2} onClick={() => nudge(2)} />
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
  const view = useUiStore((s) => s.view);
  const setView = useUiStore((s) => s.setView);
  const tabCls = (active: boolean) =>
    active
      ? 'px-3 h-7 rounded-md bg-elevated text-acid border border-acid/30'
      : 'px-3 h-7 rounded-md text-muted hover:text-txt hover:bg-elevated transition';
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

      {/* menu projet (nom + pastille non-sauvegardé) + sous-genre courant */}
      <div className="flex items-center gap-2 text-sm text-muted">
        <ProjectMenu />
        <span className="font-mono text-[11px] text-acid">· {subGenre.replace(/-/g, ' ')}</span>
      </div>

      {/* onglets de vue */}
      <div className="flex items-center gap-1 font-mono text-[11px]">
        <button onClick={() => setView('sandbox')} className={tabCls(view === 'sandbox')}>
          Sandbox
        </button>
        <button onClick={() => setView('arrangement')} className={tabCls(view === 'arrangement')}>
          Arrangement
        </button>
        <button onClick={() => setView('mixage')} className={tabCls(view === 'mixage')}>
          Mixage
        </button>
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
