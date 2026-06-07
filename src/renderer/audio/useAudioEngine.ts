import { useEffect, useRef } from 'react';
import { AudioEngine } from './engine';
import { usePatternStore } from '../store/pattern-store';

export function useAudioEngine() {
  const engineRef = useRef<AudioEngine | null>(null);

  useEffect(() => {
    const engine = new AudioEngine();
    engine.setOnStep((i) => usePatternStore.getState().setCurrentStep(i));
    engineRef.current = engine;

    let lastPattern = usePatternStore.getState().pattern;
    let lastSoloed = usePatternStore.getState().soloed;
    engine.setSolo(lastSoloed);
    engine.applyPattern(lastPattern);
    const unsub = usePatternStore.subscribe((s) => {
      if (s.soloed !== lastSoloed) {
        lastSoloed = s.soloed;
        engine.setSolo(s.soloed);
      }
      if (s.pattern !== lastPattern) {
        lastPattern = s.pattern;
        engine.applyPattern(s.pattern);
      }
    });

    return () => {
      unsub();
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const play = () => {
    engineRef.current
      ?.start()
      .then(() => usePatternStore.getState().setPlaying(true))
      .catch((err) => console.error('AudioEngine: échec du démarrage', err));
  };

  const stop = () => {
    engineRef.current?.stop();
    usePatternStore.getState().setPlaying(false);
  };

  // Audition d'une piste (preview au clic sur un pad). Async côté moteur (init AudioContext) ;
  // on avale l'erreur ici pour ne pas casser le clic UI.
  const audition = (trackIndex: number) => {
    engineRef.current
      ?.audition(trackIndex)
      .catch((err) => console.error('AudioEngine: échec audition', err));
  };

  // Audition du lead (preview au clic sur une touche/cellule du piano-roll).
  const auditionLead = (notes: string[]) => {
    engineRef.current
      ?.auditionLead(notes)
      .catch((err) => console.error('AudioEngine: échec audition lead', err));
  };

  return { play, stop, audition, auditionLead };
}
