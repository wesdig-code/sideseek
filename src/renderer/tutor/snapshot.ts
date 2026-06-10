import type { Pattern } from '../../shared/schema';
import { trackVoiceType } from '../../shared/schema';

const grid = (steps: boolean[]) => steps.map((s) => (s ? 'x' : '.')).join('');

// Texte compact destiné au contexte LLM (pas à l'affichage).
export function serializeSnapshot(p: Pattern): string {
  const lines = p.tracks.map((t) => {
    const params = Object.entries(t.synthParams)
      .map(([k, v]) => `${k}=${v.toFixed(2)}`)
      .join(' ');
    const filt =
      t.filter.type === 'off' ? 'filtre off' : `filtre ${t.filter.type} ${Math.round(t.filter.cutoff)}Hz`;
    const mute = t.muted ? ' [MUET]' : '';
    return `  ${t.role}/${trackVoiceType(t)}${mute}: ${grid(t.steps)} | ${params} | ${filt} | rev=${t.sends.reverb.toFixed(2)} dly=${t.sends.delay.toFixed(2)} lvl=${t.level.toFixed(2)}`;
  });
  const lead = p.lead;
  const leadLine = !lead
    ? 'lead: aucun'
    : (() => {
        const params = Object.entries(lead.synthParams).map(([k, v]) => `${k}=${v.toFixed(2)}`).join(' ');
        const steps = lead.notes
          .map((cell, i) => (cell.length ? `${i + 1}:${cell.join('+')}` : null))
          .filter(Boolean)
          .join(' ');
        const filt =
          lead.filter.type === 'off'
            ? 'filtre off'
            : `filtre ${lead.filter.type} ${Math.round(lead.filter.cutoff)}Hz`;
        const mute = lead.muted ? ' [MUET]' : '';
        return `  lead${mute} (${lead.key.root} ${lead.key.scale}, ${lead.voiceType}): ${steps || '∅'} | ${params} | ${filt} | rev=${lead.sends.reverb.toFixed(2)} dly=${lead.sends.delay.toFixed(2)} lvl=${lead.level.toFixed(2)}`;
      })();
  return [
    `${p.subGenre} · ${p.bpm} BPM · swing ${p.swing.toFixed(2)} · ${p.numSteps} pas`,
    `sidechain ${p.master.sidechainAmount.toFixed(2)}`,
    ...lines,
    leadLine,
  ].join('\n');
}
