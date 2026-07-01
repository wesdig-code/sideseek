import { describe, it, expect } from 'vitest';
import { encodeWav, type AudioLike } from './wav';

/** Fabrique un AudioBuffer-like à partir de canaux float32 (frames alignés). */
function makeBuffer(channels: number[][], sampleRate = 44100): AudioLike {
  const data = channels.map((c) => Float32Array.from(c));
  return {
    numberOfChannels: data.length,
    sampleRate,
    length: data[0]?.length ?? 0,
    getChannelData: (ch: number) => data[ch],
  };
}

/** Lit une chaîne ASCII de `len` octets à `offset`. */
function readTag(view: DataView, offset: number, len: number): string {
  let s = '';
  for (let i = 0; i < len; i++) s += String.fromCharCode(view.getUint8(offset + i));
  return s;
}

describe('encodeWav — header RIFF/WAVE PCM16', () => {
  const wav = encodeWav(makeBuffer([[0, 0], [0, 0]])); // 2 canaux, 2 frames
  const view = new DataView(wav.buffer, wav.byteOffset, wav.byteLength);

  it('commence par le conteneur RIFF/WAVE', () => {
    expect(readTag(view, 0, 4)).toBe('RIFF');
    expect(readTag(view, 8, 4)).toBe('WAVE');
  });

  it('déclare un sous-chunk fmt PCM 16 bits stéréo à 44,1 kHz', () => {
    expect(readTag(view, 12, 4)).toBe('fmt ');
    expect(view.getUint32(16, true)).toBe(16); // taille du sous-chunk fmt
    expect(view.getUint16(20, true)).toBe(1); // audioFormat = PCM
    expect(view.getUint16(22, true)).toBe(2); // numChannels
    expect(view.getUint32(24, true)).toBe(44100); // sampleRate
    expect(view.getUint16(34, true)).toBe(16); // bitsPerSample
  });

  it('calcule byteRate et blockAlign cohérents', () => {
    const numChannels = 2;
    const bytesPerSample = 2;
    expect(view.getUint16(32, true)).toBe(numChannels * bytesPerSample); // blockAlign
    expect(view.getUint32(28, true)).toBe(44100 * numChannels * bytesPerSample); // byteRate
  });

  it('déclare un sous-chunk data et des tailles RIFF cohérentes', () => {
    expect(readTag(view, 36, 4)).toBe('data');
    const dataSize = 2 /* frames */ * 2 /* ch */ * 2 /* bytes */;
    expect(view.getUint32(40, true)).toBe(dataSize);
    expect(view.getUint32(4, true)).toBe(36 + dataSize); // chunkSize RIFF = 36 + data
    expect(wav.byteLength).toBe(44 + dataSize);
  });
});

describe('encodeWav — échantillons PCM', () => {
  it('entrelace les canaux (L,R,L,R) et convertit float→int16', () => {
    // frame0: L=+1.0 R=-1.0 ; frame1: L=0.0 R=+0.5
    const wav = encodeWav(makeBuffer([[1.0, 0.0], [-1.0, 0.5]]));
    const view = new DataView(wav.buffer, wav.byteOffset, wav.byteLength);
    const base = 44;
    expect(view.getInt16(base + 0, true)).toBe(32767); // L frame0 = +1 → +full scale
    expect(view.getInt16(base + 2, true)).toBe(-32768); // R frame0 = -1 → -full scale
    expect(view.getInt16(base + 4, true)).toBe(0); // L frame1 = 0
    expect(view.getInt16(base + 6, true)).toBeCloseTo(16383, -1); // R frame1 = 0.5 → ~half scale
  });

  it('clippe les valeurs hors [-1, 1] au lieu de wrapper', () => {
    const wav = encodeWav(makeBuffer([[2.0], [-2.0]]));
    const view = new DataView(wav.buffer, wav.byteOffset, wav.byteLength);
    expect(view.getInt16(44, true)).toBe(32767);
    expect(view.getInt16(46, true)).toBe(-32768);
  });
});
