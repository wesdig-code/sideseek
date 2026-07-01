/** Sous-ensemble structurel d'AudioBuffer suffisant pour l'encodage (testable sans Web Audio). */
export interface AudioLike {
  numberOfChannels: number;
  sampleRate: number;
  length: number;
  getChannelData(channel: number): Float32Array;
}

/**
 * Encode un AudioBuffer en fichier WAV PCM entier 16 bits (little-endian), canaux entrelacés.
 * Aucune dépendance : header RIFF/WAVE écrit à la main. Utilisé pour l'export audio (#38).
 */
export function encodeWav(buffer: AudioLike): Uint8Array {
  const numChannels = buffer.numberOfChannels;
  const sampleRate = buffer.sampleRate;
  const frames = buffer.length;
  const bytesPerSample = 2; // PCM 16 bits
  const blockAlign = numChannels * bytesPerSample;
  const dataSize = frames * blockAlign;

  const out = new ArrayBuffer(44 + dataSize);
  const view = new DataView(out);

  const writeTag = (offset: number, tag: string) => {
    for (let i = 0; i < tag.length; i++) view.setUint8(offset + i, tag.charCodeAt(i));
  };

  // Conteneur RIFF/WAVE
  writeTag(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeTag(8, 'WAVE');
  // Sous-chunk fmt (PCM)
  writeTag(12, 'fmt ');
  view.setUint32(16, 16, true); // taille du sous-chunk fmt
  view.setUint16(20, 1, true); // audioFormat = PCM
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true); // byteRate
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bytesPerSample * 8, true); // bitsPerSample
  // Sous-chunk data
  writeTag(36, 'data');
  view.setUint32(40, dataSize, true);

  // Récupère les canaux une fois, puis entrelace frame par frame.
  const channels: Float32Array[] = [];
  for (let c = 0; c < numChannels; c++) channels[c] = buffer.getChannelData(c);

  let offset = 44;
  for (let i = 0; i < frames; i++) {
    for (let c = 0; c < numChannels; c++) {
      let s = channels[c][i];
      // Clip dans [-1, 1] avant quantification (évite le wrap-around en int16).
      s = s < -1 ? -1 : s > 1 ? 1 : s;
      // Asymétrie int16 : -1 → -32768, +1 → +32767.
      const int = s < 0 ? s * 0x8000 : s * 0x7fff;
      view.setInt16(offset, int, true);
      offset += 2;
    }
  }

  return new Uint8Array(out);
}
