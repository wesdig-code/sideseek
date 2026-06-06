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

  it('un drag horizontal sur le slider swing met à jour le store', () => {
    render(<Screen2Sandbox />);
    const initial = usePatternStore.getState().pattern.swing;
    const handle = document.querySelector('.cursor-grab') as HTMLElement;
    // jsdom renvoie un rect à zéro : on le stubbe pour un calcul de drag déterministe.
    handle.getBoundingClientRect = () => ({ width: 100, left: 0, top: 0, right: 100, bottom: 0, height: 0, x: 0, y: 0, toJSON: () => ({}) }) as DOMRect;
    fireEvent.pointerDown(handle, { clientX: 0, pointerId: 1 });
    fireEvent.pointerMove(handle, { clientX: 50, pointerId: 1 }); // +50% de la largeur
    fireEvent.pointerUp(handle, { clientX: 50, pointerId: 1 });
    expect(usePatternStore.getState().pattern.swing).toBeGreaterThan(initial);
  });
});
