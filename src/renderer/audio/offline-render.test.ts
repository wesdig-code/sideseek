import { describe, it, expect, vi, beforeEach } from 'vitest';

// Ordonnancement observé (pour vérifier que reverb.ready est attendu AVANT le démarrage du transport).
const order: string[] = [];
const seqInstances: any[] = [];
const offlineCalls: { duration: number; channels: number; sampleRate: number }[] = [];

vi.mock('tone', () => {
  const node = () => ({ connect: vi.fn().mockReturnThis(), dispose: vi.fn(), chain: vi.fn() });
  class Sequence {
    events: any;
    constructor(_cb: any, events: any, _sub: any) { this.events = events; seqInstances.push(this); }
    start = vi.fn().mockReturnThis();
    stop = vi.fn().mockReturnThis();
    dispose = vi.fn();
  }
  class Gain {
    connect = vi.fn().mockReturnThis(); dispose = vi.fn(); chain = vi.fn();
    gain = { value: 1, cancelScheduledValues: vi.fn(), setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() };
  }
  class Filter { connect = vi.fn().mockReturnThis(); dispose = vi.fn(); chain = vi.fn(); frequency = { value: 0, cancelScheduledValues: vi.fn(), setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn() }; Q = { value: 0 }; type = 'lowpass'; }
  class Panner { connect = vi.fn().mockReturnThis(); dispose = vi.fn(); chain = vi.fn(); pan = { value: 0 }; }
  class Reverb {
    connect = vi.fn().mockReturnThis(); dispose = vi.fn(); chain = vi.fn();
    wet = { value: 0 }; decay = 2.1; preDelay = 0;
    // ready résout dans une microtâche en poussant un marqueur : si le code oublie `await`,
    // transport.start sera poussé AVANT ce marqueur → le test d'ordre échoue.
    ready = Promise.resolve().then(() => { order.push('reverb-ready'); });
  }
  class PingPongDelay { connect = vi.fn().mockReturnThis(); dispose = vi.fn(); chain = vi.fn(); wet = { value: 0 }; feedback = { value: 0 }; delayTime = { value: '' }; }
  class Distortion { connect = vi.fn().mockReturnThis(); dispose = vi.fn(); chain = vi.fn(); }
  class MembraneSynth { connect = vi.fn().mockReturnThis(); dispose = vi.fn(); chain = vi.fn(); set = vi.fn(); triggerAttackRelease = vi.fn(); triggerRelease = vi.fn(); envelope = { decay: 0 }; octaves = 6; pitchDecay = 0; }
  class NoiseSynth { connect = vi.fn().mockReturnThis(); dispose = vi.fn(); chain = vi.fn(); triggerAttackRelease = vi.fn(); triggerRelease = vi.fn(); envelope = { decay: 0 }; }
  class MonoSynth { connect = vi.fn().mockReturnThis(); dispose = vi.fn(); chain = vi.fn(); set = vi.fn(); triggerAttackRelease = vi.fn(); triggerRelease = vi.fn(); filter = { Q: { value: 0 } }; filterEnvelope = { baseFrequency: 0, octaves: 0, decay: 0 }; envelope = { decay: 0 }; portamento = 0; }
  class Synth { connect = vi.fn().mockReturnThis(); dispose = vi.fn(); chain = vi.fn(); set = vi.fn(); triggerAttackRelease = vi.fn(); triggerRelease = vi.fn(); envelope = { decay: 0 }; portamento = 0; }
  class FMSynth { connect = vi.fn().mockReturnThis(); dispose = vi.fn(); chain = vi.fn(); }
  class MetalSynth { connect = vi.fn().mockReturnThis(); dispose = vi.fn(); chain = vi.fn(); triggerAttackRelease = vi.fn(); triggerRelease = vi.fn(); frequency = { value: 0 }; envelope = { decay: 0 }; }
  class Noise { connect = vi.fn().mockReturnThis(); dispose = vi.fn(); chain = vi.fn(); start = vi.fn().mockReturnThis(); stop = vi.fn().mockReturnThis(); }
  class PolySynth { connect = vi.fn().mockReturnThis(); dispose = vi.fn(); chain = vi.fn(); set = vi.fn(); triggerAttackRelease = vi.fn(); releaseAll = vi.fn(); constructor(_v?: any, ..._a: any[]) {} }
  const Transport = { bpm: { value: 120 }, swing: 0, swingSubdivision: '16n', position: 0, loop: false, loopStart: 0, loopEnd: 0, start: vi.fn(() => { order.push('transport-start'); }), stop: vi.fn(), cancel: vi.fn() };
  const Offline = vi.fn(async (cb: any, duration: number, channels: number, sampleRate: number) => {
    offlineCalls.push({ duration, channels, sampleRate });
    await cb({});
    return { get: () => ({ numberOfChannels: 2, sampleRate: 44100, length: 4, getChannelData: () => new Float32Array(4) }) };
  });
  return {
    Sequence, Gain, Filter, Panner, Reverb, PingPongDelay, Distortion, MembraneSynth,
    NoiseSynth, MonoSynth, Synth, FMSynth, MetalSynth, Noise, PolySynth,
    getTransport: () => Transport, Transport, getDestination: () => node(), Offline,
    now: () => 0,
    Time: (n: string) => ({ toSeconds: () => (n === '16n' ? 0.125 : 0) }),
    Frequency: vi.fn(() => ({ toNote: () => 'C1' })),
  };
});

import { renderSongToWav, songDurationSec, songHasContent } from './offline-render';
import { makeEmptySong, makeEmptyDrumClip, makeEmptyLeadClip, makeDefaultAuxClip } from '../../shared/song-schema';

beforeEach(() => {
  order.length = 0;
  seqInstances.length = 0;
  offlineCalls.length = 0;
  vi.clearAllMocks();
});

describe('songDurationSec', () => {
  it('= corps du morceau (mesures×4 temps) + queue de fin (max 2s, decay reverb)', () => {
    const song = makeEmptySong(32); // 32 mesures, bpm 150, decay 2.1
    const body = 32 * 4 * (60 / 150); // 51.2 s
    expect(songDurationSec(song)).toBeCloseTo(body + 2.1, 5);
  });

  it('utilise 2s de queue minimum quand la reverb a un decay court', () => {
    const song = makeEmptySong(8);
    song.master.reverbBus.decay = 0.5;
    const body = 8 * 4 * (60 / 150);
    expect(songDurationSec(song)).toBeCloseTo(body + 2, 5);
  });
});

describe('songHasContent', () => {
  it('est faux pour un morceau vide (aucun clip)', () => {
    expect(songHasContent(makeEmptySong(8))).toBe(false);
  });

  it('est vrai dès qu\'une piste drum a un pas allumé', () => {
    const song = makeEmptySong(8);
    const clip = makeEmptyDrumClip(0, 1);
    clip.steps[0] = true;
    song.lanes[0].clips.push(clip);
    expect(songHasContent(song)).toBe(true);
  });

  it('est faux si un clip drum n\'a que des pas éteints', () => {
    const song = makeEmptySong(8);
    song.lanes[0].clips.push(makeEmptyDrumClip(0, 1)); // tous les pas à false
    expect(songHasContent(song)).toBe(false);
  });

  it('est vrai si le lead a un clip avec une note', () => {
    const song = makeEmptySong(8);
    const clip = makeEmptyLeadClip(0, 1);
    clip.notes[0] = ['C4'];
    song.lead!.clips.push(clip);
    expect(songHasContent(song)).toBe(true);
  });

  it('est vrai si une lane aux pad/fx a un clip (elles sonnent toujours)', () => {
    const song = makeEmptySong(8);
    const padLane = song.aux.find((l) => l.kind === 'pad')!;
    padLane.clips.push(makeDefaultAuxClip('pad', 0, song) as never);
    expect(songHasContent(song)).toBe(true);
  });
});

describe('renderSongToWav', () => {
  it('rend en offline sur la durée du morceau, en stéréo (2 canaux)', async () => {
    const song = makeEmptySong(16);
    await renderSongToWav(song);
    expect(offlineCalls).toHaveLength(1);
    expect(offlineCalls[0].duration).toBeCloseTo(songDurationSec(song), 5);
    expect(offlineCalls[0].channels).toBe(2);
    expect(offlineCalls[0].sampleRate).toBe(44100); // rendu déterministe, indépendant du device
  });

  it('désactive la boucle du transport pour rendre une passe complète', async () => {
    const Tone = (await import('tone')) as any;
    Tone.Transport.loop = true; // simule une région de boucle d'édition active
    await renderSongToWav(makeEmptySong(16));
    expect(Tone.Transport.loop).toBe(false);
  });

  it('attend la génération de l\'IR de la reverb AVANT de démarrer le transport', async () => {
    await renderSongToWav(makeEmptySong(16));
    expect(order).toEqual(['reverb-ready', 'transport-start']);
  });

  it('planifie une séquence couvrant tout le morceau (lengthBars×16 pas)', async () => {
    await renderSongToWav(makeEmptySong(16));
    expect(seqInstances.at(-1).events).toHaveLength(16 * 16);
  });

  it('retourne les octets WAV encodés du buffer rendu', async () => {
    const bytes = await renderSongToWav(makeEmptySong(16));
    expect(bytes).toBeInstanceOf(Uint8Array);
    expect(bytes.byteLength).toBeGreaterThan(44); // header + données
  });
});
