import * as Tone from 'tone';
import type { Pattern, LeadVoiceType } from '../../shared/schema';
import { ROLES, trackVoiceType } from '../../shared/schema';
import { createVoice, createLeadVoice, createRumble, createPad, createFx, type Voice, type LeadVoice, type FxVoice } from './voices';
import { stepEvents, leadEventsAt, songStepEvents, songLeadEventAt, songAuxStepEvents, songAuxClipStart } from './scheduling';
import type { Song, AuxLane, AuxKind } from '../../shared/song-schema';
import { dbToNorm } from './meters';
import { createSampleVoice } from './sample-voice';

export class AudioEngine {
  private voices: Voice[] = [];
  private filters: Tone.Filter[] = [];
  private trackGains: Tone.Gain[] = [];
  private trackVoiceTypes: string[] = [];
  private sendReverb: Tone.Gain[] = [];
  private sendDelay: Tone.Gain[] = [];
  private leadVoice!: LeadVoice;
  private leadVoiceType: LeadVoiceType = 'supersaw';
  private leadFilter!: Tone.Filter;
  private leadGain!: Tone.Gain;
  private leadSendReverb!: Tone.Gain;
  private leadSendDelay!: Tone.Gain;
  private reverb!: Tone.Reverb;
  private delay!: Tone.PingPongDelay;
  /** Sidechain gain node: ducked on kick triggers, ramps back to 1. Applied to all non-kick tracks. */
  private duck!: Tone.Gain;
  private master!: Tone.Gain;
  /** Meters post-fader pour le metering UI (non destructifs). Index : drums 0-3, lead, aux 0-2, master. */
  private trackMeters: Tone.Meter[] = [];
  private leadMeter!: Tone.Meter;
  private auxMeters: Tone.Meter[] = [];
  private masterMeter!: Tone.Meter;
  private seq: Tone.Sequence<number> | null = null;
  private seqLength = 0;
  private pattern: Pattern | null = null;
  private mode: 'sandbox' | 'arrangement' = 'sandbox';
  private song: Song | null = null;
  /** État solo transient (par index de piste). Hors Pattern : non persisté, géré côté mixer. */
  private soloed: boolean[] = [false, false, false, false, false];
  /** Solo d'arrangement transient : index 0-3 drums, 4 lead, 5-7 aux[0-2]. */
  private arrangementSoloed: boolean[] = [];
  private auxVoices: (Voice | LeadVoice | FxVoice)[] = [];
  private auxFilters: Tone.Filter[] = [];
  private auxGains: Tone.Gain[] = [];
  private auxSendReverb: Tone.Gain[] = [];
  private auxSendDelay: Tone.Gain[] = [];
  private onStep?: (i: number) => void;
  private built = false;

  // Cache sentinels to guard reverb IR regeneration and delay time changes.
  // Sentinel values (-1 / '') ensure the first applyPattern always sets the real values.
  private lastReverbDecay = -1;
  private lastReverbSize = -1;
  private lastDelayTime = '';

  setOnStep(cb: (i: number) => void) {
    this.onStep = cb;
  }

  /**
   * Met à jour l'état solo (par index de piste) et réapplique les gains immédiatement.
   * Le solo est transient (hors Pattern) : il n'affecte que l'audibilité, pas le contenu.
   */
  setSolo(soloed: boolean[]) {
    this.soloed = soloed;
    if (this.built && this.pattern) this.applyTrackGains(this.pattern);
  }

  /** Solo d'arrangement (index : 0-3 drums, 4 lead, 5-7 aux). Réapplique les gains du song. */
  setArrangementSolo(soloed: boolean[]) {
    this.arrangementSoloed = soloed;
    if (this.built && this.mode === 'arrangement' && this.song) this.applySong(this.song);
  }

  private makeAuxVoice(kind: AuxKind): Voice | LeadVoice | FxVoice {
    return kind === 'rumble' ? createRumble() : kind === 'pad' ? createPad() : createFx();
  }
  auxVoiceCount() { return this.auxVoices.length; }

  /**
   * Niveaux de metering normalisés 0..1, lus chaque frame par l'UI (post-fader).
   * Index lanes : drums 0-3, lead 4, aux 5-7. Renvoie des zéros tant que le graphe
   * n'est pas construit (pas de meters) ou pour les meters absents.
   */
  getLevels(): { lanes: number[]; master: number } {
    const norm = (m?: Tone.Meter): number => {
      if (!m) return 0;
      const v = m.getValue();
      return dbToNorm(typeof v === 'number' ? v : (v[0] ?? -Infinity));
    };
    return {
      lanes: [
        norm(this.trackMeters[0]), norm(this.trackMeters[1]), norm(this.trackMeters[2]), norm(this.trackMeters[3]),
        norm(this.leadMeter),
        norm(this.auxMeters[0]), norm(this.auxMeters[1]), norm(this.auxMeters[2]),
      ],
      master: norm(this.masterMeter),
    };
  }

  /** Gain effectif d'une piste : 0 si mutée ou écartée par un solo, sinon son level. */
  private applyTrackGains(pattern: Pattern) {
    const anySolo = this.soloed.some(Boolean);
    pattern.tracks.forEach((t, i) => {
      const audible = !t.muted && (!anySolo || this.soloed[i]);
      this.trackGains[i].gain.value = audible ? t.level : 0;
    });
    const lead = pattern.lead;
    const leadAudible = !!lead && !lead.muted && (!anySolo || this.soloed[4]);
    this.leadGain.gain.value = leadAudible && lead ? lead.level : 0;
  }

  private build() {
    if (this.built) return;
    this.master = new Tone.Gain(0.78).connect(Tone.getDestination());
    // Meter post-master (tap non destructif) pour le VU-mètre master.
    this.masterMeter = new Tone.Meter();
    this.master.connect(this.masterMeter);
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
      // Meter post-fader (tap non destructif) pour le VU-mètre de la piste.
      const meter = new Tone.Meter();
      gain.connect(meter);
      this.voices[i] = voice;
      this.trackVoiceTypes[i] = trackVoiceType({ role });
      this.filters[i] = filter;
      this.trackGains[i] = gain;
      this.trackMeters[i] = meter;
      this.sendReverb[i] = sr;
      this.sendDelay[i] = sd;
    });

    // Voix lead polyphonique : voice → filtre → gain → duck (sidechainée comme les non-kick).
    this.leadVoice = createLeadVoice('supersaw');
    this.leadFilter = new Tone.Filter(20000, 'lowpass');
    this.leadGain = new Tone.Gain(0.8);
    this.leadVoice.out.connect(this.leadFilter);
    this.leadFilter.connect(this.leadGain);
    this.leadGain.connect(this.duck);
    this.leadSendReverb = new Tone.Gain(0).connect(this.reverb);
    this.leadSendDelay = new Tone.Gain(0).connect(this.delay);
    this.leadGain.connect(this.leadSendReverb);
    this.leadGain.connect(this.leadSendDelay);
    // Meter post-fader du lead.
    this.leadMeter = new Tone.Meter();
    this.leadGain.connect(this.leadMeter);

    this.built = true;
  }

  /** Must be called on a user interaction (first Play click) — initialises AudioContext. */
  /**
   * Garantit que l'AudioContext tourne et que le graphe existe — SANS lancer le transport.
   * Utilisé par start() ET audition() (l'audition d'un pad ne doit pas démarrer la lecture).
   */
  private async ensureGraph() {
    await Tone.start();
    const justBuilt = !this.built;
    this.build();
    // À la première construction, pousse le sound-design courant dans les voix/FX
    // (avant le 1er build, applyPattern ne fait que mémoriser le pattern).
    if (justBuilt) {
      if (this.mode === 'arrangement' && this.song) this.applySong(this.song);
      else if (this.pattern) this.applyPattern(this.pattern);
    }
  }

  /** Démarre la lecture (à appeler sur une interaction utilisateur — init AudioContext). */
  async start() {
    await this.ensureGraph();
    if (this.mode === 'arrangement' && this.song) this.applySong(this.song);
    else if (this.pattern) this.applyPattern(this.pattern);
    await Promise.all(this.voices.map((voice) => voice.ready));
    Tone.getTransport().start();
  }

  /**
   * Positionne le transport audio à la mesure `bar` (seek/scrub + retour au début).
   * Fonctionne en lecture comme à l'arrêt : la prochaine lecture repart de là. (#30/#31)
   */
  seek(bar: number) {
    Tone.getTransport().position = `${bar}m`;
  }

  stop() {
    Tone.getTransport().stop();
    if (!this.built) return;
    // Stop = coupure nette. Le transport ne fait que cesser les triggers ; les voix déjà
    // déclenchées (lead/pad à release long, sub du rumble…) et les queues reverb/delay
    // continuent de sonner. On relâche donc toutes les voix actives (#35) ET on coupe le
    // retour des bus FX (wet) + le feedback du delay. Une audition ULTÉRIEURE (clic d'un pad
    // à l'arrêt) reste audible : c'est un nouveau trigger, postérieur à ce relâchement.
    this.voices.forEach((v) => v.releaseAll());
    this.leadVoice.releaseAll();
    this.auxVoices.forEach((v) => v.releaseAll());
    this.reverb.wet.value = 0;
    this.delay.wet.value = 0;
    this.delay.feedback.value = 0;
  }

  /**
   * Joue une fois la voix d'une piste (preview/audition), sans toucher au transport ni au pattern.
   * Permet d'entendre l'instrument en cliquant un pad hors lecture.
   */
  async audition(trackIndex: number, velocity = 0.9) {
    await this.ensureGraph();
    await this.voices[trackIndex]?.ready;
    this.voices[trackIndex]?.trigger(Tone.now(), velocity);
  }

  /** Joue un accord lead une fois (preview au clic dans le piano-roll), hors transport. */
  async auditionLead(notes: string[], velocity = 0.8) {
    await this.ensureGraph();
    this.leadVoice.triggerChord(notes, Tone.now(), velocity);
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
    transport.loop = false;

    // Graph not yet built (before first Play) — store pattern and return.
    if (!this.built) return;

    pattern.tracks.forEach((t, i) => {
      const vt = t.sample ? `sample:${t.sample.id}` : trackVoiceType(t);
      if (vt !== this.trackVoiceTypes[i]) {
        this.voices[i].dispose();
        this.voices[i] = t.sample ? createSampleVoice(t.sample) : createVoice(t.role, vt);
        this.voices[i].out.connect(this.filters[i]); // réutilise filtre → gain → master/duck + sends
        this.trackVoiceTypes[i] = vt;
      }
      // Apply synth params
      Object.entries(t.synthParams).forEach(([k, v]) => this.voices[i].setParam(k, v));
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

    if (pattern.lead) {
      const l = pattern.lead;
      if (l.voiceType !== this.leadVoiceType) {
        // dispose() coupe les connexions sortantes du filtre interne de la voix
        // (Tone.ToneAudioNode.dispose → output.disconnect()), donc l'arête
        // ancienne-voix → leadFilter est retirée implicitement avant la reconnexion.
        this.leadVoice.dispose();
        this.leadVoice = createLeadVoice(l.voiceType);
        this.leadVoice.out.connect(this.leadFilter);
        this.leadVoiceType = l.voiceType;
      }
      Object.entries(l.synthParams).forEach(([k, v]) => this.leadVoice.setParam(k, v));
      this.leadSendReverb.gain.value = l.sends.reverb;
      this.leadSendDelay.gain.value = l.sends.delay;
      if (l.filter.type === 'off') {
        this.leadFilter.frequency.value = 20000;
      } else {
        this.leadFilter.type = l.filter.type === 'hp' ? 'highpass' : 'lowpass';
        this.leadFilter.frequency.value = l.filter.cutoff;
        this.leadFilter.Q.value = l.filter.resonance * 12;
      }
    }

    // Track gains : mute + solo (level coupé à 0 si mutée ou écartée par un solo).
    this.applyTrackGains(pattern);

    // Bus FX params — mix/feedback update unconditionally (no expensive side-effects).
    this.reverb.wet.value = pattern.master.reverbBus.mix;
    this.delay.feedback.value = pattern.master.delayBus.feedback;
    this.delay.wet.value = pattern.master.delayBus.mix;
    this.master.gain.value = pattern.master.level;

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
          const leadEv = leadEventsAt(p, step);
          if (leadEv) {
            const duration =
              leadEv.durationSteps != null
                ? Tone.Time('16n').toSeconds() * leadEv.durationSteps // 1 pas = 1 double-croche
                : undefined; // legato OFF → défaut de la voix
            this.leadVoice.triggerChord(leadEv.notes, time, leadEv.velocity, duration);
          }
          this.onStep?.(step);
        },
        indices,
        '16n',
      ).start(0);
    }
  }

  setMode(mode: 'sandbox' | 'arrangement') {
    if (mode === this.mode) return;
    this.mode = mode;
    // Repart d'une séquence propre pour le nouveau mode.
    this.seq?.stop().dispose();
    this.seq = null;
    this.seqLength = 0;
    if (!this.built) return;
    if (mode === 'arrangement' && this.song) this.applySong(this.song);
    else if (mode === 'sandbox' && this.pattern) this.applyPattern(this.pattern);
  }

  applySong(song: Song) {
    this.song = song;
    const transport = Tone.getTransport();
    transport.bpm.value = song.bpm;
    transport.swing = song.swing;
    transport.swingSubdivision = '16n';
    if (!this.built || this.mode !== 'arrangement') return;

    const anySolo = this.arrangementSoloed.some(Boolean);

    // Sound-design par lane (hot-swap voiceType identique à applyPattern).
    song.lanes.forEach((lane, i) => {
      const vt = lane.sample ? `sample:${lane.sample.id}` : trackVoiceType(lane);
      if (vt !== this.trackVoiceTypes[i]) {
        this.voices[i].dispose();
        this.voices[i] = lane.sample ? createSampleVoice(lane.sample) : createVoice(lane.role, vt);
        this.voices[i].out.connect(this.filters[i]);
        this.trackVoiceTypes[i] = vt;
      }
      Object.entries(lane.synthParams).forEach(([k, v]) => this.voices[i].setParam(k, v));
      this.sendReverb[i].gain.value = lane.sends.reverb;
      this.sendDelay[i].gain.value = lane.sends.delay;
      const f = this.filters[i];
      if (lane.filter.type === 'off') f.frequency.value = 20000;
      else { f.type = lane.filter.type === 'hp' ? 'highpass' : 'lowpass'; f.frequency.value = lane.filter.cutoff; f.Q.value = lane.filter.resonance * 12; }
      this.trackGains[i].gain.value = !lane.muted && (!anySolo || this.arrangementSoloed[i]) ? lane.level : 0;
    });
    if (song.lead) {
      const l = song.lead;
      if (l.voiceType !== this.leadVoiceType) {
        this.leadVoice.dispose();
        this.leadVoice = createLeadVoice(l.voiceType);
        this.leadVoice.out.connect(this.leadFilter);
        this.leadVoiceType = l.voiceType;
      }
      Object.entries(l.synthParams).forEach(([k, v]) => this.leadVoice.setParam(k, v));
      this.leadSendReverb.gain.value = l.sends.reverb;
      this.leadSendDelay.gain.value = l.sends.delay;
      if (l.filter.type === 'off') this.leadFilter.frequency.value = 20000;
      else { this.leadFilter.type = l.filter.type === 'hp' ? 'highpass' : 'lowpass'; this.leadFilter.frequency.value = l.filter.cutoff; this.leadFilter.Q.value = l.filter.resonance * 12; }
      this.leadGain.gain.value = !l.muted && (!anySolo || this.arrangementSoloed[4]) ? l.level : 0;
    }

    // Voix aux : créées une fois par index (le kind d'une lane aux est fixe dans le morceau),
    // puis on réapplique le sound-design à chaque apply. Routage : rumble sidechainé (duck) ;
    // pad/fx → master direct ; sends reverb/delay en parallèle (comme les pistes drum).
    song.aux.forEach((lane: AuxLane, i) => {
      if (!this.auxVoices[i]) {
        const voice = this.makeAuxVoice(lane.kind);
        const filter = new Tone.Filter(20000, 'lowpass');
        const gain = new Tone.Gain(lane.level);
        voice.out.connect(filter);
        filter.connect(gain);
        gain.connect(lane.kind === 'rumble' ? this.duck : this.master);
        const sr = new Tone.Gain(0).connect(this.reverb);
        const sd = new Tone.Gain(0).connect(this.delay);
        gain.connect(sr); gain.connect(sd);
        const meter = new Tone.Meter();
        gain.connect(meter);
        this.auxVoices[i] = voice;
        this.auxFilters[i] = filter;
        this.auxGains[i] = gain;
        this.auxMeters[i] = meter;
        this.auxSendReverb[i] = sr;
        this.auxSendDelay[i] = sd;
      }
      Object.entries(lane.synthParams).forEach(([k, v]) => this.auxVoices[i].setParam(k, v));
      this.auxSendReverb[i].gain.value = lane.sends.reverb;
      this.auxSendDelay[i].gain.value = lane.sends.delay;
      const f = this.auxFilters[i];
      if (lane.filter.type === 'off') f.frequency.value = 20000;
      else { f.type = lane.filter.type === 'hp' ? 'highpass' : 'lowpass'; f.frequency.value = lane.filter.cutoff; f.Q.value = lane.filter.resonance * 12; }
      this.auxGains[i].gain.value = !lane.muted && (!anySolo || this.arrangementSoloed[5 + i]) ? lane.level : 0;
    });

    // Bus FX + master (identique au mode sandbox).
    this.reverb.wet.value = song.master.reverbBus.mix;
    this.delay.feedback.value = song.master.delayBus.feedback;
    this.delay.wet.value = song.master.delayBus.mix;
    this.master.gain.value = song.master.level;
    const rb = song.master.reverbBus;
    if (rb.decay !== this.lastReverbDecay) { this.reverb.decay = rb.decay; this.lastReverbDecay = rb.decay; }
    if (rb.size !== this.lastReverbSize) { this.reverb.preDelay = rb.size * 0.1; this.lastReverbSize = rb.size; }
    const db = song.master.delayBus;
    if (db.time !== this.lastDelayTime) { this.delay.delayTime.value = db.time as unknown as number; this.lastDelayTime = db.time; }

    // Région bouclée (en mesures → '<n>m'); sinon boucle sur tout le morceau.
    const totalSteps = song.lengthBars * 16;
    if (song.loop) { transport.loop = true; transport.loopStart = `${song.loop.start}m`; transport.loopEnd = `${song.loop.end}m`; }
    else { transport.loop = true; transport.loopStart = 0; transport.loopEnd = `${song.lengthBars}m`; }

    // (Re)crée la séquence des pas absolus quand la longueur change.
    if (!this.seq || this.seqLength !== totalSteps) {
      this.seq?.stop().dispose();
      this.seqLength = totalSteps;
      const indices = Array.from({ length: totalSteps }, (_, i) => i);
      this.seq = new Tone.Sequence<number>(
        (time, absStep) => {
          const s = this.song!;
          for (const e of songStepEvents(s, absStep)) {
            this.voices[e.trackIndex].trigger(time, e.velocity);
            if (e.role === 'kick') this.applyDuck(time, s.master.sidechainAmount, s.master.sidechainRelease);
          }
          const leadEv = songLeadEventAt(s, absStep);
          if (leadEv) {
            // Mode Tenue (legato) du lead song : durée = nb de pas tenus × 16n (cf. applyPattern).
            // Sinon undefined → la voix garde sa durée par défaut. (#34)
            const duration =
              leadEv.durationSteps != null
                ? Tone.Time('16n').toSeconds() * leadEv.durationSteps
                : undefined;
            this.leadVoice.triggerChord(leadEv.notes, time, leadEv.velocity, duration);
          }
          // Lanes aux : rumble (step), pad (accord tenu au début de clip), fx (one-shot).
          for (const e of songAuxStepEvents(s, absStep)) {
            (this.auxVoices[e.auxIndex] as Voice).trigger(time, e.velocity);
          }
          s.aux.forEach((lane, ai) => {
            if (lane.kind === 'rumble') return;
            const start = songAuxClipStart(s, ai, absStep);
            if (!start) return;
            const durSec = Tone.Time('16n').toSeconds() * start.lengthSteps;
            if (start.kind === 'pad') (this.auxVoices[ai] as LeadVoice).triggerChord(start.notes, time, 0.7, durSec);
            else (this.auxVoices[ai] as FxVoice).triggerFx(start.fxKind, time, 0.85, durSec);
          });
          this.onStep?.(absStep);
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
    this.leadVoice?.dispose();
    this.leadFilter?.dispose();
    this.leadGain?.dispose();
    this.leadSendReverb?.dispose();
    this.leadSendDelay?.dispose();
    this.auxVoices.forEach((v) => v.dispose());
    this.auxFilters.forEach((f) => f.dispose());
    this.auxGains.forEach((g) => g.dispose());
    this.auxSendReverb.forEach((g) => g.dispose());
    this.auxSendDelay.forEach((g) => g.dispose());
    this.trackMeters.forEach((m) => m.dispose());
    this.leadMeter?.dispose();
    this.auxMeters.forEach((m) => m.dispose());
    this.masterMeter?.dispose();
    this.reverb?.dispose();
    this.delay?.dispose();
    this.duck?.dispose();
    this.master?.dispose();
  }
}
