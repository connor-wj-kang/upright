import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import EdgeGlowCanvas from './edge-glow-canvas';

describe('EdgeGlowCanvas', () => {
  it('toggles visibility cleanly with pointer-events-none fixed inset-0 perimeter styling', () => {
    const { rerender } = render(<EdgeGlowCanvas active={false} />);

    const canvas = screen.getByTestId('edge-glow-canvas');
    expect(canvas).toHaveAttribute('aria-hidden', 'true');
    expect(canvas).toHaveAttribute('data-active', 'false');
    expect(canvas).toHaveAttribute('data-tone', 'warning');
    expect(canvas).toHaveClass(
      'pointer-events-none',
      'fixed',
      'inset-0',
      'transition-opacity',
      'duration-500',
      'opacity-0',
    );

    rerender(<EdgeGlowCanvas active tone="neutral" />);

    expect(canvas).toHaveAttribute('data-active', 'true');
    expect(canvas).toHaveAttribute('data-tone', 'neutral');
    expect(canvas).toHaveClass('opacity-100');
  });
});
