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
    expect(screen.queryByTitle('Lecture')).toBeNull();
  });

  it('cliquer le label de ligne coupe la piste (mute en 1 clic)', () => {
    render(<Screen2Sandbox />);
    expect(usePatternStore.getState().pattern.tracks[0].muted).toBe(false);
    fireEvent.click(screen.getByLabelText('Couper la piste KICK'));
    expect(usePatternStore.getState().pattern.tracks[0].muted).toBe(true);
    // le label devient un bouton de réactivation
    fireEvent.click(screen.getByLabelText('Réactiver la piste KICK'));
    expect(usePatternStore.getState().pattern.tracks[0].muted).toBe(false);
  });

  it('les presets de swing fixent une valeur ronde dans le store', () => {
    render(<Screen2Sandbox />);
    fireEvent.click(screen.getByText('Droit'));
    expect(usePatternStore.getState().pattern.swing).toBe(0);
    fireEvent.click(screen.getByText('Shuffle'));
    expect(usePatternStore.getState().pattern.swing).toBe(0.5);
  });
});
