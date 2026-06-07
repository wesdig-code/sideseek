import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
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

  it('cliquer un pad inactif hors lecture auditionne l’instrument', () => {
    const audition = vi.fn();
    render(<Screen2Sandbox audition={audition} />);
    const cells = document.querySelectorAll('.aspect-square');
    fireEvent.click(cells[1]); // kick, pas 2 — inactif dans le pattern initial → activé
    expect(audition).toHaveBeenCalledWith(0);
  });

  it('n’auditionne pas en désactivant un pas (effacement silencieux)', () => {
    const audition = vi.fn();
    render(<Screen2Sandbox audition={audition} />);
    const cells = document.querySelectorAll('.aspect-square');
    fireEvent.click(cells[0]); // kick, pas 1 — actif → désactivé : pas de son
    expect(audition).not.toHaveBeenCalled();
  });

  it('n’auditionne pas pendant la lecture', () => {
    const audition = vi.fn();
    usePatternStore.getState().setPlaying(true);
    render(<Screen2Sandbox audition={audition} />);
    const cells = document.querySelectorAll('.aspect-square');
    fireEvent.click(cells[1]); // pad inactif mais en lecture → le séquenceur le joue déjà
    expect(audition).not.toHaveBeenCalled();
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

  it('bascule entre vue Beat et vue Mélodie', () => {
    render(<Screen2Sandbox />);
    // Vue Beat par défaut : la grille (label KICK) est visible (peut apparaître plusieurs fois).
    expect(screen.getAllByText('KICK').length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole('button', { name: /Mélodie/i }));
    // Vue Mélodie : sélecteur de gamme visible, grille masquée.
    expect(screen.getByLabelText(/Tonalité/i)).toBeInTheDocument();
    expect(screen.queryByText('KICK')).not.toBeInTheDocument();
  });
});
