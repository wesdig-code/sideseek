import * as Tone from 'tone';
import type { Role, LeadVoiceType } from '../../shared/schema';
import type { FX_KINDS } from '../../shared/song-schema';

export interface Voice {
  ready?: Promise<void>;
  /** Nœud de sortie de la voix (à connecter au filtre de piste). */
  out: Tone.ToneAudioNode;
  trigger: (time: number, velocity: number) => void;
  setParam: (key: string, value: number) => void;
  /** Relâche immédiatement les notes en cours (coupure nette au Stop, #35). */
  releaseAll: () => void;
  dispose: () => void;
}

export interface LeadVoice {
  out: Tone.ToneAudioNode;
  triggerChord: (notes: string[], time: number, velocity: number, duration?: Tone.Unit.Time) => void;
  setParam: (key: string, value: number) => void;
  releaseAll: () => void;
  dispose: () => void;
}

export type FxKind = (typeof FX_KINDS)[number];
export interface FxVoice {
  out: Tone.ToneAudioNode;
  triggerFx: (kind: FxKind, time: number, velocity: number, durationSec: number) => void;
  setParam: (key: string, value: number) => void;
  releaseAll: () => void;
  dispose: () => void;
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export function createVoice(role: Role, voiceType?: string): Voice {
  switch (role) {
    case 'kick': return voiceType === '808' ? createKick808() : createKick909();
    case 'clap': return voiceType === 'snare' ? createSnare() : createClapAnalog();
    case 'hat': return voiceType === 'metallic' ? createHatMetallic() : createHatClosed();
    case 'bass': return voiceType === 'reese' ? createBassReese() : createBassSub();
  }
}

function createKick909(): Voice {
  const dist = new Tone.Distortion(0.3);
  const synth = new Tone.MembraneSynth({ octaves: 6, pitchDecay: 0.05 }).connect(dist);
  // Base frequency in Hz — lerp range 36–80 Hz covers sub-bass kick territory
  let baseFreq: number = 36;
  return {
    out: dist,
    trigger: (time, vel) => synth.triggerAttackRelease(baseFreq, '8n', time, vel),
    releaseAll: () => synth.triggerRelease(),
    setParam: (key, v) => {
      if (key === 'tune') baseFreq = lerp(36, 80, v);
      if (key === 'decay') synth.envelope.decay = lerp(0.1, 0.8, v);
      if (key === 'punch') synth.octaves = lerp(3, 10, v);
      if (key === 'drive') dist.distortion = v;
    },
    dispose: () => {
      synth.dispose();
      dist.dispose();
    },
  };
}

function createClapAnalog(): Voice {
  const filter = new Tone.Filter(1500, 'bandpass');
  // 3 separate NoiseSynth instances — NoiseSynth is monophonic, so using one and
  // re-triggering it 3×  would cut off earlier layers. Separate instances let all
  // three layers ring simultaneously, which is the defining texture of a real clap.
  const makeNoise = () =>
    new Tone.NoiseSynth({
      noise: { type: 'white' },
      envelope: { attack: 0.001, decay: 0.18, sustain: 0 },
    }).connect(filter);
  const noises = [makeNoise(), makeNoise(), makeNoise()] as const;
  // spread controls the time gap between the 3 layers (0 = tight, 1 = wide)
  let spread = 0.4;
  return {
    out: filter,
    trigger: (time, vel) => {
      const gap = 0.5 + spread; // 0.5–1.5 scaling factor on the base offsets
      noises[0].triggerAttackRelease(0.02, time, vel);
      noises[1].triggerAttackRelease(0.02, time + 0.01 * gap, vel * 0.7);
      noises[2].triggerAttackRelease(0.02, time + 0.02 * gap, vel * 0.5);
    },
    releaseAll: () => noises.forEach((n) => n.triggerRelease()),
    setParam: (key, v) => {
      if (key === 'tone') filter.frequency.value = lerp(800, 4000, v);
      if (key === 'decay') {
        const d = lerp(0.05, 0.4, v);
        noises[0].envelope.decay = d;
        noises[1].envelope.decay = d;
        noises[2].envelope.decay = d;
      }
      if (key === 'spread') spread = v;
      if (key === 'body') filter.Q.value = lerp(0.5, 4, v);
    },
    dispose: () => {
      noises[0].dispose();
      noises[1].dispose();
      noises[2].dispose();
      filter.dispose();
    },
  };
}

function createHatClosed(): Voice {
  const filter = new Tone.Filter(8000, 'highpass');
  const panner = new Tone.Panner(0);
  filter.connect(panner);
  const noise = new Tone.NoiseSynth({
    noise: { type: 'white' },
    envelope: { attack: 0.001, decay: 0.05, sustain: 0 },
  }).connect(filter);
  return {
    out: panner,
    trigger: (time, vel) => noise.triggerAttackRelease(0.03, time, vel),
    releaseAll: () => noise.triggerRelease(),
    setParam: (key, v) => {
      if (key === 'decay') noise.envelope.decay = lerp(0.02, 0.2, v);
      if (key === 'hpf') filter.frequency.value = lerp(4000, 12000, v);
      // tone: controls HPF resonance → brighter/darker hat colour
      if (key === 'tone') filter.Q.value = lerp(0.5, 4, v);
      // pan: 0 = full left, 0.5 = centre, 1 = full right
      if (key === 'pan') panner.pan.value = lerp(-1, 1, v);
    },
    dispose: () => {
      noise.dispose();
      filter.dispose();
      panner.dispose();
    },
  };
}

function createBassSub(): Voice {
  // Basse 2 couches pour tuer le « pouet » nasal d'orgue :
  //   1) SUB sinus pur sur la fondamentale → poids et rondeur propres, NON filtré
  //      (il ne passe pas par le lowpass), donc le grave reste net quoi qu'on règle ;
  //   2) couche de caractère : scie filtrée passe-bas, mixée discrètement, juste de quoi
  //      donner du grain et de la présence sans ramener le médium nasillard.
  const out = new Tone.Gain();
  const subGain = new Tone.Gain(0.85).connect(out);
  const sub = new Tone.Synth({
    oscillator: { type: 'sine' },
    envelope: { attack: 0.006, decay: 0.3, sustain: 0.85, release: 0.18 },
  }).connect(subGain);

  const charGain = new Tone.Gain(0.4).connect(out);
  const synth = new Tone.MonoSynth({
    oscillator: { type: 'sawtooth' },
    filter: { type: 'lowpass', rolloff: -24 },
    filterEnvelope: {
      attack: 0.005,
      decay: 0.22,
      sustain: 0.1,
      release: 0.2,
      // Base de cutoff plus basse (200 → 140 Hz) : le balayage ne monte plus dans le
      // médium qui rendait le timbre nasal.
      baseFrequency: 140,
      octaves: 2,
    },
    envelope: { attack: 0.006, decay: 0.22, sustain: 0.3, release: 0.16 },
  }).connect(charGain);

  return {
    out,
    // Hauteur fixée à C2 — la gestion des notes (bassline mélodique) est hors scope ici.
    trigger: (time, vel) => {
      sub.triggerAttackRelease('C2', '16n', time, vel);
      synth.triggerAttackRelease('C2', '16n', time, vel);
    },
    releaseAll: () => { sub.triggerRelease(); synth.triggerRelease(); },
    setParam: (key, v) => {
      // Cutoff agit sur la couche de caractère uniquement (le sub reste pur).
      if (key === 'cutoff') synth.filterEnvelope.baseFrequency = lerp(70, 1400, v);
      // Résonance : pic doux (max 6) — c'est lui le « pouet » quand il monte.
      if (key === 'reso') synth.filter.Q.value = lerp(0.7, 6, v);
      if (key === 'glide') {
        synth.portamento = lerp(0, 0.1, v);
        sub.portamento = lerp(0, 0.1, v);
      }
      // Profondeur d'enveloppe de filtre (caractère), balayage mesuré.
      if (key === 'env') synth.filterEnvelope.octaves = lerp(0.8, 3.5, v);
    },
    dispose: () => {
      sub.dispose();
      subGain.dispose();
      synth.dispose();
      charGain.dispose();
      out.dispose();
    },
  };
}

function createKick808(): Voice {
  const dist = new Tone.Distortion(0.15);
  const synth = new Tone.MembraneSynth({ octaves: 4, pitchDecay: 0.08 }).connect(dist);
  let baseFreq = 38;
  return {
    out: dist,
    trigger: (time, vel) => synth.triggerAttackRelease(baseFreq, '4n', time, vel), // '4n' long boom
    releaseAll: () => synth.triggerRelease(),
    setParam: (key, v) => {
      if (key === 'tune') baseFreq = lerp(28, 55, v);
      if (key === 'decay') synth.envelope.decay = lerp(0.3, 1.4, v);
      if (key === 'sub') synth.pitchDecay = lerp(0.02, 0.25, v); // longueur de chute de pitch = rondeur du sub
      if (key === 'drive') dist.distortion = v;
    },
    dispose: () => { synth.dispose(); dist.dispose(); },
  };
}

function createSnare(): Voice {
  const out = new Tone.Gain();
  const noiseGain = new Tone.Gain(0.8).connect(out);
  const noiseFilter = new Tone.Filter(2000, 'bandpass').connect(noiseGain);
  const noise = new Tone.NoiseSynth({ noise: { type: 'white' }, envelope: { attack: 0.001, decay: 0.2, sustain: 0 } }).connect(noiseFilter);
  const bodyGain = new Tone.Gain(0.5).connect(out);
  const body = new Tone.Synth({ oscillator: { type: 'triangle' }, envelope: { attack: 0.001, decay: 0.18, sustain: 0 } }).connect(bodyGain);
  return {
    out,
    trigger: (time, vel) => {
      noise.triggerAttackRelease(0.02, time, vel);
      body.triggerAttackRelease('D3', '16n', time, vel);
    },
    releaseAll: () => { noise.triggerRelease(); body.triggerRelease(); },
    setParam: (key, v) => {
      if (key === 'tone') noiseFilter.frequency.value = lerp(800, 5000, v);
      if (key === 'decay') { noise.envelope.decay = lerp(0.05, 0.4, v); body.envelope.decay = lerp(0.05, 0.35, v); }
      if (key === 'snap') noiseGain.gain.value = lerp(0.2, 1.2, v);
      if (key === 'body') bodyGain.gain.value = lerp(0, 1, v);
    },
    dispose: () => { noise.dispose(); noiseFilter.dispose(); noiseGain.dispose(); body.dispose(); bodyGain.dispose(); out.dispose(); },
  };
}

function createHatMetallic(): Voice {
  const panner = new Tone.Panner(0);
  const filter = new Tone.Filter(7000, 'highpass').connect(panner);
  const metal = new Tone.MetalSynth({
    envelope: { attack: 0.001, decay: 0.1, release: 0.01 },
    harmonicity: 5.1,
    resonance: 4000,
    octaves: 1.5,
  } as ConstructorParameters<typeof Tone.MetalSynth>[0]).connect(filter);
  return {
    out: panner,
    trigger: (time, vel) => metal.triggerAttackRelease('32n', time, vel),
    releaseAll: () => metal.triggerRelease(),
    setParam: (key, v) => {
      if (key === 'decay') metal.envelope.decay = lerp(0.02, 0.25, v);
      if (key === 'tune') metal.frequency.value = lerp(200, 800, v);
      if (key === 'tone') filter.frequency.value = lerp(4000, 12000, v);
      if (key === 'pan') panner.pan.value = lerp(-1, 1, v);
    },
    dispose: () => { metal.dispose(); filter.dispose(); panner.dispose(); },
  };
}

function createBassReese(): Voice {
  const synth = new Tone.MonoSynth({
    oscillator: { type: 'fatsawtooth', count: 3, spread: 30 },
    filter: { type: 'lowpass', rolloff: -24 },
    filterEnvelope: { attack: 0.01, decay: 0.3, sustain: 0.4, release: 0.3, baseFrequency: 200, octaves: 2 },
    envelope: { attack: 0.01, decay: 0.3, sustain: 0.8, release: 0.3 },
  } as ConstructorParameters<typeof Tone.MonoSynth>[0]);
  return {
    out: synth,
    trigger: (time, vel) => synth.triggerAttackRelease('C2', '8n', time, vel),
    releaseAll: () => synth.triggerRelease(),
    setParam: (key, v) => {
      if (key === 'cutoff') synth.filterEnvelope.baseFrequency = lerp(80, 1800, v);
      if (key === 'reso') synth.filter.Q.value = lerp(0.7, 8, v);
      if (key === 'detune') synth.set({ oscillator: { type: 'fatsawtooth', spread: lerp(0, 60, v) } } as Parameters<typeof synth.set>[0]);
      if (key === 'env') synth.filterEnvelope.octaves = lerp(0.5, 4, v);
    },
    dispose: () => synth.dispose(),
  };
}

function createAcid303(): LeadVoice {
  // TB-303 : monophonique, sawtooth, filtre lowpass très résonant, enveloppe de filtre
  // percussive (le « miaulement » acid). Joue la note la plus grave de l'accord (mono).
  const synth = new Tone.MonoSynth({
    oscillator: { type: 'sawtooth' },
    filter: { type: 'lowpass', rolloff: -24 },
    filterEnvelope: { attack: 0.005, decay: 0.2, sustain: 0.1, release: 0.2, baseFrequency: 300, octaves: 3 },
    envelope: { attack: 0.005, decay: 0.2, sustain: 0.2, release: 0.1 },
  } as ConstructorParameters<typeof Tone.MonoSynth>[0]);
  const filter = new Tone.Filter(8000, 'lowpass');
  synth.connect(filter);
  return {
    out: filter,
    triggerChord: (notes, time, vel, duration = '16n') => {
      if (notes.length === 0) return;
      synth.triggerAttackRelease(notes[0], duration, time, vel); // mono : 1re note
    },
    releaseAll: () => synth.triggerRelease(),
    setParam: (key, v) => {
      if (key === 'cutoff') synth.filterEnvelope.baseFrequency = lerp(80, 2000, v);
      if (key === 'reso') synth.filter.Q.value = lerp(1, 18, v);
      if (key === 'env') synth.filterEnvelope.octaves = lerp(0, 5, v);
      if (key === 'decay') { synth.filterEnvelope.decay = lerp(0.05, 0.5, v); synth.envelope.decay = lerp(0.05, 0.5, v); }
    },
    dispose: () => { synth.dispose(); filter.dispose(); },
  };
}

function createSupersaw(): LeadVoice {
  // Supersaw adouci : cutoff plafonné plus bas et résonance réduite par rapport à l'ancien
  // patch (qui montait à 12 kHz / Q 8) — c'est ce qui le rendait strident.
  const synth = new Tone.PolySynth(Tone.Synth, {
    oscillator: { type: 'fatsawtooth', spread: 20, count: 3 },
    envelope: { attack: 0.02, decay: 0.2, sustain: 0.5, release: 0.4 },
  } as Parameters<typeof Tone.PolySynth.prototype.set>[0]);
  const filter = new Tone.Filter(2200, 'lowpass');
  synth.connect(filter);
  return {
    out: filter,
    triggerChord: (notes, time, vel, duration = '16n') => synth.triggerAttackRelease(notes, duration, time, vel),
    releaseAll: () => synth.releaseAll(),
    setParam: (key, v) => {
      if (key === 'cutoff') filter.frequency.value = lerp(200, 9000, v);
      if (key === 'reso') filter.Q.value = lerp(0.5, 5, v);
      if (key === 'detune') synth.set({ oscillator: { type: 'fatsawtooth', spread: lerp(0, 60, v) } });
      if (key === 'release') synth.set({ envelope: { release: lerp(0.05, 1.5, v) } });
    },
    dispose: () => { synth.dispose(); filter.dispose(); },
  };
}

function createFmPiano(): LeadVoice {
  // Piano électrique FM (esprit Rhodes/DX7) : enveloppe percussive, modulation sinus.
  const synth = new Tone.PolySynth(Tone.FMSynth, {
    harmonicity: 2,
    modulationIndex: 8,
    oscillator: { type: 'sine' },
    envelope: { attack: 0.002, decay: 1.2, sustain: 0.1, release: 0.8 },
    modulation: { type: 'sine' },
    modulationEnvelope: { attack: 0.002, decay: 0.4, sustain: 0.1, release: 0.5 },
  } as Parameters<typeof Tone.PolySynth.prototype.set>[0]);
  const filter = new Tone.Filter(6000, 'lowpass');
  synth.connect(filter);
  return {
    out: filter,
    triggerChord: (notes, time, vel, duration = '8n') => synth.triggerAttackRelease(notes, duration, time, vel),
    releaseAll: () => synth.releaseAll(),
    setParam: (key, v) => {
      if (key === 'cutoff') filter.frequency.value = lerp(400, 12000, v);
      if (key === 'brightness') synth.set({ modulationIndex: lerp(1, 18, v) });
      if (key === 'bell') synth.set({ harmonicity: lerp(0.5, 4, v) });
      if (key === 'release') synth.set({ envelope: { release: lerp(0.1, 2, v) } });
    },
    dispose: () => { synth.dispose(); filter.dispose(); },
  };
}

function createSoft(): LeadVoice {
  // Nappe/keys douce : onde triangle (peu d'harmoniques), attaque réglable.
  const synth = new Tone.PolySynth(Tone.Synth, {
    oscillator: { type: 'triangle' },
    envelope: { attack: 0.05, decay: 0.3, sustain: 0.6, release: 0.6 },
  } as Parameters<typeof Tone.PolySynth.prototype.set>[0]);
  const filter = new Tone.Filter(3000, 'lowpass');
  synth.connect(filter);
  return {
    out: filter,
    triggerChord: (notes, time, vel, duration = '16n') => synth.triggerAttackRelease(notes, duration, time, vel),
    releaseAll: () => synth.releaseAll(),
    setParam: (key, v) => {
      if (key === 'cutoff') filter.frequency.value = lerp(200, 8000, v);
      if (key === 'reso') filter.Q.value = lerp(0.5, 4, v);
      if (key === 'attack') synth.set({ envelope: { attack: lerp(0.005, 0.4, v) } });
      if (key === 'release') synth.set({ envelope: { release: lerp(0.1, 1.5, v) } });
    },
    dispose: () => { synth.dispose(); filter.dispose(); },
  };
}

export function createRumble(): Voice {
  // Sub sinus distordu : roule entre les kicks (sidechainé côté engine).
  // L'enveloppe Synth est fixe ; c'est la durée de note (rollSec) qui contrôle la longueur du roulement.
  const dist = new Tone.Distortion(0.2);
  const lp = new Tone.Filter(220, 'lowpass').connect(dist);
  const sub = new Tone.Synth({
    oscillator: { type: 'sine' },
    envelope: { attack: 0.005, decay: 0.4, sustain: 0.25, release: 0.3 },
  }).connect(lp);
  let baseNote = 'C1';
  let rollSec = 0.6; // longueur du roulement (durée de la note)
  return {
    out: dist,
    // Le sub tient pendant rollSec — c'est le roulement grave entre deux kicks.
    trigger: (time, vel) => sub.triggerAttackRelease(baseNote, rollSec, time, vel),
    releaseAll: () => sub.triggerRelease(),
    setParam: (key, v) => {
      if (key === 'tune') baseNote = Tone.Frequency(lerp(28, 60, v), 'hz').toNote();
      if (key === 'decay') rollSec = lerp(0.2, 1.4, v); // longueur du roulement (durée de la note)
      if (key === 'drive') dist.distortion = v;
      if (key === 'tone') lp.frequency.value = lerp(80, 600, v);
    },
    dispose: () => { sub.dispose(); lp.dispose(); dist.dispose(); },
  };
}

export function createPad(): LeadVoice {
  // Nappe poly tenue, attaque/relâche longs (réutilise l'interface LeadVoice pour triggerChord).
  const synth = new Tone.PolySynth(Tone.Synth, {
    oscillator: { type: 'fatsawtooth', count: 2, spread: 30 },
    envelope: { attack: 0.6, decay: 0.4, sustain: 0.8, release: 1.6 },
  } as Parameters<typeof Tone.PolySynth.prototype.set>[0]);
  const filter = new Tone.Filter(1200, 'lowpass');
  synth.connect(filter);
  return {
    out: filter,
    triggerChord: (notes, time, vel, duration = '1m') => synth.triggerAttackRelease(notes, duration, time, vel * 0.7),
    releaseAll: () => synth.releaseAll(),
    setParam: (key, v) => {
      if (key === 'cutoff') filter.frequency.value = lerp(300, 6000, v);
      if (key === 'attack') synth.set({ envelope: { attack: lerp(0.1, 1.5, v) } });
      if (key === 'release') synth.set({ envelope: { release: lerp(0.3, 3, v) } });
      if (key === 'shimmer') synth.set({ oscillator: { type: 'fatsawtooth', spread: lerp(10, 70, v) } });
    },
    dispose: () => { synth.dispose(); filter.dispose(); },
  };
}

export function createFx(): FxVoice {
  // Bruit filtré balayé + boom pour l'impact. Le balayage suit la durée du clip.
  const out = new Tone.Gain(1);
  const amp = new Tone.Gain(0).connect(out);
  const filter = new Tone.Filter(800, 'bandpass').connect(amp);
  const noise = new Tone.Noise('white').start().connect(filter);
  const boom = new Tone.MembraneSynth({ octaves: 6, pitchDecay: 0.1 }).connect(out);
  let sweep = 0.6, tone = 0.5;
  return {
    out,
    triggerFx: (kind, time, vel, durationSec) => {
      const g = amp.gain, f = filter.frequency;
      const dur = kind === 'impact' ? 0.4 : Math.max(0.2, durationSec);
      g.cancelScheduledValues(time);
      f.cancelScheduledValues(time);
      if (kind === 'riser') {
        g.setValueAtTime(0.0001, time); g.linearRampToValueAtTime(vel * 0.6, time + dur); g.linearRampToValueAtTime(0, time + dur + 0.05);
        f.setValueAtTime(lerp(200, 800, tone), time); f.exponentialRampToValueAtTime(lerp(2000, 8000, sweep), time + dur);
      } else if (kind === 'downlifter') {
        g.setValueAtTime(vel * 0.6, time); g.linearRampToValueAtTime(0, time + dur);
        f.setValueAtTime(lerp(4000, 10000, sweep), time); f.exponentialRampToValueAtTime(300, time + dur);
      } else {
        g.setValueAtTime(vel, time); g.exponentialRampToValueAtTime(0.0001, time + dur);
        boom.triggerAttackRelease(50, 0.3, time, vel);
      }
    },
    // Coupure nette : ferme l'ampli du balayage (le bruit tourne en continu) et relâche le boom (#35).
    releaseAll: () => {
      const now = Tone.now();
      amp.gain.cancelScheduledValues(now);
      amp.gain.setValueAtTime(0, now);
      boom.triggerRelease(now);
    },
    setParam: (key, v) => {
      if (key === 'sweep') sweep = v;
      if (key === 'tone') tone = v;
      /* decay/drive réservés (réglage fin SP3) */
    },
    dispose: () => { noise.dispose(); filter.dispose(); amp.dispose(); boom.dispose(); out.dispose(); },
  };
}

export function createLeadVoice(voiceType: LeadVoiceType): LeadVoice {
  switch (voiceType) {
    case 'fmPiano': return createFmPiano();
    case 'soft': return createSoft();
    case 'acid303': return createAcid303();
    case 'supersaw':
    default: return createSupersaw();
  }
}
