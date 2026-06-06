import type { Preset } from '../../shared/preset-schema';
import { usePatternStore } from '../store/pattern-store';

// Mappe un Preset validé vers les actions du PatternBridge.
// kit/bass = son seul (préservent le rythme) ; pattern = remplacement complet.
export function applyPreset(preset: Preset): void {
  const { applyVoiceSound, loadPattern } = usePatternStore.getState();
  switch (preset.category) {
    case 'kit':
      applyVoiceSound('kick', preset.voices.kick);
      applyVoiceSound('clap', preset.voices.clap);
      applyVoiceSound('hat', preset.voices.hat);
      break;
    case 'bass':
      applyVoiceSound('bass', preset.voice);
      break;
    case 'pattern':
      loadPattern(preset.pattern);
      break;
  }
}
