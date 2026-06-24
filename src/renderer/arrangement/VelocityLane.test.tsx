import { describe, it, expect, afterEach } from 'vitest';
import { render, cleanup } from '@testing-library/react';
import { VelocityLane, velocityFromPointer } from './VelocityLane';

afterEach(() => cleanup());

describe('velocityFromPointer', () => {
  it('mappe le haut à 1 et le bas à 0', () => {
    const rect = { top: 100, height: 40 };
    expect(velocityFromPointer(100, rect)).toBeCloseTo(1);   // tout en haut
    expect(velocityFromPointer(140, rect)).toBeCloseTo(0);   // tout en bas
    expect(velocityFromPointer(120, rect)).toBeCloseTo(0.5); // milieu
  });
  it('clampe au-delà des bornes', () => {
    const rect = { top: 100, height: 40 };
    expect(velocityFromPointer(80, rect)).toBe(1);
    expect(velocityFromPointer(200, rect)).toBe(0);
  });
});

describe('VelocityLane', () => {
  it('rend une barre par step', () => {
    const { container } = render(
      <VelocityLane velocities={[0.2, 0.5, 0.8, 1]} color="#00ff9d" onChange={() => {}} />,
    );
    expect(container.querySelectorAll('[data-testid^="velbar-"]').length).toBe(4);
  });
});
