import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import LiveAlignmentVisual from './live-alignment-visual';

describe('LiveAlignmentVisual', () => {
  it('renders neutral aligned monochrome geometry and tilts from leanDeg without camera or canvas', () => {
    const { container, rerender } = render(
      <LiveAlignmentVisual ariaLabel="Posture alignment" leanDeg={12} />,
    );

    const svg = screen.getByRole('img', { name: 'Posture alignment' });
    expect(svg).toHaveAttribute('data-state', 'aligned');
    expect(svg).toHaveAttribute('data-tilt-deg', '2.9');
    expect(container.querySelector('video')).toBeNull();
    expect(container.querySelector('canvas')).toBeNull();

    const silhouette = screen.getByTestId('alignment-silhouette');
    expect(silhouette).toHaveStyle({ transform: 'rotate(2.9deg)' });

    rerender(
      <LiveAlignmentVisual
        ariaLabel="Posture alignment"
        isAlert
        leanDeg={22}
      />,
    );

    expect(svg).toHaveAttribute('data-state', 'alert');
    expect(svg).toHaveAttribute('data-tilt-deg', '17.4');
    expect(silhouette).toHaveStyle({ transform: 'rotate(17.4deg)' });
  });

  it('clamps extreme tilt angles and resets to neutral muted state when paused or null', () => {
    const { rerender } = render(
      <LiveAlignmentVisual ariaLabel="Posture alignment" leanDeg={45} />,
    );

    const svg = screen.getByRole('img', { name: 'Posture alignment' });
    expect(svg).toHaveAttribute('data-tilt-deg', '26.0');

    rerender(
      <LiveAlignmentVisual
        ariaLabel="Posture alignment"
        isAlert
        isPaused
        leanDeg={24}
      />,
    );

    expect(svg).toHaveAttribute('data-state', 'paused');
    expect(svg).toHaveAttribute('data-tilt-deg', '0.0');

    rerender(
      <LiveAlignmentVisual ariaLabel="Posture alignment" leanDeg={null} />,
    );

    expect(svg).toHaveAttribute('data-state', 'aligned');
    expect(svg).toHaveAttribute('data-tilt-deg', '0.0');
  });
});
