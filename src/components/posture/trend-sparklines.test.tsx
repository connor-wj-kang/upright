import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import TrendSparkline from './trend-sparklines';

describe('TrendSparkline', () => {
  it('renders compact bar sparkline variant inside shadcn ChartContainer', () => {
    const { container } = render(
      <TrendSparkline
        ariaLabel="Weekly upright trend"
        data={[
          { label: 'Mon', value: 72 },
          { label: 'Tue', value: 84 },
          { label: 'Wed', value: 91 },
        ]}
        seriesLabel="Upright"
        unit="%"
        variant="bars"
      />,
    );

    expect(
      screen.getByRole('img', { name: 'Weekly upright trend' }),
    ).toBeVisible();
    expect(container.querySelector('[data-slot="chart"]')).not.toBeNull();
  });

  it('renders compact line sparkline variant with gradient', () => {
    const { container } = render(
      <TrendSparkline
        ariaLabel="Cervical flexion trend"
        data={[
          { label: 'Mon', value: 15.2 },
          { label: 'Tue', value: 14.1 },
          { label: 'Wed', value: 13.4 },
        ]}
        seriesLabel="Forward lean"
        unit="°"
        variant="line"
      />,
    );

    expect(
      screen.getByRole('img', { name: 'Cervical flexion trend' }),
    ).toBeVisible();
    expect(container.querySelector('[data-slot="chart"]')).not.toBeNull();
    expect(container.querySelector('linearGradient')).not.toBeNull();
  });

  it('renders empty placeholder when data is empty', () => {
    render(
      <TrendSparkline
        ariaLabel="Weekly upright trend"
        data={[]}
        emptyLabel="No data"
        seriesLabel="Upright"
        variant="bars"
      />,
    );

    expect(screen.getByText('No data')).toBeVisible();
  });
});
