import { useMemo } from 'react';
import { ACID } from '../theme';
import { pitchRange, isInScale, type RootName, type ScaleName } from '../../shared/scales';
import { legatoDurationSteps } from '../audio/scheduling';

interface PianoRollProps {
  numSteps: number; // N×16 pour un clip de N mesures (tout multiple de 4)
  currentStep: number;
  notes: string[][];
  keyInfo: { root: RootName; scale: ScaleName };
  onToggle: (step: number, pitch: string, on: boolean) => void;
  onAudition: (pitch: string) => void;
  lowOctave?: number;
  highOctave?: number;
  legato?: boolean;
}

export function PianoRoll({
  numSteps, currentStep, notes, keyInfo, onToggle, onAudition, lowOctave = 2, highOctave = 5, legato = false,
}: PianoRollProps) {
  // Hauteurs aiguës en haut → on inverse l'ordre graves→aigus de pitchRange.
  const pitches = pitchRange(lowOctave, highOctave).reverse();
  const numGroups = numSteps / 4;

  // Cellules « tenues » (traîne legato) : pour chaque accord, ses hauteurs prolongées
  // jusqu'au prochain accord. Purement décoratif (n'altère pas notes/aria-pressed).
  const tailCells = useMemo(() => {
    const set = new Set<string>();
    if (!legato) return set;
    for (let s = 0; s < numSteps; s++) {
      if (!notes[s] || notes[s].length === 0) continue;
      const d = legatoDurationSteps(notes, s, numSteps);
      for (let k = 1; k < d; k++) {
        const step = s + k;
        if (step >= numSteps) break; // la traîne visuelle s'arrête en fin de mesure (l'audio, lui, boucle)
        for (const pitch of notes[s]) {
          if (!notes[step]?.includes(pitch)) set.add(`${pitch}-${step}`);
        }
      }
    }
    return set;
  }, [legato, notes, numSteps]);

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
                      const tail = !active && tailCells.has(`${pitch}-${idx}`);
                      const isPlayhead = idx === currentStep;
                      return (
                        <button
                          key={idx}
                          type="button"
                          data-testid={`cell-${pitch}-${idx}`}
                          aria-pressed={active}
                          data-legato-tail={tail ? 'true' : undefined}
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
                          style={
                            active
                              ? { background: ACID, boxShadow: `0 0 6px ${ACID}88` }
                              : tail
                                ? { background: `${ACID}22` }
                                : undefined
                          }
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
