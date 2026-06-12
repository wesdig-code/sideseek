import type { ToolDef } from './types';
import { SYNTH_PARAM_KEYS } from '../../shared/schema';

const synthKeysDoc = Object.entries(SYNTH_PARAM_KEYS)
  .map(([role, keys]) => `${role}: ${keys.join(', ')}`)
  .join(' ; ');

export const PATTERN_TOOLS: ToolDef[] = [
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

const LANE_DOC =
  'lane (slug) parmi : kick, clap, hats, sub_bass, lead, rumble, pad, fx.';

export const SONG_TOOLS: ToolDef[] = [
  {
    name: 'add_loop',
    description:
      "Pose la BOUCLE courante de la sandbox (toutes les pistes du pattern) comme clips dans " +
      "l'arrangement, à partir de la mesure atBar (0 = première mesure). Équivaut au bouton " +
      "« Envoyer la boucle ». Échoue (no-op signalé) si ça chevauche des clips existants.",
    inputSchema: {
      type: 'object',
      properties: { atBar: { type: 'integer', minimum: 0, description: 'mesure de début (0-indexée)' } },
      required: ['atBar'],
    },
  },
  {
    name: 'add_clip',
    description:
      'Crée un clip VIDE (par défaut pour la lane) sur une seule lane, à atBar, de lengthBars mesures. ' +
      `${LANE_DOC} Le contenu fin (pas/notes) s'édite dans la sandbox. No-op si chevauchement / pas de place.`,
    inputSchema: {
      type: 'object',
      properties: {
        lane: { type: 'string', enum: ['kick', 'clap', 'hats', 'sub_bass', 'lead', 'rumble', 'pad', 'fx'] },
        atBar: { type: 'integer', minimum: 0 },
        lengthBars: { type: 'integer', minimum: 1 },
      },
      required: ['lane', 'atBar', 'lengthBars'],
    },
  },
  {
    name: 'move_clip',
    description:
      'Déplace le clip d’index `index` d’une lane vers la mesure toBar. ' +
      `${LANE_DOC} index = position du clip dans sa lane (cf. get_song_state). No-op si chevauchement.`,
    inputSchema: {
      type: 'object',
      properties: {
        lane: { type: 'string', enum: ['kick', 'clap', 'hats', 'sub_bass', 'lead', 'rumble', 'pad', 'fx'] },
        index: { type: 'integer', minimum: 0 },
        toBar: { type: 'integer', minimum: 0 },
      },
      required: ['lane', 'index', 'toBar'],
    },
  },
  {
    name: 'delete_clip',
    description: `Supprime le clip d’index index d’une lane. ${LANE_DOC}`,
    inputSchema: {
      type: 'object',
      properties: {
        lane: { type: 'string', enum: ['kick', 'clap', 'hats', 'sub_bass', 'lead', 'rumble', 'pad', 'fx'] },
        index: { type: 'integer', minimum: 0 },
      },
      required: ['lane', 'index'],
    },
  },
  {
    name: 'duplicate_clip',
    description: `Duplique le clip d’index index d’une lane juste après lui (premier emplacement libre). ${LANE_DOC}`,
    inputSchema: {
      type: 'object',
      properties: {
        lane: { type: 'string', enum: ['kick', 'clap', 'hats', 'sub_bass', 'lead', 'rumble', 'pad', 'fx'] },
        index: { type: 'integer', minimum: 0 },
      },
      required: ['lane', 'index'],
    },
  },
  {
    name: 'set_song_bpm',
    description: 'Règle le tempo du morceau (60-250 BPM).',
    inputSchema: {
      type: 'object',
      properties: { bpm: { type: 'number', minimum: 60, maximum: 250 } },
      required: ['bpm'],
    },
  },
  {
    name: 'set_lane_mix',
    description:
      'Règle le mixage d’une lane : level, muted, solo, reverbSend, delaySend (tous optionnels, 0-1 sauf bool). ' +
      `${LANE_DOC}`,
    inputSchema: {
      type: 'object',
      properties: {
        lane: { type: 'string', enum: ['kick', 'clap', 'hats', 'sub_bass', 'lead', 'rumble', 'pad', 'fx'] },
        level: { type: 'number', minimum: 0, maximum: 1 },
        muted: { type: 'boolean' },
        solo: { type: 'boolean' },
        reverbSend: { type: 'number', minimum: 0, maximum: 1 },
        delaySend: { type: 'number', minimum: 0, maximum: 1 },
      },
      required: ['lane'],
    },
  },
  {
    name: 'set_master',
    description:
      'Règle le bus master : sidechainAmount, sidechainRelease, level, reverbMix, delayMix (tous optionnels, 0-1).',
    inputSchema: {
      type: 'object',
      properties: {
        sidechainAmount: { type: 'number', minimum: 0, maximum: 1 },
        sidechainRelease: { type: 'number', minimum: 0, maximum: 1 },
        level: { type: 'number', minimum: 0, maximum: 1 },
        reverbMix: { type: 'number', minimum: 0, maximum: 1 },
        delayMix: { type: 'number', minimum: 0, maximum: 1 },
      },
    },
  },
  {
    name: 'get_song_state',
    description: "Retourne l’état courant de l’arrangement (song : lanes, clips, mixage). Aucun argument.",
    inputSchema: { type: 'object', properties: {} },
  },
];
