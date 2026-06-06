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
