// Shell principal : TopBar globale + 3 colonnes (PresetBrowser · Sandbox · ChatTutor).
// Le moteur audio est monté ici, une seule fois, pour survivre au collapse des panneaux
// (avant, monté dans la Sandbox, il était détruit en quittant l'écran).
import { useState } from 'react';
import { TopBar } from './components/TopBar';
import Screen2Sandbox from './screens/Screen2Sandbox';
import Screen3ChatTutor from './screens/Screen3ChatTutor';
import Screen4PresetBrowser from './screens/Screen4PresetBrowser';
import Screen5Settings from './screens/Screen5Settings';
import { useAudioEngine } from './audio/useAudioEngine';
import { saveCurrentSession, useProjectPersistence } from './projects/useProjectPersistence';
import { useUiStore } from './store/ui-store';
import { useProjectStore } from './store/project-store';
import ArrangementView from './arrangement/ArrangementView';
import MixerView from './arrangement/MixerView';

export default function App() {
  const { play, stop, audition, auditionLead } = useAudioEngine();
  useProjectPersistence();
  const view = useUiStore((s) => s.view);
  const sessionError = useProjectStore((s) => s.sessionError);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [leftOpen, setLeftOpen] = useState(true);
  const [rightOpen, setRightOpen] = useState(true);

  return (
    <div className="h-full flex flex-col relative bg-deep text-txt">
      <TopBar
        play={play}
        stop={stop}
        onOpenSettings={() => setSettingsOpen(true)}
        leftOpen={leftOpen}
        rightOpen={rightOpen}
        onToggleLeft={() => setLeftOpen((v) => !v)}
        onToggleRight={() => setRightOpen((v) => !v)}
      />
      {sessionError && (
        <div role="alert" className="shrink-0 flex items-center gap-3 bg-danger/10 border-b border-danger/30 px-4 py-2 text-sm text-danger">
          <span className="flex-1">La sauvegarde automatique a échoué : {sessionError}</span>
          <button onClick={() => void saveCurrentSession()} className="underline">Réessayer la sauvegarde</button>
        </div>
      )}
      {view === 'sandbox' ? (
        <div className="flex flex-1 min-h-0">
          {leftOpen && (
            <div className="w-[320px] shrink-0 border-r border-edge overflow-hidden">
              <Screen4PresetBrowser />
            </div>
          )}
          <div className="flex-1 min-w-0">
            <Screen2Sandbox audition={audition} auditionLead={auditionLead} />
          </div>
          {rightOpen && (
            <div className="w-[400px] shrink-0 border-l border-edge overflow-hidden">
              <Screen3ChatTutor />
            </div>
          )}
        </div>
      ) : view === 'arrangement' ? (
        <div className="flex-1 min-h-0">
          <ArrangementView audition={audition} auditionLead={auditionLead} />
        </div>
      ) : (
        <div className="flex-1 min-h-0">
          <MixerView />
        </div>
      )}
      {settingsOpen && (
        <div className="absolute inset-0 z-50">
          <Screen5Settings onClose={() => setSettingsOpen(false)} />
        </div>
      )}
    </div>
  );
}
