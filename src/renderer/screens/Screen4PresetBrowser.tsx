// ÉCRAN 4 — PresetBrowser en détail. Zoom sur la colonne de gauche.
import { ACID, MAGENTA } from '../theme';
import { IconPlay, IconSearch, IconPlus } from '../components/icons';
import { WaveMini, GridMini } from '../components/primitives';

interface Preset {
  name: string;
  cat: string;
  sub: string;
  bpm: string;
  src: string;
  kind: 'wave' | 'grid';
  col?: string;
  seed?: number[];
  rows?: number[][];
  open?: boolean;
}
const PRESETS: Preset[] = [
  { name: 'Industrial Kit 909', cat: 'Kit', sub: 'hard techno', bpm: '—', src: 'Shipped', kind: 'wave', col: MAGENTA, seed: [9, 3, 4, 2, 8, 3, 4, 2, 9, 3, 5, 2, 8, 3, 4, 2] },
  { name: 'Rumble Kick Mod', cat: 'Kit', sub: 'hard techno', bpm: '—', src: 'User', kind: 'wave', col: MAGENTA, seed: [9, 6, 3, 2, 2, 3, 4, 3, 2, 2, 3, 4, 5, 3, 2, 2], open: true },
  { name: 'Distorted Bass Stab', cat: 'Bass', sub: 'hard techno', bpm: '150', src: 'Shipped', kind: 'wave', col: ACID, seed: [4, 8, 9, 7, 5, 3, 6, 9, 8, 5, 4, 7, 9, 6, 4, 3] },
  { name: 'Acid 303 Roller', cat: 'Bass', sub: 'acid techno', bpm: '148', src: 'User', kind: 'wave', col: ACID, seed: [6, 3, 8, 5, 9, 4, 7, 3, 8, 5, 9, 4, 6, 3, 8, 5] },
  { name: 'Hoover Lead', cat: 'Lead', sub: 'hard techno', bpm: '150', src: 'Shipped', kind: 'wave', col: ACID, seed: [6, 7, 8, 9, 9, 8, 7, 6, 6, 7, 8, 9, 8, 7, 6, 5] },
  { name: 'Detuned Saw Lead', cat: 'Lead', sub: 'peak time', bpm: '150', src: 'Shipped', kind: 'wave', col: ACID, seed: [5, 8, 6, 9, 7, 9, 6, 8, 5, 8, 6, 9, 7, 9, 6, 8] },
  { name: 'Banger 150', cat: 'Pattern', sub: 'hard techno', bpm: '150', src: 'Shipped', kind: 'grid', rows: [[1, 0, 0, 0, 1, 0, 0, 0], [0, 0, 0, 0, 1, 0, 0, 0], [1, 1, 1, 1, 1, 1, 1, 1], [1, 0, 1, 1, 0, 0, 1, 0]] },
  { name: 'Warehouse Stomp', cat: 'Pattern', sub: 'schranz', bpm: '152', src: 'User', kind: 'grid', rows: [[1, 0, 0, 1, 1, 0, 0, 1], [0, 0, 1, 0, 0, 0, 1, 0], [1, 1, 1, 1, 1, 1, 1, 1], [0, 1, 0, 0, 1, 0, 0, 1]] },
];

function SrcBadge({ src }: { src: string }) {
  const user = src === 'User';
  return (
    <span
      className={
        'font-mono text-[9px] px-1.5 py-0.5 rounded uppercase tracking-wide shrink-0 ' +
        (user ? 'text-magenta bg-magenta/10 border border-magenta/20' : 'text-muted bg-deep border border-edge')
      }
    >
      {src}
    </span>
  );
}

function PresetRow({ p }: { p: Preset }) {
  return (
    <div
      className={
        'group rounded-xl border transition-colors p-2.5 cursor-pointer ' +
        (p.open ? 'bg-elevated border-acid/40' : 'bg-elevated border-edge hover:border-acid/40')
      }
    >
      <div className="flex items-center gap-3">
        {/* visualizer */}
        <div className="w-[88px] h-14 shrink-0 rounded-lg bg-deep border border-edge/60 flex items-center justify-center px-2 overflow-hidden">
          {p.kind === 'grid' ? <GridMini rows={p.rows} color={ACID} /> : <WaveMini color={p.col} seed={p.seed} />}
        </div>
        {/* meta */}
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="text-[13px] font-medium text-txt truncate">{p.name}</span>
          </div>
          <div className="text-[11px] text-muted mt-0.5">
            {p.sub} · <span className="font-mono">{p.bpm} BPM</span>
          </div>
          <div className="flex items-center gap-1.5 mt-1.5">
            <span className="font-mono text-[9px] px-1.5 py-0.5 rounded uppercase tracking-wide text-txt/70 bg-deep border border-edge">
              {p.cat}
            </span>
            <SrcBadge src={p.src} />
          </div>
        </div>
      </div>
      {/* actions (visibles au hover / forcées sur la card ouverte) */}
      <div
        className={
          'flex gap-2 overflow-hidden transition-all ' +
          (p.open
            ? 'mt-2.5 max-h-12 opacity-100'
            : 'max-h-0 opacity-0 group-hover:mt-2.5 group-hover:max-h-12 group-hover:opacity-100')
        }
      >
        <button className="flex-1 h-8 rounded-lg bg-acid text-deep text-[12px] font-semibold hover:brightness-110 transition flex items-center justify-center gap-1.5">
          <IconPlay s={13} /> Charger
        </button>
        <button className="px-3 h-8 rounded-lg bg-deep border border-edge text-muted text-[12px] hover:text-txt hover:border-edge/80 transition">
          Détail
        </button>
      </div>
    </div>
  );
}

export default function Screen4PresetBrowser() {
  const fams = ['Techno', 'Hardcore', 'Psy', 'Trance', 'DnB'];
  const cats = ['Tous', 'Kit', 'Bass', 'Lead', 'Pattern'];
  return (
    <div className="h-full dotgrid grid place-items-center p-6">
      <div className="w-full max-w-[380px] h-full max-h-[920px] flex flex-col bg-surface border border-edge rounded-2xl overflow-hidden">
        {/* header */}
        <div className="shrink-0 flex items-center justify-between px-4 h-14 border-b border-edge">
          <h2 className="text-[14px] font-semibold uppercase tracking-[0.16em] text-txt/90">Presets</h2>
          <button className="flex items-center gap-1.5 px-2.5 h-8 rounded-lg bg-acid/10 border border-acid/30 text-acid text-[12px] font-semibold hover:bg-acid/20 transition">
            <IconPlus s={15} /> Importer
          </button>
        </div>

        {/* recherche */}
        <div className="px-4 pt-3.5">
          <div className="flex items-center gap-2 h-9 px-3 rounded-lg bg-deep border border-edge focus-within:border-acid/40 transition text-muted">
            <IconSearch s={15} />
            <span className="text-[13px] flex-1">Rechercher un preset…</span>
            <kbd className="font-mono text-[10px] text-muted/60 px-1.5 py-0.5 rounded bg-surface border border-edge">⌘K</kbd>
          </div>
        </div>

        {/* filtres famille */}
        <div className="px-4 pt-3.5">
          <div className="flex gap-1.5 flex-wrap">
            {fams.map((f) => (
              <button
                key={f}
                className={
                  'px-3 h-7 rounded-full text-[12px] font-medium transition ' +
                  (f === 'Techno' ? 'bg-acid text-deep' : 'bg-deep border border-edge text-muted hover:text-txt hover:border-edge/80')
                }
              >
                {f}
              </button>
            ))}
          </div>
        </div>

        {/* filtres catégorie */}
        <div className="px-4 pt-3.5 pb-3 border-b border-edge">
          <div className="flex gap-4 text-[12px]">
            {cats.map((c) => (
              <button
                key={c}
                className={
                  'transition pb-1 ' +
                  (c === 'Tous' ? 'text-acid border-b-2 border-acid font-medium' : 'text-muted hover:text-txt border-b-2 border-transparent')
                }
              >
                {c}
              </button>
            ))}
          </div>
        </div>

        {/* liste */}
        <div className="flex-1 overflow-y-auto px-4 py-3 flex flex-col gap-2.5">
          {PRESETS.map((p) => (
            <PresetRow key={p.name} p={p} />
          ))}
          {/* skeletons de chargement */}
          {[0, 1].map((i) => (
            <div key={i} className="rounded-xl bg-elevated/50 border border-edge/50 p-2.5 animate-pulse">
              <div className="flex items-center gap-3">
                <div className="w-[88px] h-14 shrink-0 rounded-lg bg-deep/80" />
                <div className="flex-1 space-y-2">
                  <div className="h-3 w-2/3 rounded bg-deep/80" />
                  <div className="h-2.5 w-1/2 rounded bg-deep/60" />
                  <div className="h-3 w-1/3 rounded bg-deep/50" />
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* footer */}
        <div className="shrink-0 px-4 h-10 flex items-center justify-between border-t border-edge">
          <span className="font-mono text-[11px] text-muted">12 presets · 3 sources user</span>
          <div className="flex items-center gap-1.5 text-muted">
            <span className="w-1.5 h-1.5 rounded-full bg-magenta" />
            <span className="font-mono text-[10px]">user</span>
            <span className="w-1.5 h-1.5 rounded-full bg-muted/50 ml-1.5" />
            <span className="font-mono text-[10px]">shipped</span>
          </div>
        </div>
      </div>
    </div>
  );
}
