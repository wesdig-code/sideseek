import { describe, it, expect } from 'vitest';
import { serializeSongSnapshot } from './song-snapshot';
import { makeEmptySong, makeEmptyDrumClip } from '../../shared/song-schema';

describe('serializeSongSnapshot', () => {
  it('entête : genre, bpm, swing, mesures', () => {
    const s = makeEmptySong();
    const out = serializeSongSnapshot(s);
    expect(out).toContain('BPM');
    expect(out).toContain('mesures');
  });

  it('nomme les lanes par slug et liste les clips en mesures', () => {
    const s = makeEmptySong();
    s.lanes[0].clips = [makeEmptyDrumClip(0, 2), makeEmptyDrumClip(4, 1)];
    const out = serializeSongSnapshot(s);
    expect(out).toMatch(/kick[^\n]*1–2 \(2m\), 5–5 \(1m\)/);
    expect(out).toMatch(/hats[^\n]*aucun clip/); // lane sans clip présente
  });

  it('marque mute (persistant) et solo (transient)', () => {
    const s = makeEmptySong();
    s.lanes[1].muted = true; // clap (index 1)
    const out = serializeSongSnapshot(s, [false, false, true, false, false, false, false, false]); // solo hats (idx 2)
    expect(out).toMatch(/clap[^\n]*\[muté\]/);
    expect(out).toMatch(/hats[^\n]*\[solo\]/);
  });

  it('inclut la ligne master (sidechain, niveau, bus)', () => {
    const out = serializeSongSnapshot(makeEmptySong());
    expect(out).toMatch(/master:[^\n]*sidechain/);
  });

  it('mentionne la loop quand elle existe', () => {
    const s = makeEmptySong();
    s.loop = { start: 0, end: 8 };
    expect(serializeSongSnapshot(s)).toContain('loop 1–8');
  });
});
