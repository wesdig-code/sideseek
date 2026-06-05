// ÉCRAN 1 — Layout principal (vue d'ensemble). Trois colonnes : PresetBrowser · Sandbox · ChatTutor.
import { ACID, MAGENTA } from '../theme';
import {
  IconPlay,
  IconStop,
  IconSearch,
  IconPlus,
  IconSend,
  IconLink,
  IconPanelL,
  IconPanelR,
  IconAlert,
} from '../components/icons';
import { Knob, Fader, StepCell, WaveMini, GridMini } from '../components/primitives';

const PLAYHEAD = 5;

/* ============ TOPBAR ============ */
function TopBar() {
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

      {/* projet */}
      <div className="flex items-center gap-2 text-sm text-muted">
        <span className="w-1.5 h-1.5 rounded-full bg-magenta" title="modifications non sauvegardées" />
        <span className="text-txt/90">untitled_warehouse_01</span>
        <span className="font-mono text-[11px] text-muted/70">·&nbsp;hard&nbsp;techno</span>
      </div>

      <div className="flex-1" />

      {/* transport central */}
      <div className="flex items-center gap-3 px-3 py-1.5 rounded-lg bg-deep border border-edge">
        <button
          className="w-9 h-9 rounded-md grid place-items-center bg-acid text-deep hover:brightness-110 transition"
          title="Lecture"
        >
          <IconPlay s={20} />
        </button>
        <button
          className="w-9 h-9 rounded-md grid place-items-center text-muted hover:text-txt hover:bg-elevated transition"
          title="Stop"
        >
          <IconStop s={16} />
        </button>
        <div className="w-px h-7 bg-edge mx-0.5" />
        <div className="flex items-baseline gap-1.5 pr-1">
          <span className="font-mono text-2xl font-bold tabular-nums leading-none">150</span>
          <span className="font-mono text-[10px] uppercase tracking-widest text-muted">bpm</span>
        </div>
      </div>

      <div className="flex-1" />

      {/* cpu meter */}
      <div className="flex items-center gap-2 text-muted">
        <span className="font-mono text-[10px] uppercase tracking-widest">cpu</span>
        <div className="flex items-end gap-[2px] h-5">
          {[3, 5, 4, 6, 5, 7, 4].map((h, i) => (
            <div
              key={i}
              className="w-[3px] rounded-sm"
              style={{ height: `${h * 12}%`, background: i > 4 ? '#ff5252' : '#00ff9d', opacity: 0.85 }}
            />
          ))}
        </div>
        <span className="font-mono text-[11px] text-txt tabular-nums">34%</span>
      </div>

      <div className="w-px h-6 bg-edge" />

      {/* toggles panneaux */}
      <div className="flex items-center gap-1">
        <button
          className="w-8 h-8 rounded-md grid place-items-center text-acid bg-elevated hover:bg-edge transition"
          title="Bibliothèque de presets"
        >
          <IconPanelL s={17} />
        </button>
        <button
          className="w-8 h-8 rounded-md grid place-items-center text-acid bg-elevated hover:bg-edge transition"
          title="Tuteur IA"
        >
          <IconPanelR s={17} />
        </button>
      </div>
    </header>
  );
}

/* ============ PRESET BROWSER (gauche) ============ */
interface Preset {
  name: string;
  cat: string;
  bpm: string;
  src: string;
  kind: 'wave' | 'grid';
  seed?: number[];
}
const PRESETS: Preset[] = [
  { name: 'Industrial Kit 909', cat: 'Kit', bpm: '—', src: 'Shipped', kind: 'wave', seed: [9, 3, 4, 2, 8, 3, 4, 2, 9, 3, 5, 2, 8, 3, 4, 2] },
  { name: 'Distorted Bass Stab', cat: 'Bass', bpm: '150', src: 'Shipped', kind: 'wave', seed: [4, 8, 9, 7, 5, 3, 6, 9, 8, 5, 4, 7, 9, 6, 4, 3] },
  { name: 'Hoover Lead', cat: 'Lead', bpm: '150', src: 'Shipped', kind: 'wave', seed: [6, 7, 8, 9, 9, 8, 7, 6, 6, 7, 8, 9, 8, 7, 6, 5] },
  { name: 'Banger 150', cat: 'Pattern', bpm: '150', src: 'Shipped', kind: 'grid' },
  { name: 'Rumble Kick Mod', cat: 'Kit', bpm: '—', src: 'User', kind: 'wave', seed: [9, 5, 3, 2, 2, 3, 4, 3, 2, 2, 3, 4, 5, 3, 2, 2] },
];

function CatTag({ children, src }: { children: React.ReactNode; src: string }) {
  const user = src === 'User';
  return (
    <span
      className={
        'font-mono text-[9px] px-1.5 py-0.5 rounded uppercase tracking-wide ' +
        (user ? 'text-magenta bg-magenta/10' : 'text-muted bg-deep border border-edge')
      }
    >
      {children}
    </span>
  );
}

function PresetCard({ p }: { p: Preset }) {
  return (
    <div className="group relative rounded-lg bg-elevated border border-edge hover:border-acid/40 transition-colors p-3 cursor-pointer">
      <div className="rounded-md bg-deep border border-edge/60 p-2 mb-2.5 grid place-items-center min-h-[44px]">
        {p.kind === 'grid' ? (
          <GridMini
            rows={[
              [1, 0, 0, 0, 1, 0, 0, 0],
              [0, 0, 0, 0, 1, 0, 0, 0],
              [1, 1, 1, 1, 1, 1, 1, 1],
              [1, 0, 1, 1, 0, 0, 1, 0],
            ]}
            color={ACID}
          />
        ) : (
          <WaveMini color={p.cat === 'Kit' ? MAGENTA : ACID} seed={p.seed} />
        )}
      </div>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="text-[13px] font-medium text-txt truncate">{p.name}</div>
          <div className="text-[11px] text-muted">
            Hard techno · <span className="font-mono">{p.bpm} BPM</span>
          </div>
        </div>
        <CatTag src={p.src}>{p.cat}</CatTag>
      </div>
      {/* hover actions */}
      <div className="absolute inset-x-2 bottom-2 flex gap-1.5 opacity-0 translate-y-1 group-hover:opacity-100 group-hover:translate-y-0 transition-all">
        <button className="flex-1 h-7 rounded-md bg-acid text-deep text-[11px] font-semibold hover:brightness-110 transition flex items-center justify-center gap-1">
          <IconPlay s={12} /> Charger
        </button>
        <button className="px-2.5 h-7 rounded-md bg-deep border border-edge text-muted text-[11px] hover:text-txt hover:border-edge/80 transition">
          Détail
        </button>
      </div>
    </div>
  );
}

function PresetBrowser() {
  const fams = ['Techno', 'Hardcore', 'Psy', 'Trance', 'DnB'];
  const cats = ['Tous', 'Kit', 'Bass', 'Lead', 'Pattern'];
  return (
    <aside className="w-[280px] shrink-0 flex flex-col bg-surface border-r border-edge">
      <div className="flex items-center justify-between px-4 h-12 shrink-0 border-b border-edge">
        <h2 className="text-[13px] font-semibold uppercase tracking-[0.14em] text-txt/90">Presets</h2>
        <button className="flex items-center gap-1 text-[11px] text-muted hover:text-acid transition font-medium">
          <IconPlus s={14} /> Importer
        </button>
      </div>

      {/* recherche */}
      <div className="px-3 pt-3">
        <div className="flex items-center gap-2 h-8 px-2.5 rounded-md bg-deep border border-edge text-muted">
          <IconSearch s={14} />
          <span className="text-[12px]">Rechercher…</span>
        </div>
      </div>

      {/* familles */}
      <div className="flex gap-1 px-3 pt-3 flex-wrap">
        {fams.map((f) => (
          <button
            key={f}
            className={
              'px-2.5 h-6 rounded-full text-[11px] font-medium transition ' +
              (f === 'Techno' ? 'bg-acid text-deep' : 'bg-deep border border-edge text-muted hover:text-txt')
            }
          >
            {f}
          </button>
        ))}
      </div>
      {/* sous-filtres */}
      <div className="flex gap-3 px-4 pt-3 text-[11px] border-b border-edge pb-3">
        {cats.map((c) => (
          <button
            key={c}
            className={'transition ' + (c === 'Tous' ? 'text-acid border-b border-acid pb-0.5' : 'text-muted hover:text-txt')}
          >
            {c}
          </button>
        ))}
      </div>

      <div className="flex-1 overflow-y-auto p-3 flex flex-col gap-2.5">
        {PRESETS.map((p) => (
          <PresetCard key={p.name} p={p} />
        ))}
        {/* skeleton de chargement */}
        <div className="rounded-lg bg-elevated/50 border border-edge/50 p-3 animate-pulse">
          <div className="h-[44px] rounded-md bg-deep/80 mb-2.5" />
          <div className="h-3 w-2/3 rounded bg-deep/80 mb-1.5" />
          <div className="h-2.5 w-1/2 rounded bg-deep/60" />
        </div>
      </div>

      <div className="shrink-0 px-4 h-9 flex items-center border-t border-edge">
        <span className="font-mono text-[10px] text-muted">12 presets · 3 sources user</span>
      </div>
    </aside>
  );
}

/* ============ SANDBOX (centre) ============ */
interface Lane {
  name: string;
  color: string;
  steps: number[];
  acc: number[];
  dim?: boolean;
}
const LANES: Lane[] = [
  { name: 'KICK', color: MAGENTA, steps: [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0], acc: [0, 4, 8, 12] },
  { name: 'CLAP', color: ACID, steps: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0], acc: [4, 12] },
  { name: 'HAT', color: ACID, steps: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], acc: [2, 6, 10, 14], dim: true },
  { name: 'BASS', color: ACID, steps: [1, 0, 1, 1, 0, 0, 1, 0, 1, 0, 1, 1, 0, 1, 0, 0], acc: [0, 8] },
];

function StepRow({ lane }: { lane: Lane }) {
  return (
    <div className="flex items-center gap-2">
      {/* track strip */}
      <div className="w-[120px] shrink-0 flex items-center justify-between pr-2">
        <div className="flex items-center gap-2">
          <span
            className="w-1 h-7 rounded-full"
            style={{ background: lane.color, boxShadow: `0 0 6px ${lane.color}77` }}
          />
          <div className="leading-none">
            <div className="font-mono text-[12px] font-medium tracking-wide">{lane.name}</div>
            <div className="text-[9px] text-muted mt-0.5">
              {lane.name === 'BASS' ? 'acid 303' : lane.name === 'HAT' ? 'closed' : lane.name === 'CLAP' ? 'analog' : '909 dist'}
            </div>
          </div>
        </div>
        <div className="flex gap-1">
          <button className="w-5 h-5 rounded text-[9px] font-mono grid place-items-center text-muted bg-deep border border-edge hover:text-txt transition">
            M
          </button>
          <button className="w-5 h-5 rounded text-[9px] font-mono grid place-items-center text-muted bg-deep border border-edge hover:text-acid transition">
            S
          </button>
        </div>
      </div>
      {/* steps en 4 groupes */}
      <div className="flex-1 grid grid-cols-4 gap-2">
        {[0, 1, 2, 3].map((g) => (
          <div key={g} className="grid grid-cols-4 gap-1.5">
            {[0, 1, 2, 3].map((j) => {
              const idx = g * 4 + j;
              return (
                <StepCell
                  key={idx}
                  active={!!lane.steps[idx]}
                  accent={lane.acc.includes(idx)}
                  color={lane.color}
                  dim={lane.dim && !lane.acc.includes(idx)}
                  playhead={idx === PLAYHEAD}
                />
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}

function Sandbox() {
  return (
    <main className="flex-1 min-w-0 flex flex-col bg-deep dotgrid">
      {/* transport sandbox */}
      <div className="h-12 shrink-0 flex items-center gap-4 px-5 border-b border-edge bg-surface/40">
        <span className="font-mono text-[11px] uppercase tracking-[0.16em] text-muted">Sandbox</span>
        <span className="px-2 py-0.5 rounded-full bg-acid/10 text-acid font-mono text-[10px] tracking-wide cursor-pointer hover:bg-acid/20 transition">
          hard techno
        </span>
        <div className="flex-1" />
        {/* swing */}
        <div className="flex items-center gap-2 text-muted">
          <span className="text-[11px] uppercase tracking-wider">Swing</span>
          <div className="w-20 h-1 rounded-full bg-edge relative">
            <div className="absolute left-0 top-0 bottom-0 w-[18%] rounded-full bg-acid" />
            <div className="absolute top-1/2 -translate-y-1/2 w-2.5 h-2.5 rounded-full bg-txt" style={{ left: '18%' }} />
          </div>
          <span className="font-mono text-[11px] text-txt tabular-nums">18%</span>
        </div>
        <div className="w-px h-6 bg-edge" />
        {/* steps */}
        <div className="flex items-center rounded-md bg-deep border border-edge overflow-hidden font-mono text-[11px]">
          <button className="px-3 h-7 bg-acid text-deep font-semibold">16</button>
          <button className="px-3 h-7 text-muted hover:text-txt transition">32</button>
        </div>
      </div>

      {/* grille */}
      <div className="flex-1 overflow-y-auto p-5">
        <div className="rounded-xl bg-surface border border-edge p-4">
          {/* numéros de pas */}
          <div className="flex items-center gap-2 mb-3">
            <div className="w-[120px] shrink-0" />
            <div className="flex-1 grid grid-cols-4 gap-2">
              {[0, 1, 2, 3].map((g) => (
                <div key={g} className="grid grid-cols-4 gap-1.5">
                  {[1, 2, 3, 4].map((n) => {
                    const idx = g * 4 + (n - 1);
                    return (
                      <div
                        key={n}
                        className={'text-center font-mono text-[9px] ' + (idx === PLAYHEAD ? 'text-acid' : 'text-muted/60')}
                      >
                        {idx + 1}
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
          <div className="flex flex-col gap-2.5">
            {LANES.map((l) => (
              <StepRow key={l.name} lane={l} />
            ))}
          </div>
        </div>

        {/* master rack */}
        <div className="mt-4 rounded-xl bg-surface border border-edge p-4">
          <div className="flex items-center gap-2 mb-3">
            <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted">Master rack</span>
            <div className="flex-1 h-px bg-edge" />
          </div>
          <div className="flex items-center gap-6">
            {/* sidechain + ducking */}
            <div className="flex items-center gap-4 pr-6 border-r border-edge">
              <Knob value={0.7} label="Amount" display="70%" color={MAGENTA} size={52} />
              <div className="flex flex-col gap-1.5">
                <span className="font-mono text-[10px] uppercase tracking-wide text-magenta">Sidechain</span>
                {/* visualiseur de ducking rythmé */}
                <div className="flex items-end gap-[3px] h-7">
                  {[0, 1, 2, 3].map((b) => (
                    <div key={b} className="flex items-end gap-[2px]">
                      {[6, 4, 3, 2].map((h, i) => (
                        <div
                          key={i}
                          className="w-[3px] rounded-sm bg-magenta"
                          style={{ height: `${h * 14}%`, opacity: b === 1 && i === 0 ? 1 : 0.4 + i * 0.12 }}
                        />
                      ))}
                    </div>
                  ))}
                </div>
                <span className="text-[9px] text-muted">ducking · trig kick</span>
              </div>
            </div>
            {/* reverb */}
            <div className="flex items-center gap-4 pr-6 border-r border-edge">
              <Knob value={0.4} label="Size" display="0.4s" size={48} />
              <Knob value={0.28} label="Mix" display="28%" size={48} />
              <span className="font-mono text-[10px] uppercase tracking-wide text-muted">Reverb</span>
            </div>
            {/* delay */}
            <div className="flex items-center gap-4">
              <Knob value={0.375} label="Time" display="3/8" size={48} />
              <Knob value={0.45} label="Fdbk" display="45%" size={48} />
              <span className="font-mono text-[10px] uppercase tracking-wide text-muted">Delay</span>
            </div>
            <div className="flex-1" />
            {/* master out */}
            <div className="flex items-center gap-3 pl-6 border-l border-edge">
              <Fader value={0.78} label="L" />
              <Fader value={0.74} label="R" />
              <div className="leading-none">
                <div className="font-mono text-[11px] text-acid tabular-nums">-3.2 dB</div>
                <div className="text-[9px] uppercase tracking-wide text-muted mt-1">Master out</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}

/* ============ CHAT TUTOR (droite) ============ */
function Bubble({ children }: { children: React.ReactNode }) {
  return (
    <div className="self-end max-w-[85%] rounded-2xl rounded-br-md bg-elevated border border-edge px-3.5 py-2.5 text-[13px] leading-relaxed text-txt/95">
      {children}
    </div>
  );
}
function TutorMsg({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex gap-2.5 max-w-[92%]">
      <div className="w-6 h-6 shrink-0 rounded-md bg-deep border border-acid/40 grid place-items-center mt-0.5">
        <div className="w-2.5 h-2.5 rounded-full" style={{ background: ACID, boxShadow: '0 0 6px #00ff9d' }} />
      </div>
      <div className="text-[13px] leading-relaxed text-txt/90 space-y-2">{children}</div>
    </div>
  );
}
function LoadCard() {
  return (
    <div className="rounded-xl bg-deep border border-acid/30 overflow-hidden">
      <div className="px-3 pt-3 pb-2 flex items-start justify-between gap-2">
        <div>
          <div className="text-[12px] font-semibold text-txt">Kick frenchcore</div>
          <div className="text-[10px] text-muted font-mono">frenchcore · 148 BPM · distorted</div>
        </div>
        <span className="font-mono text-[9px] px-1.5 py-0.5 rounded bg-magenta/10 text-magenta uppercase">Kit</span>
      </div>
      <div className="px-3 pb-2">
        <WaveMini color={MAGENTA} seed={[9, 4, 2, 2, 8, 3, 2, 2, 9, 4, 2, 2, 8, 3, 2, 2]} />
      </div>
      <button className="w-full h-9 bg-acid text-deep text-[12px] font-semibold flex items-center justify-center gap-1.5 hover:brightness-110 transition">
        <IconPlay s={13} /> Charger ce kick
      </button>
    </div>
  );
}
function ChatTutor() {
  return (
    <aside className="w-[400px] shrink-0 flex flex-col bg-surface border-l border-edge">
      {/* header */}
      <div className="h-12 shrink-0 flex items-center gap-3 px-4 border-b border-edge">
        <div className="w-8 h-8 rounded-lg bg-deep border border-edge grid place-items-center overflow-hidden">
          <div
            className="w-4 h-4 rotate-45"
            style={{ background: `linear-gradient(135deg, ${ACID}, #0a8f5c)`, boxShadow: '0 0 8px #00ff9d66' }}
          />
        </div>
        <div className="leading-tight">
          <div className="text-[13px] font-semibold">Mentor</div>
          <div className="text-[10px] text-muted">Tuteur prod électronique</div>
        </div>
        <div className="flex-1" />
        <span className="flex items-center gap-1.5 px-2 py-1 rounded-md bg-deep border border-edge font-mono text-[10px] text-acid">
          <span className="w-1.5 h-1.5 rounded-full bg-acid" style={{ boxShadow: '0 0 5px #00ff9d' }} /> Claude
        </span>
      </div>

      {/* thread */}
      <div className="flex-1 overflow-y-auto px-4 py-5 flex flex-col gap-4">
        <Bubble>Mon kick manque de punch, il se perd dans le mix sur du 150. Comment le rendre plus présent&nbsp;?</Bubble>

        <TutorMsg>
          <p>Trois leviers, du plus rapide au plus fin&nbsp;:</p>
          <p className="text-txt/75">
            1. <span className="text-acid">Transient</span> — pousse l'attaque (clic 2–5&nbsp;kHz) pour qu'il perce. 2.{' '}
            <span className="text-acid">Saturation</span> légère sur le bas-médium pour ajouter des harmoniques audibles sur
            petites enceintes. 3. <span className="text-acid">Sidechain</span> la basse au kick — c'est souvent ça qui
            «&nbsp;libère&nbsp;» la place. Tu en as déjà 70&nbsp;%, monte un poil le release.
          </p>
        </TutorMsg>

        <TutorMsg>
          <p className="text-txt/75">
            Sinon, pour du 150 bien sale, un kick frenchcore distordu fait le job direct. Je te le charge&nbsp;?
          </p>
          <LoadCard />
        </TutorMsg>

        <Bubble>Vas-y charge, je veux entendre.</Bubble>

        {/* message d'erreur */}
        <div className="self-stretch flex items-center gap-2.5 rounded-lg bg-danger/10 border border-danger/30 px-3 py-2.5 text-[12px] text-danger/90">
          <IconAlert s={15} />
          <span className="flex-1">
            Ollama injoignable sur <span className="font-mono">localhost:11434</span>. Réponse via Claude.
          </span>
          <button className="font-mono text-[11px] underline underline-offset-2 hover:text-danger">Réessayer</button>
        </div>

        {/* streaming skeleton */}
        <TutorMsg>
          <div className="space-y-1.5 pt-0.5">
            <div className="h-2.5 w-44 rounded bg-edge animate-pulse" />
            <div className="h-2.5 w-36 rounded bg-edge animate-pulse" />
          </div>
        </TutorMsg>
      </div>

      {/* input */}
      <div className="shrink-0 p-3 border-t border-edge">
        <div className="flex items-center gap-1.5 mb-2 text-[10px] text-acid/80">
          <IconLink s={13} />
          <span>
            Le tuteur voit ton pattern courant <span className="text-muted">· hard techno · 150 BPM · 16 pas</span>
          </span>
        </div>
        <div className="rounded-xl bg-deep border border-edge focus-within:border-acid/40 transition-colors p-2.5">
          <div className="text-[13px] text-muted min-h-[40px]">Pose une question à ton mentor…</div>
          <div className="flex items-center justify-between mt-1">
            <span className="font-mono text-[10px] text-muted/60">⏎ envoyer · ⇧⏎ ligne</span>
            <button className="w-8 h-8 rounded-lg bg-acid text-deep grid place-items-center hover:brightness-110 transition">
              <IconSend s={16} />
            </button>
          </div>
        </div>
      </div>
    </aside>
  );
}

/* ============ ÉCRAN ============ */
export default function Screen1Layout() {
  return (
    <div className="h-full flex flex-col">
      <TopBar />
      <div className="flex-1 flex min-h-0">
        <PresetBrowser />
        <Sandbox />
        <ChatTutor />
      </div>
    </div>
  );
}
