// Shell de dev : permet de naviguer entre les 6 écrans du bundle de design.
// À terme, l'écran 1 (layout principal) sera le shell réel de l'app Electron ;
// les autres sont des zooms / écrans secondaires montés à la demande.
import { useState } from 'react';
import Screen1Layout from './renderer/screens/Screen1Layout';
import Screen2Sandbox from './renderer/screens/Screen2Sandbox';
import Screen3ChatTutor from './renderer/screens/Screen3ChatTutor';
import Screen4PresetBrowser from './renderer/screens/Screen4PresetBrowser';
import Screen5Settings from './renderer/screens/Screen5Settings';
import Screen6Onboarding from './renderer/screens/Screen6Onboarding';

const SCREENS = [
  { id: '1', label: 'Layout', Component: Screen1Layout },
  { id: '2', label: 'Sandbox', Component: Screen2Sandbox },
  { id: '3', label: 'ChatTutor', Component: Screen3ChatTutor },
  { id: '4', label: 'Presets', Component: Screen4PresetBrowser },
  { id: '5', label: 'Settings', Component: Screen5Settings },
  { id: '6', label: 'Onboarding', Component: Screen6Onboarding },
] as const;

export default function App() {
  const [active, setActive] = useState<(typeof SCREENS)[number]['id']>('1');
  const Current = SCREENS.find((s) => s.id === active)!.Component;

  return (
    <div className="h-full flex flex-col">
      {/* barre de navigation de dev (hors design — outil de revue) */}
      <nav className="shrink-0 flex items-center gap-1 px-3 h-9 bg-black border-b border-edge">
        <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-muted mr-2">écrans</span>
        {SCREENS.map((s) => (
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
        <Current />
      </div>
    </div>
  );
}
