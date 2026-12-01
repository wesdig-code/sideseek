import { describe, expect, it, vi } from 'vitest';

const sourceStarts = vi.hoisted(() => vi.fn());
const sourceStops = vi.hoisted(() => vi.fn());
const sourceOptions = vi.hoisted(() => vi.fn());
vi.mock('tone', () => ({
  Gain: class { context = { id: 'contexte-audio' }; connect() { return this; } dispose() {} },
  ToneBufferSource: class {
    constructor(options: unknown) { sourceOptions(options); }
    connect() { return this; }
    start = sourceStarts;
    stop = sourceStops;
    dispose() {}
  },
}));
vi.mock('./sample-cache', () => ({ loadSampleBuffer: vi.fn().mockResolvedValue({}) }));

import { createSampleVoice } from './sample-voice';

describe('voix WAV', () => {
  it('joue le sample au temps et à la vélocité du pas, puis arrête les lectures', async () => {
    const voice = createSampleVoice({ id: 'a'.repeat(64), name: 'kick.wav' });
    await voice.ready;
    voice.trigger(2.5, 0.6);
    expect(sourceOptions).toHaveBeenCalledWith(expect.objectContaining({ context: { id: 'contexte-audio' } }));
    expect(sourceStarts).toHaveBeenCalledWith(2.5, 0, undefined, 0.6);
    voice.releaseAll();
    expect(sourceStops).toHaveBeenCalledOnce();
    voice.dispose();
  });
});
