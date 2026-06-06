# Shell principal 3 colonnes — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Remplacer le sélecteur d'onglets de dev (`App.tsx`) par le vrai shell 3 colonnes (TopBar globale + PresetBrowser · Sandbox · ChatTutor), avec le moteur audio monté à la racine.

**Architecture:** `App.tsx` devient le shell : TopBar en haut, rangée de 3 colonnes en dessous. Le transport (Play/Stop + BPM) vit dans la TopBar ; la Sandbox garde une sous-barre (swing · 16/32 · sous-genre). Le store Zustand `usePatternStore` reste la source unique : charger un preset à gauche se reflète immédiatement au centre. `useAudioEngine()` est monté une seule fois dans `App` (au lieu de `Screen2Sandbox`) pour que la lecture survive au collapse des panneaux.

**Tech Stack:** React 18 + TypeScript, Zustand, Tailwind, Vitest + @testing-library/react (jsdom).

Spec : `docs/superpowers/specs/2026-06-06-shell-principal-3-colonnes-design.md`.

---

## Notes transverses (à lire avant de commencer)

- **Lancer les commandes côté WSL** : l'agent tourne en win32, le projet vit sur le FS WSL.
  Préfixer chaque commande npm par `wsl -e bash -lic '...'` :
  `wsl -e bash -lic 'cd ~/dev/sideseek && npm run typecheck'`.
- **Tests React** : pas de fichier de setup global ni de `@testing-library/jest-dom`. Donc :
  importer `describe/it/expect/vi/beforeEach/afterEach` depuis `'vitest'` (pas de globals), et
  appeler `cleanup()` dans un `afterEach` (sinon les rendus s'accumulent dans le DOM et
  `getByText` lève « multiple elements »). Utiliser les assertions natives
  (`toBeTruthy()` / `toBeNull()` / `getByLabelText` qui lève si absent) — **pas** de matcher
  jest-dom.
- **Ordre** : Tâche 1 (TopBar) → Tâche 2 (Sandbox embarquable) → Tâche 3 (PresetBrowser
  embarquable) → Tâche 4 (shell App qui assemble tout). Le test du shell (Tâche 4) dépend des
  refactors 2 et 3.

---

## File Structure

**Créés :**
- `src/renderer/components/TopBar.tsx` — TopBar globale (logo, label sous-genre, transport
  Play/Stop+BPM, toggles panneaux, bouton réglages). Responsabilité : barre du haut + transport.
- `src/renderer/components/TopBar.test.tsx` — tests de la TopBar.
- `src/renderer/screens/Screen2Sandbox.test.tsx` — test de la sous-barre Sandbox.
- `src/renderer/App.test.tsx` — test de rendu/collapse du shell.

**Modifiés :**
- `src/renderer/App.tsx` — remplacé : tab-switcher → shell 3 colonnes + moteur audio racine.
- `src/renderer/screens/Screen2Sandbox.tsx` — `Transport` scindé : Play/Stop+BPM partent en
  TopBar ; reste une `SandboxBar` (swing · pas · sous-genre). `useAudioEngine` retiré, fil
  d'ariane factice retiré.
- `src/renderer/screens/Screen4PresetBrowser.tsx` — cadre autonome (carte centrée 380px) retiré
  pour remplir une colonne.

**Inchangé :** `Screen3ChatTutor.tsx` est déjà un panneau (`h-full flex flex-col bg-surface`) ;
le shell lui fournit largeur + bordure. Aucune édition.

---

## Task 1: TopBar + transport (Play/Stop + BPM)

**Files:**
- Create: `src/renderer/components/TopBar.tsx`
- Test: `src/renderer/components/TopBar.test.tsx`

- [ ] **Step 1: Write the failing test**

Create `src/renderer/components/TopBar.test.tsx` :

```tsx
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { TopBar } from './TopBar';
import { usePatternStore } from '../store/pattern-store';

beforeEach(() => usePatternStore.getState().reset());
afterEach(() => cleanup());

function setup(overrides: Partial<Parameters<typeof TopBar>[0]> = {}) {
  const props = {
    play: vi.fn(),
    stop: vi.fn(),
    onOpenSettings: vi.fn(),
    leftOpen: true,
    rightOpen: true,
    onToggleLeft: vi.fn(),
    onToggleRight: vi.fn(),
    ...overrides,
  };
  render(<TopBar {...props} />);
  return props;
}

describe('TopBar', () => {
  it('affiche le wordmark et le BPM courant', () => {
    setup();
    expect(screen.getByText('Sideseek')).toBeTruthy();
    expect(screen.getByText(String(usePatternStore.getState().pattern.bpm))).toBeTruthy();
  });

  it('le bouton principal appelle play quand arrêté', () => {
    const { play } = setup();
    fireEvent.click(screen.getByLabelText('Lecture'));
    expect(play).toHaveBeenCalledOnce();
  });

  it('le bouton principal appelle stop quand en lecture', () => {
    usePatternStore.getState().setPlaying(true);
    const { stop } = setup();
    fireEvent.click(screen.getByLabelText('Pause lecture'));
    expect(stop).toHaveBeenCalledOnce();
  });

  it('le bouton réglages appelle onOpenSettings', () => {
    const { onOpenSettings } = setup();
    fireEvent.click(screen.getByLabelText('Paramètres'));
    expect(onOpenSettings).toHaveBeenCalledOnce();
  });

  it('les toggles panneaux appellent leurs handlers', () => {
    const { onToggleLeft, onToggleRight } = setup();
    fireEvent.click(screen.getByLabelText('Basculer le panneau presets'));
    fireEvent.click(screen.getByLabelText('Basculer le panneau tuteur'));
    expect(onToggleLeft).toHaveBeenCalledOnce();
    expect(onToggleRight).toHaveBeenCalledOnce();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `wsl -e bash -lic 'cd ~/dev/sideseek && npm test -- TopBar'`
Expected: FAIL — `Failed to resolve import './TopBar'` (le fichier n'existe pas encore).

- [ ] **Step 3: Create the TopBar implementation**

Create `src/renderer/components/TopBar.tsx` :

```tsx
import React from 'react';
import { usePatternStore } from '../store/pattern-store';
import { IconPlay, IconStop, IconPanelL, IconPanelR, IconGear } from './icons';

interface TransportControlsProps {
  play: () => void;
  stop: () => void;
}

// Play/Stop + BPM éditable (drag vertical). Logique de drag reprise telle quelle de
// l'ancien composant Transport de Screen2Sandbox (pointer capture, 1px = 1 BPM).
function TransportControls({ play, stop }: TransportControlsProps) {
  const isPlaying = usePatternStore((s) => s.isPlaying);
  const bpm = usePatternStore((s) => s.pattern.bpm);
  const setBpm = usePatternStore((s) => s.setBpm);

  const dragRef = React.useRef<{ startY: number; startBpm: number } | null>(null);
  const onPointerDown = (e: React.PointerEvent) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = { startY: e.clientY, startBpm: bpm };
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const d = dragRef.current;
    if (!d) return;
    const delta = Math.round(d.startY - e.clientY);
    setBpm(d.startBpm + delta);
  };
  const onPointerUp = (e: React.PointerEvent) => {
    dragRef.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
  };

  return (
    <div className="flex items-center gap-3 px-3 py-1.5 rounded-lg bg-deep border border-edge">
      <button
        className="w-9 h-9 rounded-md grid place-items-center bg-acid text-deep hover:brightness-110 transition"
        title={isPlaying ? 'Pause lecture' : 'Lecture'}
        aria-label={isPlaying ? 'Pause lecture' : 'Lecture'}
        onClick={isPlaying ? stop : play}
      >
        {isPlaying ? <IconStop s={18} /> : <IconPlay s={20} />}
      </button>
      <button
        className="w-9 h-9 rounded-md grid place-items-center text-muted hover:text-txt hover:bg-elevated transition"
        title="Stop"
        aria-label="Stop"
        onClick={stop}
      >
        <IconStop s={16} />
      </button>
      <div className="w-px h-7 bg-edge mx-0.5" />
      <div
        className="group flex items-baseline gap-1.5 pr-1 cursor-ns-resize select-none"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
      >
        <span className="font-mono text-2xl font-bold tabular-nums leading-none group-hover:text-acid transition-colors">
          {bpm}
        </span>
        <span className="font-mono text-[10px] uppercase tracking-widest text-muted">bpm</span>
      </div>
    </div>
  );
}

interface TopBarProps {
  play: () => void;
  stop: () => void;
  onOpenSettings: () => void;
  leftOpen: boolean;
  rightOpen: boolean;
  onToggleLeft: () => void;
  onToggleRight: () => void;
}

export function TopBar({
  play,
  stop,
  onOpenSettings,
  leftOpen,
  rightOpen,
  onToggleLeft,
  onToggleRight,
}: TopBarProps) {
  const subGenre = usePatternStore((s) => s.pattern.subGenre);
  return (
    <header className="h-14 shrink-0 flex items-center gap-5 px-4 bg-surface border-b border-edge">
      {/* logo */}
      <div className="flex items-center gap-2.5">
        <div className="w-7 h-7 rounded-[5px] bg-deep border border-edge grid place-items-center">
          <div className="w-3 h-3 rotate-45 bg-acid" style={{ boxShadow: '0 0 8px #00ff9d99' }} />
        </div>
        <span className="font-mono text-[15px] font-bold tracking-tight">Sideseek</span>
      </div>

      <div className="w-px h-6 bg-edge" />

      {/* label projet : sous-genre courant (pas de pastille "non sauvegardé" — persistance = M5) */}
      <div className="flex items-center gap-2 text-sm text-muted">
        <span className="text-txt/90">Sandbox</span>
        <span className="font-mono text-[11px] text-acid">· {subGenre.replace(/-/g, ' ')}</span>
      </div>

      <div className="flex-1" />

      <TransportControls play={play} stop={stop} />

      <div className="flex-1" />

      {/* toggles panneaux + réglages */}
      <div className="flex items-center gap-1">
        <button
          className={
            'w-8 h-8 rounded-md grid place-items-center transition ' +
            (leftOpen ? 'text-acid bg-elevated' : 'text-muted hover:text-txt hover:bg-elevated')
          }
          title="Bibliothèque de presets"
          aria-label="Basculer le panneau presets"
          aria-pressed={leftOpen}
          onClick={onToggleLeft}
        >
          <IconPanelL s={17} />
        </button>
        <button
          className={
            'w-8 h-8 rounded-md grid place-items-center transition ' +
            (rightOpen ? 'text-acid bg-elevated' : 'text-muted hover:text-txt hover:bg-elevated')
          }
          title="Tuteur IA"
          aria-label="Basculer le panneau tuteur"
          aria-pressed={rightOpen}
          onClick={onToggleRight}
        >
          <IconPanelR s={17} />
        </button>
        <button
          className="w-8 h-8 rounded-md grid place-items-center text-muted hover:text-acid hover:bg-elevated transition"
          title="Paramètres"
          aria-label="Paramètres"
          onClick={onOpenSettings}
        >
          <IconGear s={16} />
        </button>
      </div>
    </header>
  );
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `wsl -e bash -lic 'cd ~/dev/sideseek && npm test -- TopBar'`
Expected: PASS (5 tests).

- [ ] **Step 5: Commit**

```bash
wsl -e bash -lic 'cd ~/dev/sideseek && git add src/renderer/components/TopBar.tsx src/renderer/components/TopBar.test.tsx && git commit -m ":sparkles: TopBar globale (transport Play/Stop+BPM, toggles panneaux, reglages)"'
```

---

## Task 2: Rendre la Sandbox embarquable (scinder Transport → SandboxBar)

**Files:**
- Modify: `src/renderer/screens/Screen2Sandbox.tsx`
- Test: `src/renderer/screens/Screen2Sandbox.test.tsx`

- [ ] **Step 1: Write the failing test**

Create `src/renderer/screens/Screen2Sandbox.test.tsx` :

```tsx
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import Screen2Sandbox from './Screen2Sandbox';
import { usePatternStore } from '../store/pattern-store';

beforeEach(() => usePatternStore.getState().reset());
afterEach(() => cleanup());

describe('Screen2Sandbox / SandboxBar', () => {
  it('le toggle 32 met à jour numSteps dans le store', () => {
    render(<Screen2Sandbox />);
    fireEvent.click(screen.getByText('32'));
    expect(usePatternStore.getState().pattern.numSteps).toBe(32);
  });

  it("n'affiche plus le transport Play (déplacé en TopBar)", () => {
    render(<Screen2Sandbox />);
    expect(screen.queryByLabelText('Lecture')).toBeNull();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `wsl -e bash -lic 'cd ~/dev/sideseek && npm test -- Screen2Sandbox'`
Expected: FAIL — le bouton « Lecture » existe encore (transport toujours dans la Sandbox), donc
`queryByLabelText('Lecture')` n'est pas `null`.

- [ ] **Step 3: Adapter l'import d'icônes**

Dans `src/renderer/screens/Screen2Sandbox.tsx`, remplacer la ligne 4 :

```tsx
import { IconPlay, IconStop, IconChevron, IconBolt } from '../components/icons';
```

par (IconPlay/IconStop n'étaient utilisés que par le transport, désormais en TopBar) :

```tsx
import { IconChevron, IconBolt } from '../components/icons';
```

- [ ] **Step 4: Retirer l'import useAudioEngine**

Supprimer la ligne :

```tsx
import { useAudioEngine } from '../audio/useAudioEngine';
```

- [ ] **Step 5: Remplacer le composant `Transport` par `SandboxBar`**

Remplacer **tout le bloc** de l'interface `TransportProps` + la fonction `Transport`
(du commentaire `/* ============ TRANSPORT ============ */` jusqu'à la `}` fermant `Transport`,
juste avant `/* ============ GRILLE ============ */`) par :

```tsx
/* ============ BARRE SANDBOX (swing · pas · sous-genre) ============ */
function SandboxBar() {
  const swing = usePatternStore((s) => s.pattern.swing);
  const numSteps = usePatternStore((s) => s.pattern.numSteps);
  const subGenre = usePatternStore((s) => s.pattern.subGenre);
  const setSwing = usePatternStore((s) => s.setSwing);
  const setNumSteps = usePatternStore((s) => s.setNumSteps);

  const swingDragRef = React.useRef<{ startX: number; startSwing: number; trackWidth: number } | null>(null);
  const onSwingPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    const rect = e.currentTarget.getBoundingClientRect();
    swingDragRef.current = { startX: e.clientX, startSwing: swing, trackWidth: rect.width };
  };
  const onSwingPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = swingDragRef.current;
    if (!d) return;
    const dx = (e.clientX - d.startX) / d.trackWidth;
    setSwing(Math.max(0, Math.min(1, d.startSwing + dx)));
  };
  const onSwingPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    swingDragRef.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
  };

  const swingPct = Math.round(swing * 100);

  return (
    <div className="flex items-center gap-5 px-6 h-16 rounded-2xl bg-surface border border-edge">
      {/* swing */}
      <div className="flex flex-col gap-1.5">
        <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-muted">Swing</span>
        <div className="flex items-center gap-2.5">
          <div
            className="w-32 h-1.5 rounded-full bg-deep border border-edge relative cursor-grab"
            onPointerDown={onSwingPointerDown}
            onPointerMove={onSwingPointerMove}
            onPointerUp={onSwingPointerUp}
          >
            <div
              className="absolute left-0 top-0 bottom-0 rounded-full bg-acid"
              style={{ width: `${swingPct}%`, boxShadow: '0 0 6px #00ff9d66' }}
            />
            <div
              className="absolute top-1/2 -translate-y-1/2 w-3.5 h-3.5 rounded-full bg-txt border-2 border-deep hover:scale-110 transition cursor-grab"
              style={{ left: `calc(${swingPct}% - 7px)` }}
            />
          </div>
          <span className="font-mono text-[13px] text-txt tabular-nums w-10">{swingPct}%</span>
        </div>
      </div>

      <div className="flex-1" />

      {/* sub-genre tag */}
      <button className="flex items-center gap-2 px-3 h-9 rounded-lg bg-acid/10 border border-acid/30 hover:bg-acid/20 transition">
        <span className="w-1.5 h-1.5 rounded-full bg-acid" />
        <span className="font-mono text-[12px] text-acid">{subGenre.replace(/-/g, ' ')}</span>
        <IconChevron s={14} className="text-acid/70" />
      </button>

      {/* numSteps toggle */}
      <div className="flex flex-col gap-1.5">
        <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-muted">Pas</span>
        <div className="flex items-center rounded-lg bg-deep border border-edge overflow-hidden font-mono text-[13px]">
          <button
            className={`px-4 h-9 font-bold transition ${numSteps === 16 ? 'bg-acid text-deep' : 'text-muted hover:text-txt hover:bg-elevated'}`}
            onClick={() => setNumSteps(16)}
          >
            16
          </button>
          <button
            className={`px-4 h-9 font-bold transition ${numSteps === 32 ? 'bg-acid text-deep' : 'text-muted hover:text-txt hover:bg-elevated'}`}
            onClick={() => setNumSteps(32)}
          >
            32
          </button>
        </div>
      </div>
    </div>
  );
}
```

- [ ] **Step 6: Mettre à jour le composant exporté `Screen2Sandbox`**

Remplacer la fonction `export default function Screen2Sandbox()` (lignes ~477-510) par :

```tsx
export default function Screen2Sandbox() {
  const tracks = usePatternStore((s) => s.pattern.tracks);

  return (
    <div className="h-full overflow-y-auto dotgrid">
      <div className="max-w-[1180px] mx-auto px-8 py-6 flex flex-col gap-5">
        <SandboxBar />
        <StepGrid />
        <div className="flex gap-5 items-stretch">
          {tracks.map((t, i) => (
            <TrackPanel key={t.role} trackIndex={i} />
          ))}
        </div>
        <MasterRack />
      </div>
    </div>
  );
}
```

(On retire : `useAudioEngine()`, le bloc `<Transport>`, le fil d'ariane factice
`untitled_warehouse_01`, et les sélecteurs `numSteps`/`bpm` qui ne servaient qu'au fil d'ariane.)

- [ ] **Step 7: Typecheck + test**

Run: `wsl -e bash -lic 'cd ~/dev/sideseek && npm run typecheck && npm test -- Screen2Sandbox'`
Expected: typecheck OK (aucun import inutilisé, `IconChevron`/`IconBolt` toujours utilisés) ; 2 tests PASS.

- [ ] **Step 8: Commit**

```bash
wsl -e bash -lic 'cd ~/dev/sideseek && git add src/renderer/screens/Screen2Sandbox.tsx src/renderer/screens/Screen2Sandbox.test.tsx && git commit -m ":recycle: Sandbox embarquable — Transport scinde en SandboxBar, audio remonte a la racine"'
```

---

## Task 3: Rendre le PresetBrowser embarquable (retirer la carte centrée)

**Files:**
- Modify: `src/renderer/screens/Screen4PresetBrowser.tsx`

- [ ] **Step 1: Remplacer le wrapper d'ouverture**

Dans `src/renderer/screens/Screen4PresetBrowser.tsx`, remplacer ces deux lignes d'ouverture :

```tsx
    <div className="h-full dotgrid grid place-items-center p-6">
      <div className="w-full max-w-[380px] h-full max-h-[920px] flex flex-col bg-surface border border-edge rounded-2xl overflow-hidden">
```

par une seule div racine (le shell fournira largeur 280px + bordure droite) :

```tsx
    <div className="h-full flex flex-col bg-surface overflow-hidden">
```

- [ ] **Step 2: Retirer la div de fermeture en trop**

À la fin du `return` (juste avant `  );`), il y a deux `</div>` consécutifs qui fermaient la
carte puis le wrapper centré. Remplacer :

```tsx
      </div>
    </div>
  );
```

par un seul niveau de fermeture :

```tsx
    </div>
  );
```

- [ ] **Step 3: Typecheck**

Run: `wsl -e bash -lic 'cd ~/dev/sideseek && npm run typecheck'`
Expected: PASS (JSX équilibré, aucune erreur de balises).

- [ ] **Step 4: Commit**

```bash
wsl -e bash -lic 'cd ~/dev/sideseek && git add src/renderer/screens/Screen4PresetBrowser.tsx && git commit -m ":recycle: PresetBrowser embarquable — retire la carte centree, remplit la colonne"'
```

---

## Task 4: Assembler le shell dans `App.tsx`

**Files:**
- Modify: `src/renderer/App.tsx` (remplacement complet)
- Test: `src/renderer/App.test.tsx`

- [ ] **Step 1: Write the failing test**

Create `src/renderer/App.test.tsx` :

```tsx
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';

// Le moteur audio (Tone.js) ne tourne pas en jsdom : on le mocke.
vi.mock('./audio/useAudioEngine', () => ({
  useAudioEngine: () => ({ play: vi.fn(), stop: vi.fn() }),
}));

import App from './App';
import { usePatternStore } from './store/pattern-store';

beforeEach(() => usePatternStore.getState().reset());
afterEach(() => cleanup());

describe('App shell', () => {
  it('rend la TopBar et les trois panneaux simultanément', () => {
    render(<App />);
    expect(screen.getByText('Sideseek')).toBeTruthy(); // TopBar
    expect(screen.getByText('Presets')).toBeTruthy(); // PresetBrowser (titre)
    expect(screen.getByText('Swing')).toBeTruthy(); // SandboxBar (centre)
    expect(
      screen.getByPlaceholderText('Demande un groove, un preset, un conseil…'),
    ).toBeTruthy(); // ChatTutor (input)
  });

  it('le toggle gauche masque le panneau presets', () => {
    render(<App />);
    expect(screen.getByText('Presets')).toBeTruthy();
    fireEvent.click(screen.getByLabelText('Basculer le panneau presets'));
    expect(screen.queryByText('Presets')).toBeNull();
  });

  it('le toggle droit masque le panneau tuteur', () => {
    render(<App />);
    fireEvent.click(screen.getByLabelText('Basculer le panneau tuteur'));
    expect(
      screen.queryByPlaceholderText('Demande un groove, un preset, un conseil…'),
    ).toBeNull();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `wsl -e bash -lic 'cd ~/dev/sideseek && npm test -- App'`
Expected: FAIL — l'`App` actuelle (tab-switcher) n'affiche pas les trois panneaux en même temps
ni le wordmark « Sideseek » (`getByText('Sideseek')` lève).

- [ ] **Step 3: Remplacer entièrement `App.tsx`**

Remplacer **tout le contenu** de `src/renderer/App.tsx` par :

```tsx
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

export default function App() {
  const { play, stop } = useAudioEngine();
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
      <div className="flex flex-1 min-h-0">
        {leftOpen && (
          <div className="w-[280px] shrink-0 border-r border-edge overflow-hidden">
            <Screen4PresetBrowser />
          </div>
        )}
        <div className="flex-1 min-w-0">
          <Screen2Sandbox />
        </div>
        {rightOpen && (
          <div className="w-[400px] shrink-0 border-l border-edge overflow-hidden">
            <Screen3ChatTutor />
          </div>
        )}
      </div>
      {settingsOpen && (
        <div className="absolute inset-0 z-50">
          <Screen5Settings onClose={() => setSettingsOpen(false)} />
        </div>
      )}
    </div>
  );
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `wsl -e bash -lic 'cd ~/dev/sideseek && npm test -- App'`
Expected: PASS (3 tests).

- [ ] **Step 5: Commit**

```bash
wsl -e bash -lic 'cd ~/dev/sideseek && git add src/renderer/App.tsx src/renderer/App.test.tsx && git commit -m ":sparkles: shell 3 colonnes — App assemble TopBar + PresetBrowser/Sandbox/ChatTutor, audio a la racine"'
```

---

## Task 5: Vérification globale

**Files:** aucun (validation).

- [ ] **Step 1: Suite de tests complète**

Run: `wsl -e bash -lic 'cd ~/dev/sideseek && npm test'`
Expected: tous les tests verts (les ~76+ existants + les nouveaux TopBar/Sandbox/App). Aucun test
existant cassé (le store, l'AudioEngine et les presets n'ont pas changé de contrat).

- [ ] **Step 2: Typecheck + build**

Run: `wsl -e bash -lic 'cd ~/dev/sideseek && npm run typecheck && npm run build'`
Expected: typecheck sans erreur ; build electron-vite OK.

- [ ] **Step 3: Validation manuelle (Windows / Electron)**

Lancer `npm run dev` et vérifier dans la fenêtre Electron :
1. Les **trois colonnes** s'affichent (Presets à gauche, Sandbox au centre, ChatTutor à droite),
   TopBar en haut avec Play/Stop + BPM.
2. **Charger un preset Pattern** à gauche (ex. hard-techno) → la grille au centre + le tag
   sous-genre en TopBar changent **immédiatement**.
3. **Play** depuis la TopBar → lecture ; le playhead avance dans la grille.
4. **Collapse** un panneau pendant la lecture (toggle TopBar) → le son **continue** (moteur à la
   racine).
5. Le bouton **⚙** ouvre toujours les réglages en overlay.

- [ ] **Step 4: Mettre à jour la mémoire projet**

Mettre à jour `milestones-progress.md` : noter que le shell principal 3 colonnes est livré
(les deux bugs « panneaux absents » + « preset inerte » résolus, moteur audio remonté à la
racine), et l'éventuel follow-up restant (déplacement des fichiers vers `sandbox/`·`chat/`·
`presets/`, CPU meter, persistance collapse).

---

## Self-Review (effectuée à l'écriture)

- **Couverture spec** : TopBar+transport (T1), refactor Sandbox/SandboxBar + audio racine (T2),
  PresetBrowser embarquable (T3), shell+collapse+overlay Settings (T4), tests+manuel (T5).
  ChatTutor « inchangé » est explicite. CPU meter / pastille / déplacement fichiers = hors-scope
  documenté. ✅
- **Placeholders** : aucun TODO/TBD ; tout le code est fourni intégralement. ✅
- **Cohérence des types** : `TopBarProps` (play/stop/onOpenSettings/leftOpen/rightOpen/
  onToggleLeft/onToggleRight) identique entre T1 (déf) et T4 (usage). `useAudioEngine` renvoie
  `{ play, stop }` (conforme à `audio/useAudioEngine.ts`). `Screen5Settings` reçoit `onClose`
  (conforme à l'usage existant). Labels ARIA cohérents test↔composant (« Lecture » / « Pause
  lecture » / « Stop » / « Paramètres » / « Basculer le panneau presets|tuteur »). ✅
