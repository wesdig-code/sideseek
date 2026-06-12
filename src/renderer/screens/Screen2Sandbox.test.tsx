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

  it('clic droit sur un pad actif le retire, en silence', () => {
    const audition = vi.fn();
    render(<Screen2Sandbox audition={audition} />);
    const cells = document.querySelectorAll('.aspect-square');
    expect(usePatternStore.getState().pattern.tracks[0].steps[0]).toBe(true); // kick pas 1 actif
    fireEvent.contextMenu(cells[0]); // clic droit → retire
    expect(usePatternStore.getState().pattern.tracks[0].steps[0]).toBe(false);
    expect(audition).not.toHaveBeenCalled();
  });

  it('clic gauche sur un pad déjà actif ne le désactive pas', () => {
    render(<Screen2Sandbox />);
    const cells = document.querySelectorAll('.aspect-square');
    expect(usePatternStore.getState().pattern.tracks[0].steps[0]).toBe(true);
    fireEvent.click(cells[0]); // clic gauche = ajouter → reste actif
    expect(usePatternStore.getState().pattern.tracks[0].steps[0]).toBe(true);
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

  it('swing exact d’un preset : le preset correspondant est surligné', () => {
    usePatternStore.getState().setSwing(0.3);
    render(<Screen2Sandbox />);
    expect(screen.getByText('Groove').getAttribute('aria-pressed')).toBe('true');
  });

  it('swing hors preset (0.26) : aucun preset surligné, valeur réelle affichée', () => {
    usePatternStore.getState().setSwing(0.26);
    render(<Screen2Sandbox />);
    for (const name of ['Droit', 'Léger', 'Groove', 'Shuffle'])
      expect(screen.getByText(name).getAttribute('aria-pressed')).toBe('false');
    // la valeur réelle (26 %) est affichée plutôt qu'un preset trompeur
    expect(screen.getByText(/26\s*%/)).toBeInTheDocument();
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

  it('le toggle Tenue active le legato du lead', () => {
    render(<Screen2Sandbox />);
    fireEvent.click(screen.getByRole('button', { name: /Mélodie/i }));
    expect(usePatternStore.getState().pattern.lead?.legato ?? false).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: /Tenue/i }));
    expect(usePatternStore.getState().pattern.lead!.legato).toBe(true);
  });

  it('changer le moteur d\'une piste met à jour le store et les knobs', () => {
    render(<Screen2Sandbox />);
    // vue Beat par défaut : les panneaux de piste sont visibles
    expect(usePatternStore.getState().pattern.tracks[0].voiceType ?? '909').toBe('909');
    fireEvent.click(screen.getByRole('button', { name: '808' })); // bouton moteur du kick
    expect(usePatternStore.getState().pattern.tracks[0].voiceType).toBe('808');
    // les knobs du 808 incluent "Sub", plus aucun "Punch"
    expect(screen.getByText('Sub')).toBeInTheDocument();
    expect(screen.queryByText('Punch')).not.toBeInTheDocument();
  });
});
