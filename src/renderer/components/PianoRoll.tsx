import { ACID } from '../theme';
import { pitchRange, isInScale, type RootName, type ScaleName } from '../../shared/scales';

interface PianoRollProps {
  numSteps: 16 | 32;
  currentStep: number;
  notes: string[][];
  keyInfo: { root: RootName; scale: ScaleName };
  onToggle: (step: number, pitch: string, on: boolean) => void;
  onAudition: (pitch: string) => void;
  lowOctave?: number;
  highOctave?: number;
}

export function PianoRoll({
  numSteps, currentStep, notes, keyInfo, onToggle, onAudition, lowOctave = 2, highOctave = 5,
}: PianoRollProps) {
  // Hauteurs aiguës en haut → on inverse l'ordre graves→aigus de pitchRange.
  const pitches = pitchRange(lowOctave, highOctave).reverse();
  const numGroups = numSteps / 4;

  return (
    <div className="rounded-2xl bg-surface border border-edge p-3 overflow-auto max-h-[420px]">
      <div className="flex flex-col gap-[2px]">
        {pitches.map((pitch) => {
          const inScale = isInScale(pitch, keyInfo);
          return (
            <div key={pitch} data-testid={`row-${pitch}`} data-inscale={String(inScale)} className="flex items-center gap-2">
              {/* clavier : nom de note */}
              <button
                type="button"
                onClick={() => onAudition(pitch)}
                title={`Écouter ${pitch}`}
                className={
                  'w-12 shrink-0 h-5 rounded text-[10px] font-mono text-left pl-1.5 transition ' +
                  (inScale ? 'text-acid bg-acid/10' : 'text-muted/60 bg-deep')
                }
              >
                {pitch}
              </button>
              {/* cellules par pas */}
              <div className="flex-1 grid gap-2" style={{ gridTemplateColumns: `repeat(${numGroups}, 1fr)` }}>
                {Array.from({ length: numGroups }).map((_, g) => (
                  <div key={g} className="grid grid-cols-4 gap-[3px]">
                    {[0, 1, 2, 3].map((j) => {
                      const idx = g * 4 + j;
                      const active = notes[idx]?.includes(pitch) ?? false;
                      const isPlayhead = idx === currentStep;
                      return (
                        <button
                          key={idx}
                          type="button"
                          data-testid={`cell-${pitch}-${idx}`}
                          aria-pressed={active}
                          onClick={() => {
                            onToggle(idx, pitch, !active);
                            if (!active) onAudition(pitch);
                          }}
                          className={
                            'h-5 rounded-sm border transition ' +
                            (active
                              ? 'border-transparent'
                              : isPlayhead
                                ? 'bg-acid/10 border-edge'
                                : inScale
                                  ? 'bg-deep border-edge/70 hover:border-acid/40'
                                  : 'bg-deep/40 border-edge/30 hover:border-edge')
                          }
                          style={active ? { background: ACID, boxShadow: `0 0 6px ${ACID}88` } : undefined}
                        />
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
