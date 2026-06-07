import type { LoadedPreset, Preset } from '../../shared/preset-schema';
import { usePatternStore } from '../store/pattern-store';

// Mappe un Preset validé vers les actions du PatternBridge.
// kit/bass = son seul (préservent le rythme) ; pattern = remplacement complet.
// catalog : presets disponibles, pour retrouver le kit/bass d'un pattern (sinon ignoré).
export function applyPreset(preset: Preset, catalog: LoadedPreset[] = []): void {
  const { applyVoiceSound, loadPattern, applyLeadSound } = usePatternStore.getState();
  switch (preset.category) {
    case 'kit':
      applyVoiceSound('kick', preset.voices.kick, preset.id);
      applyVoiceSound('clap', preset.voices.clap, preset.id);
      applyVoiceSound('hat', preset.voices.hat, preset.id);
      break;
    case 'bass':
      applyVoiceSound('bass', preset.voice, preset.id);
      break;
    case 'lead':
      applyLeadSound(preset.voice, preset.id);
      break;
    case 'pattern': {
      // Un pattern embarque les sons mais aucune référence de preset. On retrouve le kit
      // et la bass du même sous-genre dans le catalogue → la dropdown affiche les bons
      // libellés au lieu de « Défaut ». Aucun match (sous-genre Tier-2, import) → null.
      const find = (category: Preset['category']) =>
        catalog.find((lp) => lp.preset.category === category && lp.preset.subGenre === preset.subGenre)?.preset.id ?? null;
      const kitId = find('kit');
      loadPattern(preset.pattern, { kick: kitId, clap: kitId, hat: kitId, bass: find('bass') });
      break;
    }
  }
}
