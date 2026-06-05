import { useEffect, useRef } from 'react';
import { AudioEngine } from './engine';
import { usePatternStore } from '../store/pattern-store';

export function useAudioEngine() {
  const engineRef = useRef<AudioEngine | null>(null);

  if (!engineRef.current) {
    engineRef.current = new AudioEngine();
    engineRef.current.setOnStep((i) => usePatternStore.getState().setCurrentStep(i));
  }

  useEffect(() => {
    const engine = engineRef.current!;

    // Guard: keep a ref to the last pattern object we applied.
    // setCurrentStep runs at audio-rate and mutates store state, which would fire this
    // subscriber on every tick — we MUST NOT rebuild the Sequence on every tick.
    // Only call applyPattern when the pattern reference itself has changed.
    let lastPattern = usePatternStore.getState().pattern;
    engine.applyPattern(lastPattern);

    const unsub = usePatternStore.subscribe((s) => {
      if (s.pattern !== lastPattern) {
        lastPattern = s.pattern;
        engine.applyPattern(s.pattern);
      }
    });

    return () => unsub();
  }, []);

  // Dispose engine when the component unmounts (ONE engine per screen lifetime).
  useEffect(() => () => engineRef.current?.dispose(), []);

  const play = async () => {
    await engineRef.current!.start();
    usePatternStore.getState().setPlaying(true);
  };

  const stop = () => {
    engineRef.current!.stop();
    usePatternStore.getState().setPlaying(false);
  };

  return { play, stop };
}
