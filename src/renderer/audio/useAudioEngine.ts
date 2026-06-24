import { useEffect, useRef } from 'react';
import { AudioEngine } from './engine';
import { usePatternStore } from '../store/pattern-store';
import { useUiStore } from '../store/ui-store';
import { useSongStore } from '../arrangement/song-store';
import { useMeterStore } from '../store/meter-store';

export function useAudioEngine() {
  const engineRef = useRef<AudioEngine | null>(null);
  // Boucle rAF de metering : ne tourne que pendant la lecture.
  const meterRafRef = useRef<number | null>(null);

  useEffect(() => {
    const engine = new AudioEngine();
    // En mode arrangement, le pas absolu pilote le playhead. Position en mesures FRACTIONNAIRE
    // (i / 16, pas Math.floor) → le playhead défile à chaque pas plutôt que de sauter d'une
    // mesure entière (sinon il paraît figé ~1,6 s entre deux mesures, cf. #19).
    engine.setOnStep((i) => {
      if (useUiStore.getState().view !== 'sandbox') {
        useSongStore.getState().setPlayheadBar(i / 16);
      } else {
        usePatternStore.getState().setCurrentStep(i);
      }
    });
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

    // Bascule de vue → mode moteur (setMode reconstruit la séquence du mode actif).
    let lastView = useUiStore.getState().view;
    engine.setMode(lastView === 'sandbox' ? 'sandbox' : 'arrangement');
    const unsubView = useUiStore.subscribe((s) => {
      if (s.view !== lastView) {
        lastView = s.view;
        engine.setMode(s.view === 'sandbox' ? 'sandbox' : 'arrangement');
      }
    });

    // Song → moteur. En mode sandbox, applySong ne fait que mémoriser le song
    // + régler les params transport et retourne tôt (inoffensif à l'init).
    let lastSong = useSongStore.getState().song;
    engine.applySong(lastSong);
    const unsubSong = useSongStore.subscribe((s) => {
      if (s.song !== lastSong) {
        lastSong = s.song;
        engine.applySong(s.song);
      }
    });

    // Solo d'arrangement → moteur.
    let lastArrSoloed = useSongStore.getState().soloed;
    engine.setArrangementSolo(lastArrSoloed);
    const unsubSolo = useSongStore.subscribe((s) => {
      if (s.soloed !== lastArrSoloed) {
        lastArrSoloed = s.soloed;
        engine.setArrangementSolo(s.soloed);
      }
    });

    // Requête de seek (clic/scrub sur la règle, retour au début) → positionne le transport (#30/#31).
    let lastSeekSeq = useSongStore.getState().seekRequest?.seq ?? 0;
    const unsubSeek = useSongStore.subscribe((s) => {
      const req = s.seekRequest;
      if (req && req.seq !== lastSeekSeq) {
        lastSeekSeq = req.seq;
        engine.seek(req.bar);
      }
    });

    return () => {
      unsub();
      unsubView();
      unsubSong();
      unsubSolo();
      unsubSeek();
      if (meterRafRef.current != null) cancelAnimationFrame(meterRafRef.current);
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  // Pompe les niveaux de metering de l'engine vers le store, frame par frame.
  const startMeterLoop = () => {
    if (meterRafRef.current != null) return; // déjà en cours
    const tick = () => {
      const engine = engineRef.current;
      if (engine) {
        const { lanes, master } = engine.getLevels();
        useMeterStore.getState().setLevels(lanes, master);
      }
      meterRafRef.current = requestAnimationFrame(tick);
    };
    meterRafRef.current = requestAnimationFrame(tick);
  };

  const stopMeterLoop = () => {
    if (meterRafRef.current != null) {
      cancelAnimationFrame(meterRafRef.current);
      meterRafRef.current = null;
    }
    // Remet les mètres à 0 : à l'arrêt, l'UI affiche le silence (et non la dernière valeur figée).
    useMeterStore.getState().setLevels(new Array(8).fill(0), 0);
  };

  const play = () => {
    engineRef.current
      ?.start()
      .then(() => {
        usePatternStore.getState().setPlaying(true);
        startMeterLoop();
      })
      .catch((err) => console.error('AudioEngine: échec du démarrage', err));
  };

  const stop = () => {
    engineRef.current?.stop();
    usePatternStore.getState().setPlaying(false);
    stopMeterLoop();
  };

  // Audition d'une piste (preview au clic sur un pad), à la vélocité fournie (défaut moteur sinon).
  const audition = (trackIndex: number, velocity?: number) => {
    engineRef.current
      ?.audition(trackIndex, velocity)
      .catch((err) => console.error('AudioEngine: échec audition', err));
  };

  // Audition du lead (preview au clic sur une touche/cellule du piano-roll), à la vélocité fournie.
  const auditionLead = (notes: string[], velocity?: number) => {
    engineRef.current
      ?.auditionLead(notes, velocity)
      .catch((err) => console.error('AudioEngine: échec audition lead', err));
  };

  return { play, stop, audition, auditionLead };
}
