import { describe, it, expect, vi, beforeEach } from 'vitest';

const seqInstances: any[] = [];
const gainInstances: any[] = [];
const reverbInstances: any[] = [];
const delayInstances: any[] = [];
const triggers: any[] = [];
const polyTriggers: any[] = [];
const polyInstances: any[] = [];
const meterInstances: any[] = [];
vi.mock('tone', () => {
  const nodeBase = () => ({ connect: vi.fn().mockReturnThis(), dispose: vi.fn(), chain: vi.fn() });
  class Sequence {
    callback: any; events: any; subdivision: any;
    constructor(cb: any, events: any, subdivision: any) {
      this.callback = cb; this.events = events; this.subdivision = subdivision;
      seqInstances.push(this);
    }
    start = vi.fn().mockReturnThis();
    stop = vi.fn().mockReturnThis();
    dispose = vi.fn();
  }
  class Gain {
    connect = vi.fn().mockReturnThis(); dispose = vi.fn(); chain = vi.fn();
    gain = { value: 1, cancelScheduledValues: vi.fn(), setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn() };
    constructor() { gainInstances.push(this); }
  }
  class Filter {
    connect = vi.fn().mockReturnThis(); dispose = vi.fn(); chain = vi.fn();
    frequency = { value: 0 }; Q = { value: 0 }; type = 'lowpass';
  }
  class Panner {
    connect = vi.fn().mockReturnThis(); dispose = vi.fn(); chain = vi.fn();
    pan = { value: 0 };
  }
  class Reverb {
    connect = vi.fn().mockReturnThis(); dispose = vi.fn(); chain = vi.fn();
    wet = { value: 0 };
    // Writable props used by FIX A; Tone.Reverb triggers async IR regen on set (fire-and-forget).
    decay = 2.1;
    preDelay = 0;
    constructor() { reverbInstances.push(this); }
  }
  class PingPongDelay {
    connect = vi.fn().mockReturnThis(); dispose = vi.fn(); chain = vi.fn();
    wet = { value: 0 }; feedback = { value: 0 };
    // delayTime.value used by FIX B; Tone Time Param accepts notation strings at runtime.
    delayTime = { value: '' };
    constructor() { delayInstances.push(this); }
  }
  class Distortion {
    connect = vi.fn().mockReturnThis(); dispose = vi.fn(); chain = vi.fn();
  }
  class MembraneSynth {
    connect = vi.fn().mockReturnThis(); dispose = vi.fn(); chain = vi.fn();
    set = vi.fn(); triggerAttackRelease = vi.fn((...a: any[]) => triggers.push(a)); triggerRelease = vi.fn();
    oscillator = { frequency: { value: 0 } };
    envelope = { decay: 0 }; octaves = 6;
  }
  class NoiseSynth {
    connect = vi.fn().mockReturnThis(); dispose = vi.fn(); chain = vi.fn();
    triggerAttackRelease = vi.fn((...a: any[]) => triggers.push(a)); triggerRelease = vi.fn();
    envelope = { decay: 0 };
  }
  class MonoSynth {
    connect = vi.fn().mockReturnThis(); dispose = vi.fn(); chain = vi.fn();
    triggerAttackRelease = vi.fn((...a: any[]) => triggers.push(a)); triggerRelease = vi.fn();
    filter = { Q: { value: 0 } };
    filterEnvelope = { baseFrequency: 0, octaves: 0 };
    portamento = 0;
  }
  class Synth {
    connect = vi.fn().mockReturnThis(); dispose = vi.fn(); chain = vi.fn();
    // Le sub de la basse est un Tone.Synth déclenché à chaque pas → expose trigger + portamento.
    triggerAttackRelease = vi.fn((...a: any[]) => triggers.push(a)); triggerRelease = vi.fn();
    portamento = 0;
  }
  class FMSynth {
    connect = vi.fn().mockReturnThis(); dispose = vi.fn(); chain = vi.fn();
  }
  class MetalSynth { connect = vi.fn().mockReturnThis(); dispose = vi.fn(); chain = vi.fn(); triggerAttackRelease = vi.fn(); triggerRelease = vi.fn(); frequency = { value: 0 }; envelope = { decay: 0 }; }
  class Noise { connect = vi.fn().mockReturnThis(); dispose = vi.fn(); chain = vi.fn(); start = vi.fn().mockReturnThis(); stop = vi.fn().mockReturnThis(); }
  class PolySynth {
    connect = vi.fn().mockReturnThis(); dispose = vi.fn(); chain = vi.fn();
    set = vi.fn();
    triggerAttackRelease = vi.fn((...a: any[]) => polyTriggers.push(a));
    releaseAll = vi.fn();
    voiceClass: any;
    constructor(voiceClass?: any, ..._args: any[]) { this.voiceClass = voiceClass; polyInstances.push(this); }
  }
  class Meter {
    connect = vi.fn().mockReturnThis(); dispose = vi.fn(); chain = vi.fn();
    value = -Infinity; // dBFS simulé, réglable dans les tests
    getValue = () => this.value;
    constructor() { meterInstances.push(this); }
  }
  const Transport = { bpm: { value: 120 }, swing: 0, swingSubdivision: '16n', start: vi.fn(), stop: vi.fn(), position: 0, loop: false, loopStart: 0, loopEnd: 0 };
  return {
    Sequence,
    Meter,
    getTransport: () => Transport,
    Transport,
    start: vi.fn().mockResolvedValue(undefined),
    now: () => 0,
    getDestination: () => nodeBase(),
    Distortion,
    MembraneSynth,
    NoiseSynth,
    MonoSynth,
    Synth,
    FMSynth,
    MetalSynth,
    PolySynth,
    Filter,
    Panner,
    Reverb,
    PingPongDelay,
    Gain,
    Noise,
    Time: (n: string) => ({ toSeconds: () => (n === '16n' ? 0.125 : 0) }),
    Frequency: vi.fn((_val: any, _unit?: string) => ({ toNote: vi.fn().mockReturnValue('C1') })),
  };
});

import { AudioEngine } from './engine';
import { INITIAL_PATTERN } from '../store/initial-pattern';
import { makeEmptyLead } from '../../shared/schema';

beforeEach(() => {
  vi.clearAllMocks(); // remet à zéro les compteurs d'appels (ex. Transport.start) — garde les implémentations
  seqInstances.length = 0;
  gainInstances.length = 0;
  reverbInstances.length = 0;
  delayInstances.length = 0;
  triggers.length = 0;
  polyTriggers.length = 0;
  polyInstances.length = 0;
  meterInstances.length = 0;
});

describe('AudioEngine', () => {
  it('applique le bpm du pattern au transport', async () => {
    const Tone = await import('tone');
    const engine = new AudioEngine();
    await engine.start();
    engine.applyPattern(INITIAL_PATTERN);
    expect((Tone as any).Transport.bpm.value).toBe(150);
  });

  it('crée une Sequence de longueur numSteps', async () => {
    const engine = new AudioEngine();
    await engine.start();
    engine.applyPattern(INITIAL_PATTERN);
    expect(seqInstances.at(-1).events).toHaveLength(16);
  });

  it('stop() coupe les queues FX (reverb/delay wet + feedback à 0) sans toucher au master', async () => {
    const engine = new AudioEngine();
    await engine.start();
    engine.applyPattern(INITIAL_PATTERN);
    engine.stop();
    expect(reverbInstances[0].wet.value).toBe(0);
    expect(delayInstances[0].wet.value).toBe(0);
    expect(delayInstances[0].feedback.value).toBe(0);
    // master reste ouvert pour permettre l'audition à l'arrêt
    expect((engine as any).master.gain.value).toBe(INITIAL_PATTERN.master.level);
  });

  it('stop() relâche la voix lead pour couper net la traîne (#35)', async () => {
    const engine = new AudioEngine();
    await engine.start();
    engine.applyPattern(INITIAL_PATTERN);
    // Espionne directement la voix lead de l'engine (robuste au hot-swap de voiceType).
    const spy = vi.spyOn((engine as any).leadVoice, 'releaseAll');
    engine.stop();
    expect(spy).toHaveBeenCalled();
  });

  it('stop() relâche aussi les voix aux (pad/fx) en mode arrangement (#35)', async () => {
    const { makeEmptySong } = await import('../../shared/song-schema');
    const engine = new AudioEngine();
    engine.setMode('arrangement');
    await engine.start();
    engine.applySong(makeEmptySong());
    polyInstances.forEach((p) => p.releaseAll.mockClear());
    engine.stop();
    // au moins une voix aux poly (pad) relâchée en plus du lead.
    expect(polyInstances.some((p) => p.releaseAll.mock.calls.length > 0)).toBe(true);
  });

  it('start() restaure le wet FX coupé par un stop précédent', async () => {
    const engine = new AudioEngine();
    await engine.start();
    engine.applyPattern(INITIAL_PATTERN);
    engine.stop();
    await engine.start();
    expect(reverbInstances[0].wet.value).toBe(INITIAL_PATTERN.master.reverbBus.mix);
    expect(delayInstances[0].feedback.value).toBe(INITIAL_PATTERN.master.delayBus.feedback);
  });

  it('seek(bar) positionne le transport audio à la mesure visée (#30/#31)', async () => {
    const Tone = await import('tone');
    const engine = new AudioEngine();
    await engine.start();
    engine.seek(4);
    expect((Tone as any).Transport.position).toBe('4m');
    engine.seek(0);
    expect((Tone as any).Transport.position).toBe('0m');
  });

  it('audition() déclenche une voix sans démarrer le transport', async () => {
    const Tone = await import('tone');
    const engine = new AudioEngine();
    await engine.audition(0);
    expect(triggers.length).toBeGreaterThan(0);
    expect((Tone as any).Transport.start).not.toHaveBeenCalled();
  });

  it('mute une piste → son gain de piste est forcé à 0', async () => {
    const engine = new AudioEngine();
    await engine.start();
    const muted = {
      ...INITIAL_PATTERN,
      tracks: INITIAL_PATTERN.tracks.map((t, i) => (i === 0 ? { ...t, muted: true } : t)),
    } as typeof INITIAL_PATTERN;
    engine.applyPattern(muted);
    // On vise directement engine.trackGains (robuste au nombre de Gain internes des voix).
    expect((engine as any).trackGains[0].gain.value).toBe(0);
  });

  it('solo une piste → les autres pistes sont coupées (gain 0), la piste en solo garde son level', async () => {
    const engine = new AudioEngine();
    await engine.start();
    // Solo sur la piste clap (index 1).
    engine.setSolo([false, true, false, false]);
    engine.applyPattern(INITIAL_PATTERN);
    const tg = (engine as any).trackGains;
    expect(tg[1].gain.value).toBe(INITIAL_PATTERN.tracks[1].level);
    expect(tg[0].gain.value).toBe(0); // kick coupé
    expect(tg[2].gain.value).toBe(0); // hat coupé
    expect(tg[3].gain.value).toBe(0); // bass coupé
  });

  it('aucun solo actif → toutes les pistes non mutées gardent leur level', async () => {
    const engine = new AudioEngine();
    await engine.start();
    engine.setSolo([false, false, false, false]);
    engine.applyPattern(INITIAL_PATTERN);
    const tg = (engine as any).trackGains;
    expect(tg[0].gain.value).toBe(INITIAL_PATTERN.tracks[0].level);
    expect(tg[1].gain.value).toBe(INITIAL_PATTERN.tracks[1].level);
  });

  it('une piste mutée ET en solo reste muette (le mute prime)', async () => {
    const engine = new AudioEngine();
    await engine.start();
    const muted = {
      ...INITIAL_PATTERN,
      tracks: INITIAL_PATTERN.tracks.map((t, i) => (i === 1 ? { ...t, muted: true } : t)),
    } as typeof INITIAL_PATTERN;
    engine.setSolo([false, true, false, false]);
    engine.applyPattern(muted);
    expect((engine as any).trackGains[1].gain.value).toBe(0);
  });

  it('setSolo après applyPattern réapplique les gains immédiatement', async () => {
    const engine = new AudioEngine();
    await engine.start();
    engine.applyPattern(INITIAL_PATTERN);
    const tg = (engine as any).trackGains;
    expect(tg[0].gain.value).toBe(INITIAL_PATTERN.tracks[0].level);
    engine.setSolo([false, true, false, false]);
    expect(tg[0].gain.value).toBe(0); // kick coupé sans nouvel applyPattern
    expect(tg[1].gain.value).toBe(INITIAL_PATTERN.tracks[1].level);
  });

  it('change de voiceType sur une piste → recrée la voix de cette piste', async () => {
    const engine = new AudioEngine();
    await engine.start();
    engine.applyPattern(INITIAL_PATTERN);
    const kickVoiceBefore = (engine as any).voices[0];
    const disposeSpy = vi.spyOn(kickVoiceBefore, 'dispose');
    const p808 = {
      ...INITIAL_PATTERN,
      tracks: INITIAL_PATTERN.tracks.map((t, i) =>
        i === 0 ? { ...t, voiceType: '808', synthParams: { tune: 0.5, decay: 0.5, sub: 0.5, drive: 0.5 } } : t,
      ),
    } as typeof INITIAL_PATTERN;
    engine.applyPattern(p808);
    const kickVoiceAfter = (engine as any).voices[0];
    expect(kickVoiceAfter).not.toBe(kickVoiceBefore); // voix recréée
    expect(disposeSpy).toHaveBeenCalled(); // ancienne libérée
  });

  it('voiceType inchangé → ne recrée pas la voix', async () => {
    const engine = new AudioEngine();
    await engine.start();
    engine.applyPattern(INITIAL_PATTERN);
    const before = (engine as any).voices[0];
    engine.applyPattern(INITIAL_PATTERN);
    expect((engine as any).voices[0]).toBe(before);
  });
});

describe('AudioEngine — metering', () => {
  it('getLevels renvoie 8 lanes + master à 0 avant build', () => {
    const engine = new AudioEngine();
    const l = engine.getLevels();
    expect(l.lanes).toHaveLength(8);
    expect(l.lanes.every((v) => v === 0)).toBe(true);
    expect(l.master).toBe(0);
  });

  it('getLevels normalise les niveaux des meters (post-build) via dbToNorm', async () => {
    const engine = new AudioEngine();
    await engine.start();
    const tm = (engine as any).trackMeters;
    const mm = (engine as any).masterMeter;
    tm[0].value = 0; // 0 dBFS → 1
    tm[1].value = -24; // → 0.5
    tm[2].value = -Infinity; // silence → 0
    mm.value = -48; // plancher → 0
    const l = engine.getLevels();
    expect(l.lanes[0]).toBe(1);
    expect(l.lanes[1]).toBeCloseTo(0.5, 5);
    expect(l.lanes[2]).toBe(0);
    expect(l.master).toBe(0);
  });

  it('build branche un meter post-fader sur chaque piste, le lead et le master', async () => {
    const engine = new AudioEngine();
    await engine.start();
    expect((engine as any).trackMeters).toHaveLength(4);
    expect((engine as any).leadMeter).toBeTruthy();
    expect((engine as any).masterMeter).toBeTruthy();
    // chaque gain de piste tape son meter (connect appelé sur le gain vers le meter)
    expect((engine as any).trackGains[0].connect).toHaveBeenCalledWith((engine as any).trackMeters[0]);
  });
});

describe('AudioEngine — lead', () => {
  const withLead = (notes: string[], step = 0) => {
    const lead = {
      notes: Array.from({ length: 16 }, (_, i) => (i === step ? notes : [])),
      velocities: Array(16).fill(0.8),
      key: { root: 'C', scale: 'minor' },
      voiceType: 'supersaw' as const,
      synthParams: { cutoff: 0.5, reso: 0.5, detune: 0.5, release: 0.5 },
      level: 0.7, muted: false,
      filter: { type: 'lp', cutoff: 4000, resonance: 0.2 },
      sends: { reverb: 0.2, delay: 0.1 },
      legato: false,
    };
    return { ...INITIAL_PATTERN, lead } as typeof INITIAL_PATTERN;
  };

  it('déclenche un accord lead au pas concerné', async () => {
    const engine = new AudioEngine();
    await engine.start();
    engine.applyPattern(withLead(['C4', 'G4'], 0));
    seqInstances.at(-1).callback(0, 0); // simule le pas 0
    expect(polyTriggers.some((a) => Array.isArray(a[0]) && a[0].join() === 'C4,G4')).toBe(true);
  });

  it('lead nul → gain du lead à 0', async () => {
    const engine = new AudioEngine();
    await engine.start();
    engine.applyPattern({ ...INITIAL_PATTERN, lead: null });
    expect((engine as any).leadGain.gain.value).toBe(0);
  });

  it('lead audible → gain = son level', async () => {
    const engine = new AudioEngine();
    await engine.start();
    engine.applyPattern(withLead([], 0));
    expect((engine as any).leadGain.gain.value).toBe(0.7);
  });

  it('lead muté → gain à 0', async () => {
    const engine = new AudioEngine();
    await engine.start();
    const p = withLead([], 0);
    engine.applyPattern({ ...p, lead: { ...p.lead!, muted: true } });
    expect((engine as any).leadGain.gain.value).toBe(0);
  });

  it('solo sur le lead (index 4) coupe les pistes drum', async () => {
    const engine = new AudioEngine();
    await engine.start();
    engine.setSolo([false, false, false, false, true]);
    engine.applyPattern(withLead([], 0));
    expect((engine as any).leadGain.gain.value).toBe(0.7); // lead audible
    expect((engine as any).trackGains[0].gain.value).toBe(0); // kick coupé
  });

  it('hot-swap la voix lead quand le voiceType change', async () => {
    const Tone = await import('tone');
    const engine = new AudioEngine();
    await engine.start();
    // build() crée la voix lead supersaw → 1 PolySynth (les drums n'en utilisent pas)
    expect(polyInstances).toHaveLength(1);
    expect(polyInstances[0].voiceClass).toBe((Tone as any).Synth);

    const lead = makeEmptyLead(16);
    const fmLead = { ...lead, voiceType: 'fmPiano' as const, synthParams: { cutoff: 0.5, brightness: 0.5, bell: 0.5, release: 0.5 } };
    engine.applyPattern({ ...INITIAL_PATTERN, lead: fmLead });

    // ancienne voix disposée, nouvelle voix FMSynth créée et reconnectée
    expect(polyInstances[0].dispose).toHaveBeenCalled();
    expect(polyInstances).toHaveLength(2);
    expect(polyInstances[1].voiceClass).toBe((Tone as any).FMSynth);
    expect(polyInstances[1].connect).toHaveBeenCalled();

    // Vérifie que l'engine joue bien la NOUVELLE voix (pas l'ancienne disposée)
    await engine.auditionLead(['C4']);
    expect(polyInstances[1].triggerAttackRelease).toHaveBeenCalled();
    expect(polyInstances[0].triggerAttackRelease).not.toHaveBeenCalled();
  });

  it('ne recrée pas la voix lead si le voiceType est inchangé', async () => {
    const lead = makeEmptyLead(16); // supersaw
    const engine = new AudioEngine();
    await engine.start();
    engine.applyPattern({ ...INITIAL_PATTERN, lead });
    expect(polyInstances).toHaveLength(1); // pas de recréation
  });

  it('legato OFF → triggerChord garde la durée par défaut de la voix (8n pour fmPiano)', async () => {
    const engine = new AudioEngine();
    await engine.start();
    const p = withLead(['C4'], 0);
    // fmPiano a un défaut de '8n' : si l'engine hardcodait une durée, ce test le verrait.
    engine.applyPattern({ ...p, lead: { ...p.lead!, legato: false, voiceType: 'fmPiano' } });
    seqInstances.at(-1).callback(0, 0); // pas 0
    expect(polyTriggers.at(-1)[1]).toBe('8n'); // défaut de la voix fmPiano, pas une durée legato
  });

  it('legato ON → triggerChord reçoit 16n × nombre de pas tenus', async () => {
    const engine = new AudioEngine();
    await engine.start();
    // accords aux pas 0 et 8 → l'accord du pas 0 tient 8 pas
    const notes = Array.from({ length: 16 }, (_, i) => (i === 0 ? ['C4'] : i === 8 ? ['E4'] : []));
    const p = withLead([], 0);
    engine.applyPattern({ ...p, lead: { ...p.lead!, legato: true, notes } });
    seqInstances.at(-1).callback(0, 0); // pas 0
    expect(polyTriggers.at(-1)[1]).toBeCloseTo(0.125 * 8, 5); // 1.0 s
  });
});

describe('AudioEngine — voix aux', () => {
  it('applySong crée une voix par lane aux et rejoue sans erreur', async () => {
    const { AudioEngine } = await import('./engine');
    const { makeEmptySong, makeDefaultAuxClip } = await import('../../shared/song-schema');
    const engine = new AudioEngine();
    engine.setMode('arrangement');
    const song = makeEmptySong();
    song.aux[0].clips = [makeDefaultAuxClip('rumble', 0, song)] as never;
    await engine.start();          // construit le graphe (Tone mocké)
    expect(() => engine.applySong(song)).not.toThrow();
    expect(engine.auxVoiceCount()).toBe(3); // getter de test
    engine.dispose();
  });

  it('lane aux mutée → son gain aux est forcé à 0', async () => {
    const { AudioEngine } = await import('./engine');
    const { makeEmptySong } = await import('../../shared/song-schema');
    const engine = new AudioEngine();
    engine.setMode('arrangement');
    const song = makeEmptySong();
    song.aux[0] = { ...song.aux[0], muted: true };
    await engine.start();
    engine.applySong(song);
    // Miroir du test drum-mute : on accède à auxGains via any (privé).
    expect((engine as any).auxGains[0].gain.value).toBe(0);
    engine.dispose();
  });
});

describe('AudioEngine — arrangement solo', () => {
  it('applySong : un solo coupe les autres lanes (drums)', async () => {
    const { AudioEngine } = await import('./engine');
    const { makeEmptySong } = await import('../../shared/song-schema');
    const engine = new AudioEngine();
    engine.setMode('arrangement');
    const song = makeEmptySong();
    await engine.start();
    engine.setArrangementSolo([false, true, false, false, false, false, false, false]); // solo lane 1
    engine.applySong(song);
    expect((engine as any).trackGains[1].gain.value).toBeGreaterThan(0);
    expect((engine as any).trackGains[0].gain.value).toBe(0);
    expect((engine as any).trackGains[2].gain.value).toBe(0);
    engine.dispose();
  });
  it('applySong : sans solo, seules les lanes mutées sont coupées', async () => {
    const { AudioEngine } = await import('./engine');
    const { makeEmptySong } = await import('../../shared/song-schema');
    const engine = new AudioEngine();
    engine.setMode('arrangement');
    const song = makeEmptySong();
    song.lanes[0].muted = true;
    await engine.start();
    engine.setArrangementSolo([false, false, false, false, false, false, false, false]);
    engine.applySong(song);
    expect((engine as any).trackGains[0].gain.value).toBe(0);
    expect((engine as any).trackGains[1].gain.value).toBeGreaterThan(0);
    engine.dispose();
  });
});

describe('AudioEngine — mode arrangement', () => {
  beforeEach(() => { seqInstances.length = 0; });

  it('applySong en mode arrangement crée une séquence longue (lengthBars*16)', async () => {
    const { AudioEngine } = await import('./engine');
    const { makeEmptySong } = await import('../../shared/song-schema');
    const eng = new AudioEngine();
    eng.setMode('arrangement');
    const song = makeEmptySong(8, 'hard-techno');
    await eng.start();           // construit le graphe + lance le transport
    eng.applySong(song);
    const seq = seqInstances.at(-1);
    expect(seq.events).toHaveLength(8 * 16); // 128 pas absolus
  });

  it('setMode sandbox dispose la séquence arrangement', async () => {
    const { AudioEngine } = await import('./engine');
    const { makeEmptySong } = await import('../../shared/song-schema');
    const eng = new AudioEngine();
    eng.setMode('arrangement');
    const song = makeEmptySong(8, 'hard-techno');
    await eng.start();
    eng.applySong(song);
    // Capture la séquence arrangement créée (128 pas).
    const arrSeq = seqInstances.at(-1);
    expect(arrSeq.events).toHaveLength(128);

    // Bascule en sandbox → la séquence arrangement doit être disposée.
    eng.setMode('sandbox');
    expect(arrSeq.dispose).toHaveBeenCalled();
  });

  it('callback arrangement déclenche la voix kick et notifie onStep au pas absolu', async () => {
    const { AudioEngine } = await import('./engine');
    const { makeEmptySong } = await import('../../shared/song-schema');
    const eng = new AudioEngine();
    eng.setMode('arrangement');

    // Song 8 mesures : clip kick à la mesure 2 (bar 2), step local 0 actif, vélocité 0.9.
    const song = makeEmptySong(8, 'hard-techno');
    const stepsPerBar = 16;
    const kickClip = {
      startBar: 2,
      lengthBars: 1,
      steps: Array.from({ length: stepsPerBar }, (_, i) => i === 0), // step 0 ON
      velocities: Array.from({ length: stepsPerBar }, (_, i) => (i === 0 ? 0.9 : 0.8)),
    };
    song.lanes[0] = { ...song.lanes[0], clips: [kickClip] };

    const onStepSpy = vi.fn();
    eng.setOnStep(onStepSpy);

    await eng.start();
    eng.applySong(song);

    // absStep 32 = bar 2 (32 / 16 = 2), pas local 0 → kick doit se déclencher.
    const arrSeq = seqInstances.at(-1);
    triggers.length = 0; // remet à zéro pour n'observer que ce callback
    arrSeq.callback(0, 32);

    // onStep doit avoir reçu le pas absolu 32.
    expect(onStepSpy).toHaveBeenCalledWith(32);

    // La voix kick (MembraneSynth via createKick909) pousse dans triggers.
    expect(triggers.length).toBeGreaterThan(0);
  });

  it('legato ON du lead song → triggerChord reçoit la durée tenue en arrangement (#34)', async () => {
    const { AudioEngine } = await import('./engine');
    const { makeEmptySong } = await import('../../shared/song-schema');
    const eng = new AudioEngine();
    eng.setMode('arrangement');
    const song = makeEmptySong(2, 'hard-techno');
    song.lead!.legato = true;
    // clip lead mesure 0 : accords aux pas 0 et 8 → le 1er tient 8 pas.
    const notes = Array.from({ length: 16 }, (_, i) => (i === 0 ? ['C4'] : i === 8 ? ['E4'] : []));
    song.lead!.clips = [{ startBar: 0, lengthBars: 1, notes, velocities: Array(16).fill(0.8) }];
    await eng.start();
    eng.applySong(song);
    const arrSeq = seqInstances.at(-1);
    polyTriggers.length = 0;
    arrSeq.callback(0, 0); // pas absolu 0
    expect(polyTriggers.at(-1)[1]).toBeCloseTo(0.125 * 8, 5);
  });

  it('legato OFF du lead song → triggerChord garde la durée par défaut de la voix (#34)', async () => {
    const { AudioEngine } = await import('./engine');
    const { makeEmptySong } = await import('../../shared/song-schema');
    const eng = new AudioEngine();
    eng.setMode('arrangement');
    const song = makeEmptySong(2, 'hard-techno');
    song.lead!.legato = false;
    const notes = Array.from({ length: 16 }, (_, i) => (i === 0 ? ['C4'] : i === 8 ? ['E4'] : []));
    song.lead!.clips = [{ startBar: 0, lengthBars: 1, notes, velocities: Array(16).fill(0.8) }];
    await eng.start();
    eng.applySong(song);
    const arrSeq = seqInstances.at(-1);
    polyTriggers.length = 0;
    arrSeq.callback(0, 0);
    // supersaw : pas de durée legato → triggerChord garde son défaut '16n' (≠ une durée tenue).
    expect(polyTriggers.at(-1)[1]).toBe('16n');
  });
});
