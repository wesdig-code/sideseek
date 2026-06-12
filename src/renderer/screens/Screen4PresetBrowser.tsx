// ÉCRAN 4 — PresetBrowser câblé (IPC presets:list + apply au store).
import { useEffect, useMemo, useState } from 'react';
import { usePatternStore } from '../store/pattern-store';
import { ACID, MAGENTA } from '../theme';
import { IconPlay, IconSearch, IconPlus } from '../components/icons';
import { WaveMini, GridMini } from '../components/primitives';
import { listPresets, openUserPresetDir } from '../presets/client';
import { applyPreset } from '../presets/apply';
import type { LoadedPreset, Preset, PresetScanResult, VoiceSound, LeadVoiceSound } from '../../shared/preset-schema';

// subGenre → famille (les 5 Tier-1). Inconnu → undefined (ne matche aucun filtre famille).
const FAMILY_BY_SUBGENRE: Record<string, string> = {
  'hard-techno': 'Techno',
  schranz: 'Techno',
  frenchcore: 'Hardcore',
  forest: 'Psy',
  trance: 'Trance',
  'drum-and-bass': 'DnB',
};
const FAMILIES = ['Techno', 'Hardcore', 'Psy', 'Trance', 'DnB'] as const;
const CATEGORIES = ['Kit', 'Bass', 'Pattern', 'Lead', 'Progression'] as const;
const CAT_LABEL: Record<Preset['category'], string> = { kit: 'Kit', bass: 'Bass', pattern: 'Pattern', lead: 'Lead', progression: 'Progression' };

// Seed visuel déterministe (0–9) à partir des paramètres numériques d'une voix.
function waveSeed(v: VoiceSound | LeadVoiceSound): number[] {
  const vals = [v.level, ...Object.values(v.synthParams), v.filter.resonance, v.sends.reverb, v.sends.delay];
  return Array.from({ length: 16 }, (_, i) => {
    const n = vals[i % vals.length];
    return Math.max(1, Math.round(n * 9));
  });
}

// Lignes GridMini (8 cols) à partir des steps réels du pattern.
function gridRows(p: Preset & { category: 'pattern' }): number[][] {
  return p.pattern.tracks.map((t) => Array.from({ length: 8 }, (_, i) => (t.steps[i] ? 1 : 0)));
}

// Ligne GridMini (8 cols) à partir de l'occupation des pas d'une progression.
function progRow(p: Preset & { category: 'progression' }): number[][] {
  if (!p.notes.length) return [new Array(8).fill(0)];
  return [Array.from({ length: 8 }, (_, i) => {
    const idx = Math.floor((i * p.notes.length) / 8);
    return p.notes[idx] && p.notes[idx].length > 0 ? 1 : 0;
  })];
}

function SrcBadge({ source }: { source: LoadedPreset['source'] }) {
  const user = source === 'user';
  return (
    <span
      className={
        'font-mono text-[9px] px-1.5 py-0.5 rounded uppercase tracking-wide shrink-0 ' +
        (user ? 'text-magenta bg-magenta/10 border border-magenta/20' : 'text-muted bg-deep border border-edge')
      }
    >
      {user ? 'User' : 'Shipped'}
    </span>
  );
}

function PresetRow({ item, catalog, numSteps }: { item: LoadedPreset; catalog: LoadedPreset[]; numSteps: 16 | 32 }) {
  const { preset, source } = item;
  const incompatible = preset.category === 'progression' && preset.numSteps !== numSteps;
  const bpm = preset.category === 'pattern' ? String(preset.pattern.bpm) : '—';
  const voiceForWave =
    preset.category === 'kit'
      ? preset.voices.kick
      : preset.category === 'bass'
        ? preset.voice
        : preset.category === 'lead'
          ? preset.voice
          : null;
  return (
    <div className="group rounded-xl border transition-colors p-2.5 cursor-pointer bg-elevated border-edge hover:border-acid/40">
      <div className="flex items-center gap-3">
        {/* visualizer */}
        <div className="w-[88px] h-14 shrink-0 rounded-lg bg-deep border border-edge/60 flex items-center justify-center px-2 overflow-hidden">
          {preset.category === 'pattern' ? (
            <GridMini rows={gridRows(preset)} color={ACID} />
          ) : preset.category === 'progression' ? (
            <GridMini rows={progRow(preset)} color={ACID} />
          ) : (
            <WaveMini color={preset.category === 'kit' ? MAGENTA : ACID} seed={voiceForWave ? waveSeed(voiceForWave) : undefined} />
          )}
        </div>
        {/* meta */}
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="text-[13px] font-medium text-txt truncate">{preset.name}</span>
          </div>
          <div className="text-[11px] text-muted mt-0.5">
            {preset.subGenre} · <span className="font-mono">{bpm} BPM</span>
          </div>
          <div className="flex items-center gap-1.5 mt-1.5">
            <span className="font-mono text-[9px] px-1.5 py-0.5 rounded uppercase tracking-wide text-txt/70 bg-deep border border-edge">
              {CAT_LABEL[preset.category]}
            </span>
            <SrcBadge source={source} />
          </div>
        </div>
      </div>
      {/* action (visible au hover) */}
      <div className="flex flex-col gap-1 overflow-hidden transition-all max-h-0 opacity-0 group-hover:mt-2.5 group-hover:max-h-16 group-hover:opacity-100">
        <button
          onClick={() => !incompatible && applyPreset(preset, catalog)}
          disabled={incompatible}
          title={incompatible ? `Ce preset nécessite un pattern ${preset.numSteps} pas` : `Charger « ${preset.name} » dans la sandbox`}
          className={
            'flex-1 h-8 rounded-lg text-[12px] font-semibold transition flex items-center justify-center gap-1.5 ' +
            (incompatible
              ? 'bg-deep border border-edge text-muted cursor-not-allowed'
              : 'bg-acid text-deep hover:brightness-110')
          }
        >
          <IconPlay s={13} /> Charger
        </button>
        {incompatible && (
          <span className="text-[10px] text-muted text-center">
            {`Nécessite un pattern ${preset.numSteps} pas`}
          </span>
        )}
      </div>
    </div>
  );
}

function Skeletons() {
  return (
    <>
      {[0, 1, 2].map((i) => (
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
    </>
  );
}

export default function Screen4PresetBrowser() {
  const numSteps = usePatternStore((s) => s.pattern.numSteps);
  const [scan, setScan] = useState<PresetScanResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [family, setFamily] = useState<string | null>(null);
  const [category, setCategory] = useState<(typeof CATEGORIES)[number]>('Kit');
  const [query, setQuery] = useState('');

  useEffect(() => {
    let alive = true;
    listPresets()
      .then((res) => alive && setScan(res))
      .catch((e: unknown) => alive && setError(e instanceof Error ? e.message : String(e)));
    return () => {
      alive = false;
    };
  }, []);

  const filtered = useMemo(() => {
    if (!scan) return [];
    const q = query.trim().toLowerCase();
    return scan.presets.filter(({ preset }) => {
      if (family && FAMILY_BY_SUBGENRE[preset.subGenre] !== family) return false;
      if (CAT_LABEL[preset.category] !== category) return false;
      if (q && !preset.name.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [scan, family, category, query]);

  const userCount = scan?.presets.filter((p) => p.source === 'user').length ?? 0;

  return (
    <div className="h-full flex flex-col bg-surface overflow-hidden">
        {/* header */}
        <div className="shrink-0 flex items-center justify-between px-4 h-14 border-b border-edge">
          <h2 className="text-[14px] font-semibold uppercase tracking-[0.16em] text-txt/90">Presets</h2>
          <button
            onClick={() => void openUserPresetDir()}
            title="Ouvrir le dossier des presets perso — déposez-y vos fichiers .json"
            className="flex items-center gap-1.5 px-2.5 h-8 rounded-lg bg-acid/10 border border-acid/30 text-acid text-[12px] font-semibold hover:bg-acid/20 transition"
          >
            <IconPlus s={15} /> Importer
          </button>
        </div>

        {/* recherche */}
        <div className="px-4 pt-3.5">
          <div className="flex items-center gap-2 h-9 px-3 rounded-lg bg-deep border border-edge focus-within:border-acid/40 transition text-muted">
            <IconSearch s={15} />
            <input
              type="search"
              name="preset-search"
              aria-label="Rechercher un preset"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Rechercher un preset…"
              className="text-[13px] flex-1 bg-transparent outline-none text-txt placeholder:text-muted"
            />
          </div>
        </div>

        {/* filtres famille */}
        <div className="px-4 pt-3.5">
          <div className="flex gap-1.5 flex-wrap">
            {FAMILIES.map((f) => (
              <button
                key={f}
                title={`Filtrer par famille ${f}${f === family ? ' (clic pour retirer le filtre)' : ''}`}
                onClick={() => setFamily((cur) => (cur === f ? null : f))}
                className={
                  'px-3 h-7 rounded-full text-[12px] font-medium transition ' +
                  (f === family ? 'bg-acid text-deep' : 'bg-deep border border-edge text-muted hover:text-txt hover:border-edge/80')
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
            {CATEGORIES.map((c) => (
              <button
                key={c}
                title={`Voir les presets de type ${c}`}
                onClick={() => setCategory(c)}
                className={
                  'transition pb-1 ' +
                  (c === category ? 'text-acid border-b-2 border-acid font-medium' : 'text-muted hover:text-txt border-b-2 border-transparent')
                }
              >
                {c}
              </button>
            ))}
          </div>
        </div>

        {/* liste */}
        <div className="flex-1 overflow-y-auto px-4 py-3 flex flex-col gap-2.5">
          {error ? (
            <div className="rounded-lg bg-danger/10 border border-danger/30 px-3 py-2.5 text-[12px] text-danger/90">
              Impossible de charger les presets : {error}
            </div>
          ) : !scan ? (
            <Skeletons />
          ) : filtered.length === 0 ? (
            <div className="text-[12px] text-muted px-1 py-4 text-center">Aucun preset ne correspond.</div>
          ) : (
            filtered.map((item) => <PresetRow key={item.preset.id} item={item} catalog={scan.presets} numSteps={numSteps} />)
          )}
        </div>

        {/* footer */}
        <div className="shrink-0 px-4 h-10 flex items-center justify-between border-t border-edge">
          <span className="font-mono text-[11px] text-muted">
            {scan ? `${scan.presets.length} presets · ${scan.invalid.length} invalides` : '…'}
          </span>
          <div className="flex items-center gap-1.5 text-muted">
            <span className="w-1.5 h-1.5 rounded-full bg-magenta" />
            <span className="font-mono text-[10px]">user ({userCount})</span>
            <span className="w-1.5 h-1.5 rounded-full bg-muted/50 ml-1.5" />
            <span className="font-mono text-[10px]">shipped</span>
          </div>
        </div>
    </div>
  );
}
