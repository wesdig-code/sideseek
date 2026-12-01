import * as Tone from 'tone';
import type { Song } from '../../shared/song-schema';
import { STEPS_PER_BAR, trackVoiceType } from '../../shared/schema';
import { createVoice, createLeadVoice, createRumble, createPad, createFx, type Voice, type LeadVoice, type FxVoice } from './voices';
import { songStepEvents, songLeadEventAt, songAuxStepEvents, songAuxClipStart } from './scheduling';
import { encodeWav, type AudioLike } from './wav';
import { loadSampleBuffer } from './sample-cache';
import { createSampleVoice } from './sample-voice';

const BEATS_PER_BAR = 4;
/** Fréquence d'échantillonnage forcée du rendu — sortie WAV déterministe (indépendante du device). */
const EXPORT_SAMPLE_RATE = 44100;

/**
 * Durée totale du rendu offline, en secondes : le corps du morceau (mesures × 4 temps au BPM)
 * plus une queue de fin pour laisser mourir reverb/delay/releases (au moins 2 s, ou le decay
 * de la reverb s'il est plus long). Sans cette queue, la traîne serait coupée net.
 */
export function songDurationSec(song: Song): number {
  const body = song.lengthBars * BEATS_PER_BAR * (60 / song.bpm);
  const tail = Math.max(2, song.master.reverbBus.decay);
  return body + tail;
}

/**
 * Le morceau produit-il du son ? Sert à désactiver l'export (« Rien à exporter ») sur un morceau
 * vierge. Vrai dès qu'un pas drum/rumble est allumé, qu'un accord lead est posé, ou qu'un clip
 * pad/fx existe (pad/fx sonnent par leur seule présence).
 */
export function songHasContent(song: Song): boolean {
  const anyStep = (clips: { steps: boolean[] }[]) => clips.some((c) => c.steps.some(Boolean));
  if (anyStep(song.lanes.flatMap((l) => l.clips))) return true;
  if (song.lead && song.lead.clips.some((c) => c.notes.some((cell) => cell.length > 0))) return true;
  for (const lane of song.aux) {
    if (lane.kind === 'rumble') { if (anyStep(lane.clips)) return true; }
    else if (lane.clips.length > 0) return true;
  }
  return false;
}

/**
 * Rend le morceau (mode Arrangement) en un buffer audio via `Tone.Offline`, puis l'encode en WAV.
 * Reconstruit un graphe équivalent à `AudioEngine.applySong` DANS le contexte offline (Tone
 * bascule le contexte global le temps du callback), en réutilisant les factories de voix et les
 * fonctions de scheduling pures — donc parité sonore avec la lecture live. Différences assumées :
 * pas de meters (inutiles offline) et **mute/solo ignorés** (outils d'édition, pas de mixdown).
 */
export async function renderSongToWav(song: Song): Promise<Uint8Array> {
  const samples = await Promise.all(song.lanes.map((lane) => lane.sample ? loadSampleBuffer(lane.sample.id) : null));
  const rendered = await Tone.Offline(async () => {
    const transport = Tone.getTransport();
    transport.bpm.value = song.bpm;
    transport.swing = song.swing;
    transport.swingSubdivision = '16n';
    transport.loop = false; // rendu d'une passe complète, indépendant de la région de boucle d'édition
    transport.position = 0;

    // Master → destination offline ; duck (sidechain) ; bus reverb/delay routés via le duck.
    const master = new Tone.Gain(song.master.level).connect(Tone.getDestination());
    const duck = new Tone.Gain(1).connect(master);
    const reverb = new Tone.Reverb({ decay: song.master.reverbBus.decay, wet: song.master.reverbBus.mix }).connect(duck);
    reverb.preDelay = song.master.reverbBus.size * 0.1;
    const delay = new Tone.PingPongDelay({
      delayTime: song.master.delayBus.time as unknown as number,
      feedback: song.master.delayBus.feedback,
      wet: song.master.delayBus.mix,
    }).connect(duck);

    const applyFilter = (f: Tone.Filter, ft: { type: 'lp' | 'hp' | 'off'; cutoff: number; resonance: number }) => {
      if (ft.type === 'off') { f.frequency.value = 20000; return; }
      f.type = ft.type === 'hp' ? 'highpass' : 'lowpass';
      f.frequency.value = ft.cutoff;
      f.Q.value = ft.resonance * 12;
    };

    // Pistes drums : kick → master direct, autres → duck ; sends reverb/delay parallèles.
    const voices: Voice[] = [];
    song.lanes.forEach((lane, i) => {
      const voice = lane.sample && samples[i]
        ? createSampleVoice(lane.sample, samples[i])
        : createVoice(lane.role, trackVoiceType(lane));
      const filter = new Tone.Filter(20000, 'lowpass');
      const gain = new Tone.Gain(lane.level);
      voice.out.connect(filter);
      filter.connect(gain);
      gain.connect(lane.role === 'kick' ? master : duck);
      gain.connect(new Tone.Gain(lane.sends.reverb).connect(reverb));
      gain.connect(new Tone.Gain(lane.sends.delay).connect(delay));
      Object.entries(lane.synthParams).forEach(([k, v]) => voice.setParam(k, v));
      applyFilter(filter, lane.filter);
      voices[i] = voice;
    });

    // Lead polyphonique (sidechainé comme les non-kick).
    let leadVoice: LeadVoice | null = null;
    if (song.lead) {
      const l = song.lead;
      leadVoice = createLeadVoice(l.voiceType);
      const filter = new Tone.Filter(20000, 'lowpass');
      const gain = new Tone.Gain(l.level);
      leadVoice.out.connect(filter);
      filter.connect(gain);
      gain.connect(duck);
      gain.connect(new Tone.Gain(l.sends.reverb).connect(reverb));
      gain.connect(new Tone.Gain(l.sends.delay).connect(delay));
      Object.entries(l.synthParams).forEach(([k, v]) => leadVoice!.setParam(k, v));
      applyFilter(filter, l.filter);
    }

    // Lanes aux : rumble sidechainé (duck) ; pad/fx → master direct.
    const auxVoices: (Voice | LeadVoice | FxVoice)[] = [];
    song.aux.forEach((lane, i) => {
      const voice = lane.kind === 'rumble' ? createRumble() : lane.kind === 'pad' ? createPad() : createFx();
      const filter = new Tone.Filter(20000, 'lowpass');
      const gain = new Tone.Gain(lane.level);
      voice.out.connect(filter);
      filter.connect(gain);
      gain.connect(lane.kind === 'rumble' ? duck : master);
      gain.connect(new Tone.Gain(lane.sends.reverb).connect(reverb));
      gain.connect(new Tone.Gain(lane.sends.delay).connect(delay));
      Object.entries(lane.synthParams).forEach(([k, v]) => voice.setParam(k, v));
      applyFilter(filter, lane.filter);
      auxVoices[i] = voice;
    });

    const applyDuck = (time: number, amount: number, releaseMs: number) => {
      const g = duck.gain;
      g.cancelScheduledValues(time);
      g.setValueAtTime(1 - amount, time);
      g.linearRampToValueAtTime(1, time + releaseMs / 1000);
    };

    const totalSteps = song.lengthBars * STEPS_PER_BAR;
    const indices = Array.from({ length: totalSteps }, (_, i) => i);
    new Tone.Sequence<number>(
      (time, absStep) => {
        for (const e of songStepEvents(song, absStep)) {
          voices[e.trackIndex].trigger(time, e.velocity);
          if (e.role === 'kick') applyDuck(time, song.master.sidechainAmount, song.master.sidechainRelease);
        }
        const leadEv = songLeadEventAt(song, absStep);
        if (leadEv && leadVoice) {
          const duration = leadEv.durationSteps != null ? Tone.Time('16n').toSeconds() * leadEv.durationSteps : undefined;
          leadVoice.triggerChord(leadEv.notes, time, leadEv.velocity, duration);
        }
        for (const e of songAuxStepEvents(song, absStep)) {
          (auxVoices[e.auxIndex] as Voice).trigger(time, e.velocity);
        }
        song.aux.forEach((lane, ai) => {
          if (lane.kind === 'rumble') return;
          const start = songAuxClipStart(song, ai, absStep);
          if (!start) return;
          const durSec = Tone.Time('16n').toSeconds() * start.lengthSteps;
          if (start.kind === 'pad') (auxVoices[ai] as LeadVoice).triggerChord(start.notes, time, 0.7, durSec);
          else (auxVoices[ai] as FxVoice).triggerFx(start.fxKind, time, 0.85, durSec);
        });
      },
      indices,
      '16n',
    ).start(0);

    // ⚠ L'IR de la reverb est générée de façon asynchrone (Tone.Reverb) — l'attendre AVANT de
    // lancer le transport, sinon la reverb serait absente/incomplète dans le rendu offline.
    await Promise.all([reverb.ready, ...voices.map((voice) => voice.ready)]);
    transport.start(0);
  }, songDurationSec(song), 2, EXPORT_SAMPLE_RATE);

  return encodeWav(rendered.get() as unknown as AudioLike);
}
