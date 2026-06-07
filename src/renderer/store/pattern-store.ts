import { create } from 'zustand';
import type { Pattern, Role, Track } from '../../shared/schema';
import type { VoiceSound } from '../../shared/preset-schema';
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
  soloed: boolean[];
  // Preset actuellement chargé par piste (id du preset, ou null = son par défaut/custom).
  // Source unique partagée : dropdown piste, PresetBrowser et tuteur écrivent tous ici
  // → la dropdown reste cohérente avec la sélection globale.
  selectedPreset: Record<Role, string | null>;

  reset: () => void;
  toggleStep: (track: number, step: number) => void;
  setVelocity: (track: number, step: number, v: number) => void;
  setBpm: (v: number) => void;
  setSwing: (v: number) => void;
  setNumSteps: (n: 16 | 32) => void;
  setSynthParam: (track: number, key: string, v: number) => void;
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
}

const NO_PRESET: Record<Role, string | null> = { kick: null, clap: null, hat: null, bass: null };

const mutTrack = (p: Pattern, track: number, fn: (t: Track) => Track): Pattern => ({
  ...p,
  // .map() élargit en Track[] ; la forme tuple (4 pistes) est garantie par le schéma
  tracks: p.tracks.map((t, i) => (i === track ? fn(t) : t)) as Pattern['tracks'],
});

export const usePatternStore = create<PatternState>((set) => ({
  pattern: structuredClone(INITIAL_PATTERN),
  isPlaying: false,
  currentStep: 0,
  soloed: [false, false, false, false],
  selectedPreset: { ...NO_PRESET },

  reset: () =>
    set({
      pattern: structuredClone(INITIAL_PATTERN),
      isPlaying: false,
      currentStep: 0,
      soloed: [false, false, false, false],
      selectedPreset: { ...NO_PRESET },
    }),

  toggleStep: (track, step) =>
    set((s) => ({
      pattern: mutTrack(s.pattern, track, (t) => ({
        ...t,
        steps: t.steps.map((v, i) => (i === step ? !v : v)),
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
      },
    })),

  setSynthParam: (track, key, v) =>
    set((s) => ({
      pattern: mutTrack(s.pattern, track, (t) => ({
        ...t,
        synthParams: { ...t.synthParams, [key]: clamp(v, 0, 1) },
      })),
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
    set({ pattern: p, currentStep: 0, soloed: [false, false, false, false], selectedPreset: selection ?? { ...NO_PRESET } }),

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
          synthParams: { ...sound.synthParams },
          level: sound.level,
          filter: { ...sound.filter },
          sends: { ...sound.sends },
        })),
        selectedPreset: { ...s.selectedPreset, [role]: presetId },
      };
    }),
}));
