// Shell de dev : permet de naviguer entre les écrans du bundle de design.
// À terme, l'écran 1 (layout principal) sera le shell réel de l'app Electron.
// Settings s'ouvre en overlay (bouton ⚙️) en attendant le shell M5-E.
import { useState } from 'react';
import Screen2Sandbox from './screens/Screen2Sandbox';
import Screen3ChatTutor from './screens/Screen3ChatTutor';
import Screen4PresetBrowser from './screens/Screen4PresetBrowser';
import Screen5Settings from './screens/Screen5Settings';
import { IconGear } from './components/icons';

const NAV = [
  { id: '2', label: 'Sandbox' },
  { id: '3', label: 'ChatTutor' },
  { id: '4', label: 'Presets' },
] as const;

type ScreenId = (typeof NAV)[number]['id'];

export default function App() {
  const [active, setActive] = useState<ScreenId>('2');
  const [settingsOpen, setSettingsOpen] = useState(false);

  function renderScreen() {
    switch (active) {
      case '2': return <Screen2Sandbox />;
      case '3': return <Screen3ChatTutor />;
      case '4': return <Screen4PresetBrowser />;
    }
  }

  return (
    <div className="h-full flex flex-col relative">
      {/* barre de navigation de dev (hors design — outil de revue) */}
      <nav className="shrink-0 flex items-center gap-1 px-3 h-9 bg-black border-b border-edge">
        <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-muted mr-2">écrans</span>
        {NAV.map((s) => (
          <button
            key={s.id}
            onClick={() => setActive(s.id)}
            className={
              'px-2.5 h-6 rounded-md font-mono text-[11px] transition ' +
              (active === s.id ? 'bg-acid text-deep font-semibold' : 'text-muted hover:text-txt hover:bg-elevated')
            }
          >
            <span className="opacity-50 mr-1">{s.id}</span>
            {s.label}
          </button>
        ))}
        <button
          onClick={() => setSettingsOpen(true)}
          title="Paramètres"
          className="ml-auto w-6 h-6 rounded-md grid place-items-center text-muted hover:text-acid hover:bg-elevated transition"
        >
          <IconGear s={15} />
        </button>
      </nav>
      <div className="flex-1 min-h-0">
        {renderScreen()}
      </div>
      {settingsOpen && (
        <div className="absolute inset-0 z-50">
          <Screen5Settings onClose={() => setSettingsOpen(false)} />
        </div>
      )}
    </div>
  );
}
