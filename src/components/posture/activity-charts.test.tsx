import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import ActivityCharts, { type ActivityChartsLabels } from './activity-charts';

const labels: ActivityChartsLabels = {
  barAriaLabel: 'Hourly upright activity',
  emptyDescription: 'Start monitoring to record hourly activity.',
  emptyTitle: 'No activity recorded yet',
  goalLabel: 'Daily goal',
  minutesUnit: 'min',
  radialAriaLabel: 'Daily upright goal completion',
  uprightSeriesLabel: 'Upright',
};

describe('ActivityCharts', () => {
  it('renders bar chart and radial goal ring with centered percentage text', () => {
    const { container } = render(
      <ActivityCharts
        bars={[
          { active: false, label: '9 AM', minutes: 29, uprightPercent: 48 },
          { active: true, label: '10 AM', minutes: 55, uprightPercent: 92 },
          { active: true, label: '11 AM', minutes: 58, uprightPercent: 96 },
        ]}
        goalPercent={86}
        labels={labels}
      />,
    );

    expect(
      screen.getByRole('img', { name: 'Hourly upright activity' }),
    ).toBeVisible();
    expect(
      screen.getByRole('img', { name: 'Daily upright goal completion' }),
    ).toBeVisible();
    expect(screen.getByText('86%')).toBeInTheDocument();
    expect(container.querySelectorAll('[data-slot="chart"]')).toHaveLength(2);
  });

  it('renders graceful empty state when bar series is empty and clamps goal percent', () => {
    const { rerender } = render(
      <ActivityCharts bars={[]} goalPercent={140} labels={labels} />,
    );

    expect(screen.getByText('No activity recorded yet')).toBeVisible();
    expect(
      screen.getByText('Start monitoring to record hourly activity.'),
    ).toBeVisible();
    expect(screen.getByText('100%')).toBeInTheDocument();

    rerender(
      <ActivityCharts bars={[]} goalPercent={Number.NaN} labels={labels} />,
    );
    expect(screen.getByText('0%')).toBeInTheDocument();
  });
});
