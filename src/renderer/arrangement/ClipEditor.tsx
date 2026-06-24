import { useSongStore } from './song-store';
import { usePatternStore } from '../store/pattern-store';
import { useUiStore } from '../store/ui-store';
import { LANES } from './lanes';
import { StepCell } from '../components/primitives';
import { PianoRoll } from '../components/PianoRoll';
import { VelocityLane } from './VelocityLane';
import { pitchRange } from '../../shared/scales';
import { FX_KINDS } from '../../shared/song-schema';
import type { FxKind } from '../audio/voices';
import type { LaneRef } from './song-store';

const PAD_PITCHES = pitchRange(3, 4).reverse(); // 24 hauteurs chromatiques, aiguës en haut
const FX_LABELS: Record<FxKind, string> = { riser: 'Riser', impact: 'Impact', downlifter: 'Downlifter' };

// Trouve la meta de lane qui correspond à la ref donnée.
function findMeta(lane: LaneRef) {
  return LANES.find((l) => {
    if (typeof lane === 'object' && typeof l.ref === 'object') {
      return (l.ref as { aux: number }).aux === (lane as { aux: number }).aux;
    }
    return l.ref === lane;
  });
}

interface ClipEditorProps {
  audition?: (trackIndex: number, velocity?: number) => void;
  auditionLead?: (notes: string[], velocity?: number) => void;
}

export function ClipEditor({ audition, auditionLead }: ClipEditorProps = {}) {
  const editingClip = useSongStore((s) => s.editingClip);
  const song = useSongStore((s) => s.song);
  const close = useSongStore((s) => s.closeClipEditor);
  const setClipStep = useSongStore((s) => s.setClipStep);
  const setClipNote = useSongStore((s) => s.setClipNote);
  const setClipChord = useSongStore((s) => s.setClipChord);
  const setClipFxKind = useSongStore((s) => s.setClipFxKind);
  const setClipVelocity = useSongStore((s) => s.setClipVelocity);
  const clearClip = useSongStore((s) => s.clearClip);
  const fillClipEveryN = useSongStore((s) => s.fillClipEveryN);
  const copyClip = useSongStore((s) => s.copyClip);
  const pasteClip = useSongStore((s) => s.pasteClip);
  const clipClipboard = useSongStore((s) => s.clipClipboard);
  const playheadBar = useSongStore((s) => s.playheadBar);
  const isPlaying = usePatternStore((s) => s.isPlaying);
  const view = useUiStore((s) => s.view);

  if (!editingClip) return null;
  const { lane, index } = editingClip;

  const meta = findMeta(lane);
  const isAuxLane = typeof lane === 'object' && lane !== null;

  const clip = isAuxLane
    ? song.aux[(lane as { aux: number }).aux]?.clips[index]
    : lane === 'lead'
      ? song.lead?.clips[index]
      : song.lanes[lane as number]?.clips[index];

  if (!clip || !meta) return null;

  const color = meta.color;
  const headerLabel = `${meta.name} · mesures ${clip.startBar + 1}–${clip.startBar + clip.lengthBars}`;
  const steps = 'steps' in clip ? (clip as { steps: boolean[] }).steps : null;
  const isStepsClip = steps !== null;
  const isLeadClip = 'notes' in clip;
  const hasHelpers = isStepsClip || isLeadClip; // pad/fx : pas de helpers
  const pasteCompatible =
    !!clipClipboard &&
    ((clipClipboard.kind === 'steps' && isStepsClip) || (clipClipboard.kind === 'lead' && isLeadClip));

  const absStep = Math.floor(playheadBar * 16);
  const localStep = absStep - clip.startBar * 16;
  const playing = isPlaying && view === 'arrangement' && localStep >= 0 && localStep < clip.lengthBars * 16;
  const currentStep = playing ? localStep : -1;

  return (
    <div className="shrink-0 h-[210px] border-t border-edge bg-surface flex flex-col">
      <div className="h-9 shrink-0 flex items-center justify-between px-4 border-b border-edge">
        <div className="flex items-center gap-3">
          <span className="font-mono text-[11px] tracking-wide" style={{ color }}>{headerLabel}</span>
          {hasHelpers && (
            <div className="flex items-center gap-1.5">
              <button onClick={() => clearClip(lane, index)} className="px-2 h-6 rounded font-mono text-[10px] border border-edge text-muted hover:text-txt transition">Clear</button>
              {isStepsClip && (
                <button onClick={() => fillClipEveryN(lane, index, 4)} className="px-2 h-6 rounded font-mono text-[10px] border border-edge text-muted hover:text-txt transition">Fill /4</button>
              )}
              <button onClick={() => copyClip(lane, index)} className="px-2 h-6 rounded font-mono text-[10px] border border-edge text-muted hover:text-txt transition">Copy</button>
              <button
                onClick={() => pasteClip(lane, index)}
                disabled={!pasteCompatible}
                className="px-2 h-6 rounded font-mono text-[10px] border border-edge text-muted hover:text-txt transition disabled:opacity-40 disabled:cursor-not-allowed"
              >
                Paste
              </button>
            </div>
          )}
        </div>
        <button
          onClick={close}
          className="text-muted hover:text-txt text-[13px]"
          title="Fermer l'éditeur"
          aria-label="Fermer l'éditeur"
        >
          &#x2715;
        </button>
      </div>
      <div className="flex-1 min-h-0 overflow-auto p-3">
        {steps && (
          <div className="flex gap-[3px]">
            {steps.map((on, i) => (
              <div
                key={i}
                className={
                  'flex-1 min-w-0' +
                  ((i + 1) % 16 === 0 && i + 1 < steps.length
                    ? ' mr-2'
                    : (i + 1) % 4 === 0
                      ? ' mr-1'
                      : '')
                }
              >
                <StepCell
                  active={on}
                  color={color}
                  velocity={(clip as { velocities: number[] }).velocities[i]}
                  playhead={i === currentStep}
                  onClick={() => {
                    const next = !on;
                    setClipStep(lane, index, i, next);
                    if (next && typeof lane === 'number') {
                      audition?.(lane, (clip as { velocities: number[] }).velocities[i]);
                    }
                  }}
                />
              </div>
            ))}
          </div>
        )}
        {steps && (
          <VelocityLane
            velocities={(clip as { velocities: number[] }).velocities}
            color={color}
            onChange={(step, v) => setClipVelocity(lane, index, step, v)}
            onCommit={(_step, v) => {
              if (typeof lane === 'number') audition?.(lane, v);
            }}
          />
        )}
        {/* song.lead garanti non-null ici (le clip vient de song.lead.clips) ; garde défensive pour le typage */}
        {'notes' in clip && song.lead && (
          <>
            <PianoRoll
              numSteps={(clip as { notes: string[][]; lengthBars: number }).lengthBars * 16}
              currentStep={currentStep}
              notes={(clip as { notes: string[][] }).notes}
              keyInfo={song.lead.key}
              onToggle={(step, pitch, on) => setClipNote(lane, index, step, pitch, on)}
              onAudition={(pitch) => auditionLead?.([pitch])}
            />
            <VelocityLane
              velocities={(clip as { velocities: number[] }).velocities}
              color={color}
              onChange={(step, v) => setClipVelocity(lane, index, step, v)}
              onCommit={(step, v) => {
                const cell = (clip as { notes: string[][] }).notes[step];
                if (cell && cell.length) auditionLead?.(cell, v);
              }}
            />
          </>
        )}
        {'chord' in clip && (
          <div>
            <div className="font-mono text-[10px] text-muted mb-2">
              Accord : {(clip as { chord: string[] }).chord.join(' · ') || '—'}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {PAD_PITCHES.map((p) => {
                const chord = (clip as { chord: string[] }).chord;
                const on = chord.includes(p);
                return (
                  <button
                    key={p}
                    onClick={() =>
                      setClipChord(lane, index, on ? chord.filter((x) => x !== p) : [...chord, p])
                    }
                    className={
                      'px-2 h-7 rounded font-mono text-[11px] border transition ' +
                      (on ? 'border-transparent text-deep' : 'border-edge text-muted hover:text-txt')
                    }
                    style={on ? { background: color } : undefined}
                  >
                    {p}
                  </button>
                );
              })}
            </div>
          </div>
        )}
        {'fxKind' in clip && (
          <div className="flex items-center gap-2">
            {FX_KINDS.map((k) => {
              const on = (clip as { fxKind: FxKind }).fxKind === k;
              return (
                <button
                  key={k}
                  onClick={() => setClipFxKind(lane, index, k)}
                  className={
                    'px-3 h-8 rounded-md font-mono text-[12px] border transition ' +
                    (on ? 'border-transparent text-deep' : 'border-edge text-muted hover:text-txt')
                  }
                  style={on ? { background: color } : undefined}
                >
                  {FX_LABELS[k]}
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
