import type { ToolDef } from './types';
import { SYNTH_PARAM_KEYS } from '../../shared/schema';

const synthKeysDoc = Object.entries(SYNTH_PARAM_KEYS)
  .map(([role, keys]) => `${role}: ${keys.join(', ')}`)
  .join(' ; ');

export const TOOLS: ToolDef[] = [
  {
    name: 'load_pattern',
    description:
      "Charge un pattern COMPLET dans la sandbox (remplace tout). L'objet doit respecter le " +
      'schéma Pattern : bpm (60-250), swing (0-1), numSteps (16 ou 32), subGenre, master, et ' +
      'exactement 4 pistes ordonnées kick, clap, hat, bass. Chaque piste a steps[] et velocities[] ' +
      "de longueur = numSteps, et un objet synthParams qui DOIT contenir EXACTEMENT les clés du " +
      `rôle (valeurs 0-1) — ${synthKeysDoc}. Toute clé manquante ou en trop fait échouer le chargement. ` +
      'Le pattern peut aussi inclure un champ optionnel "lead" (piste mélodique polyphonique) : ' +
      'notes (tableau de longueur numSteps, chaque case = liste de hauteurs (dièses uniquement, ex. "C4","D#4" ; octaves C2–C6), [] = silence), ' +
      'velocities (longueur numSteps), key { root, scale }, synthParams (cutoff, reso, detune, release), ' +
      'level, filter, sends. Mettre lead à null si pas de mélodie.',
    inputSchema: { type: 'object', additionalProperties: true },
  },
  {
    name: 'load_progression',
    description:
      "Écrit une progression d'accords dans la piste lead SANS toucher aux drums, à la basse " +
      "ni au timbre du lead (crée un lead supersaw par défaut s'il n'y en a pas). À privilégier " +
      'sur load_pattern quand tu veux seulement changer la mélodie/les accords. ' +
      'notes : tableau de longueur = numSteps courant (16 ou 32 ; voir get_current_state), ' +
      'chaque case = liste de hauteurs simultanées (dièses uniquement, ex. "A3","C4","E4" ; ' +
      'octaves C2–C6), [] = pas silencieux. velocities optionnel (longueur numSteps, défaut 0.8). ' +
      'key { root, scale } (scale parmi minor, major, dorian, phrygian, harmonicMinor). ' +
      'Une longueur ≠ numSteps courant fait échouer le chargement.',
    inputSchema: { type: 'object', additionalProperties: true },
  },
  {
    name: 'load_preset',
    description:
      'Charge un preset existant par son id. Un kit échange les sons des 3 voix drum, un bass ' +
      'échange le son de la basse (le rythme courant est préservé), un lead échange le son de la ' +
      'piste mélodique (notes préservées), une progression échange les accords du lead (timbre ' +
      'préservé ; doit avoir la même longueur que le pattern courant), un pattern remplace tout. ' +
      'Utilise list_presets pour connaître les ids disponibles.',
    inputSchema: {
      type: 'object',
      properties: { presetId: { type: 'string', description: 'id du preset' } },
      required: ['presetId'],
    },
  },
  {
    name: 'list_presets',
    description:
      'Liste les presets disponibles, filtrables par sous-genre et/ou catégorie (kit, bass, pattern, lead, progression).',
    inputSchema: {
      type: 'object',
      properties: {
        subGenre: { type: 'string' },
        category: { type: 'string', enum: ['kit', 'bass', 'pattern', 'lead', 'progression'] },
      },
    },
  },
  {
    name: 'get_current_state',
    description: "Retourne l'état courant de la sandbox (pattern chargé). Aucun argument.",
    inputSchema: { type: 'object', properties: {} },
  },
];
