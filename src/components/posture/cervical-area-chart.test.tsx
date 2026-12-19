import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import CervicalAreaChart, {
  type CervicalAreaChartLabels,
} from './cervical-area-chart';

const labels: CervicalAreaChartLabels = {
  ariaLabel: 'Cervical lean angle over time',
  emptyDescription: 'Calibrate and sit upright to view lean angle trends.',
  emptyTitle: 'No cervical readings yet',
  leanSeriesLabel: 'Forward lean',
  optimalRangeLabel: '10°–15° optimal window',
};

describe('CervicalAreaChart', () => {
  it('renders Recharts area chart inside shadcn ChartContainer with optimal range caption', () => {
    const { container } = render(
      <CervicalAreaChart
        labels={labels}
        points={[
          { label: '9 AM', leanDeg: 11.4 },
          { label: '10 AM', leanDeg: 13.6 },
          { label: '11 AM', leanDeg: 16.2 },
        ]}
      />,
    );

    expect(
      screen.getByRole('img', { name: 'Cervical lean angle over time' }),
    ).toBeVisible();
    expect(screen.getByText('10°–15° optimal window')).toBeVisible();
    expect(container.querySelector('[data-slot="chart"]')).not.toBeNull();
    expect(container.querySelector('linearGradient')).not.toBeNull();
  });

  it('renders empty state gracefully when no cervical points exist', () => {
    render(<CervicalAreaChart labels={labels} points={[]} />);

    expect(screen.getByText('No cervical readings yet')).toBeVisible();
    expect(
      screen.getByText('Calibrate and sit upright to view lean angle trends.'),
    ).toBeVisible();
  });
});
