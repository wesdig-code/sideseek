import type { LoadedPreset, VoiceSound, LeadVoiceSound } from '../../shared/preset-schema';
import type { Role } from '../../shared/schema';

export interface VoiceOption {
  id: string;
  name: string;
  voice: VoiceSound;
}

/**
 * Sons disponibles pour une piste donnée :
 * - kick/clap/hat → presets « kit » (on prend la voix de ce rôle dans le kit) ;
 * - bass → presets « bass ».
 * Les presets « pattern » ne fournissent pas de voix isolée → ignorés.
 */
export function voiceOptionsForRole(presets: LoadedPreset[], role: Role): VoiceOption[] {
  const out: VoiceOption[] = [];
  for (const { preset } of presets) {
    if (role === 'bass') {
      if (preset.category === 'bass') out.push({ id: preset.id, name: preset.name, voice: preset.voice });
    } else {
      // role: 'kick' | 'clap' | 'hat'
      if (preset.category === 'kit') out.push({ id: preset.id, name: preset.name, voice: preset.voices[role] });
    }
  }
  return out;
}

export interface LeadVoiceOption {
  id: string;
  name: string;
  voice: LeadVoiceSound;
}

/** Sons disponibles pour la piste lead (presets category 'lead'). */
export function leadVoiceOptions(presets: LoadedPreset[]): LeadVoiceOption[] {
  const out: LeadVoiceOption[] = [];
  for (const { preset } of presets) {
    if (preset.category === 'lead') out.push({ id: preset.id, name: preset.name, voice: preset.voice });
  }
  return out;
}
