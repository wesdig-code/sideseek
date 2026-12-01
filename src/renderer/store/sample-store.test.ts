import { beforeEach, describe, expect, it } from 'vitest';
import { PatternSchema } from '../../shared/schema';
import { usePatternStore } from './pattern-store';

beforeEach(() => usePatternStore.getState().reset());

describe('sample de piste', () => {
  it('garde le rythme et conserve le sample dans un pattern valide', () => {
    usePatternStore.getState().setStep(0, 0, true);
    usePatternStore.getState().setTrackSample(0, { id: 'a'.repeat(64), name: 'kick.wav' });
    const pattern = usePatternStore.getState().pattern;
    expect(pattern.tracks[0].steps[0]).toBe(true);
    expect(PatternSchema.parse(JSON.parse(JSON.stringify(pattern))).tracks[0].sample?.name).toBe('kick.wav');
  });

  it('revient au synthé quand on sélectionne un moteur', () => {
    usePatternStore.getState().setTrackSample(0, { id: 'a'.repeat(64), name: 'kick.wav' });
    usePatternStore.getState().setTrackVoiceType(0, '808');
    expect(usePatternStore.getState().pattern.tracks[0].sample).toBeNull();
  });
});
