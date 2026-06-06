import * as Tone from 'tone';
import type { Pattern } from '../../shared/schema';
import { ROLES } from '../../shared/schema';
import { createVoice, type Voice } from './voices';
import { stepEvents } from './scheduling';

export class AudioEngine {
  private voices: Voice[] = [];
  private filters: Tone.Filter[] = [];
  private trackGains: Tone.Gain[] = [];
  private sendReverb: Tone.Gain[] = [];
  private sendDelay: Tone.Gain[] = [];
  private reverb!: Tone.Reverb;
  private delay!: Tone.PingPongDelay;
  /** Sidechain gain node: ducked on kick triggers, ramps back to 1. Applied to all non-kick tracks. */
  private duck!: Tone.Gain;
  private master!: Tone.Gain;
  private seq: Tone.Sequence<number> | null = null;
  private seqLength = 0;
  private pattern: Pattern | null = null;
  private onStep?: (i: number) => void;
  private built = false;
  /** True entre start() et stop(). Tant que false, le master reste coupé (0) même si applyPattern est rappelé (ex. réglage d'un knob à l'arrêt). */
  private playing = false;

  // Cache sentinels to guard reverb IR regeneration and delay time changes.
  // Sentinel values (-1 / '') ensure the first applyPattern always sets the real values.
  private lastReverbDecay = -1;
  private lastReverbSize = -1;
  private lastDelayTime = '';

  setOnStep(cb: (i: number) => void) {
    this.onStep = cb;
  }

  private build() {
    if (this.built) return;
    this.master = new Tone.Gain(0.78).connect(Tone.getDestination());
    this.duck = new Tone.Gain(1).connect(this.master);
    // FX returns route through duck so reverb/delay tails pump with the sidechain.
    // Trade-off: any kick send would also duck, but kick sends are 0 in all factory patterns.
    this.reverb = new Tone.Reverb({ decay: 2.1, wet: 1 }).connect(this.duck);
    this.delay = new Tone.PingPongDelay({ delayTime: '8n.', feedback: 0.45, wet: 1 }).connect(this.duck);

    ROLES.forEach((role, i) => {
      const voice = createVoice(role);
      // Per-track filter and gain
      const filter = new Tone.Filter(20000, 'lowpass');
      const gain = new Tone.Gain(0.8);
      voice.out.connect(filter);
      filter.connect(gain);
      // Dry path: kick -> master direct; all others -> duck (sidechain Gain node)
      gain.connect(role === 'kick' ? this.master : this.duck);
      // Parallel send gains to FX buses
      const sr = new Tone.Gain(0).connect(this.reverb);
      const sd = new Tone.Gain(0).connect(this.delay);
      gain.connect(sr);
      gain.connect(sd);
      this.voices[i] = voice;
      this.filters[i] = filter;
      this.trackGains[i] = gain;
      this.sendReverb[i] = sr;
      this.sendDelay[i] = sd;
    });

    this.built = true;
  }

  /** Must be called on a user interaction (first Play click) — initialises AudioContext. */
  async start() {
    await Tone.start();
    this.build();
    this.playing = true;
    // applyPattern rétablit le master (via this.playing) en annulant la coupure d'un stop précédent.
    if (this.pattern) this.applyPattern(this.pattern);
    Tone.getTransport().start();
  }

  stop() {
    this.playing = false;
    Tone.getTransport().stop();
    if (!this.built) return;
    // Stop = silence immédiat. Arrêter le transport ne fait que cesser les triggers ;
    // les bus reverb/delay gardent leurs queues en mémoire (l'écho du delay continue de
    // sonner). On coupe donc le master pour tuer ces queues d'un coup.
    const now = Tone.now();
    const g = this.master.gain;
    g.cancelScheduledValues(now);
    g.setValueAtTime(g.value, now);
    g.linearRampToValueAtTime(0, now + 0.03);
  }

  /**
   * Applies pattern state to the transport and audio graph.
   * Safe to call before `start()` — the pattern is stored and applied once the graph is built.
   * After `start()`, rebuilds the Sequence and updates all voice/filter/FX params.
   */
  applyPattern(pattern: Pattern) {
    this.pattern = pattern;
    const transport = Tone.getTransport();
    transport.bpm.value = pattern.bpm;
    transport.swing = pattern.swing;
    transport.swingSubdivision = '16n';

    // Graph not yet built (before first Play) — store pattern and return.
    if (!this.built) return;

    pattern.tracks.forEach((t, i) => {
      // Apply synth params
      Object.entries(t.synthParams).forEach(([k, v]) => this.voices[i].setParam(k, v));
      // Track level — coupé à 0 si la piste est mutée (dry + sends éteints).
      this.trackGains[i].gain.value = t.muted ? 0 : t.level;
      // Send levels
      this.sendReverb[i].gain.value = t.sends.reverb;
      this.sendDelay[i].gain.value = t.sends.delay;
      // Per-track filter
      const f = this.filters[i];
      if (t.filter.type === 'off') {
        f.frequency.value = 20000;
      } else {
        f.type = t.filter.type === 'hp' ? 'highpass' : 'lowpass';
        f.frequency.value = t.filter.cutoff;
        f.Q.value = t.filter.resonance * 12;
      }
    });

    // Bus FX params — mix/feedback update unconditionally (no expensive side-effects).
    this.reverb.wet.value = pattern.master.reverbBus.mix;
    this.delay.feedback.value = pattern.master.delayBus.feedback;
    this.delay.wet.value = pattern.master.delayBus.mix;
    // Master : à l'arrêt on garde 0 (sinon régler un knob rallumerait les queues FX) ;
    // en lecture on applique le niveau et on annule toute coupure programmée par stop().
    {
      const now = Tone.now();
      this.master.gain.cancelScheduledValues(now);
      this.master.gain.setValueAtTime(this.playing ? pattern.master.level : 0, now);
    }

    // FIX A — reverb decay & size (preDelay).
    // Tone.Reverb regenerates the impulse response on every set of decay/preDelay,
    // so we guard these with sentinel caches: only set when the value actually changed.
    const rb = pattern.master.reverbBus;
    if (rb.decay !== this.lastReverbDecay) {
      // decay is a plain writable number property on Tone.Reverb (triggers async IR regen — fire-and-forget).
      this.reverb.decay = rb.decay;
      this.lastReverbDecay = rb.decay;
    }
    if (rb.size !== this.lastReverbSize) {
      // "size" -> preDelay (perceived room size); mapped to short seconds (0..0.1 s).
      // Tone v15: preDelay is a plain writable number on Tone.Reverb (also triggers IR regen).
      this.reverb.preDelay = rb.size * 0.1;
      this.lastReverbSize = rb.size;
    }

    // FIX B — delay time from the store (guarded).
    // PingPongDelay.delayTime is a Tone Time Param; it accepts musical-notation strings at runtime
    // even though the TS type is `number`. We cast via `unknown` to satisfy the compiler while
    // preserving the correct runtime behaviour (Tone resolves notation strings internally).
    const db = pattern.master.delayBus;
    if (db.time !== this.lastDelayTime) {
      this.delay.delayTime.value = db.time as unknown as number;
      this.lastDelayTime = db.time;
    }

    // Only (re)create the Sequence when it doesn't exist yet or when numSteps changed.
    // The callback reads this.pattern (the instance field set above) so step toggles,
    // velocity, param, and sidechain changes are reflected WITHOUT recreating the sequence —
    // the playhead never resets on knob turns or step toggles.
    if (!this.seq || this.seqLength !== pattern.numSteps) {
      this.seq?.stop().dispose();
      this.seqLength = pattern.numSteps;
      const indices = Array.from({ length: pattern.numSteps }, (_, i) => i);
      this.seq = new Tone.Sequence<number>(
        (time, step) => {
          const p = this.pattern!;
          const events = stepEvents(p, step);
          for (const e of events) {
            this.voices[e.trackIndex].trigger(time, e.velocity);
            if (e.role === 'kick') {
              this.applyDuck(time, p.master.sidechainAmount, p.master.sidechainRelease);
            }
          }
          this.onStep?.(step);
        },
        indices,
        '16n',
      ).start(0);
    }
  }

  /**
   * Sidechain ducking: drop the duck Gain node to `1 - amount` immediately,
   * then linear-ramp back to 1 over `releaseMs` milliseconds.
   */
  private applyDuck(time: number, amount: number, releaseMs: number) {
    const g = this.duck.gain;
    g.cancelScheduledValues(time);
    g.setValueAtTime(1 - amount, time);
    g.linearRampToValueAtTime(1, time + releaseMs / 1000);
  }

  dispose() {
    this.seq?.dispose();
    this.voices.forEach((v) => v.dispose());
    this.filters.forEach((f) => f.dispose());
    this.trackGains.forEach((g) => g.dispose());
    this.sendReverb.forEach((g) => g.dispose());
    this.sendDelay.forEach((g) => g.dispose());
    this.reverb?.dispose();
    this.delay?.dispose();
    this.duck?.dispose();
    this.master?.dispose();
  }
}
