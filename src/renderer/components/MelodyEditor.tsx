import { useEffect, useMemo } from 'react';
import { ACID } from '../theme';
import { Knob, Fader, PresetSelect } from './primitives';
import { PianoRoll } from './PianoRoll';
import { usePatternStore } from '../store/pattern-store';
import { LEAD_PARAM_KEYS, LEAD_VOICE_TYPES, type LeadVoiceType } from '../../shared/schema';
import { ROOT_NAMES, SCALE_NAMES, type RootName, type ScaleName } from '../../shared/scales';
import { useVoiceCatalog } from '../presets/useVoiceCatalog';
import { leadVoiceOptions } from '../presets/voiceOptions';

const LEAD_LABELS: Record<string, string> = {
  cutoff: 'Cutoff',
  reso: 'Reso',
  detune: 'Detune',
  release: 'Release',
  brightness: 'Brillance',
  bell: 'Cloche',
  attack: 'Attaque',
};
const LEAD_HINTS: Record<string, string> = {
  cutoff: 'Ouverture du filtre — étouffé ↔ brillant',
  reso: 'Résonance du filtre',
  detune: 'Épaisseur supersaw (désaccord des oscillateurs)',
  release: 'Longueur de la queue de note',
  brightness: 'Richesse harmonique FM (index de modulation)',
  bell: 'Caractère métallique / cloche (harmonicité)',
  attack: 'Vitesse de montée de la note',
};

const VOICE_LABELS: Record<LeadVoiceType, string> = {
  supersaw: 'Supersaw',
  fmPiano: 'Piano FM',
  soft: 'Doux',
  acid303: 'Acid 303',
};
const VOICE_HINTS: Record<LeadVoiceType, string> = {
  supersaw: 'Supersaw — nappe large et brillante (trance, big-room)',
  fmPiano: 'Piano électrique FM — esprit Rhodes/DX7, percussif (chords)',
  soft: 'Doux — onde triangle, nappe feutrée et discrète',
  acid303: 'Acid 303 — TB-303 monophonique, filtre résonant, miaulement acid',
};

export function MelodyEditor({ auditionLead }: { auditionLead?: (notes: string[]) => void }) {
  const ensureLead = usePatternStore((s) => s.ensureLead);
  useEffect(() => { ensureLead(); }, [ensureLead]);

  const lead = usePatternStore((s) => s.pattern.lead);
  const numSteps = usePatternStore((s) => s.pattern.numSteps);
  const currentStep = usePatternStore((s) => s.currentStep);
  const setLeadNote = usePatternStore((s) => s.setLeadNote);
  const setLeadKey = usePatternStore((s) => s.setLeadKey);
  const setLeadParam = usePatternStore((s) => s.setLeadParam);
  const setLeadLevel = usePatternStore((s) => s.setLeadLevel);
  const toggleLeadMute = usePatternStore((s) => s.toggleLeadMute);
  const toggleLeadLegato = usePatternStore((s) => s.toggleLeadLegato);
  const toggleSolo = usePatternStore((s) => s.toggleSolo);
  const setLeadSend = usePatternStore((s) => s.setLeadSend);
  const soloed = usePatternStore((s) => s.soloed[4]);
  const applyLeadSound = usePatternStore((s) => s.applyLeadSound);
  const selectedLeadPreset = usePatternStore((s) => s.selectedLeadPreset);
  const setLeadVoiceType = usePatternStore((s) => s.setLeadVoiceType);

  const presets = useVoiceCatalog();
  const options = useMemo(() => leadVoiceOptions(presets ?? []), [presets]);
  const selectedName = options.find((o) => o.id === selectedLeadPreset)?.name ?? 'Défaut';

  if (!lead) return null; // ensureLead l'initialise au montage

  return (
    <div className="flex flex-col gap-5">
      {/* barre tonalité / gamme + preset */}
      <div className="flex items-center gap-4 px-5 h-16 rounded-2xl bg-surface border border-edge">
        <div className="flex items-center gap-2 text-[12px] text-muted">
          <span className="uppercase tracking-wide text-[10px]">Tonalité</span>
          <select
            aria-label="Tonalité"
            title="Note fondamentale du morceau — toutes les notes du piano-roll s'y rapportent"
            value={lead.key.root}
            onChange={(e) => setLeadKey(e.target.value as RootName, lead.key.scale)}
            className="bg-deep border border-edge rounded px-2 h-8 text-txt font-mono text-[12px]"
          >
            {ROOT_NAMES.map((r) => <option key={r} value={r}>{r}</option>)}
          </select>
        </div>
        <div className="flex items-center gap-2 text-[12px] text-muted">
          <span className="uppercase tracking-wide text-[10px]">Gamme</span>
          <select
            aria-label="Gamme"
            title="Gamme — quelles notes sont « justes ». Mineur = sombre, majeur = lumineux"
            value={lead.key.scale}
            onChange={(e) => setLeadKey(lead.key.root, e.target.value as ScaleName)}
            className="bg-deep border border-edge rounded px-2 h-8 text-txt font-mono text-[12px]"
          >
            {SCALE_NAMES.map((sc) => <option key={sc} value={sc}>{sc}</option>)}
          </select>
        </div>
        <div className="flex items-center gap-2 text-[12px] text-muted">
          <span className="uppercase tracking-wide text-[10px]">Voix</span>
          <div role="group" aria-label="Type de voix" className="flex gap-1">
            {LEAD_VOICE_TYPES.map((vt) => {
              const active = lead.voiceType === vt;
              return (
                <button
                  key={vt}
                  onClick={() => setLeadVoiceType(vt)}
                  title={VOICE_HINTS[vt]}
                  aria-pressed={active}
                  className={
                    'h-8 px-2.5 rounded text-[11px] font-mono border transition ' +
                    (active
                      ? 'bg-acid/20 border-acid/50 text-acid'
                      : 'bg-deep border-edge text-muted hover:text-txt')
                  }
                >
                  {VOICE_LABELS[vt]}
                </button>
              );
            })}
          </div>
        </div>
        <div className="flex-1" />
        <div className="w-48">
          <PresetSelect
            value={selectedName}
            color={ACID}
            hint="Choisir un preset de son pour le lead"
            options={options.map((o) => ({ id: o.id, name: o.name }))}
            onSelect={(id) => {
              const o = options.find((x) => x.id === id);
              if (o) applyLeadSound(o.voice, o.id);
            }}
          />
        </div>
      </div>

      {/* piano-roll */}
      <PianoRoll
        numSteps={numSteps}
        currentStep={currentStep}
        notes={lead.notes}
        keyInfo={lead.key}
        legato={lead.legato}
        onToggle={setLeadNote}
        onAudition={(pitch) => auditionLead?.([pitch])}
        lowOctave={2}
        highOctave={6}
      />

      {/* panneau synthé lead */}
      <div className="rounded-2xl bg-surface border border-edge p-5 flex items-center gap-6">
        <div className="flex items-center gap-2.5">
          <span className="w-1.5 h-7 rounded-full" style={{ background: ACID, boxShadow: `0 0 8px ${ACID}88` }} />
          <div className="font-mono text-[14px] font-semibold tracking-wide">LEAD</div>
          <div className="flex gap-1 ml-1">
            <button
              onClick={toggleLeadMute}
              title={lead.muted ? 'Réactiver LEAD' : 'Couper LEAD'}
              aria-label={lead.muted ? 'Réactiver LEAD' : 'Couper LEAD'}
              aria-pressed={lead.muted}
              className={
                'w-6 h-6 rounded text-[10px] font-mono grid place-items-center border transition ' +
                (lead.muted
                  ? 'bg-magenta/20 border-magenta/50 text-magenta'
                  : 'bg-deep border-edge text-muted hover:text-txt')
              }
            >
              M
            </button>
            <button
              onClick={() => toggleSolo(4)}
              title={soloed ? 'Désactiver le solo LEAD' : 'Écouter LEAD seul (solo)'}
              aria-label={soloed ? 'Désactiver le solo LEAD' : 'Mettre LEAD en solo'}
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
            <button
              onClick={toggleLeadLegato}
              title="Tenue (legato) — chaque accord sonne jusqu'au suivant"
              aria-pressed={lead.legato}
              className={
                'h-6 px-2 rounded text-[10px] font-mono border transition ' +
                (lead.legato
                  ? 'bg-acid/20 border-acid/50 text-acid'
                  : 'bg-deep border-edge text-muted hover:text-txt')
              }
            >
              Tenue
            </button>
          </div>
        </div>
        <div className="grid grid-cols-4 gap-x-3">
          {LEAD_PARAM_KEYS[lead.voiceType].map((key) => (
            <Knob
              key={key}
              value={lead.synthParams[key] ?? 0.5}
              label={LEAD_LABELS[key]}
              hint={LEAD_HINTS[key]}
              display={`${Math.round((lead.synthParams[key] ?? 0.5) * 100)}%`}
              size={50}
              color={ACID}
              onChange={(v) => setLeadParam(key, v)}
            />
          ))}
        </div>
        <div className="flex items-end gap-3 ml-auto">
          <Fader value={lead.sends.reverb} label="Rev" hint="Envoi du lead vers la reverb du master" height={58} onChange={(v) => setLeadSend('reverb', v)} />
          <Fader value={lead.sends.delay} label="Dly" hint="Envoi du lead vers le delay du master" height={58} onChange={(v) => setLeadSend('delay', v)} />
          <Knob
            value={lead.level}
            label="Vol"
            hint="Volume du lead"
            display={`${Math.round(-12 + lead.level * 12)} dB`}
            size={50}
            color={ACID}
            onChange={setLeadLevel}
          />
        </div>
      </div>
    </div>
  );
}
