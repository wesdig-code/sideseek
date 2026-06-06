// Shell de dev : permet de naviguer entre les 6 écrans du bundle de design.
// À terme, l'écran 1 (layout principal) sera le shell réel de l'app Electron ;
// les autres sont des zooms / écrans secondaires montés à la demande.
import { useState } from 'react';
import Screen2Sandbox from './screens/Screen2Sandbox';
import Screen3ChatTutor from './screens/Screen3ChatTutor';
import Screen4PresetBrowser from './screens/Screen4PresetBrowser';
import Screen5Settings from './screens/Screen5Settings';

const NAV = [
  { id: '2', label: 'Sandbox' },
  { id: '3', label: 'ChatTutor' },
  { id: '4', label: 'Presets' },
  { id: '5', label: 'Settings' },
] as const;

type ScreenId = (typeof NAV)[number]['id'];

export default function App() {
  const [active, setActive] = useState<ScreenId>('2');

  function renderScreen() {
    switch (active) {
      case '2': return <Screen2Sandbox />;
      case '3': return <Screen3ChatTutor />;
      case '4': return <Screen4PresetBrowser />;
      case '5': return <Screen5Settings onClose={() => setActive('2')} />;
    }
  }

  return (
    <div className="h-full flex flex-col">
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
      </nav>
      <div className="flex-1 min-h-0">
        {renderScreen()}
      </div>
    </div>
  );
}
