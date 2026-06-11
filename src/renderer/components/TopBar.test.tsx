import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { TopBar } from './TopBar';
import { usePatternStore } from '../store/pattern-store';
import { useUiStore } from '../store/ui-store';

beforeEach(() => {
  usePatternStore.getState().reset();
  useUiStore.setState({ view: 'sandbox' });
});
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

  it("n'a plus de bouton stop dédié (le bouton principal fait play/pause)", () => {
    setup();
    expect(screen.queryByLabelText('Stop')).toBeNull();
  });

  it("l'onglet Arrangement bascule la vue dans le ui-store", () => {
    setup();
    expect(useUiStore.getState().view).toBe('sandbox');
    fireEvent.click(screen.getByText('Arrangement'));
    expect(useUiStore.getState().view).toBe('arrangement');
  });

  it('les boutons +/- ajustent le BPM par pas de 1/2/4', () => {
    setup();
    const initial = usePatternStore.getState().pattern.bpm;
    fireEvent.click(screen.getByLabelText('BPM +4'));
    expect(usePatternStore.getState().pattern.bpm).toBe(initial + 4);
    fireEvent.click(screen.getByLabelText('BPM -1'));
    expect(usePatternStore.getState().pattern.bpm).toBe(initial + 3);
    fireEvent.click(screen.getByLabelText('BPM -2'));
    expect(usePatternStore.getState().pattern.bpm).toBe(initial + 1);
  });
});
