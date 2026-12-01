import * as Tone from 'tone';
import type { Track } from '../../shared/schema';
import type { Voice } from './voices';
import { loadSampleBuffer } from './sample-cache';
import { useSampleStatus } from '../store/sample-status';

export function createSampleVoice(sample: NonNullable<Track['sample']>, loaded?: AudioBuffer): Voice & { ready: Promise<void> } {
  const out = new Tone.Gain(1);
  const playing = new Set<Tone.ToneBufferSource>();
  let buffer: AudioBuffer | undefined = loaded;
  let disposed = false;
  const ready = (loaded ? Promise.resolve(loaded) : loadSampleBuffer(sample.id))
    .then((value) => {
      buffer = value;
      if (!disposed) useSampleStatus.getState().setError(sample.id, null);
    })
    .catch((error: unknown) => {
      if (!disposed) useSampleStatus.getState().setError(sample.id, error instanceof Error ? error.message : String(error));
    });
  const releaseAll = () => {
    playing.forEach((source) => source.stop());
  };
  return {
    out,
    ready,
    trigger: (time, velocity) => {
      if (!buffer || disposed) return;
      const source = new Tone.ToneBufferSource({ context: out.context, url: buffer, onended: () => { playing.delete(source); source.dispose(); } });
      playing.add(source);
      source.connect(out);
      source.start(time, 0, undefined, velocity);
    },
    setParam: () => {},
    releaseAll,
    dispose: () => {
      disposed = true;
      releaseAll();
      playing.forEach((source) => source.dispose());
      playing.clear();
      out.dispose();
    },
  };
}
