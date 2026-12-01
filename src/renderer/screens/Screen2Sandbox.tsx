// ÉCRAN 2 — Sandbox en détail. Câblée au store Zustand (M1b). Audio câblé (M2b).
import { useMemo, useState } from 'react';
import { ACID, MAGENTA } from '../theme';
import { IconBolt } from '../components/icons';
import { Knob, Fader, StepCell, VuMeter, PresetSelect } from '../components/primitives';
import { usePatternStore } from '../store/pattern-store';
import { TRACK_VOICE_TYPES, trackVoiceType, trackParamKeys } from '../../shared/schema';
import type { Role } from '../../shared/schema';
import type { LoadedPreset } from '../../shared/preset-schema';
import { useVoiceCatalog } from '../presets/useVoiceCatalog';
import { voiceOptionsForRole } from '../presets/voiceOptions';
import { MelodyEditor } from '../components/MelodyEditor';
import { loadSampleBuffer } from '../audio/sample-cache';
import { useSampleStatus } from '../store/sample-status';

/* ---- Maps rôle → affichage ---- */
const ROLE_META: Record<Role, { name: string; color: string; synth: string }> = {
  kick: { name: 'KICK', color: MAGENTA, synth: '909 dist' },
  clap: { name: 'CLAP', color: ACID, synth: 'analog' },
  hat:  { name: 'HAT',  color: ACID, synth: 'closed' },
  bass: { name: 'BASS', color: ACID, synth: 'acid 303' },
};

// Libellé affiché dans la dropdown tant qu'aucun preset n'a été explicitement chargé
// (le son courant est alors celui par défaut de l'instrument, pas un preset nommé).
const DEFAULT_PRESET_LABEL = 'Défaut';

/* ---- Presets de swing (groove) — repères pour débuter ----
   Le swing retarde un pas sur deux : 0 % = droit/mécanique, plus on monte plus ça « balance ».
   Valeurs rondes et nommées plutôt qu'un slider libre. */
const SWING_PRESETS: { name: string; value: number; hint: string }[] = [
  { name: 'Droit', value: 0, hint: 'aucun swing — grille mécanique (hard techno, hardcore)' },
  { name: 'Léger', value: 0.15, hint: 'groove subtil, ça respire sans s\'entendre' },
  { name: 'Groove', value: 0.3, hint: 'balancement net (house, techno groovy)' },
  { name: 'Shuffle', value: 0.5, hint: 'shuffle marqué, feel triolet (garage, breaks)' },
];

/* ---- Pretty knob labels ---- */
const SYNTH_LABELS: Record<string, string> = {
  tune: 'Tune', decay: 'Decay', punch: 'Punch', drive: 'Drive',
  tone: 'Tone', spread: 'Spread', body: 'Body',
  hpf: 'HPF', pan: 'Pan',
  cutoff: 'Cutoff', reso: 'Reso', glide: 'Glide', env: 'Env',
  sub: 'Sub', snap: 'Snap', detune: 'Detune',
};

/* ---- Infobulles par paramètre (le même nom diffère selon la voix) ---- */
const SYNTH_HINTS: Record<Role, Record<string, string>> = {
  kick: {
    tune: 'Hauteur du kick (grave ↔ aigu)',
    decay: 'Longueur du kick (court ↔ long, « boomy »)',
    punch: 'Claque/attaque — le « clic » de l’enveloppe de pitch',
    drive: 'Saturation/distorsion — plus agressif et présent',
    sub: 'Longueur/rondeur du sub (chute de pitch)',
  },
  clap: {
    tone: 'Brillance du clap (filtre passe-bande)',
    decay: 'Longueur de la traîne du clap',
    spread: 'Écart entre les 3 couches (serré ↔ large)',
    body: 'Épaisseur/résonance du corps',
    snap: 'Niveau du « tac » de bruit',
  },
  hat: {
    decay: 'Longueur (closed court ↔ open long)',
    tone: 'Couleur/brillance (résonance du passe-haut)',
    hpf: 'Coupe-bas — enlève le grave, hat plus fin',
    pan: 'Position stéréo (gauche ↔ droite)',
    tune: 'Hauteur du cluster métallique',
  },
  bass: {
    cutoff: 'Ouverture du filtre — étouffé ↔ brillant',
    reso: 'Résonance du filtre — l’accent « acid » au point de coupure',
    glide: 'Glissando (portamento) entre les notes',
    env: 'Intensité du balayage du filtre par l’enveloppe',
    detune: 'Désaccord des oscillateurs (épaisseur reese)',
  },
};

/* ============ BARRE SANDBOX (vue · swing · pas · sous-genre) ============ */
function SandboxBar({ view, onView }: { view: 'beat' | 'melody'; onView: (v: 'beat' | 'melody') => void }) {
  const swing = usePatternStore((s) => s.pattern.swing);
  const numSteps = usePatternStore((s) => s.pattern.numSteps);
  const setSwing = usePatternStore((s) => s.setSwing);
  const setNumSteps = usePatternStore((s) => s.setNumSteps);

  // On ne surligne un preset que si la valeur courante lui correspond EXACTEMENT
  // (le « plus proche » mentait : 0.26 surlignait Groove à 30 %, cf. issue #12).
  // Sinon (valeur custom, p. ex. réglée par le tuteur), on affiche le % réel.
  const matchedSwing = SWING_PRESETS.find((p) => p.value === swing);

  return (
    <div className="flex items-center gap-5 px-6 h-16 rounded-2xl bg-surface border border-edge">
      {/* toggle Beat / Mélodie */}
      <div className="flex items-center rounded-lg bg-deep border border-edge overflow-hidden font-mono text-[12px]">
        <button
          onClick={() => onView('beat')}
          title="Vue Beat — séquenceur rythmique (kick, clap, hat, bass)"
          aria-pressed={view === 'beat'}
          className={`px-3 h-9 font-semibold transition ${view === 'beat' ? 'bg-acid text-deep' : 'text-muted hover:text-txt hover:bg-elevated'}`}
        >
          Beat
        </button>
        <button
          onClick={() => onView('melody')}
          title="Vue Mélodie — piano roll pour la ligne lead / les accords"
          aria-pressed={view === 'melody'}
          className={`px-3 h-9 font-semibold transition ${view === 'melody' ? 'bg-acid text-deep' : 'text-muted hover:text-txt hover:bg-elevated'}`}
        >
          Mélodie
        </button>
      </div>

      <div className="w-px h-8 bg-edge" />

      {/* swing — presets de groove (les noms se passent de label ; valeur en tooltip) */}
      <div className="flex items-center rounded-lg bg-deep border border-edge overflow-hidden font-mono text-[11px]">
        {SWING_PRESETS.map((p) => {
          const active = p.value === swing;
          return (
            <button
              key={p.name}
              title={`Swing ${p.name} · ${Math.round(p.value * 100)}% — ${p.hint}`}
              aria-pressed={active}
              className={`px-3 h-9 font-semibold transition ${active ? 'bg-acid text-deep' : 'text-muted hover:text-txt hover:bg-elevated'}`}
              onClick={() => setSwing(p.value)}
            >
              {p.name}
            </button>
          );
        })}
      </div>

      {/* Valeur réelle quand elle ne tombe pas pile sur un preset (sinon le nom du preset suffit). */}
      {!matchedSwing && (
        <span
          className="font-mono text-[11px] text-acid/90"
          title={`Swing personnalisé ${Math.round(swing * 100)} % (hors presets)`}
        >
          ~{Math.round(swing * 100)} %
        </span>
      )}

      <div className="flex-1" />

      {/* numSteps toggle (label « Pas » superflu : 16/32 se comprend d'emblée) */}
      <div className="flex items-center rounded-lg bg-deep border border-edge overflow-hidden font-mono text-[13px]">
        <button
          title="16 pas — une mesure (techno, hardcore, trance, psy)"
          className={`px-4 h-9 font-bold transition ${numSteps === 16 ? 'bg-acid text-deep' : 'text-muted hover:text-txt hover:bg-elevated'}`}
          onClick={() => setNumSteps(16)}
        >
          16
        </button>
        <button
          title="32 pas — deux mesures, plus de résolution (drum'n'bass)"
          className={`px-4 h-9 font-bold transition ${numSteps === 32 ? 'bg-acid text-deep' : 'text-muted hover:text-txt hover:bg-elevated'}`}
          onClick={() => setNumSteps(32)}
        >
          32
        </button>
      </div>
    </div>
  );
}

/* ============ GRILLE ============ */
function StepGrid({ audition }: { audition?: (trackIndex: number) => void }) {
  const { pattern, currentStep, setStep, toggleMute, isPlaying } = usePatternStore();
  const { tracks, numSteps } = pattern;

  // Clic GAUCHE : active le pas (idempotent) et, hors lecture, auditionne l'instrument quand
  // on vient de le poser (placement → on entend ce qu'on dépose).
  const onCellAdd = (trackIndex: number, stepIndex: number, wasActive: boolean) => {
    if (wasActive) return;
    setStep(trackIndex, stepIndex, true);
    if (!isPlaying) audition?.(trackIndex);
  };

  // Clic DROIT : retire le pas (effacement silencieux).
  const onCellRemove = (trackIndex: number, stepIndex: number) => {
    setStep(trackIndex, stepIndex, false);
  };

  // Number of groups of 4
  const numGroups = numSteps / 4;

  // overflow-hidden : la bande verticale de playhead (-inset-y-[200%]) et la pastille
  // de tête de lecture sont rognées au bord du panneau au lieu de le déborder.
  return (
    <div className="rounded-2xl bg-surface border border-edge p-5 overflow-hidden">
      {/* numéros de pas */}
      <div className="flex items-center gap-3 mb-3">
        <div className="w-[108px] shrink-0" />
        <div className="flex-1 grid gap-3" style={{ gridTemplateColumns: `repeat(${numGroups}, 1fr)` }}>
          {Array.from({ length: numGroups }).map((_, g) => (
            <div key={g} className="grid grid-cols-4 gap-2">
              {[1, 2, 3, 4].map((n) => {
                const idx = g * 4 + (n - 1);
                return (
                  <div
                    key={n}
                    className={'text-center font-mono text-[10px] ' + (idx === currentStep ? 'text-acid font-bold' : 'text-muted/50')}
                  >
                    {idx + 1}
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </div>

      <div className="flex flex-col gap-3">
        {tracks.map((track, trackIndex) => {
          const meta = ROLE_META[track.role];
          const muted = track.muted;
          return (
            <div key={track.role} className="flex items-center gap-3">
              {/* track label = bouton mute (1 clic) */}
              <button
                type="button"
                onClick={() => toggleMute(trackIndex)}
                title={muted ? `Réactiver ${meta.name}` : `Couper ${meta.name}`}
                aria-label={muted ? `Réactiver la piste ${meta.name}` : `Couper la piste ${meta.name}`}
                aria-pressed={muted}
                className="w-[108px] shrink-0 flex items-center gap-2.5 text-left rounded-md -ml-1 pl-1 py-1 hover:bg-elevated/60 transition"
              >
                <span
                  className="w-1.5 h-9 rounded-full transition"
                  style={
                    muted
                      ? { background: '#33334a' }
                      : { background: meta.color, boxShadow: `0 0 8px ${meta.color}88` }
                  }
                />
                <div className="leading-none">
                  <div
                    className={
                      'font-mono text-[14px] font-semibold tracking-wide ' +
                      (muted ? 'text-muted line-through' : '')
                    }
                  >
                    {meta.name}
                  </div>
                  <div className={'text-[10px] mt-1 ' + (muted ? 'text-magenta' : 'text-muted')}>
                    {muted ? 'muet' : meta.synth}
                  </div>
                </div>
              </button>
              {/* steps */}
              <div
                className={'flex-1 grid gap-3 transition-opacity ' + (muted ? 'opacity-40' : '')}
                style={{ gridTemplateColumns: `repeat(${numGroups}, 1fr)` }}
              >
                {Array.from({ length: numGroups }).map((_, g) => (
                  <div key={g} className="grid grid-cols-4 gap-2">
                    {[0, 1, 2, 3].map((j) => {
                      const idx = g * 4 + j;
                      const isDownbeat = idx % 4 === 0;
                      const isDim = track.role === 'hat' && !isDownbeat;
                      return (
                        <div key={idx} className="relative">
                          {idx === currentStep && (
                            <div className="absolute -inset-x-1 -inset-y-[200%] rounded bg-acid/[0.06] pointer-events-none" />
                          )}
                          <StepCell
                            active={!!track.steps[idx]}
                            accent={isDownbeat}
                            color={meta.color}
                            dim={isDim}
                            playhead={idx === currentStep}
                            onClick={() => onCellAdd(trackIndex, idx, !!track.steps[idx])}
                            onRemove={() => onCellRemove(trackIndex, idx)}
                          />
                        </div>
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>
      {/* aide d'interaction */}
      <div className="mt-3 text-[10px] text-muted/60 text-right select-none">
        Clic gauche : ajouter · clic droit : retirer
      </div>
    </div>
  );
}

/* ============ PANNEAU PAR PISTE ============ */
function TrackPanel({ trackIndex, presets }: { trackIndex: number; presets: LoadedPreset[] | null }) {
  const track = usePatternStore((s) => s.pattern.tracks[trackIndex]);
  const setTrackSample = usePatternStore((s) => s.setTrackSample);
  const sampleError = useSampleStatus((s) => track.sample ? s.errors[track.sample.id] : undefined);
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const setSynthParam = usePatternStore((s) => s.setSynthParam);
  const setSend = usePatternStore((s) => s.setSend);
  const setLevel = usePatternStore((s) => s.setLevel);
  const toggleMute = usePatternStore((s) => s.toggleMute);
  const toggleSolo = usePatternStore((s) => s.toggleSolo);
  const soloed = usePatternStore((s) => s.soloed[trackIndex]);
  const applyVoiceSound = usePatternStore((s) => s.applyVoiceSound);
  const meta = ROLE_META[track.role];
  const voiceType = trackVoiceType(track);
  const synthKeys = trackParamKeys(track.role, voiceType);
  const setTrackVoiceType = usePatternStore((s) => s.setTrackVoiceType);

  // Sons disponibles pour cette piste (kits pour kick/clap/hat, presets bass pour bass).
  const options = useMemo(() => voiceOptionsForRole(presets ?? [], track.role), [presets, track.role]);
  // Preset courant = sélection globale dans le store (écrite par la dropdown, le
  // PresetBrowser ET le tuteur) → la dropdown reste cohérente quelle que soit la source.
  const selectedId = usePatternStore((s) => s.selectedPreset[track.role]);
  const selected = options.find((o) => o.id === selectedId)?.name ?? DEFAULT_PRESET_LABEL;
  const onSelectVoice = (id: string) => {
    const opt = options.find((o) => o.id === id);
    if (!opt) return;
    applyVoiceSound(track.role, opt.voice, opt.id);
  };

  const importWav = async () => {
    setImporting(true);
    setImportError(null);
    try {
      if (!window.sideseek?.samples) throw new Error('Import WAV disponible dans l’application.');
      const sample = await window.sideseek.samples.import();
      if (!sample) return;
      await loadSampleBuffer(sample.id);
      setTrackSample(trackIndex, sample);
    } catch (error) {
      setImportError(error instanceof Error ? error.message : String(error));
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="flex-1 min-w-0 rounded-2xl bg-surface border border-edge hover:border-edge/80 transition-colors p-4 flex flex-col gap-3">
      {/* header */}
      <div className="flex items-center gap-2.5">
        <span className="w-1.5 h-7 rounded-full" style={{ background: meta.color, boxShadow: `0 0 8px ${meta.color}88` }} />
        <div className="flex-1 min-w-0 leading-none">
          <div className="font-mono text-[14px] font-semibold tracking-wide">{meta.name}</div>
          {/* libellé instrument (moteur de synthèse), distinct du preset choisi dans la dropdown */}
          <div className="font-mono text-[10px] mt-1 text-muted truncate">{track.sample ? 'WAV' : meta.synth}</div>
        </div>
        <div className="flex gap-1">
          <button
            onClick={() => toggleMute(trackIndex)}
            title={track.muted ? `Réactiver ${meta.name}` : `Couper ${meta.name}`}
            aria-label={track.muted ? `Réactiver ${meta.name}` : `Couper ${meta.name}`}
            aria-pressed={track.muted}
            className={
              'w-6 h-6 rounded text-[10px] font-mono grid place-items-center border transition ' +
              (track.muted
                ? 'bg-magenta/20 border-magenta/50 text-magenta'
                : 'bg-deep border-edge text-muted hover:text-txt')
            }
          >
            M
          </button>
          <button
            onClick={() => toggleSolo(trackIndex)}
            title={soloed ? `Désactiver le solo ${meta.name}` : `Écouter ${meta.name} seul (solo)`}
            aria-label={soloed ? `Désactiver le solo ${meta.name}` : `Mettre ${meta.name} en solo`}
            aria-pressed={soloed}
            className={
              'w-6 h-6 rounded text-[10px] font-mono grid place-items-center border transition ' +
              (soloed
                ? 'bg-acid/20 border-acid/50 text-acid'
                : 'bg-deep border-edge text-muted hover:text-acid')
            }
          >
            S
          </button>
        </div>
      </div>

      {/* sélecteur de moteur (instrument) */}
      <div role="group" aria-label={`Moteur ${meta.name}`} className="flex gap-1">
        {TRACK_VOICE_TYPES[track.role].map((vt) => {
          const active = !track.sample && vt === voiceType;
          return (
            <button
              key={vt}
              onClick={() => setTrackVoiceType(trackIndex, vt)}
              title={`Moteur ${vt}`}
              aria-pressed={active}
              className={
                'flex-1 h-7 rounded text-[10px] font-mono border transition ' +
                (active ? 'bg-acid/20 border-acid/50 text-acid' : 'bg-deep border-edge text-muted hover:text-txt')
              }
            >
              {vt}
            </button>
          );
        })}
      </div>

      {/* sélecteur de son (kits / bass) */}
      <PresetSelect
        value={selected}
        color={meta.color}
        hint={`Choisir le son de la piste ${meta.name}`}
        options={options.map((o) => ({ id: o.id, name: o.name }))}
        onSelect={onSelectVoice}
      />

      <button
        onClick={() => void importWav()}
        disabled={importing}
        aria-label={`Importer un WAV pour ${meta.name}`}
        className="h-8 rounded-md border border-edge bg-deep px-2 text-xs text-txt hover:border-acid/50 disabled:opacity-50"
      >
        {importing ? 'Chargement…' : track.sample ? 'Changer de WAV' : 'Importer un WAV'}
      </button>
      {track.sample && <div title={track.sample.name} className="truncate text-xs text-acid">{track.sample.name}</div>}
      {(importError || sampleError) && <div role="alert" className="text-xs text-danger">Impossible de charger le WAV : {importError || sampleError}</div>}

      {/* knobs synthé 2x2 */}
      {!track.sample && <div className="grid grid-cols-2 gap-y-3 gap-x-1 py-1.5 px-1 rounded-xl bg-deep/50 border border-edge/50">
        {synthKeys.map((key) => {
          const v = track.synthParams[key] ?? 0.5;
          return (
            <div key={key} className="flex justify-center">
              <Knob
                value={v}
                label={SYNTH_LABELS[key] ?? key}
                hint={SYNTH_HINTS[track.role][key]}
                display={`${Math.round(v * 100)}%`}
                size={50}
                color={meta.color}
                onChange={(nv) => setSynthParam(trackIndex, key, nv)}
              />
            </div>
          );
        })}
      </div>}

      {/* sends + volume + VU */}
      <div className="flex items-stretch justify-between gap-2 pt-1">
        <div className="flex items-end gap-3 pl-1">
          <Fader
            value={track.sends.reverb}
            label="Rev"
            hint="Quantité de cette piste envoyée vers la reverb du master"
            height={58}
            onChange={(v) => setSend(trackIndex, 'reverb', v)}
          />
          <Fader
            value={track.sends.delay}
            label="Dly"
            hint="Quantité de cette piste envoyée vers le delay du master"
            height={58}
            onChange={(v) => setSend(trackIndex, 'delay', v)}
          />
        </div>
        <div className="w-px bg-edge" />
        <div className="flex items-end gap-3 pr-1">
          <Knob
            value={track.level}
            label="Vol"
            hint="Volume de la piste"
            display={`${Math.round(-12 + track.level * 12)} dB`}
            size={50}
            onChange={(v) => setLevel(trackIndex, v)}
          />
          <div className="flex flex-col items-center gap-1.5">
            <VuMeter level={track.level} peak={Math.min(1, track.level + 0.08)} height={58} />
            <span className="text-[8px] uppercase tracking-wider text-muted">db</span>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ============ MASTER RACK ============ */
// Profondeur d'enveloppe de release UI (knob) : 20 → 600 ms couvre toute la plage utile
// du sidechain (le schéma autorise jusqu'à 2000, mais on ne descend jamais aussi lent).
const SC_REL_MIN = 20;
const SC_REL_MAX = 600;

// Tracé SVG d'UN cycle de ducking (par beat) reflétant l'état réel :
//   - creux instantané à (1 - amount) → plus amount est grand, plus on plonge bas ;
//   - remontée LINÉAIRE sur `releaseMs`, dont la largeur est rapportée à la durée du beat.
// (Miroir exact de AudioEngine.applyDuck : setValueAtTime(1-amount) puis linearRamp→1.)
export function duckPath(amount: number, releaseMs: number, bpm: number): string {
  const topY = 4; // ligne « gain = 1 »
  const usableH = 22;
  const dipY = topY + usableH * Math.max(0, Math.min(1, amount));
  const beatMs = 60000 / bpm;
  const frac = Math.min(1, Math.max(0.04, releaseMs / beatMs));
  const rampEndX = Math.min(30, 2 + 26 * frac);
  return `M0 ${topY} L2 ${topY} L2 ${dipY.toFixed(1)} L${rampEndX.toFixed(1)} ${topY} L30 ${topY}`;
}

function MasterRack() {
  const master = usePatternStore((s) => s.pattern.master);
  const bpm = usePatternStore((s) => s.pattern.bpm);
  const setSidechain = usePatternStore((s) => s.setSidechain);
  const setMaster = usePatternStore((s) => s.setMaster);

  const releaseMs = master.sidechainRelease;
  const relKnob = (releaseMs - SC_REL_MIN) / (SC_REL_MAX - SC_REL_MIN);
  const scPath = duckPath(master.sidechainAmount, releaseMs, bpm);

  return (
    <div className="rounded-2xl bg-surface border border-edge p-5">
      <div className="flex items-center gap-2.5 mb-4">
        <IconBolt s={15} className="text-acid" />
        <span className="font-mono text-[11px] uppercase tracking-[0.18em] text-muted">Master rack</span>
        <div className="flex-1 h-px bg-edge" />
      </div>
      <div className="flex items-stretch gap-5">
        {/* sidechain */}
        <div className="flex items-center gap-4 pr-5 border-r border-edge">
          <Knob
            value={master.sidechainAmount}
            label="Amount"
            hint="Profondeur du sidechain — à quel point le kick fait « ducker » le reste"
            display={`${Math.round(master.sidechainAmount * 100)}%`}
            color={MAGENTA}
            size={62}
            onChange={(v) => setSidechain(v)}
          />
          <Knob
            value={Math.max(0, Math.min(1, relKnob))}
            label="Release"
            hint="Temps de remontée du volume après le kick — court = pompage marqué, long = remontée douce"
            display={`${Math.round(releaseMs)}ms`}
            color={MAGENTA}
            size={62}
            onChange={(v) => setMaster({ sidechainRelease: Math.round(SC_REL_MIN + v * (SC_REL_MAX - SC_REL_MIN)) })}
          />
          <div className="flex flex-col gap-2">
            <span className="font-mono text-[11px] uppercase tracking-wide text-magenta">Sidechain</span>
            {/* ducking rythmé synchro kick — tracé calculé depuis amount + release réels */}
            <div className="flex items-end gap-2 h-10 px-2 py-1 rounded-lg bg-deep border border-edge">
              {[0, 1, 2, 3].map((b) => (
                <svg key={b} width="30" height="30" viewBox="0 0 30 30" className="overflow-visible">
                  <path
                    d={scPath}
                    fill="none"
                    stroke={MAGENTA}
                    strokeWidth="1.6"
                    opacity={b === 0 ? 1 : 0.45}
                    style={b === 0 ? { filter: 'drop-shadow(0 0 3px #ff2e6e)' } : {}}
                  />
                </svg>
              ))}
            </div>
            <span className="text-[9px] text-muted">trig ← KICK · release {Math.round(releaseMs)}ms</span>
          </div>
        </div>

        {/* reverb */}
        <div className="flex items-center gap-4 pr-5 border-r border-edge">
          <Knob
            value={master.reverbBus.size}
            label="Size"
            hint="Taille de la pièce simulée (pré-delay de la reverb)"
            display={`${Math.round(master.reverbBus.size * 100)}%`}
            size={56}
            onChange={(v) => setMaster({ reverbBus: { ...master.reverbBus, size: v } })}
          />
          <Knob
            value={master.reverbBus.decay / 30}
            label="Decay"
            hint="Durée de la queue de reverb"
            display={`${master.reverbBus.decay.toFixed(1)}s`}
            size={56}
            onChange={(v) => setMaster({ reverbBus: { ...master.reverbBus, decay: Math.max(0.1, v * 30) } })}
          />
          <Knob
            value={master.reverbBus.mix}
            label="Mix"
            hint="Dosage reverb (dry ↔ wet)"
            display={`${Math.round(master.reverbBus.mix * 100)}%`}
            size={56}
            onChange={(v) => setMaster({ reverbBus: { ...master.reverbBus, mix: v } })}
          />
          <span className="font-mono text-[11px] uppercase tracking-wide text-muted self-center">
            Reverb
            <br />
            <span className="text-[9px] text-muted/60">hall</span>
          </span>
        </div>

        {/* delay */}
        <div className="flex items-center gap-4">
          <Knob
            value={0.5}
            label="Time"
            hint="Temps entre les répétitions (synchro au tempo)"
            display={master.delayBus.time}
            size={56}
          />
          <Knob
            value={master.delayBus.feedback}
            label="Fdbk"
            hint="Feedback — persistance/nombre des répétitions"
            display={`${Math.round(master.delayBus.feedback * 100)}%`}
            size={56}
            onChange={(v) => setMaster({ delayBus: { ...master.delayBus, feedback: v } })}
          />
          <Knob
            value={master.delayBus.mix}
            label="Mix"
            hint="Dosage delay (dry ↔ wet)"
            display={`${Math.round(master.delayBus.mix * 100)}%`}
            size={56}
            onChange={(v) => setMaster({ delayBus: { ...master.delayBus, mix: v } })}
          />
          <span className="font-mono text-[11px] uppercase tracking-wide text-muted self-center">
            Delay
            <br />
            <span className="text-[9px] text-muted/60">ping-pong</span>
          </span>
        </div>

        <div className="flex-1" />

        {/* master out */}
        <div className="flex items-end gap-4 pl-5 border-l border-edge">
          <div className="flex items-end gap-2">
            <VuMeter level={master.level} peak={Math.min(1, master.level + 0.08)} height={72} />
            <VuMeter level={master.level * 0.95} peak={Math.min(1, master.level + 0.06)} height={72} />
          </div>
          <Knob
            value={master.level}
            label="Master"
            hint="Volume général de sortie"
            display={`${(master.level * 12 - 12).toFixed(1)} dB`}
            size={62}
            onChange={(v) => setMaster({ level: v })}
          />
        </div>
      </div>
    </div>
  );
}

/* ============ ÉCRAN ============ */
export default function Screen2Sandbox(
  { audition, auditionLead }: { audition?: (trackIndex: number) => void; auditionLead?: (notes: string[]) => void } = {},
) {
  const tracks = usePatternStore((s) => s.pattern.tracks);
  const presets = useVoiceCatalog();
  const [view, setView] = useState<'beat' | 'melody'>('beat');

  return (
    <div className="h-full overflow-y-auto dotgrid">
      <div className="max-w-[1180px] mx-auto px-8 py-6 flex flex-col gap-5">
        <SandboxBar view={view} onView={setView} />
        {view === 'beat' ? (
          <>
            <StepGrid audition={audition} />
            <div className="flex gap-5 items-stretch">
              {tracks.map((t, i) => (
                <TrackPanel key={t.role} trackIndex={i} presets={presets} />
              ))}
            </div>
            <MasterRack />
          </>
        ) : (
          <MelodyEditor auditionLead={auditionLead} />
        )}
      </div>
    </div>
  );
}
