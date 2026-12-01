import { create } from 'zustand';
import type { Pattern, Role, Track, LeadTrack, LeadVoiceType } from '../../shared/schema';
import { makeEmptyLead, LEAD_PARAM_KEYS, trackParamKeys, TRACK_VOICE_TYPES } from '../../shared/schema';
import type { RootName, ScaleName } from '../../shared/scales';
import type { VoiceSound, LeadVoiceSound } from '../../shared/preset-schema';
import { INITIAL_PATTERN } from './initial-pattern';

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

function resize<T>(arr: T[], len: number, fill: T): T[] {
  if (arr.length === len) return arr;
  if (arr.length > len) return arr.slice(0, len);
  return [...arr, ...Array(len - arr.length).fill(fill)];
}

interface PatternState {
  pattern: Pattern;
  isPlaying: boolean;
  currentStep: number;
  // État mixer transient (non persisté, hors snapshot tuteur) : pistes en solo.
  // Une piste est audible ssi !muted && (aucun solo actif || soloed[i]).
  // Index 0-3 = tracks (kick/clap/hat/bass), index 4 = lead.
  soloed: boolean[];
  // Preset actuellement chargé par piste (id du preset, ou null = son par défaut/custom).
  // Source unique partagée : dropdown piste, PresetBrowser et tuteur écrivent tous ici
  // → la dropdown reste cohérente avec la sélection globale.
  selectedPreset: Record<Role, string | null>;
  // Preset lead actuellement chargé (id du preset, ou null = son par défaut/custom).
  selectedLeadPreset: string | null;

  reset: () => void;
  toggleStep: (track: number, step: number) => void;
  setStep: (track: number, step: number, active: boolean) => void;
  setVelocity: (track: number, step: number, v: number) => void;
  setBpm: (v: number) => void;
  setSwing: (v: number) => void;
  setNumSteps: (n: 16 | 32) => void;
  setSynthParam: (track: number, key: string, v: number) => void;
  setTrackVoiceType: (track: number, voiceType: string) => void;
  setTrackSample: (track: number, sample: NonNullable<Track['sample']>) => void;
  setFilter: (track: number, patch: Partial<Track['filter']>) => void;
  setSend: (track: number, kind: 'reverb' | 'delay', v: number) => void;
  setLevel: (track: number, v: number) => void;
  toggleMute: (track: number) => void;
  toggleSolo: (track: number) => void;
  setSidechain: (amount: number) => void;
  setMaster: (patch: Partial<Pattern['master']>) => void;
  setPlaying: (p: boolean) => void;
  setCurrentStep: (i: number) => void;

  loadPattern: (p: Pattern, selection?: Record<Role, string | null>) => void;
  applyVoiceSound: (role: Role, sound: VoiceSound, presetId?: string | null) => void;

  // Lead actions
  ensureLead: () => void;
  setLeadNote: (step: number, pitch: string, on: boolean) => void;
  setLeadVelocity: (step: number, v: number) => void;
  setLeadKey: (root: RootName, scale: ScaleName) => void;
  setLeadParam: (key: string, v: number) => void;
  setLeadVoiceType: (voiceType: LeadVoiceType) => void;
  setLeadLevel: (v: number) => void;
  toggleLeadMute: () => void;
  toggleLeadLegato: () => void;
  setLeadFilter: (patch: Partial<LeadTrack['filter']>) => void;
  setLeadSend: (kind: 'reverb' | 'delay', v: number) => void;
  applyLeadSound: (sound: LeadVoiceSound, presetId?: string | null) => void;
  applyProgression: (notes: string[][], velocities: number[], key: LeadTrack['key']) => void;
}

const NO_PRESET: Record<Role, string | null> = { kick: null, clap: null, hat: null, bass: null };

const mutTrack = (p: Pattern, track: number, fn: (t: Track) => Track): Pattern => ({
  ...p,
  // .map() élargit en Track[] ; la forme tuple (4 pistes) est garantie par le schéma
  tracks: p.tracks.map((t, i) => (i === track ? fn(t) : t)) as Pattern['tracks'],
});

// Redimensionne un tableau de cases-notes en créant des cases VIDES DISTINCTES (pas de réf partagée).
const resizeNotes = (arr: string[][], len: number): string[][] => {
  if (arr.length === len) return arr;
  if (arr.length > len) return arr.slice(0, len);
  return [...arr, ...Array.from({ length: len - arr.length }, () => [] as string[])];
};

// Applique fn au lead, en l'initialisant (makeEmptyLead) s'il est absent.
const withLead = (p: Pattern, fn: (l: LeadTrack) => LeadTrack): Pattern => ({
  ...p,
  lead: fn(p.lead ?? makeEmptyLead(p.numSteps)),
});

export const usePatternStore = create<PatternState>((set) => ({
  pattern: structuredClone(INITIAL_PATTERN),
  isPlaying: false,
  currentStep: 0,
  soloed: [false, false, false, false, false],
  selectedPreset: { ...NO_PRESET },
  selectedLeadPreset: null,

  reset: () =>
    set({
      pattern: structuredClone(INITIAL_PATTERN),
      isPlaying: false,
      currentStep: 0,
      soloed: [false, false, false, false, false],
      selectedPreset: { ...NO_PRESET },
      selectedLeadPreset: null,
    }),

  toggleStep: (track, step) =>
    set((s) => ({
      pattern: mutTrack(s.pattern, track, (t) => ({
        ...t,
        steps: t.steps.map((v, i) => (i === step ? !v : v)),
      })),
    })),

  setStep: (track, step, active) =>
    set((s) => ({
      pattern: mutTrack(s.pattern, track, (t) => ({
        ...t,
        steps: t.steps.map((v, i) => (i === step ? active : v)),
      })),
    })),

  setVelocity: (track, step, v) =>
    set((s) => ({
      pattern: mutTrack(s.pattern, track, (t) => ({
        ...t,
        velocities: t.velocities.map((x, i) => (i === step ? clamp(v, 0, 1) : x)),
      })),
    })),

  setBpm: (v) => set((s) => ({ pattern: { ...s.pattern, bpm: clamp(v, 60, 250) } })),
  setSwing: (v) => set((s) => ({ pattern: { ...s.pattern, swing: clamp(v, 0, 1) } })),

  setNumSteps: (n) =>
    set((s) => ({
      pattern: {
        ...s.pattern,
        numSteps: n,
        tracks: s.pattern.tracks.map((t) => ({
          ...t,
          steps: resize(t.steps, n, false),
          velocities: resize(t.velocities, n, 0.8),
        })) as Pattern['tracks'],
        lead: s.pattern.lead
          ? {
              ...s.pattern.lead,
              notes: resizeNotes(s.pattern.lead.notes, n),
              velocities: resize(s.pattern.lead.velocities, n, 0.8),
            }
          : null,
      },
    })),

  setSynthParam: (track, key, v) =>
    set((s) => ({
      pattern: mutTrack(s.pattern, track, (t) => ({
        ...t,
        synthParams: { ...t.synthParams, [key]: clamp(v, 0, 1) },
      })),
    })),

  setTrackVoiceType: (track, voiceType) =>
    set((s) => {
      const role = s.pattern.tracks[track].role;
      return {
        pattern: mutTrack(s.pattern, track, (t) => ({
          ...t,
          voiceType,
          sample: null,
          // Les clés de synthParams dépendent du moteur → defaults du nouveau (mirroir setLeadVoiceType).
          synthParams: Object.fromEntries(trackParamKeys(t.role, voiceType).map((k) => [k, 0.5])),
        })),
        // Le son ne correspond plus au preset chargé → dropdown sur « Défaut ».
        selectedPreset: { ...s.selectedPreset, [role]: null },
      };
    }),

  setTrackSample: (track, sample) => set((s) => ({
    pattern: mutTrack(s.pattern, track, (t) => ({ ...t, sample })),
    selectedPreset: { ...s.selectedPreset, [s.pattern.tracks[track].role]: null },
  })),

  setFilter: (track, patch) =>
    set((s) => ({
      pattern: mutTrack(s.pattern, track, (t) => ({ ...t, filter: { ...t.filter, ...patch } })),
    })),

  setSend: (track, kind, v) =>
    set((s) => ({
      pattern: mutTrack(s.pattern, track, (t) => ({
        ...t,
        sends: { ...t.sends, [kind]: clamp(v, 0, 1) },
      })),
    })),

  setLevel: (track, v) =>
    set((s) => ({
      pattern: mutTrack(s.pattern, track, (t) => ({ ...t, level: clamp(v, 0, 1) })),
    })),

  toggleMute: (track) =>
    set((s) => ({
      pattern: mutTrack(s.pattern, track, (t) => ({ ...t, muted: !t.muted })),
    })),

  toggleSolo: (track) =>
    set((s) => ({
      soloed: s.soloed.map((v, i) => (i === track ? !v : v)),
    })),

  setSidechain: (amount) =>
    set((s) => ({
      pattern: {
        ...s.pattern,
        master: { ...s.pattern.master, sidechainAmount: clamp(amount, 0, 1) },
      },
    })),

  setMaster: (patch) =>
    set((s) => ({
      pattern: { ...s.pattern, master: { ...s.pattern.master, ...patch } },
    })),

  setPlaying: (p) => set({ isPlaying: p }),
  setCurrentStep: (i) => set({ currentStep: i }),

  // Charge un pattern complet (rythme + son) : remplace tout, remet le playhead à 0.
  // isPlaying inchangé ; l'AudioEngine reflète via sa subscription au store.
  // selection : presets à afficher pour les pistes (un pattern embarque des sons mais pas
  // de référence de preset → l'appelant peut retrouver kit/bass et les passer ici). Défaut = aucun.
  loadPattern: (p, selection) =>
    set({
      pattern: p,
      currentStep: 0,
      soloed: [false, false, false, false, false],
      selectedPreset: selection ?? { ...NO_PRESET },
      selectedLeadPreset: null,
    }),

  // Échange le sound-design d'une voix, préserve steps/velocities (rythme courant).
  // presetId : id du preset source (dropdown/PresetBrowser/tuteur) → mémorisé pour
  // afficher la sélection ; omis/null = son appliqué sans preset nommé (→ « Défaut »).
  applyVoiceSound: (role, sound, presetId = null) =>
    set((s) => {
      const idx = s.pattern.tracks.findIndex((t) => t.role === role);
      if (idx === -1) return {};
      return {
        pattern: mutTrack(s.pattern, idx, (t) => ({
          ...t,
          // Les presets de son sont écrits pour le moteur par défaut du rôle → on y revient,
          // sinon les clés de synthParams (moteur par défaut) seraient invalides sur un moteur alternatif.
          voiceType: TRACK_VOICE_TYPES[role][0],
          sample: null,
          synthParams: { ...sound.synthParams },
          level: sound.level,
          filter: { ...sound.filter },
          sends: { ...sound.sends },
        })),
        selectedPreset: { ...s.selectedPreset, [role]: presetId },
      };
    }),

  // ---- Lead actions ----

  ensureLead: () =>
    set((s) => (s.pattern.lead ? {} : { pattern: { ...s.pattern, lead: makeEmptyLead(s.pattern.numSteps) } })),

  setLeadNote: (step, pitch, on) =>
    set((s) => ({
      pattern: withLead(s.pattern, (l) => ({
        ...l,
        notes: l.notes.map((cell, i) =>
          i !== step ? cell : on ? Array.from(new Set([...cell, pitch])) : cell.filter((n) => n !== pitch),
        ),
      })),
    })),

  setLeadVelocity: (step, v) =>
    set((s) => ({
      pattern: withLead(s.pattern, (l) => ({
        ...l,
        velocities: l.velocities.map((x, i) => (i === step ? clamp(v, 0, 1) : x)),
      })),
    })),

  setLeadKey: (root, scale) =>
    set((s) => ({ pattern: withLead(s.pattern, (l) => ({ ...l, key: { root, scale } })) })),

  setLeadParam: (key, v) =>
    set((s) => ({
      pattern: withLead(s.pattern, (l) => ({ ...l, synthParams: { ...l.synthParams, [key]: clamp(v, 0, 1) } })),
    })),

  setLeadVoiceType: (voiceType) =>
    set((s) => ({
      pattern: withLead(s.pattern, (l) => ({
        ...l,
        voiceType,
        // Les clés de synthParams dépendent du timbre → on repart des defaults du nouveau
        // (notes/key/level/filter/sends préservés).
        synthParams: Object.fromEntries(LEAD_PARAM_KEYS[voiceType].map((k) => [k, 0.5])),
      })),
      selectedLeadPreset: null,
    })),

  setLeadLevel: (v) =>
    set((s) => ({ pattern: withLead(s.pattern, (l) => ({ ...l, level: clamp(v, 0, 1) })) })),

  toggleLeadMute: () =>
    set((s) => ({ pattern: withLead(s.pattern, (l) => ({ ...l, muted: !l.muted })) })),

  toggleLeadLegato: () =>
    set((s) => ({ pattern: withLead(s.pattern, (l) => ({ ...l, legato: !l.legato })) })),

  setLeadFilter: (patch) =>
    set((s) => ({ pattern: withLead(s.pattern, (l) => ({ ...l, filter: { ...l.filter, ...patch } })) })),

  setLeadSend: (kind, v) =>
    set((s) => ({ pattern: withLead(s.pattern, (l) => ({ ...l, sends: { ...l.sends, [kind]: clamp(v, 0, 1) } })) })),

  applyLeadSound: (sound, presetId = null) =>
    set((s) => ({
      pattern: withLead(s.pattern, (l) => ({
        ...l,
        voiceType: sound.voiceType,
        synthParams: { ...sound.synthParams },
        level: sound.level,
        filter: { ...sound.filter },
        sends: { ...sound.sends },
      })),
      selectedLeadPreset: presetId,
    })),

  // Écrit une progression d'accords dans le lead en préservant le timbre.
  // Crée un lead par défaut (supersaw) si absent. No-op si la longueur ne matche pas
  // le numSteps courant (la compatibilité est garantie en amont : UI grisée, dispatch tuteur).
  applyProgression: (notes, velocities, key) =>
    set((s) => {
      if (notes.length !== s.pattern.numSteps || velocities.length !== s.pattern.numSteps) return {};
      return { pattern: withLead(s.pattern, (l) => ({ ...l, notes, velocities, key })) };
    }),
}));
