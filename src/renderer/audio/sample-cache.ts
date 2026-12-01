import * as Tone from 'tone';

const cache = new Map<string, Promise<AudioBuffer>>();

export function loadSampleBuffer(id: string): Promise<AudioBuffer> {
  const existing = cache.get(id);
  if (existing) return existing;
  const loading = (async () => {
    if (!window.sideseek?.samples) throw new Error('Import WAV disponible dans l’application.');
    const bytes = await window.sideseek.samples.read(id);
    const copy = Uint8Array.from(bytes);
    return Tone.getContext().decodeAudioData(copy.buffer);
  })();
  cache.set(id, loading);
  void loading.catch(() => cache.delete(id));
  return loading;
}
