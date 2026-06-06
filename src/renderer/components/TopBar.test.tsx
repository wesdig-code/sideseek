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

  it('le bouton stop dédié appelle stop', () => {
    const { stop } = setup();
    fireEvent.click(screen.getByLabelText('Stop'));
    expect(stop).toHaveBeenCalledOnce();
  });

  it('un drag vertical vers le haut augmente le BPM', () => {
    setup();
    const initialBpm = usePatternStore.getState().pattern.bpm;
    const bpmDiv = screen
      .getByText(String(initialBpm))
      .closest('div[class*="cursor-ns-resize"]') as HTMLElement;
    fireEvent.pointerDown(bpmDiv, { clientY: 100, pointerId: 1 });
    fireEvent.pointerMove(bpmDiv, { clientY: 90, pointerId: 1 }); // 10px vers le haut = +10 BPM
    fireEvent.pointerUp(bpmDiv, { clientY: 90, pointerId: 1 });
    expect(usePatternStore.getState().pattern.bpm).toBe(initialBpm + 10);
  });
});
