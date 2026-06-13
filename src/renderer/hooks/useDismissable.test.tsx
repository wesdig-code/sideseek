import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { useDismissable } from './useDismissable';

// Composant de test minimal : un conteneur surveillé + un bouton extérieur.
function Harness({
  onDismiss,
  enabled = true,
  escape,
  outsideClick,
}: {
  onDismiss: () => void;
  enabled?: boolean;
  escape?: boolean;
  outsideClick?: boolean;
}) {
  const ref = useDismissable<HTMLDivElement>({ enabled, onDismiss, escape, outsideClick });
  return (
    <div>
      <div ref={ref} data-testid="inside">
        <button>dedans</button>
      </div>
      <button data-testid="outside">dehors</button>
    </div>
  );
}

afterEach(() => cleanup());

describe('useDismissable', () => {
  it('appelle onDismiss sur Échap', () => {
    const onDismiss = vi.fn();
    render(<Harness onDismiss={onDismiss} />);
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onDismiss).toHaveBeenCalledOnce();
  });

  it('appelle onDismiss sur un clic en dehors du conteneur', () => {
    const onDismiss = vi.fn();
    render(<Harness onDismiss={onDismiss} />);
    fireEvent.mouseDown(screen.getByTestId('outside'));
    expect(onDismiss).toHaveBeenCalledOnce();
  });

  it("n'appelle pas onDismiss sur un clic à l'intérieur", () => {
    const onDismiss = vi.fn();
    render(<Harness onDismiss={onDismiss} />);
    fireEvent.mouseDown(screen.getByText('dedans'));
    expect(onDismiss).not.toHaveBeenCalled();
  });

  it('ne fait rien quand enabled=false', () => {
    const onDismiss = vi.fn();
    render(<Harness onDismiss={onDismiss} enabled={false} />);
    fireEvent.keyDown(window, { key: 'Escape' });
    fireEvent.mouseDown(screen.getByTestId('outside'));
    expect(onDismiss).not.toHaveBeenCalled();
  });

  it('escape=false ignore Échap mais garde le clic-extérieur', () => {
    const onDismiss = vi.fn();
    render(<Harness onDismiss={onDismiss} escape={false} />);
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onDismiss).not.toHaveBeenCalled();
    fireEvent.mouseDown(screen.getByTestId('outside'));
    expect(onDismiss).toHaveBeenCalledOnce();
  });

  it('outsideClick=false ignore le clic-extérieur mais garde Échap', () => {
    const onDismiss = vi.fn();
    render(<Harness onDismiss={onDismiss} outsideClick={false} />);
    fireEvent.mouseDown(screen.getByTestId('outside'));
    expect(onDismiss).not.toHaveBeenCalled();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onDismiss).toHaveBeenCalledOnce();
  });

  it('ignore les autres touches', () => {
    const onDismiss = vi.fn();
    render(<Harness onDismiss={onDismiss} />);
    fireEvent.keyDown(window, { key: 'Enter' });
    fireEvent.keyDown(window, { key: 'a' });
    expect(onDismiss).not.toHaveBeenCalled();
  });
});
