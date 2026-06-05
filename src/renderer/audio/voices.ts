import * as Tone from 'tone';
import type { Role } from '../../shared/schema';

export interface Voice {
  /** Nœud de sortie de la voix (à connecter au filtre de piste). */
  out: Tone.ToneAudioNode;
  trigger: (time: number, velocity: number) => void;
  setParam: (key: string, value: number) => void;
  dispose: () => void;
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export function createVoice(role: Role): Voice {
  switch (role) {
    case 'kick': {
      const dist = new Tone.Distortion(0.3);
      const synth = new Tone.MembraneSynth({ octaves: 6, pitchDecay: 0.05 }).connect(dist);
      // Base frequency in Hz — lerp range 36–80 Hz covers sub-bass kick territory
      let baseFreq: number = 36;
      return {
        out: dist,
        trigger: (time, vel) => synth.triggerAttackRelease(baseFreq, '8n', time, vel),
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
    case 'clap': {
      const filter = new Tone.Filter(1500, 'bandpass');
      const noise = new Tone.NoiseSynth({
        noise: { type: 'white' },
        envelope: { attack: 0.001, decay: 0.18, sustain: 0 },
      }).connect(filter);
      return {
        out: filter,
        trigger: (time, vel) => {
          noise.triggerAttackRelease(0.02, time, vel);
          noise.triggerAttackRelease(0.02, time + 0.01, vel * 0.7);
          noise.triggerAttackRelease(0.02, time + 0.02, vel * 0.5);
        },
        setParam: (key, v) => {
          if (key === 'tone') filter.frequency.value = lerp(800, 4000, v);
          if (key === 'decay') noise.envelope.decay = lerp(0.05, 0.4, v);
          if (key === 'body') filter.Q.value = lerp(0.5, 4, v);
        },
        dispose: () => {
          noise.dispose();
          filter.dispose();
        },
      };
    }
    case 'hat': {
      const filter = new Tone.Filter(8000, 'highpass');
      const noise = new Tone.NoiseSynth({
        noise: { type: 'white' },
        envelope: { attack: 0.001, decay: 0.05, sustain: 0 },
      }).connect(filter);
      return {
        out: filter,
        trigger: (time, vel) => noise.triggerAttackRelease(0.03, time, vel),
        setParam: (key, v) => {
          if (key === 'decay') noise.envelope.decay = lerp(0.02, 0.2, v);
          if (key === 'hpf') filter.frequency.value = lerp(4000, 12000, v);
        },
        dispose: () => {
          noise.dispose();
          filter.dispose();
        },
      };
    }
    case 'bass': {
      const synth = new Tone.MonoSynth({
        oscillator: { type: 'sawtooth' },
        filter: { type: 'lowpass', rolloff: -24 },
        filterEnvelope: {
          attack: 0.005,
          decay: 0.2,
          sustain: 0.1,
          release: 0.2,
          baseFrequency: 200,
          octaves: 3,
        },
        envelope: { attack: 0.005, decay: 0.2, sustain: 0.6, release: 0.2 },
      });
      return {
        out: synth,
        trigger: (time, vel) => synth.triggerAttackRelease('C2', '16n', time, vel),
        setParam: (key, v) => {
          if (key === 'cutoff') synth.filterEnvelope.baseFrequency = lerp(80, 2000, v);
          if (key === 'reso') synth.filter.Q.value = lerp(1, 12, v);
          if (key === 'glide') synth.portamento = lerp(0, 0.1, v);
          if (key === 'env') synth.filterEnvelope.octaves = lerp(1, 5, v);
        },
        dispose: () => synth.dispose(),
      };
    }
  }
}
